const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, config, batch, plain, html, receive, owner, instance, envelope } = require('./fixture.cjs');
const api = load();

function analyze(tables, cfg, options = {}) {
  return api.xrAnalyze_({ plain: plain(tables), html: '' }, cfg, receive, !!options.test);
}

test('P2-01: dynamic rosters, order, revisions, safe author counters', () => {
  for (const n of [1,3,23]) {
    const cfg = config(api, Array.from({length:n}, (_, i) => 'synthetic_' + i));
    const parsed = analyze(batch(api, cfg), cfg);
    assert.equal(parsed.state, 'PREVIEW');
    assert.equal(parsed.batch.cov.length, n);
  }
  const cfg = config(api, ['@Example_Feed','example_feed','constructor']);
  assert.equal(JSON.stringify(cfg.handles), '["example_feed","constructor"]');
  assert.notEqual(api.xrRevision_(cfg), api.xrRevision_(config(api)));
  assert.equal(api.xrRevision_(cfg), api.xrRevision_(config(api, ['example_feed','constructor'])));
  assert.equal(analyze(batch(api, cfg), cfg).state, 'PREVIEW');
  assert.throws(() => config(api, []), /BAD_HANDLES/);
  assert.throws(() => config(api, Array(24).fill('').map((_, i) => 'acct' + i)), /BAD_HANDLES/);
});

test('P2-02: local day and 16:00 slots, DST, UTC seconds, upper bound', () => {
  const cfg = config(api);
  const slot = (date, zone) => api.xrSlot_(Date.parse(date), zone);
  assert.equal(slot('2026-01-01T07:59:59Z','Asia/Shanghai'),'XR-20260101-AM');
  assert.equal(slot('2026-01-01T08:00:00Z','Asia/Shanghai'),'XR-20260101-PM');
  assert.equal(slot('2026-01-01T17:00:00Z','Asia/Shanghai'),'XR-20260102-AM');
  assert.equal(slot('2026-03-07T20:00:00Z','America/New_York'),'XR-20260307-AM');
  assert.equal(slot('2026-03-08T20:00:00Z','America/New_York'),'XR-20260308-PM');
  assert.equal(slot('2026-11-01T20:00:00Z','America/New_York'),'XR-20261101-AM');
  const tables = batch(api, cfg);
  tables[1][1][3] = '2026-01-18T10:00:00Z';
  assert.equal(analyze(tables, cfg).error,'POST_OUTSIDE_WINDOW');
  tables[1][1][3] = '2026-01-17T10:00:00Z';
  const id = String(BigInt(Date.parse(tables[1][1][3]) - 1288834974657) << 22n);
  tables[1][1][1] = id;
  tables[1][1][11] = 'https://x.com/' + cfg.handles[0] + '/status/' + id;
  assert.equal(analyze(tables, cfg).state,'PREVIEW');
  tables[0][1][5] = '2026-01-17T10:00:01Z';
  assert.equal(analyze(tables, cfg).error,'BAD_WINDOW');
  const delayed = api.xrAnalyze_({html:'',plain:plain(batch(api,cfg))},cfg,receive + 12 * 3600000,false);
  assert.equal(delayed.batch.meta.run_id, 'XR-20260118-AM');
});

test('P2-03: exact headers, truncation, duplicate, unsupported URL and MIME conflict', () => {
  const cfg = config(api);
  const badHeader = batch(api, cfg);
  badHeader[1][0] = [...badHeader[1][0]].reverse();
  const duplicate = batch(api, cfg,{posts:2});
  duplicate[1][2] = duplicate[1][1].slice();
  const count = batch(api, cfg);
  count[3][1][2] = '2';
  const malformed = batch(api, cfg);
  malformed[1][1][1] = '01234';
  const evil = batch(api, cfg);
  evil[1][1][11] = 'https://x.com.evil.invalid/example/status/123';
  const missing = batch(api,cfg).slice(0,3);
  for (const data of [badHeader, duplicate, count, malformed, evil, missing]) {
    assert.equal(analyze(data, cfg).state,'QUARANTINE');
  }
  const good = batch(api,cfg);
  assert.equal(api.xrAnalyze_({plain:plain(good),html:html(good)},cfg,receive,false).state,'PREVIEW');
  assert.equal(api.xrAnalyze_({plain:plain(good),html:html(count)},cfg,receive,false).error,'MIME_CONFLICT');
  assert.equal(api.xrAnalyze_({plain:'',html:html(good)},cfg,receive,false).state,'PREVIEW');
  assert.equal(api.xrAnalyze_({plain:plain(good).replace('XR_BEGIN_V1','START'),html:''},cfg,receive,false).error,'MISSING_BEGIN');
});

test('P2-04: no independent coverage, synthetic kept out of production', () => {
  const cfg = config(api);
  const result = analyze(batch(api,cfg,{status:'COMPLETE'}),cfg);
  assert.equal(result.state,'PREVIEW');
  assert.equal(result.batch.cov[0].status,'UNKNOWN');
  assert.equal(result.batch.cov[0].claimed_status,'COMPLETE');
  const synthetic = batch(api,cfg,{test:true});
  assert.equal(analyze(synthetic,cfg).error,'WRONG_MODE');
  assert.equal(analyze(synthetic,cfg,{test:true}).state,'TEST');
});

test('P2-05: precise per-message SENT, From, To, subject, time and label checks', () => {
  const cfg = config(api);
  const state = {owner, instance, created:receive-1000};
  for (const opts of [
    {labels:['INBOX']}, {from:'other@example.invalid'}, {to:owner+', other@example.invalid'},
    {to:'other@example.invalid'}, {labels:['SENT','TRASH']}, {subject:'XR-Lite ['+'c'.repeat(32)+'] ['+cfg.roster_rev+']'},
    {date:receive-2000}, {date:receive+1000}, {subject:api.xrSubject_(instance,cfg.roster_rev)+' trailing'}
  ]) {
    assert.equal(api.xrEnvelope_(envelope(api,cfg,opts),state,receive-2000,receive+1000),null);
  }
  const forged = envelope(api,cfg,{from:'Synthetic <'+owner+'>',labels:['INBOX']});
  assert.equal(api.xrEnvelope_(forged,state,receive-2000,receive+1000),null);
  const good = envelope(api,cfg,{from:'Synthetic <'+owner+'>'});
  assert.equal(api.xrEnvelope_(good,state,receive-2000,receive+1000).revision,cfg.roster_rev);
  good.payload.headers.push({name:'From',value:owner});
  assert.equal(api.xrEnvelope_(good,state,receive-2000,receive+1000),null);
});

test('P2-07: report escape and CSP, safe canonical origin, length limits', () => {
  const cfg = config(api);
  const tables = batch(api,cfg);
  tables[1][1][9] = '<img src=x onerror=alert(1)>';
  tables[1][1][11] = tables[1][1][11].replace('x.com','twitter.com') + '?tracking=1';
  const result = analyze(tables,cfg);
  assert.equal(result.state,'PREVIEW');
  const html = api.xrReport_({...result,received:new Date(receive).toISOString(),timezone:'UTC'});
  assert.match(html,/&lt;img/);
  assert.doesNotMatch(html,/<img|tracking=|<script/);
  assert.match(html,/default-src 'none'/);
  assert.equal(api.xrAnalyze_({plain:'x'.repeat(2500001),html:''},cfg,receive,false).error,'BODY_LIMIT');
  assert.throws(() => api.xrHistory_({}, '../../private'),/BAD_CURSOR/);
  assert.doesNotMatch(Object.values(api.XR_HEADERS).join(),/instance_id/);
});

test('P2-07: console has no Sheets cell or formula write path and manifest has minimal scopes', () => {
  const gas = path.resolve(__dirname, '../gas');
  const manifest = JSON.parse(fs.readFileSync(path.join(gas, 'appsscript.json')));
  assert.deepEqual(manifest.oauthScopes.map(s => s.split('/').pop()).sort(),
    ['drive.file','gmail.readonly','script.scriptapp','spreadsheets.currentonly']);
  const code = fs.readdirSync(gas).filter(file => file.endsWith('.gs'))
    .map(file => fs.readFileSync(path.join(gas,file), 'utf8')).join(' ');
  assert.doesNotMatch(code, /\.set(?:Value|Values|Formula|Formulas)\(|\.appendRow\(|UrlFetchApp|GmailApp/);
  const cfg = config(api);
  const rows = batch(api,cfg);
  rows[1][1][9] = '=SUM(1, 2)';
  const result = analyze(rows,cfg);
  assert.equal(result.batch.posts[0].summary,'=SUM(1, 2)');
  assert.match(api.xrReport_({...result,received:new Date(receive).toISOString()}), /<p>=SUM\(1, 2\)<\/p>/);
});

test('P4.1: generated prompts spell out language, value grades, real data and the unchanged protocol', () => {
  const cfg = config(api);
  const chinese = api.xrPrompt_(cfg, instance, owner);
  const english = api.xrPrompt_({...cfg, language:'en'}, instance, owner);
  assert.match(chinese, /Write project, task, summary, and reason in Simplified Chinese/);
  assert.match(english, /Write project, task, summary, and reason in English/);
  assert.match(chinese, /A: Highly relevant[^\n]*\nB: Worth further research[^\n]*\nC: General information[^\n]*\nD: Low relevance[^\n]*\nU: Insufficient information/);
  assert.match(chinese, /Only include real posts/);
  assert.match(chinese, /test_data=false/);
  assert.match(chinese, /COV row for every configured handle, including failed searches/);
  assert.match(chinese, /Keep the POST header/);
  const headers = chinese.split('\n').filter(line => line.startsWith('| type |'));
  assert.deepEqual(headers, Object.values(api.XR_HEADERS).map(cols => '| ' + cols.join(' | ') + ' |'));
});
