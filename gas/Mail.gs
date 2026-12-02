const XR_POLL_LIMIT = 210000;
const XR_LOOKBACK = 14 * 86400000;

function xrMailbox_() {
  const address = String(Gmail.Users.getProfile('me').emailAddress || '').toLowerCase();
  xrAssert_(xrAddress_(address) === address, 'MAILBOX_UNAVAILABLE');
  return address;
}

function xrAddress_(header) {
  const value = String(header || '').trim();
  const match = /^(?:[^<>,;\r\n]+[ \t]+<([^<>]+)>|([^<>]+))$/.exec(value);
  const address = (match?.[1] || match?.[2] || '').toLowerCase();
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address) ? address : null;
}

function xrHeader_(message, name) {
  const values = (message.payload?.headers || []).filter(h => h.name.toLowerCase() === name);
  return values.length === 1 ? values[0].value : null;
}

function xrEnvelope_(message, state, lower, upper) {
  const date = Number(message.internalDate);
  const subject = xrHeader_(message, 'subject');
  const labels = message.labelIds || [];
  if (!Number.isSafeInteger(date) || date < Math.max(lower, state.created) || date >= upper ||
      !labels.includes('SENT') || labels.some(x => ['TRASH', 'SPAM', 'DRAFT'].includes(x)) ||
      (message.payload?.headers || []).some(h => /^(?:cc|bcc)$/i.test(h.name) && h.value.trim()) ||
      xrAddress_(xrHeader_(message, 'from')) !== state.owner || xrAddress_(xrHeader_(message, 'to')) !== state.owner) return null;
  if (subject === 'XR-Lite Test [' + state.instance + ']') {
    return labels.includes('INBOX') ? { date, challenge: true } : null;
  }
  const route = /^XR-Lite \[([a-f0-9]{32})\] \[(R[a-f0-9]{24})\]$/.exec(subject || '');
  if (!route || route[1] !== state.instance) return null;
  return { date, revision: route[2] };
}

function xrMailBody_(message) {
  const body = { plain: '', html: '' };
  let total = 0;
  let parts = 0;
  function walk(part, depth) {
    xrAssert_(++parts <= 100 && depth <= 12, 'MIME_LIMIT');
    const format = { 'text/plain': 'plain', 'text/html': 'html' }[part.mimeType];
    if (format && !part.filename) {
      const value = part.body || {};
      xrAssert_(Number(value.size || 0) <= 2000000, 'BODY_LIMIT');
      let data = value.data;
      if (!data && value.attachmentId) {
        data = Gmail.Users.Messages.Attachments.get('me', message.id, value.attachmentId).data;
      }
      if (data) {
        total += data.length;
        xrAssert_(total <= 3400000, 'BODY_LIMIT');
        const decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(data.padEnd(Math.ceil(data.length / 4) * 4, '='))).getDataAsString('UTF-8');
        body[format] += (body[format] ? '\n' : '') + decoded;
      }
    }
    for (const child of part.parts || []) walk(child, depth + 1);
  }
  xrAssert_(message.payload, 'MIME_LIMIT');
  walk(message.payload, 0);
  return body;
}

function xrProcessMessage_(state, id, lower, upper) {
  const metadata = Gmail.Users.Messages.get('me', id, {
    format: 'metadata', metadataHeaders: ['From', 'To', 'Cc', 'Bcc', 'Subject']
  });
  const route = xrEnvelope_(metadata, state, lower, upper);
  if (!route) return;
  const config = route.revision && xrSnapshot_(route.revision);
  const received = new Date(route.date).toISOString();
  if (!route.challenge && (!config || route.date < config.created)) {
    xrArchive_(state, id, { state: 'QUARANTINE', error: 'UNKNOWN_OR_EARLY_CONFIG', received });
    return;
  }
  const full = Gmail.Users.Messages.get('me', id, { format: 'full' });
  if (JSON.stringify(xrEnvelope_(full, state, lower, upper)) !== JSON.stringify(route)) return;
  let body;
  try {
    body = xrMailBody_(full);
  } catch (error) {
    if (!['BODY_LIMIT', 'MIME_LIMIT'].includes(error.message)) throw error;
    if (!route.challenge) xrArchive_(state, id, { state: 'QUARANTINE', error: error.message, received });
    return;
  }
  if (route.challenge) {
    const c = state.challenge;
    if (!c || route.date < c.created || route.date > c.expires || Date.now() > c.expires) return;
    const expected = 'XR_TEST_COMPLETE ' + c.code;
    const forms = [body.plain.trim(), xrText_(body.html)].filter(Boolean);
    if (forms.length && forms.every(value => value === expected)) {
      state.transport = { at: received, sameMessageSentInbox: true };
      state.challenge = null;
      xrSave_(state);
    }
    return;
  }
  const result = xrAnalyze_(body, config, route.date, false);
  xrArchive_(state, id, { ...result, received, language: config.language, timezone: config.timezone });
  if (result.state === 'PREVIEW' && route.revision === state.revision && route.date >= state.revisionSince) {
    const end = result.batch.meta.window_end;
    const outcome = result.collectionOutcome;
    if (!state.lastBatch || end > state.lastBatch.end ||
        (end === state.lastBatch.end && received >= state.lastBatch.received)) {
      state.lastBatch = { end, received, run: result.batch.meta.run_id, outcome };
    }
    if (outcome !== 'SEARCH_FAILED' && state.transport && received >= state.transport.at &&
        Date.parse(end) >= state.revisionSince - 300000 &&
        (!state.real || received >= state.real.at)) {
      state.real = { at: received, revision: route.revision, outcome };
    }
    xrSave_(state);
  }
}

function xrCollect_(state) {
  const started = Date.now();
  const lower = Math.max(state.created, started - XR_LOOKBACK);
  let cursor = state.cursor;
  if (!cursor || cursor.upper <= lower || started - cursor.upper > 3 * 86400000) {
    cursor = { lower, upper: started, page: null, index: 0 };
  }
  const q = 'from:me to:me after:' + Math.max(0, Math.floor(cursor.lower / 1000) - 1) +
    ' before:' + (Math.ceil(cursor.upper / 1000) + 1) + ' subject:' + state.instance;
  let processed = 0;
  for (let pages = 0; pages < 4 && Date.now() - started < XR_POLL_LIMIT; pages++) {
    let page;
    try {
      page = Gmail.Users.Messages.list('me', {
        q, labelIds: ['SENT'], maxResults: 20, pageToken: cursor.page || undefined
      });
    } catch (error) {
      if (cursor.page && /(?:invalid|expired).{0,30}(?:page|token)|(?:page|token).{0,30}(?:invalid|expired)/i.test(error.message)) {
        state.cursor = null;
        state.lastError = 'CURSOR_RESET';
        xrSave_(state);
        return processed;
      }
      throw error;
    }
    const messages = page.messages || [];
    for (let index = cursor.index; index < messages.length; index++) {
      if (Date.now() - started >= XR_POLL_LIMIT) return processed;
      const id = messages[index].id;
      try {
        xrProcessMessage_(state, id, cursor.lower, cursor.upper);
        if (state.retry?.id === id) state.retry = null;
        state.deferred = state.deferred.filter(value => value !== id);
      } catch (error) {
        const attempts = state.retry?.id === id ? state.retry.attempts + 1 : 1;
        state.retry = { id, attempts };
        state.lastError = 'MESSAGE_RETRY';
        xrSave_(state);
        if (attempts < 3) return processed;
        if (!state.deferred.includes(id)) state.deferred = [...state.deferred.slice(-29), id];
        state.retry = null;
        state.lastError = 'MESSAGE_DEFERRED';
      }
      cursor.index = index + 1;
      state.cursor = cursor;
      xrSave_(state);
      processed++;
    }
    if (!page.nextPageToken) {
      state.cursor = null;
      state.lastPoll = new Date().toISOString();
      if (!state.deferred.length) state.lastError = null;
      xrSave_(state);
      return processed;
    }
    cursor = { ...cursor, page: page.nextPageToken, index: 0 };
    state.cursor = cursor;
    xrSave_(state);
  }
  return processed;
}
