# 5e14 Bestiary GM Badges — расширение для Owlbear Rodeo

Расширение позволяет Мастеру (GM) привязать токен к странице монстра с
`https://5e14.ttg.club/bestiary`, автоматически распознать **Класс брони (AC)**,
**Хиты (HP)** и **Скорость**, бросить кости из формулы HP и показывать компактные
бейджи со статистикой **рядом с токеном на сцене**. Игроки (`PLAYER`) не видят
ни бейджей, ни их DOM-элементов.

## Что реализовано

- Пункты контекстного меню токена (ПКМ) только для GM:
  - «Вставить ссылку из бестиария (5e14.ttg.club)» — для токена без привязки;
  - «Обновить данные / перебросить HP из бестиария» — для привязанного токена;
  - «Очистить привязку к бестиарию».
- Устойчивый парсер по текстовым меткам (не зависит от CSS-классов):
  - `11`, `15 (натуральный панцирь)`, `13 + бонус мастерства (природный доспех)`;
  - `19 (3к10 + 3)`, `45 (6d8 + 18)`, `10 + пятикратный уровень шамана`;
  - `30 фт., летая 60 фт.`, `30 ft., fly 60 ft.`.
- Автоматический бросок формул `XdY±Z`, `XdY`, `2d6-1`, `3к10 + 3`,
  `1к8 + 2к4 + 5` (латиница/кириллица, пробелы, длинный минус).
- Сохранение данных в `metadata` токена под ключом
  `ru.custom.ttg-bestiary/statblock` — данные переживают перезагрузку страницы
  и переключение сцен.
- GM-оверлей в прозрачном полноэкранном `OBR.modal`: бейджи следуют за позицией
  и масштабом сцены, не перекрывают сам токен. Клик по HP перебрасывает формулу.
- Ручная правка AC/HP/Скорости, если сайт изменил вёрстку или парсер не распознал
  нестандартную запись.
- Два режима отображения: только выделенный токен (по умолчанию) или все
  привязанные токены (переключатель в-action поповере).

## Структура проекта

```text
src/
  main.ts          — точка входа background-скрипта: SDK, меню, GM-оверлей
  contextMenu.ts   — регистрация пунктов ПКМ и открытие формы
  parser.ts        — загрузка HTML, парсинг AC/HP/Speed, автоматический бросок HP
  dice.ts          — разбор и бросок формул костей
  gmOverlay.ts     — проверка роли GM, расчёт координат, отрисовка бейджей
  formEntry.ts     — UI формы привязки/ручной правки
  actionEntry.ts   — UI настроек расширения
  config.ts        — localStorage-настройки CORS-прокси и режима бейджей
  store.ts         — чтение/запись metadata токена
  types.ts         — типы и константы namespace
public/
  manifest.json    — манифест Owlbear Rodeo
  *.svg            — иконки действия и контекстного меню
background.html    — скрытая страница фонового скрипта
index.html         — action popover (настройки)
form.html          — модальное окно привязки
overlay.html       — полноэкранный прозрачный слой бейджей
```

## Разработка

Требуются Node.js 20+ (проверено на Node 22) и npm.

```bash
npm install
npm run dev
```

Vite поднимет dev-сервер (обычно `http://localhost:5173`). Манифест для
установки во время разработки: `http://localhost:5173/manifest.json`.
Обратите внимание: Owlbear Rodeo должен иметь доступ к этому адресу; для удалённой
установки используйте HTTPS-хостинг.

Проверка типов и тесты парсера/костей:

```bash
npm run typecheck
npx esbuild scripts/smoke.ts --bundle --platform=node --format=esm --outfile=smoke.mjs && node smoke.mjs
```

## Сборка

```bash
npm run build
```

Готовые файлы появятся в `dist/`:

```text
dist/
  manifest.json
  background.html
  index.html
  form.html
  overlay.html
  icon.svg, link.svg, refresh.svg, clear.svg
  assets/*.js, assets/*.css
```

Сборка двухэтапная: сначала `tsc --noEmit` (строгая проверка типов), затем Vite.
`base: "./"` в `vite.config.ts` означает, что расширение можно заливать как в корень
домена, так и в подпапку (например, GitHub Pages `https://<user>.github.io/<repo>/`).

## Хостинг

### Рабочая ссылка (Netlify)

Основной стабильный адрес расширения:

```text
https://ttg-bestiary-obr.netlify.app/manifest.json
```

Сайт привязан к репозиторию через GitHub Actions (`.github/workflows/netlify.yml`):
каждый `push` в `main` пересобирает проект и публикует `dist/` на Netlify.
Секреты `NETLIFY_AUTH_TOKEN` и `NETLIFY_SITE_ID` хранятся в настройках репозитория GitHub.

### GitHub Pages (резервный вариант)

Используйте специальный манифест с **абсолютными** URL:

```text
https://antonkirillov2323-lab.github.io/ttg-bestiary-obr-extension/manifest-github.json
```

Обычный `manifest.json` содержит относительные пути. Owlbear Rodeo разрешает их
от корня домена, а не от папки репозитория, поэтому на GitHub Pages он пытается
открыть `https://antonkirillov2323-lab.github.io/index.html` вместо
`https://antonkirillov2323-lab.github.io/ttg-bestiary-obr-extension/index.html`.
`manifest-github.json` обходит эту проблему.

В некоторых сетях `*.github.io` сбрасывается VPN/фаерволом — тогда используйте Netlify.

### Другой статический хостинг

1. Build command: `npm run build`.
2. Output directory: `dist`.
3. Убедитесь, что `manifest.json` отдаётся с `Content-Type: application/json`,
   а HTML/JS/CSS — с `Content-Type: text/html`, `text/javascript`, `text/css` по HTTPS.
4. Избегайте CDN вроде jsDelivr для HTML-файлов: они могут отдавать HTML как
   `text/plain`, из-за чего поповер расширения не запустится.

### Локальный сервер

```bash
npm run build
npm run preview   # http://localhost:4173/manifest.json
```

Для доступа с другого компьютера используйте HTTPS-туннель или reverse proxy.

## «Залил и забыл»: GitHub Pages + Actions (рекомендуется)

В проекте уже лежит `.github/workflows/deploy.yml`. Он сам собирает `dist/` и
публикует его на GitHub Pages при каждом коммите в ветке `main`.

Одноразовая настройка:

```powershell
cd "C:\Users\anton\OneDrive\Документы\owlbear"
git init
git add .
git commit -m "initial extension"
git branch -M main
git remote add origin https://github.com/<ВАС_ИМЯ>/<РЕПОЗИТОРИЙ>.git
git push -u origin main
```

Затем в GitHub: **Settings → Pages → Source → GitHub Actions**.

После зелёного workflow откройте в браузере:

```text
https://<ВАС_ИМЯ>.github.io/<РЕПОЗИТОРИЙ>/manifest.json
```

Эту ссылку один раз вставляете в Owlbear Rodeo → Profile → Add Extension и
включаете расширение в комнате. Дальше достаточно `git add . && git commit && git push` —
OBR продолжит работать по той же ссылке, напрямую с `dist/` париться не нужно.

## Установка в Owlbear Rodeo

1. Откройте Owlbear Rodeo → меню расширений (Extensions) → Add Extension / «Добавить расширение».
2. Вставьте полный URL до `manifest.json`, например
   `https://<user>.github.io/<repo>/manifest.json`.
3. После установки в левом верхнем углу появится действие «5e14 Bestiary».
4. Войдите в комнату как GM, выделите токен и нажмите ПКМ.

## Использование

1. ПКМ по токену → «Вставить ссылку из бестиария (5e14.ttg.club)».
2. Вставьте ссылку вида `https://5e14.ttg.club/bestiary/giant_fly` и нажмите
   «Загрузить и привязать». Поля AC/HP/Скорость заполнятся автоматически,
   формула HP будет брошена сразу.
3. Бейдж появится рядом с выделенным токеном. Наведите на HP, чтобы увидеть
   формулу; нажмите по HP, чтобы перебросить.
4. Чтобы обновить данные, снова нажмите ПКМ → «Обновить данные / перебросить HP
   из бестиария». Чтобы убрать привязку — «Очистить привязку к бестиарию».

## Загрузка данных и fallback

Основной источник — встроенная база `public/data/bestiary.json`, собранная с
сайта заранее. Она лежит на том же домене, что и расширение, поэтому при
привязке монстра **не делается ни одного кросс-доменного запроса**: CORS,
прокси и VPN для загрузки данных не нужны.

Порядок загрузки:

1. Поиск монстра по slug во встроенной базе.
2. Если записи нет — прямой `fetch()` страницы (на случай, если заголовок CORS появится).
3. Затем запрос через встроенный CORS-прокси на Netlify.
4. Если и это не помогло — возможность ввести AC/HP/Скорость вручную кнопкой
   «Сохранить вручную».

Сайт `5e14.ttg.club` **не присылает** `Access-Control-Allow-Origin`, поэтому
браузер блокирует прямой `fetch()` из расширения. Запасной прокси:

```text
https://ttg-bestiary-obr.netlify.app/.netlify/functions/proxy?url={url}
```

Готовый файл `public/data/bestiary.json` уже лежит в репозитории, поэтому при
установке расширения ничего генерировать не нужно. Он собран из sitemap:
статблоки распарсены из HTML-страниц, а недостающие записи добраны через
внутренний API сайта (`scripts/build-bestiary-api.ts`, POST
`/api/v1/bestiary/{slug}`). Это даёт 2502 готовые записи с AC/HP/Speed.

Прокси — Netlify Function из `netlify/functions/proxy.js`. Он разрешает только
URL вида `https://5e14.ttg.club/bestiary/...` и добавляет
`Access-Control-Allow-Origin: *`.

Шаблон прокси использует плейсхолдеры:

- `{url}` → `encodeURIComponent(targetUrl)`;
- `{raw}` → исходный URL без кодирования.

Если плейсхолдеров нет, закодированный URL просто добавляется в конец шаблона.
Публичные бесплатные прокси ненадёжны — используйте встроенный.

## Безопасность и ограничения

- Роль проверяется через `OBR.player.getRole()` как в background-скрипте, так и
  в самом оверлее. Для `PLAYER` DOM бейджей не создаётся вовсе; при смене роли
  на `PLAYER` оверлей немедленно выгружается.
- Оверлей использует полноэкранный `OBR.modal` с `hideBackdrop`, `hidePaper` и
  `disablePointerEvents`. Координаты вычисляются через
  `OBR.viewport.transformPoint()` по bbox токена; опрос viewport обновляет
  позицию при панорамировании и зуме (~150 мс).
- Если Owlbear Rodeo изменит поведение полноэкранных модалок, координаты может
  потребоваться перекалибровать — вся логика лежит в `src/gmOverlay.ts`.
- Парсер ищет метки на русском и английском. Для нестандартной вёрстки
  предусмотрена ручная правка; формула HP хранится отдельно от броска.
- Расширение не отправляет данные монстра на сторонние серверы, кроме
  необязательного CORS-прокси, который выбираете вы сами.
