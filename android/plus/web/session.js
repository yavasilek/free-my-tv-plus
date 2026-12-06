/* Own APK-private VoKino session, refreshed on return and while visible. */
(function () {
  'use strict';
  var sequence = 0, status = {state: 'idle'};
  function refresh(done) {
    if (document.hidden) { if (done) done(); return; }
    var result = FMTVPlatform.call('session'), saved;
    try { saved = JSON.parse(localStorage.getItem('fmtv.vokino.account') || 'null'); } catch (e) {}
    var mine = ++sequence;
    function changed() {
      if (window.VoKinoProgress) VoKinoProgress.cancel();
      if (window.VoKinoBridge) VoKinoBridge.refresh(true);
      window.dispatchEvent(new CustomEvent('fmtv-vokino-session', {detail: {state: status.state}}));
    }
    if (result.state === 'signed-out') {
      status.state = 'signed-out';
      if (saved && saved.source === 'vokino-plus') {
        localStorage.removeItem('fmtv.vokino.account'); localStorage.removeItem('fmtv.vokino.feed.v5'); changed();
      }
      if (done) done(); return;
    }
    if (result.state !== 'connected' || !/^https:\/\/api\.vokino\.(pro|co|org|tv)\/v2$/.test(result.base || '') ||
        !/^[\x21-\x7e]{8,8192}$/.test(result.token || '')) { status.state = 'unpaired'; if (done) done(); return; }
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(result.token)).then(function (digest) {
      if (mine !== sequence) return;
      var key = Array.prototype.map.call(new Uint8Array(digest), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 16);
      localStorage.setItem('fmtv.vokino.account', JSON.stringify({base: result.base, token: result.token, key: key, source: 'vokino-plus'}));
      status.state = 'connected'; status.updatedAt = Date.now();
      if (!saved || saved.token !== result.token || saved.base !== result.base) changed();
    }).catch(function () { status.state = 'error'; }).then(function () { if (done) done(); });
  }
  window.VoKinoSession = {refresh: refresh, status: function () { return {state: status.state, updatedAt: status.updatedAt}; }};
  setTimeout(refresh, 500); setInterval(refresh, 30000);
})();
