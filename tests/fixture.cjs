const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const gas = path.resolve(__dirname, '../gas');
const codes = fs.readdirSync(gas).filter(name => name.endsWith('.gs')).map(name => fs.readFileSync(path.join(gas, name), 'utf8'));

function load(services = {}) {
  const context = vm.createContext({
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5' },
      computeDigest: (type, text) => Array.from(crypto.createHash(type).update(text).digest()),
      getUuid: () => crypto.randomUUID(),
      base64DecodeWebSafe: input => Array.from(Buffer.from(input, 'base64url')),
      newBlob: input => ({
        getDataAsString: () => typeof input === 'string' ? input : Buffer.from(input).toString('utf8')
      })
    },
    ...services
  });
  const names = ['XR_HEADERS', 'xrAnalyze_', 'xrConfig_', 'xrRevision_', 'xrSlot_', 'xrSubject_', 'xrPrompt_', 'xrReport_', 'xrRead_', 'xrSave_', 'xrEnvelope_', 'xrArchive_', 'xrHistory_', 'xrCollect_', 'xrProcessMessage_', 'xrLiteTick', 'xrUi', 'onOpen', 'xrParseRows_', 'xrRows_', 'xlExtract_'];
  return vm.runInContext(codes.join('\n') + '\n({' + names.join(',') + '})', context);
}
const time = '2026-01-18T10:00:00Z';
const receive = Date.parse(time) + 60000;
const owner = 'synthetic@example.invalid';
const instance = 'a'.repeat(32);
const revision = 'R' + 'b'.repeat(24);
function config(api, handles = ['sample_one','sample_two','sample_three']) {
  return { ...api.xrConfig_({ topic: 'Synthetic open-source tools', handles, timezone: 'UTC', schedule_times: ['10:00','22:00'], language: 'zh' }), roster_rev: revision };
}

function batch(api, cfg, options = {}) {
  const { test = false, posts = 1, status = 'UNKNOWN', callsPerSource = 1 } = options;
  const run = test ? 'XR-TEST-SYNTHETIC' : 'XR-20260118-AM';
  const timestamp = '2026-01-18T09:59:00Z';
  const cover = cfg.handles.map((author, index) => {
    const count = index === 0 ? posts : 0;
    const complete = status === 'COMPLETE';
    return ['XR_COV', author, String(callsPerSource), String(count), String(count), 'no',
      complete && !count ? 'EMPTY_COMPLETE' : status, complete ? '2026-01-17T10:00:00Z' : '-', 'Synthetic coverage receipt'];
  });
  const records = Array.from({length:posts}, (_, index) => {
    const id = String((BigInt(Date.parse(timestamp) - 1288834974657) << 22n) + BigInt(index));
    const grade = ['A','B','C'][index % 3];
    return ['XR_POST', id, cfg.handles[0], timestamp, 'original', '-', grade,
      ['Reusable Agent workflow', 'Modular chart toolkit', 'Packaging notes'][index % 3],
      ['Compare task handoff steps', 'Try the offline module', 'Review a synthetic example'][index % 3],
      ['A synthetic post about reusable steps.', 'A synthetic example of an offline chart.', 'A synthetic note about release files.'][index % 3],
      'demo', 'https://x.com/' + cfg.handles[0] + '/status/' + id];
  });
  const calls = String(cover.length * callsPerSource);
  return [
    [api.XR_HEADERS.XR_META, ['XR_META','1',run,String(test),cfg.roster_rev,'2026-01-17T10:00:00Z', time,String(cover.length),String(posts),calls]],
    [api.XR_HEADERS.XR_POST, ...records],
    [api.XR_HEADERS.XR_COV, ...cover],
    [api.XR_HEADERS.XR_END, ['XR_END',run,String(posts),String(cover.length),calls,'XR_END_V1']]
  ];
}

function plain(tables) {
  return 'XR_BEGIN_V1\n' + tables.map(([head, ...rows]) =>
    [head, head.map(() => '---'), ...rows].map(r => '| ' + r.join(' | ') + ' |').join('\n')).join('\n\n');
}

function html(tables) {
  const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return '<p>XR_BEGIN_V1</p>' + tables.map(table => '<table>' + table.map((row, i) =>
    '<tr>' + row.map(cell => i ? '<td>' + esc(cell) + '</td>' : '<th>' + esc(cell) + '</th>').join('') + '</tr>').join('') + '</table>').join('');
}

function envelope(api, cfg, overrides = {}) {
  const { text = plain(batch(api, cfg)), from = owner, to = owner,
    subject = api.xrSubject_(instance, cfg.roster_rev), labels = ['SENT','INBOX'], date = receive, id = 'synthetic-mail' } = overrides;
  return { id, internalDate: String(date), labelIds: labels, payload: { mimeType:'text/plain',
    headers: [{name:'From',value:from}, {name:'To',value:to}, {name:'Subject',value:subject}],
    body: {size:Buffer.byteLength(text), data: Buffer.from(text).toString('base64url')} } };
}

module.exports = { load, batch, plain, html, config, time, receive, owner, instance, revision, envelope };
