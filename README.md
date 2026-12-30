# Where we've been

[中文说明在下面](#我们去过的地方)

A map of the places you have been to: the world by country, the United States by state, China by province. Places you have visited are in colour (one colour for places both of you have been to, one for each of you alone), the rest is pale gold. Click a place to see the year and month of every visit, what you saw there, and a link to the video if you made one; the map marks its capital with a star (every country, every US state and every Chinese province). Pick a year to see only that year. The search box finds any place of the map that is showing, visited or not, by its Chinese or English name, a nickname or a code ("California", "加州", "CA"; "UK", "英国"; "USA", "America"): the world map searches countries and territories, the US map the states (with DC and the territories), the China map the provinces. Choosing a result is the same as tapping the place on the map.

Live: https://yizhouyu.dev/trip/

![The map of US states, visited ones in colour](docs/screenshot.png)

It is a static page: plain HTML, CSS and JavaScript, no build step, no server, no API keys. English and Chinese, light and dark, works on a phone.

## Make one in the browser, no code

Anyone can make their own map on the page itself: open `/trip/make/` (or "Make your own map" under the list; when a map is already started in this browser, the button on the first screen says "Continue your map · 2", with how many places it has). The first time, the panel asks one question, "Is it just you, or two of you?" (it can be changed later; names are optional, the defaults are "Me" and "My +1"). Then tap a place on the map: a small card opens right over it with its name, its capital, "Who has been?" and one row of choices: "Me · My +1 · Both" (the names when they are typed; one person: "Been"). The same words are used everywhere: in the card, the list, the key, the note after a choice and the saved picture, with "Not yet" for a place nobody has been to. A choice marks the place and closes the card; choosing the same again, or "Not yet", takes it off. A tap outside the card, Esc, a scroll or moving the map closes it and marks nothing, so looking around is free. Small places are in a searchable list under the map: each row says who has been, and a tap on it opens the same card. The world map, the US states and the Chinese provinces all work the same way. Once a place is marked, copy the link, save a picture (1200×630, for posting) or post it to X (the three buttons wait until then): the post is the picture, one short line, a blank line, "Make yours:" and the address of the maker (`make/`), never the long link of your map, then "by @you" if the site has its own X account (`credit` in `site.js`). On a phone the share sheet sends the picture and the words together (pick X); on a computer the picture is copied (or downloaded where the browser will not copy a picture), a small box on the page shows it and says how to paste it, and its "Open X" button opens X's compose box with the words. A shared map is read by somebody else, so it never says "me": with one name it reads "Ann & their +1", with none "Person A" and "Person B". A link with a map in it (a shared one, or "Copy & edit") never asks the question.

The whole map is in the link, after the `#` (`/trip/make/#m=1.<world>.<US>.<China>&a=<name>&b=<name>`: two bits a place, three places to a character), so it never reaches a server or the analytics; the map you are working on is kept in your browser. Nothing is uploaded and there is no sign-in. Whoever opens the link sees the map read-only, with buttons to make their own or to start from this one. `make/index.html` is only there for the link preview (`cover-make.jpg`); it sends the browser on to the map. Opening the page without a `#` still shows the map of `visited.js`, as before.

## Make it yours

1. **Copy it.** Press **Use this template** at the top of this page and create your own repository.
2. **Put in your trips.** Copy `visited.example.js` over `visited.js` and replace the rows with your own (you can do this in the GitHub editor). One row per trip:

   ```js
   { when: '2024-05', where: ['JPN'], zh: '东京、京都', en: 'Tokyo, Kyoto' },
   ```

3. **Turn on Pages.** In your repository: Settings → Pages → Source: **GitHub Actions**. Every push then publishes the map at `https://<you>.github.io/<repository>/` within a minute or two.

**Search engines and link previews.** The page ships indexable, with no `noindex`, no canonical address and no picture address for link previews, so that a copy never points anybody at somebody else's site. Everything that names the address of your page goes between the `<!-- site:head` and `<!-- /site:head -->` comments in `index.html` (a canonical link, `og:url`, `og:image`, `twitter:card`; the comment shows an example). If you do not want the page indexed, add `<meta name="robots" content="noindex">` there. The map itself is drawn by JavaScript, so `index.html` also has an empty `<!-- site:about -->` block inside the About dialog: put a few plain sentences there (what the map is, a few numbers, links) for search engines and other readers that run no JavaScript. The dialog is closed, so it takes no room and nothing on the page moves; the page puts its own About there when it is opened. `make/index.html` carries a short description of the maker for the same readers.

Then make the words your own: the title and all other text are in `i18n.js` (the page says "we", "I" and "my wife": change it to fit), and the address, title, description and picture for link previews are at the top of `index.html` (make your own `cover.jpg`: open the page with `?cover=1` in a 1200×630 window and take a screenshot). Everything that belongs to the person who runs a site is in `site.js`, and the template ships with all of it off: **counting visits** (`analytics`: your own GoatCounter / Google tag / Cloudflare accounts, only on your own address; what is counted, and what never is, is in [`docs/analytics.md`](docs/analytics.md)), **a credit line** (`credit`: "Made by @you" under the list, and the handle added to posts on X from the maker), the **"Post on X" button** (`shareX`), and **links to your other maps** (`moreMaps`: a list of `{ en, zh, href }`, shown at the end of About and in the line under the list). **Short links** (`shortLinks`, off) need a small server of your own: with `{ endpoint: '/m' }` the maker's one link button is "Get your link" instead of "Copy link": it stores that one map on your server and copies `<your site>/m/<id>` (if the server cannot be reached, the long link is copied instead); later changes from the same browser update the same link, and it can be deleted. The maker also gets a private edit link, `<your site>/m/<id>#k=<token>` (the token after `#` never reaches the server), to copy or send to themselves: opened in any other browser, it checks the token with an ordinary update and hands that browser the map to edit or delete. A map that browser already had is put aside, and the maker says so with "Bring back mine" (until the first change). The edit link's button says "Copy edit link", never just "Copy", so it is not taken for the link to share. With `fullLink: true` a quiet line under the button copies the long link instead (nothing uploaded). The API (three requests) is at the end of `mine.js`; the author's own server is `workers/trip-links` in his homepage repository (a Cloudflare Worker with D1). Off, nothing is ever uploaded. A copy of this repository therefore never counts visits into anybody else's account and never carries anybody's name. The pictures saved from the maker show your page's own address. The small "Make your own map" link under the list (`#src` in `index.html`) opens the maker; keep it or delete it. The maker's share address `make/index.html` has a `site:head` block of its own, for its link preview (`cover-make.jpg`).

To look at it on your computer: `python3 -m http.server 8000`, then open http://localhost:8000/.

## The data file: `visited.js`

| Field | What to write |
|---|---|
| `when` | `'YYYY-MM'`, the month the trip started. `'YYYY'` if you only know the year. `''` if you do not know: then no date is shown. |
| `to` | Optional `'YYYY-MM'`, when the trip ran into another month. |
| `where` | The places the trip lights up (see the codes below). A list, or, when one trip covered several places, `{ code: { zh, en, vlog, vlogs } }` so that each place shows only what was seen there. |
| `zh`, `en` | A few words on what you saw, in Chinese and English. `''` if all you know is that you have been. |
| `vlog` | Optional link to a video or playlist (the card says "Watch the vlog ↗"). |
| `vlogs` | Optional, when a trip or one of its places has several videos: `[{ zh, en, url }, …]`, one short title each in Chinese and English (`{ zh: '大蓝洞', en: 'Great Blue Hole', url: '…' }`). The card lists them all by title ("Watch the vlogs: Xunantunich ↗ · Great Blue Hole ↗") in place of `vlog`; with more than four it shows the first three and "N more", so the card stays short. One video: `vlog` is enough. A list of one is shown like `vlog`. Rows with only `vlog` work as before. |
| `who` | Leave out when you went together. `'both'`: each of you has been, not on the same trip. `'me'` / `'wife'`: one of you went. The map shows everything in three colours; the two people can be switched off one at a time, and the key filters to one kind. |
| `about` | Optional `{ zh, en }` words in place of a date, such as `In middle school`. |
| `home` | `true` for a place you grew up in (no date). |

Place codes:

- Countries: ISO 3166-1 alpha-3, as listed in `data/places.json` (`MEX`, `JPN`, `CAN`).
- US states: `US-` + postal code (`US-NY`, `US-CA`, `US-DC`). Puerto Rico is `PRI`, the US Virgin Islands `VIR`; both count as the United States on the world map.
- Chinese provinces: `CN-` + two letters, as listed in `data/cn-provinces.json` (`CN-SH`, `CN-SC`, `CN-XJ`).

A state or a province also lights up its country on the world map, so for the United States and China use the state or province code whenever you know it.

`visited.js` also names the country you live in (`export const HOME = 'USA'`): on the world map, the list of years offers a year only if you went to another country that year. A map with fewer than two years to offer shows no list of years.

Everything else (counts, percentages, colours, the list, all three maps) is worked out from these rows.

## Tests

No build, no dependencies for the page; the checks use Node 20+ only.

Test downloads go to a temp dir; never ~/Downloads. (The browser checks launch Chrome with `downloadsPath` under `/tmp`.)

```
node --test tests/data.test.mjs tests/mine.test.mjs  # data and words: every capital sits on its country, no Chinese in English, no English sentences in Chinese, no "scratch"; the share link format of "make your own" (frozen order, round trip, names as plain text); how typed text finds a place (names, codes, aliases, best match first); the aliases themselves
npm i --no-save playwright-core && node --test tests/*.test.mjs   # also in Chrome: a count of one is never plural ("1 country or territory"), and on a phone of 320 to 400 the key and the big count never touch + or the map (`tests/count.test.mjs`); nothing on the page moves when a place is picked or marked or searched for, the card and the bar, one colour for both of us, making a map, its link, picture and post, the search box (what it finds, Esc, keyboard, 16px, no typed word counted), the "make your own" entry on the first screen
```

## Colours

Every colour on the page and on the map is a CSS variable at the top of `style.css`. There are two palettes, each in light and dark: macaron (the default) and morandi (`<html data-palette="morandi">`, or add `?pal=morandi` to the address to try it). The three colours that say who has been to a place are `--w-both`, `--w-me` and `--w-wife` (green, blue and orange). Change the values there and the map, the key, the list and the saved pictures follow; the words for the three colours in the About text are `HUE` at the top of `i18n.js`. `tests/palette.test.mjs` checks a new set: no red with a blue (a US map in red and blue reads as an election map), no purple, and every pair far enough apart, also for colour-blind eyes.

## Files

| | |
|---|---|
| `index.html`, `style.css` | The page and its look. |
| `visited.js` | Your trips. The only file you need to edit. |
| `i18n.js` | Every word on the page, Chinese and English. |
| `data/aliases.json` | The other names people type into the search box (`UK`, `加州`, `Holland`, `川`). Only used for matching, never shown; add your own. How a typed text is matched (case, accents, hyphens, start of a name first) is `findPlaces` in `mine.js`, which the list of the maker uses too. |
| `site.js`, `track.js` | The settings of one site (counting, credit, Post on X, short links), and the one place that counts. |
| `app.js` | State, the list, the numbers. |
| `mine.js` | Making your own map in the browser: the link format, the draft, the picture to save; and `findPlaces`, the one way of matching a typed text to a place (the search box and the maker's list). |
| `make/` | The share address of a visitor's map, with its own link preview (`cover-make.jpg`). |
| `map.js` | The map: pan, zoom, tap, and the reveal animation. |
| `geo.js` | Decoding the map files and the projections. |
| `data/` | Base maps and the country list. |
| `tools/` | Scripts that rebuilt the base maps and `data/capitals.json`, and `stamp.py` (below). |
| `tests/` | Checks on the data, the words and the page (below). |

The publish workflow runs `tools/stamp.py`, which adds a version stamp to every script, style and data reference, so that a visitor's browser never runs an old cached script against newer data. If you host the files another way, run `python3 tools/stamp.py` yourself before uploading.

## Map data

The code is under the MIT licence (`LICENSE`). The files in `data/` come from these sources:

| File | Source | Terms |
|---|---|---|
| `data/world.json` | [world-atlas](https://github.com/topojson/world-atlas) 2.0.2, `countries-50m.json`, built from Natural Earth 1:50m | ISC licence, © 2013–2019 Michael Bostock; Natural Earth is public domain |
| `data/us-states.json` | [Natural Earth](https://www.naturalearthdata.com/) 1:50m admin-1 states and provinces (lakes cut out) | Public domain |
| `data/cn-provinces.json` | Natural Earth 1:10m: countries in the "point of view: China" edition, admin-1 provinces, and the maritime indicator lines for China | Public domain |
| `data/places.json` | ISO 3166-1 codes; Chinese and English names from [Unicode CLDR](https://cldr.unicode.org/) | Unicode License v3, © Unicode, Inc. |
| `data/flags/*.svg` | [flag-icons](https://github.com/lipis/flag-icons) 7.2.3 | MIT licence, © 2013 Panayiotis Lipiridis |
| capitals in `data/us-states.json` and `data/cn-provinces.json` | Natural Earth 1:10m populated places | Public domain |
| `data/capitals.json` (capitals on the world map) | Coordinates from Natural Earth 1:10m populated places; which cities count as capitals, and the Chinese names, are written by hand in `tools/build_capitals.py`. A few small places that file lacks (Yaren, Gitega, the seats of some small territories) have hand-entered coordinates, accurate to about 0.01°. | Public domain (coordinates are facts; the selection and names are covered by this repository's MIT licence) |

Capitals on the world map (`data/capitals.json`, rebuilt by `python3 tools/build_capitals.py`):

- Every country has the capital it names itself. Where the work is split between cities, each gets a star and the card says what it does: South Africa (Pretoria, Cape Town, Bloemfontein), Bolivia, Sri Lanka, Eswatini, Côte d'Ivoire, Burundi, Benin, the Netherlands, Malaysia, Yemen.
- Israel shows Jerusalem, as Natural Earth and most atlases do, with "disputed" (有争议) in brackets and nothing more. Palestine and Nauru show only the seat of government (Ramallah, Yaren), worded as such, because neither names an agreed capital; Western Sahara shows none.
- Vatican City, Monaco and Singapore are city-states: the card says so and the map adds no second mark.
- Territories that are their own shape on the map (Greenland, Bermuda, Guam…) show their capital as a "首府" (in English still "Capital"). Hong Kong, Macao, Taiwan, Puerto Rico and the US Virgin Islands are drawn as part of China and the United States, so they have none of their own.

About the map of China: the outline follows the way China draws its own borders, as Natural Earth records that point of view, and the lines between provinces come from Natural Earth's admin-1 data. Land that the outline has and the provinces file lacks is joined to the province next to it (`tools/build_china.py`). Hong Kong, Macao and Taiwan are province-level units on that map, and on the world map they are drawn as part of China. It is not an officially reviewed map, and Natural Earth draws nine dashes in the South China Sea. On the world map, borders are Natural Earth's default (de facto) ones. The maps are here to mark where someone has been, nothing more.

---

# 我们去过的地方

一张记录去过哪里的地图：世界按国家、美国按州、中国按省。去过的地方是彩色的，其余是金色。点开一个地方，能看到每次去的年份和月份、看了什么，有视频的带链接。搜索框能找当前这张图上的任何地方，去过没去过都行：中文名、英文名、常见叫法或代码（「加州」「California」「CA」，「英国」「UK」）；世界图搜国家和地区，美国图搜州（含华盛顿特区和领地），中国图搜省级行政区。选中一个结果和点地图上那个地方一样。别名在 `data/aliases.json`，只用来匹配，不显示。

线上：https://yizhouyu.dev/trip/

纯静态页面：只有 HTML、CSS 和 JavaScript，不用构建、不用服务器、不用任何密钥。中英文、深浅色、手机上也能用。

## 不写代码，在网页上做一张

打开 `/trip/make/`（或者名单下面的「做一张自己的」；这个浏览器里已经开始做了一张，首屏的按钮就写「接着做你的图 · 2」，数字是标了几个地方）。第一次打开时，面板里会问一句「就你一个，还是两个人？」（之后可以改；名字可以不填，默认是「我」和「Ta」）。然后点地图上的一个地方：它正上方会弹出一张小卡片，写着地名、首都、「谁去过？」，下面一排选项「我 · Ta · 都去过」（填了名字就用名字；一个人时只有「去过」）。卡片、名单、图例、选完后的提示和存下来的图，用的都是这一套说法，没人去过的地方叫「还没去过」。选一项就标上，卡片关掉；再选同一项或点「还没去过」就取消。点卡片外面、按 Esc、滚动页面或拖动地图，卡片关掉，什么都不标，所以随便点着看也没关系。小地方在地图下面可搜索的名单里找：每一行写着谁去过，点它弹出同一张卡片。世界、美国各州、中国各省三张图都一样。标了第一个地方以后，才能复制链接、存图（1200×630 横图，适合发帖）、发到 X（在那之前三个按钮是灰的）：发出去的是这张图、一句话、一个空行、「你也做一张：」和做地图的地址（`make/`），不是自己那张图的长链接；网站有自己的 X 账号时（`site.js` 里的 `credit`），后面再加「by @账号」。手机上弹出系统分享菜单，选 X，图和文字一起发；电脑上图片先复制好（浏览器不让复制图片时就下载下来），页面上弹出一个小框，显示这张图，告诉你怎么粘贴，点里面的「打开 X」才打开发帖框。分享出去的图是别人在看，所以不会写「我」：只填了一个名字时写「Ann和Ta」，都没填时写「甲」「乙」。带着整张图的链接（别人分享的，或者「复制一份来改」）打开时不会问这个问题。

整张图都在链接 `#` 后面，不会发给服务器，也不会进统计；正在做的那张存在你自己的浏览器里。什么都不上传，不用登录。别人打开链接看到的是只读的图，上面有「做一张自己的」和「复制一份来改」。不带 `#` 打开页面，仍然是 `visited.js` 里的那张图。

## 三步变成你自己的

1. **复制。** 点这个页面顶部的 **Use this template**，建一个你自己的仓库。
2. **填上你的行程。** 用 `visited.example.js` 覆盖 `visited.js`，把里面的行换成你自己的（在 GitHub 网页上就能改）。一趟旅行一行：

   ```js
   { when: '2024-05', where: ['JPN'], zh: '东京、京都', en: 'Tokyo, Kyoto' },
   ```

3. **打开 Pages。** 在你的仓库里：Settings → Pages → Source 选 **GitHub Actions**。之后每次推送，一两分钟内地图就会发布到 `https://<你>.github.io/<仓库名>/`。

然后把文字改成你自己的：标题和所有文字在 `i18n.js`（页面里写的是「我们」「我」「太太」，按你的情况改），网址、标题和链接预览的描述在 `index.html` 开头。统计、署名（页脚「做的人 @…」）、「发到 X」按钮、你其他地图的链接（`moreMaps`，显示在「说明」末尾和名单下面那一行）和短链接（`shortLinks`，要有自己的服务器；打开后制作页只有一个链接按钮「获取链接」，给的是短链接，服务器连不上时退回复制长链接；同时给一条私人编辑链接 `<网站>/m/<id>#k=<钥匙>`（钥匙在 `#` 后面，不发给服务器），在别的浏览器打开它就能接着改、能删（那个浏览器原来的图会放到一边，页面上有「恢复我原来的」，改动之前一点就回来）；按钮写「复制编辑链接」，不只写「复制」，免得当成分享用的链接；`fullLink: true` 时按钮下面多一行「改为复制完整链接（不上传）」；API 在 `mine.js` 末尾，作者自己的服务器是他主页仓库里的 `workers/trip-links`）都由 `site.js` 决定，模板默认全部关闭（统计和署名为空），换成你自己的账号即可；统计记什么、不记什么见 `docs/analytics.md`。

每个字段怎么写，见上面英文部分的表格，或者 `visited.js` 开头的说明。一个地方有好几集视频时用 `vlogs`：`[{ zh: '大蓝洞', en: 'Great Blue Hole', url: '…' }, …]`，每集一个中英文短标题，卡片上写「看 vlog：苏南图尼奇金字塔 ↗ · 大蓝洞 ↗」，多于四集时先列三集和「还有 N 集」；只有一集用 `vlog` 就行，原来只写 `vlog` 的照常能用。地点代码：国家用三字母码（`data/places.json`），美国各州用 `US-` 加邮政缩写，中国各省用 `CN-` 加两个字母（`data/cn-provinces.json`）。

点一个国家、州或省，地图上会用星号标出首都、首府或省会（世界图的首都数据和特殊情况的处理见上面的 "Map data"；`tests/` 里有自动检查）。地图数据的来源和许可见上面的 "Map data"。中国图的轮廓按中国的画法（Natural Earth 的中国视角版本），不是经过审图的官方地图。

## PR previews

This repository's pull requests get a Vercel preview (project `scratch-map`, URL commented by the Vercel bot). `vercel.json` makes previews `noindex` and stops `main` from deploying to Vercel; the live copy stays on GitHub Pages. The template counts no visits (`site.js` `analytics: null`), so previews send nothing to any analytics service. If you copy this template you can delete `vercel.json`.
