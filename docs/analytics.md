# 「去过的地方」地图的访问统计：记了什么、去哪看、发帖怎么带链接

这份说明对应 `track.js`（所有发送都经过它）和 `site.js`（开关和账号）。测试：`tests/track.test.mjs`。
和签证地图（`/demo/visa/`）是同一套做法：同样的三个服务、同样的事件名、同样的隐私规则；参数 `map=trip|visa` 区分是哪一页。

## 零、谁的数据发到谁的账号

- **模板默认什么都不记**：`site.js` 里 `analytics: null`，页面里没有统计脚本，也不发任何请求。别人复制这个仓库，不会把访问数据发到别人的账号上。
- 站点主人在 `site.js` 里填自己的账号才会开：

  ```js
  export const SITE = {
    analytics: { host: 'you.example', goatcounter: 'https://you.goatcounter.com/count', ga: 'G-XXXXXXXXXX', cloudflare: '<信标 token>' },
    credit: { handle: 'you', url: 'https://x.com/you' },   // 页脚「做的人 @you」，制作模式发到 X 的链接后面「via @you」
    shareX: true,                                           // 顶栏「发到 X」
  };
  ```

  三个服务都可以只填其中几个。只有页面跑在 `host` 这个地址上才会发（本地、预览、别的域名都不发）。
- 作者自己的站点把这些放在主页仓库的 `tools/trip_site.js`，同步脚本发布时用它替换 `site.js`，所以公开仓库里没有他的账号。

## 一、发帖时链接怎么写

在地址后面带 utm 参数（`lang=zh|en` 可选，决定对方打开时的界面语言）。每条帖子的 `utm_campaign` 起不同的名字，才分得出哪条帖子带来了人；名字只用小写字母、数字、下划线。

| 发在哪 | 链接 |
|---|---|
| X 中文帖 | `https://yizhouyu.dev/trip/?lang=zh&utm_source=x&utm_medium=social&utm_campaign=trip_zh_1` |
| X 英文帖 | `https://yizhouyu.dev/trip/?lang=en&utm_source=x&utm_medium=social&utm_campaign=trip_en_1` |
| 小红书 | `https://yizhouyu.dev/trip/?lang=zh&utm_source=xiaohongshu&utm_medium=social&utm_campaign=trip_xhs_1` |
| 一亩三分地 | `https://yizhouyu.dev/trip/?lang=zh&utm_source=1point3acres&utm_medium=forum&utm_campaign=trip_1p3a_1` |

- 想宣传「做一张自己的」，把 `/trip/` 换成 `/trip/make/`（带不带 `?lang=…&utm_…` 都会原样带过去），比如 `https://yizhouyu.dev/trip/make/?lang=zh&utm_source=x&utm_medium=social&utm_campaign=make_zh_1`。
- 同一个平台发第二条，把末尾的 `_1` 改成 `_2`。
- 想让人一打开就看到某个结果，把状态也带上，比如 `?v=us&sel=US-CA`；页面上点「复制链接」得到的地址就是这种格式。
- 为什么一定要带 utm：从 X 的 App 里点进来，浏览器常常不给 referrer（来源是空的），只有 utm 能说明「是 X 带来的」。
- 别人用页面上的「复制链接」「发到 X」分享出去的地址，页面会自动加上 `utm_source=share`（`utm_medium` 分别是 `link`、`x`），所以来源是 `share` 的访问就是别人转发来的；这个数字就是「有没有人分享、分享出去带回来多少人」。
- 在自己的浏览器里打开一次 `…/trip/?notrack=1`，这个浏览器以后就不计入统计（`?notrack=0` 恢复）。

## 二、去哪里看数字

- **GoatCounter**（不用 cookie，事件主要看这里）：页面访问是路径 `/trip/`；来源看 Referrers 面板；`utm_source`、`utm_campaign` 会被 GoatCounter 当作来源和 campaign 记下来。事件都是路径以 `trip/` 开头的行（一个事件一行，值写在路径里，例如 `trip/open_place/US-CA`）：在 Pages 面板里切到只看事件，筛选框里输入 `trip/open_place` 就是「点开地方」的总数和每个地方的明细。先选一个来源（比如 X）再看事件，能看到「X 来的人做了什么」。
- **Google Analytics**：Reports → Engagement → Events 是每种事件的次数，Realtime 能实时验证。要按参数拆分，需要一次性在 Admin → Custom definitions 里把下面这些参数注册成事件级自定义维度：`map, lang, device, entry, source, medium, campaign, ref, to, from, person, on, filter, view, year, code, via, scope, where`。不注册也能看到每个事件的次数。来源和 campaign：Reports → Acquisition → Traffic acquisition。
- **Cloudflare Web Analytics**：只有页面访问量，没有事件。
- 我没有登录这几个后台，界面名称以实际为准；事件是否到达，用 GoatCounter 的路径列表里有没有 `trip/visit/…` 行来确认。

## 三、记了哪些事件，各回答什么问题

事件名：小写加下划线、动词在前，同一个意思在「签证地图」和「去过的地方」用同一个名字。GoatCounter 里一行是 `trip/<事件>/<值>/<值>`。

| 事件 | GoatCounter 行 | 参数 | 回答什么问题 |
|---|---|---|---|
| `visit` | `trip/visit/<lang>/<device>/<entry>` | lang zh/en；device desktop/mobile/tablet；entry plain（直接进）/ state（链接里带了状态）/ maker（制作模式）/ shared（别人做的只读页）；utm 三项；ref；has_utm | 来了多少人，说什么语言，手机还是电脑，从哪类入口来 |
| `campaign` | `trip/campaign/<source>/<medium>/<campaign>` | source, medium, campaign | **哪条帖子带来了人**（只有链接带 utm 才有） |
| `referrer` | `trip/referrer/<域名>` | ref | 没带 utm 时从哪个网站来（只记域名，如 t.co） |
| `switch_view` | `trip/switch_view/<world|us|cn>` | to, from | 大家看哪张图 |
| `toggle_person` | `trip/toggle_person/<me|wife>/<on|off>` | person, on | 有多少人去切「我」「太太」（记切换后的状态） |
| `use_filter` | `trip/use_filter/<both|me|wife>` | filter, view | 点图例筛选（取消不记） |
| `pick_year` | `trip/pick_year/<年份|all>` | year, view | 看哪一年 |
| `open_place` | `trip/open_place/<地点代码>` | code, view, via map/list/search | 点开了哪个国家/州/省，是从地图、名单还是搜索框点的 |
| `search_start` | `trip/search_start/<world|us|cn>` | view | **有多少人用搜索框**：一次搜索从打出第一个字开始算一次（再打字、删字不重复记），选中一个结果或清空或按 Esc 之后重新打字才算下一次。**只记「搜了」，打的字不发** |
| `search_pick` | `trip/search_pick/<地点代码>` | code, view | 搜到了什么：最后选中的是哪个地点（只有代码）。和 `search_start` 对比就是「搜了几次、几次找到了」。同一下也会记一条 `open_place`（via=search） |
| `open_vlog` | `trip/open_vlog/<地点代码>` | code, view | 哪个地方的 vlog 链接被点了 |
| `replay_map` | `trip/replay_map/<view>` | view | 有多少人点「再放一遍」 |
| `switch_lang` | `trip/switch_lang/<en|zh>` | to | 有多少人切换语言（to 是切到哪种） |
| `open_about` | `trip/open_about/nav` | from | 有多少人看「说明」 |
| `copy_link` | `trip/copy_link/<view|make|short>` | scope | **传播**：复制了链接（view：他的地图；make：访客自己做的地图；short：复制了短链接） |
| `share_x` | `trip/share_x/<view|make>` | scope, view | **传播**：点了「发到 X」（只记点击，不知道发没发出去） |
| `save_image` | `trip/save_image/make` | scope | **传播**：存了自己做的地图的图 |
| `follow_x` | `trip/follow_x` | where | **涨粉**：点了页脚的「做的人 @…」 |
| `make_your_own` | `trip/make_your_own`（名单下面的链接）、`trip/make_your_own/top`（第一屏、标签页旁边的按钮） | from（只有第一屏的按钮带） | 点了「做一张自己的」；两个入口分开看，就知道第一屏的按钮有没有用 |
| `open_maker` | `trip/open_maker` | | 打开了制作模式（每个浏览器会话一次） |
| `open_shared` | `trip/open_shared`、`trip/open_shared/short` | scope（短链接才带） | 打开了别人分享的地图（short：从短链接打开的） |
| `make_short_link` | `trip/make_short_link` | | 生成了短链接（只有 site.js 打开了 shortLinks 才有这个按钮） |
| `delete_short_link` | `trip/delete_short_link` | | 删除了自己的短链接 |
| `save_edit_link` | `trip/save_edit_link/<copy|send>` | scope | 存了私人编辑链接（copy：复制；send：发给自己）。链接和钥匙都不发 |
| `open_edit_link` | `trip/open_edit_link` | | 在另一个浏览器打开了私人编辑链接，钥匙验证通过（只记这一下，不记是哪张图） |
| `remix_map` | `trip/remix_map` | | 在别人的图基础上改 |

这页没有「存图」（他的地图）、「发现错误告诉我」、「打开 GitHub」三个按钮，所以他的地图不发这几个事件；签证地图有。

## 四、隐私：怎么处理的

- **短链接的页面**（`<网站>/m/<id>`）：统计里只记成 `/m/` 一页，不记是哪个 id；Cloudflare 的 beacon 在这种页面上不加载（它会读整个网址）。
- **只发短代码**：所有值都过同一个过滤（只留字母、数字和 `_ . -`，最长 40 个字符），所以打字内容、网址里的未知参数、带空格的文字发不出去。**搜索框里打的字**也一样：页面只告诉统计「有人搜了」和「选中了哪个地点代码」，打的字不会交给 `track.js`（测试检查：搜 `brazil`、`xyzzy` 之后，所有事件、GoatCounter 和 Google tag 收到的内容里都没有这些字）。utm 的值也过这个过滤并转小写。
- **访客自己做的地图（网址 `#` 后面的内容）和名字一个字也不发**：制作模式只发动作名（`mine.js` 派发的事件只带名字，不带地点和人名）；Google tag 的 `page_location` 去掉 `#` 后面的部分；这样的页面不加载 Cloudflare 信标；GoatCounter 只记路径。
- referrer 只取域名，不要路径和查询（`https://t.co/abc?token=…` 只发 `t.co`）。
- 不发 IP、不发用户标识、不写 cookie；GoatCounter 本身不用 cookie。Google tag 的广告个性化和 Google 信号关了（Google Analytics 自己会写 `_ga` cookie）。
- **这些情况一条都不发**：不在 `site.js` 里 `host` 指定的地址上（本地、预览）、被自动化的浏览器（`navigator.webdriver`、HeadlessChrome，所以自动测试不会混进数字）、浏览器开了 Do Not Track 或 Global Privacy Control、用过 `?notrack=1` 的浏览器。
- 「说明」里有一句（只在开了统计的站点上出现）：这个页面会匿名统计访问次数和点了哪些功能，不记录个人信息（中英文）。

## 五、测试怎么保证

`tests/track.test.mjs`：
1. 模板原样（`site.js` 全关）：没有一条发往 GoatCounter、Google、Cloudflare 的请求，页面里没有它们的脚本，点了之后也没有；页脚没有署名；说明里不提统计；源码里没有作者的账号和名字。
2. 开了统计、地址对、但是自动化浏览器：仍然什么都不发。
3. 把 `goatcounter` 和 `gtag` 在页面里换成记录器，逐个动作验证：切换地图、切换人物（记切换后的状态）、图例筛选（取消不记）、选年份、点开地方（地图/名单/搜索）、搜索（开始一次、选中一个、再搜一次重新计、Esc 不重复记；打的字不在任何事件里）、vlog 链接、再放一遍、切换语言、说明、复制链接、发到 X、署名、做一张自己的（名单下面和第一屏两个入口），每个都发出对应事件、参数正确；制作模式和只读页的动作按名字映射成共用的事件名，不带地点和人名，网址里的地图和名字不进任何事件。
4. 发出去的内容里：事件名全是小写加下划线；每个参数都是短代码；网址里的未知参数、referrer 的路径/查询都不在；GoatCounter 收到的行和页面决定要记的完全一致，Google tag 收到同样的事件。
5. 「发到 X」：打开 X 自己的发帖框，预填当前这张图的数字（中英文各一套）和一个带 `utm_source=share` 的链接，不带主题和预览开关。

局限：「只在配置的地址上才发」这个判断只能在真域名上执行，测试用桩模拟了「已上线」的路径，没法真的向 GoatCounter 发请求。上线后的核对办法：用一个新的浏览器窗口（不要用 `?notrack=1` 的那个）打开链接，点几下，去 GoatCounter 看路径列表里有没有 `trip/visit/…` 和刚点的事件行。
