const XR_STATE = 'XR_LITE_STATE_V1';
const XR_SNAPSHOT = 'XR_LITE_SNAPSHOT_';

function xrProps_() { return PropertiesService.getScriptProperties(); }
function xrWrite_(key, value) { xrProps_().setProperty(key, JSON.stringify(value)); }
function xrRead_(key) {
  const value = xrProps_().getProperty(key);
  return value ? JSON.parse(value) : null;
}
function xrSave_(state) { xrWrite_(XR_STATE, state); }

function xrLocked_(callback) {
  const lock = LockService.getScriptLock();
  xrAssert_(lock.tryLock(1000), 'BUSY');
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function xrContext_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  xrAssert_(sheet, 'OPEN_BOUND_SHEET');
  const owner = xrMailbox_();
  const ownerEmail = sheet.getOwner()?.getEmail().toLowerCase();
  xrAssert_(ownerEmail === owner && !sheet.getSheetByName('XR_PUBLIC_TEMPLATE') &&
    sheet.getEditors().every(user => user.getEmail().toLowerCase() === owner) &&
    !sheet.getViewers().length, 'PRIVATE_OWNER_REQUIRED');
  return { owner, container: sheet.getId(), script: ScriptApp.getScriptId() };
}

function xrMatches_(state, context) {
  return state && state.container === context.container && state.script === context.script && state.owner === context.owner;
}

function xrRequireState_(context) {
  const state = xrRead_(XR_STATE);
  xrAssert_(xrMatches_(state, context), 'INITIALIZE_INSTANCE');
  xrFolder_(state);
  return state;
}

function xrRandom_() {
  return Utilities.getUuid().replace(/-/g, '').toLowerCase();
}

function xrSetup_(confirmReset) {
  const context = xrContext_();
  const before = xrRead_(XR_STATE);
  if (xrMatches_(before, context)) {
    xrFolder_(before);
    return before;
  }
  xrAssert_(!before || confirmReset === true, 'COPIED_STATE_CONFIRM');
  const instance = xrRandom_();
  xrAssert_(/^[a-f0-9]{32}$/.test(instance), 'INSTANCE_ID_INVALID');
  const folder = Drive.Files.create({
    name: 'X-Radar Lite ' + instance.slice(0, 8),
    mimeType: XR_FOLDER_TYPE, appProperties: { xrInstance: instance }
  }, null, { fields: 'id' });
  const state = { ...context, instance, folder: folder.id, created: Date.now(),
    mode: 'PAUSED', revision: null, deferred: [] };
  xrFolder_(state);
  xrSave_(state);
  return state;
}

function xrSnapshot_(revision) {
  xrAssert_(/^R[a-f0-9]{24}$/.test(revision), 'BAD_REVISION');
  const current = xrRead_(XR_STATE);
  const value = xrRead_(XR_SNAPSHOT + revision);
  return value && current && value.instance === current.instance ? value : null;
}

function xrConfigure_(state, input) {
  const cfg = xrConfig_(input);
  const revision = xrRevision_(cfg);
  if (state.revision !== revision) {
    if (!xrSnapshot_(revision)) {
      xrWrite_(XR_SNAPSHOT + revision, { ...cfg, roster_rev: revision, instance: state.instance, created: Date.now() });
    }
    xrPause_(state);
    state.revision = revision;
    state.revisionSince = Date.now();
    state.real = null;
    state.lastBatch = null;
    xrSave_(state);
  }
  return xrSnapshot_(revision);
}

function xrNewChallenge_(state) {
  const created = Date.now();
  state.challenge = { code: xrRandom_(), created, expires: created + 3600000 };
  state.transport = null;
  state.real = null;
  xrPause_(state);
  xrSave_(state);
  return 'Without searching, use your connected Gmail to send a message from your own account to ' +
    state.owner + '.\nSubject: XR-Lite Test [' + state.instance + ']\nEntire body: XR_TEST_COMPLETE ' + state.challenge.code;
}

function xrTrigger_(state) {
  return ScriptApp.getProjectTriggers().find(t =>
    t.getHandlerFunction() === 'xrLiteTick' && t.getUniqueId() === state.trigger);
}

function xrRealRunOk_(state) {
  return !!state.transport && state.real?.revision === state.revision &&
    ['NO_RESULTS', 'HAS_RESULTS'].includes(state.real?.outcome);
}

function xrStart_(state, confirmed) {
  xrAssert_(confirmed === true && xrRealRunOk_(state), 'REAL_TEST_REQUIRED');
  const current = xrTrigger_(state);
  if (!current) {
    const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'xrLiteTick');
    xrAssert_(!triggers.length, 'UNTRACKED_TRIGGER_REVIEW');
    const trigger = ScriptApp.newTrigger('xrLiteTick').timeBased().everyMinutes(15).create();
    state.trigger = trigger.getUniqueId();
    try {
      xrSave_(state);
    } catch (error) {
      ScriptApp.deleteTrigger(trigger);
      throw error;
    }
  }
  if (state.mode !== 'RUNNING') state.started = Date.now();
  state.mode = 'RUNNING';
  xrSave_(state);
}

function xrPause_(state) {
  state.mode = 'PAUSED';
  xrSave_(state);
  const trigger = xrTrigger_(state);
  if (trigger) ScriptApp.deleteTrigger(trigger);
  state.trigger = null;
  xrSave_(state);
}

function xrLiteTick(event) {
  xrLocked_(() => {
    const state = xrRead_(XR_STATE);
    if (!state || state.mode !== 'RUNNING' || !xrRealRunOk_(state) ||
        !event?.triggerUid || String(event.triggerUid) !== state.trigger ||
        state.script !== ScriptApp.getScriptId() || state.owner !== xrMailbox_()) return;
    xrFolder_(state);
    xrCollect_(state);
    state.lastTrigger = new Date().toISOString();
    xrSave_(state);
  });
}
