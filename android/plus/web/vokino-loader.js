/* Fetch the public bootstrap first; execute exactly once per document, even on slow mirrors. */
(function () {
  'use strict';
  var allowed = ['vokino.co', 'vokino.pro', 'vokino.org', 'vokino.tv'], domains;
  try { domains = JSON.parse(sessionStorage.getItem('fmtv.bootstrap.domains') || 'null'); } catch (e) {}
  if (!Array.isArray(domains) || domains.length !== 4 || domains.some(function (domain) { return allowed.indexOf(domain) < 0; })) {
    var saved = localStorage.getItem('selected_domain');
    domains = allowed.indexOf(saved) < 0 ? allowed : [saved].concat(allowed.filter(function (domain) { return domain !== saved; }));
    sessionStorage.setItem('fmtv.bootstrap.domains', JSON.stringify(domains));
  }
  var position = Math.max(0, Math.min(4, Number(new URL(location.href).searchParams.get('mirror')) || 0));
  function failed() {
    if (position + 1 < domains.length) { location.replace('index.html?mirror=' + (position + 1)); return; }
    document.body.style.opacity = '1'; document.body.innerHTML = '';
    var box = document.createElement('div'); box.style.cssText = 'padding:80px;font:30px sans-serif;color:white';
    box.textContent = 'VoKino не загрузился. Проверьте подключение и попробуйте ещё раз. ';
    var retry = document.createElement('button'); retry.textContent = 'Повторить'; retry.style.cssText = 'font:28px sans-serif;padding:20px;margin-top:30px';
    retry.onclick = function () { sessionStorage.removeItem('fmtv.bootstrap.domains'); location.replace('index.html'); };
    box.appendChild(retry); document.body.appendChild(box); retry.focus();
  }
  setTimeout(function () {
    var domain = domains[position], result;
    try { result = JSON.parse(FmtvSession.bootstrap(domain)); } catch (e) {}
    if (!result || typeof result.source !== 'string') { failed(); return; }
    window.DOMAIN_APP_CHOSEN = domain;
    localStorage.setItem('selected_domain', domain);
    var script = document.createElement('script'); script.text = result.source;
    document.body.appendChild(script);
    var started = Date.now(), timer = setInterval(function () {
      if (window.App) clearInterval(timer);
      else if (Date.now() - started > 35000) { clearInterval(timer); failed(); }
    }, 500);
  }, 50);
})();
