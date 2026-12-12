/* Independent, remote-navigable service rows above the existing app dock. */
(function () {
  'use strict';
  var root, holder, empty, elements = {}, choices = {}, activeService = '', part = 'cards', lastUtility = 2;
  function node(tag, cls, parent, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function services() { return CatalogConfig.services().filter(function (s) { return s.enabled; }); }
  function state(id) {
    var tabs = CatalogConfig.tabs(id), s = choices[id] || (choices[id] = {tab: '', card: 0, page: 1});
    if (!tabs.some(function (t) { return t.id === s.tab; })) { s.tab = tabs.length ? tabs[0].id : ''; s.card = 0; s.page = 1; }
    return s;
  }
  function oldTopCount() { return VoKinoSections.tabs().length; }
  function utilities(slot) { lastUtility = TopControls.preferred(slot); FreeMyTV.state.zone = 'top'; FreeMyTV.state.top = oldTopCount() + lastUtility; FreeMyTV.move(0, 0); focus(); }
  function focusRow(id, area) {
    var rows = services(); if (!rows.length) { utilities(2); return; }
    activeService = rows.some(function (s) { return s.id === id; }) ? id : rows[0].id; part = area || 'cards'; state(activeService);
    FreeMyTV.state.zone = part === 'tabs' ? 'catalog-tabs' : 'catalog-cards'; FreeMyTV.move(0, 0); FreeMyTV.poke(); render();
  }
  function image(service, item) {
    if (service === 'vokino') return Data.image(item.poster, 'w300');
    if (service === 'ivi' && /\.(?:jpe?g|png|webp)$/.test(item.poster)) return item.poster + '/156x240/?q=75';
    return item.poster;
  }
  function revealImages(id) {
    var view = elements[id]; if (!view || !view.cards) return;
    var left = view.cards.scrollLeft, width = view.cards.clientWidth;
    [].forEach.call(view.cards.children, function (card, index) {
      var img = card.querySelector('img');
      if (!img || !img.hasAttribute('data-src') || card.offsetLeft + card.offsetWidth < left - 180 || card.offsetLeft > left + width + 180) return;
      var url = img.getAttribute('data-src');
      img.removeAttribute('data-src');
      if (id === 'myshows') MyShowsCatalog.loadPoster(img, view.items[index]);
      else img.src = url;
    });
  }
  function focus() {
    if (FreeMyTV.state.zone === 'top' && FreeMyTV.state.top >= oldTopCount() && TopControls.slots().indexOf(FreeMyTV.state.top - oldTopCount()) >= 0) lastUtility = FreeMyTV.state.top - oldTopCount();
    var custom = /^catalog-(tabs|cards)$/.test(FreeMyTV.state.zone), rows = services();
    if (custom) part = FreeMyTV.state.zone === 'catalog-tabs' ? 'tabs' : 'cards';
    rows.forEach(function (service) {
      var id = service.id, view = elements[id], selected = state(id); if (!view) return;
      view.box.classList.toggle('catalog-active', custom && id === activeService);
      [].forEach.call(view.tabs.children, function (t) { var on = t.getAttribute('data-tab') === selected.tab; t.classList.toggle('on', on); t.classList.toggle('focus', custom && id === activeService && part === 'tabs' && on); });
      [].forEach.call(view.cards.children, function (card, i) { card.classList.toggle('focus', custom && id === activeService && part === 'cards' && i === selected.card); });
    });
    if (custom && elements[activeService]) {
      var selected = state(activeService), view = elements[activeService], tab = view.tabs.querySelector('[data-tab="' + selected.tab + '"]'), card = view.cards.children[selected.card];
      if (tab) { if (tab.offsetLeft < view.tabs.scrollLeft) view.tabs.scrollLeft = tab.offsetLeft; else if (tab.offsetLeft + tab.offsetWidth > view.tabs.scrollLeft + view.tabs.clientWidth) view.tabs.scrollLeft = tab.offsetLeft + tab.offsetWidth - view.tabs.clientWidth; }
      if (card && part === 'cards') { if (card.offsetLeft < view.cards.scrollLeft) view.cards.scrollLeft = card.offsetLeft; else if (card.offsetLeft + card.offsetWidth > view.cards.scrollLeft + view.cards.clientWidth) view.cards.scrollLeft = card.offsetLeft + card.offsetWidth - view.cards.clientWidth; }
      var top = view.box.offsetTop, bottom = top + view.box.offsetHeight;
      if (top < root.scrollTop) root.scrollTop = top;
      else if (bottom > root.scrollTop + root.clientHeight) root.scrollTop = bottom - root.clientHeight;
    }
    rows.forEach(function (s) { var view = elements[s.id]; if (view && view.box.offsetTop < root.scrollTop + root.clientHeight && view.box.offsetTop + view.box.offsetHeight > root.scrollTop) revealImages(s.id); });
  }
  function render() {
    if (!root) return;
    var rows = services(), wanted = rows.map(function (s) { return s.id; }).join(',');
    if (holder.getAttribute('data-services') !== wanted) { holder.textContent = ''; elements = {}; holder.setAttribute('data-services', wanted); }
    empty.hidden = !!rows.length;
    rows.forEach(function (service) {
      var id = service.id, selected = state(id), tabs = CatalogConfig.tabs(id), view = elements[id];
      if (!view) {
        var box = node('section', 'catalog-row', holder); box.setAttribute('aria-label', service.name); box.setAttribute('data-service', id);
        var header = node('div', 'catalog-header', box); node('h2', 'catalog-name', header, service.name);
        view = elements[id] = {box: box, tabs: node('div', 'catalog-tabs', header), cards: node('div', 'catalog-cards', box), status: node('div', 'catalog-status', box), stamp: '', tabStamp: ''};
        view.cards.onscroll = function () { revealImages(id); };
      }
      var tabStamp = tabs.map(function (t) { return t.id; }).join(',');
      if (view.tabStamp !== tabStamp) {
        view.tabStamp = tabStamp; view.tabs.textContent = '';
        tabs.forEach(function (tab) { var button = node('button', 'catalog-tab', view.tabs, tab.name); button.type = 'button'; button.setAttribute('data-tab', tab.id); button.onclick = function () { selectTab(id, tab.id); focusRow(id, 'tabs'); }; });
      }
      var items = selected.tab ? CatalogFeeds.picks(id, selected.tab, selected.page) : [], stamp = selected.tab + ':' + selected.page + ':' + items.map(function (p) { return p.id + ':' + (p.kind || '') + ':' + (p.type || '') + ':' + p.title + ':' + (p.meta || ''); }).join('|');
      if (stamp !== view.stamp) {
        view.stamp = stamp; view.items = items; view.cards.textContent = ''; if (items.length) selected.card = Math.max(0, Math.min(selected.card, items.length - 1));
        items.forEach(function (item, index) {
          var button = node('button', 'catalog-card', view.cards); button.type = 'button'; button.setAttribute('aria-label', item.title);
          var url = image(id, item);
          if (url || id === 'myshows') {
            var poster = node('img', 'catalog-poster', button); poster.alt = ''; poster.setAttribute('data-src', url);
            poster.onerror = function () { this.style.opacity = '0'; };
          } else node('span', 'catalog-poster', button);
          node('span', 'catalog-title', button, item.title); node('span', 'catalog-meta', button, item.meta);
          button.onclick = function () { selected.card = index; focusRow(id, 'cards'); launch(); };
        });
      }
      var warning = id === 'vokino' ? VoKinoBridge.error : id === 'myshows' && window.VoKinoProgress && VoKinoProgress.historyStatus ? VoKinoProgress.historyStatus() : '';
      view.box.classList.toggle('catalog-has-warning', !!warning);
      view.status.classList.toggle('catalog-warning', !!warning);
      view.status.hidden = items.length > 0 && !warning; view.status.textContent = warning || (selected.tab ? CatalogFeeds.status(id, selected.tab, selected.page) : 'Включите вкладки этого сервиса в настройках');
    });
    if (activeService && !rows.some(function (s) { return s.id === activeService; }) && /^catalog-/.test(FreeMyTV.state.zone)) { activeService = rows.length ? rows[0].id : ''; if (!activeService) utilities(2); }
    focus();
  }
  function selectTab(id, tab) { var selected = state(id); if (selected.tab === tab) return; selected.tab = tab; selected.card = 0; selected.page = 1; if (id === 'vokino') VoKinoBridge.resetPage(tab === 'overview' ? null : 'vokino-' + tab); render(); }
  function page(direction) {
    var selected = state(activeService), key = selected.tab === 'overview' ? null : 'vokino-' + selected.tab;
    if (direction < 0) { if (selected.page <= 1) return false; if (activeService === 'vokino' && !VoKinoBridge.turnPage(key, -1)) return false; selected.page--; }
    else { if (!CatalogFeeds.next(activeService, selected.tab, selected.page)) return false; selected.page++; }
    selected.card = direction > 0 ? 0 : Math.max(0, Prefs.cards() - 1); render(); return true;
  }
  function launch() {
    var view = elements[activeService], selected = state(activeService), item = view && view.items && view.items[selected.card]; if (!item || view.opening) return;
    if (activeService === 'myshows') {
      if (item.type === 'movie' && !item.watched) MyShowsCatalog.openMovie(item, CatalogHome.selection());
      else CombinedSearch.openForTitle(item.title, CatalogHome.selection());
      return;
    }
    view.opening = true; FreeMyTV.poke();
    function done(ok, error) { view.opening = false; if (!ok) FreeMyTV.toast(error || 'Не удалось открыть карточку'); }
    if (activeService === 'vokino') TV.launch(item.app, null, done);
    else if (activeService === 'kinopoisk') KinopoiskCatalog.launch(item, done);
    else IviCatalog.launch(item, done);
  }
  function move(dx, dy) {
    var rows = services(), at = rows.findIndex(function (s) { return s.id === activeService; }), selected = state(activeService), tabs = CatalogConfig.tabs(activeService), view = elements[activeService];
    if (dx && part === 'tabs') { var index = tabs.findIndex(function (t) { return t.id === selected.tab; }); index = Math.max(0, Math.min(tabs.length - 1, index + dx)); if (tabs[index]) selectTab(activeService, tabs[index].id); }
    else if (dx && view) { var to = selected.card + dx; if (to < 0 || to >= view.items.length) { if (page(dx)) return; } selected.card = Math.max(0, Math.min(Math.max(0, view.items.length - 1), to)); }
    else if (dy < 0 && part === 'cards') part = 'tabs';
    else if (dy < 0) { if (at > 0) { activeService = rows[at - 1].id; part = 'cards'; } else { utilities(lastUtility); return; } }
    else if (dy > 0 && part === 'tabs' && view && view.items.length) part = 'cards';
    else if (dy > 0 && at + 1 < rows.length) { activeService = rows[at + 1].id; part = 'tabs'; }
    else if (dy > 0) { if (!DockStyle.visible()) return; FreeMyTV.state.zone = 'shelf'; FreeMyTV.move(0, 0); focus(); return; }
    FreeMyTV.state.zone = part === 'tabs' ? 'catalog-tabs' : 'catalog-cards'; focus();
  }
  var held = null, dialog = null, pageSize = 8;
  function selectedSeries() {
    var view = elements.vokino;
    if (activeService !== 'vokino' || FreeMyTV.state.zone !== 'catalog-cards' || !view || view.opening) return null;
    var item = view.items[state('vokino').card];
    return item && item.kind === 'tv' ? item : null;
  }
  function cancelHold() {
    if (held) clearTimeout(held.timer);
    held = null;
  }
  function dismiss() {
    cancelHold();
    if (dialog) { dialog.layer.remove(); dialog = null; focus(); }
  }
  function drawEpisodes(d) {
    var list = d.report.missing, pages = Math.ceil(list.length / pageSize);
    var start = d.page * pageSize, visible = list.slice(start, start + pageSize);
    d.content.textContent = '';
    node('div', 'episode-count', d.content, d.notice || 'Не просмотрено · ' + list.length + ' из ' + d.report.total);
    function button(cls, index, text) {
      var el = node('div', cls + (d.cursor === index ? ' current' : ''), d.content, text);
      el.onclick = function () { d.cursor = index; episodeKey(d, 13); };
      return el;
    }
    button('episode-option', -1, d.selected.size === list.length ? 'Снять все галочки' : 'Выбрать все серии (' + list.length + ')');
    visible.forEach(function (entry, i) {
      var row = button('episode-line', i);
      var check = node('span', 'episode-check', row);
      check.classList.toggle('checked', d.selected.has(entry));
      node('span', '', row, 'Сезон ' + entry.season + '  ·  Серия ' + entry.episode);
      node('span', 'episode-progress', row, entry.percent ? entry.percent + '%' : 'Без отметки');
    });
    var submit = button('episode-option', visible.length, 'Отметить просмотренными · ' + d.selected.size);
    submit.classList.toggle('inactive', !d.selected.size);
    d.hint.textContent = (pages > 1 ? '← →  ' + (d.page + 1) + ' из ' + pages + '     ' : '') + 'OK — выбрать     Назад — закрыть';
  }
  function confirmEpisodes(d) {
    d.confirming = true;
    d.content.textContent = 'Отметить в VoKino как просмотренные? Выбрано серий: ' + d.selected.size;
    node('div', 'episode-action', d.content, 'Подтвердить').onclick = function () { episodeKey(d, 13); };
    d.hint.textContent = 'OK — подтвердить     Назад — изменить выбор';
  }
  function saveEpisodes(d) {
    d.confirming = false; d.saving = true;
    d.hint.textContent = 'Назад — остановить оставшиеся';
    d.report.mark(Array.from(d.selected), function () { return dialog === d; }, function (i, total) {
      d.content.textContent = 'Сохраняем в VoKino · ' + i + ' из ' + total;
    }).then(function (result) {
      if (dialog !== d) return;
      if (!result) throw new Error('Unverified');
      d.saving = false;
      d.notice = 'VoKino подтвердил ' + result.confirmed + ' из ' + result.total;
      d.report = result.report;
      d.selected.clear(); d.page = 0; d.cursor = 0;
      if (d.report.missing.length) drawEpisodes(d);
      else {
        d.content.textContent = d.notice + (result.confirmed === result.total ? '. Все серии просмотрены.' : '. Проверьте отметки позже.');
        d.report = null; d.hint.textContent = 'Назад — закрыть';
      }
    }).catch(function () {
      if (dialog !== d) return;
      d.saving = false; d.report = null;
      d.content.textContent = 'Не удалось подтвердить отметки. Откройте список заново для проверки.';
      d.hint.textContent = 'Назад — закрыть';
    });
  }
  function episodeKey(d, key) {
    if (d.saving) return;
    if (d.confirming) { if (key === 13) saveEpisodes(d); return; }
    if (!d.report) return;
    var list = d.report.missing, start = d.page * pageSize, count = Math.min(pageSize, list.length - start);
    d.notice = '';
    if (key === 37 || key === 39) {
      d.page = Math.max(0, Math.min(Math.ceil(list.length / pageSize) - 1, d.page + (key === 37 ? -1 : 1)));
      d.cursor = 0;
    } else if (key === 38 || key === 40) {
      d.cursor += key === 38 ? -1 : 1;
      if (d.cursor < -1) d.cursor = count;
      if (d.cursor > count) d.cursor = -1;
    } else if (d.cursor === count) {
      if (d.selected.size) return confirmEpisodes(d);
    } else if (d.cursor === -1) {
      d.selected = d.selected.size === list.length ? new Set() : new Set(list);
      d.cursor = count;
    } else {
      var entry = list[start + d.cursor];
      if (d.selected.has(entry)) d.selected.delete(entry);
      else d.selected.add(entry);
    }
    drawEpisodes(d);
  }
  function loadEpisodes(d) {
    d.menu = false;
    d.content.textContent = 'Проверяем отметки VoKino…';
    d.hint.textContent = 'Назад — закрыть';
    VoKinoBridge.seriesReport(d.item.id).then(function (report) {
      if (dialog !== d) return;
      if (!report) d.content.textContent = 'Не удалось проверить серии. Попробуйте позже.';
      else if (report.loginRequired) d.content.textContent = 'Для проверки серий войдите в VoKino+.';
      else if (!report.total) d.content.textContent = 'Вышедших серий пока нет.';
      else if (!report.missing.length) d.content.textContent = 'Все вышедшие серии просмотрены.';
      else { d.report = report; drawEpisodes(d); }
    }).catch(function () {
      if (dialog === d) d.content.textContent = 'Не удалось получить отметки VoKino.';
    });
  }
  function holdSeries(item) {
    var press = held = {item: item};
    press.timer = setTimeout(function () {
      if (press !== held || selectedSeries() !== item || document.hidden) return;
      var layer = node('div', 'episode-layer', document.getElementById('stage'));
      var panel = node('div', 'episode-panel', layer);
      panel.setAttribute('role', 'dialog');
      node('div', 'episode-heading', panel, item.title);
      var d = dialog = {layer: layer, item: item, menu: true, page: 0, cursor: 0, selected: new Set(),
        content: node('div', 'episode-content', panel), hint: node('div', 'episode-hint', panel, 'OK — выбрать     Назад — закрыть')};
      node('div', 'episode-action', d.content, 'Не просмотрено').onclick = function () { if (!held) loadEpisodes(d); };
    }, 850);
  }
  window.addEventListener('blur', dismiss);
  document.addEventListener('visibilitychange', function () { if (document.hidden) dismiss(); });
  document.addEventListener('keyup', function (e) {
    if (e.keyCode === 13 && dialog) dialog.okDown = false;
    if (e.keyCode !== 13 || !held) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var item = held.item;
    cancelHold();
    if (!dialog && selectedSeries() === item) launch();
  }, true);
  document.addEventListener('keydown', function (e) {
    var key = e.keyCode;
    if (held && key === 13) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (key !== 13) cancelHold();
    if (dialog && [37, 38, 39, 40, 13, 10009, 461, 27, 8].indexOf(key) >= 0) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (FreeMyTV.poke(false)) return;
      if (key === 13 && (dialog.okDown || e.repeat)) return;
      if (key === 13) dialog.okDown = true;
      if ([10009, 461, 27, 8].indexOf(key) >= 0) {
        if (dialog.confirming) { dialog.confirming = false; drawEpisodes(dialog); }
        else dismiss();
      } else if (key === 13 && dialog.menu) loadEpisodes(dialog);
      else episodeKey(dialog, key);
      return;
    }
    var st = FreeMyTV.state, custom = st.zone === 'catalog-tabs' || st.zone === 'catalog-cards', utility = st.zone === 'top' && st.top >= oldTopCount();
    if (!custom && !(st.zone === 'shelf' && e.keyCode === 38) && !(utility && [37, 39, 40].indexOf(e.keyCode) >= 0)) return;
    if ([37, 38, 39, 40, 13, 10009, 461, 27, 8].indexOf(e.keyCode) < 0) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (FreeMyTV.poke(e.keyCode === TV.keys.ok)) return;
    if (st.zone === 'shelf') { var rows = services(); focusRow(activeService || (rows.length ? rows[rows.length - 1].id : ''), 'cards'); return; }
    if (utility) { lastUtility = st.top - oldTopCount(); if (e.keyCode === 40) focusRow(services()[0] && services()[0].id, 'tabs'); else { var slots = TopControls.slots(), at = slots.indexOf(lastUtility); utilities(slots[Math.max(0, Math.min(slots.length - 1, at + (e.keyCode === 39 ? 1 : -1)))]); } return; }
    if (e.keyCode >= 37 && e.keyCode <= 40) move(e.keyCode === 37 ? -1 : e.keyCode === 39 ? 1 : 0, e.keyCode === 38 ? -1 : e.keyCode === 40 ? 1 : 0);
    else if (e.keyCode === 13) { if (part === 'tabs') { part = 'cards'; FreeMyTV.state.zone = 'catalog-cards'; focus(); } else if (selectedSeries()) holdSeries(selectedSeries()); else launch(); }
    else { FreeMyTV.state.zone = 'shelf'; FreeMyTV.move(0, 0); focus(); }
  }, true);
  document.documentElement.classList.add('catalog-main');
  root = node('div', '', document.getElementById('stage')); root.id = 'catalog-home'; holder = node('div', 'catalog-rows', root); empty = node('div', 'catalog-no-services', root, 'Включите каталоги и вкладки в настройках');
  root.onscroll = function () { services().forEach(function (s) { var view = elements[s.id]; if (view && view.box.offsetTop < root.scrollTop + root.clientHeight && view.box.offsetTop + view.box.offsetHeight > root.scrollTop) revealImages(s.id); }); };
  function resetPages() { Object.keys(choices).forEach(function (id) { choices[id].page = 1; choices[id].card = 0; }); VoKinoBridge.offsets = {}; render(); }
  window.CatalogHome = {resetPages: resetPages, refresh: render, paint: focus, focus: focusRow, selection: function () { return {service: activeService, part: part, choices: JSON.parse(JSON.stringify(choices))}; }, restore: function (saved) { if (!saved) return; services().forEach(function (s) { var row = saved.choices && saved.choices[s.id]; if (row && typeof row.tab === 'string') choices[s.id] = {tab: row.tab, card: Math.max(0, Math.min(15, Number(row.card) || 0)), page: Math.max(1, Math.min(1000, Number(row.page) || 1))}; }); focusRow(saved.service, saved.part === 'tabs' ? 'tabs' : 'cards'); }};
  CatalogConfig.onChange(resetPages);
  CatalogFeeds.onChange(render); MyShowsCatalog.onChange(render); Data.onChange(render); render();
  function refreshMyShows() {
    if (document.hidden || !elements.myshows) return;
    var selected = state('myshows');
    if (selected.tab === 'episodes' || selected.tab === 'movies') render();
  }
  setInterval(refreshMyShows, 15000);
  document.addEventListener('visibilitychange', refreshMyShows);
})();
