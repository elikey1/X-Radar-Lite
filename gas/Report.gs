function xrReport_(result) {
  const esc = xlEsc_;
  const zh = result.language === 'zh';
  const batch = result.batch;
  const text = (en, cn) => zh ? cn : en;
  const title = text('X intelligence brief', 'X 情报简报');
  const formatter = new Intl.DateTimeFormat(zh ? 'zh-CN' : 'en-GB', {
    timeZone: result.timezone || 'UTC', dateStyle: 'medium', timeStyle: 'short'
  });
  const time = value => esc(formatter.format(Date.parse(value)));
  const posts = (batch?.posts || []).slice().sort((a, b) => b.published_at.localeCompare(a.published_at));
  const cards = rows => rows.map(p => {
    const url = /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{15,20}$/.test(p.url) ? p.url : null;
    return `<article><p><strong class="grade">${esc(p.grade)}</strong> @${esc(p.author)} · ${time(p.published_at)}</p>
      <h3>${esc(p.project)}</h3><p><strong>${esc(p.task)}</strong></p><p>${esc(p.summary)}</p>
      <p>${esc(p.evidence)}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text('Open X post', '打开原帖')}</a>` : ''}</p></article>`;
  }).join('');
  const coverage = (batch?.cov || []).map(c =>
    `<li>@${esc(c.author)} · ${esc(c.status)} · ${text('reported', '自报')} ${esc(c.claimed_status)} · ${esc(c.reason)}</li>`).join('');
  const demo = result.state === 'TEST';
  const quality = demo ? text('Synthetic demonstration', '合成演示') :
    (batch ? text('Coverage and post claims require independent verification.', '采集覆盖与原帖内容待独立核实。') :
      text('This batch was isolated.', '本批次已隔离。'));
  const outcome = {
    SEARCH_FAILED: text('Email received; collection failed.', '邮件已接收，采集失败。'),
    NO_RESULTS: text('Search produced no posts.', '有效搜索，零结果。'),
    HAS_RESULTS: text('Search produced posts.', '有效搜索，已获得情报。')
  }[result.collectionOutcome];
  return `<!doctype html><html lang="${zh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5f5ef;color:#13312a;font:16px/1.55 system-ui,sans-serif}main{max-width:1056px;margin:auto;padding:24px}header{background:#13312a;color:white;padding:clamp(22px,5vw,52px);border-radius:20px}header strong,.grade{color:#13312a;background:#d9f24b;border-radius:6px;padding:4px 9px}h1{margin:12px 0;font-size:clamp(28px,6vw,54px);line-height:1.12}h2{font-size:22px}.notice,article,details{background:white;border:1px solid #dce3d9;border-radius:12px;padding:16px;margin:16px 0;overflow-wrap:anywhere}.notice{border-left:5px solid #aa642b}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px}.cards article{margin:0}a{color:#176145}summary{cursor:pointer;font-weight:650}
</style></head><body><main><header><strong>X-Radar Lite</strong><h1>${title}</h1><div>${esc(result.state)} · ${time(result.received)} · ${esc(result.timezone || 'UTC')}</div></header>
<div class="notice">${outcome ? outcome + ' ' : ''}${quality}${result.error ? ' ' + esc(result.error) : ''}</div>
${batch ? `<p>${esc(batch.meta.run_id)} · ${time(batch.meta.window_start)} — ${time(batch.meta.window_end)}</p>
<p>${posts.length} ${text('posts', '条帖子')} · ${batch.cov.length} ${text('sources', '个信源')}</p>
<h2>${text('A/B highlights', 'A/B 重点')}</h2><div class="cards">${cards(posts.filter(p => ['A','B'].includes(p.grade))) || '<p>—</p>'}</div>
${['A','B','C','D','U'].map(grade => `<details><summary>${grade} · ${posts.filter(p=>p.grade===grade).length}</summary><div class="cards">${cards(posts.filter(p=>p.grade===grade))}</div></details>`).join('')}
<details><summary>${text('Source coverage', '信源回执')}</summary><ul>${coverage}</ul></details>` : ''}
</main></body></html>`;
}
