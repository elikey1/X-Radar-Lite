function onOpen() {
  SpreadsheetApp.getUi().createMenu('X-Radar').addItem('安装中心 / Setup', 'xrOpenSetup').addToUi();
}

function xrOpenSetup() {
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile('Setup').setWidth(720).setHeight(650), 'X-Radar Lite');
}

function xrUi(action, data) {
  try {
    return xrLocked_(() => {
      if (action === 'setup') return xrUiStatus_(xrSetup_(data?.reset === true));
      const context = xrContext_();
      if (action === 'status') {
        const state = xrRead_(XR_STATE);
        if (!xrMatches_(state, context)) return { mode: 'NEW', copied: !!state, version: XR_VERSION };
        xrFolder_(state);
        return xrUiStatus_(state);
      }
      const state = xrRequireState_(context);
      if (action === 'selftest') {
        xrSelfTest_();
        return { ...xrUiStatus_(state), selftest: 'PASS' };
      }
      if (action === 'configure') {
        const cfg = xrConfigure_(state, data);
        return { ...xrUiStatus_(state), prompt: xrPrompt_(cfg, state.instance, state.owner) };
      }
      if (action === 'challenge') return { ...xrUiStatus_(state), prompt: xrNewChallenge_(state), transport: false, real: false, mode: 'PAUSED' };
      if (action === 'check') xrCollect_(state);
      else if (action === 'start') xrStart_(state, data?.confirmed);
      else if (action === 'pause') xrPause_(state);
      else if (action === 'uninstall') {
        xrAssert_(data?.confirmed === true, 'CONFIRM_REQUIRED');
        xrPause_(state);
        const props = xrProps_();
        for (const key of props.getKeys()) {
          if (key.startsWith(XR_SNAPSHOT) && xrRead_(key)?.instance === state.instance) props.deleteProperty(key);
        }
        props.deleteProperty(XR_STATE);
        return { mode: 'NEW', version: XR_VERSION };
      } else if (action === 'history') return xrHistory_(state, data?.next);
      else throw new Error('UNKNOWN_ACTION');
      return xrUiStatus_(state);
    });
  } catch (error) {
    const code = /^[A-Z0-9_]{1,45}$/.test(error.message) ? error.message : 'GOOGLE_SERVICE_ERROR';
    return { error: code };
  }
}

function xrUiStatus_(state) {
  const config = state.revision ? xrSnapshot_(state.revision) : null;
  return { settings: config && { topic:config.topic, handles:config.handles,
      timezone:config.timezone, times:config.schedule_times, language:config.language },
    lastBatch: state.lastBatch || null, overdue: config && xrOverdue_(state, config), mode: state.mode, version: XR_VERSION, configured: !!state.revision,
    transport: !!state.transport, transportAt: state.transport?.at || null, real: xrRealRunOk_(state), lastPoll: state.lastPoll || null,
    lastTrigger: state.lastTrigger || null, lastError: state.lastError || null,
    deferred: state.deferred.length };
}

function xrOverdue_(state, config) {
  if (state.mode !== 'RUNNING') return null;
  const afterGrace = Date.now() - 90 * 60000;
  if (afterGrace < state.started) return null;
  const local = xrLocalClock_(afterGrace, config.timezone);
  const due = config.schedule_times.filter(time => time <= local.time).pop();
  const day = due ? local.day : new Date(Date.parse(local.day + 'T00:00:00Z') - 86400000).toISOString().slice(0,10);
  const time = due || config.schedule_times[config.schedule_times.length - 1];
  const started = xrLocalClock_(state.started, config.timezone);
  if (day + time < started.day + started.time) return null;
  const expected = 'XR-' + day.replace(/-/g, '') + (time < '16:00' ? '-AM' : '-PM');
  return !state.lastBatch || state.lastBatch.run < expected ? expected : null;
}
