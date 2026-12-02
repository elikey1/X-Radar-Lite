const fs = require('node:fs');
const path = require('node:path');
const { load, config, batch, plain, receive } = require('../tests/fixture.cjs');

const api = load();
const cfg = config(api);
const result = api.xrAnalyze_({ plain: plain(batch(api, cfg, {test:true, posts:3})), html:'' }, cfg, receive, true);
if (result.state !== 'TEST') throw Error(result.error || 'DEMO_FAILED');
/* The demonstration has synthetic post IDs, so it has no outbound post links. */
for (const post of result.batch.posts) post.url = '';
fs.writeFileSync(path.resolve(__dirname, '../demo/index.html'), api.xrReport_({
  ...result, received:new Date(receive).toISOString(), language:'zh', timezone:'UTC'
}));
