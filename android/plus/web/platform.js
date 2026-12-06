/* Android TV transport for the shared Plus UI. No Samsung service emulation. */
(function () {
  'use strict';
  var native = window.FmtvAndroid, pending = {}, sequence = 0, installed = [], visible = true;
  Object.defineProperty(document, 'hidden', {configurable: true, get: function () { return !visible; }});
  if (!window.AbortController) window.AbortController = function () {
    var listeners = [], signal = this.signal = {aborted: false, addEventListener: function (name, fn) { listeners.push(fn); }, removeEventListener: function (name, fn) { listeners = listeners.filter(function (other) { return other !== fn; }); }};
    this.abort = function () { if (signal.aborted) return; signal.aborted = true; listeners.slice().forEach(function (fn) { fn(); }); };
  };
  function call(action, value) {
    try { return JSON.parse(native.call(action, JSON.stringify(value || {}))); }
    catch (e) { return {ok: false}; }
  }
  function apps() { var value = call('apps'); installed = Array.isArray(value) ? value : []; return installed; }
  apps();
  document.addEventListener('focusin', function (event) {
    if (event.target && /^(INPUT|TEXTAREA)$/.test(event.target.tagName)) setTimeout(function () { call('keyboard'); }, 100);
  });
  var browserFetch = window.fetch.bind(window);
  window.AndroidPlus = {
    complete: function (id, result) {
      var task = pending[id]; if (!task) return;
      delete pending[id]; task.cleanup();
      if (result.error) task.reject(new TypeError('Network request unavailable'));
      else {
        var body = result.body;
        if (result.binary) { var raw = atob(body), bytes = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); body = bytes; }
        if (result.status === 204 || result.status === 205 || result.status === 304) body = null;
        try { task.resolve(new Response(body, {status: result.status, headers: result.headers || {}})); }
        catch (e) { task.reject(new TypeError('Invalid network response')); }
      }
    },
    resume: function () {
      visible = true;
      if (window.FreeMyTV && window.Prefs && call('smarttubeInstalled').installed === true) {
        apps();
        if (installed.some(function (app) { return app.id === 'org.smarttube.stable'; })) {
          var favorites = (Prefs.shelf() || FMTVPlatform.defaultShelf()).slice();
          if (favorites.indexOf('org.smarttube.stable') < 0) favorites.push('org.smarttube.stable');
          Prefs.set('shelf', favorites);
        }
      }
      if (window.VoKinoSession) VoKinoSession.refresh();
      document.dispatchEvent(new Event('visibilitychange'));
      if (window.FreeMyTV) FreeMyTV.poke();
    },
    pause: function () { visible = false; document.dispatchEvent(new Event('visibilitychange')); },
    back: function () {
      document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true}));
      document.dispatchEvent(new KeyboardEvent('keyup', {key: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true}));
    },
    dream: function () {
      if (!window.FreeMyTV) { setTimeout(AndroidPlus.dream, 200); return; }
      if (Prefs.saver() === 'photos') FreeMyTV.showSaver(); else FreeMyTV.showAmbient();
    }
  };
  window.fetch = function (input, options) {
    var url = String(input && input.url || input), opts = options || {};
    if (!/^https?:\/\//.test(url) || new URL(url, location.href).origin === location.origin) return browserFetch(input, options);
    return new Promise(function (resolve, reject) {
      var id = String(++sequence), signal = opts.signal;
      function aborted() {
        if (!pending[id]) return;
        delete pending[id]; call('cancel', {id: id});
        reject(new DOMException('Aborted', 'AbortError'));
      }
      if (signal && signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
      pending[id] = {resolve: resolve, reject: reject, cleanup: function () { if (signal) signal.removeEventListener('abort', aborted); }};
      if (signal) signal.addEventListener('abort', aborted, {once: true});
      var headers = {}; new Headers(opts.headers || {}).forEach(function (value, key) { headers[key] = value; });
      try { native.request(id, url, JSON.stringify({method: opts.method || 'GET', headers: headers, body: opts.body || ''})); }
      catch (e) { AndroidPlus.complete(id, {error: true}); }
    });
  };
  // The original weather/city module uses XHR. Route its JSON GETs through the same transport.
  window.XMLHttpRequest = function () { this.readyState = 0; this.status = 0; this.responseText = ''; this.headers = {}; };
  XMLHttpRequest.prototype.open = function (method, url) { this.method = method; this.url = url; this.readyState = 1; };
  XMLHttpRequest.prototype.setRequestHeader = function (key, value) { this.headers[key] = value; };
  XMLHttpRequest.prototype.abort = function () { if (this.control) this.control.abort(); };
  XMLHttpRequest.prototype.send = function (body) {
    var self = this; this.control = new AbortController();
    var timer = setTimeout(function () { self.control.abort(); if (self.ontimeout) self.ontimeout(); }, this.timeout || 20000);
    fetch(this.url, {method: this.method, headers: this.headers, body: body, signal: this.control.signal}).then(function (response) {
      self.status = response.status; return response.text();
    }).then(function (text) { clearTimeout(timer); self.responseText = text; self.readyState = 4; if (self.onreadystatechange) self.onreadystatechange(); }, function () { clearTimeout(timer); if (self.onerror) self.onerror(); });
  };
  function launch(value, done) { var ok = call('launch', value).ok === true; if (done) done(ok); }
  window.FMTVPlatform = {
    vokinoId: 'io.freemytv.plus.vokino',
    signal: function (path, done) { if (done) setTimeout(done, 0); },
    defaultShelf: function () {
      var result = ['io.freemytv.plus.vokino'];
      ['youtube', 'kinopoisk', 'ivi', 'emby'].forEach(function (service) {
        var list = installed.filter(function (app) { return app.service === service; });
        list.sort(function (a, b) { return (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0); });
        if (list[0]) result.push(list[0].id);
      });
      return result;
    },
    catalogApp: function (service, favorites) {
      for (var i = 0; i < favorites.length; i++) if (installed.some(function (app) { return app.id === favorites[i] && app.service === service; })) return favorites[i];
      return '';
    },
    openVoKino: function (id, done) { launch({id: 'io.freemytv.plus.vokino', film: id}, done); },
    openKinopoisk: function (app, id, hdId, done) { launch({id: app, service: 'kinopoisk', film: id, hdId: hdId || ''}, done); },
    openIvi: function (app, item, done) { launch({id: app, service: 'ivi', film: item.id, kind: item.type}, done); },
    call: call
  };
  window.TV = {
    name: 'android', canOpenSettings: true, canReturnHome: false,
    apps: function (done) { done(apps()); },
    launch: function (id, params, done) { launch({id: id}, done); },
    inputs: function (done) { var list = call('inputs'); done(Array.isArray(list) ? list : []); },
    settings: function (done) { var ok = call('settings').ok === true; if (done) done(ok); },
    about: function (done) { done(call('about')); },
    noteChannel: function () {}, takesTitle: function () { return false; },
    tvPlus: function () { return ''; }, smartHub: function (done) { if (done) done(false); },
    holdScreenSaver: function () {}, returnHome: function () {},
    back: function () { call('back'); },
    zone: function () { return call('about').zone || ''; },
    keys: {left: 37, up: 38, right: 39, down: 40, ok: 13, back: 27}
  };
})();
