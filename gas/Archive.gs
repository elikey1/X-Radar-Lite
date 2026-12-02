const XR_FOLDER_TYPE = 'application/vnd.google-apps.folder';

function xrFolder_(state) {
  const f = Drive.Files.get(state.folder, { fields: 'id,trashed,mimeType,ownedByMe,shared,appProperties' });
  xrAssert_(!f.trashed && f.ownedByMe && f.shared === false && f.mimeType === XR_FOLDER_TYPE &&
    f.appProperties && f.appProperties.xrInstance === state.instance, 'ARCHIVE_UNAVAILABLE');
  return f.id;
}

function xrListArtifacts_(state, query, pageToken, pageSize) {
  const folder = xrFolder_(state);
  xrAssert_(/^[A-Za-z0-9_-]+$/.test(folder), 'ARCHIVE_UNAVAILABLE');
  return Drive.Files.list({
    q: "trashed = false and '" + folder + "' in parents and " + query,
    fields: 'nextPageToken,files(id,name,mimeType,webViewLink,ownedByMe,shared,appProperties,md5Checksum)',
    orderBy: 'createdTime desc', pageSize, pageToken
  });
}

function xrArtifacts_(state, key) {
  const data = xrListArtifacts_(state, "appProperties has { key='xrKey' and value='" + key + "' }", undefined, 10);
  const found = Object.create(null);
  xrAssert_(!data.nextPageToken, 'ARCHIVE_DUPLICATE');
  for (const f of data.files || []) {
    const p = f.appProperties;
    xrAssert_(f.ownedByMe && f.shared === false && p.xrInstance === state.instance &&
      ['json', 'html', 'done'].includes(p.xrPart) && !found[p.xrPart], 'ARCHIVE_CONFLICT');
    found[p.xrPart] = f;
  }
  return found;
}

function xrPutArtifact_(state, key, part, body, mime, data) {
  const name = key + (part === 'done' ? '.complete.json' : '.' + part);
  const appProperties = { xrKey: key, xrPart: part, xrInstance: state.instance, ...data };
  return Drive.Files.create({ name, mimeType: mime, parents: [xrFolder_(state)], appProperties },
    Utilities.newBlob(body, mime, name), { fields: 'id,md5Checksum' });
}

function xrContentChecksum_(content) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, content, Utilities.Charset.UTF_8)
    .map(n => (n & 255).toString(16).padStart(2, '0')).join('');
}

function xrArchive_(state, messageId, result) {
  const key = 'xr-' + xrDigest_(state.instance + ':' + messageId);
  const existing = xrArtifacts_(state, key);
  if (existing.done) {
    xrAssert_(existing.json && existing.html && existing.done.appProperties.jsonCheck === existing.json.md5Checksum &&
      existing.done.appProperties.htmlCheck === existing.html.md5Checksum, 'ARCHIVE_INCOMPLETE');
    return;
  }
  const text = JSON.stringify(result);
  const html = xrReport_(result);
  const jsonCheck = xrContentChecksum_(text);
  const htmlCheck = xrContentChecksum_(html);
  xrAssert_(!existing.json || existing.json.md5Checksum === jsonCheck, 'ARCHIVE_CONFLICT');
  xrAssert_(!existing.html || existing.html.md5Checksum === htmlCheck, 'ARCHIVE_CONFLICT');
  const json = existing.json || xrPutArtifact_(state, key, 'json', text, 'application/json');
  const report = existing.html || xrPutArtifact_(state, key, 'html', html, 'text/html');
  xrAssert_(json.md5Checksum === jsonCheck && report.md5Checksum === htmlCheck, 'ARCHIVE_CONFLICT');
  const index = { state: result.state, received: result.received, run: result.batch?.meta.run_id || '-', jsonCheck, htmlCheck };
  xrPutArtifact_(state, key, 'done', JSON.stringify(index), 'application/json', index);
}

function xrHistory_(state, cursor) {
  xrAssert_(!cursor || /^[A-Za-z0-9_+=/-]{1,1500}$/.test(cursor), 'BAD_CURSOR');
  const page = xrListArtifacts_(state, "appProperties has { key='xrPart' and value='done' }", cursor || undefined, 15);
  const batches = [];
  for (const file of page.files || []) {
    const p = file.appProperties;
    if (!p || !/^xr-[a-f0-9]{64}$/.test(p.xrKey) || !['PREVIEW', 'VALIDATED'].includes(p.state)) continue;
    const parts = xrArtifacts_(state, p.xrKey);
    if (!parts.done || !parts.json || !parts.html || parts.done.id !== file.id ||
        p.jsonCheck !== parts.json.md5Checksum || p.htmlCheck !== parts.html.md5Checksum) continue;
    batches.push({ run: p.run, received: p.received, state: p.state,
      html: xrDriveLink_(parts.html.id), json: xrDriveLink_(parts.json.id) });
  }
  batches.sort((a, b) => b.received.localeCompare(a.received));
  return { batches, next: page.nextPageToken || null };
}

function xrDriveLink_(id) {
  xrAssert_(/^[A-Za-z0-9_-]{1,200}$/.test(id), 'BAD_ARCHIVE_ID');
  return 'https://drive.google.com/open?id=' + id;
}
