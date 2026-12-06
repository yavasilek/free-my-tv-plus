/* Original loader implementation; the VoKino interface is downloaded from its own server. */
(function () {
  'use strict';
  window.PROTOCOL = 'http';
  var domains = ['vokino.pro', 'vokino.org', 'vokino.co', 'vokino.tv'], index = 0;
  var saved = localStorage.getItem('selected_domain');
  if (domains.indexOf(saved) >= 0) domains = [saved].concat(domains.filter(function (d) { return d !== saved; }));
  function next() {
    if (index >= domains.length) {
      var boot = document.getElementById('boot');
      if (boot) boot.textContent = 'VoKino недоступен. Проверьте сеть и откройте приложение ещё раз.';
      return;
    }
    var domain = domains[index++], script = document.createElement('script'), done = false;
    window.DOMAIN_APP_CHOSEN = domain;
    script.src = 'http://web.' + domain + '/js/loader.js?v=' + Date.now();
    var timer = setTimeout(failed, 12000);
    function failed() { if (done) return; done = true; clearTimeout(timer); script.remove(); next(); }
    script.onerror = failed;
    script.onload = function () {
      if (done) return; done = true; clearTimeout(timer);
      localStorage.setItem('selected_domain', domain);
    };
    document.body.appendChild(script);
  }
  next();
})();
