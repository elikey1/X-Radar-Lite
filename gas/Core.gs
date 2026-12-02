/* XR-MAIL/1 deterministic parsing, adapted from the V0.5.2 core. */
const XR_HEADERS = {
  XR_META: ['type','version','run_id','test_data','roster_rev','window_start','window_end','sources','posts','calls'],
  XR_POST: ['type','post_id','author','published_at','kind','parent_id','grade','project','task','summary','evidence','url'],
  XR_COV: ['type','author','calls','raw_count','in_window','cap_hit','status','boundary','reason'],
  XR_END: ['type','run_id','posts','sources','calls','marker']
};
function xrAssert_(ok, code) { if (!ok) throw new Error(code); }
function xrText_(s) {
  return String(s).replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]*>/g,'')
    .replace(/&(#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/gi,(m,k)=>{
      const v={nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
      if(k[0]==='#'){const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):m;}return v[k.toLowerCase()]||m;
    }).replace(/\s+/g,' ').trim();
}
function xrRows_(html, headers = false) {
  xrAssert_(typeof html==='string' && html.length<=2500000,'BODY_LIMIT');
  const clean=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  // Innermost rows only: Gmail wrapper tables may contain nested tables.
  const rows=[]; const re=/<tr\b[^>]*>((?:(?!<tr\b)[\s\S])*?)<\/tr\s*>/gi;
  let m; while((m=re.exec(clean))!==null){
    const cells=[];const cr=/<(td|th)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;let c;
    while((c=cr.exec(m[1]))!==null) cells.push(xrText_(c[2]));
    if(cells.length && (/^XR_(META|POST|COV|END)$/.test(cells[0]) || (headers && (cells[0] === 'type' || /^XR_[A-Z0-9_]+$/.test(cells[0]))))) rows.push(cells);
  }return rows;
}
function xrInt_(s,max){xrAssert_(/^(0|[1-9]\d*)$/.test(s)&&Number(s)<=max,'BAD_INT');return Number(s);}
function xrTime_(s){xrAssert_(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s),'BAD_UTC');const t=Date.parse(s);xrAssert_(Number.isFinite(t)&&new Date(t).toISOString().replace('.000','')===s,'BAD_UTC');return t;}
function xrIdTime_(id) {
  xrAssert_(typeof id === 'string' && /^\d{15,20}$/.test(id), 'BAD_POST_ID');
  // Exact decimal long division by 2^22, without BigInt literals.
  const divisor = 4194304;
  let quotient = 0, remainder = 0;
  for (let i = 0; i < id.length; i++) {
    const value = remainder * 10 + Number(id.charAt(i));
    const digit = Math.floor(value / divisor);
    remainder = value % divisor;
    quotient = quotient * 10 + digit;
  }
  return quotient + 1288834974657;
}
function xrObj_(row){const h=XR_HEADERS[row[0]];xrAssert_(h&&row.length===h.length,'BAD_COLUMNS_'+row[0]);return Object.fromEntries(h.map((k,i)=>[k,row[i]]));}
function xrParseRows_(input, opts) {
  const rows = input.map(xrObj_);xrAssert_(rows.length>=3,'NO_PROTOCOL_ROWS');
  xrAssert_(rows[0].type==='XR_META'&&rows[rows.length-1].type==='XR_END','MISSING_BOUNDARY');
  xrAssert_(rows.filter(x=>x.type==='XR_META').length===1&&rows.filter(x=>x.type==='XR_END').length===1,'MULTIPLE_BATCHES');
  const m=rows[0], e=rows[rows.length-1];
  const firstCov = rows.findIndex(r => r.type === 'XR_COV');
  xrAssert_(firstCov > 0 && rows.slice(1, firstCov).every(r => r.type === 'XR_POST') &&
    rows.slice(firstCov, -1).every(r => r.type === 'XR_COV'), 'ROW_ORDER');const posts=rows.filter(x=>x.type==='XR_POST'), cov=rows.filter(x=>x.type==='XR_COV');
  xrAssert_(m.version==='1'&&m.roster_rev===opts.roster_rev,'BAD_VERSION');
  xrAssert_(m.test_data==='true'||m.test_data==='false','BAD_TEST_FLAG');
  const test=m.test_data==='true';xrAssert_(test===opts.test,'WRONG_MODE');
  xrAssert_(test?/^XR-TEST-[A-Z0-9-]{1,50}$/.test(m.run_id):/^XR-\d{8}-(AM|PM)$/.test(m.run_id),'BAD_RUN_ID');
  const start=xrTime_(m.window_start), end=xrTime_(m.window_end);
  xrAssert_(end-start===86400000,'BAD_WINDOW');
  if (!test) xrAssert_(m.run_id === xrSlot_(end, opts.timezone), 'RUN_SLOT_MISMATCH');
  if(opts.now!==undefined) xrAssert_(end<=opts.now+5*60000 && end>=opts.now-15*86400000,'RUN_TIME_OUT_OF_RANGE');
  xrAssert_(e.run_id===m.run_id&&e.marker==='XR_END_V1','BAD_END');
  const n=xrInt_(m.posts,500), s=xrInt_(m.sources,23), calls=xrInt_(m.calls,opts.max_calls);
  xrAssert_(n===posts.length&&s===cov.length&&e.posts===m.posts&&e.sources===m.sources&&e.calls===m.calls,'COUNT_MISMATCH');
  const expected=opts.handles;const handles=new Set(expected.map(x=>x.toLowerCase()));xrAssert_(s===handles.size,'ROSTER_COUNT');
  const ids=new Set(), seen=new Set(), counts=Object.create(null);let sum=0;
  posts.forEach(p=>{
    const h=p.author.toLowerCase();xrAssert_(handles.has(h),'UNKNOWN_AUTHOR');xrAssert_(!ids.has(p.post_id),'DUPLICATE_POST');ids.add(p.post_id);counts[h]=(counts[h]||0)+1;
    const ts=xrTime_(p.published_at);xrAssert_(ts>=start&&ts<end,'POST_OUTSIDE_WINDOW');xrAssert_(Math.abs(xrIdTime_(p.post_id)-ts)<60000,'SNOWFLAKE_MISMATCH');
    xrAssert_(['original','quote','reply'].includes(p.kind),'BAD_KIND');
    xrAssert_(p.parent_id==='-'||/^\d{15,20}$/.test(p.parent_id),'BAD_PARENT');
    xrAssert_(p.kind!=='reply'||p.parent_id!=='-','REPLY_PARENT_REQUIRED');
    xrAssert_(['A','B','C','D','U'].includes(p.grade),'BAD_GRADE');
    xrAssert_(['author_claim','demo','repost_claim','unknown'].includes(p.evidence),'BAD_EVIDENCE');
    xrAssert_(p.summary.length>0&&p.summary.length<=160&&p.project.length<=100&&p.task.length<=100,'TEXT_LIMIT');
    xrAssert_(!['A','B'].includes(p.grade)||(p.project.length>0&&p.task.length>0&&p.project!=='-'&&p.task!=='-'),'MISSING_CANDIDATE_FIELDS');
    const match=/^https:\/\/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d{15,20})\/?(?:\?[^#\s]*)?$/.exec(p.url);
    xrAssert_(match&&match[1].toLowerCase()===h&&match[2]===p.post_id,'BAD_URL');p.url='https://x.com/'+p.author+'/status/'+p.post_id;
  });
  cov.forEach(c=>{
    const h=c.author.toLowerCase();xrAssert_(handles.has(h)&&!seen.has(h),'COVERAGE_ROSTER');seen.add(h);
    const k=xrInt_(c.calls,35), raw=xrInt_(c.raw_count,500), inside=xrInt_(c.in_window,500);sum+=k;
    xrAssert_(raw>=inside&&inside===(counts[h]||0),'COVERAGE_COUNT');
    xrAssert_(['yes','no','unknown'].includes(c.cap_hit),'BAD_CAP');
    xrAssert_(['COMPLETE','EMPTY_COMPLETE','PARTIAL','UNKNOWN','FAILED','IDENTITY_UNKNOWN'].includes(c.status),'BAD_STATUS');
    xrAssert_(c.reason.length>0&&c.reason.length<=160,'COVERAGE_REASON');
    if(c.boundary!=='-') xrTime_(c.boundary);
    if(c.status==='COMPLETE'||c.status==='EMPTY_COMPLETE'){
      xrAssert_(c.boundary!=='-'&&xrTime_(c.boundary)<=start&&c.cap_hit==='no'&&k>=1,'UNPROVEN_COMPLETE');
      xrAssert_(c.status==='EMPTY_COMPLETE'?inside===0:inside>0,'EMPTY_STATUS');
      // Evidence is model-reported, never independently certified by this parser.
      c.claimed_status=c.status;c.status='UNKNOWN';
    }else c.claimed_status=c.status;
    xrAssert_(k>=1||['FAILED','UNKNOWN','IDENTITY_UNKNOWN'].includes(c.status),'NO_SEARCH');
    xrAssert_(c.cap_hit!=='yes'||['PARTIAL','FAILED','IDENTITY_UNKNOWN'].includes(c.status),'CAP_STATUS');
  });
  xrAssert_(sum===calls&&seen.size===handles.size,'CALLS_OR_ROSTER_MISMATCH');
  return {meta:m,posts,cov};
}
function xlEsc_(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function xlMarkdownRows_(text){
  xrAssert_(typeof text==='string'&&text.length<=2500000,'BODY_LIMIT');
  const out=[];
  text.split(/\r?\n/).forEach(line=>{
    let t=line.trim().replace(/^\\\|/,'|').replace(/\\\s*$/,'').trim();
    if(!/^\|\s*(?:type|XR_[A-Z0-9_]+)\s*\|/.test(t))return;
    if(t.endsWith('|'))t=t.slice(0,-1);
    out.push(t.slice(1).split('|').map(x=>x.trim()));
  });return out;
}
function xlHtmlLines_(html){
  return String(html).replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
    .replace(/<br\b[^>]*>/gi,'\n').replace(/<\/(div|p|li|pre|h[1-6]|blockquote)\s*>/gi,'\n')
    .split('\n').map(xrText_).join('\n');
}
function xlNormalizeRows_(rows){return rows.map(row=>{
  const r=row.slice();
  if(r[0]==='XR_POST'&&r.length===12){
    // Only normalize a literal URL link when label and target agree.
    const a=/^\[(https:\/\/[^\s\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(r[11]);
    if(a&&a[1]===a[2])r[11]=a[2];
    const b=/^\[([^\]]+)\]\(https?:\/\/[^\s)]+\)$/.exec(r[7]);if(b)r[7]=b[1];
  }return r;
});}
function xlExtract_(body){
  xrAssert_(body.html.length+body.plain.length<=2500000,'BODY_LIMIT');
  const reps=[['HTML_TABLE',body.html?xrRows_(body.html, true):[]],['PLAIN_MARKDOWN',body.plain?xlMarkdownRows_(body.plain):[]],['HTML_MARKDOWN',body.html?xlMarkdownRows_(xlHtmlLines_(body.html)):[]]]
    .map(x=>({format:x[0],rows:xlNormalizeRows_(x[1])})).filter(x=>x.rows.length);
  reps.sort((a,b)=>b.rows.length-a.rows.length);
  const first=reps[0]||{format:'NONE',rows:[]};
  // Never combine representations or infer missing data. Conflicting MIME alternatives remain quarantined.
  const conflict=reps.some(x=>JSON.stringify(x.rows)!==JSON.stringify(first.rows));
  const raw=first.format==='PLAIN_MARKDOWN'?body.plain:xlHtmlLines_(body.html);
  const marker = raw.search(/^\s*XR_BEGIN_V1\s*$/m);
  const firstRow = body.html && first.format === 'HTML_TABLE'
    ? body.html.search(/<t[dh]\b[^>]*>\s*XR_META\s*<\/t[dh]>/i) : raw.search(/^\s*\|\s*XR_META\s*\|/m);
  const beginBeforeRows = firstRow >= 0 && (first.format === 'HTML_TABLE'
    ? body.html.indexOf('XR_BEGIN_V1') < firstRow : marker >= 0 && marker < firstRow);
  return {format:first.format,rows:first.rows,conflict,begin:beginBeforeRows && raw.split(/\r?\n/).filter(line => line.trim() === 'XR_BEGIN_V1').length === 1};
}

function xrCheckHeaders_(rows) {
  const expected = Object.entries(XR_HEADERS);
  let table = -1;
  const records = [];
  for (const row of rows) {
    if (row[0] === 'type') {
      const header = expected[++table]?.[1];
      xrAssert_(header && header.length === row.length && header.every((key, i) => key === row[i]), 'BAD_TABLE_HEADER');
    } else {
      xrAssert_(expected[table]?.[0] === row[0], 'ROW_ORDER');
      records.push(row);
    }
  }
  xrAssert_(table === expected.length - 1, 'BAD_TABLE_HEADER');
  return records;
}

function xrAnalyze_(body, config, received, test) {
  try {
    const extracted = xlExtract_(body);
    xrAssert_(!extracted.conflict, 'MIME_CONFLICT');
    xrAssert_(extracted.begin, 'MISSING_BEGIN');
    const batch = xrParseRows_(xrCheckHeaders_(extracted.rows), {
      ...config, test: !!test, now: received
    });
    return { state: test ? 'TEST' : 'PREVIEW', batch, format: extracted.format,
      ...(!test && { collectionOutcome: xrCollectionOutcome_(batch) }) };
  } catch (error) {
    const code = /^[A-Z0-9_]{1,45}$/.test(error.message) ? error.message : 'PARSE_FAILED';
    return { state: 'QUARANTINE', error: code };
  }
}

function xrCollectionOutcome_(batch) {
  const searched = batch.cov.filter(receipt => Number(receipt.calls) > 0 &&
    !['FAILED', 'IDENTITY_UNKNOWN'].includes(receipt.status));
  if (!searched.length) return 'SEARCH_FAILED';
  if (!batch.posts.length) return 'NO_RESULTS';
  return searched.some(receipt => Number(receipt.in_window) > 0) ? 'HAS_RESULTS' : 'SEARCH_FAILED';
}

function xrLocalClock_(timestamp, timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(timestamp).map(part => [part.type, part.value]));
  return { day: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute };
}

function xrSlot_(timestamp, timezone) {
  const local = xrLocalClock_(timestamp, timezone);
  return 'XR-' + local.day.replace(/-/g, '') + (local.time < '16:00' ? '-AM' : '-PM');
}

function xrSelfTest_() {
  const cfg = { test: true, timezone: 'UTC', max_calls: 2, handles: ['synthetic_check'], roster_rev: 'SYNTHETIC' };
  const run = 'XR-TEST-SYNTHETIC';
  const records = {
    XR_META: [['XR_META', '1', run, 'true', 'SYNTHETIC', '2026-01-17T10:00:00Z', '2026-01-18T10:00:00Z', '1', '0', '1']],
    XR_POST: [],
    XR_COV: [['XR_COV', 'synthetic_check', '1', '0', '0', 'no', 'UNKNOWN', '-', 'Synthetic check']],
    XR_END: [['XR_END', run, '0', '1', '1', 'XR_END_V1']]
  };
  const plain = 'XR_BEGIN_V1\n' + Object.entries(XR_HEADERS).map(([type, header]) =>
    [header, header.map(() => '---'), ...records[type]].map(row => '| ' + row.join(' | ') + ' |').join('\n')).join('\n\n');
  const test = xrAnalyze_({plain, html: ''}, cfg, Date.parse('2026-01-18T10:01:00Z'), true);
  xrAssert_(test.state === 'TEST' && test.batch.posts.length === 0 && test.batch.cov.length === 1, 'SYNTHETIC_SELF_CHECK_FAILED');
}
