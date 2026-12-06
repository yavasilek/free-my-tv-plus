/* Native TV-keyboard form; values stay in the home WebView's private store. */
(function () {
  'use strict';
  function saved(key) { return localStorage.getItem(key) || ''; }
  function local(value, webhook, minimum) {
    if (!value) return true;
    try {
      var url = new URL(value), host = url.hostname;
      return /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.search && !url.hash &&
        (/^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2[0-9]|3[01]))(?:\.\d{1,3}){2}$/.test(host) || /^[a-z0-9-]+\.local$/i.test(host)) &&
        (webhook ? new RegExp('^/api/webhook/[a-zA-Z0-9_-]{' + (minimum || 32) + ',128}$').test(url.pathname) : url.pathname === '/');
    } catch (e) { return false; }
  }
  window.AndroidSettings = {
    open: function () {
      var catalog = {}; try { catalog = JSON.parse(saved('fmtv.myshows.catalog.v1')) || {}; } catch (e) {}
      FMTVPlatform.call('setup', {climate: saved('fmtv.home.climate.v1'), relay: saved('fmtv.myshows.relay.v1'), helper: catalog.url || '', key: catalog.key || ''});
    },
    apply: function (value) {
      if (!local(value.climate, true) || !local(value.relay, true, 24) || !local(value.helper, false) ||
          (value.helper && !/^[a-zA-Z0-9_-]{32,128}$/.test(value.key || ''))) return false;
      [['fmtv.home.climate.v1', value.climate], ['fmtv.myshows.relay.v1', value.relay],
        ['fmtv.myshows.catalog.v1', value.helper ? JSON.stringify({url: value.helper, key: value.key}) : '']].forEach(function (pair) {
        if (pair[1]) localStorage.setItem(pair[0], pair[1]); else localStorage.removeItem(pair[0]);
      });
      if (window.VoKinoProgress) VoKinoProgress.cancel();
      Data.settingsChanged();
      return true;
    }
  };
})();
