const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { load, batch, plain, config, receive, owner, envelope } = require('./fixture.cjs');

function harness() {
  const props = new Map();
  const files = new Map();
  const triggers = new Map();
  const messages = new Map();
  const calls = [];
  let serial = 0;
  let container = 'synthetic-sheet';
  let script = 'synthetic-script';
  let viewers = [];
  let hold = false;
  let offset = 0;
  const fault = { html:false, message:null, file:null, page:false, delay:0 };
  const currentUser = {getEmail:() => owner};
  const menu = {addItem:() => menu,addToUi:() => calls.push('menu')};
  const api = load({
    Date: class extends Date { static now() { return receive + 20000 + offset; } },
    SpreadsheetApp: {
      getUi:() => ({createMenu:() => menu}),
      getActiveSpreadsheet:() => ({
        getOwner:() => currentUser, getId:() => container, getEditors:() => [currentUser],
        getSheetByName:() => null,getViewers:() => viewers
      })
    },
    Gmail:{Users:{
      getProfile:() => ({emailAddress:owner}),
      Messages:{
        list:(who, request) => {
          calls.push(['mail-list', request.q, request.pageToken, request.labelIds.join()]);
          if (fault.page) throw Error('QUOTA');
          offset += fault.delay;
          const arr = Array.from(messages.keys());
          const cursor = Number(request.pageToken || 0);
          return {messages:arr.slice(cursor,cursor+2).map(id=>({id})),nextPageToken:cursor+2<arr.length?String(cursor+2):undefined};
        },
        get:(who,id,{format}) => {
          calls.push([format,id]);
          if (fault.message === id) throw Error('QUOTA');
          return messages.get(id);
        }
      }
    }},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:key=>props.get(key) || null,setProperty:(key,value)=>props.set(key,value),
      getKeys:()=>[...props.keys()],deleteProperty:key=>props.delete(key)
    })},
    LockService:{getScriptLock:()=>({tryLock:()=>!hold,releaseLock(){}})},
    ScriptApp:{
      getScriptId:()=>script,
      getProjectTriggers:()=>[...triggers.values()],
      newTrigger:name=>({timeBased:()=>({everyMinutes:()=>({create:()=>{
        const id = 'synthetic-trigger-' + (++serial);
        const trigger = {getUniqueId:()=>id,getHandlerFunction:()=>name};
        triggers.set(id,trigger);
        return trigger;
      }})})}),
      deleteTrigger:trigger=>triggers.delete(trigger.getUniqueId())
    },
    Drive:{Files:{
      get:id=>{
        calls.push(['drive-get',id]);
        return files.get(id);
      },
      list:({q})=>{
        const parent = /'([^']+)' in parents/.exec(q)[1];
        const [property,value] = /key='(\w+)' and value='([^']+)'/.exec(q).slice(1);
        return {files:[...files.values()].filter(file=>file.parents?.includes(parent) && file.appProperties[property] === value)};
      },
      create:(metadata,blob)=>{
        if (metadata.appProperties.xrPart === 'html' && blob.getDataAsString().includes('PREVIEW') && fault.html) {
          fault.html = false;
          throw Error('QUOTA');
        }
        if (fault.file === metadata.appProperties.xrPart) throw Error('QUOTA');
        const data = blob?.getDataAsString();
        const file = {...metadata,id:'synthetic-file-' + (++serial),data,ownedByMe:true,shared:false};
        if (data) file.md5Checksum=createHash('md5').update(data).digest('hex');
        files.set(file.id,file);
        return file;
      }
    }}
  });
  return {api,props,files,triggers,messages,calls,fault,
    copy(){container='synthetic-copy';script='synthetic-copy-script';},
    share(){viewers=[{getEmail:()=> 'viewer@example.invalid'}];},
    locked(value){hold=value;}};
}
const stateOf = api => api.xrRead_('XR_LITE_STATE_V1');
const input = {topic:'Synthetic tools',handles:'example_feed',timezone:'UTC',schedule_times:['10:00'],language:'en'};
function configured(h) {
  assert.equal(h.api.xrUi('setup').mode,'PAUSED');
  assert.ok(h.api.xrUi('configure',input).prompt);
  const state = stateOf(h.api);
  const cfg = {...h.api.xrConfig_(input),roster_rev:state.revision};
  state.created=receive-86400000;
  state.revisionSince=state.created;
  const snapshotKey = 'XR_LITE_SNAPSHOT_' + state.revision;
  h.props.set(snapshotKey, JSON.stringify({...JSON.parse(h.props.get(snapshotKey)),created:state.created}));
  h.api.xrSave_(state);
  return {state,cfg};
}

test('P3-01: independent paused setup, copy confirmation, no old folder access, locks and sharing', () => {
  const h = harness(), {api} = h;
  api.onOpen();
  assert.deepEqual(h.calls,['menu']);
  h.props.set('XL_FOLDER_ID','production-placeholder');
  h.props.set('XL_SENDER','synthetic@example.invalid');
  assert.equal(api.xrUi('setup').mode,'PAUSED');
  let original=stateOf(api);
  assert.equal(api.xrUi('setup').mode,'PAUSED');
  assert.equal(h.files.size,1);
  assert.equal(api.xrUi('selftest').selftest,'PASS');
  assert.equal(h.files.size,1);
  assert.equal(h.triggers.size,0);
  h.copy();
  assert.equal(api.xrUi('status').copied,true);
  assert.equal(api.xrUi('setup').error,'COPIED_STATE_CONFIRM');
  h.calls.length=0;
  assert.equal(api.xrUi('setup',{reset:true}).mode,'PAUSED');
  assert.notEqual(stateOf(api).instance,original.instance);
  assert.ok(!h.calls.some(call=>call[1]===original.folder));
  h.locked(true);
  assert.equal(api.xrUi('status').error,'BUSY');
  h.locked(false);
  h.share();
  assert.equal(api.xrUi('status').error,'PRIVATE_OWNER_REQUIRED');
});

test('P2-05/06: only matching mail fetches body; dual-file retry and dedupe, history checks integrity', () => {
  const h=harness(),{api}=h;
  const {state,cfg}=configured(h);
  const wrong=api.xrSubject_(state.instance,'R'+'8'.repeat(24));
  const subject=api.xrSubject_(state.instance,cfg.roster_rev);
  const add=(id,opts)=>h.messages.set(id,envelope(api,cfg,{id,subject,...opts}));
  add('foreign',{labels:['INBOX']});
  add('unknown-revision',{subject:wrong});
  add('accepted',{});
  h.fault.html=true;
  api.xrUi('check');
  assert.equal([...h.files.values()].filter(f=>f.appProperties.xrPart==='json').length,2);
  assert.equal(api.xrUi('history').batches.length,0);
  assert.ok(!h.calls.some(call=>call[0]==='full' && ['foreign','unknown-revision'].includes(call[1])));
  api.xrUi('check');
  assert.equal(api.xrUi('history').batches.length,1);
  const count=h.files.size;
  api.xrUi('check');
  assert.equal(h.files.size,count);
  const acceptedHtml = [...h.files.values()].find(f=>f.appProperties.xrPart==='html' && f.data.includes('PREVIEW'));
  acceptedHtml.md5Checksum='changed';
  assert.equal(api.xrUi('history').batches.length,0);
});

test('P2-01/08: old snapshot, persistent pagination, bounded retries and recovery', () => {
  const h=harness(),{api}=h;
  const {state,cfg}=configured(h);
  api.xrUi('configure',{...input,topic:'New synthetic topic'});
  const subject=api.xrSubject_(state.instance,cfg.roster_rev);
  for(let i=0;i<10;i++) {
    const id='synthetic-'+i;
    h.messages.set(id,envelope(api,cfg,{id,subject}));
  }
  h.fault.page=true;
  assert.equal(api.xrUi('check').error,'QUOTA');
  h.fault.page=false;
  h.fault.delay=211000;
  const metadataCalls=h.calls.filter(call=>call[0]==='metadata').length;
  api.xrUi('check');
  assert.equal(h.calls.filter(call=>call[0]==='metadata').length,metadataCalls);
  h.fault.delay=0;
  h.fault.message='synthetic-0';
  api.xrUi('check');
  api.xrUi('check');
  api.xrUi('check');
  assert.ok(stateOf(api).cursor);
  assert.equal(stateOf(api).deferred.length,1);
  assert.ok(h.calls.some(call=>call[0]==='mail-list' && call[2]==='2'));
  h.fault.message=null;
  api.xrUi('check');
  api.xrUi('check');
  assert.equal(api.xrUi('history').batches.length,10);
  assert.equal(stateOf(api).deferred.length,0);
  assert.equal(stateOf(api).real,null);
});

test('challenge plus actual protocol path gates explicit starts in mock, pause and uninstall are scoped', () => {
  const h=harness(),{api}=h;
  const {state,cfg}=configured(h);
  assert.equal(api.xrUi('start',{confirmed:true}).error,'REAL_TEST_REQUIRED');
  assert.match(api.xrUi('challenge').prompt,/XR_TEST_COMPLETE/);
  const challenge=stateOf(api).challenge;
  h.messages.set('mock-challenge',envelope(api,cfg,{id:'mock-challenge',subject:'XR-Lite Test ['+state.instance+']',
    text:'XR_TEST_COMPLETE '+challenge.code,date:challenge.created,labels:['SENT','INBOX']}));
  const testState=stateOf(api);
  api.xrProcessMessage_(testState,'mock-challenge',testState.created,challenge.expires);
  assert.ok(stateOf(api).transport);
  assert.equal(h.files.size,1);
  h.messages.set('mock-live',envelope(api,cfg,{id:'mock-live',date:challenge.created+10,
    subject:api.xrSubject_(state.instance,cfg.roster_rev),text:plain(batch(api,cfg))}));
  api.xrProcessMessage_(stateOf(api),'mock-live',testState.created,challenge.expires);
  assert.ok(stateOf(api).real);
  const other={getUniqueId:()=> 'external',getHandlerFunction:()=> 'other'};
  h.triggers.set('external',other);
  assert.equal(api.xrUi('start',{confirmed:true}).mode,'RUNNING');
  assert.equal(api.xrUi('start',{confirmed:true}).mode,'RUNNING');
  assert.equal(h.triggers.size,2);
  api.xrLiteTick({triggerUid:'external'});
  assert.equal(stateOf(api).lastTrigger,undefined);
  api.xrLiteTick({triggerUid:stateOf(api).trigger});
  assert.ok(stateOf(api).lastTrigger);
  assert.equal(api.xrUi('pause').mode,'PAUSED');
  assert.deepEqual([...h.triggers.keys()],['external']);
  const count=h.files.size;
  assert.equal(api.xrUi('uninstall',{confirmed:true}).mode,'NEW');
  assert.equal(h.files.size,count);
});

test('P4.1: failed collection stays diagnostic; valid empty and nonempty searches can start', () => {
  const cases = [
    [{ posts:0, status:'FAILED', callsPerSource:0 }, 'SEARCH_FAILED'],
    [{ posts:0, status:'FAILED' }, 'SEARCH_FAILED'],
    [{ posts:0, status:'IDENTITY_UNKNOWN' }, 'SEARCH_FAILED'],
    [{ posts:0, status:'UNKNOWN', callsPerSource:0 }, 'SEARCH_FAILED'],
    [{ posts:1, status:'FAILED' }, 'SEARCH_FAILED'],
    [{ posts:0, status:'COMPLETE' }, 'NO_RESULTS'],
    [{ posts:0, status:'UNKNOWN' }, 'NO_RESULTS'],
    [{ posts:1, status:'UNKNOWN' }, 'HAS_RESULTS']
  ];
  for (const [options, outcome] of cases) {
    const h = harness(), {api} = h;
    const {state, cfg} = configured(h);
    state.transport = {at:new Date(receive-1000).toISOString(),sameMessageSentInbox:true};
    api.xrSave_(state);
    const subject = api.xrSubject_(state.instance,cfg.roster_rev);
    h.messages.set('mock-live',envelope(api,cfg,{id:'mock-live',subject,text:plain(batch(api,cfg,options))}));
    api.xrProcessMessage_(state,'mock-live',state.created,receive+1000);
    const status = api.xrUi('status');
    assert.equal(status.transport,true);
    assert.equal(status.lastBatch.outcome,outcome);
    const archive = [...h.files.values()].find(file => file.appProperties.xrPart === 'json');
    const entry = JSON.parse(archive.data);
    assert.equal(entry.state,'PREVIEW');
    assert.equal(entry.collectionOutcome,outcome);
    assert.ok(entry.batch.cov[0].reason);
    const start = api.xrUi('start',{confirmed:true});
    if (outcome === 'SEARCH_FAILED') {
      assert.equal(status.real,false);
      assert.equal(start.error,'REAL_TEST_REQUIRED');
      assert.equal(h.triggers.size,0);
    } else {
      assert.equal(status.real,true);
      assert.equal(start.mode,'RUNNING');
      assert.equal(h.triggers.size,1);
      h.messages.set('later-failed',envelope(api,cfg,{id:'later-failed', subject, date:receive+100,
        text:plain(batch(api,cfg,{posts:0,status:'FAILED',callsPerSource:0}))}));
      api.xrProcessMessage_(state,'later-failed',state.created,receive+1000);
      assert.equal(api.xrUi('status').lastBatch.outcome,'SEARCH_FAILED');
      assert.equal(api.xrUi('status').real,true);
    }
  }
});

test('P4.1: legacy rc.1 acceptance evidence cannot unlock a trigger', () => {
  const h = harness(), {api} = h;
  const {state} = configured(h);
  state.transport = {at:new Date(receive-1000).toISOString()};
  state.real = {revision:state.revision,at:new Date(receive).toISOString()};
  state.mode = 'RUNNING';
  state.trigger = 'synthetic-legacy-trigger';
  api.xrSave_(state);
  assert.equal(api.xrUi('status').real,false);
  assert.equal(api.xrUi('start',{confirmed:true}).error,'REAL_TEST_REQUIRED');
  api.xrLiteTick({triggerUid:state.trigger});
  assert.equal(stateOf(api).lastTrigger,undefined);
});
