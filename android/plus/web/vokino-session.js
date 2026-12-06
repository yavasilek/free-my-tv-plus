/* The remote provider gets only a one-way session publisher, never the home bridge. */
(function () {
  'use strict';
  var latest = '', card = '', ready = false;
  function publish() {
    if (!window.App || !/^https?:\/\/api\.vokino\.(pro|co|org|tv)\/v2$/.test(App.domain_url || '')) return;
    var token = localStorage.getItem('auth_token') || '';
    var value = JSON.stringify({base: App.domain_url.replace(/^http:/, 'https:'), token: token, state: token ? 'connected' : 'signed-out'});
    if (value !== latest && FmtvSession.publish(value)) latest = value;
  }
  var set = Storage.prototype.setItem, remove = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (key) { var result = set.apply(this, arguments); if (this === localStorage && key === 'auth_token') setTimeout(publish, 0); return result; };
  Storage.prototype.removeItem = function (key) { var result = remove.apply(this, arguments); if (this === localStorage && key === 'auth_token') setTimeout(publish, 0); return result; };
  window.AndroidVoKino = {
    open: function (id) { if (/^[a-f0-9]{24}$/.test(id || '')) card = id; else card = ''; ready = false; },
    back: function () { document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', keyCode: 8, which: 8, bubbles: true, cancelable: true})); },
    publish: publish
  };
  setInterval(function () {
    publish();
    if (!ready && card && window.App && typeof window.load === 'function') { ready = true; window.load(App.domain_url + '/view/' + card); }
  }, 1000);
})();
