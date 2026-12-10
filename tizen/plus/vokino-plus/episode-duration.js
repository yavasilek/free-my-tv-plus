/* Use episode metadata for the duration label in VoKino's online list. */
(function () {
  'use strict';
  var rowSelector = '.online-file.is-episode[idh]';
  var labelSelector = '.e-file__meta-item--duration .e-file__meta-text';
  var durations = new Map();

  function render(row) {
    var id = row.getAttribute('idh');
    if (!durations.has(id)) return;
    var label = row.querySelector(labelSelector);
    if (!label) return;
    var minutes = durations.get(id);
    label.parentElement.style.display = minutes === null ? 'none' : '';
    if (minutes !== null) label.textContent = minutes + ' мин';
  }

  function receive(event, xhr, settings, playlist) {
    var url;
    try { url = new URL(settings.url, location.href); } catch (e) { return; }
    if (!/^https?:$/.test(url.protocol) || !/^api\.vokino\.(pro|org|co|tv)$/.test(url.hostname) ||
        !/^\/v2\/online\/[^/]+\/[a-f0-9]{24}$/.test(url.pathname) || !playlist || !Array.isArray(playlist.channels)) return;
    playlist.channels.forEach(function (season) {
      if (!season || !Array.isArray(season.submenu)) return;
      season.submenu.forEach(function (episode) {
        if (!episode || !episode.ident) return;
        var id = String(episode.ident), minutes = Number(episode.details && episode.details.duration);
        durations.delete(id);
        durations.set(id, Number.isInteger(minutes) && minutes > 0 && minutes <= 300 ? minutes : null);
      });
    });
    while (durations.size > 512) durations.delete(durations.keys().next().value);
    document.querySelectorAll(rowSelector).forEach(render);
  }

  function connect() {
    if (typeof window.jQuery !== 'function') return;
    window.jQuery(document).on('ajaxSuccess.fmtvEpisodeDuration', receive);
    document.removeEventListener('load', connect, true);
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        record.addedNodes.forEach(function (node) {
          if (node.nodeType !== 1) return;
          if (node.matches(rowSelector)) render(node);
          else node.querySelectorAll(rowSelector).forEach(render);
        });
      });
    }).observe(document.body, {childList: true, subtree: true});
  }
  document.addEventListener('load', connect, true);
  connect();
})();
