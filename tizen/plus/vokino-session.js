/* Receiver for the paired VoKino+ widget. Session data never travels over HTTP. */
(function () {
  'use strict';
  var protocol = FMTVSessionProtocol, port, sequence = 0, waiters = [], status = {state: 'idle'};
  var ACCOUNT = 'fmtv.vokino.account', REVISION = 'fmtv.vokino.session-revision.v1';
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function finish() { var list = waiters; waiters = []; list.forEach(function (fn) { fn(); }); }
  function changed() {
    if (window.VoKinoProgress) VoKinoProgress.cancel();
    if (window.VoKinoBridge) VoKinoBridge.refresh(true);
    window.dispatchEvent(new CustomEvent('fmtv-vokino-session', {detail: {state: status.state}}));
  }
  function applySession(packet) {
    if (!packet || packet.op !== 'session' ||
        typeof packet.epoch !== 'string' || packet.epoch.length > 80 ||
        !Number.isInteger(packet.revision) || packet.revision < 0) return Promise.resolve(false);
    var session = protocol.session(packet.session), previous = read(REVISION);
    if (!session || (previous && previous.epoch === packet.epoch && previous.revision > packet.revision)) { finish(); return Promise.resolve(false); }
    var current = read(ACCOUNT), seq = ++sequence;
    function revision() { localStorage.setItem(REVISION, JSON.stringify({epoch: packet.epoch, revision: packet.revision})); }
    if (session.state === 'signed-out') {
      revision(); status.state = 'signed-out';
      if (current && current.source === 'vokino-plus') {
        localStorage.removeItem(ACCOUNT);
        ['fmtv.vokino.feed.v3', 'fmtv.vokino.feed.v4', 'fmtv.vokino.feed.v5'].forEach(function (key) { localStorage.removeItem(key); });
        changed();
      }
      finish(); return Promise.resolve(true);
    }
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(session.token)).then(function (digest) {
      if (seq !== sequence) return false;
      var key = Array.prototype.map.call(new Uint8Array(digest), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 16);
      var different = !current || current.token !== session.token || current.base !== session.base;
      localStorage.setItem(ACCOUNT, JSON.stringify({base: session.base, token: session.token, key: key, source: 'vokino-plus'}));
      revision(); status.state = 'connected'; status.updatedAt = Date.now();
      if (different) changed();
      finish(); return true;
    }).catch(function () { status.state = 'error'; finish(); return false; });
  }
  function accept(packet, remote) {
    return protocol.trusted(remote, protocol.service) ? applySession(packet) : Promise.resolve(false);
  }
  function readPrivateSession() {
    // UI and service belong to one package. Its private directory is isolated by Tizen.
    // AU7170 delivers cross-package ports but can drop UI/service port replies.
    try {
      tizen.filesystem.resolve('wgt-private/fmtv-vokino-session.json', function (file) {
        file.readAsText(function (text) {
          try {
            if (text.length > 16384) throw new Error('InvalidSession');
            var record = JSON.parse(text);
            applySession({op: 'session', epoch: record.epoch, revision: record.revision,
              updatedAt: record.updatedAt, session: record.session});
          } catch (e) { finish(); }
        }, function () { finish(); });
      }, function () { finish(); }, 'r');
    } catch (e) { finish(); }
  }
  function refresh(done) {
    if (typeof done === 'function') { waiters.push(done); setTimeout(finish, 1500); }
    if (document.hidden) { finish(); return; }
    try { tizen.application.getAppInfo(protocol.player); }
    catch (e) { status.state = 'unavailable'; finish(); return; }
    try {
      if (!port) {
        port = tizen.messageport.requestTrustedLocalMessagePort(protocol.homePort);
        port.addMessagePortListener(function (data, remote) { accept(protocol.decode(data), remote); });
      }
      tizen.messageport.requestTrustedRemoteMessagePort(protocol.service, protocol.brokerPort).sendMessage(protocol.encode({op: 'get'}), port);
    } catch (e) { status.state = 'waiting-for-session'; }
    readPrivateSession();
  }
  window.VoKinoSession = {refresh: refresh, accept: accept, status: function () { return {state: status.state, updatedAt: status.updatedAt}; }};
  setTimeout(refresh, 1000);
  setInterval(refresh, 30000);
})();
