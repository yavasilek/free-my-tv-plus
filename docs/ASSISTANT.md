# Передача проекта Codex или другому помощнику

[Установка](../INSTALL.md) · [Возможности](../README.md) · [Home Assistant](HOME_ASSISTANT.md) · [Правила](../AGENTS.md)

Эта инструкция не зависит от предыдущего чата или компьютера автора. Рабочая ветка — `main`; версии сохраняются тегами. Адреса, аккаунты и сертификаты относятся к владельцу **новой установки**.

## Готовое задание для помощника

Скопируйте текст, добавив известные данные. Пароли и ключи не вставляйте.

```text
Установи и настрой Free My TV Plus из https://github.com/yavasilek/free-my-tv-plus
на моём телевизоре. Прочитай AGENTS.md, INSTALL.md и docs/ASSISTANT.md
в ветке main. Нужна именно версия Plus со всеми дополнениями.

Телевизор: [модель, Android TV/Google TV или Samsung Tizen, версия ОС].
Город: [город]. Компьютер: [Windows/macOS/Linux].
Сервисы: [VoKino, YouTube/SmartTube, Кинопоиск, Иви, Emby].
Home Assistant и MyShows: [не нужны / подключить свой сервер].

Узнай недостающее, проверь инструменты и прежнюю установку. Используй готовый
релиз, если сборка не нужна. В аккаунты войду сам, секреты введу локально.
Не используй домашние адреса и ключи автора. Не отключай системные приложения
и не удаляй данные ради установки. Сохрани подпись для будущих обновлений.
Проверь пульт, поиск, историю VoKino+, переходы и возврат. Укажи, что
подтверждено на моём ТВ и что требует моей проверки.
```

## Порядок работы

1. Определите модель, ОС, текущую версию и наличие прежнего сертификата. IP ТВ и компьютера нужны для сетевой установки Samsung, но не обязательны для установки Android APK файловым менеджером.
2. Выберите [Android v2.1.0-plus.1](https://github.com/yavasilek/free-my-tv-plus/releases/tag/v2.1.0-plus.1) или [Samsung v2.0.2-plus.1](https://github.com/yavasilek/free-my-tv-plus/releases/tag/v2.0.2-plus.1). У Samsung минимальная версия в обоих WGT — Tizen 4.0, проверку на физическом Tizen 4/5 выполняйте с владельцем. Прежний стабильный Samsung 1.5.1 остаётся **Latest**. [Матрица обновления основы](UPSTREAM.md) указывает, какие функции оригинала доступны в Plus. Не подменяйте Plus оригинальным приложением.
3. Установите по INSTALL.md. Владелец разрешает источник Android или включает Developer Mode Samsung и входит в Samsung для сертификата. На Samsung оба WGT подписываются одним author certificate.
4. Подключите свой VoKino+ и проверьте историю после возврата и обновление сессии после повторного входа. Токен не выводите и в URL не добавляйте.
5. На Android установите SmartTube прямо через Настройки → SmartTube; разрешение источника и системное подтверждение выполняет владелец. Не ищите сторонние APK и не обходите проверку подписи. Настройте избранное, каталоги/вкладки, поиск, город и заставку. Home Assistant подключайте только по запросу.
6. Выполните чек-лист INSTALL.md на целевом ТВ. Владелец подтверждает воспроизведение и нужные карточки. Для MyShows сначала чтение, затем реальная новая отметка; фиктивных просмотров не создавайте.
7. Передайте версии, способ запуска, место хранения сертификата без пароля, выполненные проверки и ограничения. В отчёт не копируйте секреты.

Запрос установки разрешает обычные обратимые шаги без повторных подтверждений. Потерянный сертификат не разрешает удаление данных. Android Plus не требует процедур отключения launcher и `setupwraith` из руководства оригинала CLAUDE.md.

## Исходники и сборка

```sh
git clone --branch main https://github.com/yavasilek/free-my-tv-plus.git
cd free-my-tv-plus
```

Для воспроизведения опубликованной версии используйте её тег; для разработки — main. Проверьте `git status`, URL remotes и имеющиеся инструменты. В Windows `python3` можно заменить на `python`; для `.sh` нужен Git Bash либо Linux/macOS.

| Цель | Требования и команда | Результат |
| --- | --- | --- |
| Android Plus, debug | Python 3.9+, JDK 17+, SDK platform android-34+ / build-tools 34+, `JAVA_HOME`, `ANDROID_HOME`; `python3 android/plus/build.py --debug` | APK в `out/android-plus/debug/`, другая подпись |
| Android Plus, release | Те же инструменты, `FMTV_PLUS_KEYSTORE`, `FMTV_PLUS_KEYSTORE_PASS`; `python3 android/plus/build.py --release` | `FreeMyTV-Plus-AndroidTV.apk`; для обновлений сохраняется прежняя подпись |
| Samsung Plus | Python 3; `python3 tizen/build.py --plus --generic --preview` | `FreeMyTV-Plus-tizen.wgt`, без подписи, и `out/tizen-plus/` |
| Samsung VoKino+ | `python3 tizen/plus/vokino-plus.py` | `VoKino-Plus-tizen.wgt`, без подписи |
| Оригинальные приложения | [CLAUDE.md](../CLAUDE.md), [README.upstream.md](../README.upstream.md) | Исходные Android, webOS и Tizen; это не Plus |

Публичный Samsung собирается с `--generic`; Android Plus не читает `config.properties`. Ключ подписи и его защищённую резервную копию храните вне репозитория. Не печатайте переменные секретов в логи. Debug-подпись не обновит публичный APK.

## Карта кода

| Область | Путь от корня |
| --- | --- |
| Исходный общий веб-интерфейс | `web/`, `tools/webapp.py`; сохраняйте ES5 |
| Применение Plus | `tizen/plus/overlay.py`, `compact-adapter.js`, `performance.css` |
| Ряды, вкладки, Обзор | `tizen/plus/catalog-config.js`, `catalog-feeds.js`, `catalog-home.js`, `vokino-sections.js` |
| Поиск | `tizen/plus/vokino-search.js`, `kinopoisk-search.js`, `kinopoisk-availability.js`, `ivi-search.js`, `combined-search.js` |
| Сессия Samsung | `tizen/plus/vokino-session*.js`, `vokino-plus/`, `vokino-plus.py`; общая подпись двух пакетов |
| Прогресс и MyShows | `tizen/plus/vokino-progress.js`, `myshows.js`, `home-assistant-app/`, `home-assistant-myshows*.yaml` |
| Док, кнопки, климат | `tizen/plus/favorites.js`, `dock-style.*`, `top-controls.js`, `home-climate.*`, `home-assistant-integration/` |
| Возврат Samsung и YouTube | `tizen/plus/autostart.js`, `tizentube-starter.*`, `tizentube.py` |
| Android Plus | `android/plus/build.py`, `java/`, `web/`; мост `FMTVPlatform` |
| Установка SmartTube | `android/plus/java/SmartTubeInstaller.java`, `SmartTubePolicy.java`, `ApkProvider.java`; фиксированный официальный источник, хеш и подпись, интерактивный установщик Android |
| Сессия/заставка Android | `android/plus/java/SessionStore.java`, `VoKinoActivity.java`, `PlusDream.java` |
| Оригинальный Android | `app/`, `build.sh`, пакет `io.freemytv` |
| Происхождение и лицензии | `LICENSE`, [авторство Plus](../tizen/plus/README.md#авторство) |

В строках с несколькими именами общий префикс каталога распространяется на все имена. Сохраняйте общую реализацию каталогов и интерфейса: Android использует её через адаптер, а не независимую копию.

## Проверки и публикация

Нужны Node.js 18+, npm и Bash в дополнение к инструментам сборки:

```sh
npm ci --prefix tizen/plus
npx --prefix tizen/plus playwright install chromium
tools/check.sh
python3 tizen/build.py --plus --generic --preview
python3 tizen/plus/test_build.py
node tizen/plus/test_suite.mjs
node tizen/plus/test_autostart.mjs
node tizen/plus/test_tizentube_starter.mjs
node tizen/plus/test_kinopoisk.mjs
node tizen/plus/test_catalogs.mjs
node tizen/plus/test_home_catalogs.mjs
npm test --prefix tizen/plus
```

`tools/check.sh` проверяет оригинальный Android и Android Plus, переводы, webOS/Tizen и совместимость общего интерфейса. Вместо загрузки Chromium можно задать `CHROME_PATH` к Chrome. [Приёмка Android в эмуляторе](../android/plus/README.md#сборка-и-проверки) использует фиктивные кинотеатры и сессии; их не включают в релиз и не ставят на личный ТВ.

До публикации выполните действующие локальные preflight/hooks и полные GitHub workflows **Check** и **Tizen Plus** на точном коммите. Если фильтр не запустил workflow, запустите вручную; skipped не означает проверку. Проверьте версии, подпись, отсутствие личных данных и SHA-256; скачайте опубликованные артефакты и сравните суммы. Не переписывайте опубликованные теги. Не повышайте предварительный Android до стабильного без проверки на целевом ТВ.

Всегда адресуйте GitHub явно: `gh ... -R yavasilek/free-my-tv-plus`. Не включайте Pages ради установки приложения: сайт оригинала отдельный. Подробности — [.github/CI.md](../.github/CI.md).
