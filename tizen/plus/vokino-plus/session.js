/* Publish only this widget's own current session to the same-certificate TV broker. */
(function () {
  'use strict';
  var protocol = FMTVSessionProtocol, port, pending, acknowledged = '', lastStart = 0, sendSequence = 0;
  var state = {state: 'starting'}, originalSet = Storage.prototype.setItem, originalRemove = Storage.prototype.removeItem;
  function wakeBroker() {
    if (Date.now() - lastStart < 10000) return;
    lastStart = Date.now();
    try { tizen.application.launch(protocol.service, function () {}, function () {}); } catch (e) {}
  }
  function poll(force) {
    if (!window.App || typeof App.domain_url !== 'string') return;
    var token = localStorage.getItem('auth_token') || '';
    var session = protocol.session(token ? {version: 1, state: 'connected', base: App.domain_url, token: token} : {version: 1, state: 'signed-out'});
    if (!session) { state.state = 'unsupported-session'; return; }
    var serialized = JSON.stringify(session);
    if (!force && acknowledged === serialized) return;
    if (pending && pending.serialized === serialized && Date.now() - pending.at < 5000) return;
    try {
      if (!port) {
        port = tizen.messageport.requestTrustedLocalMessagePort(protocol.playerPort);
        port.addMessagePortListener(function (data, remote) {
          var packet = protocol.decode(data);
          if (protocol.trusted(remote, protocol.service) && packet && packet.op === 'ack' && pending && packet.request === pending.id) {
            acknowledged = pending.serialized; state.state = JSON.parse(acknowledged).state; state.updatedAt = Date.now(); pending = null;
          }
        });
      }
      pending = {serialized: serialized, id: String(++sendSequence), at: Date.now()};
      state.state = 'sending';
      tizen.messageport.requestTrustedRemoteMessagePort(protocol.service, protocol.brokerPort).sendMessage(protocol.encode({op: 'put', session: session, request: pending.id}), port);
    } catch (e) { state.state = 'waiting-for-home'; wakeBroker(); }
  }
  Storage.prototype.setItem = function (key, value) {
    var result = originalSet.apply(this, arguments);
    if (this === localStorage && key === 'auth_token') setTimeout(function () { poll(false); }, 0);
    return result;
  };
  Storage.prototype.removeItem = function (key) {
    var result = originalRemove.apply(this, arguments);
    if (this === localStorage && key === 'auth_token') setTimeout(function () { poll(false); }, 0);
    return result;
  };
  function openCard() {
    if (!window.App || typeof window.load !== 'function') return;
    try {
      var request = tizen.application.getCurrentApplication().getRequestedAppControl();
      (request && request.appControl.data || []).forEach(function (item) {
        if (item.key !== 'PAYLOAD') return;
        var value = JSON.parse(item.value[0]).values, url = new URL(value);
        if (!/^https?:$/.test(url.protocol) || !/^api\.vokino\.(pro|co|org|tv)$/.test(url.hostname) ||
            !/^\/v2\/view\/[a-f0-9]{24}$/.test(url.pathname) || url.search || url.hash || url.username || url.password) return;
        window.load(App.domain_url + url.pathname.slice(3));
      });
    } catch (e) {}
  }
  var cardReady = false;
  setInterval(function () {
    poll(false);
    if (!cardReady && window.App && typeof window.load === 'function') { cardReady = true; openCard(); }
  }, 2000);
  window.addEventListener('appcontrol', function () { openCard(); poll(true); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(true); });
  window.FMTVVoKinoSession = {publish: function () { poll(true); }, status: function () { return {state: state.state, updatedAt: state.updatedAt}; }};
  wakeBroker();
})();
