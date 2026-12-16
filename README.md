# 数字书房 · dsh-weread-gather

数字书房 — 微信读书书架、笔记与想法的私人书房：Markdown 导出、备份恢复、增量同步。

把微信读书的账号数据同步到本地，在 DSH 侧栏里变成一个能翻、能搜、能带走的私人书房：
书架按大类陈列，每本书能展开自己的划线笔记与想法，总览页按年份联动展示阅读热力图与表盘，
选中的内容可以导出成带 front-matter 的 Markdown，整份书房也能一键备份与恢复。

- 侧栏入口「数字书房」（`sidebar.panellist`，order 26），主面板同 key 打开
- 宿主侧持有 API Key 与全部数据，页面只读自己的同源 JSON 接口
- 不写回微读，不做任何上报；数据只落在本机 `$DSH_HOME/weread-gather/`

## 界面

书架：10 个大类、每行 10 本，按年份与关键词筛选。在同一份数据上增加了**列表视图**（可切回卡片，选择记在 `config.shelfView`）。

![书架](assets/screenshot-1-shelf.png)

总览：置顶的年度阅读热力图，KPI、月度分布与表盘都跟着右上角的年份切。

配色默认是浅绿纸感（页面 `#F6F8F7`、强调绿 `#4F9274`、热力图五档 `#EDF2EF → #438765`），DSH 的 `--dsw-alias-*` token 仍被重映射，避免与宿主的状态色打架。

> **外观**：「设置 → 外观」提供**七套预设**（`glacier` / `mint` / `night` / `mist` / `iris`，取自原型；`glacier` 为默认），切换即时生效并记住选择；深色的 `night` 单独校验过对比度。**没有「跟随宿主」这一档**——面板有自己的纸感体系，跟着宿主主题走只会让书房在你没动它的时候突然变色；配置里缺失或写了不认识的名字时一律渲染 `glacier`。

![总览](assets/screenshot-2-overview.png)

## 六项一级导航

删掉 READ / THINK / CREATE / GROW 四段旅程壳与「放回书里看」，一级导航收敛为六项：

| 导航 | locale 键 | 内容 | 状态 |
| --- | --- | --- | --- |
| 总览 | `nav.overview` | 年份联动的热力图、KPI、月度分布、表盘、24 小时阅读时段；统一卡片皮肤、年度卡与页脚单一「数据更新于」；删掉年度卡底部的洞察 / 漫步出口（改走顶栏）；顶栏与年份切换器去边框，选中态改下划线，搜索框收窄到 220px；时段图 24 根柱并标峰值（`dash.hourUnit` / `dash.hourPeak`） | 已实现；F1/F2/F6 样式无断言，见 `docs/fix-plan-1.3.1.md` §0.1 |
| 书架 | `nav.shelf` | 卡片 / 列表双视图、年份与关键词筛选、排序；统计口径与筛选命中数 | 已实现并验证 |
| 笔记 | `nav.notes` | 全部划线，分页、按书筛选、搜索、单条复制、跳书详情；尾部「书摘」入口默认隐藏（hover / focus 显现） | 已实现并验证 |
| 想法 | `nav.thoughts` | 想法卡片墙，分页、按书筛选、搜索、跳书详情；卡片改为「书名 + 时间 → 正文 → 展开 → 同章上下文 → 书摘 / 复制」 | 已实现并验证 |
| AI 洞察 | `nav.insights` | 六分类模板、SSE 生成、引用回跳、收藏到「我的」、导出 Markdown；模型只读 DSH 默认模型，16 份提示词内置、界面不显示；范围可搜索、默认不生成、9 类错误给动作 | 已实现并验证（真实模型待验） |
| 随机漫步 | `nav.walk` | 跨书关联图谱、点节点换中心、线索卡、回看书；缓存先渲染、`local`/`refine` 两段式、线索与整图可保存；图谱书名两行、胶囊 34 / rx17、失败 6 类原因、整图弹「另存为」 | 已实现并验证（真实模型待验） |

> 视觉复核：年度卡里的 KPI 小格去掉了 1px 边框，改底色分层（night 主题用纸色内嵌）；页标题后的条数统一成与导航计数同档的弱化胶囊；漫步图谱在书名首字相同时自动取两字区分，每个圆悬停有完整书名提示。
> 反馈：顶栏导航 / 年份切换 / 分段控件与芯片去掉边框（选中态改下划线或品牌色填充），搜索框收窄；设置页两句重复说明删除，备份 / 全量同步 / craft 归档的说明收进数据分组末尾的轻量说明块；墨底题签书摘重排（作者名不再截在「·」上、竖排节距固定、三段式版面、章节名挂正文末尾、水印右下）；漫步图谱改胶囊节点 + 独立锚点 + 关系图例；模型链路修了思考模型只回 reasoning 时的误判为空。
> 反馈：同一本书的多条记录在图谱里合并为一个节点（关系显示「主关系 +N」）；中心圆下方常驻当前书名；图谱与线索卡两栏拉伸对齐；设置页说明块补上底色 / 圆角 / 内边距，输入框与搜索框统一为无边框 wash 底 + 2px 聚焦环，并补全五处行为说明。
> 反馈：总览的阅读时段改成 24 根柱并标峰值；书摘默认 2 倍、增加四种免费字体（未装思源回退系统字体）；图谱节点书名最多两行、胶囊 34 / rx17、中心书名 4 字；洞察范围选择器可搜索书名 / 作者、面板打开后默认不生成、失败按 9 类原因给动作；漫步失败给 6 类原因、整图保存弹系统「另存为」、图谱高度按内容分档。

### 书架：卡片 / 列表双视图

- 工具条右侧分段开关（`shelf.view.label` / `shelf.view.card` / `shelf.view.list`），回调写 `POST /config`，刷新后保留；非法值回落卡片
- 列表七列：小封面 / 书名 / 作者 / 分类 / 划线 / 想法 / 最近阅读（`shelf.list.cover` … `shelf.list.recent`），末列「看笔记」（`shelf.list.open`）
- 四个表头可排序：书名 / 划线数 / 想法数 / 最近阅读（`shelf.sort.title` / `shelf.sort.notes` / `shelf.sort.thoughts` / `shelf.sort.recent`），默认最近阅读降序，带 `aria-sort`
- 列表专属快捷筛选「仅看有笔记」「仅看有想法」（`shelf.filter.notes` / `shelf.filter.thoughts`）；卡片与列表共用同一份筛选结果

### 书摘（`quote.*`）

- 入口在单条划线 / 想法的卡片尾部，文案统一为「书摘」（`quote.entry` / `quote.title`），默认 `opacity:0`，hover / focus 才显现（与复制同规则）；浏览器下载 `.png`，失败时回落到宿主 `POST /quote/image` 落盘；**批量导出没有入口**，批量工具条只显示 `quote.batchBlocked` 的说明
- 四套样式：古籍暗夜 / 墨底题签 / 纸感苔绿 / 极简留白（`quote.style.ancient` / `.ink` / `.moss` / `.plain`）；2x / 3x（默认 **2x**，`quote.scale2` / `quote.scale3`）；四个字体：宋 / 黑 / 楷 / 仿宋（`quote.font.song` / `.hei` / `.kai` / `.fang`），思源宋体 / 黑体未装时回退系统字体并提示 `quote.fontFallback`；三个开关：署名、章节、想法（`quote.opt.*`）
- 字体栈在 `QUOTE_FONTS`（client.js:3489），只换字形不改版式；默认 2x 是 按「单卡分享够用、文件别太大」调的，需要印刷级再切 3x
- 墨底题签单独重排：竖排书名 / 作者逐字定位（书名 44/40/36/32、作者 29/27/25/23），作者名依次尝试原字号、缩字号、摘国籍前缀、整词截断加「…」，**不再停在间隔号上**；题签条 214px、正文栏 284/528，正文分信息 / 正文 / 署名三段细线，章节名挂正文末尾，水印右下角
- 面板是竖版单栏：一块 `canvas.wr-quote-preview` 按 900:1200 撑满面板高度（位图仍按 2x/3x 绘制，缩放弹窗只改 CSS 尺寸、不重绘也不变形）；控件收进右侧窄栏（四套样式 / 四字体 / 2x-3x / 三个开关）。标题行可拖动（夹紧在视口内），右下角手柄可缩放（最小 420×420、最大 96vw×92vh），右上角 × 或 `Esc` 关闭，底部「导出」走浏览器下载、失败回落到宿主 `POST /quote/image`，两条路径都给可见回执
- 署名与头像取微读 `/user`：昵称用 `name`；头像由**宿主代取**，只允许 `https://res.weread.qq.com/`、不跟随重定向、≤512 KB、PNG/JPEG/WebP，缓存成 `profile.json` 里的 data URL，页面从不直连远端图（避免 canvas 污染）。取不到就显示 `quote.bylineFallback`（本地书友）并画首字母圆章
- 画布逻辑尺寸 900×1200，长文按行数截断并提示 `quote.truncated`；单图上限 12 MB

### AI 洞察（`insight.*`）

- 六个页签：精选 / 回顾 / 决策 / 觉察 / 灵感 / 我的（`insight.cat.*`）；前四类各有 4 个模板，共 **16 个**（`insight.t.<category>.<template>.title/desc`）；「我的」只放已收藏的洞察 / 漫步线索 / 漫步整图，不生成
- 点卡片打开结果面板：范围可选全库 / 近 30 天 / 指定书（`insight.scope.*`），「指定书」下拉带搜索框（`insight.scope.search`，按书名 / 作者过滤）；面板打开后**默认不生成**，点「生成」才发起调用（卡片右上「···」仍按近 30 天直生成）；SSE 流式输出；正文里的 `[bookId:recordId]` 渲染成可点引用 chip，回跳书详情；面板另有引用列表、复制、导出 Markdown、「收藏到我的」；`modelRoute.available === false` 时显示 `insight.noModel` 并禁用「重新生成」；收藏的卡片在「我的」可点开原文
- 收藏 / 置顶 / 删除（`insight.action.panel.*`）；并发保存遇到 409 会先取服务端最新 revision 再重试一次
- **不要求用户配模型 Key**：始终直连 DSH 默认模型——先读 `agentDefaultModel.currentSelection()`，为空 / 抛错 / 服务缺失 / 目标不在目录时回退 `listProviders()+listModels()` 的第一个可用模型；`/state.modelRoute` 会带上 `available` / `source` / `reason` 供排查。插件不存 provider / model；16 份 system 提示词完全内置（`docs/prompts-1.3.0.md` 是逐字副本），`/insight/templates` 不返回提示词、界面也不显示
- 没有可用模型时**不伪造结果**：返回 200 + `insight.noModel` 的可操作提示（去 DSH 设置选默认模型），生成按钮禁用；模型零输出给 `insight.emptyAnswer` + 重试，中断给 `insight.modelError`。思考模型若只返回 reasoning、正文为空，则输出带「模型只返回了思考内容，以下为草稿」前缀的草稿（`done.reasoningFallback`），不再误判为空回答；`max-tokens` 且无正文明确报错
- 失败按 9 类原因给不同动作（`insight.err.*`）：可重试的给「重试」（可选加大额度），模型 / Key 类给「打开设置」，空范围给「换范围」；状态文案都走 locale，不弹系统 alert
- 模型路由已确认可用；真实 `/insight` 被网络白名单以 403 拦截，这不是模型路由失败。`lastCall` 会把 `mode/ok/ms/chars/reasoningChars/finish/error` 记进 `/state` 供排查

### 随机漫步（`walk.*`）

- 打开先读 `GET /walk/cached` 直接出图（不转圈）；顶部主按钮在缓存态显示「刷新关联」（`walk.action.refresh`），刷新时只禁用按钮 + 小 spinner，现有图谱不清空
- 左侧 SVG 图谱：圆角胶囊节点（高 34 / rx 17），书名最多两行、每行 ≤6 字（超长省略，`walkNodeTitle`）；同一本书的多条记录按 `bookId` 合并成一个节点（关系显示「主关系 +N」/「×N」）；中心圆下方常驻当前书名（4 字截断，悬停见全名）；画布 440×360，起点 hub + 3–5 个周边节点，连线按 `atan2` 在起点圆周取不同锚点，不再同点扇形；新增关系图例（实线 = 多数、虚线 = 少数、`×次数`），重复关系不再逐节点标注；点周边节点即换中心；`walk.action.shuffle` 不带起点重抽；高度按内容分 300 / 360 / 460 三档
- 右侧线索卡：关系类型（`walk.rel.*`，七种）、划线 / 想法原文、同书同章的个人想法、关联理由（`walk.clue.why`）、出处、`walk.action.openBook` 回看书；`walk.action.cardImage` 仅在支持导出的位置出现
- 两段式：`POST /walk` 的 `mode=local` 毫秒级返回本地召回（共享关键词 +3、同主题跨书 +1.5、同分类 +1.2、同月日跨年 +1、同书 −1，每本跨书最多 2 条），`mode=refine` 再用 SSE 让模型重排并补理由；模型 60 秒超时（等待期间每 5 秒心跳）/ 异常时原位保留本地结果，只在非缓存相位标注 `walk.localOnly`（本地关联，未经模型）
- 线索可存进「我的」（`POST /insights` `kind:'walk'`），整图可存 `walk.saved[]`（浏览器支持时弹系统「另存为」对话框，失败回落宿主写盘并显示路径），两者都能在「我的」页签查看 / 删除；失败按 6 类原因显示（`walk.fail.*`）并给「重试」/「回看书」；结果缓存在独立 `walk.json`，不写 `data.json`

### 历史创作数据（`craftArchive.*`，只读）

设置里新增「历史创作数据（只读）」：四类计数（作品 / 回应 / 素材 / 选题）、每类最近 3 条、导出 Markdown / JSON。界面**没有写入入口**；宿主 `POST /craft` 仅为兼容已落盘数据保留。

## 安装

要求 **DSH >= 0.2.2-rc.1**（Web 端），插件是纯 JS、无构建步骤，装完重启即生效。

```bash
# 1) 从 npm 安装
dsh plugin --profile <你的 profile> add dsh-weread-gather

# 2) 或者直接从 GitHub 装
dsh plugin --profile <你的 profile> add github:fountainhead-gq/dsh-weread-gather
```

也可以把 Release 里的 `.tgz` 拖进设置页，或指向本地源码目录：

```bash
dsh plugin --profile <profile> add link:D:/path/to/dsh-weread-gather
```

装好后重启 DSH，侧栏出现「数字书房」。首次打开会让你填 **微信读书 Agent 网关的 API Key**（`wrk-` 开头）：

- 优先读进程环境变量 `WEREAD_API_KEY`（DSH 应用进程里配好就不用手填）
- 否则在「书房 → 设置」里粘贴，存到本机 `config.json`
- Key 只在宿主侧使用，永远不会进入页面；`/state` 返回的是掩码

## 功能一览

| 区域 | 内容 |
| --- | --- |
| 总览（表盘） | **整页按年份联动**：右上 `‹ 2026 ›` 切年，六格 KPI（阅读时长 / 阅读天数 / 日均 / 较上年 / 当年笔记 / 当年想法）、**置顶的年度阅读热力图**（365 天逐日、活跃天数 / 最长连续 / 全年时长 / 最投入的一天）、12 个月月度分布、偏好分类条、读得最多 8 本、偏好作者 6 位、文字/听书比例环形表盘；累计时段分布不随年份变化（接口只提供 all-time） |
| 书架 | 全部书籍按 **10 个大类** 陈列（文学/其他/艺术/科技/成长心理/历史/生活/社科/经管理财/哲学宗教），**每行 10 本**、窄屏自动降为 8/6/4 本；支持按书名/作者/分类搜索、**按最后阅读年份筛选**（也可直接在搜索框输入「2024」）、按最近阅读/笔记数/书名排序，卡片显示封面、分类、评分、出版社、出版年、笔记条数；卡片 / 列表双视图，列表七列可排序、可快捷筛选「仅看有笔记」「仅看有想法」 |
| 笔记 | 全部划线按时间倒流，**每页 24 条翻页**、按书筛选、关键词搜索、**单条复制**、**点卡片跳到该书详情**；尾部「书摘」入口（hover / focus 显现） |
| 想法 | 想法卡片墙（瀑布流式多列），**每页 20 条翻页**、按书筛选、关键词搜索、**单条复制**、**点卡片跳到该书详情（自动切到想法页）**、星级与章节；卡片含「书名 + 时间 → 正文 → 展开 → 同章上下文 → 书摘 / 复制」 |
| 书籍详情 | 封面、作者、大类 + 细分分类/读完/评分/出版社/出版年徽章、简介、该书全部划线 + 想法（每页 24 条翻页、可复制）、一键在微读打开、**「导出这本书」直接生成整本 Markdown** |
| 全局搜索 | 顶栏搜索同时搜书名、作者、分类、划线正文、想法正文；结果按**书籍 / 划线 / 想法**分类切换，命中的关键词在卡片里高亮 |
| 导出 Markdown | 划线/想法卡片左上角圆圈勾选（悬停出现）→「导出所选」；也可「导出全部结果」或只导出某一本。导出面板可关掉原文/想法/书籍信息/章节标题/星级/微读链接，**先预览前 30 行**，再选择复制、下载 `.md` 或直接保存到导出目录（默认 `$DSH_HOME/weread-gather/exports/`，同名自动加 `-2` 序号） |
| AI 洞察 | 六分类模板（精选 / 回顾 / 决策 / 觉察 / 灵感 / 我的），16 份提示词内置；SSE 流式生成，引用回跳书详情，收藏到「我的」，导出 Markdown；不需要用户配模型 Key，直连 DSH 默认模型 |
| 随机漫步 | 跨书关联图谱（SVG 胶囊节点 + 关系图例）、点节点换中心、线索卡、回看书；本地召回 + 模型重排两段式；漫步完成自动存「我的」 |
| 书摘 | 单条划线 / 想法生成竖版书摘图片：四套样式（古籍暗夜 / 墨底题签 / 纸感苔绿 / 极简留白）、四种字体、2x/3x 清晰度、署名 / 章节 / 想法开关；浏览器下载 PNG |
| 同步提示 | 同步进行中在页面顶部显示进度条，完成后停留 8 秒自动消失，也可以随时点右侧 `×` 关掉；数据没变化时同步只花 2~3 秒 |
| 设置 | 展示 Key 来源（环境变量或手填）、书架上限、每本书同步笔记条数、单次补全书籍信息上限、**Markdown 导出目录**、**外观七套预设**、**历史创作数据（只读）**、**下载备份 / 导入备份（两步确认，导入前自动另存当前数据）**、清空数据 |

每一项（书架/笔记/想法/搜索/书籍详情内的列表）都有自己的搜索框；顶栏搜索是跨模块的全局搜索。
### 分类是怎么折到 10 个的

微读自己的分类是几十个叶子（`文学-文学鉴赏` 这种），直接铺成 chip 没法用。宿主侧按「-」前的上级前缀把每本书折进一个书架大类，`book.group` 存大类，`book.category` 保留叶子值（详情页和搜索仍用得到）。折叠表在 `index.js` 的 `CATEGORY_GROUPS`，改一行就能调；分组是**加载时派生**的，不需要重新同步。

## 导出成什么样

导出的 Markdown 是「能进别人工具链」的格式，不只是一坨文字：

```markdown
---
title: "顾随诗词讲记"
author: "顾随"
bookId: "3300220853"
source: "weread"
sourceUrl: "weread://reading?bId=3300220853"
category: "文学-文学鉴赏"
exportedAt: "2026-11-08T19:10:00+08:00"
excerptCount: 1
thoughtCount: 1
containsAI: false
exportId: "weread:book/3300220853"
contentHash: "sha256:ece983…"
tags: ["微信读书"]
---

# 顾随诗词讲记

*顾随*

## 开场白——诗之感发作用

> 诗根本不是教训人的，是在感动人，是“推”、是“化”——道理、意思不足以征服人。
> — 2026-07-28 12:52

**想法**（2026-07-28 12:55）

诗的首要目的不是教育人的，是来感动人的，最终让人意悦心服。
```

几条约定，都是为了以后能被机器稳定识别：

- **块引用 `>` 只用于原文**（作者行用 `*斜体*`，不占用引用），原文末行固定是 `> — 划线时间`
- **`**想法**（时间）` 只用于你自己写的内容**；AI 生成内容带独立标记，`containsAI` 就是给这件事留的开关（当前导出恒为 `false`，因为已发布的导出只包含原始记录）
- 字段有就写、没有就省略正文那一行；front-matter 里缺值写 `""`，**绝不猜、不写「未知」**
- `exportId` 是这条导出在书房里的身份（`weread:book/<bookId>` 或批量 `weread:selection/<hash>`），`contentHash` 是内容指纹（工时不变、换时间导出也不变）
- 批量导出时一个文件里多本书，每本以 `# 《书名》` 开头、彼此用 `---` 分隔

## 数据从哪来

走微信读书的 Agent 网关（`https://i.weread.qq.com/api/agent/gateway`），全部只读：

- `/shelf/sync` — 书架、分类、书单归档
- `/book/info` — 补全 `category / intro / publisher / publishTime / newRating`（`/shelf/sync` 的 category 大多为空，所以这一步很关键；一次 400 本，失败的 7 天后重试）
- `/book/bookmarklist` — 每本书的划线
- `/review/list/mine` — 每本书的想法
- `/readdata/detail` — weekly / monthly / annually / overall 四套阅读统计
- `/user` — 用它取昵称与头像（只用于书摘署名；取不到就回落本地署名）

热力图与年度视图不靠同步时的四套统计（它们的 `dailyReadTimes` 实测是空的），而是按需拉：

- `mode: 'monthly'` + 每月 1 号的 `baseTime` → 该月逐日秒数（`readTimes`），12 次拼成一整年
- `mode: 'annually'` + 该年 1 月 1 日 → 年度聚合（时长/天数/日均/月度分布/偏好分类/偏好作者/读得最多）

这两类结果缓存在 `heat.json`：**已过年份永久缓存**，当年缓存 30 分钟后过期重取，所以切年份几乎瞬时。

### 同步是增量的

每次同步先读 `sync-state.json` 这本账，只处理「真的变了」的书：

- 书架、分类、笔记本清单每次都读（清单约 5 个请求，且它是未在书架前 400 本里的书的主要来源，所以不能提前停）
- 四套阅读统计 **6 小时**内直接复用，不重新请求
- 每本书按 `lastNoteTime / noteCount / reviewCount` 三项比对：没变化的书**不重拉划线**，旧划线/想法直接沿用
- 单次最多细读 `maxBooks` 本（默认 60）；账本会记下还有多少本从未细读过（`pending`），需要补齐时在设置里点「强制全量重建」

实测：本机 779 本 / 693 条划线的库，首次全量约 8.4 秒，之后没有变化的同步 **2~3 秒**（`更新 0 本 · 跳过 470 本`）。

## 数据落点与隐私

```
$DSH_HOME/weread-gather/
 config.json 手填的 apiKey、maxBooks、notesPerBook、metaLimit、exportDir、palette、shelfView
 data.json 书架 + 分类 + 划线 + 想法 + 阅读统计
 meta.json 每本书的元信息缓存（bookId -> 分类/简介/出版社/出版年/评分）
 heat.json 逐年热力图与年度聚合缓存（{ "2025": { v, at, days, annual } }）
 sync-state.json 同步账本（上次同步时间、每本书的计数与是否细读过、统计缓存时间）
 profile.json 微读账号资料缓存（昵称、userVid、头像 data URL、抓取时间；TTL 7 天）
 insights.json 已收藏的 AI 洞察（schemaVersion / revision / insights[]）
 walk.json 漫步缓存与收藏（cached / saved[]）
 craft.json 历史创作数据（关系 / 线索 / 作品 / 回应 / 素材 / 选题）
 exports/ Markdown 导出（默认目录，可在设置里改）
 backups/ 导入备份前自动留存的旧数据（<时间戳>/ 各 JSON）
```

> 新增的 `profile.json`、`insights.json` 与 `walk.json` 与原始四件套**物理隔离**：`data.json` 只被同步整体重写，AI 与漫步生成的内容不会写进去；`craft.json` 在界面上只读。备份包固定 7 个文件（config / data / meta / heat / sync-state / craft / insights），**不含 `profile.json` 与 `walk.json`**；清空数据会一并删除这两个文件。

- 所有数据都在这一个目录里，插件不写别处；`data.json` 只在同步时整体重写，页面读内存副本
- API Key 以明文存在本机的 `config.json`（和许多本地 CLI 一样），只用它向微读网关发请求
- 插件不包含任何遥测、不上传任何内容；卸载插件后删掉这个目录即彻底清空
- 仓库里不含任何真实书籍数据或 Key（`.gitignore` 已排除这些 JSON）

## HTTP 接口

前缀 `/dsh-weread/api`（同源相对路径，客户端直接 fetch）：

| 方法 | 路径 | 作用 | 版本 |
| --- | --- | --- | --- |
| GET | `/state` | 是否已配置、Key 掩码、版本、数据量、同步进度、各项上限、导出目录 | 1.1.x |
| GET | `/data` | 整份书房数据（含 `years`：可选的年份及各自总时长） | 1.1.x |
| GET | `/heat?year=2026` | 该年逐日阅读秒数 `days` + 年度聚合 `annual`（带缓存，见上） | 1.1.x |
| POST | `/export` | `{ selector, options, mode }`：`selector` 用 `bookIds` / `noteIds` / `thoughtIds`，`mode: 'preview'` 只回 Markdown、`'file'` 落盘；**空 selector 会报错，不会导出全部** | 1.1.x |
| GET | `/export/dir` | 当前导出目录与是否已存在 | 1.1.x |
| POST | `/export/dir` | 改导出目录（会先写探针文件确认可写，失败回滚） | 1.1.x |
| GET | `/backup` | 一次性备份包 `{ format, files: { config/data/meta/heat/sync-state/craft/insights } }`，`config.json` 已剔除 apiKey | 全部 |
| POST | `/restore` | `{ bundle }`：校验后先复制旧数据到 `backups/<时间戳>/`，再写回；config 合并时保留本机 apiKey | 全部 |
| POST | `/sync` | 触发一次同步（异步，立刻返回进度；用 `/state` 或 `/sync` 轮询）。`{ "full": true }` = 忽略账本强制全量重建 | 1.1.x |
| POST | `/config` | 改 apiKey / maxBooks / notesPerBook / metaLimit / palette / shelfView（不接受 GET；读设置走 `/state`） | 全部 |
| POST | `/reset` | 清掉手填的 Key | 1.1.x |
| GET | `/quote/profile` | 微读昵称与头像（`?refresh=1` 强刷；无 Key 或失败返回空 + `source:"none"`） | 全部 |
| POST | `/quote/image` | 浏览器下载失败时把 PNG（data URL）落盘；单图 ≤12 MB | 全部 |
| GET | `/insight/templates` | 六分类 + 16 模板目录 | 全部 |
| POST | `/insight` | 生成洞察（SSE：`open` / `text` / `citations` / `error` / `done`）；空范围或无模型也返回 200 | 全部 |
| GET | `/insights` | 已收藏的洞察（含 revision） | 全部 |
| POST | `/insights` | `save` / `delete` / `pin`；`kind:'walk'` 保存单条漫步线索；revision 冲突返回 409 + 最新视图 | 全部 |
| POST | `/walk` | 随机漫步：`mode=local`（200 JSON，本地召回）/ `mode=refine`（SSE：`open` / `local` / `link` / `links` / `done`）/ 缺省 `full` 兼容旧调用；无模型 / 超时 / 异常均降级 | 全部 |
| GET | `/walk/cached` | 读取 `walk.json` 缓存（`cached` + `saved[]` + revision）；空态也 200 | 全部 |
| GET | `/walk/saved` | 已保存的整图列表 | 全部 |
| POST | `/walk/saved` | `save` / `delete` 整图；revision 冲突 409 | 全部 |
| GET | `/craft` | 历史创作数据（只读视图） | 全部 |
| POST | `/craft` | 既有写入路由，仅为已落盘数据兼容保留；**界面不调用** | 全部 |
| POST | `/craft/export` | 历史创作数据导出（`mode: 'file'` 落盘）；界面用浏览器下载，不依赖此路由 | 全部 |

路由注册在 `ctx.effect(...)` 里，插件停用/重载时会正确注销（早先直接 `return disposer` 是不生效的，会留下 `duplicate prefix route` 泄漏）。

## 开发自检

```bash
node --check index.js && node --check client.js # 语法
node scripts/check.cjs # 组件 / locale 581 键对称 / 契约 / palette / 导航 / 动态键 / 包身份
node scripts/render-smoke.cjs # 极简 hooks 运行时渲染 129/129 个视图 + guards
node scripts/craft-selftest.cjs # 160 项 craft 读写与备份契约
node scripts/e2e-1.2.1.cjs # 393 条端到端断言（宿主路由 + 降级 + 存储隔离 + reasoning 兜底 +）
node scripts/behave-1.3.0.cjs # 524 条行为断言（六项导航 / 退场 / craft 归档 / 书架双视图 / 洞察漫步收口 / 多轮）
node scripts/export-selftest.cjs # 45 项 Markdown 导出断言（front-matter、哈希、批量、隔离）
node scripts/sync-selftest.cjs # 10 项增量同步断言（重拉判定、账本搬运），不联网
```

这些脚本都不依赖浏览器：`render-smoke.cjs` 自建了极简 hooks 运行时，把 `client.js` 放进 `vm` 里逐个视图渲染，断言不会退化成加载态、笔记/想法必须带分页与复制控件；`export-selftest.cjs` 直接 `import` 宿主的 `__internals`，拿真实 `data.json` 跑导出断言。导出 / 同步脚本默认读 `~/.dsh/weread-gather/data.json`，可用 `WEREAD_DATA` 指到别的数据文件（需要一个已经同步过的数据集）。

> `scripts/behave-1.2.1.cjs` 已退役，不要再跑；`package.json` 的 `test:behave` 指向 `behave-1.3.0.cjs`。

## 说明

非微信读书官方项目，只用只读接口读取你自己的账号数据。使用前请确认这符合你账号所在地的服务条款。

## License

[MIT](./LICENSE)