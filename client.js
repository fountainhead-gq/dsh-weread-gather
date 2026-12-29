/**
 * 书房 / WeRead Study — Client half.
 *
 * Renders the sidebar entry and the center-column page. All WeRead traffic,
 * the API key and the dataset live in the Host half; this file only talks to
 * its own JSON routes over document-relative paths.
 */
window.__ModuleLoader__.load({
  id: 'dsh-weread-gather',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    /** Locale namespace owned by this plugin. */
    const NS = 'weread-gather'
    /** Document-relative base: the page is served with `<base href="./">`. */
    const API = 'dsh-weread/api'
    /** Sidebar entry id; also the key of the center-column panel. */
    const PANEL_ID = 'weread'
    /** A finished sync message clears itself after this long (ms). */
    const AUTO_HIDE_MS = 8000

    // ------------------------------------------------------------------ copy
    const zh = {
      'entry.label': '数字书房',
      'page.title': '数字书房',
      'page.subtitle': '私人阅读档案',
      'nav.overview': '总览',
      'nav.shelf': '书架',
      'nav.notes': '笔记',
      'nav.thoughts': '想法',
      'nav.insights': 'AI 洞察',
      'nav.walk': '随机漫步',
      'nav.atlas': '画像',
      'atlas.sub.evolution': '演化',
      'atlas.sub.depth': '深度',
      'atlas.sub.personality': '性格',
      'atlas.title.evolution': '阅读演化',
      'atlas.title.depth': '阅读深度',
      'atlas.title.personality': '阅读性格',
      'atlas.kicker': 'READING ATLAS · {books} 本 · {notes} 划线 · {thoughts} 想法',
      'atlas.exportPoster': '导出档案海报',
      'atlas.empty.title': '这里还没有足够的阅读画像数据',
      'atlas.empty.next': '先同步书架与划线笔记，这里会自动生成演化轨迹、深度螺线与四维阅读光谱。',
      'atlas.evo.hint': '纵向按年份流动，横向按大类分布；悬停年份看轨迹，悬停圆点高亮跨年重读',
      'atlas.evo.modeActive': '按批注活跃时间（精确）',
      'atlas.evo.modeAll': '含仅阅读记录（全量）',
      'atlas.evo.legendSolid': '实心晕环点：有划线/想法（面积反映当年批注强度）',
      'atlas.evo.legendHollow': '空心细环点：仅阅读记录（按最后阅读时间定位）',
      'atlas.evo.legendCurve': '细丝曲线：同年按时间顺序连接相邻书籍',
      'atlas.evo.prompt': '把鼠标移到任意年份或圆点上查看详细轨迹与跨年重读关系。',
      'atlas.evo.yearSummary': '{year} 年轨迹 · 共 {books} 本书 · 跨类跳转 {jumps} 次',
      'atlas.evo.yearTop': '年度最深：《{title}》（{notes} 划线 / {thoughts} 想法）',
      'atlas.evo.readOnly': '仅阅读记录（无划线章节）',
      'atlas.evo.revisit': '跨年出现 {count} 次',
      'atlas.depth.hint': '阿基米德螺线骨架 · 节点半径由划线、想法、完读与章节集中度共同调制（点卡片看章节分布）',
      'atlas.depth.weightLabel': '章节集中度权重',
      'atlas.depth.focused': '集中深挖 · {pct}%',
      'atlas.depth.spread': '通读分散 · {pct}%',
      'atlas.depth.detailTitle': '{cat} · 最深 {count} 本与章节集中度拆解',
      'atlas.depth.formula': '集中度口径：归一化 HHI（0%=均匀通读，100%=全集中在 1 章）',
      'atlas.depth.noChapters': '无划线章节记录',
      'atlas.depth.chapterCount': '{count} 个有划线章节',
      'atlas.depth.concPct': '集中度 {pct}%',
      'atlas.depth.bookStats': '{notes} 划线 · {thoughts} 想法 · 深度分 {score}',
      'atlas.pers.hint': '四维连续阅读光谱 · 全部依据本地可验证数据计算，点击任一维度展开算式与依据',
      'atlas.pers.sufficient': '样本充足',
      'atlas.pers.insufficient': '样本偏少，暂不定型',
      'atlas.pers.insufficientDesc': '至少需要 8 本书与 20 条划线才能生成稳定光谱；当前为 {books} 本 · {notes} 划线。',
      'atlas.pers.mbtiToggle': '趣味 MBTI 对照（仅供参考）',
      'atlas.pers.mbtiNote': '趣味 MBTI 对照：{mbti}（阅读行为不等同于人格测评）',
      'atlas.pers.jumpPoster': '放进档案海报预览 →',
      'atlas.pers.formula': '计算口径：',
      'atlas.pers.evidence': '数据依据：',
      'atlas.pers.expandHint': '点击展开 / 收起计算依据',
      'atlas.pers.localOnly': '纯本地计算 · 无心理诊断',
      'atlas.poster.title': '导出阅读海报（READING ATLAS）',
      'atlas.poster.yearLabel': '统计时间范围',
      'atlas.poster.allYears': '全部历史（{span}）',
      'atlas.poster.subLabel': '蓝框高亮副标题',
      'atlas.poster.defaultSub': '私人阅读海报',
      'atlas.poster.annualSub': '年度阅读海报',
      'atlas.poster.mbtiOpt': '在海报角标附上趣味 MBTI 参考',
      'atlas.poster.tabPreview': '点左侧彩签查看完整数据明细',
      'atlas.poster.desc': '支持切换「全部历史 / 单个年份」实时重算全部 9 项统计与四维光谱；衬线 + 黑体 + 等宽混排，本地生成 1080×1760 高清 PNG。',
      'atlas.poster.download': '下载 PNG 海报',
      'atlas.poster.done': '已生成并触发下载：{file}',
      'atlas.poster.failed': '海报导出失败，请稍后重试。',
      'insights.empty.title': '这里还没有洞察',
      'insights.empty.next': '读得越多，能对照的地方越多。先去划几句、写一点想法，再回来看。',
      'walk.empty.title': '这里还没有可以漫步的路',
      'walk.empty.next': '等你有几本书的划线之后，这里会把它们连成一张可以走的图。',
      'insight.cat.featured': '精选',
      'insight.cat.review': '回顾',
      'insight.cat.decision': '决策',
      'insight.cat.awareness': '觉察',
      'insight.cat.inspiration': '灵感',
      'insight.cat.mine': '我的',
      'insight.cat.desc.featured': '8 个高信噪比视角，从你真实的划线与想法里长出来。',
      'insight.cat.desc.review': '按时间重看走过的路：轨迹演变与旧划线重拾。',
      'insight.cat.desc.decision': '对照不同作者的隐含前提，并提前排查失败路径。',
      'insight.cat.desc.awareness': '看见反复出现的矛盾、追问与作者共振。不做人格诊断。',
      'insight.cat.desc.inspiration': '挖出反直觉洞见，找出当前阅读的缺口与深读方向。',
      'insight.cat.desc.mine': '收藏下来的洞察，可以置顶、删除、导出。',
      'insight.t.review.track.title': '阅读轨迹',
      'insight.t.review.track.desc': '按时间线看你的关注焦点、转折与观念变化。',
      'insight.t.review.revisit.title': '遗忘重拾',
      'insight.t.review.revisit.desc': '翻出很久没再打开的旧划线，与近期阅读放在一起对照。',
      'insight.t.decision.multiview.title': '多维假设对照',
      'insight.t.decision.multiview.desc': '跳出单书立场，对照不同作者对同一问题的隐含前提与判断。',
      'insight.t.decision.reverse.title': '逆向警示',
      'insight.t.decision.reverse.desc': '假设事情彻底失败，看看笔记里已经写了哪些前兆。',
      'insight.t.awareness.question.title': '矛盾与追问',
      'insight.t.awareness.question.desc': '找出跨书反复出现的矛盾与重复追问，用克制的问题反问自己。',
      'insight.t.review.authors.title': '作者共振',
      'insight.t.review.authors.desc': '找出你反复回访的几位作者，以及他们共享的问题与分歧。',
      'insight.t.inspiration.counter.title': '反直觉洞见',
      'insight.t.inspiration.counter.desc': '挖出打破常识但自洽的判断，并写清成立前提与边界。',
      'insight.t.inspiration.expand.title': '深读缺口与拓展',
      'insight.t.inspiration.expand.desc': '顺着最近的阅读焦点，指出缺哪类材料与深读入口。',
      'insight.action.more': '更多',
      'insight.card.new': 'NEW',
      'insight.cite.invalid': '有 {count} 条引用没能对上当前记录，已按原文保留。',
      'insight.cite.unknown': '这条引用对应的记录已经不在当前数据里了。',
      'insight.export.citations': '引用',
      'insight.export.degraded': '这次是本地整理的结果，未经模型。',
      'insight.export.footer': '由数字书房导出。',
      'insight.mine.pinned': '已置顶',
      'insight.mine.untitled': '未命名洞察',
      'insight.panel.close': '关闭',
      'insight.panel.delete': '删除',
      'insight.panel.deleteConfirm': '再点一次删除',
      'insight.panel.export': '导出 Markdown',
      'insight.panel.pin': '置顶',
      'insight.panel.regenerate': '重新生成',
      'insight.panel.save': '收藏到「我的」',
      'insight.panel.saved': '已收藏',
      'insight.panel.unpin': '取消置顶',
      'insight.scope.all': '全库',
      'insight.scope.allLabel': '全库',
      'insight.scope.bookLabel': '《{title}》',
      'insight.scope.bookOption': '《{title}》',
      'insight.scope.count': '{records} 条记录 · {books} 本书',
      'insight.scope.label': '范围',
      'insight.scope.recent': '最近 30 天',
      'insight.scope.recentLabel': '最近 {days} 天',
      'insight.scope.search': '搜索书名或作者',
      'insight.scope.noMatch': '没有匹配的书',
      'insight.panel.start': '生成',
      'insight.panel.startHint': '选好范围后点「生成」；打开面板不会自动请求。',
      'insight.panel.retryBigger': '再试一次（加大额度）',
      'insight.panel.openSettings': '去设置换模型',
      'insight.err.maxTokens.title': '模型把额度用在了思考上',
      'insight.err.maxTokens.next': '这次没有留下正文。可以再试一次（宿主会把额度加倍），或换一个默认关闭思考的模型。',
      'insight.err.emptyAnswer.title': '模型这次没有输出内容',
      'insight.err.emptyAnswer.next': '重试一次往往就好；也可以换一个范围。',
      'insight.err.timeout.title': '等模型超时了',
      'insight.err.timeout.next': '稍后再试，或换一个更快的模型。',
      'insight.err.network.title': '没连上宿主',
      'insight.err.network.next': '检查 DSH 是否在运行，然后重试。',
      'insight.err.http.title': '宿主拒绝了这次请求',
      'insight.err.http.next': '重试一次；如果一直失败，去设置里看看模型配置。',
      'insight.err.noModel.title': '还没有可用的模型',
      'insight.err.noModel.next': '打开 DSH 设置 → 模型，选一个默认模型后再生成。',
      'insight.err.emptyScope.title': '所选范围是空的',
      'insight.err.emptyScope.next': '换一个范围，或先同步笔记。',
      'insight.err.aborted.title': '这次生成被取消了',
      'insight.err.aborted.next': '再生成一次即可。',
      'insight.err.other.title': '这次没有生成完成',
      'insight.err.other.next': '重试一次；仍然失败就去设置里换模型。',
      'walk.detail.seed': '起点',
      'walk.detail.clues': '线索',
      'walk.detail.open': '回书',
      'walk.detail.empty': '这张漫步图没有留下线索',
      'insight.state.emptyAnswer': '这一轮没有返回内容',
      'insight.state.emptyAnswerNext': '换个范围，或者再生成一次。',
      'insight.state.failed': '这次没有生成完成',
      'insight.state.retry': '重试',
      'insight.noModel': '这次没有生成洞察：DSH 还没有可用的默认模型。打开 DSH 设置 → 模型，选择一个默认模型后再试。',
      'insight.emptyAnswer': '模型这次没有输出内容，重试一次往往就好了。',
      'insight.modelError': '模型这次没能答完，稍后重试一次。',
      'insight.state.generating': '生成中…',
      'insight.progress.named': '{model} 正在作答…已用时 {seconds} 秒',
      'insight.progress.anon': '模型正在作答…已用时 {seconds} 秒',
      'insight.progress.draft': '正文输出中…已用时 {seconds} 秒',
      'insight.progress.wait': '深度思考模型一般需要 1–3 分钟：不慢是它没写好。流式拉取中，不用反复点击。',
      'insight.cache.hint': '上次结果 · 生成于 {when} · 范围：{scope}',
      'insight.cache.regen': '想按当前范围重跑，点下方「重新生成」。',
      'walk.localOnly': '本地关联，未经模型',
      'insight.degraded.emptyAnswer.label': '模型这次没有给出内容',
      'insight.degraded.emptyAnswer.next': '下面是本地整理的结果，也可以再生成一次。',
      'insight.degraded.emptyScope.label': '所选范围为空',
      'insight.degraded.emptyScope.next': '这个范围里还没有划线与想法。先同步笔记，或换一个范围。',
      'insight.degraded.modelError.label': '模型中断，未完成',
      'insight.degraded.modelError.next': '已经写出来的部分保留在上面；重试会从头开始。',
      'insight.degraded.noModel.label': '本地整理，未经模型',
      'insight.degraded.noModel.next': '还没配置模型，所以这里只把原始记录按顺序排好。配好模型后，同样的范围会走生成。',
      'insight.degraded.other.label': '这次是本地结果',
      'insight.degraded.other.next': '生成没走完，先看本地整理的部分。',
      'insights.retry': '重试',
      'insights.mine.empty.title': '「我的」还是空的',
      'insights.mine.empty.next': '任意一张洞察卡生成后，点「收藏到「我的」」就会留在这里。',
      'insights.mine.empty.action': '去精选看看',
      'insights.mine.failed.title': '没读到已收藏的洞察',
      'insights.mine.failed.next': '收藏列表存在 insights.json 里。重试一次，或先去同步。',
      'insights.mine.failed.hint': '收藏状态没读到，NEW 标记可能不准。',
      'walk.action.cardImage': '书摘',
      'walk.action.less': '收起',
      'walk.action.more': '展开',
      'walk.action.openBook': '打开这本书',
      'walk.action.shuffle': '换一批',
      'walk.action.refresh': '刷新关联',
      'walk.clue.thought': '我的想法',
      'walk.clue.why': '关联理由',
      'walk.empty.candidate.next': '换一批，或者先多同步几本书的划线与想法。',
      'walk.empty.candidate.title': '这次没找到能连起来的记录',
      'walk.empty.link.next': '换一批试试；没配模型时只有本地关系可用。',
      'walk.empty.link.title': '起点找到了，但没连出周边',
      'walk.failed.next': '宿主没给出漫步结果，重试一次通常就好。',
      'walk.failed.retry': '再走一次',
      'walk.failed.title': '这次没走成',
      'walk.graph.pick': '设为新起点',
      'walk.graph.legend': '关系图例',
      'walk.graph.title': '关联图谱',
      'walk.kind.note': '划线',
      'walk.kind.seed': '起点',
      'walk.kind.start': '这一轮的起点',
      'walk.kind.thought': '想法',
      'walk.rel.concept': '概念共振',
      'walk.rel.contrast': '反例对照',
      'walk.rel.domain': '同域参照',
      'walk.rel.echo': '前后呼应',
      'walk.rel.force': '强制对照',
      'walk.rel.metaphor': '跨界隐喻',
      'walk.rel.time': '时间回声',
      'walk.state.walking': '正在找下一条线索…',
      'walk.stamp': '生成于 {time}',
      'insight.cite.title': '引用',
      'insight.panel.copy': '复制',
      'insight.panel.copied': '已复制到剪贴板',
      'insight.panel.copyFailed': '复制没成功，可以手动选中正文',
      'insight.mine.delete': '删除',
      'insight.mine.deleted': '已从「我的」移除',
      'insights.mine.group.insight': '收藏的洞察',
      'insights.mine.group.clue': '收藏的线索',
      'walk.action.saved': '已保存到「我的」',
      'walk.saved.title': '收藏的漫步',
      'walk.saved.clue': '漫步线索',
      'walk.saved.links': '条线索',
      'walk.saved.seed': '从《{book}》出发',
      'walk.saved.untitled': '未命名的漫步',
      'walk.saved.deleted': '已删除这张漫步图',
      'walk.state.refining': '正在让模型补关系…',
      'walk.action.retry': '再试一次',
      'walk.action.saveImage': '保存图片',
      'walk.action.settings': '去设置',
      'walk.fail.empty': '模型没有写出可用的关联',
      'walk.fail.generic': '这次没能让模型补上关系',
      'walk.fail.network': '没能连上模型服务',
      'walk.fail.noModel': '没有可用的 DSH 模型',
      'walk.fail.noModelNext': '去设置里选一个模型，再点「刷新关联」',
      'walk.fail.retry': '点「再试一次」通常会好',
      'walk.fail.timeout': '这次等模型等超时了',
      'walk.fail.unparsable': '模型返回的内容读不懂',
      'walk.fail.unparsableNext': '模型回答了但格式没有匹配上；换个批次或再点一次「刷新」通常能成功。',
      'walk.image.cancelled': '已取消，没有写文件',
      'walk.receipt.refined': '模型已重新关联 {count} 条线索',
      'walk.trail.label': '游走轨迹',
      'walk.trail.back': '← 回退',
      'walk.trail.clear': '清空',
      'walk.trail.pack': '轨迹来源包（{count} 步）',
      'walk.trail.drawerTitle': '游走轨迹 · 写作来源包预览',
      'walk.trail.drawerSub': '共 {count} 站 · 可直接复制给 DSH 会话或写作管线',
      'walk.trail.copyMd': '复制 Markdown',
      'walk.wire.on': '丝线：开',
      'walk.wire.off': '丝线：关',
      'walk.filter.all': '全部',
      'walk.action.jumpFrom': '从这里出发 →',
      'walk.clue.visited': '走过',
      'craftArchive.title': '历史创作数据',
      'craftArchive.hint': '1.2 及更早的 craft.json，只读保留。',
      'craftArchive.settingsEntry': '历史创作数据（只读）',
      'craftArchive.settingsHint': '只读：不再新增或修改，只能查看与导出（Markdown / JSON）。',
      'craftArchive.works': '初稿',
      'craftArchive.responses': '回应',
      'craftArchive.materials': '素材',
      'craftArchive.topics': '主题',
      'craftArchive.untitled': '（无标题）',
      'craftArchive.emptyGroup': '这一组是空的。',
      'craftArchive.exportedAt': '导出时间：',
      'craftArchive.readonly': '只读，不可新建或修改。',
      'craftArchive.failed': '这次没读到 craft.json，稍后再打开试试。',
      'craftArchive.exportMd': '导出 Markdown',
      'craftArchive.exportJson': '导出 JSON',
      'craftArchive.close': '关闭',
      'action.sync': '同步微读',
      'action.syncing': '同步中',
      'action.settings': '设置',
      'action.search': '搜索',
      'action.searchGlobal': '搜索书架、笔记、想法…',
      'action.save': '保存',
      'action.cancel': '取消',
      'action.dismiss': '关闭提示',
      'action.clearKey': '清除 Key',
      'action.back': '返回',
      'action.retry': '重试',
      'action.loadMore': '加载更多',
      'action.copy': '复制',
      'action.edit': '编辑',
      'action.copied': '已复制',
      'action.openBook': '点击查看这本书',
      'pager.prev': '上一页',
      'pager.next': '下一页',
      'pager.page': '第 {page} / {total} 页',
      'action.refresh': '刷新',
      'state.loading': '正在打开数字书房…',
      'state.loadFailed': '数字书房数据加载失败',
      'state.notConfigured': '还没有连接微信读书',
      'setup.title': '连接你的微信读书',
      'setup.desc': '数字书房通过微信读书 Agent 网关读取你的书架、笔记与阅读统计。填写一次 API Key，之后可以随时自行同步。',
      'setup.keyLabel': 'API Key',
      'setup.keyPlaceholder': 'wrk-…',
      'setup.hint': 'Key 只存本机，不会出现在页面里。',
      'setup.onEnv': '当前使用环境变量 WEREAD_API_KEY。',
      'setup.save': '连接并同步',
      'setup.saving': '正在连接…',
      'setup.badKey': 'Key 看起来不对，应以 wrk- 开头。',
      'setup.savedOnly': '已连接',
      'synced.at': '更新于 {time}',
      'synced.never': '尚未同步',
      'synced.counts': '{books} 本 · {notes} 条划线 · {thoughts} 条想法',
      'sync.running': '{label} {done}/{total}',
      'sync.done': '同步完成：{message}',
      'sync.failed': '同步失败：{error}',
      'dash.period.weekly': '本周',
      'dash.period.monthly': '本月',
      'dash.period.annually': '今年',
      'dash.period.overall': '累计',
      'dash.time': '阅读时长',
      'dash.days': '阅读天数',
      'dash.avg': '自然日均',
      'dash.hour': '阅读时段',
      'dash.hourHint': '从 6 时起，按小时统计',
      'dash.hourPeak': '最常：{range}',
      'dash.hourUnit': '时',
      'dash.heat': '阅读热力图',
      'dash.heat.active': '活跃 {days} 天',
      'dash.heat.streak': '最长连续 {days} 天',
      'dash.heat.total': '全年 {time}',
      'dash.heat.best': '最投入的一天 {date} · {time}',
      'dash.heat.loading': '正在读取 {year} 年数据…',
      'dash.heat.empty': '这一年还没有阅读记录',
      'dash.heat.year': '年份',
      'dash.yearTitle': '{year} 年度',
      'dash.yearDelta': '较上年',
      'dash.yearDeltaVs': '较 {year} 年',
      'dash.yearEmpty': '{year} 年还没有阅读记录，换一个年份看看',
      'dash.month': '月度分布',
      'dash.notesCount': '笔记',
      'dash.thoughtsCount': '想法',
      'dash.category': '偏好分类',
      'dash.top': '读得最多',
      'dash.author': '偏好作者',
      'dash.rank': '好友排行',
      'dash.readRate': '文字 / 听书',
      'dash.text': '文字阅读',
      'dash.audio': '有声听书',
      'dash.heat.none': '无阅读',
      'dash.heat.future': '还没到',
      'dash.less': '少',
      'dash.more': '多',
      'dash.empty': '还没有阅读统计，先同步一次。',
      'dash.stat.读过': '读过',
      'dash.stat.读完': '读完',
      'dash.stat.阅读': '阅读',
      'dash.stat.笔记': '笔记',
      'shelf.all': '全部',
      'shelf.search': '搜索书名、作者、分类…',
      'shelf.sort.recent': '最近阅读',
      'shelf.sort.title': '书名',
      'shelf.sort.notes': '笔记最多',
      'shelf.finished': '已读完',
      'shelf.reading': '在读',
      'shelf.private': '私密',
      'shelf.empty': '没有匹配的书籍',
      'shelf.year': '年份',
      'shelf.yearAll': '全部年份',
      'shelf.yearNone': '无日期',
      'shelf.yearHint': '按最后阅读年份筛选，可直接在搜索框输入年份',
      'shelf.archiveAll': '全部书单',
      'shelf.archiveHint': '按微信读书个人书单筛选',
      'shelf.count': '共 {count} 本',
      'shelf.view.label': '书架视图',
      'shelf.view.card': '卡片',
      'shelf.view.list': '列表',
      'shelf.filter.notes': '仅看有笔记',
      'shelf.filter.thoughts': '仅看有想法',
      'shelf.sort.thoughts': '想法最多',
      'shelf.list.cover': '封面',
      'shelf.list.title': '书名',
      'shelf.list.author': '作者',
      'shelf.list.category': '分类',
      'shelf.list.notes': '划线',
      'shelf.list.thoughts': '想法',
      'shelf.list.recent': '最近阅读',
      'shelf.list.action': '操作',
      'shelf.list.open': '看笔记',
      'book.back': '返回书架',
      'book.notes': '划线 {count}',
      'book.thoughts': '想法 {count}',
      'book.progress': '阅读进度',
      'book.rating': '评分',
      'book.year': '出版于',
      'book.album': '有声书',
      'book.openWeRead': '在微读打开',
      'book.empty': '这本书还没有同步到笔记',
      'book.untitled': '无题',
      'book.searchNotes': '在这本书里搜索…',
      'note.title': '笔记流',
      'note.search': '搜索划线原文、书名、章节…',
      'note.colorAll': '全部颜色',
      'note.color1': '粉红标记',
      'note.color2': '紫色标记',
      'note.color3': '蓝色标记',
      'thought.title': '想法墙',
      'thought.search': '搜索想法内容、书名…',
      'thought.expand': '展开全文（还有 {count} 字）',
      'thought.collapse': '收起',
      'thought.contextToggle': '同章划线 {count}',
      'thought.contextTitle': '同章的划线（供参考）',
      'view.list': '列表',
      'view.wall': '墙',
      'filter.allBooks': '全部书籍',
      'filter.book': '按书籍筛选',
      'empty.notes': '还没有划线笔记',
      'empty.thoughts': '还没有想法',
      'empty.notesHint': '在微信读书里划过线的书，同步后就会出现在这里。',
      'empty.thoughtsHint': '读时写下的想法与点评，同步后会汇成这一面墙。',
      'search.empty': '没有找到“{query}”',
      'search.books': '书籍',
      'search.notes': '划线',
      'search.thoughts': '想法',
      'search.more': '还有 {count} 条结果，继续输入可缩小范围',
      'settings.title': '数字书房设置',
      'settings.key': 'API Key',
      'settings.keyMasked': '当前 Key：{key}',
      'settings.keyNone': '当前未配置 Key',
      'settings.maxBooks': '同步书籍上限',
      'settings.maxBooksHint': '单次同步最多抓取最近有笔记的 N 本书，未抓完的下次同步继续补齐。',
      'settings.notesPerBook': '每本书划线上限',
      'settings.notesPerBookHint': '每本书划线上限：每本书只抓取前 N 条划线，超出部分不抓取；想法不受这条限制。',
      'settings.saved': '已保存',
      'settings.dir': '数据目录：{dir}',
      'settings.resync': '重新同步',
      'export.title': '导出为 Markdown',
      'export.summary': '{entries} 条内容 · {books} 本书',
      'export.select': '选择这条',
      'export.selected': '已选 {count} 条',
      'export.selectPage': '全选本页',
      'export.exportSelected': '导出所选',
      'export.exportAll': '导出全部',
      'export.clear': '清空',
      'export.none': '还没有选择内容，点卡片左上角的小圆圈即可勾选。',
      'export.options': '包含内容',
      'export.opt.excerpts': '原文划线',
      'export.opt.thoughts': '我的想法',
      'export.opt.meta': '书籍信息',
      'export.opt.chapter': '章节标题',
      'export.opt.star': '星级',
      'export.opt.sourceUrl': '微读链接',
      'export.previewLabel': '预览',
      'export.previewHint': '前 {lines} 行，共 {total} 行 · {bytes}',
      'export.copyAll': '复制全文',
      'export.download': '下载 .md',
      'export.save': '保存到导出目录',
      'export.saving': '正在保存…',
      'export.saved': '已保存：{files}',
      'export.failed': '导出失败：{error}',
      'export.close': '关闭',
      'export.book': '导出这本书',
      'export.emptySelection': '没有可导出的内容',
      'export.mode.markdown': '读书归档',
      'export.mode.sourcePack': '写作来源包',
      'export.conflictNotice': '检测到导出目录中同名文件已被手工修改，默认另存新文件以防覆盖。',
      'export.saveAppend': '追加新增记录',
      'export.saveNew': '另存新文件',
      'export.appended': '已向原文件追加 {count} 条新记录：{files}',
      'export.noNewEntries': '原文件已包含所选记录，无需重复追加：{files}',
      'settings.agentToolsHint': '会话工具：已向 DSH 注册 weread_search / weread_book / weread_echo，日常对话与写作可直接调取书房记录。',
      'settings.dataTitle': '数据与导出',
      'settings.exportDir': '导出目录',
      'settings.dataDirHint': '数据目录：书房数据（书架、划线、想法与设置）的存放处。',
      'settings.exportDirHint': '导出目录：书摘图与备份默认落盘处，Markdown 导出也默认写到这里。',
      'settings.dirSave': '保存为默认',
      'settings.dirSaveHint': '「保存为默认」会把目录写入设置，下次仍然生效；只改输入框不点它，仅本次会话有效。',
      'settings.dirSaved': '已更新导出目录',
      'settings.backup': '下载备份',
      'settings.backupHint': '含书架、划线、想法与设置，不含 API Key。',
      'settings.fullSync': '强制全量重建',
      'settings.fullSyncHint': '强制全量重建：重新抓取全部笔记与想法，耗时较长，日常同步不需要用它。',
      'settings.fullSyncStarted': '已开始全量重建，完成后会刷新数据',
      'settings.restore': '导入备份',
      'settings.restorePick': '选择备份文件',
      'settings.restoreConfirm': '会先备份当前数据，再用备份覆盖。确定恢复吗？',
      'settings.restoreYes': '确定恢复',
      'settings.restored': '已恢复 {files} 个文件',
      'settings.version': '版本 {version}',
      'appearance.title': '外观',
      'appearance.sessionOnly': '已应用，但没能写入配置，下次打开会还原。',
      'appearance.ink': '松烟藏蓝（默认）',
      'appearance.archive': '馆藏纸墨（archive）',
      'appearance.cobalt': '电光群青（cobalt）',
      'appearance.forest': '京都深林（forest）',
      'appearance.vermilion': '工业信号橙（vermilion）',
      'appearance.espresso': '暗室松墨（espresso）',
      'appearance.obsidian': '黑曜石（obsidian）',
      'search.typeAll': '全部',
      'search.typeBooks': '书籍',
      'count.notes': '{count} 条',
      'count.thoughts': '{count} 想法',
      'error.prefix': '出错了：',
      'think.packHead': '【书房来源包】',
      'think.packBook': '书名：',
      'think.packUnknown': '（未记录）',
      'think.packAuthor': '作者：',
      'think.packChapter': '章节：',
      'think.packKind': '内容类型：',
      'think.packKindNote': '书里的原文',
      'think.packKindThought': '我的想法',
      'think.packKindResponse': '我采纳的 AI 回应',
      'think.packKindMaterial': '我整理的素材',
      'think.packKindMaterialOf': '{role}（{type}）',
      // F-32: 素材里有一类是「采纳 AI 回应后整理出来的」。它不是新角色，是「我整理的素材」在
      // AI 语境下的细分——但必须与我自己写的素材分开，否则模型会把 AI 的话当成我的原话。
      'think.packKindMaterialAI': '我采纳的 AI 回应整理成的素材',
      'think.packFiledAI': '我采纳的 AI 回应整理成的素材：',
      'think.packTime': '阅读时间：',
      'think.packMine': '我的想法：',
      'think.packAdopted': '我采纳的 AI 回应：',
      'think.packFiled': '我整理的素材：',
      'think.packContext': '同章其他划线（{count} 条，供参考）：',
      'think.packContextMixed': '其他来源（{count} 条，供参考）：',
      'think.packOriginal': '原文：',
      'think.packFoot': '—— 以上来自「数字书房」。标「书里的原文」的是书里的句子，其余三类（我的想法 / 我采纳的 AI 回应 / 我整理的素材）是我这一侧的记录，引用时请分清归属。素材里带「AI」字样的，是我采纳过 AI 回应之后整理出来的，不是我亲手写的。',
      'think.retry': '再试一次',
      'think.failed': '没能打开对话，来源包也没复制成功',
      'nav.responses': '回应',
      'nav.works': '初稿',
      'craft.failed': '创作数据没读出来：{error}',
      'craft.retry': '重试',
      'craft.offline': '创作数据暂时读不到；阅读、书架、笔记、想法都不受影响。',
      'mat.type.quote': '金句',
      'mat.type.idea': '观点',
      'mat.type.case': '案例',
      'mat.type.evidence': '论据',
      'mat.type.question': '问题',
      'mat.type.spark': '灵感',
      'mat.status.missing': '来源没找到',
      'mat.delete': '删除',
      'mat.sure': '确认删除？',
      'mat.filterAll': '全部',
      // 这四个键由 `src.${kind}` 模板拼接取用（kind 的取值来自 SOURCE_PREFIX），
      // 静态 grep 看不见，删任何一个都会让来源标签渲染成字面量。
      'src.note': '摘录',
      'src.thought': '想法',
      'src.response': '我采纳的 AI 回应',
      'src.material': '我整理的素材',
      'src.materialRetired': '素材已下线，仅作来源标记',
      'topic.statement': '一句话选题',
      'work.empty.title': '还没有初稿',
      'work.empty.next': '新建一篇初稿，把你的想法写成自己的段落。',
      'work.empty.actionShelf': '去书架',
      'work.new': '新建初稿',
      'work.titlePlaceholder': '初稿标题',
      'work.create': '建这篇',
      'work.count': '共 {count} 篇',
      'work.paragraphCount': '{count} 段',
      'work.paragraph': '第 {index} 段',
      'work.paragraphPlaceholder': '用自己的话写这一段',
      'work.attach': '挂来源',
      'work.pickSource': '挂上这本书里的记录（可多选）',
      'work.pickTitle': '这本书里的记录',
      'work.pickEmpty': '这本书还没有划线和想法，先去读几页',
      'work.editHint': '点一下就能改',
      'work.noSource': '不挂来源',
      'work.addParagraph': '加这一段',
      'work.deleteParagraph': '删除这一段',
          'work.export': '导出',
      'work.exportPreview': '预览 Markdown',
      'work.exportFile': '写进导出目录',
      'work.exportPreviewLabel': '预览',
      'work.needParagraph': '先写一段再确认',
      'work.failed': '没存下：{error}',
      'work.emptyParagraphs': '还没有段落',
      'work.aiTag': 'AI 参与',
      'work.frontMatter': 'front-matter 带 workId 与 containsAI',
      'work.previewTitle': 'Markdown 预览',
      'work.hidePreview': '隐藏预览',
      'work.menu': '本篇操作',
      'work.deleteWhole': '删除整篇，无法恢复',
      'work.deleteConfirm': '再点一次，确认删除整篇',
      'work.deleteCancel': '算了',
      'work.delete': '删除',
      'work.saved': '已保存',
      'work.exported': '已导出：{path}',
      'work.paragraphDeleted': '已删除这一段',
      'work.pickFirst': '先建一篇初稿',
      'work.aiWrite': 'AI 补写这一段',
      'work.aiWriteHint': '用它挂着的出处补写，只在素材范围内写',
      'work.aiPrompt': '请基于上面的出处，为这一段补写一段 120–200 字的正文：只使用出处里出现的事实、判断与措辞，不要新增书名、人名或数据；写成可以直接放进初稿的一段话。',
      'work.aiDraft': 'AI 草稿（还没落盘）',
      'work.aiAdopt': '采纳这段',
      'work.aiRetry': '重新生成',
      'work.aiDiscard': '不用了',
      'work.aiNeedSource': '这一段还没有出处，先挂一条来源',
      'work.aiNoSource': '这一段挂着的出处都找不到了，先补出处再试',
      'work.aiFailed': '没写出来：{error}',
      'thinkView.empty.title': '这里还空着',
      'thinkView.empty.next': '在阅读里对一条划线或想法点「追问」，把想留的那一句存下来。',
      'thinkView.empty.action': '去书架',
      'thinkView.scope': '只看这本书',
      'thinkView.adoptedAt': '采纳于',
      'thinkView.backBook': '回到《{title}》',
      'thinkView.ai': 'AI 参与',
      // 时间线只构造 response / work 两类事件；素材与选题退场后不再有事件，
      // 对应的 grow.event.* 键也一起删，避免留下取不到的半套文案。
      'grow.event.response': '采纳了回应',
      'grow.event.work': '新建初稿',
        'grow.empty.title': '还没有可回顾的事',
      'grow.empty.next': '走一遍阅读 → 思考 → 创作，这里就会长出记录。',
      'grow.empty.action': '去阅读',
      'grow.monthLabel': '{year} 年 {month} 月',
      'grow.monthCountInline': '{count} 条',
      'grow.multiBooks': '{title} 等 {count} 本',
      'grow.noBook': '未关联书',
      'grow.annual.title': '这一年读过的',
      'grow.annual.hint': '只用已有的年度阅读数据，不做评分，也不催更。',
      'grow.annual.empty': '这一年还没有阅读时长记录',
      'grow.annual.emptyNext': '先同步一次微读，再回来看看这一年留下了什么。',
      'grow.annual.emptyAction': '去看书架',
      'grow.annual.notes': '划线',
      'grow.annual.thoughts': '想法',
      'grow.annual.craft': '创作',
      'grow.annual.books': '这一年读过的书',
      'grow.annual.noBooks': '这一年没有书目记录',
      'grow.annual.export': '导出这一年',
      'grow.annual.total': '全年阅读',
      'grow.annual.days': '有阅读的天',
      // ------------------------------------------------ quote card (1.3.0)
      'quote.entry': '书摘',
      'quote.title': '书摘',
      'quote.style': '样式',
      'quote.style.ancient': '古籍暗夜',
      'quote.style.ink': '墨底题签',
      'quote.style.moss': '纸感苔绿',
      'quote.style.plain': '极简留白',
      'quote.font': '字体',
      'quote.font.song': '思源宋体',
      'quote.font.hei': '思源黑体',
      'quote.font.kai': '楷体',
      'quote.font.fang': '仿宋',
      'quote.fontFallback': '未安装思源字体会自动回退到系统宋体/黑体',
      'quote.scale': '清晰度',
      'quote.scale2': '2x 高清',
      'quote.scale3': '3x 超清',
      'quote.opt.identity': '显示摘录者',
      'quote.opt.chapter': '显示章节',
      'quote.opt.thought': '附带想法',
      'quote.opt.thoughtHint': '把同一章的这条想法印在摘录下面',
      'quote.opt.thoughtNone': '这一章还没有你的想法，暂时没法附带',
      'quote.truncated': '原文较长，卡片上已截断 {count} 字',
      'quote.bylineFallback': '本地书友',
      'quote.noCanvas': '这个环境没有可用的画布，生成不了图片',
      'quote.unknownBook': '未记录书名',
      'quote.export': '导出',
      'quote.exporting': '正在导出…',
      'quote.saved.browser': '已下载 {name}',
      'quote.saved.host': '浏览器下载不可用，已存到导出目录：{name}',
      'quote.saved.failed': '导出失败：{error}',
      'quote.batchBlocked': '批量模式暂不支持导出书摘',
      'quote.close': '关闭',
    }
    const en = {
      'entry.label': 'Digital Study',
      'page.title': 'Digital Study',
      'page.subtitle': 'A private reading archive',
      'nav.overview': 'Overview',
      'nav.shelf': 'Shelf',
      'nav.notes': 'Notes',
      'nav.thoughts': 'Thoughts',
      'nav.insights': 'AI insights',
      'nav.walk': 'Random walk',
      'nav.atlas': 'Atlas',
      'atlas.sub.evolution': 'Evolution',
      'atlas.sub.depth': 'Depth',
      'atlas.sub.personality': 'Spectrum',
      'atlas.title.evolution': 'Reading evolution',
      'atlas.title.depth': 'Reading depth',
      'atlas.title.personality': 'Reading spectrum',
      'atlas.kicker': 'READING ATLAS · {books} books · {notes} highlights · {thoughts} thoughts',
      'atlas.exportPoster': 'Export archive poster',
      'atlas.empty.title': 'Not enough data for your atlas yet',
      'atlas.empty.next': 'Sync your shelf and highlights first to unlock the evolution map, depth spirals and 4D reading spectrum.',
      'atlas.evo.hint': 'Years run vertically, categories horizontally; hover a year to trace its path or a dot to highlight multi-year revisits',
      'atlas.evo.modeActive': 'By note activity (exact)',
      'atlas.evo.modeAll': 'Include read-only books',
      'atlas.evo.legendSolid': 'Solid halo: books with highlights/thoughts (size reflects intensity)',
      'atlas.evo.legendHollow': 'Hollow ring: read-only books (placed by last read time)',
      'atlas.evo.legendCurve': 'Hairline curves connect consecutive books within each year',
      'atlas.evo.prompt': 'Hover any year or dot to inspect its trajectory and cross-year revisits.',
      'atlas.evo.yearSummary': '{year} trajectory · {books} books · {jumps} category jumps',
      'atlas.evo.yearTop': 'Deepest: “{title}” ({notes} highlights / {thoughts} thoughts)',
      'atlas.evo.readOnly': 'Read-only record (no highlight chapters)',
      'atlas.evo.revisit': 'Appears in {count} years',
      'atlas.depth.hint': 'Archimedes spiral modulated by highlights, thoughts, finish status and chapter concentration (click a card to inspect chapters)',
      'atlas.depth.weightLabel': 'Concentration weight',
      'atlas.depth.focused': 'Deeply focused · {pct}%',
      'atlas.depth.spread': 'Evenly spread · {pct}%',
      'atlas.depth.detailTitle': '{cat} · Top {count} books & chapter concentration',
      'atlas.depth.formula': 'Metric: normalized HHI (0% = spread evenly, 100% = all notes in 1 chapter)',
      'atlas.depth.noChapters': 'No highlight chapter data',
      'atlas.depth.chapterCount': '{count} highlighted chapters',
      'atlas.depth.concPct': 'Concentration {pct}%',
      'atlas.depth.bookStats': '{notes} highlights · {thoughts} thoughts · Depth {score}',
      'atlas.pers.hint': '4D continuous reading spectrum computed strictly from local data; click any axis to inspect its formula and evidence',
      'atlas.pers.sufficient': 'Sample ready',
      'atlas.pers.insufficient': 'Insufficient sample',
      'atlas.pers.insufficientDesc': 'Need at least 8 books and 20 highlights for a stable profile (currently {books} books · {notes} highlights).',
      'atlas.pers.mbtiToggle': 'Playful MBTI ref (optional)',
      'atlas.pers.mbtiNote': 'Playful MBTI ref: {mbti} (reading habits are not a personality test)',
      'atlas.pers.jumpPoster': 'Preview in archive poster →',
      'atlas.pers.formula': 'Formula: ',
      'atlas.pers.evidence': 'Evidence: ',
      'atlas.pers.expandHint': 'Click to expand / collapse evidence',
      'atlas.pers.localOnly': 'Local only · Not a diagnosis',
      'atlas.poster.title': 'Export reading poster (READING ATLAS)',
      'atlas.poster.yearLabel': 'Time range',
      'atlas.poster.allYears': 'All time ({span})',
      'atlas.poster.subLabel': 'Highlighted subtitle',
      'atlas.poster.defaultSub': 'Personal reading poster',
      'atlas.poster.annualSub': 'Annual reading poster',
      'atlas.poster.mbtiOpt': 'Include playful MBTI reference badge',
      'atlas.poster.tabPreview': 'Click a card to inspect full detail',
      'atlas.poster.desc': 'Switch between All Time and any single year to recompute all 9 metrics and the 4D spectrum live. Renders a local 1080×1760 PNG with serif/sans/mono typography.',
      'atlas.poster.download': 'Download PNG poster',
      'atlas.poster.done': 'Generated & downloading: {file}',
      'atlas.poster.failed': 'Failed to export poster. Please try again.',
      'insights.empty.title': 'No insights yet',
      'insights.empty.next': 'The more you read, the more there is to compare. Highlight a few lines, write a thought, then come back.',
      'walk.empty.title': 'No path to walk yet',
      'walk.empty.next': 'Once a few books have highlights, this space will connect them into a map you can walk.',
      'insight.cat.featured': 'Featured',
      'insight.cat.review': 'Review',
      'insight.cat.decision': 'Decide',
      'insight.cat.awareness': 'Notice',
      'insight.cat.inspiration': 'Spark',
      'insight.cat.mine': 'Mine',
      'insight.cat.desc.featured': 'Eight high-signal lenses grown from your highlights and thoughts.',
      'insight.cat.desc.review': 'Look back over time: reading path and forgotten highlights.',
      'insight.cat.desc.decision': 'Compare authors\' hidden assumptions and run a pre-mortem.',
      'insight.cat.desc.awareness': 'Surface recurring tensions, questions and shared authors. No verdicts.',
      'insight.cat.desc.inspiration': 'Spot counter-intuitive claims and where to read deeper next.',
      'insight.cat.desc.mine': 'Saved insights you can pin, delete or export.',
      'insight.t.review.track.title': 'Reading path',
      'insight.t.review.track.desc': 'A timeline of how your focus, turning points and ideas shifted.',
      'insight.t.review.revisit.title': 'Forgotten, revisited',
      'insight.t.review.revisit.desc': 'Pair older highlights you stopped opening with what you read now.',
      'insight.t.decision.multiview.title': 'Perspectives & assumptions',
      'insight.t.decision.multiview.desc': 'Step outside one book and compare authors\' hidden premises and claims.',
      'insight.t.decision.reverse.title': 'Pre-mortem',
      'insight.t.decision.reverse.desc': 'Assume it fails completely: which warnings are already in your notes?',
      'insight.t.awareness.question.title': 'Tensions & questions',
      'insight.t.awareness.question.desc': 'Surface cross-book contradictions and recurring questions without verdicts.',
      'insight.t.review.authors.title': 'Authors in common',
      'insight.t.review.authors.desc': 'The authors you return to most, and where their questions align or clash.',
      'insight.t.inspiration.counter.title': 'Counter-intuitive',
      'insight.t.inspiration.counter.desc': 'Surface coherent claims that challenge common sense, with their limits.',
      'insight.t.inspiration.expand.title': 'Gaps & next reading',
      'insight.t.inspiration.expand.desc': 'Follow your current focus to find missing material and next entry points.',
      'insight.action.more': 'More',
      'insight.card.new': 'NEW',
      'insight.cite.invalid': '{count} citations did not match current records and were kept as plain text.',
      'insight.cite.unknown': 'The record behind this citation is no longer in the current data.',
      'insight.export.citations': 'Citations',
      'insight.export.degraded': 'This result was assembled locally, without a model.',
      'insight.export.footer': 'Exported from Digital Study.',
      'insight.mine.pinned': 'Pinned',
      'insight.mine.untitled': 'Untitled insight',
      'insight.panel.close': 'Close',
      'insight.panel.delete': 'Delete',
      'insight.panel.deleteConfirm': 'Click again to delete',
      'insight.panel.export': 'Export Markdown',
      'insight.panel.pin': 'Pin',
      'insight.panel.regenerate': 'Regenerate',
      'insight.panel.save': 'Save to Mine',
      'insight.panel.saved': 'Saved',
      'insight.panel.unpin': 'Unpin',
      'insight.scope.all': 'Whole library',
      'insight.scope.allLabel': 'Whole library',
      'insight.scope.bookLabel': '“{title}”',
      'insight.scope.bookOption': '“{title}”',
      'insight.scope.count': '{records} records · {books} books',
      'insight.scope.label': 'Scope',
      'insight.scope.recent': 'Last 30 days',
      'insight.scope.recentLabel': 'Last {days} days',
      'insight.scope.search': 'Search title or author',
      'insight.scope.noMatch': 'No matching books',
      'insight.panel.start': 'Generate',
      'insight.panel.startHint': 'Pick a scope, then press Generate — opening the panel never sends a request.',
      'insight.panel.retryBigger': 'Try again with a bigger budget',
      'insight.panel.openSettings': 'Open settings to switch models',
      'insight.err.maxTokens.title': 'The model spent its budget on reasoning',
      'insight.err.maxTokens.next': 'No answer came back this time. Try again (the host doubles the budget) or switch to a model that thinks less by default.',
      'insight.err.emptyAnswer.title': 'The model returned nothing',
      'insight.err.emptyAnswer.next': 'A retry usually fixes it; another scope may also help.',
      'insight.err.timeout.title': 'The model timed out',
      'insight.err.timeout.next': 'Try again later, or switch to a faster model.',
      'insight.err.network.title': 'Could not reach the host',
      'insight.err.network.next': 'Check that DSH is running, then retry.',
      'insight.err.http.title': 'The host rejected the request',
      'insight.err.http.next': 'Retry once; if it keeps failing, check the model settings.',
      'insight.err.noModel.title': 'No model is available',
      'insight.err.noModel.next': 'Open DSH settings → Models, pick a default, then generate again.',
      'insight.err.emptyScope.title': 'The chosen scope is empty',
      'insight.err.emptyScope.next': 'Pick another scope, or sync notes first.',
      'insight.err.aborted.title': 'Generation was cancelled',
      'insight.err.aborted.next': 'Generate once more.',
      'insight.err.other.title': 'Generation did not finish',
      'insight.err.other.next': 'Retry once; if it still fails, switch models in settings.',
      'walk.detail.seed': 'Start',
      'walk.detail.clues': 'Threads',
      'walk.detail.open': 'Open book',
      'walk.detail.empty': 'This walk saved no threads',
      'insight.state.emptyAnswer': 'Nothing came back this round',
      'insight.state.emptyAnswerNext': 'Try another scope, or generate again.',
      'insight.state.failed': 'This one did not finish',
      'insight.state.retry': 'Retry',
      'insight.noModel': 'No insight was generated: DSH has no default model yet. Open DSH Settings → Models, choose one, then retry.',
      'insight.emptyAnswer': 'The model returned nothing this time. Retrying usually helps.',
      'insight.modelError': 'The model could not finish this time. Retry in a moment.',
      'insight.state.generating': 'Generating…',
      'insight.progress.named': '{model} is answering… {seconds}s elapsed',
      'insight.progress.anon': 'The model is answering… {seconds}s elapsed',
      'insight.progress.draft': 'Writing the answer… {seconds}s elapsed',
      'insight.progress.wait': 'Reasoning models usually need 1–3 minutes. Streaming is live — no need to click again.',
      'insight.cache.hint': 'Last result · generated {when} · scope: {scope}',
      'insight.cache.regen': 'To rerun with the current scope, use Regenerate below.',
      'walk.localOnly': 'Local links, no model',
      'insight.degraded.emptyAnswer.label': 'The model returned nothing',
      'insight.degraded.emptyAnswer.next': 'The local result is below; you can generate again.',
      'insight.degraded.emptyScope.label': 'The scope is empty',
      'insight.degraded.emptyScope.next': 'No highlights or thoughts in this scope. Sync first, or pick another scope.',
      'insight.degraded.modelError.label': 'Model interrupted',
      'insight.degraded.modelError.next': 'What was written is kept above; retrying starts over.',
      'insight.degraded.noModel.label': 'Assembled locally, no model',
      'insight.degraded.noModel.next': 'No model is configured, so this is just your records in order. With one configured, the same scope gets generated.',
      'insight.degraded.other.label': 'Local result',
      'insight.degraded.other.next': 'Generation did not finish; here is the local part.',
      'insights.retry': 'Retry',
      'insights.mine.empty.title': 'Mine is still empty',
      'insights.mine.empty.next': 'Generate any card, then hit Save to Mine and it stays here.',
      'insights.mine.empty.action': 'Browse Featured',
      'insights.mine.failed.title': 'Could not load saved insights',
      'insights.mine.failed.next': 'Saved insights live in insights.json. Retry, or sync first.',
      'insights.mine.failed.hint': 'Saved state did not load, so NEW badges may be off.',
      'walk.action.cardImage': 'Excerpt',
      'walk.action.less': 'Collapse',
      'walk.action.more': 'Expand',
      'walk.action.openBook': 'Open this book',
      'walk.action.shuffle': 'Shuffle',
      'walk.action.refresh': 'Refresh links',
      'walk.clue.thought': 'My thought',
      'walk.clue.why': 'Why',
      'walk.empty.candidate.next': 'Shuffle, or sync more highlights and thoughts first.',
      'walk.empty.candidate.title': 'Nothing to link this time',
      'walk.empty.link.next': 'Try Shuffle; without a model only local relations apply.',
      'walk.empty.link.title': 'Start found, no links',
      'walk.failed.next': 'The host returned no walk; a retry usually fixes it.',
      'walk.failed.retry': 'Walk again',
      'walk.failed.title': 'The walk did not start',
      'walk.graph.pick': 'Set as new start',
      'walk.graph.legend': 'How they relate',
      'walk.graph.title': 'Link map',
      'walk.kind.note': 'Highlight',
      'walk.kind.seed': 'Start',
      'walk.kind.start': 'This round\'s start',
      'walk.kind.thought': 'Thought',
      'walk.rel.concept': 'Shared idea',
      'walk.rel.contrast': 'Counter-example',
      'walk.rel.domain': 'Same field',
      'walk.rel.echo': 'Echo',
      'walk.rel.force': 'Forced contrast',
      'walk.rel.metaphor': 'Cross-domain metaphor',
      'walk.rel.time': 'Time echo',
      'walk.state.walking': 'Looking for the next thread…',
      'walk.stamp': 'Generated {time}',
      'insight.cite.title': 'Citations',
      'insight.panel.copy': 'Copy',
      'insight.panel.copied': 'Copied to clipboard',
      'insight.panel.copyFailed': 'Copy failed — select the text manually',
      'insight.mine.delete': 'Delete',
      'insight.mine.deleted': 'Removed from Mine',
      'insights.mine.group.insight': 'Saved insights',
      'insights.mine.group.clue': 'Saved clues',
      'walk.action.saved': 'Saved to Mine',
      'walk.saved.title': 'Saved walks',
      'walk.saved.clue': 'Walk clue',
      'walk.saved.links': 'links',
      'walk.saved.seed': 'Starting from “{book}”',
      'walk.saved.untitled': 'Untitled walk',
      'walk.saved.deleted': 'Walk deleted',
      'walk.state.refining': 'Refining relations with the model…',
      'walk.action.retry': 'Try again',
      'walk.action.saveImage': 'Save image',
      'walk.action.settings': 'Open settings',
      'walk.fail.empty': 'The model wrote no usable links',
      'walk.fail.generic': 'The model could not add links this time',
      'walk.fail.network': 'Could not reach the model service',
      'walk.fail.noModel': 'No DSH model is available',
      'walk.fail.noModelNext': 'Pick a model in settings, then refresh the links',
      'walk.fail.retry': 'Trying again usually fixes it',
      'walk.fail.timeout': 'The model timed out this time',
      'walk.fail.unparsable': 'The model returned something unreadable',
      'walk.fail.unparsableNext': 'The response did not parse into structured links. Try a different batch or refresh once more.',
      'walk.image.cancelled': 'Cancelled; nothing was written',
      'walk.receipt.refined': 'The model re-linked {count} threads',
      'walk.trail.label': 'Trail',
      'walk.trail.back': '← Back',
      'walk.trail.clear': 'Clear',
      'walk.trail.pack': 'Trail pack ({count})',
      'walk.trail.drawerTitle': 'Walk trail · Writing source pack',
      'walk.trail.drawerSub': '{count} stops · Ready to paste into DSH chat or writing tools',
      'walk.trail.copyMd': 'Copy Markdown',
      'walk.wire.on': 'Wires: on',
      'walk.wire.off': 'Wires: off',
      'walk.filter.all': 'All',
      'walk.action.jumpFrom': 'Walk from here →',
      'walk.clue.visited': 'Visited',
      'craftArchive.title': 'Earlier creative work',
      'craftArchive.hint': 'craft.json from 1.2 and earlier, read-only.',
      'craftArchive.settingsEntry': 'Earlier creative work (read-only)',
      'craftArchive.settingsHint': 'Read-only: no new entries or edits, only viewing and export (Markdown / JSON).',
      'craftArchive.works': 'Drafts',
      'craftArchive.responses': 'Replies',
      'craftArchive.materials': 'Materials',
      'craftArchive.topics': 'Topics',
      'craftArchive.untitled': '(untitled)',
      'craftArchive.emptyGroup': 'Nothing in this group.',
      'craftArchive.exportedAt': 'Exported:',
      'craftArchive.readonly': 'Read and export only.',
      'craftArchive.failed': 'craft.json could not be read this time; open it again later.',
      'craftArchive.exportMd': 'Export Markdown',
      'craftArchive.exportJson': 'Export JSON',
      'craftArchive.close': 'Close',
      'action.sync': 'Sync WeRead',
      'action.syncing': 'Syncing',
      'action.settings': 'Settings',
      'action.search': 'Search',
      'action.searchGlobal': 'Search shelf, notes, thoughts…',
      'action.save': 'Save',
      'action.cancel': 'Cancel',
      'action.dismiss': 'Dismiss the message',
      'action.clearKey': 'Clear key',
      'action.back': 'Back',
      'action.retry': 'Retry',
      'action.loadMore': 'Load more',
      'action.copy': 'Copy',
      'action.edit': 'Edit',
      'action.copied': 'Copied',
      'action.openBook': 'Open this book',
      'pager.prev': 'Prev',
      'pager.next': 'Next',
      'pager.page': 'Page {page} of {total}',
      'action.refresh': 'Refresh',
      'state.loading': 'Opening your study…',
      'state.loadFailed': 'Could not load the study data',
      'state.notConfigured': 'WeRead is not connected yet',
      'setup.title': 'Connect your WeRead account',
      'setup.desc': 'The study reads your shelf, highlights and reading stats through the WeRead agent gateway. Add an API key once; sync whenever you like.',
      'setup.keyLabel': 'API Key',
      'setup.keyPlaceholder': 'wrk-…',
      'setup.hint': 'The key stays in this machine’s DSH data directory and never reaches the page.',
      'setup.onEnv': 'Using the WEREAD_API_KEY environment variable.',
      'setup.save': 'Connect and sync',
      'setup.saving': 'Connecting…',
      'setup.badKey': 'That does not look like a key; it should start with wrk-.',
      'setup.savedOnly': 'Connected',
      'synced.at': 'Updated {time}',
      'synced.never': 'Never synced',
      'synced.counts': '{books} books · {notes} highlights · {thoughts} thoughts',
      'sync.running': '{label} {done}/{total}',
      'sync.done': 'Sync finished: {message}',
      'sync.failed': 'Sync failed: {error}',
      'dash.period.weekly': 'This week',
      'dash.period.monthly': 'This month',
      'dash.period.annually': 'This year',
      'dash.period.overall': 'All time',
      'dash.time': 'Reading time',
      'dash.days': 'Days read',
      'dash.avg': 'Daily average',
      'dash.hour': 'Time of day',
      'dash.hourHint': 'From 6am, per-hour reading time',
      'dash.hourPeak': 'Peak: {range}',
      'dash.hourUnit': 'h',
      'dash.heat': 'Reading heatmap',
      'dash.heat.active': '{days} active days',
      'dash.heat.streak': 'Longest streak {days} days',
      'dash.heat.total': '{time} this year',
      'dash.heat.best': 'Best day {date} · {time}',
      'dash.heat.loading': 'Loading {year}…',
      'dash.heat.empty': 'No reading in this year',
      'dash.heat.year': 'Year',
      'dash.yearTitle': '{year} in reading',
      'dash.yearDelta': 'vs last year',
      'dash.yearDeltaVs': 'vs {year}',
      'dash.yearEmpty': 'No reading recorded in {year}; try another year',
      'dash.month': 'Monthly distribution',
      'dash.notesCount': 'Notes',
      'dash.thoughtsCount': 'Thoughts',
      'dash.category': 'Favourite categories',
      'dash.top': 'Most read',
      'dash.author': 'Favourite authors',
      'dash.rank': 'Friends ranking',
      'dash.readRate': 'Text / audio',
      'dash.text': 'E-books read',
      'dash.audio': 'Audiobooks heard',
      'dash.heat.none': 'No reading',
      'dash.heat.future': 'Not yet',
      'dash.less': 'Less',
      'dash.more': 'More',
      'dash.empty': 'No reading stats yet — sync once.',
      'dash.stat.读过': 'Read',
      'dash.stat.读完': 'Finished',
      'dash.stat.阅读': 'Reading',
      'dash.stat.笔记': 'Notes',
      'shelf.all': 'All',
      'shelf.search': 'Search title, author, category…',
      'shelf.sort.recent': 'Recently read',
      'shelf.sort.title': 'Title',
      'shelf.sort.notes': 'Most notes',
      'shelf.finished': 'Finished',
      'shelf.reading': 'Reading',
      'shelf.private': 'Private',
      'shelf.empty': 'No matching books',
      'shelf.year': 'Year',
      'shelf.yearAll': 'All years',
      'shelf.yearNone': 'No date',
      'shelf.yearHint': 'Filter by last-read year, or type a year in the search box',
      'shelf.archiveAll': 'All Lists',
      'shelf.archiveHint': 'Filter by WeRead booklists',
      'shelf.count': '{count} books',
      'shelf.view.label': 'Shelf view',
      'shelf.view.card': 'Cards',
      'shelf.view.list': 'List',
      'shelf.filter.notes': 'With highlights',
      'shelf.filter.thoughts': 'With thoughts',
      'shelf.sort.thoughts': 'Most thoughts',
      'shelf.list.cover': 'Cover',
      'shelf.list.title': 'Title',
      'shelf.list.author': 'Author',
      'shelf.list.category': 'Category',
      'shelf.list.notes': 'Highlights',
      'shelf.list.thoughts': 'Thoughts',
      'shelf.list.recent': 'Last read',
      'shelf.list.action': 'Action',
      'shelf.list.open': 'Read notes',
      'book.back': 'Back to shelf',
      'book.notes': 'Highlights {count}',
      'book.thoughts': 'Thoughts {count}',
      'book.progress': 'Progress',
      'book.rating': 'Rating',
      'book.year': 'Published',
      'book.album': 'Audiobook',
      'book.openWeRead': 'Open in WeRead',
      'book.empty': 'No notes synced for this book yet',
      'book.untitled': 'Untitled',
      'book.searchNotes': 'Search in this book…',
      'note.title': 'Highlights',
      'note.search': 'Search highlight text, book, chapter…',
      'note.colorAll': 'All Colors',
      'note.color1': 'Pink',
      'note.color2': 'Purple',
      'note.color3': 'Blue',
      'thought.title': 'Thoughts',
      'thought.search': 'Search thoughts and books…',
      'thought.expand': 'Show all ({count} more characters)',
      'thought.collapse': 'Collapse',
      'thought.contextToggle': '{count} highlight(s) in the same chapter',
      'thought.contextTitle': 'Highlights in the same chapter (for context)',
      'view.list': 'List',
      'view.wall': 'Wall',
      'filter.allBooks': 'All books',
      'filter.book': 'Filter by book',
      'empty.notes': 'No highlights yet',
      'empty.thoughts': 'No thoughts yet',
      'empty.notesHint': 'Books you highlighted in WeRead show up here after a sync.',
      'empty.thoughtsHint': 'Thoughts written while reading gather on this wall.',
      'search.empty': 'Nothing found for “{query}”',
      'search.books': 'Books',
      'search.notes': 'Highlights',
      'search.thoughts': 'Thoughts',
      'search.more': '{count} more results — keep typing to narrow down',
      'settings.title': 'Study settings',
      'settings.key': 'API Key',
      'settings.keyMasked': 'Current key: {key}',
      'settings.keyNone': 'No key configured',
      'settings.maxBooks': 'Books per sync',
      'settings.maxBooksHint': 'Fetch up to N books with recent notes per sync; remaining books catch up on subsequent syncs.',
      'settings.notesPerBook': 'Highlights per book',
      'settings.notesPerBookHint': 'Highlights per book: only the first N highlights of each book are fetched; the rest are skipped. Thoughts are not limited by this.',
      'settings.saved': 'Saved',
      'settings.dir': 'Data directory: {dir}',
      'settings.resync': 'Sync again',
      'export.title': 'Export as Markdown',
      'export.summary': '{entries} entries · {books} books',
      'export.select': 'Select this',
      'export.selected': '{count} selected',
      'export.selectPage': 'Select page',
      'export.exportSelected': 'Export selected',
      'export.exportAll': 'Export all',
      'export.clear': 'Clear',
      'export.none': 'Nothing selected yet — click the circle at the top-left of a card.',
      'export.options': 'Include',
      'export.opt.excerpts': 'Highlights',
      'export.opt.thoughts': 'My thoughts',
      'export.opt.meta': 'Book details',
      'export.opt.chapter': 'Chapter headings',
      'export.opt.star': 'Star rating',
      'export.opt.sourceUrl': 'WeRead link',
      'export.previewLabel': 'Preview',
      'export.previewHint': 'First {lines} of {total} lines · {bytes}',
      'export.copyAll': 'Copy all',
      'export.download': 'Download .md',
      'export.save': 'Save to folder',
      'export.saving': 'Saving…',
      'export.saved': 'Saved: {files}',
      'export.failed': 'Export failed: {error}',
      'export.close': 'Close',
      'export.book': 'Export this book',
      'export.emptySelection': 'Nothing to export',
      'export.mode.markdown': 'Book Archive',
      'export.mode.sourcePack': 'Writing Source Pack',
      'export.conflictNotice': 'Target file in export folder has manual edits; saving as a new file by default.',
      'export.saveAppend': 'Append New',
      'export.saveNew': 'Save as New',
      'export.appended': 'Appended {count} new entries to: {files}',
      'export.noNewEntries': 'All selected entries already exist in: {files}',
      'settings.agentToolsHint': 'Session tools: weread_search / weread_book / weread_echo are registered in DSH for direct chat and writing lookup.',
      'settings.dataTitle': 'Data & export',
      'settings.exportDir': 'Export folder',
      'settings.dataDirHint': 'Data folder: where the study data (shelf, highlights, thoughts, settings) lives.',
      'settings.exportDirHint': 'Export folder: where highlight images and backups go by default; Markdown exports land here too.',
      'settings.dirSave': 'Save as default',
      'settings.dirSaveHint': 'Save as default writes the folder into settings for next time; editing the box alone only applies to this session.',
      'settings.dirSaved': 'Export folder updated',
      'settings.backup': 'Download backup',
      'settings.backupHint': 'Shelf, highlights, thoughts and settings — no API key.',
      'settings.fullSync': 'Full rebuild',
      'settings.fullSyncHint': 'Force full rebuild re-fetches every highlight and thought; it takes a while, so daily sync does not need it.',
      'settings.fullSyncStarted': 'Full rebuild started — data refreshes when it finishes',
      'settings.restore': 'Import backup',
      'settings.restorePick': 'Choose a backup file',
      'settings.restoreConfirm': 'This backs up current data, then overwrites it. Restore now?',
      'settings.restoreYes': 'Restore',
      'settings.restored': 'Restored {files} files',
      'settings.version': 'Version {version}',
      'appearance.title': 'Appearance',
      'appearance.sessionOnly': 'Applied, but not saved to config — it will revert next time.',
      'appearance.ink': 'Prussian ink (default)',
      'appearance.archive': 'Archive ink',
      'appearance.cobalt': 'Cobalt',
      'appearance.forest': 'Kyoto forest',
      'appearance.vermilion': 'Signal vermilion',
      'appearance.espresso': 'Espresso dark',
      'appearance.obsidian': 'Obsidian dark',
      'search.typeAll': 'All',
      'search.typeBooks': 'Books',
      'count.notes': '{count}',
      'count.thoughts': '{count} thoughts',
      'error.prefix': 'Something went wrong: ',
      'think.packHead': '[Digital Study source pack]',
      'think.packBook': 'Book: ',
      'think.packUnknown': '(not recorded)',
      'think.packAuthor': 'Author: ',
      'think.packChapter': 'Chapter: ',
      'think.packKind': 'Content: ',
      'think.packKindNote': "the book's words",
      'think.packKindThought': 'my own thought',
      'think.packKindResponse': 'an AI reply I kept',
      'think.packKindMaterial': 'a source I filed',
      'think.packKindMaterialOf': '{role} ({type})',
      'think.packKindMaterialAI': 'a source I filed from an AI reply I kept',
      'think.packFiledAI': 'A source I filed from an AI reply I kept:',
      'think.packTime': 'Read on: ',
      'think.packMine': 'My thought:',
      'think.packAdopted': 'An AI reply I kept:',
      'think.packFiled': 'A source I filed:',
      'think.packContext': 'Other highlights in the same chapter ({count}, for context):',
      'think.packContextMixed': 'Other sources ({count}, for context):',
      'think.packOriginal': "The book's words:",
      'think.packFoot': '— From Digital Study. What is marked as the book\'s words comes from the book; the other three kinds (my own thought / an AI reply I kept / a source I filed) are my own record — keep the ownership straight when you quote. A source marked with "AI" is one I filed after keeping an AI reply: not written by me.',
      'think.retry': 'Try again',
      'think.failed': 'Could not open a conversation, and copying failed',
      'nav.responses': 'Answers',
      'nav.works': 'Drafts',
      'craft.failed': 'Could not load your writing: {error}',
      'craft.retry': 'Retry',
      'craft.offline': 'Writing data is unavailable right now; reading, shelf, notes and thoughts are unaffected.',
      'mat.type.quote': 'Quote',
      'mat.type.idea': 'Viewpoint',
      'mat.type.case': 'Case',
      'mat.type.evidence': 'Evidence',
      'mat.type.question': 'Question',
      'mat.type.spark': 'Spark',
      'mat.status.missing': 'Source missing',
      'mat.delete': 'Delete',
      'mat.sure': 'Delete?',
      'mat.filterAll': 'All',
      'src.note': 'Highlight',
      'src.thought': 'Thought',
      'src.response': 'An AI reply I kept',
      'src.material': 'A source I filed',
      'src.materialRetired': 'Sources retired; kept as a citation only',
      'topic.statement': 'One-sentence topic',
      'work.empty.title': 'No draft yet',
      'work.empty.next': 'Start a draft and write your thoughts as paragraphs.',
      'work.empty.actionShelf': 'Go to the shelf',
      'work.new': 'New draft',
      'work.titlePlaceholder': 'Draft title',
      'work.create': 'Create',
      'work.count': '{count} drafts',
      'work.paragraphCount': '{count} paragraphs',
      'work.paragraph': 'Paragraph {index}',
      'work.paragraphPlaceholder': 'Write this paragraph in your own words',
      'work.attach': 'Attach sources',
      'work.pickSource': 'Attach records from this book (pick as many as you like)',
      'work.pickTitle': 'Records in this book',
      'work.pickEmpty': 'No highlights or thoughts in this book yet — read a few pages first',
      'work.editHint': 'Click to edit',
      'work.noSource': 'No source',
      'work.addParagraph': 'Add paragraph',
      'work.deleteParagraph': 'Delete paragraph',
          'work.export': 'Export',
      'work.exportPreview': 'Preview Markdown',
      'work.exportFile': 'Write file',
      'work.exportPreviewLabel': 'Preview',
      'work.needParagraph': 'Write a paragraph first',
      'work.failed': 'Not saved: {error}',
      'work.emptyParagraphs': 'No paragraph yet',
      'work.aiTag': 'AI-assisted',
      'work.frontMatter': 'front-matter carries workId and containsAI',
      'work.previewTitle': 'Markdown preview',
      'work.hidePreview': 'Hide preview',
      'work.menu': 'This draft',
      'work.deleteWhole': 'Delete the whole draft — cannot be undone',
      'work.deleteConfirm': 'Click again to delete the whole draft',
      'work.deleteCancel': 'Never mind',
      'work.delete': 'Delete',
      'work.saved': 'Saved',
      'work.exported': 'Exported: {path}',
      'work.paragraphDeleted': 'Paragraph deleted',
      'work.pickFirst': 'Create a draft first',
      'work.aiWrite': 'AI draft this paragraph',
      'work.aiWriteHint': 'Grounds the draft in this paragraph’s sources, nothing else',
      'work.aiPrompt': 'Write one 120–200 word paragraph that continues this draft, using only the facts, judgements and wording found in the sources above. Do not add new titles, names or numbers. Make it read like a paragraph that can go straight into the draft.',
      'work.aiDraft': 'AI draft (not saved yet)',
      'work.aiAdopt': 'Keep this paragraph',
      'work.aiRetry': 'Generate again',
      'work.aiDiscard': 'Discard',
      'work.aiNeedSource': 'This paragraph has no source yet — attach a source first',
      'work.aiNoSource': 'None of this paragraph’s sources can be found any more — restore them first',
      'work.aiFailed': 'Not written: {error}',
      'thinkView.empty.title': 'Nothing kept yet',
      'thinkView.empty.next': 'In READ, ask about a highlight or thought and keep the line worth keeping.',
      'thinkView.empty.action': 'Go to the shelf',
      'thinkView.scope': 'This book only',
      'thinkView.adoptedAt': 'Kept',
      'thinkView.backBook': 'Back to {title}',
      'thinkView.ai': 'AI-assisted',
      'grow.event.response': 'Kept an answer',
      'grow.event.work': 'Started a draft',
        'grow.empty.title': 'Nothing to look back on yet',
      'grow.empty.next': 'Read, think, write once and the timeline starts growing.',
      'grow.empty.action': 'Go read',
      'grow.monthLabel': '{month}/{year}',
      'grow.monthCountInline': '{count} entries',
      'grow.multiBooks': '{title} and {count} books',
      'grow.noBook': 'No book attached',
      'grow.annual.title': 'The year in reading',
      'grow.annual.hint': 'Reuses the yearly reading data only — no scoring, no streak pressure.',
      'grow.annual.empty': 'No reading time in this year',
      'grow.annual.emptyNext': 'Sync WeRead once, then come back and see what the year left behind.',
      'grow.annual.emptyAction': 'Open the shelf',
      'grow.annual.notes': 'Highlights',
      'grow.annual.thoughts': 'Thoughts',
      'grow.annual.craft': 'Writing',
      'grow.annual.books': 'Books read this year',
      'grow.annual.noBooks': 'No books recorded for this year',
      'grow.annual.export': 'Export this year',
      'grow.annual.total': 'Total reading',
      'grow.annual.days': 'Days read',
      'quote.entry': 'Excerpt',
      'quote.title': 'Excerpt',
      'quote.style': 'Style',
      'quote.style.ancient': 'Ancient night',
      'quote.style.ink': 'Ink label',
      'quote.style.moss': 'Moss paper',
      'quote.style.plain': 'Plain white',
      'quote.font': 'Typeface',
      'quote.font.song': 'Source Han Serif',
      'quote.font.hei': 'Source Han Sans',
      'quote.font.kai': 'Kai',
      'quote.font.fang': 'Fangsong',
      'quote.fontFallback': 'Falls back to the system serif/sans if Source Han is not installed',
      'quote.scale': 'Resolution',
      'quote.scale2': '2x',
      'quote.scale3': '3x',
      'quote.opt.identity': 'Show reader',
      'quote.opt.chapter': 'Show chapter',
      'quote.opt.thought': 'Append thought',
      'quote.opt.thoughtHint': 'Print this chapter’s thought under the excerpt',
      'quote.opt.thoughtNone': 'No thought in this chapter yet, so nothing to append',
      'quote.truncated': 'Long excerpt: {count} characters trimmed on the card',
      'quote.bylineFallback': 'Local reader',
      'quote.noCanvas': 'No canvas in this environment, so the image cannot be generated',
      'quote.unknownBook': 'Untitled book',
      'quote.export': 'Export',
      'quote.exporting': 'Exporting…',
      'quote.saved.browser': 'Downloaded {name}',
      'quote.saved.host': 'Download unavailable, saved to the export folder: {name}',
      'quote.saved.failed': 'Export failed: {error}',
      'quote.batchBlocked': 'Bulk mode does not export excerpts',
      'quote.close': 'Close',
    }

    /**
     * The plugin's own client context, kept for the one capability the UI
     * needs outside a component tree: opening a conversation with a source
     * pack. Null until `apply` runs, which is why every use is guarded.
     */

    /** Translate through the runtime dictionary; falls back to the key. */
    let translate = null
    function t(key, params) {
      const text = translate === null ? undefined : translate(key, params)
      if (typeof text === 'string') return text
      return (zh[key] !== undefined ? zh[key] : key).replace(/\{(\w+)\}/g, (match, name) => (params && params[name] !== undefined ? String(params[name]) : match))
    }

    // ------------------------------------------------------------------- api
    async function request(path, init) {
      const response = await fetch(`${API}${path}`, { headers: { accept: 'application/json' }, ...init })
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) {
        const message = payload && payload.error ? payload.error : `HTTP ${response.status}`
        throw new Error(message)
      }
      if (payload === null) throw new Error('后台返回了无法识别的内容')
      return payload
    }
    const apiState = () => request('/state')
    const apiData = () => request('/data')
    const apiHeat = (year) => request(`/heat?year=${encodeURIComponent(String(year))}`)
    const apiSync = (options) => request('/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(options && options.full === true ? { full: true } : {}) })
    const apiConfig = (patch) => request('/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) })
    const apiReset = () => request('/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    const jsonPost = (path, body) => request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body === undefined ? {} : body) })
    /** mode 'preview' returns the markdown only; 'file' also writes it into the export folder. */
    const apiExport = (selector, options, mode) => jsonPost('/export', { selector, options, mode })
    const apiExportDir = () => request('/export/dir')
    const apiSetExportDir = (dir) => jsonPost('/export/dir', { dir })
    const apiBackup = () => request('/backup')
    const apiRestore = (bundle) => jsonPost('/restore', { bundle })
    /** The writing side of the study lives in its own file: one request, never mixed into /data. */
    const apiCraft = () => request('/craft')
    const apiCraftWrite = (op, payload, revision) => jsonPost('/craft', revision === undefined || revision === null ? { op, payload } : { op, payload, revision })
    const apiCraftExport = (id, mode) => jsonPost('/craft/export', { kind: 'work', id, mode })

    // ---------------------------------------------------------------- craft
    /** First element is the exact value the host stores; the second is the locale key. */
    const MATERIAL_TYPES = [
      ['金句', 'mat.type.quote'],
      ['观点', 'mat.type.idea'],
      ['案例', 'mat.type.case'],
      ['论据', 'mat.type.evidence'],
      ['问题', 'mat.type.question'],
      ['灵感', 'mat.type.spark'],
    ]
    // ---------------------------------------------------------------- palette
    /**
     * Seven curated palettes; `ink` (松烟藏蓝) is the default. Any missing, unknown,
     * or retired legacy palette name automatically falls back to `ink`.
     */
    const PALETTES = ['ink', 'archive', 'cobalt', 'forest', 'vermilion', 'espresso', 'obsidian']
    const PALETTE_KEYS = {
      ink: 'appearance.ink',
      archive: 'appearance.archive',
      cobalt: 'appearance.cobalt',
      forest: 'appearance.forest',
      vermilion: 'appearance.vermilion',
      espresso: 'appearance.espresso',
      obsidian: 'appearance.obsidian',
    }
    /** Anything missing, unknown, or retired becomes `ink`. */
    function paletteOf(value) {
      const name = String(value == null ? '' : value).trim()
      return Object.prototype.hasOwnProperty.call(PALETTE_KEYS, name) ? name : 'ink'
    }
    /** The root always carries the palette it is painting in, so there is no "unstyled" state. */
    function paletteAttr(value) {
      return { 'data-palette': paletteOf(value) }
    }

    const EMPTY_CRAFT = { hasCraft: false, revision: 0, updatedAt: 0, counts: { responses: 0, materials: 0, topics: 0, works: 0 }, responses: [], materials: [], topics: [], works: [], relations: [], threads: [], bookIndex: [] }
    const SOURCE_PREFIX = { note: 'note:', thought: 'thought:', response: 'response:', material: 'material:' }
    /** Whatever the host sends back, the client only ever reads these fields. */
    function asCraft(payload) {
      const source = payload && typeof payload === 'object' ? payload : {}
      const list = (value) => (Array.isArray(value) ? value : [])
      return {
        hasCraft: source.hasCraft === true,
        revision: Number(source.revision) || 0,
        updatedAt: Number(source.updatedAt) || 0,
        counts: Object.assign({}, EMPTY_CRAFT.counts, source.counts || {}),
        responses: list(source.responses),
        materials: list(source.materials),
        topics: list(source.topics),
        works: list(source.works),
        // 1.2.2: the relate card reads and writes these, so the snapshot has to carry
        // them; an older host that does not know them simply yields empty lists.
        relations: list(source.relations),
        threads: list(source.threads),
        bookIndex: list(source.bookIndex),
      }
    }
    function materialTypeKey(type) {
      const hit = MATERIAL_TYPES.find((item) => item[0] === type)
      return hit ? hit[1] : 'mat.type.idea'
    }
    /** 'note:123' → 'note'; anything unexpected degrades to a neutral chip instead of throwing. */
    function sourceKind(sourceId) {
      const value = String(sourceId || '')
      const at = value.indexOf(':')
      if (at <= 0) return ''
      const kind = value.slice(0, at)
      return SOURCE_PREFIX[kind] ? kind : ''
    }
    function sourceRawId(sourceId) {
      const value = String(sourceId || '')
      const at = value.indexOf(':')
      return at < 0 ? value : value.slice(at + 1)
    }
    /** Seconds-or-milliseconds tolerant date, because craft timestamps travel through JSON. */
    function fmtStamp(value) {
      const seconds = Number(value) || 0
      if (!seconds) return ''
      return fmtDateTime(seconds > 1e12 ? Math.floor(seconds / 1000) : seconds)
    }
    function monthKeyOf(seconds) {
      const date = new Date((Number(seconds) || 0) * 1000)
      if (Number.isNaN(date.getTime())) return ''
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
    }

    // --------------------------------------------------------------- helpers
    function pad(value) {
      return value < 10 ? `0${value}` : String(value)
    }
    function fmtDate(seconds) {
      if (!seconds) return ''
      const date = new Date(seconds * 1000)
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    /** Deep link to open a book inside the WeRead app (empty for albums). */
    function bookDeepLink(bookId) {
      const id = String(bookId || '').trim()
      if (id === '' || id.startsWith('album:')) return ''
      return `weread://reading?bId=${encodeURIComponent(id)}`
    }

    /** Deep link to jump straight to a highlight/thought range in WeRead. */
    function bookmarkDeepLink(bookId, chapterUid, range) {
      const id = String(bookId || '').trim()
      const chapter = Number(chapterUid) || 0
      const span = /^(\d+)-(\d+)$/.exec(String(range || '').trim())
      if (id === '' || id.startsWith('album:') || chapter <= 0 || !span) return ''
      return `weread://bestbookmark?bookId=${encodeURIComponent(id)}&chapterUid=${chapter}&rangeStart=${span[1]}&rangeEnd=${span[2]}`
    }
    function fmtDuration(seconds) {
      const total = Math.max(0, Math.round(Number(seconds) || 0))
      if (total < 60) return `${total}秒`
      const minutes = Math.round(total / 60)
      if (minutes < 60) return `${minutes}分`
      const hours = Math.floor(minutes / 60)
      const rest = minutes % 60
      return rest === 0 ? `${hours}小时` : `${hours}小时${rest}分`
    }
    function fmtCount(value) {
      return new Intl.NumberFormat().format(Number(value) || 0)
    }
    function fmtDateTime(seconds) {
      if (!seconds) return ''
      // 微读给的是秒，但真出现过毫秒级的 createTime（pack 里会写出「55840-11-09」这种年份）。
      // 这里只做单位归一化：大于 1e11 当毫秒，否则当秒。别把秒级的 1.79e9 当毫秒。
      const value = Number(seconds)
      if (!Number.isFinite(value) || value <= 0) return ''
      const millis = value > 1e11 ? value : value * 1000
      const date = new Date(millis)
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }
    function contains(haystack, needle) {
      return haystack !== undefined && haystack !== null && String(haystack).toLowerCase().includes(needle)
    }
    /** Hard cut for option labels: a long book title must not widen the popup. */
    function clip(text, max) {
      const value = text === undefined || text === null ? '' : String(text)
      if (value.length <= max) return value
      return `${value.slice(0, Math.max(1, max - 1))}…`
    }

    // ----------------------------------------------------------------- styles
    const CSS = `
.wr-root{--wr-paper:#FCFDFE;--wr-paper-soft:#FCFDFE;--wr-wash:#E6ECF3;--wr-ink:#162235;--wr-ink-soft:#526278;--wr-ink-mute:#66768C;--wr-sage:#7A99BA;--wr-moss:#1E4D7B;--wr-clay:#7C6B49;--wr-progress:#1E4D7B;--wr-track:#E6ECF3;--wr-line:#7F8FA3;--wr-line-2:#7F8FA3;--wr-card-line:#DCE3EC;--wr-divider:#E3E9F0;--wr-surface:#FCFDFE;--wr-heat-0:#E7EDF4;--wr-heat-1:#BACCE0;--wr-heat-2:#81A3C6;--wr-heat-3:#4674A3;--wr-heat-4:#1E4D7B;--wr-bg:#F2F4F7;--wr-glow:#FFFFFF;--wr-scrim:rgba(22,34,53,.36);--wr-accent:#7A99BA;--wr-accent-deep:#1E4D7B;--wr-on-accent:#FFFFFF;--wr-clay-soft:#EFECE3;--wr-info:#A87D32;--wr-info-soft:#F4EFE4;--wr-gold:#A87D32;--wr-radius:8px;--wr-tone-review:#9E5E24;--wr-tone-decision:#1E4D7B;--wr-tone-awareness:#2C6B5C;--wr-tone-inspiration:#5F5485;--dsw-alias-bg-base:var(--wr-paper);--dsw-alias-bg-layer-1:var(--wr-paper-soft);--dsw-alias-bg-layer-2:var(--wr-wash);--dsw-alias-label-primary:var(--wr-ink);--dsw-alias-label-secondary:var(--wr-ink-soft);--dsw-alias-border-l1:var(--wr-line);--dsw-alias-border-l2:var(--wr-line-2);--dsw-alias-brand-primary:var(--wr-moss);--dsw-alias-state-success-primary:#2C6B5C;--dsw-alias-state-warn-primary:#A87D32;--wr-danger:#A8574C;--dsw-alias-state-error-primary:#A8574C;display:flex;flex-direction:column;height:100%;min-height:0;width:100%;box-sizing:border-box;background:radial-gradient(900px 420px at 50% -18%,var(--wr-glow) 0%,transparent 70%),var(--wr-bg);color:var(--wr-ink);font-family:inherit}
.wr-root[data-view=shelf]{--wr-paper:#EDF2EE;--wr-paper-soft:#FFFFFF;--wr-bg:#EDF2EE}
.wr-root[data-view=notes],.wr-root[data-view=thoughts]{--wr-paper:#F8FAF8;--wr-paper-soft:#FFFFFF;--wr-bg:#F8FAF8}
/* F-28: 六套显式配色。取值逐字来自 docs/backlog.md §2.5；变量名按
   文档映射表落到本仓库的 --wr-*（--green→--wr-accent、--deep→--wr-accent-deep，
   --wr-sage/--wr-moss 只作别名），不照抄原型的 --bg/--ink。显式选择优先于
   data-view 的房间底色，所以这段必须排在上面两行之后。 */
.wr-root[data-palette="ink"]{--wr-scrim:rgba(22,34,53,.36);--wr-bg:#F2F4F7;--wr-paper:#FCFDFE;--wr-paper-soft:#FCFDFE;--wr-wash:#E6ECF3;--wr-ink:#162235;--wr-ink-soft:#526278;--wr-ink-mute:#66768C;--wr-accent:#7A99BA;--wr-accent-deep:#1E4D7B;--wr-sage:#7A99BA;--wr-moss:#1E4D7B;--wr-clay:#7C6B49;--wr-clay-soft:#EFECE3;--wr-info:#A87D32;--wr-info-soft:#F4EFE4;--wr-gold:#A87D32;--wr-progress:#1E4D7B;--wr-track:#E6ECF3;--wr-line:#7F8FA3;--wr-line-2:#7F8FA3;--wr-card-line:#DCE3EC;--wr-divider:#E3E9F0;--wr-surface:#FCFDFE;--wr-on-accent:#FFFFFF;--wr-glow:#FFFFFF;--wr-heat-0:#E7EDF4;--wr-heat-1:#BACCE0;--wr-heat-2:#81A3C6;--wr-heat-3:#4674A3;--wr-heat-4:#1E4D7B;--wr-radius:8px;--wr-tone-review:#9E5E24;--wr-tone-decision:#1E4D7B;--wr-tone-awareness:#2C6B5C;--wr-tone-inspiration:#5F5485;}
.wr-root[data-palette="archive"]{--wr-scrim:rgba(27,29,28,.38);--wr-bg:#F2F1ED;--wr-paper:#FAF9F6;--wr-paper-soft:#FAF9F6;--wr-wash:#E7E5DE;--wr-ink:#1B1D1C;--wr-ink-soft:#5B615D;--wr-ink-mute:#6D736F;--wr-accent:#D47B64;--wr-accent-deep:#C8462B;--wr-sage:#D47B64;--wr-moss:#C8462B;--wr-clay:#8A5644;--wr-clay-soft:#EFE4DF;--wr-info:#2E64C7;--wr-info-soft:#E7EEF9;--wr-gold:#9A7638;--wr-progress:#C8462B;--wr-track:#E7E5DE;--wr-line:#8A8D88;--wr-line-2:#8A8D88;--wr-card-line:#DEDCD4;--wr-divider:#E5E3DC;--wr-surface:#FAF9F6;--wr-on-accent:#FFFFFF;--wr-glow:#FFFFFF;--wr-heat-0:#E8E5DC;--wr-heat-1:#E8C3B6;--wr-heat-2:#DF937C;--wr-heat-3:#D26649;--wr-heat-4:#B9381E;--wr-radius:8px;--wr-tone-review:#B5522A;--wr-tone-decision:#2E64C7;--wr-tone-awareness:#2E6E52;--wr-tone-inspiration:#6C5494;}
.wr-root[data-palette="cobalt"]{--wr-scrim:rgba(17,19,24,.36);--wr-bg:#F5F6F9;--wr-paper:#FFFFFF;--wr-paper-soft:#FFFFFF;--wr-wash:#ECEEF5;--wr-ink:#111318;--wr-ink-soft:#5B6272;--wr-ink-mute:#6F7686;--wr-accent:#7B94FF;--wr-accent-deep:#2448F0;--wr-sage:#7B94FF;--wr-moss:#2448F0;--wr-clay:#47548C;--wr-clay-soft:#ECEFFA;--wr-info:#0D9488;--wr-info-soft:#E6F6F4;--wr-gold:#947330;--wr-progress:#2448F0;--wr-track:#ECEEF5;--wr-line:#8B92A3;--wr-line-2:#8B92A3;--wr-card-line:#E2E5EE;--wr-divider:#E9ECF3;--wr-surface:#FFFFFF;--wr-on-accent:#FFFFFF;--wr-glow:#FFFFFF;--wr-heat-0:#EBEEF6;--wr-heat-1:#C3CEFB;--wr-heat-2:#8EA4F8;--wr-heat-3:#5273F4;--wr-heat-4:#2448F0;--wr-radius:10px;--wr-tone-review:#B25624;--wr-tone-decision:#2448F0;--wr-tone-awareness:#0D7E73;--wr-tone-inspiration:#6D4AE0;}
.wr-root[data-palette="forest"]{--wr-scrim:rgba(16,32,26,.36);--wr-bg:#F5F6F2;--wr-paper:#FFFFFF;--wr-paper-soft:#FFFFFF;--wr-wash:#E8F0EC;--wr-ink:#10201A;--wr-ink-soft:#4D6158;--wr-ink-mute:#62756C;--wr-accent:#5FA68E;--wr-accent-deep:#0E7C5B;--wr-sage:#5FA68E;--wr-moss:#0E7C5B;--wr-clay:#8A683B;--wr-clay-soft:#F2ECE1;--wr-info:#2D6E7E;--wr-info-soft:#E6F1F4;--wr-gold:#B8843F;--wr-progress:#0E7C5B;--wr-track:#E8F0EC;--wr-line:#7E9189;--wr-line-2:#7E9189;--wr-card-line:#DCE5E0;--wr-divider:#E4ECE8;--wr-surface:#FFFFFF;--wr-on-accent:#FFFFFF;--wr-glow:#FFFFFF;--wr-heat-0:#E8F0EC;--wr-heat-1:#B6DACB;--wr-heat-2:#72BBA0;--wr-heat-3:#2E9977;--wr-heat-4:#0E7C5B;--wr-radius:10px;--wr-tone-review:#A66224;--wr-tone-decision:#2D6E7E;--wr-tone-awareness:#0E7C5B;--wr-tone-inspiration:#6C578A;}
.wr-root[data-palette="vermilion"]{--wr-scrim:rgba(18,18,18,.38);--wr-bg:#ECECE8;--wr-paper:#F7F7F5;--wr-paper-soft:#F7F7F5;--wr-wash:#E1E1DC;--wr-ink:#121212;--wr-ink-soft:#575752;--wr-ink-mute:#6B6B66;--wr-accent:#EB8C69;--wr-accent-deep:#DF4616;--wr-sage:#EB8C69;--wr-moss:#DF4616;--wr-clay:#7F4C39;--wr-clay-soft:#EFE4DF;--wr-info:#2F6F62;--wr-info-soft:#E3ECE9;--wr-gold:#8F7030;--wr-progress:#DF4616;--wr-track:#E1E1DC;--wr-line:#84847E;--wr-line-2:#84847E;--wr-card-line:#D5D5CE;--wr-divider:#DCDBD4;--wr-surface:#F7F7F5;--wr-on-accent:#FFFFFF;--wr-glow:#FFFFFF;--wr-heat-0:#E2E2DC;--wr-heat-1:#F0C0AD;--wr-heat-2:#EC906E;--wr-heat-3:#E5663C;--wr-heat-4:#C9380D;--wr-radius:4px;--wr-tone-review:#DF4616;--wr-tone-decision:#2F5D7A;--wr-tone-awareness:#2F6F62;--wr-tone-inspiration:#6E5485;}
.wr-root[data-palette="espresso"]{--wr-bg:#13110F;--wr-scrim:rgba(4,3,2,.70);--wr-paper:#1D1A17;--wr-paper-soft:#1D1A17;--wr-wash:#28241F;--wr-ink:#EAE4DA;--wr-ink-soft:#A99F92;--wr-ink-mute:#8D8377;--wr-accent:#8BA893;--wr-accent-deep:#D89C56;--wr-sage:#8BA893;--wr-moss:#D89C56;--wr-clay:#C79362;--wr-clay-soft:#2E261E;--wr-info:#8BA893;--wr-info-soft:#202923;--wr-gold:#D89C56;--wr-progress:#D89C56;--wr-track:#28241F;--wr-line:#5A5248;--wr-line-2:#5A5248;--wr-danger:#F2A89B;--dsw-alias-state-error-primary:#E08C7E;--wr-card-line:#342F28;--wr-divider:#2B2620;--wr-surface:#1D1A17;--wr-on-accent:#13110F;--wr-glow:#1D1A17;--wr-heat-0:#28241F;--wr-heat-1:#4E3F2C;--wr-heat-2:#7F5F37;--wr-heat-3:#B27F44;--wr-heat-4:#D89C56;--wr-radius:10px;--wr-tone-review:#E2A460;--wr-tone-decision:#9FB5C7;--wr-tone-awareness:#8BA893;--wr-tone-inspiration:#C2A0BE;}
.wr-root[data-palette="obsidian"]{--wr-bg:#0D0E11;--wr-scrim:rgba(2,3,5,.72);--wr-paper:#16181D;--wr-paper-soft:#16181D;--wr-wash:#20232B;--wr-ink:#EDEDEF;--wr-ink-soft:#9BA0AE;--wr-ink-mute:#7E8494;--wr-accent:#636EDB;--wr-accent-deep:#8B97FF;--wr-sage:#636EDB;--wr-moss:#8B97FF;--wr-clay:#8D98B5;--wr-clay-soft:#222632;--wr-info:#56B8A8;--wr-info-soft:#1B2C2A;--wr-gold:#D2B87F;--wr-progress:#8B97FF;--wr-track:#20232B;--wr-line:#4F5566;--wr-line-2:#4F5566;--wr-danger:#F2A89B;--dsw-alias-state-error-primary:#E08C7E;--wr-card-line:#282C36;--wr-divider:#232730;--wr-surface:#16181D;--wr-on-accent:#0D0E11;--wr-glow:#16181D;--wr-heat-0:#20232B;--wr-heat-1:#2F3654;--wr-heat-2:#424D82;--wr-heat-3:#6170BA;--wr-heat-4:#8B97FF;--wr-radius:10px;--wr-tone-review:#E0A46A;--wr-tone-decision:#8B97FF;--wr-tone-awareness:#56B8A8;--wr-tone-inspiration:#BC9CE6;}
.wr-head{flex:none;display:flex;align-items:center;gap:12px;padding:12px 26px;border-bottom:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb, var(--wr-paper) 88%, transparent);backdrop-filter:blur(10px);flex-wrap:nowrap}
.wr-brand{display:flex;flex-direction:column;gap:1px;min-width:0}
.wr-brand-title{font-size:15.5px;font-weight:700;letter-spacing:.07em;color:var(--wr-ink)}
.wr-tabs{display:flex;gap:2px;padding:4px;border-radius:999px;background:var(--wr-wash);border:1px solid transparent}
.wr-tab{appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:12.5px;padding:6px 15px;border-radius:999px;cursor:pointer;white-space:nowrap;transition:background .16s ease,color .16s ease}
.wr-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.wr-tab[data-active=true]{color:var(--wr-ink);background:var(--wr-paper-soft);font-weight:600;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 8%, transparent)}
.wr-head-right{margin-left:auto;display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 auto;flex-wrap:nowrap;justify-content:flex-end}
/* 1.3.1 head：品牌 / 导航 + 搜索 + 动作同一行；搜索跟随机漫步，flex 自适应，≤760 折行贴左 */
.wr-head-search{display:flex;align-items:center;gap:8px;flex:1 1 170px;min-width:140px;max-width:220px}
@media (max-width:1080px){.wr-head{flex-wrap:wrap;row-gap:10px}.wr-head-right{order:2;flex:1 0 100%;margin-left:0;flex-wrap:wrap;justify-content:flex-start}}
@media (max-width:760px){.wr-head-search{order:3;flex:1 0 100%;max-width:none;min-width:0}}
.wr-search{position:relative;display:flex;align-items:center;flex:1;min-width:0}
.wr-search input{box-sizing:border-box;height:32px;width:100%;max-width:none;border-radius:999px;border:0;background:var(--wr-wash);color:var(--wr-ink);font:inherit;font-size:12.5px;padding:0 28px 0 13px;outline:none;transition:background .16s ease,box-shadow .16s ease}
.wr-search input:focus{background:var(--wr-paper-soft);box-shadow:0 0 0 2px color-mix(in srgb, var(--wr-moss) 42%, transparent)}
.wr-search input::placeholder{color:var(--dsw-alias-label-secondary)}
.wr-search-clear{position:absolute;right:4px;width:20px;height:20px;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:13px;line-height:1;display:flex;align-items:center;justify-content:center}
.wr-search-clear:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.wr-btn{appearance:none;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 14px;border-radius:999px;border:0;background:var(--wr-wash);color:var(--wr-ink);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .16s ease,color .16s ease,transform .16s ease}
.wr-btn:hover{background:var(--wr-paper-soft)}
.wr-btn:disabled{opacity:.55;cursor:default}
.wr-btn-primary{background:var(--dsw-alias-brand-primary);color:var(--wr-on-accent)}
.wr-btn-primary:hover{background:var(--dsw-alias-brand-primary);filter:brightness(1.06)}
.wr-btn-ghost{background:transparent;color:var(--wr-ink-soft)}
.wr-btn-ghost:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-body{flex:1;min-height:0;overflow:auto;padding:26px 32px 64px;scrollbar-width:thin;scrollbar-color:var(--wr-line-2) transparent}
.wr-body-inner{width:100%;max-width:1180px;margin:0 auto}
.wr-card{background:var(--wr-paper-soft);border:0;border-radius:16px;padding:20px 22px;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent)}
.wr-section{margin-top:22px}
.wr-section:first-child{margin-top:0}
.wr-section-title{display:flex;align-items:baseline;gap:8px;margin:0 0 12px;font-size:13.5px;font-weight:700;letter-spacing:.03em}
.wr-section-hint{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-secondary)}
.wr-muted{color:var(--dsw-alias-label-secondary);font-size:12px}
.wr-empty{padding:36px 10px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px}
.wr-empty strong{display:block;color:var(--dsw-alias-label-primary);font-size:14px;margin-bottom:6px}
.wr-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.wr-stat{background:var(--wr-paper-soft);border:0;border-radius:16px;padding:16px 18px;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent)}
.wr-stat-label{font-size:11.5px;color:var(--dsw-alias-label-secondary);letter-spacing:.04em}
.wr-stat-value{font-size:22px;font-weight:700;margin-top:6px;font-variant-numeric:tabular-nums;line-height:1.15}
.wr-stat-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-top:6px;display:flex;gap:10px;flex-wrap:wrap}
.wr-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:10px;margin-top:14px}
.wr-kpi{background:var(--wr-wash);border:0;border-radius:14px;padding:12px 14px;min-width:0}
.wr-kpi-value{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-kpi-label{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-kpi-hint{font-size:10px;color:var(--dsw-alias-label-secondary);opacity:.75;margin-top:2px}
/* 1.3.1 总览：卡片皮肤与 kpi 数字档位（与「阅读分布 / 偏好分类」同套） */
.wr-card-dash{background:var(--wr-paper-soft);border:0;border-radius:14px;padding:18px 20px}
/* 1.3.1 总览：全部卡片无边框，用底色/留白/圆角分层；暗色下纸色与卡色同值，改用 wash 托起 */
.wr-root[data-view=overview][data-palette=espresso] .wr-card-dash,.wr-root[data-view=overview][data-palette=obsidian] .wr-card-dash{background:var(--wr-wash)}
/* 1.3.1 第四轮 R4-a：kpi 小格去边框，靠 wash 底色与留白分层；暗色下卡底即 wash，改用纸色内嵌 */
.wr-root[data-view=overview][data-palette=espresso] .wr-kpi,.wr-root[data-view=overview][data-palette=obsidian] .wr-kpi{background:var(--wr-paper)}
.wr-kpi{padding:10px 12px}
.wr-kpi-value{font-size:17px;white-space:normal;overflow:visible;text-overflow:clip;word-break:keep-all;line-height:1.25}
.wr-kpi-hint{margin-top:2px}
/* 1.3.1 书架列表：书名回到纯文字，hover 只变色 */
.wr-shelf-table .wr-link{appearance:none;border:0;background:transparent;padding:0;margin:0;color:var(--wr-ink);font:inherit;font-size:12.5px;font-weight:600;line-height:1.4;text-align:left;text-decoration:none;cursor:pointer}
.wr-shelf-table .wr-link:hover{color:var(--wr-moss);text-decoration:none}
.wr-chip-stat{font-size:11.5px;color:var(--dsw-alias-label-secondary);background:var(--wr-wash);border:0;border-radius:999px;padding:3px 9px;white-space:nowrap}
.wr-chips{display:flex;gap:6px;flex-wrap:wrap}
.wr-chip{appearance:none;border:0;background:var(--wr-wash);color:var(--wr-ink-soft);border-radius:999px;padding:4px 11px;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap;transition:all .12s}
.wr-chip:hover{color:var(--wr-ink);background:var(--wr-paper-soft)}
.wr-chip[data-active=true]{background:var(--dsw-alias-brand-primary);color:var(--wr-on-accent);font-weight:600}
.wr-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.wr-toolbar-fill{flex:1;min-width:0}
.wr-input{box-sizing:border-box;height:32px;border-radius:10px;border:0;background:var(--wr-wash);color:var(--wr-ink);font:inherit;font-size:12.5px;padding:0 11px;outline:none;transition:background .16s ease,box-shadow .16s ease}
.wr-input:focus{background:var(--wr-paper-soft);box-shadow:0 0 0 2px color-mix(in srgb, var(--wr-moss) 42%, transparent)}
.wr-select{box-sizing:border-box;appearance:none;-webkit-appearance:none;height:32px;border-radius:999px;border:0;background:var(--wr-wash) url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path d='M1 1l4 4 4-4' fill='none' stroke='%238a8f98' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>") no-repeat right 10px center/10px 6px;color:var(--wr-ink);font:inherit;font-size:12.5px;padding:0 28px 0 11px;outline:none;max-width:220px;cursor:pointer;transition:background-color .16s ease,box-shadow .16s ease}
.wr-select:hover{background-color:var(--wr-paper-soft)}
.wr-select:focus{box-shadow:0 0 0 2px color-mix(in srgb, var(--wr-moss) 42%, transparent)}
.wr-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:12px}
@media (max-width:1240px){.wr-grid{grid-template-columns:repeat(8,minmax(0,1fr))}}
@media (max-width:920px){.wr-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (max-width:640px){.wr-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.wr-book{appearance:none;border:0;background:transparent;padding:0;margin:0;text-align:left;cursor:pointer;display:flex;flex-direction:column;gap:6px;font:inherit;color:inherit;content-visibility:auto;contain-intrinsic-size:0 220px}
.wr-book-cover-wrap{position:relative;border-radius:8px;overflow:hidden;box-shadow:0 2px 6px color-mix(in srgb, var(--wr-ink) 8%, transparent);transition:transform .2s ease,box-shadow .2s ease}
.wr-book:hover .wr-book-cover-wrap{transform:translateY(-3px);box-shadow:0 6px 14px color-mix(in srgb, var(--wr-ink) 12%, transparent)}
.wr-cover{aspect-ratio:3/4;width:100%;background:var(--dsw-alias-bg-layer-2);display:block;overflow:hidden;position:relative}
.wr-cover img{width:100%;height:100%;object-fit:cover;display:block}
.wr-cover-fallback{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:700;color:var(--wr-on-accent);background:linear-gradient(150deg,var(--wr-sage),var(--wr-moss))}
.wr-cover-badges{position:absolute;left:4px;top:4px;display:flex;gap:3px;flex-wrap:wrap;max-width:calc(100% - 8px)}
.wr-seg{display:inline-flex;align-items:stretch;border:0;border-radius:999px;overflow:hidden;background:var(--wr-wash)}
.wr-seg button{appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:12.5px;padding:4px 12px;cursor:pointer;white-space:nowrap}
.wr-seg button:hover{color:var(--wr-ink)}
.wr-seg button[data-active=true]{background:var(--dsw-alias-brand-primary);color:var(--wr-on-accent);font-weight:600}
.wr-table-wrap{overflow-x:auto;border:0;border-radius:var(--wr-radius);background:var(--wr-surface);box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent)}
.wr-table{width:100%;border-collapse:collapse;font-size:13px}
.wr-table th{text-align:left;font-weight:600;font-size:12px;color:var(--wr-ink-mute);padding:9px 10px;border-bottom:1px solid var(--wr-divider);white-space:nowrap;background:var(--wr-paper-soft)}
.wr-table td{padding:8px 10px;border-bottom:1px solid var(--wr-divider);color:var(--wr-ink);vertical-align:middle}
.wr-table tbody tr:last-child td{border-bottom:0}
.wr-table tbody tr:hover{background:var(--wr-wash)}
.wr-col-cover{width:44px}
.wr-cover-sm{width:34px;border-radius:4px;overflow:hidden}
.wr-col-notes,.wr-col-thoughts,.wr-col-recent{width:1%;white-space:nowrap;font-variant-numeric:tabular-nums}
.wr-sortable{cursor:pointer;user-select:none}
.wr-sortable:hover{color:var(--wr-ink)}
.wr-sortable[aria-sort=descending]{color:var(--wr-ink)}
@media (max-width:720px){.wr-col-author,.wr-col-category,.wr-col-recent{display:none}}
.wr-badge{font-size:9px;line-height:1.5;padding:0 5px;border-radius:999px;background:color-mix(in srgb, var(--wr-ink) 62%, transparent);color:var(--wr-paper-soft);backdrop-filter:blur(3px)}
.wr-badge[data-tone=brand]{background:color-mix(in srgb, var(--wr-sage) 92%, transparent)}
.wr-book-title{font-size:11px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.wr-book-author{font-size:10px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-book-meta{display:flex;gap:4px;font-size:9.5px;color:var(--dsw-alias-label-secondary);align-items:center;flex-wrap:wrap}
.wr-progress{height:3px;border-radius:2px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.wr-progress span{display:block;height:100%;background:var(--dsw-alias-brand-primary);border-radius:2px}
.wr-hour{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;align-items:end;height:120px}
.wr-hour-col{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;height:100%}
.wr-hour-bar{width:100%;border-radius:4px 4px 0 0;background:var(--wr-sage);min-height:2px}
.wr-hour-bar[data-future=true]{background:var(--wr-track)}
.wr-hour-col:hover .wr-hour-bar,.wr-hour-bar[data-active=true]{background:var(--wr-moss)}
.wr-hour-bar[data-future=true],.wr-hour-col:hover .wr-hour-bar[data-future=true]{background:var(--wr-track)}
.wr-hour-label[data-active=true]{color:var(--wr-ink);font-weight:600}
.wr-hour-label{font-size:9px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.wr-hour-wrap{display:flex;flex-direction:column;gap:6px}
.wr-hour-peak{margin:0;font-size:11px;letter-spacing:.01em;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-hour .wr-hour-col{border-radius:4px;padding:0 1px}
.wr-hour .wr-hour-col[data-tick=true]{box-shadow:inset 1px 0 0 var(--wr-divider)}
.wr-hour .wr-hour-col:hover{background:var(--wr-wash)}
.wr-hour .wr-hour-col:hover .wr-hour-bar{background:var(--wr-moss)}
.wr-hour .wr-hour-bar{margin-bottom:2px;border-radius:3px 3px 0 0;background:color-mix(in srgb,var(--wr-sage) 60%,var(--wr-moss))}
.wr-hour .wr-hour-col[data-peak=true] .wr-hour-bar,.wr-hour .wr-hour-col[data-peak=true]:hover .wr-hour-bar{background:var(--dsw-alias-brand-primary)}
.wr-hour .wr-hour-label{font-size:10.5px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-months{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;align-items:end;height:132px}
.wr-months .wr-hour-label{font-size:10px}
.wr-heat-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.wr-yearbar{display:inline-flex;align-items:center;gap:2px;border:0;border-radius:0;padding:0;background:transparent}
.wr-yearbar button{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;padding:4px 7px;border-radius:999px;cursor:pointer}
.wr-yearbar button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.wr-yearbar button:disabled{opacity:.35;cursor:default}
.wr-yearbar strong{font-size:12.5px;font-variant-numeric:tabular-nums;padding:0 4px;min-width:42px;text-align:center}
.wr-heat-wrap{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px}
.wr-heat-days{display:grid;grid-template-rows:repeat(7,12px);gap:3px;flex:none;font-size:9.5px;color:var(--dsw-alias-label-secondary);align-items:center}
.wr-heat-months{display:grid;grid-auto-flow:column;grid-auto-columns:12px;gap:3px;font-size:9.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;margin:0 0 4px 0}
.wr-heat-months span{white-space:nowrap;overflow:visible}
.wr-heat{display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,12px);gap:3px;flex:none}
.wr-heat-cell{width:12px;height:12px;border-radius:2.5px;background:var(--wr-heat-0);transition:transform .12s ease}
.wr-heat-cell[data-on=true]:hover{transform:scale(1.3)}
.wr-heat-cell[data-future=true]{background:transparent}
.wr-heat-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}
.wr-heat-foot-stats{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.wr-banner-close{border:none;background:transparent;color:inherit;font-size:14px;line-height:1;cursor:pointer;padding:2px 4px;border-radius:6px;opacity:.55;flex:none;margin-left:auto}
.wr-banner-close:hover{opacity:1;background:var(--wr-wash)}
.wr-banner-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-heat-legend{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.wr-bars{display:flex;flex-direction:column;gap:8px}
.wr-bar-row{display:grid;grid-template-columns:104px 1fr 54px;gap:10px;align-items:center;font-size:12px}
.wr-bar-track{height:6px;border-radius:999px;background:var(--wr-track);overflow:hidden}
.wr-bar-fill{height:100%;border-radius:999px;background:var(--wr-progress)}
.wr-bar-value{text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;font-size:11.5px}
.wr-list{display:flex;flex-direction:column;gap:2px}
.wr-row{display:flex;align-items:center;gap:10px;padding:8px 8px;border-radius:8px;text-align:left;border:0;background:transparent;font:inherit;color:inherit;width:100%;cursor:default}
.wr-row[data-clickable=true]{cursor:pointer}
.wr-row[data-clickable=true]:hover{background:var(--dsw-alias-bg-layer-2)}
.wr-row-rank{width:18px;text-align:right;font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;flex:none}
.wr-row-cover{width:28px;height:38px;flex:none;border-radius:4px;overflow:hidden;background:var(--dsw-alias-bg-layer-2)}
.wr-row-main{min-width:0;flex:1}
.wr-row-title{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-row-sub{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.wr-row-tail{font-size:11.5px;color:var(--dsw-alias-label-secondary);flex:none;font-variant-numeric:tabular-nums}
.wr-ring{position:relative;display:grid;place-items:center;flex:none}
.wr-ring svg{position:absolute;inset:0}
.wr-ring-label{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.2}
.wr-ring-label strong{font-size:16px;font-variant-numeric:tabular-nums}
.wr-ring-label span{font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.wr-cols{column-count:2;column-gap:14px}
@media (min-width:900px){.wr-cols{column-count:3}}
@media (min-width:1300px){.wr-cols{column-count:4}}
.wr-quote{break-inside:avoid;margin:0 0 14px;background:var(--wr-paper-soft);border:0;border-radius:14px;padding:14px 16px;position:relative;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent);transition:box-shadow .16s ease}
.wr-quote:before{content:'“';position:absolute;left:9px;top:3px;font-size:26px;color:color-mix(in srgb, var(--wr-sage) 55%, transparent);font-family:Georgia,serif;line-height:1}
.wr-quote-text{font-size:12.8px;line-height:1.62;white-space:pre-wrap;word-break:break-word;padding-left:12px;margin:0}
.wr-quote-foot{display:flex;align-items:center;gap:10px;margin-top:9px;padding-left:12px;font-size:11px;color:var(--dsw-alias-label-secondary);min-width:0}
/* 底部三段：书名·章节（可收缩省略）/ 日期 / 书摘+复制 */
.wr-quote-src{display:flex;align-items:baseline;gap:5px;flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap}
.wr-quote-book{font-weight:600;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
.wr-quote-chapter{color:var(--wr-ink-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 100 auto}
.wr-quote-tail{margin-left:auto;flex:none;display:flex;gap:8px;align-items:center}
.wr-quote-date{color:var(--wr-ink-mute);font-variant-numeric:tabular-nums;white-space:nowrap}
.wr-cols .wr-quote .wr-quote-foot{flex-direction:column;align-items:stretch;gap:6px}
.wr-cols .wr-quote .wr-quote-src{width:100%;flex:none}
.wr-cols .wr-quote .wr-quote-tail{width:100%;margin-left:0}
.wr-cols .wr-quote .wr-quote-date{margin-right:auto}
/* 想法卡与笔记卡同一套皮肤：没有左竖线，靠间距和圆角区分，wall 与列表一致 */
.wr-thought{position:relative;break-inside:avoid;margin:0 0 14px;background:var(--wr-paper-soft);border:0;border-radius:14px;padding:15px 17px;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent);transition:box-shadow .16s ease}
.wr-cols .wr-thought{margin-bottom:20px;background:var(--wr-paper-soft);border:0;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent)}
.wr-cols .wr-thought[data-clickable=true]:hover{background:var(--wr-paper-soft);box-shadow:0 6px 16px color-mix(in srgb, var(--wr-ink) 10%, transparent)}
.wr-cols .wr-thought[data-picked=true]{box-shadow:0 0 0 2px color-mix(in srgb, var(--wr-moss) 30%, transparent),0 4px 12px color-mix(in srgb, var(--wr-ink) 8%, transparent)}
.wr-thought .wr-quote-text{font-size:13.5px;line-height:1.75;text-wrap:pretty}
/* 想法卡的阅读顺序＝DOM 顺序：书名+时间 → 正文 → 展开 → 卡底一行（同章划线 · 书摘 · 复制）→ 上下文面板。
   卡是块级元素，不靠 flex order 挪位，wall 的多列分栏也就跟着回到块级排版。 */
.wr-thought-meta{display:flex;align-items:baseline;gap:8px;margin-bottom:7px;min-width:0}
.wr-thought-abstract{margin:0 0 8px;padding:6px 10px;border-radius:6px;background:var(--wr-wash);border-left:2px solid var(--wr-line-2);font-size:12px;line-height:1.6;color:var(--wr-ink-soft);white-space:pre-wrap;word-break:break-word}
.wr-color-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--wr-sage);opacity:.85}
.wr-color-dot[data-color="1"]{background:#c97b84}
.wr-color-dot[data-color="2"]{background:#8d7fb8}
.wr-color-dot[data-color="3"]{background:#6b95b3}
.wr-open-mark{flex:0 0 auto;font:inherit;font-size:11px;font-weight:500;line-height:1;padding:5px 9px;border-radius:999px;background:var(--wr-wash);color:var(--wr-ink-soft);text-decoration:none;opacity:0;transition:opacity .14s ease,color .14s ease,background .14s ease}
.wr-quote:hover .wr-open-mark,.wr-thought:hover .wr-open-mark,.wr-quote:focus-within .wr-open-mark,.wr-thought:focus-within .wr-open-mark,.wr-open-mark:focus{opacity:1}
.wr-open-mark:hover{color:var(--wr-ink);background:color-mix(in srgb, var(--wr-moss) 16%, var(--wr-paper-soft))}
.wr-open-weread{text-decoration:none}
.wr-archive-select{max-width:170px}
.wr-export-mode{display:flex;align-items:center;gap:10px;margin:8px 0 4px}
.wr-export-conflict{margin:10px 0 0;padding:8px 11px;border-radius:8px;background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--wr-paper-soft));color:var(--wr-ink-soft);font-size:12px;line-height:1.5}
@media (hover:none){.wr-open-mark{opacity:1}}
.wr-thought-book{font-weight:600;font-size:12px;color:var(--wr-ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-thought-time{margin-left:auto;flex:none;font-size:10.5px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums;white-space:nowrap}
.wr-thought .wr-more{padding-top:8px}
.wr-thought .wr-thread-toggle{flex:none;padding:0;color:var(--wr-ink-mute)}
.wr-thought .wr-quote-foot{gap:8px;margin-top:12px;padding-top:9px;padding-left:0;border-top:1px solid var(--wr-divider)}
.wr-clamp{display:-webkit-box;-webkit-line-clamp:9;-webkit-box-orient:vertical;overflow:hidden}
.wr-more{appearance:none;border:0;background:transparent;color:var(--wr-moss);font:inherit;font-size:11.5px;line-height:1.5;padding:6px 0 0;cursor:pointer;text-align:left}
.wr-more:hover{text-decoration:underline}
.wr-thread-toggle{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.5;padding:8px 0 0;cursor:pointer}
.wr-thread-toggle:hover{color:var(--wr-ink)}
/* Chapter context opens as a small popover panel instead of a stack of quotes:
   bounded height, its own scroll area, one close button, no repeated date. */
.wr-thread-pop{display:flex;flex-direction:column;margin-top:8px;border:1px solid var(--wr-divider);border-radius:10px;background:var(--wr-surface);max-height:240px;overflow:hidden}
.wr-thread-pop-head{display:flex;align-items:center;gap:8px;flex:none;padding:7px 8px 6px 11px;border-bottom:1px solid var(--wr-divider)}
.wr-thread-pop-title{margin:0;font-size:11px;color:var(--wr-ink-mute);letter-spacing:.03em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-thread-pop-close{appearance:none;margin-left:auto;flex:none;width:20px;height:20px;border-radius:50%;border:1px solid transparent;background:transparent;color:var(--wr-ink-soft);font-size:14px;line-height:1;cursor:pointer}
.wr-thread-pop-close:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-thread-pop-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 11px 8px}
.wr-thread-item{padding:6px 0;border-top:1px dashed var(--wr-divider)}
.wr-thread-item:first-child{border-top:0;padding-top:4px}
.wr-thread-quote{margin:0;font-size:12px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-thread-chapter{display:block;margin-top:2px;font-size:10.5px;color:var(--wr-ink-mute)}
.wr-relate{margin-top:8px;opacity:0;transition:opacity .14s ease}
.wr-quote:hover .wr-relate,.wr-thought:hover .wr-relate,.wr-relate:focus-within,.wr-relate[data-open=true]{opacity:1}
@media (hover:none){.wr-relate{opacity:1}}
.wr-relate-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.wr-quote-tail .wr-relate,.wr-thought .wr-quote-tail .wr-relate{margin-top:0}
.wr-relate-go{appearance:none;border:1px solid var(--wr-line);background:var(--wr-paper-soft);color:var(--wr-ink-soft);font:inherit;font-size:11px;line-height:1;padding:5px 10px;border-radius:999px;cursor:pointer;transition:border-color .14s ease,color .14s ease,background .14s ease}
.wr-relate-go:hover{border-color:var(--wr-moss);color:var(--wr-ink);background:var(--wr-wash)}
.wr-relate-go:disabled{opacity:.45;cursor:default}
.wr-relate-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--wr-scrim)}
.wr-relate-card{position:relative;display:flex;flex-direction:column;width:min(600px,calc(100vw - 32px));max-width:600px;max-height:min(84vh,760px);padding:12px 14px;border:0;border-radius:14px;background:var(--wr-paper-soft);box-shadow:0 14px 44px color-mix(in srgb, var(--wr-ink) 20%, transparent);overflow:hidden}
/* No fixed height here on purpose: short answer → short sheet, long answer →
   the card stops at its cap and this area scrolls. */
.wr-relate-body{display:flex;flex:1 1 auto;flex-direction:column;gap:10px;min-height:0;overflow-y:auto;padding-right:2px}
.wr-relate-compose{display:flex;flex:none;flex-direction:column;gap:8px;margin-top:8px;padding-top:10px;border-top:1px solid var(--wr-line)}
.wr-relate-jump{appearance:none;flex:none;border:1px dashed var(--wr-line);background:var(--wr-paper);color:var(--wr-ink-soft);font:inherit;font-size:10.5px;line-height:1;padding:5px 9px;border-radius:999px;cursor:pointer}
.wr-relate-jump:hover{border-color:var(--wr-moss);color:var(--wr-ink)}
.wr-relate-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wr-relate-kind{font-size:10.5px;line-height:1;padding:3px 7px;border-radius:999px;background:var(--wr-wash);color:var(--wr-ink-soft)}
.wr-relate-book{font-size:12px;color:var(--wr-ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-relate-close{appearance:none;margin-left:auto;flex:none;width:22px;height:22px;border-radius:50%;border:1px solid transparent;background:transparent;color:var(--wr-ink-soft);font-size:15px;line-height:1;cursor:pointer}
.wr-relate-close:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-relate-summary{font-size:11px;color:var(--wr-ink-mute);line-height:1.5}
.wr-relate-input{flex:none;width:100%;min-width:0;font:inherit;font-size:12.5px;line-height:1.6;padding:7px 11px;min-height:34px;max-height:104px;resize:none;overflow-y:auto;border-radius:11px;border:1px solid var(--wr-line);background:var(--wr-paper);color:var(--wr-ink)}
.wr-relate-input:focus{outline:none;border-color:var(--wr-moss);box-shadow:0 0 0 3px color-mix(in srgb, var(--wr-moss) 14%, transparent)}
.wr-relate-send{appearance:none;flex:none;border:1px solid var(--wr-moss);background:var(--wr-moss);color:var(--wr-on-accent);font:inherit;font-size:11.5px;line-height:1;padding:8px 13px;border-radius:999px;cursor:pointer}
.wr-relate-send:disabled{opacity:.45;cursor:default}
.wr-relate-answer{margin:0;font-size:12.5px;line-height:1.75;color:var(--wr-ink);white-space:pre-wrap;word-break:break-word}
.wr-relate-title{margin:0;font-size:11px;color:var(--wr-ink-mute);letter-spacing:.02em}
.wr-relate-list{display:flex;flex-direction:column;gap:8px}
.wr-relate-item{border:1px solid var(--wr-line);border-radius:11px;padding:9px 11px;background:var(--wr-paper);display:flex;flex-direction:column;gap:6px}
.wr-relate-item[data-missing=true]{border-style:dashed;background:transparent}
.wr-relate-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.wr-relate-chip{appearance:none;border:1px solid var(--wr-line);background:var(--wr-paper-soft);color:var(--wr-moss);font:inherit;font-size:10.5px;line-height:1;padding:3px 7px;border-radius:999px;cursor:pointer}
.wr-relate-chip:hover{border-color:var(--wr-moss);color:var(--wr-ink)}
.wr-relate-chip[data-missing=true]{border-style:dashed;color:var(--wr-ink-mute);cursor:default}
.wr-relate-when{font-size:10.5px;color:var(--wr-ink-mute)}
.wr-relate-text{margin:0;font-size:12px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-relate-why{margin:0;font-size:11px;line-height:1.6;color:var(--wr-ink-mute)}
.wr-relate-labels{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.wr-relate-label{appearance:none;border:1px solid var(--wr-line);background:var(--wr-paper-soft);color:var(--wr-ink-soft);font:inherit;font-size:10.5px;line-height:1;padding:3px 8px;border-radius:999px;cursor:pointer}
.wr-relate-label:hover{border-color:var(--wr-sage);color:var(--wr-ink)}
.wr-relate-label[data-on=true]{border-color:var(--wr-moss);background:var(--wr-wash);color:var(--wr-moss)}
.wr-relate-label:disabled{opacity:.5;cursor:default}
.wr-relate-saved{font-size:10.5px;color:var(--wr-moss)}
.wr-relate-asks{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.wr-relate-ask{appearance:none;text-align:left;border:1px dashed var(--wr-line);background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:11.5px;line-height:1.5;padding:5px 10px;border-radius:10px;cursor:pointer}
.wr-relate-ask:hover{border-color:var(--wr-moss);color:var(--wr-ink);background:var(--wr-wash)}
.wr-relate-error{margin:0;font-size:11px;line-height:1.5;color:var(--dsw-alias-state-error)}
.wr-relate-foot{display:flex;flex:none;flex-direction:column;align-items:stretch;gap:8px;padding-top:8px}
.wr-relate-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wr-relate-spacer{flex:1 1 auto}
.wr-relate-actions .wr-relate-send{margin-right:8px}
.wr-relate-notice{margin:0;font-size:11px;line-height:1.5;color:var(--wr-ink-soft)}
.wr-relate-offline{margin:0;font-size:11.5px;line-height:1.6;color:var(--wr-ink-mute)}
.wr-line-input{flex:1;min-width:0;font:inherit;font-size:12.5px;line-height:1.6;padding:8px 12px;min-height:38px;max-height:150px;resize:none;overflow-y:auto;border-radius:12px;border:1px solid var(--wr-line);background:var(--wr-paper);color:var(--wr-ink)}
.wr-line-input:focus{outline:none;border-color:var(--wr-moss);box-shadow:0 0 0 3px color-mix(in srgb, var(--wr-moss) 14%, transparent)}
.wr-quote[data-clickable=true],.wr-thought[data-clickable=true]{cursor:pointer;transition:box-shadow .16s ease}
.wr-quote[data-clickable=true]:hover,.wr-thought[data-clickable=true]:hover{box-shadow:0 6px 16px color-mix(in srgb, var(--wr-ink) 9%, transparent)}
.wr-copy{appearance:none;border:0;background:var(--wr-wash);color:var(--wr-ink-soft);font:inherit;font-size:11px;font-weight:500;line-height:1;padding:5px 10px;border-radius:999px;cursor:pointer;flex:none;opacity:0;transition:opacity .14s ease,color .14s ease,background .14s ease}
.wr-quote:hover .wr-copy,.wr-thought:hover .wr-copy,.wr-copy:focus,.wr-copy[data-done=true]{opacity:1}
@media (hover:none){.wr-copy{opacity:1}}
.wr-copy:hover{color:var(--wr-ink);background:color-mix(in srgb, var(--wr-moss) 16%, var(--wr-paper-soft))}
.wr-copy[data-done=true]{color:var(--dsw-alias-state-success-primary)}
.wr-pager{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px;font-size:12px;flex-wrap:wrap}
.wr-pick{position:absolute;right:9px;top:9px;width:18px;height:18px;border-radius:50%;border:0;background:var(--wr-wash);color:transparent;font-size:11px;line-height:1;display:grid;place-items:center;cursor:pointer;padding:0;opacity:0;transition:opacity .12s ease,background .12s ease;z-index:2}
.wr-quote:hover .wr-pick,.wr-thought:hover .wr-pick,.wr-pick:focus-visible,.wr-pick[data-on=true]{opacity:1}
.wr-pick:hover{background:color-mix(in srgb, var(--wr-moss) 20%, var(--wr-wash))}
@media (hover:none){.wr-pick{opacity:1}}
.wr-pick[data-on=true]{background:var(--wr-moss);color:var(--wr-on-accent)}
.wr-quote[data-picked=true],.wr-thought[data-picked=true]{box-shadow:0 0 0 2px color-mix(in srgb, var(--wr-moss) 30%, transparent),0 4px 12px color-mix(in srgb, var(--wr-ink) 8%, transparent)}
.wr-mark{background:var(--wr-heat-1);color:var(--wr-ink);border-radius:3px;padding:0 2px}
.wr-export{width:min(760px,94vw);max-height:88vh;display:flex;flex-direction:column}
.wr-export-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.wr-export-opts{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0}
.wr-export-body{flex:1 1 auto;min-height:120px;max-height:46vh;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1)}
.wr-export-label{display:flex;justify-content:space-between;gap:10px;font-size:11px;color:var(--dsw-alias-label-secondary);margin-bottom:6px}
.wr-export-preview{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
.wr-stars{color:var(--wr-clay);font-size:10.5px;letter-spacing:1px}
.wr-detail-head{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}
.wr-detail-cover{width:120px;flex:none;border-radius:12px;overflow:hidden;box-shadow:0 10px 24px -12px color-mix(in srgb, var(--wr-ink) 55%, transparent)}
.wr-detail-main{flex:1;min-width:220px;display:flex;flex-direction:column;gap:8px}
.wr-detail-title{font-size:18px;font-weight:700;line-height:1.35;margin:0}
.wr-detail-author{font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.wr-modal-mask{position:fixed;inset:0;z-index:1200;background:var(--wr-scrim);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:24px}
.wr-modal{width:min(480px,100%);max-height:80vh;overflow:auto;background:var(--wr-paper-soft);border:0;border-radius:18px;box-shadow:0 30px 70px -30px color-mix(in srgb, var(--wr-ink) 60%, transparent);padding:22px}
.wr-modal h3{margin:0 0 4px;font-size:15px}
.wr-field{display:flex;flex-direction:column;gap:6px;margin-top:14px}
.wr-field label{font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.wr-field>.wr-input{width:100%}
.wr-settings-notes{margin-top:20px;font-size:11px;line-height:1.7;color:var(--wr-ink-mute);background:var(--wr-wash);border-radius:12px;padding:14px 16px}
.wr-settings-notes p{margin:0 0 4px}
.wr-settings-notes p:last-child{margin-bottom:0}
.wr-modal-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:20px}
.wr-setup{max-width:560px;margin:8vh auto 0;display:flex;flex-direction:column;gap:14px}
.wr-setup h2{margin:0;font-size:20px}
.wr-setup p{margin:0;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.wr-banner{display:flex;align-items:center;gap:10px;border-radius:10px;padding:9px 12px;font-size:12px;margin-bottom:14px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.wr-banner[data-tone=error]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.wr-banner[data-tone=run]{color:var(--dsw-alias-label-primary)}
.wr-spinner{width:11px;height:11px;border-radius:50%;border:2px solid var(--dsw-alias-brand-primary);border-top-color:transparent;animation:wrspin .8s linear infinite;flex:none;display:inline-block}
@keyframes wrspin{to{transform:rotate(360deg)}}
.wr-flex{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.wr-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.wr-kv{display:flex;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.wr-notice{font-size:11.5px;color:var(--wr-ink-mute);margin:8px 0 0}
.wr-root ::selection{background:color-mix(in srgb, var(--wr-sage) 45%, transparent);color:var(--wr-ink)}
.wr-root :focus-visible{outline:2px solid color-mix(in srgb, var(--wr-moss) 45%, transparent);outline-offset:2px}
.wr-body::-webkit-scrollbar{width:10px;height:10px}
.wr-body::-webkit-scrollbar-thumb{background:var(--wr-line-2);border-radius:999px;border:2px solid transparent;background-clip:content-box}
.wr-body::-webkit-scrollbar-track{background:transparent}
.wr-heat-legend i{width:11px;height:11px;border-radius:3px;display:inline-block}
.wr-setup{background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:18px;padding:26px 28px;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 4%, transparent)}
.wr-overlay{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;background:color-mix(in srgb, var(--wr-ink) 30%, transparent)}
.wr-overlay-card{position:relative;display:flex;flex-direction:column;width:min(660px,calc(100vw - 32px));max-height:min(720px,84vh);background:var(--wr-paper);border:1px solid var(--wr-line);border-radius:16px;box-shadow:0 18px 48px color-mix(in srgb, var(--wr-ink) 18%, transparent);overflow:hidden}
.wr-overlay-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:14px 16px 10px;border-bottom:1px solid var(--wr-line)}
.wr-overlay-head strong{font-size:13.5px;color:var(--wr-ink)}
.wr-overlay-head .wr-page-hint{flex:1 1 200px;text-align:left}
.wr-overlay-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 16px}
.wr-overlay-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 16px 14px;border-top:1px solid var(--wr-line)}
.wr-archive-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.wr-archive-group{border:1px solid var(--wr-line);border-radius:12px;padding:10px 12px;background:var(--wr-wash);min-width:0}
.wr-archive-count{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.2;color:var(--wr-ink)}
.wr-archive-label{font-size:11px;color:var(--wr-ink-soft);margin-bottom:6px}
.wr-archive-list{margin:0;padding:0 0 0 14px;font-size:11.5px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-archive-item,.wr-archive-list li{overflow-wrap:anywhere}
.wr-archive-empty{margin:0;font-size:11px;color:var(--wr-ink-mute)}
.wr-topnav{display:flex;gap:2px;padding:0;border-radius:0;background:transparent;border:0;flex-wrap:nowrap;flex:none;max-width:100%;overflow-x:auto}
.wr-topnav-tab{appearance:none;display:inline-flex;align-items:center;gap:5px;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:12.5px;font-weight:600;letter-spacing:.04em;padding:6px 14px;border-radius:999px;cursor:pointer;white-space:nowrap;transition:background .16s ease,color .16s ease}
.wr-topnav-tab:hover{color:var(--wr-ink);background:var(--wr-paper-soft)}
.wr-topnav-tab[data-active=true],.wr-topnav-tab[data-active=true]:hover{background:transparent;color:var(--wr-ink);box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary)}
.wr-topnav-count{font-size:10px;font-weight:500;font-variant-numeric:tabular-nums;opacity:.68;background:none;border-radius:0;padding:0;margin-left:1px;letter-spacing:0}
.wr-topnav-tab[data-active=true] .wr-topnav-count{background:none;opacity:.78}
.wr-subnav{flex:none;display:flex;align-items:center;gap:12px;padding:9px 26px;border-bottom:1px solid var(--wr-line);background:color-mix(in srgb, var(--wr-paper) 72%, transparent);flex-wrap:wrap}
.wr-subnav-hint{font-size:11.5px;color:var(--wr-ink-mute);margin-left:auto;letter-spacing:.02em}
.wr-page-head{display:flex;align-items:baseline;gap:6px 14px;flex-wrap:wrap;margin:0 0 16px;min-width:0}
.wr-page-title{margin:0;font-size:19px;line-height:1.3;font-weight:700;letter-spacing:.01em;color:var(--wr-ink)}
.wr-page-hint{flex:1 1 240px;min-width:0;font-size:12px;line-height:1.65;color:var(--wr-ink-mute);text-align:right;white-space:normal;overflow-wrap:anywhere}
.wr-page-count{flex:none;font-size:10px;font-weight:500;font-variant-numeric:tabular-nums;letter-spacing:0;color:var(--wr-ink-soft);background:var(--wr-wash);border:0;border-radius:999px;padding:1px 7px;align-self:center;opacity:.92}
@media (max-width:820px){.wr-topnav{gap:1px;padding:2px}.wr-topnav-tab{padding:6px 10px;font-size:12px;letter-spacing:.02em}.wr-topnav-count{display:none}}
@media (max-width:640px){.wr-topnav-tab{padding:6px 9px;font-size:12px}.wr-topnav-count{display:none}}
@media (max-width:640px){.wr-cols{column-count:1}.wr-quote-foot{flex-wrap:wrap;row-gap:6px}.wr-quote-tail{margin-left:0;flex-wrap:wrap;justify-content:flex-end;width:100%}}
.wr-chain{margin-top:18px;background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:16px;padding:14px 16px}
.wr-chain-head{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;margin-bottom:10px}
.wr-chain-head strong{font-size:13px}
.wr-chain-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
@media (max-width:920px){.wr-chain-row{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:520px){.wr-chain-row{grid-template-columns:repeat(2,minmax(0,1fr))}}
.wr-chain-step{appearance:none;text-align:left;font:inherit;cursor:pointer;border:1px solid var(--wr-line);background:var(--wr-wash);border-radius:12px;padding:9px 11px;display:flex;flex-direction:column;gap:3px;min-width:0;transition:border-color .14s ease,background .14s ease}
.wr-chain-step:hover{border-color:var(--wr-sage);background:var(--wr-paper-soft)}
.wr-chain-step[data-empty=true] .wr-chain-count{color:var(--wr-ink-mute)}
.wr-chain-count{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}
.wr-chain-label{font-size:11px;color:var(--wr-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-degraded{font-size:10.5px;line-height:1.4;padding:2px 7px;border-radius:999px;background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, var(--wr-paper-soft));color:var(--dsw-alias-state-warn-primary);border:1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent);white-space:nowrap}
.wr-srcs{display:inline-flex;flex-wrap:wrap;gap:4px;min-width:0;max-width:100%}
.wr-src{font-size:10.5px;line-height:1.5;padding:2px 7px;border-radius:999px;background:var(--wr-wash);color:var(--wr-ink-soft);border:1px solid var(--wr-line);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-family:inherit}
.wr-src[data-missing=true]{border-style:dashed;color:var(--wr-ink-mute)}
button.wr-src{cursor:pointer}
button.wr-src:not(:disabled):hover{border-color:var(--wr-sage);color:var(--wr-moss)}
.wr-src[data-kind=thought]{border-color:var(--wr-sage)}
.wr-src[data-kind=response]{border-color:color-mix(in srgb, var(--wr-moss) 40%, transparent)}
.wr-src[data-kind=material]{border-color:color-mix(in srgb, var(--wr-clay) 40%, transparent)}
.wr-src-empty{color:var(--wr-ink-mute);border-style:dashed;background:transparent}
.wr-item{background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:14px;padding:13px 15px;display:flex;flex-direction:column;gap:7px;min-width:0}
.wr-item-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.wr-item-text{margin:0;font-size:13px;line-height:1.7;white-space:pre-wrap;word-break:break-word}
.wr-item-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--wr-ink-mute);min-width:0}
.wr-tag{font-size:10px;line-height:1.6;padding:1px 7px;border-radius:999px;background:var(--wr-wash);color:var(--wr-ink-soft);border:1px solid var(--wr-line);white-space:nowrap;flex:none}
.wr-tag[data-tone=ai]{background:color-mix(in srgb, var(--wr-moss) 12%, var(--wr-paper-soft));color:var(--wr-moss);border-color:color-mix(in srgb, var(--wr-moss) 32%, transparent)}
.wr-tag[data-tone=ok]{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb, var(--dsw-alias-state-success-primary) 32%, transparent)}
.wr-tag[data-tone=changed]{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent)}
.wr-tag[data-tone=missing]{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, transparent)}
.wr-stack{display:flex;flex-direction:column;gap:10px}
.wr-form{display:flex;flex-direction:column;gap:8px;background:var(--wr-surface);border:1px solid var(--wr-line);border-radius:14px;padding:13px 15px;margin-bottom:12px}
.wr-form-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.wr-form-row .wr-input{flex:1;min-width:180px}
.wr-picklist{display:flex;flex-direction:column;gap:2px;max-height:228px;overflow-y:auto;border:1px solid var(--wr-line);border-radius:10px;padding:4px}
.wr-pickrow{display:grid;grid-template-columns:14px auto minmax(0,1fr);align-items:center;gap:8px;padding:6px 8px;min-height:38px;border-radius:8px;font-size:12px;line-height:1.4;color:var(--wr-ink-soft);cursor:pointer;text-align:left;border:0;background:transparent;font:inherit;width:100%}
.wr-pickrow:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-pickrow[data-on=true]{background:var(--wr-wash);color:var(--wr-ink)}
.wr-pickrow:focus-visible{outline:2px solid var(--wr-moss);outline-offset:-1px}
.wr-pickrow-mark{width:14px;height:14px;border-radius:4px;border:1px solid var(--wr-line-2);display:grid;place-items:center;font-size:9px;line-height:1;color:transparent}
.wr-pickrow[data-on=true] .wr-pickrow-mark{background:var(--wr-moss);border-color:var(--wr-moss);color:var(--wr-on-accent)}
.wr-pickrow .wr-tag{flex:none;font-size:10.5px;padding:1px 5px}
.wr-pickrow-main{display:flex;flex-direction:column;gap:1px;min-width:0}
.wr-pickrow-where{font-size:11px;line-height:1.4;color:var(--wr-ink-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-pickrow-text{font-size:12.5px;line-height:1.45;color:var(--wr-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-pickrow[data-on=true] .wr-pickrow-text{color:var(--wr-ink)}
.wr-tl{display:flex;flex-direction:column;gap:22px}
.wr-tl-month{display:flex;align-items:baseline;gap:8px;margin-bottom:10px;font-size:12px;font-weight:700;letter-spacing:.03em;color:var(--wr-ink)}
.wr-tl-month-count{font-weight:400;font-size:11.5px;color:var(--wr-ink-mute)}
.wr-tl-items{display:flex;flex-direction:column;gap:4px;border-left:2px solid var(--wr-line);padding-left:16px}
.wr-tl-item{display:flex;flex-direction:column;gap:3px;align-items:stretch;position:relative;min-width:0;width:100%;margin:0;background:none;border:0;border-radius:8px;padding:8px 10px 8px 0;font:inherit;color:inherit;text-align:left;cursor:pointer}
.wr-tl-item:hover{background:var(--wr-wash)}
.wr-tl-item:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
.wr-tl-item:before{content:'';position:absolute;left:-21px;top:14px;width:7px;height:7px;border-radius:50%;background:var(--wr-sage)}
.wr-tl-meta{display:flex;align-items:baseline;gap:8px;font-size:12px;line-height:1.4;color:var(--wr-ink-soft)}
.wr-tl-time{font-variant-numeric:tabular-nums;color:var(--wr-ink-mute)}
.wr-tl-action{color:var(--wr-ink-soft)}
.wr-tl-body{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14.5px;line-height:1.6;color:var(--wr-ink);word-break:break-word}
.wr-tl-where{display:block;font-size:12px;line-height:1.4;color:var(--wr-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-draft{display:flex;flex-direction:column;gap:8px}
.wr-paragraph{display:flex;gap:10px;align-items:flex-start;background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:12px;padding:11px 13px}
.wr-paragraph-index{flex:none;font-size:11px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums;padding-top:2px;width:46px}
.wr-paragraph-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:6px}
.wr-item-text[data-editable=true]{cursor:text;border-radius:6px;padding:2px 4px;margin:-2px -4px;transition:background .12s ease}
.wr-item-text[data-editable=true]:hover{background:var(--wr-wash)}
.wr-paragraph-input{min-height:64px}
.wr-paragraph-sources{display:contents}
.wr-paragraph-sources > .wr-picklist{flex:1 0 100%;background:var(--wr-wash);border:1px solid var(--wr-line);border-radius:10px;padding:8px 10px;margin-top:2px}
.wr-ai{flex:0 0 auto;min-width:0}
.wr-ai[data-open=true]{flex:1 0 100%;display:flex;flex-direction:column;gap:8px;background:var(--wr-wash);border:1px solid var(--wr-line);border-radius:10px;padding:10px 12px;margin-top:2px}
.wr-ai-hint{font-size:11px;color:var(--wr-ink-mute);min-width:0}
.wr-ai-draft{margin:0;white-space:pre-wrap;font-size:13px;line-height:1.7;color:var(--wr-ink)}
.wr-ai-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wr-ai-running{font-size:12px;color:var(--wr-ink-soft)}
.wr-draft-export{background:var(--wr-surface);border:1px solid var(--wr-line);border-radius:12px;padding:10px 12px;max-height:260px;overflow:auto;margin-top:10px}
/* 初稿页：整篇删除收进「⋯」菜单，默认折叠，避免和「加这一段」挤在同一排误点。 */
.wr-draft-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wr-draft-head-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;flex:1}
.wr-draft-title{color:var(--wr-ink);font-weight:700}
.wr-draft-meta{font-size:11.5px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-menu{position:relative;display:inline-flex;flex:none}
.wr-menu-btn{min-width:64px;height:32px;padding:0 10px;font-size:14px;line-height:1}
.wr-menu-panel{position:absolute;right:0;top:calc(100% + 6px);z-index:10;min-width:210px;display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--wr-line);border-radius:10px;background:var(--wr-paper-soft);box-shadow:0 10px 26px color-mix(in srgb, var(--wr-ink) 16%, transparent)}
.wr-menu-danger{appearance:none;display:flex;align-items:center;min-height:44px;text-align:left;font:inherit;font-size:11.5px;line-height:1.5;padding:6px 9px;border-radius:8px;border:1px dashed var(--wr-clay);background:transparent;color:var(--wr-clay);cursor:pointer}
.wr-menu-danger[data-armed=true]{border-style:solid;background:color-mix(in srgb, var(--wr-clay) 14%, transparent);font-weight:600}
.wr-menu-cancel{appearance:none;text-align:left;font:inherit;font-size:11px;padding:4px 9px;border:0;background:transparent;color:var(--wr-ink-soft);cursor:pointer}
/* 次级按钮：比主操作小一号、浅底，用在浮层底部这类「顺手一下」的动作上。 */
.wr-btn-quiet{appearance:none;display:inline-flex;align-items:center;gap:5px;height:26px;font:inherit;font-size:11.5px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:var(--wr-ink-soft);cursor:pointer;transition:background .14s ease,color .14s ease}
.wr-btn-quiet:hover{color:var(--wr-ink);background:var(--wr-wash)}
.wr-draft-preview{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.wr-draft-preview .wr-draft-export{margin-top:0}
.wr-empty-next{margin:6px auto 12px;max-width:440px;font-size:12px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-notice-line{font-size:11.5px;color:var(--wr-ink-soft);margin:0 0 10px}
.wr-adopt-error{font-size:10.5px;color:var(--dsw-alias-state-error-primary);width:100%}
.wr-btn[data-active=true]{background:color-mix(in srgb, var(--wr-moss) 14%, var(--wr-wash));color:var(--wr-moss);font-weight:600}
.wr-modal-body{display:flex;flex-direction:column;gap:10px;padding:4px 1px 8px;min-height:0;overflow:auto}
.wr-threads{margin:18px 0 0;padding:14px 16px;border:1px solid var(--wr-card-line);border-radius:var(--wr-radius);background:var(--wr-paper-soft)}
.wr-threads-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.wr-threads-head strong{font-size:13.5px;color:var(--wr-ink)}
.wr-threads-coverage{font-size:11.5px;color:var(--wr-ink-soft)}
.wr-threads-meta{margin:6px 0 0;font-size:11px;color:var(--wr-ink-mute);display:flex;gap:10px;flex-wrap:wrap}
.wr-threads-stale{color:var(--wr-clay)}
.wr-threads-gate{margin:10px 0 0;font-size:12.5px;color:var(--wr-ink-soft);line-height:1.8}
.wr-threads-loading{display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:12px;color:var(--wr-ink-soft)}
.wr-threads-error{margin:10px 0 0;font-size:12px;color:var(--dsw-alias-state-error-primary);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.wr-threads-notice{margin:8px 0 0;font-size:11.5px;color:var(--wr-moss)}
.wr-thread{display:flex;gap:10px;margin:12px 0 0;padding:10px 0 0;border-top:1px solid var(--wr-divider)}
.wr-thread-index{flex:none;width:20px;font-size:11px;color:var(--wr-ink-mute);padding-top:3px}
.wr-thread-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:6px}
.wr-thread-title{margin:0;font-size:13.5px;font-weight:600;color:var(--wr-ink);line-height:1.5}
.wr-thread-why{margin:0;font-size:12.5px;color:var(--wr-ink-soft);line-height:1.7}
.wr-thread-evidence{display:flex;flex-direction:column;gap:4px}
.wr-thread-record{appearance:none;text-align:left;background:none;border:1px solid var(--wr-line);border-radius:8px;padding:5px 8px;font:inherit;font-size:11.5px;color:var(--wr-ink-soft);cursor:pointer;line-height:1.6}
.wr-thread-record:hover{background:var(--wr-wash)}
.wr-thread-chapter{color:var(--wr-ink-mute)}
.wr-thread-link{margin:0;font-size:11.5px;color:var(--wr-moss);line-height:1.7}
.wr-thread-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px}
.wr-thread-suggest{margin:12px 0 0;padding-top:10px;border-top:1px dashed var(--wr-line-2)}
.wr-thread-suggest-title{margin:0 0 6px;font-size:11.5px;color:var(--wr-ink-mute)}
.wr-thread-suggest-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--wr-ink-soft);margin:0 0 6px}
.wr-threads-gaps{margin:12px 0 0;padding-top:10px;border-top:1px solid var(--wr-divider);font-size:11.5px;color:var(--wr-ink-mute);line-height:1.8}
.wr-threads-more{margin:10px 0 0}
/* 1.3.0 insights-walk — AI 洞察：六分类页签 + 三列卡片 ---- */
.wr-ins-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:2px 0 12px}
.wr-ins-tabs{display:flex;align-items:center;gap:2px;flex-wrap:wrap;flex:1 1 auto;min-width:0;border-bottom:1px solid var(--wr-line)}
.wr-ins-tab{position:relative;appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:12px;font-weight:500;padding:6px 10px 9px;border-radius:8px 8px 0 0;cursor:pointer;white-space:nowrap;transition:color .14s ease,background .14s ease}
.wr-ins-tab:hover{color:var(--wr-ink);background:var(--wr-wash)}
.wr-ins-tab:focus-visible{outline:2px solid var(--wr-moss);outline-offset:-2px}
.wr-ins-tab[data-active=true]{color:var(--wr-ink);font-weight:700}
.wr-ins-tab[data-active=true]:after{content:'';position:absolute;left:20%;right:20%;bottom:-1px;height:2px;border-radius:2px;background:var(--wr-moss)}
.wr-ins-tab-count{margin-left:4px;font-size:10px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-ins-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}
.wr-ins-card{position:relative;display:flex;flex-direction:column;gap:9px;min-width:0;appearance:none;text-align:left;font:inherit;color:var(--wr-ink);cursor:pointer;border:0;border-radius:16px;padding:15px 17px 16px;background:linear-gradient(180deg,color-mix(in srgb,var(--wr-tone) 9%,var(--wr-paper-soft)) 0%,var(--wr-paper-soft) 88%);box-shadow:0 1px 2px color-mix(in srgb,var(--wr-ink) 5%,transparent);transition:transform .15s ease,box-shadow .15s ease}
.wr-ins-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px color-mix(in srgb,var(--wr-ink) 9%,transparent)}
.wr-ins-card:focus-visible{outline:2px solid var(--wr-moss);outline-offset:2px}
.wr-ins-card[data-theme=review]{--wr-tone:var(--wr-tone-review)}
.wr-ins-card[data-theme=decision]{--wr-tone:var(--wr-tone-decision)}
.wr-ins-card[data-theme=awareness]{--wr-tone:var(--wr-tone-awareness)}
.wr-ins-card[data-theme=inspiration]{--wr-tone:var(--wr-tone-inspiration)}
.wr-ins-card[data-theme=mine]{--wr-tone:var(--wr-moss)}
.wr-ins-card[data-theme=featured]{--wr-tone:var(--wr-moss)}
.wr-ins-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.wr-ins-icon{display:grid;place-items:center;width:28px;height:28px;flex:none;border-radius:8px;background:color-mix(in srgb,var(--wr-tone) 12%,transparent);color:var(--wr-tone)}
.wr-ins-icon svg{width:16px;height:16px;display:block}
.wr-ins-more{appearance:none;border:0;background:transparent;color:var(--wr-ink-mute);font:inherit;font-size:12px;line-height:1;letter-spacing:.5px;padding:2px 5px;border-radius:6px;cursor:pointer}
.wr-ins-more:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-ins-more:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
.wr-ins-title{display:flex;align-items:center;gap:6px;margin:0;font-size:14px;line-height:1.35;font-weight:600;color:var(--wr-ink);min-width:0}
.wr-ins-title > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-ins-new{flex:none;font-size:9px;font-weight:700;letter-spacing:.06em;line-height:1.6;padding:0 5px;border-radius:999px;background:var(--dsw-alias-state-error-primary);color:var(--wr-paper-soft)}
.wr-ins-desc{margin:0;font-size:12.5px;line-height:1.6;color:var(--wr-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-ins-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:2px;font-size:10.5px;color:var(--wr-ink-mute)}
.wr-ins-del{appearance:none;flex:none;display:inline-flex;align-items:center;gap:3px;border:0;background:var(--wr-wash);color:var(--wr-ink-mute);font:inherit;font-size:10px;line-height:1.5;padding:2px 7px;border-radius:999px;cursor:pointer}
.wr-ins-del svg{width:11px;height:11px;display:block}
.wr-ins-del:hover{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent)}
.wr-ins-del:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
.wr-ins-groups{display:flex;flex-direction:column;gap:18px}
.wr-ins-group{min-width:0}
.wr-ins-group-title{margin:0 0 9px;font-size:11.5px;font-weight:600;letter-spacing:.02em;color:var(--wr-ink-soft)}
/* 加载态只有一行字：不用骨架、不用转圈、不用图标 */
.wr-ins-quiet{margin:14px 2px;font-size:11.5px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-walk-quiet{margin:26px 2px;font-size:12px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-ins-note{display:flex;align-items:flex-start;gap:8px;margin:0 0 12px;padding:9px 12px;border-radius:12px;border:0;background:var(--wr-wash);font-size:11.5px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-ins-note[data-tone=warn]{background:color-mix(in srgb,var(--wr-gold) 10%,var(--wr-paper-soft))}
.wr-ins-note[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,var(--wr-paper-soft))}
.wr-ins-note strong{color:var(--wr-ink);font-weight:600}
.wr-ins-note-body{min-width:0}
.wr-ins-note-body p{margin:2px 0 0}
.wr-ins-note .wr-btn{height:24px;font-size:10.5px;padding:0 10px;flex:none}

/* ---- 结果面板 ---- */
.wr-ins-panel{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:20px;background:color-mix(in srgb,var(--wr-ink) 32%,transparent);backdrop-filter:blur(3px)}
.wr-ins-sheet{display:flex;flex-direction:column;width:min(780px,calc(100vw - 32px));max-height:min(780px,86vh);background:var(--wr-paper);border:0;border-radius:16px;box-shadow:0 22px 54px color-mix(in srgb,var(--wr-ink) 24%,transparent);overflow:hidden}
.wr-ins-sheet-head{display:flex;align-items:flex-start;gap:10px;padding:14px 18px 11px;border-bottom:1px solid var(--wr-line)}
.wr-ins-sheet-head .wr-ins-icon{width:30px;height:30px;border-radius:9px}
.wr-ins-sheet-titles{flex:1 1 auto;min-width:0}
.wr-ins-sheet-titles h3{margin:0;font-size:15px;line-height:1.35}
.wr-ins-sheet-sub{margin-top:2px;font-size:11.5px;line-height:1.5;color:var(--wr-ink-soft)}
.wr-ins-x{appearance:none;flex:none;border:0;background:var(--wr-wash);color:var(--wr-ink-soft);width:26px;height:26px;border-radius:50%;cursor:pointer;display:grid;place-items:center;padding:0}
.wr-ins-x:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-ins-x svg{width:13px;height:13px}
.wr-ins-scope{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 18px;border-bottom:1px solid var(--wr-divider);background:var(--wr-wash)}
.wr-ins-scope label{font-size:11.5px;color:var(--wr-ink-soft)}
.wr-ins-scope .wr-select{height:28px;font-size:11.5px;max-width:260px;background-color:var(--wr-paper-soft)}
.wr-ins-scope-sp{flex:1 1 auto}
.wr-ins-scope-count{font-size:10.5px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-ins-picker{position:relative;display:flex;align-items:center;gap:8px;min-width:220px}
.wr-ins-picker .wr-input{width:220px;height:28px;font-size:11.5px;background:var(--wr-paper-soft)}
.wr-ins-picker-current{font-size:11px;color:var(--wr-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px}
.wr-ins-picker-list{position:absolute;top:calc(100% + 6px);left:0;z-index:9;width:320px;max-height:230px;overflow:auto;margin:0;padding:6px;list-style:none;background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:12px;box-shadow:0 10px 26px color-mix(in srgb,var(--wr-ink) 18%,transparent)}
.wr-ins-picker-list li{padding:7px 9px;border-radius:8px;font-size:12px;line-height:1.5;color:var(--wr-ink);cursor:pointer}
.wr-ins-picker-list li[data-active=true]{background:var(--wr-wash)}
.wr-ins-picker-list li[aria-selected=true]{color:var(--wr-moss);font-weight:600}
.wr-ins-picker-empty{color:var(--wr-ink-soft);font-size:11.5px;cursor:default}
.wr-ins-start{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:2px 0 14px}
.wr-ins-start-hint{margin:0;font-size:12px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-ins-progress{display:flex;flex-direction:column;gap:4px}
.wr-ins-progress-line{margin:8px 0 0;font-size:12px;line-height:1.6;color:var(--wr-ink)}
.wr-ins-progress-line.wr-ins-progress-draft{margin:10px 0 0;font-size:11.5px;color:var(--wr-ink-soft)}
.wr-ins-progress-sub{margin:0;font-size:11px;line-height:1.6;color:var(--wr-ink-mute)}
.wr-ins-cache-note{display:flex;flex-direction:column;gap:2px;margin:0 0 12px;padding:8px 12px;border-radius:10px;background:var(--wr-wash);border:1px solid var(--wr-card-line)}
.wr-ins-cache-note-main{font-size:11.5px;line-height:1.6;color:var(--wr-ink)}
.wr-ins-cache-note-sub{font-size:11px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-ins-note-actions{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.wr-walk-detail{display:flex;flex-direction:column;gap:14px}
.wr-walk-detail h4{margin:0 0 6px;font-size:11px;letter-spacing:.04em;color:var(--wr-ink-soft)}
.wr-walk-detail-seed{padding:2px 0 2px 12px;border-left:3px solid var(--wr-moss)}
.wr-walk-detail-book{margin:0;font-size:13px;font-weight:600;color:var(--wr-ink)}
.wr-walk-detail-text{margin:4px 0 0;font-size:13px;line-height:1.8;color:var(--wr-ink)}
.wr-walk-detail-why{margin:4px 0 0;font-size:12px;line-height:1.7;color:var(--wr-ink-soft)}
.wr-walk-detail-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.wr-walk-detail-item{padding:10px 12px;border:1px solid var(--wr-card-line);border-radius:10px;background:var(--wr-paper-soft)}
.wr-walk-detail-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:4px}
.wr-walk-detail-head strong{font-size:12px;color:var(--wr-moss)}
.wr-walk-detail-head span{font-size:12.5px;font-weight:600;color:var(--wr-ink)}
.wr-walk-detail-item .wr-btn{margin-top:6px}
.wr-walk-detail-empty{margin:0;font-size:12.5px;color:var(--wr-ink-soft)}
.wr-ins-sheet-body{flex:1 1 auto;min-height:180px;overflow-y:auto;padding:14px 18px 18px;scrollbar-width:thin;scrollbar-color:var(--wr-line-2) transparent}
.wr-ins-answer{font-size:13px;line-height:1.85;color:var(--wr-ink);word-break:break-word}
.wr-ins-answer p{margin:0 0 10px}
.wr-ins-answer h4{margin:14px 0 6px;font-size:13px;font-weight:700;color:var(--wr-ink)}
.wr-ins-answer h4:first-child{margin-top:0}
.wr-ins-answer ul,.wr-ins-answer ol{margin:0 0 10px;padding-left:19px}
.wr-ins-answer li{margin:3px 0}
.wr-ins-answer strong{font-weight:700}
.wr-ins-answer em{font-style:italic;color:var(--wr-ink-soft)}
.wr-ins-answer code{padding:1px 4px;border-radius:4px;background:var(--wr-wash);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}
.wr-ins-ref{appearance:none;border:0;border-bottom:1px dashed color-mix(in srgb,var(--wr-moss) 55%,transparent);border-radius:3px 3px 0 0;background:color-mix(in srgb,var(--wr-moss) 8%,transparent);color:var(--wr-moss);font:inherit;font-size:11.5px;line-height:1.5;padding:0 3px;margin:0 1px;cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:baseline}
.wr-ins-ref:hover{background:color-mix(in srgb,var(--wr-moss) 18%,transparent)}
.wr-ins-ref:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
.wr-ins-ref[data-unknown=true]{cursor:help;color:var(--wr-ink-mute);background:var(--wr-wash);border-bottom-style:dotted;text-decoration:none}
/* 结果面板的「引用」清单：每条都能点回原文 */
.wr-ins-cites{margin:14px 0 0;padding-top:11px;border-top:1px solid var(--wr-divider)}
.wr-ins-cites h4{margin:0 0 7px;font-size:11px;font-weight:600;letter-spacing:.02em;color:var(--wr-ink-soft)}
.wr-ins-cites ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.wr-ins-cite{display:flex;align-items:center;gap:6px;max-width:100%;appearance:none;border:1px solid var(--wr-line);background:var(--wr-paper-soft);color:var(--wr-ink-soft);font:inherit;font-size:11px;line-height:1.5;padding:3px 8px;border-radius:7px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wr-ins-cite svg{width:11px;height:11px;flex:none;transform:rotate(180deg)}
button.wr-ins-cite{cursor:pointer}
button.wr-ins-cite:hover{border-color:var(--wr-line-2);background:var(--wr-wash);color:var(--wr-ink)}
button.wr-ins-cite:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
.wr-ins-cite[data-invalid=true]{color:var(--wr-ink-mute);border-style:dashed}
.wr-ins-sheet-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 18px 13px;border-top:1px solid var(--wr-line);background:var(--wr-paper-soft)}
.wr-ins-foot-sp{flex:1 1 auto}
.wr-ins-foot-note{font-size:10.5px;color:var(--wr-ink-mute);min-width:0}

/* ---- 随机漫步：图谱 + 线索卡 ---- */
.wr-walk-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:2px 0 12px}
.wr-walk-bar-sp{flex:1 1 auto}
.wr-walk-stamp{font-size:10.5px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-walk-layout{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:16px;align-items:stretch}
.wr-walk-graph{display:flex;flex-direction:column;align-self:flex-start;background:var(--wr-paper-soft);border:0;border-radius:16px;padding:12px 14px 8px;min-width:0;box-shadow:0 1px 2px color-mix(in srgb, var(--wr-ink) 5%, transparent)}
.wr-walk-graph-body{flex:1;display:flex;align-items:center;justify-content:center;min-height:260px}
.wr-walk-graph-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin:0 2px 8px;flex-wrap:wrap}
.wr-walk-graph-title{display:flex;align-items:baseline;gap:8px;min-width:0}
.wr-walk-graph-head strong{font-size:12.5px}
.wr-walk-graph-title span{font-size:10.5px;color:var(--wr-ink-mute)}
.wr-walk-legend{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:3px 10px;max-width:64%;font-size:10px;line-height:1.5;color:var(--wr-ink-mute)}
.wr-walk-legend-item{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.wr-walk-legend-line{width:15px;height:0;border-top:1.6px solid color-mix(in srgb,var(--wr-moss) 58%,transparent);border-radius:2px}
.wr-walk-legend-line[data-dash=true]{border-top-color:color-mix(in srgb,var(--wr-sage) 85%,transparent);border-top-style:dashed;opacity:.85}
.wr-walk-svg{display:block;width:100%;max-width:594px;margin:0 auto;height:auto;border-radius:14px;background:color-mix(in srgb,var(--wr-wash) 45%,var(--wr-surface))}
.wr-walk-graph-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;min-width:0}
.wr-walk-imgbtn{font-size:10.5px;line-height:1.4;padding:0 11px;height:26px}
/* 图谱：左侧起点、右侧一列胶囊；胶囊里是书名片段，下面常驻完整书名 */
.wr-walk-edge{fill:none;stroke:color-mix(in srgb,var(--wr-moss) 52%,transparent);stroke-width:1.7;stroke-linecap:round;opacity:.85}
.wr-walk-edge[data-dash=true]{stroke:color-mix(in srgb,var(--wr-sage) 85%,transparent);stroke-dasharray:4 5;opacity:.8}
.wr-walk-node{cursor:pointer}
.wr-walk-node-pill{fill:var(--wr-paper-soft);stroke:color-mix(in srgb,var(--wr-moss) 42%,transparent);stroke-width:1.3;transition:stroke .14s ease,fill .14s ease}
.wr-walk-node:hover .wr-walk-node-pill{stroke:var(--wr-moss);fill:color-mix(in srgb,var(--wr-moss) 10%,var(--wr-paper-soft))}
.wr-walk-node:focus{outline:none}
.wr-walk-node:focus-visible .wr-walk-node-pill{stroke:var(--wr-moss);stroke-width:2}
.wr-walk-node-char{font-size:13px;font-weight:600;fill:var(--wr-ink);pointer-events:none}
.wr-walk-node-char[data-len="5"],.wr-walk-node-char[data-len="6"],.wr-walk-node-char[data-len="7"],.wr-walk-node-char[data-len="8"]{font-size:12px}
.wr-walk-node-char[data-lines="2"]{font-size:10.5px}
.wr-walk-node-char2{font-size:10.5px;font-weight:600;fill:var(--wr-ink);pointer-events:none}
.wr-walk-node-name{font-size:10.5px;fill:var(--wr-ink-soft);pointer-events:none}
.wr-walk-hub-halo{fill:color-mix(in srgb,var(--wr-moss) 14%,transparent)}
.wr-walk-hub-ring{fill:none;stroke:color-mix(in srgb,var(--wr-on-accent) 32%,transparent);stroke-width:1;stroke-dasharray:2 3;pointer-events:none}
.wr-walk-hub-group .wr-walk-hub-char[data-len="1"]{font-size:18px}
.wr-walk-hub-group .wr-walk-hub-char[data-len="2"]{font-size:15px}
.wr-walk-hub-group .wr-walk-hub-char[data-len="3"]{font-size:13px}
.wr-walk-hub-group .wr-walk-hub-char2{font-size:13px}
.wr-walk-node-rel{font-size:9.5px;font-weight:500;letter-spacing:.02em;fill:var(--wr-ink-mute);pointer-events:none}
.wr-root[data-palette=espresso] .wr-walk-node-name,.wr-root[data-palette=espresso] .wr-walk-node-rel,.wr-root[data-palette=espresso] .wr-walk-hub-name,.wr-root[data-palette=obsidian] .wr-walk-node-name,.wr-root[data-palette=obsidian] .wr-walk-node-rel,.wr-root[data-palette=obsidian] .wr-walk-hub-name{fill:var(--wr-ink);opacity:.95}
.wr-root[data-palette=espresso] .wr-walk-legend,.wr-root[data-palette=obsidian] .wr-walk-legend{color:var(--wr-ink);opacity:.9;font-size:10.5px}
.wr-walk-hub{fill:var(--wr-moss)}
.wr-walk-hub-char{font-size:14px;font-weight:700;fill:var(--wr-on-accent);pointer-events:none}
.wr-walk-hub-name{font-size:11px;font-weight:500;fill:var(--wr-ink-soft);pointer-events:none}
.wr-walk-clues{display:flex;flex-direction:column;gap:12px;min-width:0}
.wr-clue{background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:14px;padding:12px 15px 13px;min-width:0}
.wr-clue[data-seed=true]{border-color:color-mix(in srgb,var(--wr-moss) 48%,transparent);box-shadow:0 0 0 2px color-mix(in srgb,var(--wr-moss) 12%,transparent)}
.wr-clue-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.wr-clue-rel{font-size:10px;font-weight:700;letter-spacing:.02em;padding:2px 7px;border-radius:999px;background:color-mix(in srgb,var(--wr-moss) 12%,transparent);color:var(--wr-moss);border:1px solid color-mix(in srgb,var(--wr-moss) 28%,transparent);white-space:nowrap}
.wr-clue-kind{font-size:10px;color:var(--wr-ink-mute);white-space:nowrap}
.wr-clue-text{margin:0;font-size:12.8px;line-height:1.72;color:var(--wr-ink);white-space:pre-wrap;word-break:break-word;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
.wr-clue-text[data-open=true]{-webkit-line-clamp:unset;display:block}
.wr-clue-thought{margin:8px 0 0;padding-left:9px;border-left:2px solid color-mix(in srgb,var(--wr-sage) 65%,transparent);font-size:11.8px;line-height:1.7;color:var(--wr-ink-soft);white-space:pre-wrap;word-break:break-word;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.wr-clue-why{margin:8px 0 0;font-size:11px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-clue-why b{font-weight:600;color:var(--wr-ink)}
.wr-clue-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:9px}
/* 出处整块占满一行：书名两行后省略，章节与日期不截断 */
.wr-clue-meta{flex:1 1 100%;display:flex;flex-direction:column;gap:2px;min-width:0}
.wr-clue-book{font-size:11px;line-height:1.45;color:var(--wr-ink-soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.wr-clue-where{font-size:10.5px;line-height:1.5;color:var(--wr-ink-mute);white-space:normal;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.wr-clue-foot>.wr-btn:first-of-type{margin-left:auto}
.wr-clue-foot .wr-btn{height:24px;font-size:10.5px;padding:0 9px;gap:4px}
/* 1.4.0 HTML 漫步卡片 + 轨迹面包屑 + 悬浮高亮贝塞尔丝线 */
.wr-walk-trail-bar{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;overflow-x:auto;padding:7px 10px;margin:0 0 12px;border-radius:10px;background:var(--wr-paper-soft);border:1px solid var(--wr-line)}
.wr-walk-trail-label{flex:none;font-size:11px;color:var(--wr-ink-mute);margin-right:2px}
.wr-walk-trail{display:flex;align-items:center;gap:2px;min-width:0;flex:1 1 auto;overflow-x:auto}
.wr-walk-crumb-sep{flex:none;font-size:11px;color:var(--wr-ink-mute);padding:0 2px;user-select:none}
.wr-walk-crumb{flex:none;appearance:none;border:1px solid transparent;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:11.5px;line-height:1.2;padding:4px 8px;border-radius:7px;cursor:pointer;white-space:nowrap;transition:background .14s ease,color .14s ease}
.wr-walk-crumb:hover{background:var(--wr-wash);color:var(--wr-ink)}
.wr-walk-crumb[data-current=true]{background:color-mix(in srgb,var(--wr-moss) 11%,var(--wr-paper-soft));color:var(--wr-moss);font-weight:600}
.wr-walk-crumb-via{font-size:10.5px;opacity:.75;margin-left:3px}
.wr-walk-trail-actions{flex:none;display:flex;align-items:center;gap:4px}
.wr-walk-trail-btn{appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:11px;padding:4px 7px;border-radius:6px;cursor:pointer;white-space:nowrap}
.wr-walk-trail-btn:hover:not(:disabled){background:var(--wr-wash);color:var(--wr-ink)}
.wr-walk-trail-btn:disabled{opacity:.42;cursor:not-allowed}
.wr-walk-filters{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 12px}
.wr-walk-stage{position:relative;display:grid;grid-template-columns:minmax(0,0.88fr) minmax(0,1.12fr);gap:18px 36px;align-items:start}
.wr-walk-wires{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0}
.wr-walk-wire{fill:none;stroke:var(--wr-line-2);stroke-width:1.25;transition:stroke .16s ease,stroke-width .16s ease,opacity .16s ease}
.wr-walk-wire[data-dash=true]{stroke-dasharray:4 4}
.wr-walk-wire[data-hot=true]{stroke:var(--wr-moss);stroke-width:2;opacity:1}
.wr-walk-wire[data-dim=true]{opacity:.25}
.wr-walk-anchor{position:sticky;top:14px;z-index:1;min-width:0}
.wr-walk-cards{position:relative;z-index:1;display:flex;flex-direction:column;gap:12px;min-width:0}
.wr-clue[data-interactive=true]{cursor:pointer;transition:border-color .16s ease,opacity .16s ease,background .16s ease}
.wr-clue[data-interactive=true]:hover,.wr-clue[data-hot=true]{border-color:var(--wr-moss)}
.wr-clue[data-dim=true]{opacity:.48}
.wr-clue-rel[data-rel="反例对照"]{color:var(--wr-clay);background:color-mix(in srgb,var(--wr-clay) 11%,var(--wr-paper-soft));border-color:color-mix(in srgb,var(--wr-clay) 28%,transparent)}
.wr-clue-rel[data-rel="跨界隐喻"]{color:var(--wr-info);background:color-mix(in srgb,var(--wr-info) 11%,var(--wr-paper-soft));border-color:color-mix(in srgb,var(--wr-info) 28%,transparent)}
.wr-clue-visited{font-size:10px;padding:1px 6px;border-radius:4px;background:var(--wr-wash);color:var(--wr-ink-mute);white-space:nowrap}
.wr-clue-jump{margin-left:auto;font-size:11px;font-weight:500;color:var(--wr-moss);background:transparent;border:0;padding:2px 4px;cursor:pointer;white-space:nowrap}
.wr-clue-jump:hover{text-decoration:underline}
.wr-walk-drawer{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(680px,92vw);height:min(620px,84vh);min-width:360px;min-height:280px;max-width:96vw;max-height:92vh;background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:14px;box-shadow:0 30px 70px -30px color-mix(in srgb,var(--wr-ink) 60%,transparent);display:flex;flex-direction:column;overflow:hidden}
.wr-walk-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:12px 14px 11px 18px;border-bottom:1px solid var(--wr-line);cursor:move;touch-action:none;user-select:none}
.wr-walk-drawer-head h3{margin:0;font-size:14px;color:var(--wr-ink)}
.wr-walk-drawer-sub{margin:3px 0 0;font-size:11px;color:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-walk-drawer-body{flex:1 1 auto;min-height:0;overflow:auto;padding:16px 18px}
.wr-walk-drawer-pre{margin:0;padding:14px;border-radius:10px;background:var(--wr-wash);border:1px solid var(--wr-line);color:var(--wr-ink);font-size:11.5px;line-height:1.65;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.wr-walk-drawer-foot{display:flex;align-items:center;gap:8px;flex:none;padding:11px 18px 12px;border-top:1px solid var(--wr-line)}
.wr-walk-drawer-status{margin-right:auto;font-size:11.5px;color:var(--wr-moss)}
.wr-walk-drawer-resize{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 46%,var(--wr-line) 46%,var(--wr-line) 56%,transparent 56%,transparent 70%,var(--wr-line) 70%,var(--wr-line) 80%,transparent 80%)}
@media (max-width:860px){.wr-walk-stage{grid-template-columns:1fr;gap:14px}.wr-walk-anchor{position:static}.wr-walk-wires{display:none}}
.wr-clue-foot .wr-btn svg{width:12px;height:12px}
.wr-walk-more{align-self:flex-start;font-size:10.5px;padding:0 9px;height:24px;margin-top:2px}
.wr-walk-refining{font-size:10.5px;color:var(--wr-ink-soft)}
.wr-walk-receipt{margin:-4px 0 10px;font-size:11px;line-height:1.6;color:var(--wr-ink-soft)}
.wr-walk-receipt[role=status]:not([hidden]){padding:6px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--wr-moss) 26%,transparent);background:color-mix(in srgb,var(--wr-moss) 7%,var(--wr-paper-soft))}

@media (max-width:1180px){.wr-ins-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:1080px){.wr-walk-layout{grid-template-columns:minmax(0,1fr)}}
@media (max-width:720px){
  .wr-ins-grid{grid-template-columns:minmax(0,1fr)}
  .wr-ins-sheet{max-height:calc(100vh - 24px)}
  .wr-ins-scope .wr-select{max-width:100%}
}

/* [hidden] 要压过组件自身的 display：空态说明常驻 DOM、靠它收起 */
.wr-page [hidden]{display:none!important}

/* 1.3.0 quote-card: 单卡书摘图（离屏画布绘制 / 面板 / 回执） */
/* 书摘入口与「复制」同规则：平时不占视线，hover / 聚焦 / 无悬停设备才出现 */
.wr-quote-img{flex:0 0 auto;font:inherit;font-size:11px;font-weight:500;line-height:1;padding:5px 10px;border-radius:999px;border:0;background:var(--wr-wash);color:var(--wr-ink-soft);cursor:pointer;opacity:0;transition:opacity .14s ease,color .14s ease,background .14s ease}
.wr-quote:hover .wr-quote-img,.wr-thought:hover .wr-quote-img,.wr-quote:focus-within .wr-quote-img,.wr-thought:focus-within .wr-quote-img,.wr-quote-img:focus{opacity:1}
.wr-quote-img:hover{color:var(--wr-ink);background:color-mix(in srgb, var(--wr-moss) 16%, var(--wr-paper-soft))}
.wr-quote-img:focus-visible{outline:2px solid var(--wr-moss);outline-offset:1px}
@media (hover:none){.wr-quote-img{opacity:1}}
.wr-quote-batch{color:var(--wr-ink-mute);border-style:dashed}
/* 书摘浮层：可拖动、可缩放。左栏只放一张竖版卡片（占满可用高度），
   右栏是一条不超过面板 1/5 宽的窄栏，放样式 / 清晰度 / 开关。 */
.wr-quote-panel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,92vw);height:92vh;padding:0;display:flex;flex-direction:column;border-radius:14px;overflow:hidden}
.wr-quote-head{display:flex;align-items:center;gap:10px;flex:none;padding:11px 14px 10px 18px;border-bottom:1px solid var(--wr-divider);cursor:move;touch-action:none;user-select:none}
.wr-quote-panel h3.wr-quote-head-title{margin:0;font-size:13px;font-weight:600;color:var(--wr-ink)}
.wr-quote-panel .wr-modal-foot{justify-content:flex-start;align-items:center;gap:12px;margin-top:0;padding:10px 18px 12px;border-top:1px solid var(--wr-divider)}
.wr-quote-close{margin-left:auto;flex:none;appearance:none;border:0;background:transparent;color:var(--wr-ink-mute);font-size:17px;line-height:1;padding:2px 4px;cursor:pointer}
.wr-quote-close:hover{color:var(--wr-ink)}
.wr-quote-main{display:flex;align-items:stretch;flex:1 1 auto;min-height:0}
.wr-quote-stage{flex:1 1 auto;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;padding:14px 16px;overflow:hidden}
/* 竖版卡片按可用高度等比撑满：位图始终是 layout×2 或 ×3，缩小时浏览器下采样，
   所以既不糊也不变形（弹窗拉大拉小都只改 CSS 尺寸）。 */
.wr-quote-preview{display:block;height:100%;width:auto;max-width:100%;max-height:100%;aspect-ratio:900/1200;border-radius:6px;box-shadow:0 6px 20px rgba(15,23,42,.11),0 1px 3px rgba(15,23,42,.08);background:var(--wr-paper)}
.wr-quote-preview[data-style=ancient],.wr-quote-preview[data-style=ink]{box-shadow:0 10px 26px rgba(0,0,0,.32)}
.wr-quote-preview[data-style=plain]{box-shadow:0 8px 24px rgba(15,23,42,.13),0 0 0 1px rgba(15,23,42,.06)}
.wr-quote-rail{flex:0 0 clamp(132px,18%,196px);display:flex;flex-direction:column;gap:12px;padding:14px 12px;border-left:1px solid var(--wr-divider);overflow:auto}
.wr-quote-group{display:flex;flex-direction:column;gap:6px}
.wr-quote-group .wr-chip{justify-content:flex-start;text-align:left}
.wr-quote-resize{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 46%,var(--wr-line) 46%,var(--wr-line) 56%,transparent 56%,transparent 70%,var(--wr-line) 70%,var(--wr-line) 80%,transparent 80%)}
.wr-quote-label{font-size:11px;color:var(--wr-ink-mute);min-width:52px}
.wr-quote-switches{gap:8px}
.wr-quote-opt{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--wr-ink-soft);cursor:pointer}
.wr-quote-opt:has(.wr-quote-check:disabled){opacity:.55;cursor:not-allowed}
.wr-quote-check{width:13px;height:13px;accent-color:var(--wr-moss);margin:0}
.wr-quote-hint{font-size:10.5px;line-height:1.55;color:var(--wr-ink-mute)}
/* 字体组：四个 chip 竖排，底下一行 11px 回退说明，不弹窗、不占正文。 */
.wr-quote-fonthint{font-size:11px;line-height:1.5;margin-top:2px}
.wr-quote-fontgroup .wr-chip{font-size:11.5px;padding:4px 10px}
.wr-quote-receipt{font-size:11px;line-height:1.5;min-width:0;overflow-wrap:anywhere;color:var(--wr-ink-soft)}
.wr-quote-receipt[data-tone=ok]{color:var(--wr-moss)}
.wr-quote-receipt[data-tone=error]{color:var(--wr-danger,#b3261e)}
.wr-quote-actions{display:flex;align-items:center;gap:8px;margin-left:auto}
/* 1.5.0 阅读画像：演化轨迹 / 深度螺线 / 四维光谱 / 档案海报 */
.wr-atlas-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:14px}
.wr-atlas-kicker{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--wr-ink-mute);margin-bottom:4px;font-variant-numeric:tabular-nums}
.wr-atlas-title{margin:0;font-size:22px;font-weight:650;letter-spacing:.03em;line-height:1.2;color:var(--wr-ink)}
.wr-atlas-title span{font-weight:300;font-size:12px;color:var(--wr-ink-mute);margin-left:9px;letter-spacing:.12em;text-transform:uppercase}
.wr-atlas-subtabs{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--wr-wash);border:1px solid var(--wr-line);margin-bottom:14px}
.wr-atlas-subtab{appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:12px;padding:5px 15px;border-radius:7px;cursor:pointer;transition:background .15s ease,color .15s ease}
.wr-atlas-subtab[data-active=true]{background:var(--wr-paper-soft);color:var(--wr-ink);font-weight:600;box-shadow:0 1px 2px color-mix(in srgb,var(--wr-ink) 8%,transparent)}
.wr-atlas-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;font-size:11.5px;color:var(--wr-ink-soft)}
.wr-atlas-seg{display:inline-flex;border:1px solid var(--wr-line);border-radius:8px;overflow:hidden;background:var(--wr-paper-soft)}
.wr-atlas-seg button{appearance:none;border:0;background:transparent;color:var(--wr-ink-soft);font:inherit;font-size:11px;padding:5px 10px;cursor:pointer}
.wr-atlas-seg button+button{border-left:1px solid var(--wr-line)}
.wr-atlas-seg button[data-active=true]{background:color-mix(in srgb,var(--wr-moss) 12%,var(--wr-paper-soft));color:var(--wr-moss);font-weight:600}
.wr-atlas-panel{background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:16px;padding:18px 20px;box-shadow:0 1px 2px color-mix(in srgb,var(--wr-ink) 5%,transparent)}
.wr-evo-wrap{position:relative;overflow-x:auto}
.wr-evo-svg{display:block;width:100%;min-width:740px;height:auto}
.wr-evo-col-title{font-size:11.5px;font-weight:600;fill:var(--wr-ink);text-anchor:middle}
.wr-evo-year-label{font-size:14px;font-weight:700;fill:var(--wr-ink);font-variant-numeric:tabular-nums;cursor:pointer}
.wr-evo-year-sub{font-size:9.5px;fill:var(--wr-ink-mute);font-variant-numeric:tabular-nums}
.wr-evo-grid-line{stroke:var(--wr-divider);stroke-width:1}
.wr-evo-row-band{fill:transparent;transition:fill .16s ease;cursor:pointer}
.wr-evo-row-band[data-hot=true]{fill:color-mix(in srgb,var(--wr-moss) 9%,transparent)}
.wr-evo-curve{fill:none;stroke:var(--wr-ink);stroke-opacity:.18;stroke-width:1;transition:stroke-opacity .16s ease,stroke-width .16s ease,stroke .16s ease;pointer-events:none}
.wr-evo-curve[data-hot=true]{stroke:var(--wr-moss);stroke-opacity:.9;stroke-width:1.8}
.wr-evo-curve[data-dim=true]{stroke-opacity:.05}
.wr-evo-node{cursor:pointer;transition:opacity .16s ease}
.wr-evo-node[data-dim=true]{opacity:.18}
.wr-evo-halo{fill:color-mix(in srgb,var(--wr-ink) 12%,transparent)}
.wr-evo-node[data-hot=true] .wr-evo-halo{fill:color-mix(in srgb,var(--wr-moss) 22%,transparent)}
.wr-evo-dot{fill:var(--wr-ink);fill-opacity:.8}
.wr-evo-dot[data-hollow=true]{fill:var(--wr-paper-soft);stroke:var(--wr-ink);stroke-opacity:.58;stroke-width:1.3}
.wr-evo-node[data-hot=true] .wr-evo-dot{fill:var(--wr-moss);fill-opacity:1}
.wr-evo-node[data-hot=true] .wr-evo-dot[data-hollow=true]{fill:var(--wr-paper-soft);stroke:var(--wr-moss);stroke-width:2}
.wr-evo-legend{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:10px;font-size:10.5px;color:var(--wr-ink-mute)}
.wr-evo-ldot{display:inline-block;width:9px;height:9px;border-radius:50%;vertical-align:-1px;margin-right:5px}
.wr-evo-ldot[data-kind=solid]{background:var(--wr-ink);opacity:.8}
.wr-evo-ldot[data-kind=hollow]{border:1.3px solid var(--wr-ink);opacity:.65}
.wr-evo-inspector{margin-top:12px;padding:10px 14px;border-radius:10px;background:var(--wr-wash);border:1px solid var(--wr-divider);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:11.5px;color:var(--wr-ink-soft);min-height:40px}
.wr-evo-inspector strong{color:var(--wr-ink)}
.wr-depth-slider{display:inline-flex;align-items:center;gap:8px;font-size:11.5px;color:var(--wr-ink-soft)}
.wr-depth-slider input[type=range]{width:120px;accent-color:var(--wr-moss);cursor:pointer}
.wr-depth-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.wr-depth-card{background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:14px;padding:14px 12px 13px;display:flex;flex-direction:column;align-items:center;cursor:pointer;transition:border-color .16s ease,transform .16s ease}
.wr-depth-card:hover{border-color:var(--wr-moss);transform:translateY(-1px)}
.wr-depth-card[data-active=true]{border-color:var(--wr-moss);box-shadow:0 0 0 2px color-mix(in srgb,var(--wr-moss) 14%,transparent)}
.wr-depth-card svg{width:100%;max-width:176px;aspect-ratio:1/1;overflow:visible}
.wr-depth-ring{fill:none;stroke:var(--wr-divider);stroke-dasharray:2 4}
.wr-depth-path{fill:none;stroke:var(--wr-ink);stroke-opacity:.52;stroke-width:1.05;stroke-linecap:round;stroke-linejoin:round}
.wr-depth-dot{fill:var(--wr-ink);fill-opacity:.8}
.wr-depth-dot[data-peak=true]{fill:var(--wr-moss);fill-opacity:1}
.wr-depth-origin{fill:var(--wr-ink)}
.wr-depth-cat{margin-top:6px;font-size:12.5px;font-weight:600;color:var(--wr-ink)}
.wr-depth-stats{margin-top:3px;font-size:10px;color:var(--wr-ink-mute);text-align:center;font-variant-numeric:tabular-nums}
.wr-depth-badge{margin-top:6px;font-size:9.5px;padding:2px 7px;border-radius:999px;background:var(--wr-wash);color:var(--wr-ink-soft)}
.wr-depth-badge[data-focused=true]{background:color-mix(in srgb,var(--wr-moss) 12%,var(--wr-paper-soft));color:var(--wr-moss)}
.wr-depth-detail{margin-top:14px;background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:14px;padding:16px 18px}
.wr-depth-detail-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.wr-depth-detail-head h3{margin:0;font-size:14px;color:var(--wr-ink)}
.wr-depth-books{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.wr-depth-book{background:var(--wr-wash);border:1px solid var(--wr-divider);border-radius:10px;padding:11px 12px;cursor:pointer}
.wr-depth-book:hover{border-color:var(--wr-moss)}
.wr-depth-book-title{font-size:12px;font-weight:600;color:var(--wr-ink);margin-bottom:3px}
.wr-depth-book-meta{font-size:10px;color:var(--wr-ink-soft);margin-bottom:7px;font-variant-numeric:tabular-nums}
.wr-ch-bars{display:flex;align-items:flex-end;gap:3px;height:30px;padding-top:3px}
.wr-ch-bar{flex:1;background:color-mix(in srgb,var(--wr-ink) 28%,transparent);border-radius:2px 2px 0 0;min-height:3px}
.wr-ch-bar[data-hot=true]{background:var(--wr-moss)}
.wr-ch-cap{font-size:9.5px;color:var(--wr-ink-mute);margin-top:4px;display:flex;justify-content:space-between;font-variant-numeric:tabular-nums}
.wr-pers-hero{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:18px;align-items:center;padding:20px 22px;background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:16px;margin-bottom:14px}
.wr-pers-code-row{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.wr-pers-code{font-size:36px;font-weight:700;letter-spacing:.14em;line-height:1;color:var(--wr-ink);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.wr-pers-arch{font-size:18px;font-weight:600;color:var(--wr-moss)}
.wr-pers-summary{margin:9px 0 0;font-size:13px;line-height:1.7;color:var(--wr-ink-soft);max-width:640px}
.wr-pers-meta{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px;font-size:10.5px;color:var(--wr-ink-mute)}
.wr-pers-pill{padding:2px 8px;border-radius:999px;background:var(--wr-wash);border:1px solid var(--wr-divider);font-variant-numeric:tabular-nums}
.wr-pers-pill[data-tone=ok]{background:color-mix(in srgb,var(--wr-moss) 12%,var(--wr-paper-soft));color:var(--wr-moss);border-color:transparent;font-weight:500}
.wr-pers-mbti{margin-top:10px;padding:8px 12px;border-radius:9px;background:var(--wr-wash);border:1px dashed var(--wr-line);font-size:11.5px;color:var(--wr-ink-soft);display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.wr-pers-side{display:flex;flex-direction:column;align-items:flex-end;gap:9px}
.wr-pers-toggle{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--wr-ink-soft);cursor:pointer;white-space:nowrap}
.wr-pers-toggle input{accent-color:var(--wr-moss)}
.wr-spec-list{display:flex;flex-direction:column;gap:10px}
.wr-spec-card{background:var(--wr-paper-soft);border:1px solid var(--wr-card-line);border-radius:14px;padding:14px 18px;cursor:pointer;transition:border-color .15s ease}
.wr-spec-card:hover{border-color:var(--wr-line)}
.wr-spec-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px;font-size:12.5px}
.wr-spec-pole{display:inline-flex;align-items:baseline;gap:6px;color:var(--wr-ink-soft);font-variant-numeric:tabular-nums}
.wr-spec-pole[data-win=true]{color:var(--wr-ink);font-weight:600}
.wr-spec-pole code{font-size:10.5px;padding:1px 5px;border-radius:4px;background:var(--wr-wash)}
.wr-spec-pole[data-win=true] code{background:color-mix(in srgb,var(--wr-moss) 14%,var(--wr-paper-soft));color:var(--wr-moss)}
.wr-spec-track{position:relative;height:7px;border-radius:999px;background:var(--wr-wash);overflow:hidden}
.wr-spec-mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--wr-line)}
.wr-spec-fill{position:absolute;top:0;bottom:0;background:var(--wr-moss);border-radius:999px;transition:all .25s ease}
.wr-spec-ev{margin-top:10px;padding-top:10px;border-top:1px solid var(--wr-divider);font-size:11.5px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-spec-hint{font-size:10px;color:var(--wr-ink-mute);text-align:right;margin-top:5px}
/* READING ARCHIVE 海报浮层（预览纸面固定暖灰打印色调） */
.wr-poster-modal{width:min(880px,96vw);max-height:92vh;background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 32px 80px -24px rgba(0,0,0,.45)}
.wr-poster-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--wr-line)}
.wr-poster-head h3{margin:0;font-size:13.5px;color:var(--wr-ink)}
.wr-poster-body{flex:1 1 auto;overflow:auto;padding:18px;display:grid;grid-template-columns:minmax(0,390px) minmax(0,1fr);gap:20px;align-items:start;background:var(--wr-wash)}
.wr-archive-poster{width:100%;aspect-ratio:1080/1760;border-radius:10px;position:relative;overflow:hidden;background-color:#EFEFED;background-image:radial-gradient(rgba(31,41,37,.14) .7px,transparent .7px),linear-gradient(to right,rgba(31,41,37,.03) 1px,transparent 1px),linear-gradient(to bottom,rgba(31,41,37,.03) 1px,transparent 1px);background-size:20px 20px,60px 60px,60px 60px;color:#1A1C1B;box-shadow:0 20px 50px -20px rgba(0,0,0,.25);display:flex;flex-direction:column;padding:18px 15px 15px;user-select:none}
.wr-ap-top{display:flex;justify-content:space-between;align-items:flex-start;gap:6px}
.wr-ap-emblem{width:44px;text-align:center;font-size:6.5px;line-height:1.25;color:#3D413E;font-family:"Source Serif 4",Georgia,"Songti SC",serif}
.wr-ap-emblem svg{width:28px;height:12px;display:block;margin:0 auto 2px}
.wr-ap-title{flex:1;text-align:center;font-size:33px;font-weight:600;line-height:.92;letter-spacing:-.02em;color:#141615;font-family:"Inter","Helvetica Neue","Segoe UI",sans-serif}
.wr-ap-sel-wrap{display:flex;justify-content:center;margin:10px 0 13px}
.wr-ap-sel{position:relative;display:inline-block;padding:2px 10px 3px;background:rgba(114,161,232,.34);font-size:15px;font-weight:600;letter-spacing:.14em;color:#1A2330;font-family:"Source Han Serif SC","Noto Serif SC","Songti SC",STSong,SimSun,serif}
.wr-ap-sel::before,.wr-ap-sel::after{content:"";position:absolute;width:2px;background:#2E64C7;top:-3px;bottom:-3px}
.wr-ap-sel::before{left:0}
.wr-ap-sel::after{right:0}
.wr-ap-sel i{position:absolute;width:5px;height:5px;border-radius:50%;background:#2E64C7}
.wr-ap-sel i[data-p=tl]{left:-1.5px;top:-4px}
.wr-ap-sel i[data-p=br]{right:-1.5px;bottom:-4px}
.wr-ap-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:11px}
.wr-ap-card{appearance:none;border:0;border-radius:8px;padding:7px 7px 6px;display:flex;flex-direction:column;gap:2px;text-align:left;cursor:pointer;min-width:0;transition:transform .14s ease,filter .14s ease}
.wr-ap-card:hover{transform:translateY(-1px);filter:brightness(.97)}
.wr-ap-card-num{font-size:6.8px;font-weight:600;opacity:.76;font-family:ui-monospace,Menlo,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-ap-card-val{font-size:11.5px;font-weight:700;line-height:1.18;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-ap-card-val[data-book=true]{font-family:"Source Han Serif SC","Noto Serif SC","Songti SC",STSong,serif}
.wr-ap-card-sub{font-size:6.5px;opacity:.76;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-ap-pocket{position:relative;z-index:2;flex:1 1 auto;min-height:0;border-radius:14px;border:1.5px solid rgba(255,255,255,.85);overflow:hidden;background:rgba(255,255,255,.2);backdrop-filter:blur(22px) saturate(1.3);display:flex;flex-direction:column;justify-content:space-between;padding:13px 14px 13px;color:#FFFFFF;box-shadow:0 8px 28px rgba(0,0,0,.08)}
.wr-ap-bleed{position:absolute;inset:-16px;z-index:-1;filter:blur(24px);opacity:.94;background:radial-gradient(ellipse 60% 55% at 14% 25%,#3C6C3A 0%,transparent 70%),radial-gradient(ellipse 60% 50% at 84% 22%,#4A82C9 0%,transparent 70%),radial-gradient(ellipse 70% 60% at 50% 42%,#C9B7E4 0%,transparent 70%),linear-gradient(180deg,rgba(200,212,226,.45) 0%,#D95734 62%,#E26745 100%)}
.wr-ap-ptop{display:flex;justify-content:space-between;align-items:flex-start;font-size:8px;font-weight:600}
.wr-ap-chip{padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.24);border:1px solid rgba(255,255,255,.38);font-size:7.5px;letter-spacing:.05em}
.wr-ap-sum{font-size:8.8px;line-height:1.5;margin:5px 0 6px;color:rgba(255,255,255,.95);text-shadow:0 1px 4px rgba(0,0,0,.16);font-family:"Source Han Serif SC","Noto Serif SC","Songti SC",STSong,serif}
.wr-ap-bars{display:flex;flex-direction:column;gap:4.5px;margin:2px 0 6px}
.wr-ap-brow{display:grid;grid-template-columns:46px 1fr 46px;align-items:center;gap:5px;font-size:7px;font-family:ui-monospace,Menlo,monospace}
.wr-ap-brow>span:last-child{text-align:right}
.wr-ap-btrack{position:relative;height:4px;border-radius:999px;background:rgba(255,255,255,.26);overflow:hidden}
.wr-ap-bfill{position:absolute;top:0;bottom:0;border-radius:999px;background:#FFFFFF}
.wr-ap-topcats{font-size:7.5px;opacity:.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wr-ap-kicker{font-size:7px;letter-spacing:.14em;opacity:.9;margin-bottom:2px;font-family:ui-monospace,Menlo,monospace}
.wr-ap-year{font-size:40px;font-weight:700;line-height:.9;letter-spacing:-.02em;font-family:"Inter","Helvetica Neue","Segoe UI",sans-serif}
.wr-ap-year[data-long=true]{font-size:28px}
.wr-ap-prog{display:flex;gap:3px;align-items:center}
.wr-ap-prog span{width:11px;height:2.5px;border-radius:2px;background:rgba(26,28,27,.16)}
.wr-ap-prog span[data-on=true]{background:#1A1C1B}
.wr-poster-side{display:flex;flex-direction:column;gap:12px}
.wr-poster-card{background:var(--wr-paper-soft);border:1px solid var(--wr-line);border-radius:12px;padding:13px 15px}
.wr-poster-card h4{margin:0 0 7px;font-size:12px;color:var(--wr-ink)}
.wr-poster-card p{margin:0;font-size:11.5px;line-height:1.65;color:var(--wr-ink-soft)}
.wr-poster-tabcard{padding:11px 13px;border-radius:9px;background:var(--wr-wash);display:flex;flex-direction:column;gap:3px}
.wr-poster-tabcard strong{font-size:19px;color:var(--wr-ink)}
.wr-poster-tabcard span{font-size:11px;color:var(--wr-ink-soft)}
@media (max-width:960px){.wr-depth-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wr-depth-books{grid-template-columns:1fr}.wr-poster-body{grid-template-columns:1fr}.wr-pers-hero{grid-template-columns:1fr}.wr-pers-side{align-items:flex-start}}
`

    // ------------------------------------------------------------ components
    function Cover(props) {
      const book = props.book || {}
      const [failed, setFailed] = useState(false)
      useEffect(() => {
        setFailed(false)
      }, [book.cover])
      return h(
        'div',
        { className: 'wr-cover' },
        book.cover && !failed
          ? h('img', { src: book.cover, alt: book.title || '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', onError: () => setFailed(true) })
          : h('div', { className: 'wr-cover-fallback' }, String(book.title || '书').slice(0, 1)),
      )
    }

    function BookCard(props) {
      const book = props.book
      // 书架、列表、分类 chip 共用同一份统计：父级传入按 bookId 聚合好的数，
      // 书对象上的 noteCount/thoughtCount 只在没有明细时兜底。
      const noteTotal = typeof props.noteCount === 'number' ? props.noteCount : book.noteCount || 0
      const thoughtTotal = typeof props.thoughtCount === 'number' ? props.thoughtCount : Number(book.thoughtCount) || 0
      return h(
        'button',
        { className: 'wr-book', type: 'button', onClick: () => props.onOpen(book), title: `${book.title || ''}${book.author ? ` · ${book.author}` : ''}` },
        h(
          'div',
          { className: 'wr-book-cover-wrap' },
          h(Cover, { book }),
          h(
            'div',
            { className: 'wr-cover-badges' },
            book.kind === 'album' ? h('span', { className: 'wr-badge', 'data-tone': 'brand' }, t('book.album')) : null,
            book.finishReading === 1 ? h('span', { className: 'wr-badge' }, t('shelf.finished')) : null,
            book.secret === 1 ? h('span', { className: 'wr-badge' }, t('shelf.private')) : null,
          ),
        ),
        h('div', { className: 'wr-book-title' }, book.title || '未命名'),
        h('div', { className: 'wr-book-author' }, book.author || '—'),
        h(
          'div',
          { className: 'wr-book-meta' },
          h('span', null, t('count.notes', { count: fmtCount(noteTotal) })),
          thoughtTotal > 0 ? h('span', null, t('count.thoughts', { count: fmtCount(thoughtTotal) })) : null,
          book.readingProgress > 0 ? h('span', null, `${Math.round(book.readingProgress)}%`) : null,
        ),
        book.readingProgress > 0
          ? h('div', { className: 'wr-progress' }, h('span', { style: { width: `${Math.max(2, Math.min(100, book.readingProgress))}%` } }))
          : null,
      )
    }

    function StatCard(props) {
      return h(
        'div',
        { className: 'wr-stat' },
        h('div', { className: 'wr-stat-label' }, props.label),
        h('div', { className: 'wr-stat-value' }, props.value),
        h(
          'div',
          { className: 'wr-stat-hint' },
          (props.hints || []).map((hint, index) => h('span', { key: index }, hint)),
        ),
      )
    }

    /** 双段环形表盘：outer 环走品牌色，剩余部分用底色，中心显示百分比。 */
    function Ring(props) {
      const value = Math.max(0, Math.min(100, Number(props.value) || 0))
      const size = Number(props.size) || 96
      const thickness = Number(props.thickness) || 9
      const radius = (size - thickness) / 2
      const circumference = 2 * Math.PI * radius
      const filled = (value / 100) * circumference
      return h(
        'div',
        { className: 'wr-ring', style: { width: `${size}px`, height: `${size}px` } },
        h(
          'svg',
          { width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': props.label || '' },
          h('circle', { cx: size / 2, cy: size / 2, r: radius, fill: 'none', stroke: 'var(--dsw-alias-bg-layer-2)', strokeWidth: thickness }),
          h('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: 'var(--dsw-alias-brand-primary)',
            strokeWidth: thickness,
            strokeLinecap: 'round',
            strokeDasharray: `${filled} ${Math.max(0, circumference - filled)}`,
            transform: `rotate(-90 ${size / 2} ${size / 2})`,
          }),
        ),
        h('div', { className: 'wr-ring-label' }, h('strong', null, `${Math.round(value)}%`), props.caption ? h('span', null, props.caption) : null),
      )
    }

    function HourChart(props) {
      const values = Array.isArray(props.values) ? props.values : []
      if (values.length === 0) return h('div', { className: 'wr-muted' }, props.emptyText || '—')
      const max = Math.max.apply(null, values.concat([1]))
      let peak = -1
      for (let index = 0; index < 24; index += 1) {
        if ((values[index] || 0) > (peak < 0 ? 0 : values[peak] || 0)) peak = index
      }
      const peakHour = peak < 0 ? -1 : (6 + peak) % 24
      const hourUnit = t('dash.hourUnit')
      const cells = []
      for (let index = 0; index < 24; index += 1) {
        const hour = (6 + index) % 24
        const value = values[index] || 0
        const next = (hour + 1) % 24
        const height = max <= 0 ? 0 : Math.max(value > 0 ? 6 : 0, Math.round((value / max) * 100))
        cells.push(
          h(
            'div',
            {
              className: 'wr-hour-col',
              key: index,
              'data-tick': hour % 6 === 0 ? 'true' : 'false',
              'data-peak': index === peak && value > 0 ? 'true' : 'false',
              title: `${pad(hour)}:00–${pad(next)}:00 · ${fmtDuration(value)}`,
            },
            h('div', { className: 'wr-hour-bar', style: { height: `${height}%` } }),
            index % 3 === 0 ? h('div', { className: 'wr-hour-label' }, `${hour}${hourUnit}`) : h('div', { className: 'wr-hour-label' }, ' '),
          ),
        )
      }
      return h(
        'div',
        { className: 'wr-hour-wrap' },
        peak >= 0 && (values[peak] || 0) > 0
          ? h('p', { className: 'wr-hour-peak' }, t('dash.hourPeak', { range: `${pad(peakHour)}–${pad((peakHour + 1) % 24)}` }))
          : null,
        h('div', { className: 'wr-hour' }, cells),
      )
    }

    /** Year heatmap: weekday rows × week columns for one calendar year. */
    function Heatmap(props) {
      const year = Number(props.year) || new Date().getFullYear()
      const raw = props.days || {}
      const byDate = useMemo(() => {
        const map = new Map()
        for (const [key, value] of Object.entries(raw)) {
          const seconds = Number(value) || 0
          if (seconds <= 0) continue
          let iso = null
          if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
            iso = key
          } else {
            const stamp = Number(key)
            if (!Number.isFinite(stamp) || stamp <= 0) continue
            const date = new Date(stamp * 1000)
            iso = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
          }
          map.set(iso, (map.get(iso) || 0) + seconds)
        }
        return map
      }, [raw])

      const model = useMemo(() => {
        const first = new Date(year, 0, 1)
        const last = new Date(year, 11, 31)
        const start = new Date(first)
        start.setDate(start.getDate() - ((first.getDay() + 6) % 7))
        const columns = []
        const cursor = new Date(start)
        const values = []
        let total = 0
        let active = 0
        let best = 0
        let bestDate = ''
        while (cursor <= last) {
          const inYear = cursor.getFullYear() === year
          const iso = inYear ? `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}` : null
          const value = iso === null ? 0 : byDate.get(iso) || 0
          const row = (cursor.getDay() + 6) % 7
          if (row === 0) columns.push([])
          columns[columns.length - 1][row] = { iso, value }
          if (value > 0) {
            values.push(value)
            total += value
            active += 1
            if (value > best) {
              best = value
              bestDate = iso
            }
          }
          cursor.setDate(cursor.getDate() + 1)
        }
        let streak = 0
        let run = 0
        const walk = new Date(first)
        while (walk <= last) {
          const iso = `${walk.getFullYear()}-${pad(walk.getMonth() + 1)}-${pad(walk.getDate())}`
          if ((byDate.get(iso) || 0) > 0) {
            run += 1
            streak = Math.max(streak, run)
          } else {
            run = 0
          }
          walk.setDate(walk.getDate() + 1)
        }
        values.sort((a, b) => a - b)
        const quantile = (ratio) =>
          values.length === 0 ? 0 : values[Math.min(values.length - 1, Math.max(0, Math.floor(values.length * ratio)))]
        return { columns, total, active, streak, best, bestDate, thresholds: [quantile(0.25), quantile(0.5), quantile(0.8)] }
      }, [byDate, year])

      const monthFormat = useMemo(() => {
        try {
          return new Intl.DateTimeFormat(undefined, { month: 'short' })
        } catch {
          return null
        }
      }, [])
      const weekdayFormat = useMemo(() => {
        try {
          return new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
        } catch {
          return null
        }
      }, [])
      const monthLabel = (index) => (monthFormat === null ? String(index + 1) : monthFormat.format(new Date(2020, index, 1)))
      const weekdayLabel = (row) => (weekdayFormat === null ? '' : weekdayFormat.format(new Date(2020, 0, 6 + row)))

      const monthOf = (column) => {
        for (const cell of column) {
          if (cell && cell.iso) return Number(cell.iso.slice(5, 7))
        }
        return 0
      }
      // Monthly ticks would crowd the ~53 columns, so only quarter starts get a
      // label — enough to orient without turning the axis into a wall of text.
      const labelledMonths = [1, 4, 7, 10]
      const ticks = model.columns.map((column, index) => {
        const month = monthOf(column)
        if (month === 0 || !labelledMonths.includes(month)) return ''
        for (let back = index - 1; back >= 0; back -= 1) {
          const previous = monthOf(model.columns[back])
          if (previous > 0) return previous === month ? '' : monthLabel(month - 1)
        }
        return monthLabel(month - 1)
      })

      // Four discrete steps above "no reading": a fixed palette keeps the bands
      // distinguishable, where mixing percentages blurred them into the page.
      const level = (value) => {
        if (value <= 0) return 'var(--wr-heat-0)'
        const low = model.thresholds[0]
        const mid = model.thresholds[1]
        const high = model.thresholds[2]
        if (value <= low) return 'var(--wr-heat-1)'
        if (value <= mid) return 'var(--wr-heat-2)'
        if (value <= high) return 'var(--wr-heat-3)'
        return 'var(--wr-heat-4)'
      }
      const now = new Date()
      const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

      const cells = []
      model.columns.forEach((column, columnIndex) => {
        for (let row = 0; row < 7; row += 1) {
          const cell = column[row]
          if (!cell || cell.iso === null) {
            cells.push(h('div', { key: `e-${columnIndex}-${row}`, className: 'wr-heat-cell', style: { background: 'transparent' } }))
            continue
          }
          // Days after today are left blank: an outline still reads as a row of
          // dots, and "not yet" needs no decoration at all.
          const future = cell.iso > todayIso
          cells.push(
            h('div', {
              key: cell.iso,
              className: 'wr-heat-cell',
              'data-on': cell.value > 0 ? 'true' : 'false',
              'data-future': future ? 'true' : 'false',
              title: future
                ? null
                : `${cell.iso} · ${cell.value > 0 ? fmtDuration(cell.value) : t('dash.heat.none')}`,
              style: { background: future ? 'transparent' : level(cell.value) },
            }),
          )
        }
      })

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-heat-wrap' },
          h('div', { className: 'wr-heat-days' }, [0, 1, 2, 3, 4, 5, 6].map((row) => h('span', { key: row }, row % 2 === 0 ? weekdayLabel(row) : ''))),
          h(
            'div',
            { style: { minWidth: 0 } },
            h('div', { className: 'wr-heat-months' }, ticks.map((label, index) => h('span', { key: index }, label))),
            h(
              'div',
              {
                className: 'wr-heat',
                title: model.bestDate === '' ? null : t('dash.heat.best', { date: model.bestDate, time: fmtDuration(model.best) }),
              },
              cells,
            ),
          ),
        ),
        // The numbers live under the grid and stay to one line: above it they
        // pushed the calendar away from the card title.
        h(
          'div',
          { className: 'wr-heat-foot' },
          h(
            'div',
            { className: 'wr-heat-legend' },
            h('span', null, t('dash.heat.none')),
            h('span', { className: 'wr-heat-cell' }),
            h('span', { style: { marginLeft: '6px' } }, t('dash.less')),
            ['var(--wr-heat-1)', 'var(--wr-heat-2)', 'var(--wr-heat-3)', 'var(--wr-heat-4)'].map((color, index) =>
              h('span', { key: index, className: 'wr-heat-cell', style: { background: color } })),
            h('span', null, t('dash.more')),
          ),
          h(
            'div',
            { className: 'wr-heat-foot-stats' },
            `${t('dash.heat.active', { days: model.active })} · ${t('dash.heat.total', { time: fmtDuration(model.total) })}`,
          ),
        ),
      )
    }

    function BarList(props) {
      const items = props.items || []
      if (items.length === 0) return h('div', { className: 'wr-muted' }, '—')
      const max = Math.max.apply(null, items.map((item) => item.value).concat([1]))
      return h(
        'div',
        { className: 'wr-bars' },
        items.map((item, index) =>
          h(
            'div',
            { className: 'wr-bar-row', key: `${item.label}-${index}` },
            h('div', { className: 'wr-row-sub', style: { color: 'var(--dsw-alias-label-primary)', fontSize: '12px' }, title: item.label }, item.label),
            h('div', { className: 'wr-bar-track' }, h('div', { className: 'wr-bar-fill', style: { width: `${Math.max(2, (item.value / max) * 100)}%` } })),
            h('div', { className: 'wr-bar-value' }, item.text),
          ),
        ),
      )
    }

    function PeriodCard(props) {
      const period = props.period || {}
      const total = Number(period.totalReadTime) || 0
      return h(
        'div',
        { className: 'wr-stat' },
        h('div', { className: 'wr-stat-label' }, props.label),
        h('div', { className: 'wr-stat-value' }, total > 0 ? fmtDuration(total) : '—'),
        h(
          'div',
          { className: 'wr-stat-hint' },
          h('span', null, `${t('dash.days')} ${Number(period.readDays) || 0}`),
          h('span', null, `${t('dash.avg')} ${period.dayAverageReadTime ? fmtDuration(period.dayAverageReadTime) : '—'}`),
          typeof period.compare === 'number' ? h('span', null, `${period.compare > 0 ? '+' : ''}${Math.round(period.compare * 100)}%`) : null,
        ),
      )
    }

/** Twelve monthly bars for the selected year. */
    function MonthChart(props) {
      const values = Array.isArray(props.values) ? props.values : []
      const activeIndex = Number.isInteger(props.activeIndex) ? props.activeIndex : -1
      const year = Number(props.year) || new Date().getFullYear()
      const now = new Date()
      // Months that have not happened yet are drawn in the track colour instead
      // of vanishing, so a partial year reads as "not yet" rather than "no data".
      const futureFrom = year === now.getFullYear() ? now.getMonth() + 1 : year > now.getFullYear() ? 0 : 13
      const max = Math.max.apply(null, values.concat([1]))
      const cells = []
      for (let index = 0; index < 12; index += 1) {
        const value = values[index] || 0
        const future = index >= futureFrom
        const height = max <= 0 || future ? 0 : Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100))
        cells.push(
          h(
            'div',
            { className: 'wr-hour-col', key: index, title: future ? `${index + 1} · ${t('dash.heat.future')}` : `${index + 1} · ${fmtDuration(value)}` },
            h('div', { className: 'wr-hour-bar', 'data-active': index === activeIndex ? 'true' : 'false', 'data-future': future ? 'true' : 'false', style: { height: future ? '6%' : `${height}%` } }),
            h('div', { className: 'wr-hour-label', 'data-active': index === activeIndex ? 'true' : 'false' }, String(index + 1)),
          ),
        )
      }
      return h('div', { className: 'wr-months' }, cells)
    }

    function Overview(props) {
      const data = props.data || {}
      const dashboard = data.dashboard || {}
      const overall = dashboard.overall || {}
      const currentYear = new Date().getFullYear()

      // One year drives the whole page: the year cursor is the single control.
      const years = useMemo(() => {
        const list = Array.isArray(data.years)
          ? data.years.map((item) => Number(item.year)).filter((item) => Number.isFinite(item) && item > 2000)
          : []
        if (list.length === 0) return [currentYear, currentYear - 1]
        if (!list.includes(currentYear)) list.push(currentYear)
        return Array.from(new Set(list)).sort((a, b) => b - a)
      }, [data.years, currentYear])
      const yearTotals = useMemo(() => {
        const map = new Map()
        for (const item of Array.isArray(data.years) ? data.years : []) map.set(Number(item.year), Number(item.total) || 0)
        return map
      }, [data.years])

      const [year, setYear] = useState(0)
      const [days, setDays] = useState(null)
      const [annual, setAnnual] = useState(null)
      const [loading, setLoading] = useState(false)
      // The card never shows the API message: an error is simply "this year has
      // no reading record", same sentence as an empty year.
      const [failed, setFailed] = useState(false)

      useEffect(() => {
        if (year === 0) setYear(years[0])
      }, [year, years])

      useEffect(() => {
        if (!year) return undefined
        let cancelled = false
        setLoading(true)
        setFailed(false)
        apiHeat(year)
          .then((payload) => {
            if (cancelled) return
            setDays((payload && payload.days) || {})
            setAnnual((payload && payload.annual) || null)
          })
          .catch(() => {
            if (cancelled) return
            setDays({})
            setAnnual(null)
            setFailed(true)
          })
          .finally(() => {
            if (!cancelled) setLoading(false)
          })
        return () => {
          cancelled = true
        }
      }, [year])

      const activeYear = year || currentYear
      const isCurrent = activeYear === currentYear
      const stats = annual || (isCurrent ? dashboard.annually || {} : {})
      const yearIndex = years.indexOf(activeYear)

      const monthly = useMemo(() => {
        const list = new Array(12).fill(0)
        const readTimes = stats && typeof stats.readTimes === 'object' && stats.readTimes !== null ? stats.readTimes : {}
        for (const [key, value] of Object.entries(readTimes)) {
          const stamp = Number(key)
          const seconds = Number(value) || 0
          if (!Number.isFinite(stamp) || seconds <= 0) continue
          const month = new Date(stamp * 1000).getMonth()
          if (month < 0 || month > 11) continue
          list[month] += seconds
        }
        return list
      }, [stats])

      const delta = useMemo(() => {
        if (typeof stats.compare === 'number') return stats.compare
        const total = Number(stats.totalReadTime) || 0
        const previous = yearTotals.get(activeYear - 1) || 0
        if (previous <= 0 || total <= 0) return null
        return ((total - previous) / previous) * 100
      }, [stats, yearTotals, activeYear])

      const yearCounts = useMemo(() => {
        const count = (list) =>
          Array.isArray(list)
            ? list.filter((item) => {
                const stamp = Number(item.createTime) || 0
                return stamp > 0 && new Date(stamp * 1000).getFullYear() === activeYear
              }).length
            : 0
        return { notes: count(data.notes), thoughts: count(data.thoughts) }
      }, [data.notes, data.thoughts, activeYear])

      
      const categories = (Array.isArray(stats.preferCategory) ? stats.preferCategory : []).map((item) => ({
        label: item.parent && item.title !== item.parent ? `${item.parent} · ${item.title}` : item.title,
        value: Number(item.readingTime) || Number(item.val) || 0,
        text: item.readingCount ? `${item.readingCount} 本` : fmtDuration(item.readingTime),
      }))
      const top = (Array.isArray(stats.readLongest) ? stats.readLongest : []).slice(0, 8)
      const authors = (Array.isArray(stats.preferAuthor) ? stats.preferAuthor : []).slice(0, 6)
      const listenTotal = (Number(stats.wrReadTime) || 0) + (Number(stats.wrListenTime) || 0)
      const readRate =
        typeof stats.readRate === 'number'
          ? stats.readRate
          : listenTotal > 0
            ? (Number(stats.wrReadTime) / listenTotal) * 100
            : null

      const kpi = (label, value, hint, hintFirst) =>
        h(
          'div',
          { className: 'wr-kpi', key: label },
          h('div', { className: 'wr-kpi-value' }, value),
          hint && hintFirst ? h('div', { className: 'wr-kpi-hint' }, hint) : null,
          h('div', { className: 'wr-kpi-label' }, label),
          hint && !hintFirst ? h('div', { className: 'wr-kpi-hint' }, hint) : null,
        )

      const yearCard = h(
        'div',
        { className: 'wr-card wr-card-dash wr-section', style: { marginTop: '0' } },
        h(
          'div',
          { className: 'wr-heat-top' },
          h('h3', { className: 'wr-section-title', style: { margin: 0 } }, t('dash.yearTitle', { year: activeYear })),
        ),
        h(
          'div',
          { className: 'wr-kpis' },
          kpi(t('dash.time'), fmtDuration(stats.totalReadTime)),
          kpi(t('dash.days'), `${Number(stats.readDays) || 0}`),
          kpi(t('dash.avg'), fmtDuration(stats.dayAverageReadTime)),
          kpi(
            // 标签直接带上对比年份（「较 2024 年」），不再标签+提示各说一遍「较上年」。
            delta === null ? t('dash.yearDelta') : t('dash.yearDeltaVs', { year: activeYear - 1 }),
            delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`,
          ),
          kpi(t('dash.notesCount'), `${yearCounts.notes}`),
          kpi(t('dash.thoughtsCount'), `${yearCounts.thoughts}`),
        ),
        stats.preferTimeWord || stats.rank
          ? h('div', { className: 'wr-muted', style: { marginTop: '10px' } }, [stats.preferTimeWord, stats.rank].filter(Boolean).join(' · '))
          : null,
      )

      const heatCard = h(
        'div',
        { className: 'wr-card wr-card-dash wr-section' },
        h(
          'div',
          { className: 'wr-heat-top' },
          h('h3', { className: 'wr-section-title', style: { margin: 0 } }, t('dash.heat')),
          h('div', { style: { flex: 1 } }),
          h(
            'div',
            { className: 'wr-yearbar', role: 'group', 'aria-label': t('dash.heat.year'), 'data-heat-year': String(activeYear) },
            h('button', { type: 'button', 'aria-label': t('dash.heat.year'), disabled: yearIndex >= years.length - 1, onClick: () => setYear(years[Math.min(years.length - 1, yearIndex + 1)]) }, '‹'),
            h('strong', null, String(activeYear)),
            h('button', { type: 'button', 'aria-label': t('dash.heat.year'), disabled: yearIndex <= 0, onClick: () => setYear(years[Math.max(0, yearIndex - 1)]) }, '›'),
          ),
        ),
        failed || (days !== null && Object.keys(days).length === 0)
          ? h('div', { className: 'wr-muted' }, t('dash.heat.empty'))
          : loading
            ? h('div', { className: 'wr-muted' }, t('dash.heat.loading', { year: activeYear }))
            : h(Heatmap, { year: activeYear, days: days || {} }),
      )


      return h(
        'div',
        null,
        yearCard,
        heatCard,
        h(
          'div',
          { className: 'wr-split wr-section' },
          h('div', { className: 'wr-card wr-card-dash' }, h('h3', { className: 'wr-section-title' }, t('dash.month')), h(MonthChart, { values: monthly, year, activeIndex: isCurrent ? new Date().getMonth() : -1 })),
          h('div', { className: 'wr-card wr-card-dash' }, h('h3', { className: 'wr-section-title' }, t('dash.category')), h(BarList, { items: categories })),
        ),
        h(
          'div',
          { className: 'wr-split wr-section' },
          h(
            'div',
            { className: 'wr-card wr-card-dash' },
            h('h3', { className: 'wr-section-title' }, t('dash.top')),
            top.length === 0
              ? h('div', { className: 'wr-muted' }, '—')
              : h(
                  'div',
                  { className: 'wr-list' },
                  top.map((item, index) =>
                    h(
                      'div',
                      { className: 'wr-row', key: `${item.title}-${index}` },
                      h('div', { className: 'wr-row-rank' }, String(index + 1)),
                      h('div', { className: 'wr-row-cover' }, h(Cover, { book: item })),
                      h('div', { className: 'wr-row-main' }, h('div', { className: 'wr-row-title' }, item.title), h('div', { className: 'wr-row-sub' }, item.author || '')),
                      h('div', { className: 'wr-row-tail' }, fmtDuration(item.readTime)),
                    ),
                  ),
                ),
          ),
          h(
            'div',
            { className: 'wr-card wr-card-dash' },
            h('h3', { className: 'wr-section-title' }, t('dash.author')),
            authors.length === 0
              ? h('div', { className: 'wr-muted' }, '—')
              : h(
                  'div',
                  { className: 'wr-list' },
                  authors.map((item, index) =>
                    h(
                      'div',
                      { className: 'wr-row', key: `${item.name}-${index}` },
                      h('div', { className: 'wr-row-rank' }, String(index + 1)),
                      h('div', { className: 'wr-row-main' }, h('div', { className: 'wr-row-title' }, item.name), h('div', { className: 'wr-row-sub' }, `${item.count} 本`)),
                      h('div', { className: 'wr-row-tail' }, item.readTime || ''),
                    ),
                  ),
                ),
          ),
        ),
        h(
          'div',
          { className: 'wr-split wr-section' },
          h(
            'div',
            { className: 'wr-card wr-card-dash' },
            h('h3', { className: 'wr-section-title' }, t('dash.readRate')),
            readRate === null
              ? h('div', { className: 'wr-muted' }, '—')
              : h(
                  'div',
                  { className: 'wr-flex', style: { gap: '18px', alignItems: 'center' } },
                  h(Ring, { value: readRate, caption: t('dash.readRate'), label: t('dash.readRate') }),
                  h(
                    'div',
                    { className: 'wr-list', style: { flex: 1, minWidth: 0 } },
                    h('div', { className: 'wr-row' }, h('div', { className: 'wr-row-main' }, h('div', { className: 'wr-row-title' }, t('dash.text')), h('div', { className: 'wr-row-sub' }, fmtDuration(stats.wrReadTime)))),
                    h('div', { className: 'wr-row' }, h('div', { className: 'wr-row-main' }, h('div', { className: 'wr-row-title' }, t('dash.audio')), h('div', { className: 'wr-row-sub' }, fmtDuration(stats.wrListenTime)))),
                  ),
                ),
          ),
          h(
            'div',
            { className: 'wr-card wr-card-dash' },
            h('h3', { className: 'wr-section-title' }, t('dash.hour'), h('span', { className: 'wr-section-hint' }, t('dash.hourHint'))),
            h(HourChart, { values: overall.preferTime || [] }),
          ),
        ),
        isCurrent
          ? h('div', { className: 'wr-stats wr-section' }, ['weekly', 'monthly'].map((key) => h(PeriodCard, { key, label: t(`dash.period.${key}`), period: dashboard[key] || {} })))
          : null,
      )
    }

    function ShelfView(props) {
      const data = props.data || {}
      const books = Array.isArray(data.books) ? data.books : []
      const categories = Array.isArray(data.categories) ? data.categories : []
      const [category, setCategory] = useState('all')
      const [query, setQuery] = useState('')
      const [sort, setSort] = useState('recent')
      const [year, setYear] = useState('all')
      // 视图模式存在 config.json 里：父级把 state.shelfView 传下来，切换时再写回宿主。
      // 读不到、或值不认识，一律按卡片渲染 —— 旧配置不该把人关在空列表里。
      const [mode, setMode] = useState(props.shelfView === 'list' ? 'list' : 'card')
      // state lands after the first paint: when the stored mode arrives (or another
      // window changes it) the toggle follows, so a refresh really does keep it.
      useEffect(() => {
        setMode(props.shelfView === 'list' ? 'list' : 'card')
      }, [props.shelfView])
      const [onlyNotes, setOnlyNotes] = useState(false)
      const [onlyThoughts, setOnlyThoughts] = useState(false)
      // Keep as the 8th useState so render-smoke hookSeeds order stays intact.
      const [archiveName, setArchiveName] = useState('all')

      const pickMode = (next) => {
        const name = next === 'list' ? 'list' : 'card'
        setMode(name)
        if (props.onShelfView) props.onShelfView(name)
      }

      // 明细优先：data.notes 里 kind==='note' 的条目、data.thoughts 按 bookId 聚合。
      // 书对象上的计数只在这些明细整块缺席时兜底 —— 列表列、卡片角标、筛选与
      // 分类 chip 因此共用同一个数，不会一处 5 一处 3。
      const noteIndex = useMemo(() => {
        const index = new Map()
        const list = Array.isArray(data.notes) ? data.notes : []
        for (const item of list) {
          if (!item || item.kind !== 'note' || !item.bookId) continue
          index.set(item.bookId, (index.get(item.bookId) || 0) + 1)
        }
        return index
      }, [data.notes])
      const thoughtIndex = useMemo(() => {
        const index = new Map()
        const list = Array.isArray(data.thoughts) ? data.thoughts : []
        for (const item of list) {
          if (!item || !item.bookId) continue
          index.set(item.bookId, (index.get(item.bookId) || 0) + 1)
        }
        return index
      }, [data.thoughts])
      const hasNoteDetail = Array.isArray(data.notes)
      const hasThoughtDetail = Array.isArray(data.thoughts)
      const notesOf = (book) => (hasNoteDetail ? noteIndex.get(book.bookId) || 0 : book.noteCount || 0)
      const thoughtsOf = (book) => (hasThoughtDetail ? thoughtIndex.get(book.bookId) || 0 : Number(book.thoughtCount) || 0)
      const recentOf = (book) => Number(book.readUpdateTime || book.lastNoteTime) || 0

      // Every book is filed under the year it was last read, so the shelf can be
      // browsed year by year. Books that were never opened have no year (0).
      const bookYear = (book) => {
        const stamp = recentOf(book)
        return stamp > 0 ? new Date(stamp * 1000).getFullYear() : 0
      }
      const yearOptions = useMemo(() => {
        const counts = new Map()
        for (const book of books) {
          const value = bookYear(book)
          counts.set(value, (counts.get(value) || 0) + 1)
        }
        return Array.from(counts.entries())
          .sort((a, b) => b[0] - a[0])
          .map(([value, count]) => ({ value: String(value), count }))
      }, [books])
      const yearScope = useMemo(() => {
        if (year === 'all') return books
        return books.filter((book) => String(bookYear(book)) === year)
      }, [books, year])
      const chipCounts = useMemo(() => {
        const counts = new Map()
        for (const book of yearScope) {
          const group = book.group || '其他'
          counts.set(group, (counts.get(group) || 0) + 1)
        }
        return counts
      }, [yearScope])

      const archives = useMemo(() => {
        const list = Array.isArray(data.archives) ? data.archives : []
        return list.filter((item) => item && item.name && Array.isArray(item.bookIds) && item.bookIds.length > 0)
      }, [data.archives])
      const archiveIndex = useMemo(() => {
        const map = new Map()
        for (const item of archives) {
          map.set(item.name, new Set(item.bookIds.map(String)))
        }
        return map
      }, [archives])
      const archiveCounts = useMemo(() => {
        const counts = new Map()
        for (const item of archives) {
          const idSet = archiveIndex.get(item.name)
          if (!idSet) continue
          counts.set(item.name, yearScope.filter((book) => idSet.has(String(book.bookId))).length)
        }
        return counts
      }, [archives, archiveIndex, yearScope])

      // 卡片和列表共用这一份 filtered：筛选（分类/年份/书单/搜索/快捷筛选）先算完，
      // 排序只改顺序、不改成员，所以两种视图看到的是同一批书。
      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        const activeArchive = archiveName !== 'all' ? archiveIndex.get(archiveName) || null : null
        const list = yearScope.filter((book) => {
          if (activeArchive && !activeArchive.has(String(book.bookId))) return false
          if (category !== 'all' && (book.group || '其他') !== category) return false
          if (onlyNotes && notesOf(book) === 0) return false
          if (onlyThoughts && thoughtsOf(book) === 0) return false
          if (needle === '') return true
          if (contains(book.title, needle) || contains(book.author, needle) || contains(book.category, needle) || contains(book.group, needle)) return true
          return String(bookYear(book)).includes(needle)
        })
        const sorted = list.slice()
        if (sort === 'title') sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN'))
        else if (sort === 'notes') sorted.sort((a, b) => notesOf(b) - notesOf(a))
        else if (sort === 'thoughts') sorted.sort((a, b) => thoughtsOf(b) - thoughtsOf(a))
        else sorted.sort((a, b) => recentOf(b) - recentOf(a))
        return sorted
      }, [yearScope, archiveName, archiveIndex, category, query, onlyNotes, onlyThoughts, sort])

      const headCell = (key, labelKey, className) =>
        h(
          'th',
          {
            key,
            className: className ? className + ' wr-sortable' : 'wr-sortable',
            scope: 'col',
            'data-sort': key,
            'aria-sort': sort === key ? 'descending' : 'none',
            onClick: () => setSort(key),
          },
          t(labelKey),
        )

      const toolbar = h(
        'div',
        { className: 'wr-toolbar' },
        h('input', { className: 'wr-input', style: { width: '240px' }, placeholder: t('shelf.search'), value: query, onChange: (event) => setQuery(event.target.value) }),
        h(
          'select',
          { className: 'wr-select', value: sort, onChange: (event) => setSort(event.target.value) },
          h('option', { value: 'recent' }, t('shelf.sort.recent')),
          h('option', { value: 'notes' }, t('shelf.sort.notes')),
          h('option', { value: 'thoughts' }, t('shelf.sort.thoughts')),
          h('option', { value: 'title' }, t('shelf.sort.title')),
        ),
        h(
          'select',
          { className: 'wr-select', style: { maxWidth: '150px' }, title: t('shelf.yearHint'), value: year, onChange: (event) => setYear(event.target.value) },
          h('option', { value: 'all' }, t('shelf.yearAll')),
          yearOptions.map((item) => h('option', { key: item.value, value: item.value }, (item.value === '0' ? t('shelf.yearNone') : item.value) + ' · ' + item.count)),
        ),
        archives.length > 0
          ? h(
              'select',
              { className: 'wr-select wr-archive-select', title: t('shelf.archiveHint'), value: archiveName, onChange: (event) => setArchiveName(event.target.value) },
              h('option', { value: 'all' }, t('shelf.archiveAll')),
              archives.map((item) => h('option', { key: item.name, value: item.name }, item.name + ' · ' + (archiveCounts.get(item.name) || 0))),
            )
          : null,
        h('div', { className: 'wr-toolbar-fill' }),
        h(
          'div',
          { className: 'wr-seg', role: 'group', 'aria-label': t('shelf.view.label') },
          h('button', { type: 'button', 'data-view': 'card', 'data-active': mode === 'card', 'aria-pressed': mode === 'card', onClick: () => pickMode('card') }, t('shelf.view.card')),
          h('button', { type: 'button', 'data-view': 'list', 'data-active': mode === 'list', 'aria-pressed': mode === 'list', onClick: () => pickMode('list') }, t('shelf.view.list')),
        ),
        h('span', { className: 'wr-muted' }, t('shelf.count', { count: filtered.length })),
      )

      const noteHits = yearScope.filter((book) => notesOf(book) > 0).length
      const thoughtHits = yearScope.filter((book) => thoughtsOf(book) > 0).length
      const quickFilters =
        mode === 'list'
          ? h(
              'div',
              { className: 'wr-chips', style: { marginBottom: '12px' } },
              h('button', { className: 'wr-chip', type: 'button', 'data-active': onlyNotes, onClick: () => setOnlyNotes(!onlyNotes) }, t('shelf.filter.notes') + ' ' + fmtCount(noteHits)),
              h('button', { className: 'wr-chip', type: 'button', 'data-active': onlyThoughts, onClick: () => setOnlyThoughts(!onlyThoughts) }, t('shelf.filter.thoughts') + ' ' + fmtCount(thoughtHits)),
            )
          : null

      const list =
        mode === 'list'
          ? h(
              'div',
              { className: 'wr-table-wrap' },
              h(
                'table',
                { className: 'wr-table wr-shelf-table' },
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h('th', { className: 'wr-col-cover', scope: 'col', 'aria-label': t('shelf.list.cover') }),
                    headCell('title', 'shelf.list.title', 'wr-col-title'),
                    h('th', { className: 'wr-col-author', scope: 'col' }, t('shelf.list.author')),
                    h('th', { className: 'wr-col-category', scope: 'col' }, t('shelf.list.category')),
                    headCell('notes', 'shelf.list.notes', 'wr-col-notes'),
                    headCell('thoughts', 'shelf.list.thoughts', 'wr-col-thoughts'),
                    headCell('recent', 'shelf.list.recent', 'wr-col-recent'),
                    h('th', { scope: 'col' }, t('shelf.list.action')),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  filtered.map((book) =>
                    h(
                      'tr',
                      { key: book.bookId, 'data-book': book.bookId },
                      h('td', { className: 'wr-col-cover' }, h('div', { className: 'wr-cover-sm' }, h(Cover, { book }))),
                      h('td', { className: 'wr-col-title' }, h('button', { className: 'wr-link', type: 'button', onClick: () => props.onOpenBook && props.onOpenBook(book) }, book.title || t('book.untitled'))),
                      h('td', { className: 'wr-col-author' }, book.author || '—'),
                      h('td', { className: 'wr-col-category' }, book.group || '其他'),
                      h('td', { className: 'wr-col-notes' }, fmtCount(notesOf(book))),
                      h('td', { className: 'wr-col-thoughts' }, fmtCount(thoughtsOf(book))),
                      h('td', { className: 'wr-col-recent' }, recentOf(book) > 0 ? fmtDate(recentOf(book)) : '—'),
                      h('td', null, h('button', { className: 'wr-btn wr-btn-quiet', type: 'button', onClick: () => props.onOpenBook && props.onOpenBook(book) }, t('shelf.list.open'))),
                    ),
                  ),
                ),
              ),
            )
          : h('div', { className: 'wr-grid' }, filtered.map((book) => h(BookCard, { key: book.bookId, book, noteCount: notesOf(book), thoughtCount: thoughtsOf(book), onOpen: props.onOpenBook })))

      return h(
        'div',
        null,
        toolbar,
        h(
          'div',
          { className: 'wr-chips', style: { marginBottom: '16px' } },
          h('button', { className: 'wr-chip', type: 'button', 'data-active': category === 'all', onClick: () => setCategory('all') }, t('shelf.all') + ' ' + yearScope.length),
          categories
            .filter((item) => (chipCounts.get(item.name) || 0) > 0)
            .map((item) =>
              h('button', { key: item.name, className: 'wr-chip', type: 'button', 'data-active': category === item.name, onClick: () => setCategory(item.name) }, item.name + ' ' + (chipCounts.get(item.name) || 0)),
            ),
        ),
        quickFilters,
        filtered.length === 0 ? h('div', { className: 'wr-empty' }, h('strong', null, t('shelf.empty'))) : list,
      )
    }
    /** Clipboard write with a fallback for webviews without the async API. */
    async function copyText(text) {
      const value = String(text || '')
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(value)
          return true
        }
      } catch {
        // fall through to the legacy path
      }
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.top = '-1000px'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(area)
        return ok
      } catch {
        return false
      }
    }

    function CopyButton(props) {
      const [done, setDone] = useState(false)
      const timer = useRef(0)
      useEffect(
        () => () => {
          if (timer.current) clearTimeout(timer.current)
        },
        [],
      )
      const onCopy = async (event) => {
        if (event && event.stopPropagation) event.stopPropagation()
        const ok = await copyText(props.text)
        if (!ok) return
        setDone(true)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => setDone(false), 1400)
      }
      return h(
        'button',
        { className: 'wr-copy', type: 'button', 'data-done': done, 'aria-label': t('action.copy'), onClick: onCopy },
        done ? t('action.copied') : t('action.copy'),
      )
    }

    /** Text with every case-insensitive hit of `needle` wrapped in <mark>. */
    function MarkedText(props) {
      const text = String(props.text || '')
      const needle = String(props.needle || '').toLowerCase()
      const className = props.className
      if (needle === '') return h('p', { className }, text)
      const lower = text.toLowerCase()
      const parts = []
      let at = 0
      let index = lower.indexOf(needle)
      let key = 0
      while (index >= 0) {
        if (index > at) parts.push(text.slice(at, index))
        parts.push(h('mark', { key: `hit${key}`, className: 'wr-mark' }, text.slice(index, index + needle.length)))
        key += 1
        at = index + needle.length
        index = lower.indexOf(needle, at)
      }
      if (at < text.length) parts.push(text.slice(at))
      return h('p', { className }, parts)
    }

    /** The small circle that puts a card into a batch export. */
    function PickButton(props) {
      return h(
        'button',
        {
          className: 'wr-pick',
          type: 'button',
          'data-on': props.on ? 'true' : 'false',
          'aria-label': t('export.select'),
          title: t('export.select'),
          onClick: (event) => {
            if (event && event.stopPropagation) event.stopPropagation()
            if (typeof props.onChange === 'function') props.onChange()
          },
        },
        props.on ? '✓' : '',
      )
    }

    // --------------------------------------------------------------- thinking
    /**
     * The source pack: everything the model needs to answer well, and nothing
     * else. Labels say what each part IS, so the reply can tell the book's
     * words from mine.
     */
    const THINK_LIMITS = { body: 600, context: 3, contextEach: 200 }

    /**
     * F-29: what a source IS. A 金句 material is the book's words, not mine — the
     * pack has to say so, or the model writes in my voice about someone else's line.
     */
    const PACK_KIND_KEYS = {
      note: 'think.packKindNote',
      thought: 'think.packKindThought',
      response: 'think.packKindResponse',
      material: 'think.packKindMaterial',
    }

    /** Anything we cannot classify degrades to 「我整理的素材」: never pose as the book or as me. */
    function packKindOf(kind) {
      const name = String(kind || '')
      return PACK_KIND_KEYS[name] ? name : 'material'
    }

    /** Only the six real types get a parenthesised name; a made-up type stays neutral. */
    function materialTypeKnown(type) {
      const name = String(type || '')
      return MATERIAL_TYPES.some((item) => item[0] === name)
    }

    /**
     * F-32: 素材有作者身份。`authorType === 'ai'` 表示这条素材是我采纳了 AI 回应之后整理出来的，
     * 不是我自己敲的字；进模型时必须与自写素材分开，否则模型会把 AI 的话当我的观点复述。
     * 只认严格的 'ai'：缺失、大小写不对、写错值，一律按我自己写的处理——宁可漏标，不能误标。
     */
    function materialAuthorIsAI(authorType) {
      return String(authorType || '') === 'ai'
    }

    function packKindLabel(kind, type, authorType) {
      const name = packKindOf(kind)
      if (name !== 'material') return t(PACK_KIND_KEYS[name])
      const role = t(materialAuthorIsAI(authorType) ? 'think.packKindMaterialAI' : PACK_KIND_KEYS.material)
      if (!materialTypeKnown(type)) return role
      return t('think.packKindMaterialOf', {
        role,
        type: t(materialTypeKey(String(type || ''))),
      })
    }

    function buildSourcePack(input) {
      const entry = input && input.entry ? input.entry : {}
      const kind = packKindOf(input && input.kind)
      const type = String((input && input.type) || '')
      // F-32: 只有素材需要区分作者身份；其余三类没有这个概念（回应本身就是 AI 的，标签已写明）。
      const authorType = kind === 'material' && materialAuthorIsAI(input && input.authorType) ? 'ai' : ''
      const context = Array.isArray(input && input.context) ? input.context : []
      const question = String((input && input.question) || '').trim()
      const title = String(entry.bookTitle || '').trim()
      const author = String(entry.author || '').trim()
      const chapter = String((kind === 'note' ? entry.chapterTitle : entry.chapterName) || '').trim()
      const lines = [t('think.packHead')]
      lines.push(`${t('think.packBook')}${title === '' ? t('think.packUnknown') : `《${title}》`}`)
      if (author !== '') lines.push(`${t('think.packAuthor')}${author}`)
      if (chapter !== '') lines.push(`${t('think.packChapter')}${chapter}`)
      lines.push(`${t('think.packKind')}${packKindLabel(kind, type, authorType)}`)
      if (entry.createTime) lines.push(`${t('think.packTime')}${fmtDateTime(entry.createTime)}`)
      lines.push('')
      if (kind === 'note') {
        lines.push(t('think.packOriginal'))
        lines.push(`> ${clip(String(entry.text || '').trim(), THINK_LIMITS.body)}`)
      } else if (kind === 'thought') {
        lines.push(t('think.packMine'))
        lines.push(clip(String(entry.content || '').trim(), THINK_LIMITS.body))
      } else if (kind === 'response') {
        lines.push(t('think.packAdopted'))
        lines.push(clip(String(entry.content || entry.text || '').trim(), THINK_LIMITS.body))
      } else {
        // F-32: 「我整理的素材：」是自写素材的说法；AI 采纳来的素材要有自己的抬头，
        // 否则正文与自写素材挤在同一个标签下，模型分不清哪句是它自己说的。
        lines.push(t(authorType === 'ai' ? 'think.packFiledAI' : 'think.packFiled'))
        lines.push(clip(String(entry.content || entry.text || '').trim(), THINK_LIMITS.body))
      }
      const used = context.slice(0, THINK_LIMITS.context)
      if (used.length > 0) {
        lines.push('')
        const labelled = used.some((item) => item && item.kind)
        lines.push(
          labelled
            ? t('think.packContextMixed', { count: String(used.length) })
            : t('think.packContext', { count: String(used.length) }),
        )
        for (let index = 0; index < used.length; index += 1) {
          const item = used[index] || {}
          const text = clip(String(item.text || item.content || '').trim(), THINK_LIMITS.contextEach)
          lines.push(item.kind ? `${index + 1}. ${packKindLabel(item.kind, item.type, item.authorType)}：${text}` : `${index + 1}. ${text}`)
        }
      }
      lines.push('')
      lines.push(t('think.packFoot'))
      if (question !== '') {
        lines.push('')
        lines.push(question)
      }
      return lines.join('\n')
    }

    /**
     * F-23: one paragraph source -> the shape buildSourcePack understands. The
     * pack is the only thing the model sees, so a material grounds the draft by
     * its own text and a highlight keeps its chapter.
     */
    function paragraphSourceEntry(sourceId, ctx) {
      const kind = sourceKind(sourceId)
      const raw = sourceRawId(sourceId)
      const lookup = (ctx && ctx.lookup) || {}
      const table = lookup[kind]
      const hit = table && typeof table.get === 'function' ? table.get(raw) : null
      if (!hit) return null
      const titleOf = ctx && typeof ctx.titleOf === 'function' ? ctx.titleOf : () => ''
      if (kind === 'note') return { kind: 'note', entry: hit }
      if (kind === 'thought') {
        return {
          kind: 'thought',
          entry: {
            content: hit.content,
            bookTitle: titleOf(hit.bookId),
            chapterName: hit.chapterName,
            createTime: hit.createTime,
          },
        }
      }
      if (kind === 'response') {
        return {
          kind: 'response',
          entry: { content: hit.text, bookTitle: hit.bookTitle, author: hit.author, createTime: hit.adoptedAt },
        }
      }
      return {
        kind: 'material',
        type: String(hit.type || ''),
        // F-32: 素材的作者身份一路透传到 pack，别在成包时抹掉。
        authorType: materialAuthorIsAI(hit.authorType) ? 'ai' : '',
        entry: { content: hit.text, bookTitle: hit.bookTitle, author: hit.author, createTime: hit.createdAt },
      }
    }

    /** The paragraph's own sources, in pack form. Empty when nothing resolves. */
    function buildParagraphPack(input) {
      const sourceIds = Array.isArray(input && input.sourceIds) ? input.sourceIds : []
      const list = []
      for (const sourceId of sourceIds) {
        const hit = paragraphSourceEntry(sourceId, input)
        if (hit) list.push(hit)
      }
      if (list.length === 0) return ''
      const primary = list[0]
      const context = list.slice(1).map((item) => ({
        text: String(item.entry.content || item.entry.text || ''),
        kind: item.kind,
        type: item.type,
        authorType: item.authorType,
      }))
      return buildSourcePack({
        entry: primary.entry,
        kind: primary.kind,
        type: primary.type,
        authorType: primary.authorType,
        context,
      })
    }

/**
     * One chat turn: the host picks the model and streams text back as SSE.
     * A turn carries the source pack plus the earlier turns itself, so nothing
     * needs to be persisted between opens and every card stays independent.
     */
    async function streamChat(payload, onEvent, signal) {
      const response = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      })
      if (!response.ok) {
        let message = ''
        try {
          const data = await response.json()
          message = String((data && data.error) || '')
        } catch {
          message = ''
        }
        throw new Error(message || `HTTP ${response.status}`)
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let cut = buffer.indexOf('\n\n')
        while (cut >= 0) {
          const frame = buffer.slice(0, cut)
          buffer = buffer.slice(cut + 2)
          const line = frame.split('\n').find((item) => item.startsWith('data: '))
          if (line) {
            try {
              onEvent(JSON.parse(line.slice(6)))
            } catch {
              // A half frame is not worth failing an answer over.
            }
          }
          cut = buffer.indexOf('\n\n')
        }
      }
    }


    function NoteRow(props) {
      const note = props.note
      const open = typeof props.onOpen === 'function' ? props.onOpen : null
      const pick = typeof props.onToggle === 'function' ? h(PickButton, { on: Boolean(props.selected), onChange: props.onToggle }) : null
      // Batch selection owns the row while it is on: no per-card image button.
      const quote = typeof props.onQuote === 'function' ? props.onQuote : null
      const colorStyle = Number(note.colorStyle) || 0
      const deepUrl = bookmarkDeepLink(note.bookId, note.chapterUid, note.range)
      return h(
        'div',
        { className: 'wr-quote', 'data-focus': props.focus ? 'true' : 'false', 'data-clickable': open ? 'true' : 'false', 'data-picked': props.selected ? 'true' : 'false', 'data-color': colorStyle > 0 ? String(colorStyle) : undefined, title: open ? t('action.openBook') : undefined, onClick: open || undefined },
        pick,
        h(MarkedText, { className: 'wr-quote-text', text: note.text, needle: props.needle }),
        h(
          'div',
          { className: 'wr-quote-foot' },
          // Three columns on one baseline: source (shrinks with an ellipsis) /
          // date / the actions. Nothing wraps to a second line any more.
          h(
            'span',
            { className: 'wr-quote-src' },
            h('span', { className: 'wr-quote-book', title: note.bookTitle }, note.bookTitle || ''),
            note.chapterTitle ? h('span', { className: 'wr-quote-chapter', title: note.chapterTitle }, `· ${note.chapterTitle}`) : null,
          ),
          h(
            'div',
            { className: 'wr-quote-tail' },
            colorStyle > 0 ? h('span', { className: 'wr-color-dot', 'data-color': String(colorStyle), 'aria-hidden': 'true' }) : null,
            h('span', { className: 'wr-quote-date' }, fmtDate(note.createTime)),
            quote
              ? h(
                  'button',
                  {
                    className: 'wr-quote-img',
                    type: 'button',
                    title: t('quote.entry'),
                    onClick: (event) => {
                      if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                      quote(note)
                    },
                  },
                  t('quote.entry'),
                )
              : null,
            h(CopyButton, { text: note.text }),
          ),
        ),
      )
    }

    // A thought is the reader's own voice, so the card gives the text room:
    // wider line height, no clamped source label, and the left rail is a quiet
    // sage hairline instead of an accent bar. In the wall view the card has no
    // border at all and relies on spacing.
    const THOUGHT_CLAMP_CHARS = 220

    function ThoughtRow(props) {
      const thought = props.thought
      const open = typeof props.onOpen === 'function' ? props.onOpen : null
      const pick = typeof props.onToggle === 'function' ? h(PickButton, { on: Boolean(props.selected), onChange: props.onToggle }) : null
      const quote = typeof props.onQuote === 'function' ? props.onQuote : null
      const content = String(thought.content || '')
      const abstractText = String(thought.abstract || '').trim()
      const showAbstract = abstractText !== '' && abstractText !== content.trim()
      const deepUrl = bookmarkDeepLink(thought.bookId, thought.chapterUid, thought.range)
      const clampable = Boolean(props.wall) && content.length > THOUGHT_CLAMP_CHARS
      const [expanded, setExpanded] = useState(false)
      const [threadOpen, setThreadOpen] = useState(false)
      const context = Array.isArray(props.context) ? props.context : []
      const slice = context.slice(0, 6)
      const showClamped = clampable && !expanded
      return h(
        'div',
        { className: 'wr-thought', 'data-focus': props.focus ? 'true' : 'false', 'data-clickable': open ? 'true' : 'false', 'data-picked': props.selected ? 'true' : 'false', title: open ? t('action.openBook') : undefined, onClick: open || undefined },
        pick,
        // 顶部一行：书名 + 时间。想法卡先说「哪本书、什么时候」，再进正文；
        // 章节名不再重复（同章划线在下面的上下文里自己带章节）。
        h(
          'div',
          { className: 'wr-thought-meta' },
          h('span', { className: 'wr-thought-book', title: thought.bookTitle }, thought.bookTitle || ''),
          h('span', { className: 'wr-thought-time' }, fmtDate(thought.createTime)),
        ),
        showAbstract ? h('div', { className: 'wr-thought-abstract' }, abstractText) : null,
        h(MarkedText, { className: showClamped ? 'wr-quote-text wr-clamp' : 'wr-quote-text', text: content, needle: props.needle }),
        clampable
          ? h(
              'button',
              {
                className: 'wr-more',
                type: 'button',
                onClick: (event) => {
                  if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                  setExpanded(!expanded)
                },
              },
              expanded ? t('thought.collapse') : t('thought.expand', { count: String(content.length - THOUGHT_CLAMP_CHARS) }),
            )
          : null,
        h(
          'div',
          { className: 'wr-quote-foot wr-thought-foot' },
          // 同章划线是卡底的第二个动作：和「书摘 / 复制」同一行，
          // 展开后的上下文面板接在这一行之后（DOM 顺序＝阅读顺序）。
          slice.length === 0 || threadOpen
            ? null
            : h(
                'button',
                {
                  className: 'wr-thread-toggle',
                  type: 'button',
                  'aria-expanded': threadOpen ? 'true' : 'false',
                  onClick: (event) => {
                    if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                    setThreadOpen(!threadOpen)
                  },
                },
                t('thought.contextToggle', { count: String(context.length) }),
              ),
          h(
            'div',
            { className: 'wr-quote-tail' },
            quote
              ? h(
                  'button',
                  {
                    className: 'wr-quote-img',
                    type: 'button',
                    title: t('quote.entry'),
                    onClick: (event) => {
                      if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                      quote(thought)
                    },
                  },
                  t('quote.entry'),
                )
              : null,
            h(CopyButton, { text: content }),
          ),
        ),
        // WeRead does not link a thought to the exact highlight it answers, so
        // this is chapter-level context only, labelled as such.
        threadOpen && slice.length !== 0
          ? h(
                'div',
                { className: 'wr-thread-pop' },
                h(
                  'div',
                  { className: 'wr-thread-pop-head' },
                  h('span', { className: 'wr-thread-pop-title' }, t('thought.contextTitle')),
                  h(
                    'button',
                    {
                      className: 'wr-thread-pop-close',
                      type: 'button',
                      'aria-label': t('action.dismiss'),
                      onClick: (event) => {
                        if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                        setThreadOpen(false)
                      },
                    },
                    '×',
                  ),
                ),
                h(
                  'div',
                  { className: 'wr-thread-pop-body' },
                  slice.map((note) =>
                    h(
                      'div',
                      { className: 'wr-thread-item', key: note.id },
                      h('p', { className: 'wr-thread-quote' }, String(note.text || '').slice(0, 300)),
                      note.chapterTitle ? h('span', { className: 'wr-thread-chapter' }, `《${note.chapterTitle}》`) : null,
                    )),
                ),
              )
          : null,
      )
    }


    // ------------------------------------------------------------ quote card
    //
    // One excerpt -> one PNG. Everything is painted off-screen at 2x or 3x so
    // the file stays crisp on a phone, and the four looks below are the only
    // styling input. Layout and painting are separate steps on purpose: the
    // wrap rules can then be asserted without a real canvas, which the smoke
    // harness does not have.
    //
    // Identity: the WeRead gateway exposes `/user` → { userVid, name, signature,
    // avatar }, so the byline uses the account nickname. The avatar is fetched by
    // the host (res.weread.qq.com → data URL) and painted into the card locally;
    // the card never links out to the remote image. When the account is unreachable
    // the byline degrades to 「本地书友」 with a visible note; the evidence lives in
    // docs/design-1.3.0-quote-image.md.

    const QUOTE_W = 900
    const QUOTE_H = 1200
    const QUOTE_MAX_LINES = 11
    const QUOTE_WATERMARK = '数字书房'
    const QUOTE_SERIF = '"Songti SC", "Noto Serif SC", "Source Han Serif SC", STSong, Georgia, serif'
    const QUOTE_SANS = '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", -apple-system, sans-serif'
    const QUOTE_STYLE_NAMES = { ancient: '古籍暗夜', ink: '墨底题签', moss: '纸感苔绿', plain: '极简留白' }
    // 字体全部免费/系统自带，不接商业字体：思源两款开源，楷体/仿宋是系统字体。
    // `rail` 是竖排题签的步进系数——楷/仿宋字面窄，步进收紧才不散；思源黑体略宽，
    // 步进放大一点免得叠字。字体未安装时浏览器按 font-family 链自动回退到宋体/黑体。
    const QUOTE_FONTS = [
      {
        id: 'song',
        labelKey: 'quote.font.song',
        family: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", STSong, SimSun, serif',
        serif: true,
        rail: 1,
      },
      {
        id: 'hei',
        labelKey: 'quote.font.hei',
        family: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
        serif: false,
        rail: 1.02,
      },
      {
        id: 'kai',
        labelKey: 'quote.font.kai',
        family: '"Kaiti SC", KaiTi, STKaiti, 楷体, serif',
        serif: true,
        rail: 0.96,
      },
      {
        id: 'fang',
        labelKey: 'quote.font.fang',
        family: 'FangSong, STFangsong, 仿宋, serif',
        serif: true,
        rail: 0.93,
      },
    ]
    // 每套样式的默认字体；用户手动选过字体后，切样式不再覆盖。
    const QUOTE_FONT_PRESET = { ancient: 'song', ink: 'song', moss: 'kai', plain: 'hei' }
    const quoteFont = (id) => QUOTE_FONTS.find((font) => font.id === id) || QUOTE_FONTS[0]
    const quoteStyleFont = (styleId) => QUOTE_FONT_PRESET[styleId] || QUOTE_FONTS[0].id

    // Four palettes, four frames. `frame` is the card rectangle and `content`
    // the text column inside it, so the painter never guesses geometry.
    const QUOTE_STYLES = [
      {
        id: 'ancient',
        labelKey: 'quote.style.ancient',
        serif: true,
        bg: '#0e0c0a',
        card: '#191612',
        outer: '#6c5838',
        inner: '#8c724a',
        ink: '#f3e8d2',
        sub: '#bfb093',
        accent: '#d4b26f',
        watermark: '#8c7c5e',
        frame: { x: 42, y: 42, w: 816, h: 1116 },
        pad: 62,
        content: { x: 108, w: 684 },
        double: true,
        corners: true,
        texture: 'dark',
        rules: true,
      },
      {
        id: 'ink',
        labelKey: 'quote.style.ink',
        serif: true,
        bg: '#131716',
        card: '#1d2321',
        outer: '#586660',
        inner: '#6e7f77',
        ink: '#f1efe7',
        sub: '#b6bfb2',
        accent: '#a9c39f',
        seal: '#b85647',
        watermark: '#8c9888',
        frame: { x: 44, y: 44, w: 812, h: 1112 },
        pad: 62,
        content: { x: 284, w: 528 },
        double: false,
        texture: 'dark',
        vertical: true,
        rail: 214,
        railFill: 'rgba(218,224,212,0.055)',
      },
      {
        id: 'moss',
        labelKey: 'quote.style.moss',
        serif: true,
        bg: '#dfe1d6',
        card: '#f6f4ea',
        outer: '#9ca88f',
        inner: '#b4bfa6',
        ink: '#212b24',
        sub: '#4d5c48',
        accent: '#3e6340',
        watermark: '#6b7964',
        frame: { x: 42, y: 42, w: 816, h: 1116 },
        pad: 62,
        content: { x: 108, w: 684 },
        double: false,
        texture: 'light',
        rules: true,
      },
      {
        id: 'plain',
        labelKey: 'quote.style.plain',
        serif: false,
        bg: '#f0f0ec',
        card: '#ffffff',
        outer: '#c2c2ba',
        inner: '#b4b4aa',
        ink: '#141417',
        sub: '#484850',
        accent: '#1d2430',
        watermark: '#5c5c66',
        frame: { x: 26, y: 26, w: 848, h: 1148 },
        thinFrame: true,
        pad: 68,
        content: { x: 94, w: 712 },
        double: false,
        rules: true,
      },
    ]

    function quoteStyle(styleId) {
      return QUOTE_STYLES.find((style) => style.id === styleId) || QUOTE_STYLES[0]
    }

    // Measuring without a canvas: the smoke harness has no 2D context, so the
    // fallback counts a CJK glyph as one em and everything else as 0.55em. It
    // only runs where no context exists, which keeps the wrap rules testable
    // instead of skipped.
    let quoteMeasureCtx = null
    let quoteMeasureProbed = false

    function quoteFontSize(font) {
      const match = /(\d+(?:\.\d+)?)px/.exec(String(font || ''))
      return match ? Number(match[1]) : 32
    }

    const QUOTE_WIDE = /[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/

    function quoteFallbackWidth(text, font) {
      const size = quoteFontSize(font)
      let width = 0
      for (const char of String(text || '')) width += QUOTE_WIDE.test(char) ? size : size * 0.55
      return width
    }

    function quoteMeasure(text, font) {
      try {
        if (!quoteMeasureProbed && typeof document !== 'undefined' && typeof document.createElement === 'function') {
          quoteMeasureProbed = true
          const probe = document.createElement('canvas')
          quoteMeasureCtx = probe && typeof probe.getContext === 'function' ? probe.getContext('2d') : null
        }
        if (quoteMeasureCtx) {
          quoteMeasureCtx.font = font
          return quoteMeasureCtx.measureText(String(text || '')).width
        }
      } catch {
        quoteMeasureCtx = null
      }
      return quoteFallbackWidth(text, font)
    }

    /**
     * The byline on a card. `user` is the account profile the host read from the
     * WeRead gateway (`/user` → name + avatar). The host downloads the picture and
     * hands it over as a data URL, so only an inline image is ever drawn here: a
     * remote `<img>` would taint the card canvas and `toBlob` would then throw. A
     * missing nickname degrades to 「本地书友」 rather than an invented name.
     */
    function quoteIdentityOf(user) {
      const source = user && typeof user === 'object' ? user : null
      const nickname = source && typeof source.nickname === 'string' ? source.nickname.trim() : ''
      const rawAvatar = source && typeof source.avatar === 'string' ? source.avatar.trim() : ''
      const avatar = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(rawAvatar) ? rawAvatar : ''
      const name = nickname === '' ? t('quote.bylineFallback') : nickname
      return { nickname: name, avatar, initial: name.slice(0, 1).toUpperCase(), fallback: nickname === '' }
    }

    function quoteCardModel(input) {
      const source = input && typeof input === 'object' ? input : {}
      const kind = source.kind === 'thought' ? 'thought' : 'note'
      const record = source.record && typeof source.record === 'object' ? source.record : {}
      const text = kind === 'thought' ? record.content || '' : record.text || ''
      const chapter = kind === 'thought' ? record.chapterName || '' : record.chapterTitle || ''
      const created = Number(record.createTime) || 0
      return {
        kind,
        text: String(text).trim(),
        bookTitle: String(source.bookTitle || record.bookTitle || '').trim(),
        author: String(source.author || record.author || '').trim(),
        chapter: String(chapter).trim(),
        createdAt: created,
        dateText: created > 0 ? fmtDate(created) : '',
        // A note can carry one thought from the same chapter; a thought card is
        // already the reader's own words, so it never gets a second voice.
        attached: kind === 'thought' ? '' : String(source.thoughtText || '').trim(),
        identity: quoteIdentityOf(source.user),
      }
    }

    const QUOTE_TOKEN = /[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]|[^\s\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]+/g

    function quoteEllipsis(line, measure, maxWidth) {
      let text = String(line || '').replace(/\s+$/, '')
      while (text.length > 0 && measure(`${text}…`) > maxWidth) text = text.slice(0, -1)
      return `${text}…`
    }

    // 连接符与收尾标点：一行/一列文字不能在它们后面断，否则「巴勃罗·」这样
    // 悬空的间隔号会被当成完整署名（真机截图里的截断 bug）。
    const QUOTE_JOINERS = new Set(['·', '•', '・', '‧', '∙', '-', '—', '–', '~', '～', '、', '，', ',', '；', ';', '：', ':', '/', '|', '　', ' '])
    // 国籍前缀：[智利] / ［智利］ / （美） / 【英】——空间不够时先摘掉它。
    const QUOTE_PREFIX = /^[\[［(（【〔][^\]］)）】〕]{1,10}[\]］)）】〕]\s*/
    const QUOTE_TAIL_STOP = /[\]］)）】〕」』》〉”’!！?？。．.]+$/

    /** 去掉国籍/朝代前缀；去掉后太短（如只剩一个字）就保留原样。 */
    function quoteStripPrefix(text) {
      const raw = String(text || '').trim()
      const stripped = raw.replace(QUOTE_PREFIX, '').trim()
      return Array.from(stripped).length >= 2 ? stripped : raw
    }

    /** 收尾安全：剥掉结尾的连接符、空白和孤立标点（保留成对闭合的括号/书名号）。 */
    function quoteTrimJoiners(chars) {
      const out = Array.from(chars || [])
      while (out.length > 0 && QUOTE_JOINERS.has(out[out.length - 1])) out.pop()
      let text = out.join('').replace(/[\s　]+$/, '')
      const pairs = [
        ['（', '）'],
        ['(', ')'],
        ['［', '］'],
        ['[', ']'],
        ['【', '】'],
        ['〔', '〕'],
        ['《', '》'],
        ['〈', '〉'],
        ['「', '」'],
        ['『', '』'],
      ]
      let changed = true
      while (changed && text.length > 0) {
        changed = false
        if (/[”’!！?？。．.]$/.test(text)) {
          text = text.slice(0, -1).replace(/[\s　]+$/, '')
          changed = true
          continue
        }
        const last = text[text.length - 1]
        const pair = pairs.find((item) => item[1] === last)
        if (pair) {
          let open = 0
          let close = 0
          for (const ch of text) {
            if (ch === pair[0]) open += 1
            else if (ch === pair[1]) close += 1
          }
          // 只有右括号多于左括号（截断或孤立尾符）时才剥掉；成对书名保留完整。
          if (close > open) {
            text = text.slice(0, -1).replace(/[\s　]+$/, '')
            changed = true
          }
        }
      }
      return Array.from(text)
    }

    /**
     * 单行裁切：放得下就原样；放不下按字裁到能塞进「…」，再退到整词边界并
     * 保证不以连接符收尾。`width` 是 (text) => px 的取宽函数。
     */
    function quoteFitLine(text, width, maxWidth, options) {
      const raw = String(text || '').replace(/\s+/g, ' ').trim()
      if (raw === '') return ''
      const limit = Math.max(1, Number(maxWidth) || 1)
      let measured = 0
      try {
        measured = width(raw)
      } catch {
        measured = 0
      }
      if (measured <= limit) return raw
      const chars = Array.from(raw)
      let keep = chars.length
      while (keep > 0) {
        const candidate = `${quoteTrimJoiners(chars.slice(0, keep)).join('')}…`
        let fits = false
        try {
          fits = width(candidate) <= limit
        } catch {
          fits = false
        }
        if (fits && candidate !== '…') return candidate
        keep -= 1
      }
      return options && options.allowEmpty ? '' : '…'
    }

    /**
     * 竖排列的排字计划：先按原字号铺满，放不下依次缩字号/缩字距、摘掉国籍前缀，
     * 最后才按整词截断加「…」。返回的 chars 永远不以连接符收尾。
     */
    function quoteColumnPlan(text, options) {
      const opts = options || {}
      const height = Math.max(0, Number(opts.height) || 0)
      const steps = (Array.isArray(opts.steps) && opts.steps.length ? opts.steps : [40]).map((step) => Number(step) || 40)
      const sizes = (Array.isArray(opts.sizes) && opts.sizes.length ? opts.sizes : [30]).map((size) => Number(size) || 30)
      const raw = String(text || '').trim()
      const rawChars = quoteTrimJoiners(Array.from(raw))
      const stripped = quoteStripPrefix(raw)
      const altChars = stripped !== raw ? quoteTrimJoiners(Array.from(stripped)) : null
      const attempt = (chars) => {
        for (let index = 0; index < steps.length; index += 1) {
          const step = steps[index]
          const capacity = Math.max(1, Math.floor(height / step))
          if (chars.length <= capacity) {
            return { chars, step, size: sizes[Math.min(index, sizes.length - 1)] || sizes[sizes.length - 1], truncated: false }
          }
        }
        return null
      }
      const fitRaw = rawChars.length === 0 ? null : attempt(rawChars)
      const fitAlt = altChars && altChars.length > 0 ? attempt(altChars) : null
      // 摘前缀能换来更大的字号就用摘过的；否则优先保留原文。
      if (fitRaw && (!fitAlt || fitAlt.step <= fitRaw.step)) return Object.assign(fitRaw, { stripped: false, hadPrefix: altChars !== null })
      if (fitAlt) return Object.assign(fitAlt, { stripped: true, hadPrefix: true })
      const step = steps[steps.length - 1]
      const size = sizes[sizes.length - 1] || 30
      const capacity = Math.max(2, Math.floor(height / step))
      const base = altChars && altChars.length > 0 ? altChars : rawChars
      const kept = quoteTrimJoiners(base.slice(0, Math.max(1, capacity - 1)))
      return { chars: kept.concat('…'), step, size, truncated: true, stripped: Boolean(altChars), hadPrefix: Boolean(altChars) }
    }

    /**
     * Greedy wrap that never exceeds `maxWidth` and never returns more than
     * `maxLines` lines. A single token wider than the column is broken by
     * character, so a pasted URL cannot push text off the card. The last kept
     * line gets an ellipsis and `dropped` counts the characters left out.
     */
    function wrapQuoteText(text, measure, maxWidth, maxLines) {
      const source = String(text || '').replace(/\s+/g, ' ').trim()
      const limit = Math.max(1, Math.floor(Number(maxLines) || 1))
      if (source === '') return { lines: [], truncated: false, dropped: 0 }
      const lines = []
      let line = ''
      let dropped = 0
      const flush = () => {
        lines.push(line)
        line = ''
      }
      const tokens = source.match(QUOTE_TOKEN) || []
      for (const token of tokens) {
        if (lines.length >= limit) {
          dropped += token.trim() === '' ? 0 : token.length
          continue
        }
        if (token.trim() === '' && line === '') continue
        if (measure(line + token) <= maxWidth) {
          line += token
          continue
        }
        if (line !== '') {
          flush()
          if (lines.length >= limit) {
            dropped += token.trim() === '' ? 0 : token.length
            continue
          }
        }
        if (measure(token) <= maxWidth) {
          line = token.trim() === '' ? '' : token
          continue
        }
        for (const char of token) {
          if (line !== '' && measure(line + char) > maxWidth) flush()
          if (lines.length >= limit) {
            dropped += 1
            continue
          }
          line += char
        }
      }
      if (line !== '' && lines.length < limit) lines.push(line)
      // 标点避头：行首不能落收尾标点（「，认领…」这种换行读起来像断句错），把它挂到
      // 上一行末尾，最多溢出一个字宽——纸书里的标点悬挂。
      const noStart = '，。、；：！？）》」』”’,.!?;:)'
      for (let index = 1; index < lines.length; index += 1) {
        while (lines[index] !== '' && noStart.includes(lines[index][0])) {
          lines[index - 1] += lines[index][0]
          lines[index] = lines[index].slice(1)
        }
      }
      for (let index = lines.length - 1; index >= 1; index -= 1) {
        if (lines[index] === '') lines.splice(index, 1)
      }
      if (lines.length > 0 && dropped > 0) lines[lines.length - 1] = quoteEllipsis(lines[lines.length - 1], measure, maxWidth)
      return { lines, truncated: dropped > 0, dropped }
    }

    /**
     * Pure geometry for one card: no canvas, no DOM. Returns every position and
     * line the painter needs, plus the truncation state the panel reports.
     */
    function quoteCardLayout(model, styleId, options) {
      const opts = options || {}
      const style = quoteStyle(styleId)
      const measure = typeof opts.measure === 'function' ? opts.measure : quoteMeasure
      const showIdentity = opts.showIdentity !== false
      const showChapter = opts.showChapter !== false
      const withThought = Boolean(opts.withThought) && String(model && model.attached ? model.attached : '') !== ''
      const frame = style.frame
      const top = frame === null ? 92 : frame.y + style.pad
      const bottom = frame === null ? QUOTE_H - 92 : frame.y + frame.h - style.pad
      const font = quoteFont(opts.font)
      const serif = font.family
      const thoughtSize = 24
      const thoughtFont = `${thoughtSize}px ${QUOTE_SANS}`
      const thoughtLeading = 40
      const vertical = Boolean(style.vertical)
      const headerH = showIdentity ? (vertical ? 78 : 84) : 0
      // 竖版是「信息区 / 正文区 / 署名区」三段式：正文区上沿压在 header 细线下方，
      // 下沿停在页脚细线上；正文从这片区域的 22% 处起排，行数变化只向下延伸，
      // 短诗不会整块漂到卡片正中，长文也不会压到署名区。
      const footerH = vertical ? 96 : 162
      const bodyTop = top + headerH + (vertical ? 20 : 20)
      const bodyBottom = vertical ? bottom - 100 : bottom - footerH - 18
      // 竖版把签名区留出来：章节名挂在正文下方，正文最多排到「页脚细线 - 64」。
      const chapterReserve = vertical ? 64 : 0
      const thoughtReserve = withThought ? thoughtLeading * 4 + 48 : 0
      const rawBodyText = String((model && model.text) || '').trim()
      const rawBodyLen = Array.from(rawBodyText).length
      // 短句适度放大字号并收紧行距，避免大片空白中单行正文显得单薄；长文回到 34px。
      const candidates = withThought
        ? [34]
        : vertical
          ? rawBodyLen <= 22
            ? [42, 38, 34]
            : rawBodyLen <= 52
              ? [38, 35, 34]
              : [34]
          : rawBodyLen <= 28
            ? [48, 42, 38, 34]
            : rawBodyLen <= 62
              ? [42, 38, 34]
              : rawBodyLen <= 112
                ? [38, 34]
                : [34]
      const maxLineBySize = { 48: 2, 42: 3, 38: 4, 35: 6, 34: QUOTE_MAX_LINES }
      let bodySize = 34
      let bodyFont = `${bodySize}px ${serif}`
      let bodyLeading = Math.round(bodySize * (font.serif ? 1.92 : 1.76))
      let available = Math.max(bodyLeading * 3, bodyBottom - bodyTop - thoughtReserve - chapterReserve)
      let maxLines = Math.max(3, Math.min(QUOTE_MAX_LINES, Math.floor(available / bodyLeading)))
      let wrapped = { lines: [], truncated: false, dropped: 0 }
      for (let i = 0; i < candidates.length; i += 1) {
        const size = candidates[i]
        const nextFont = `${size}px ${serif}`
        const nextLeading = Math.round(size * (font.serif ? (size >= 42 ? 1.76 : 1.92) : size >= 42 ? 1.64 : 1.76))
        const nextAvailable = Math.max(nextLeading * (size > 34 ? 2 : 3), bodyBottom - bodyTop - thoughtReserve - chapterReserve)
        const nextMaxLines = Math.max(size > 34 ? 2 : 3, Math.min(QUOTE_MAX_LINES, Math.floor(nextAvailable / nextLeading)))
        const nextWrapped = wrapQuoteText(rawBodyText, (text) => measure(text, nextFont), style.content.w, nextMaxLines)
        // 两行短句若包含中文停顿（分号/句号/逗号等），优先在接近中点的停顿处换行，避免拆开词组。
        if (!nextWrapped.truncated && nextWrapped.lines.length === 2) {
          const chars = Array.from(rawBodyText)
          const mid = chars.length / 2
          let bestBreak = -1
          let bestDist = Infinity
          const stops = '；。！？，、'
          for (let ci = 2; ci < chars.length - 2; ci += 1) {
            if (!stops.includes(chars[ci])) continue
            const dist = Math.abs(ci + 1 - mid)
            if (dist >= bestDist) continue
            const left = chars.slice(0, ci + 1).join('').trim()
            const right = chars.slice(ci + 1).join('').trim()
            if (left !== '' && right !== '' && measure(left, nextFont) <= style.content.w && measure(right, nextFont) <= style.content.w) {
              bestDist = dist
              bestBreak = ci + 1
            }
          }
          if (bestBreak > 0) {
            nextWrapped.lines = [chars.slice(0, bestBreak).join('').trim(), chars.slice(bestBreak).join('').trim()]
          }
        }
        const fitsComfortably = size === 34 || (!nextWrapped.truncated && nextWrapped.lines.length <= (maxLineBySize[size] || 4))
        bodySize = size
        bodyFont = nextFont
        bodyLeading = nextLeading
        available = nextAvailable
        maxLines = nextMaxLines
        wrapped = nextWrapped
        if (fitsComfortably) break
      }
      const bodyHeight = wrapped.lines.length * bodyLeading
      const bodyLimit = bodyBottom - bodyHeight - chapterReserve
      const bodyY = vertical
        ? Math.min(
          Math.max(bodyTop, Math.round(bodyTop + (bodyBottom - bodyTop) * 0.36)),
          Math.max(bodyTop, bodyLimit),
        )
        : bodyTop + Math.max(0, Math.round((available - bodyHeight) / 2))
      const widthAt = (text, font) => measure(text, font)
      const bodyRight = style.content.x + style.content.w

      // The portrait sits in the 78px header, so its diameter tracks the name type
      // (22px): dark-paper 48px, moss 44px, plain 40px. The vertical 题签 style has
      // no room for a circle, so it keeps the signed line only — the same rule the
      // style's title follows.
      const avatarRadius = style.id === 'plain' ? 20 : style.id === 'moss' ? 22 : 24
      const nameFont = `20px ${QUOTE_SANS}`
      const dateFont = `17px ${QUOTE_SANS}`
      const rawName = model && model.identity ? model.identity.nickname : ''
      const rawDate = model && model.dateText ? model.dateText : ''
      const dateWidth = rawDate === '' ? 0 : widthAt(rawDate, dateFont)
      const nameRoom = Math.max(96, style.content.w - (rawDate === '' ? 0 : dateWidth + 26))
      const identity = showIdentity
        ? {
            x: style.content.x,
            // 名字与日期共用同一条中线：字号不同（20/17）也不会一高一低。
            centerY: vertical ? top + 36 : top + avatarRadius,
            name: quoteFitLine(rawName, (text) => widthAt(text, nameFont), nameRoom),
            nameFont,
            date: rawDate,
            dateFont,
            right: bodyRight,
            avatar: vertical
              ? null
              : {
                  cx: style.content.x + avatarRadius,
                  cy: top + avatarRadius,
                  r: avatarRadius,
                  initial: model && model.identity ? model.identity.initial : '',
                  fallback: Boolean(model && model.identity && model.identity.fallback),
                  src: model && model.identity ? model.identity.avatar : '',
                },
          }
        : null

      let thought = null
      if (withThought) {
        const block = wrapQuoteText(model.attached, (text) => measure(text, thoughtFont), style.content.w - 28, 4)
        const height = block.lines.length * thoughtLeading
        thought = {
          x: style.content.x + 22,
          y: Math.min(bodyY + bodyHeight + 54, bodyBottom - height - 28),
          width: style.content.w - 28,
          font: thoughtFont,
          leading: thoughtLeading,
          lines: block.lines,
          truncated: block.truncated,
          dropped: block.dropped,
          color: style.sub,
          rule: style.content.x + 4,
        }
      }

      const footerTop = bottom - footerH
      const chapterFont = `20px ${QUOTE_SANS}`
      const chapterText =
        showChapter && model && model.chapter
          ? quoteFitLine(model.chapter, (text) => widthAt(text, chapterFont), style.content.w)
          : ''
      // 竖版把章节名挂在正文末尾（小一号、下移 34px）：它属于这段摘录，不再孤零零贴底。
      const chapter =
        chapterText === ''
          ? null
          : vertical
            ? { text: chapterText, x: style.content.x, y: bodyY + bodyHeight + 34, font: `18px ${QUOTE_SANS}`, color: style.sub, attached: true }
            : { text: chapterText, x: style.content.x, y: footerTop + 26, font: chapterFont, color: style.sub, attached: false }

      const bookTitle = String((model && model.bookTitle) || '')
      const authorRaw = String((model && model.author) || '')
      const railX = (frame ? frame.x : 0) + style.rail
      const colTop = top + headerH + 24
      const colBottom = bottom - footerH + 10
      const colHeight = Math.max(220, colBottom - colTop)
      const authorLen = Math.max(1, Array.from(quoteStripPrefix(authorRaw)).length)
      // 换字体后字面宽窄不同：步进乘字体系数，字号跟着收放，题签仍是同一条列，
      // 但不会被撑出 rail、也不会紧到叠字（四套字体都要过溢出守卫）。
      const railScale = font.rail
      const titleSteps = [44, 40, 36, 32].map((step) => Math.round(step * railScale))
      const titleSizes = [32, 30, 28, 26].map((size) => Math.round(size * railScale))
      const authorSteps = [29, 27, 25, 23].map((step) => Math.round(step * railScale))
      const authorSizes = [19, 18, 17, 16].map((size) => Math.round(size * railScale))
      // 署名最多吃掉四成列高，书名优先拿够自己的自然长度；两边都放不下时各自
      // 按整词截断，谁也不挤成一条缝。
      const authorNeed = Math.min(Math.round(colHeight * 0.42), authorLen * authorSteps[0])
      const titlePlan = quoteColumnPlan(bookTitle, {
        height: Math.max(140, colHeight - authorNeed - 34),
        steps: titleSteps,
        sizes: titleSizes,
      })
      const authorPlan = quoteColumnPlan(authorRaw, {
        height: Math.max(64, colHeight - titlePlan.chars.length * titlePlan.step - 34),
        steps: authorSteps,
        sizes: authorSizes,
      })
      const titleY = colTop + Math.round(titlePlan.size * 0.92)
      const titleBottom = titleY + Math.max(0, titlePlan.chars.length - 1) * titlePlan.step
      const tickY = Math.round(titleBottom + 20)
      const authorY = tickY + 24 + Math.round(authorPlan.size * 0.9)

      const title = vertical
        ? {
            vertical: true,
            x: (frame ? frame.x : 0) + Math.round(style.rail / 2),
            y: titleY,
            step: titlePlan.step,
            size: titlePlan.size,
            font: `${titlePlan.size}px ${serif}`,
            color: style.ink,
            chars: titlePlan.chars,
            truncated: titlePlan.truncated,
            author: authorPlan.chars.join(''),
            authorChars: authorPlan.chars,
            authorFont: `${authorPlan.size}px ${serif}`,
            authorStep: authorPlan.step,
            authorY,
            authorSize: authorPlan.size,
            authorTruncated: authorPlan.truncated,
            tick: { x: (frame ? frame.x : 0) + Math.round(style.rail / 2), y: tickY, w: 22 },
          }
        : {
            vertical: false,
            x: style.content.x,
            y: footerTop + 72,
            size: 31,
            font: `31px ${serif}`,
            color: style.ink,
            chars: [],
            text: quoteFitLine(bookTitle, (text) => widthAt(text, `31px ${serif}`), style.content.w - 6),
            truncated: false,
            author:
              authorRaw === ''
                ? ''
                : `— ${quoteFitLine(authorRaw, (text) => widthAt(text, `21px ${QUOTE_SANS}`), style.content.w - 34)}`,
            authorChars: [],
            authorFont: `21px ${QUOTE_SANS}`,
            authorStep: 0,
            authorY: footerTop + 112,
            authorSize: 21,
            authorTruncated: false,
            tick: null,
          }

      const headerRule = vertical
        ? { x: style.content.x, x2: bodyRight, y: top + headerH - 14 }
        : style.rules && showIdentity
          ? { x: style.content.x, x2: bodyRight, y: top + headerH - 16 }
          : null
      const footerRule = vertical
        ? { x: style.content.x, x2: bodyRight, y: bottom - 40 }
        : style.rules
          ? { x: style.content.x, x2: bodyRight, y: footerTop - 10 }
          : null
      const markClear = headerRule ? bodyY - headerRule.y >= 54 : bodyY - top >= 50
      const quoteMark =
        rawBodyText !== '' && markClear && !wrapped.truncated
          ? {
              text: '“',
              x: style.content.x - 4,
              y: bodyY - (vertical ? 14 : 18),
              font: `${vertical ? 58 : 74}px ${QUOTE_SERIF}`,
              color: style.accent,
              alpha: style.id === 'plain' ? 0.36 : style.id === 'ancient' ? 0.34 : 0.28,
            }
          : null

      return {
        width: QUOTE_W,
        height: QUOTE_H,
        style: style.id,
        styleName: QUOTE_STYLE_NAMES[style.id],
        serif: style.serif,
        colors: { bg: style.bg, card: style.card, outer: style.outer, inner: style.inner, ink: style.ink, sub: style.sub, accent: style.accent, seal: style.seal || '', watermark: style.watermark },
        frame,
        thinFrame: Boolean(style.thinFrame),
        double: Boolean(style.double),
        corners: Boolean(style.corners),
        texture: style.texture || false,
        // 题签条：竖版左侧一条比卡面略亮的窄带，让「书名/作者」这一列有实体感，
        // 不再是一条贴着边缘的细缝。
        rail: vertical
          ? { x: frame ? frame.x + 1 : 0, y: frame ? frame.y + 1 : 0, w: style.rail - 2, h: frame ? frame.h - 2 : QUOTE_H, fill: style.railFill || '' }
          : null,
        divider: vertical ? { x: railX, y: top + 6, y2: bottom - 2 } : null,
        headerRule,
        footerRule,
        ruleAlpha: vertical ? 0.9 : style.id === 'ancient' ? 0.55 : style.id === 'moss' ? 0.72 : 0.92,
        quoteMark,
        identity,
        body: {
          x: style.content.x,
          y: bodyY,
          width: style.content.w,
          size: bodySize,
          font: bodyFont,
          leading: bodyLeading,
          lines: wrapped.lines,
          truncated: wrapped.truncated,
          dropped: wrapped.dropped,
          maxLines,
          color: style.ink,
        },
        thought,
        chapter,
        title,
        watermark: vertical
          ? { text: QUOTE_WATERMARK, x: (frame ? frame.x + frame.w : QUOTE_W) - 48, y: (frame ? frame.y + frame.h : QUOTE_H) - 30, font: `15px ${QUOTE_SANS}`, color: style.watermark, align: 'right' }
          : { text: QUOTE_WATERMARK, x: QUOTE_W / 2, y: bottom + 4, font: `16px ${QUOTE_SANS}`, color: style.watermark, align: 'center' },
      }
    }

    /** Paint a layout. Returns what happened instead of throwing on a stub DOM. */
    function drawQuoteCard(canvas, layout, options) {
      const scale = options && Number(options.scale) === 3 ? 3 : 2
      if (!canvas || typeof canvas.getContext !== 'function') return { ok: false, reason: 'no-canvas', scale }
      canvas.width = layout.width * scale
      canvas.height = layout.height * scale
      const ctx = canvas.getContext('2d')
      if (!ctx) return { ok: false, reason: 'no-context', scale }
      const colors = layout.colors
      const put = (text, x, y, font, color, align, baseline) => {
        ctx.font = font
        ctx.fillStyle = color
        ctx.textAlign = align || 'left'
        ctx.textBaseline = baseline || 'alphabetic'
        ctx.fillText(text, x, y)
      }
      ctx.save()
      ctx.scale(scale, scale)
      ctx.fillStyle = colors.bg
      ctx.fillRect(0, 0, layout.width, layout.height)

      if (layout.frame) {
        const frame = layout.frame
        ctx.fillStyle = colors.card
        ctx.fillRect(frame.x, frame.y, frame.w, frame.h)
        ctx.strokeStyle = colors.outer
        ctx.lineWidth = layout.double ? 2.5 : layout.thinFrame ? 1.5 : 2
        const strokeOff = ctx.lineWidth / 2
        ctx.strokeRect(frame.x + strokeOff, frame.y + strokeOff, frame.w - ctx.lineWidth, frame.h - ctx.lineWidth)
        if (layout.double) {
          const inset = 14
          ctx.strokeStyle = colors.inner
          ctx.lineWidth = 1
          ctx.strokeRect(frame.x + inset, frame.y + inset, frame.w - inset * 2, frame.h - inset * 2)
          if (layout.corners) {
            // 四角细折角：让古籍双线框有装帧感而不喧宾夺主。
            const arm = 16
            const lx = frame.x + inset + 6
            const rx = frame.x + frame.w - inset - 6
            const ty = frame.y + inset + 6
            const by = frame.y + frame.h - inset - 6
            ctx.save()
            ctx.globalAlpha = 0.65
            ctx.strokeStyle = colors.accent
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.moveTo(lx, ty + arm); ctx.lineTo(lx, ty); ctx.lineTo(lx + arm, ty)
            ctx.moveTo(rx - arm, ty); ctx.lineTo(rx, ty); ctx.lineTo(rx, ty + arm)
            ctx.moveTo(lx, by - arm); ctx.lineTo(lx, by); ctx.lineTo(lx + arm, by)
            ctx.moveTo(rx - arm, by); ctx.lineTo(rx, by); ctx.lineTo(rx, by - arm)
            ctx.stroke()
            ctx.restore()
          }
        }
      }
      if (layout.rail && layout.rail.fill) {
        ctx.fillStyle = layout.rail.fill
        ctx.fillRect(layout.rail.x, layout.rail.y, layout.rail.w, layout.rail.h)
      }
      if (layout.texture) {
        const isDark = layout.texture === 'dark'
        for (let index = 0; index < 320; index += 1) {
          if (isDark) {
            ctx.fillStyle = index % 3 === 0 ? 'rgba(243,232,210,0.032)' : 'rgba(0,0,0,0.12)'
          } else {
            ctx.fillStyle = index % 3 === 0 ? 'rgba(78,96,70,0.055)' : 'rgba(130,115,85,0.045)'
          }
          ctx.fillRect((index * 79) % layout.width, (index * 149) % layout.height, 2, 2)
        }
      }
      if (layout.divider) {
        ctx.strokeStyle = colors.outer
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(layout.divider.x + 0.5, layout.divider.y)
        ctx.lineTo(layout.divider.x + 0.5, layout.divider.y2)
        ctx.stroke()
      }
      // 三段式细分隔线：顶部压住信息区，底部托住出处区，让短句不再孤零零浮在中间。
      ctx.save()
      ctx.globalAlpha = typeof layout.ruleAlpha === 'number' ? layout.ruleAlpha : 1
      ;[layout.headerRule, layout.footerRule].forEach((rule) => {
        if (!rule) return
        ctx.strokeStyle = colors.inner || colors.outer
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(rule.x, rule.y + 0.5)
        ctx.lineTo(rule.x2, rule.y + 0.5)
        ctx.stroke()
      })
      ctx.restore()

      if (layout.identity) {
        const identity = layout.identity
        const avatar = identity.avatar
        // The picture, when the host already cached it as a data URL, is clipped
        // into the ring: same circle as the initial fallback, so a card looks
        // signed either way. A remote URL never reaches this branch.
        const picture = avatar !== null && avatar.src !== '' && options && options.avatarImage ? options.avatarImage : null
        if (avatar !== null) {
          if (picture) {
            ctx.save()
            ctx.beginPath()
            ctx.arc(avatar.cx, avatar.cy, avatar.r, 0, Math.PI * 2)
            ctx.clip()
            ctx.drawImage(picture, avatar.cx - avatar.r, avatar.cy - avatar.r, avatar.r * 2, avatar.r * 2)
            ctx.restore()
          } else {
            ctx.beginPath()
            ctx.arc(avatar.cx, avatar.cy, avatar.r, 0, Math.PI * 2)
            ctx.globalAlpha = 0.2
            ctx.fillStyle = colors.accent
            ctx.fill()
            ctx.globalAlpha = 1
          }
          ctx.beginPath()
          ctx.arc(avatar.cx, avatar.cy, avatar.r, 0, Math.PI * 2)
          ctx.strokeStyle = colors.accent
          ctx.lineWidth = 1.4
          ctx.stroke()
          if (!picture) put(avatar.initial, avatar.cx, avatar.cy + 8, `22px ${QUOTE_SERIF}`, colors.ink, 'center')
        }
        const nameX = avatar !== null ? avatar.cx + avatar.r + 19 : identity.x
        // 名字与日期用同一条中线绘制：字号 20/17 不同，仍然共基线，不会一高一低。
        const nameY = avatar !== null ? avatar.cy : identity.centerY
        put(identity.name, nameX, nameY, identity.nameFont || `20px ${QUOTE_SANS}`, colors.ink, 'left', 'middle')
        if (identity.date !== '') put(identity.date, identity.right, nameY, identity.dateFont || `17px ${QUOTE_SANS}`, colors.sub, 'right', 'middle')
      }

      if (layout.quoteMark) {
        ctx.save()
        ctx.globalAlpha = typeof layout.quoteMark.alpha === 'number' ? layout.quoteMark.alpha : 0.25
        put(layout.quoteMark.text, layout.quoteMark.x, layout.quoteMark.y, layout.quoteMark.font, layout.quoteMark.color, 'left', 'alphabetic')
        ctx.restore()
      }

      layout.body.lines.forEach((line, index) => {
        put(line, layout.body.x, layout.body.y + index * layout.body.leading + Math.round(layout.body.leading * 0.72), layout.body.font, layout.body.color)
      })

      if (layout.thought) {
        const thought = layout.thought
        ctx.strokeStyle = colors.accent
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(thought.rule + 1, thought.y + 6)
        ctx.lineTo(thought.rule + 1, thought.y + thought.lines.length * thought.leading - 12)
        ctx.stroke()
        thought.lines.forEach((line, index) => {
          put(line, thought.x, thought.y + index * thought.leading + Math.round(thought.leading * 0.7), thought.font, thought.color)
        })
      }

      if (layout.chapter) put(layout.chapter.text, layout.chapter.x, layout.chapter.y, layout.chapter.font, layout.chapter.color)

      if (layout.title.vertical) {
        // 竖排标点转为直排字形，避免（）、《》等横排符号在题签列里侧躺。
        const vMap = {
          '（': '︵', '）': '︶', '(': '︵', ')': '︶',
          '[': '﹇', ']': '﹈', '［': '﹇', '］': '﹈',
          '【': '︻', '】': '︼', '《': '︽', '》': '︾',
          '〈': '︿', '〉': '﹀', '「': '﹁', '」': '﹂',
          '『': '﹃', '』': '﹄', '—': '｜', '–': '｜',
          '-': '｜', '～': '〜', '~': '〜', '：': '︰', '·': '・',
        }
        const vChar = (ch) => vMap[ch] || ch
        layout.title.chars.forEach((char, index) => {
          put(vChar(char), layout.title.x, layout.title.y + index * layout.title.step, layout.title.font, layout.title.color, 'center')
        })
        // 书名与署名之间的小菱点短线：两段信息同列但有书脊呼吸感。
        if (layout.title.tick) {
          const tx = layout.title.tick.x
          const ty = layout.title.tick.y
          ctx.save()
          ctx.strokeStyle = colors.accent
          ctx.fillStyle = colors.accent
          ctx.globalAlpha = 0.72
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(tx - 14, ty + 0.5)
          ctx.lineTo(tx - 5, ty + 0.5)
          ctx.moveTo(tx + 5, ty + 0.5)
          ctx.lineTo(tx + 14, ty + 0.5)
          ctx.stroke()
          ctx.beginPath()
          ctx.moveTo(tx, ty - 2.5)
          ctx.lineTo(tx + 3, ty + 0.5)
          ctx.lineTo(tx, ty + 3.5)
          ctx.lineTo(tx - 3, ty + 0.5)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
        // 署名列合并连续空白并用窄步距，避免「著」「审校」前后被拉出大空隙。
        let ay = layout.title.authorY
        let prevSpace = false
        layout.title.authorChars.forEach((char) => {
          const isSpace = /\s|　/.test(char)
          if (isSpace) {
            if (!prevSpace) ay += Math.round(layout.title.authorStep * 0.42)
            prevSpace = true
            return
          }
          prevSpace = false
          put(vChar(char), layout.title.x, ay, layout.title.authorFont, colors.sub, 'center')
          ay += layout.title.authorStep
        })
        // 题签底部朱砂小印：空间充裕时落一枚克制的「摘」字方章。
        if (colors.seal && layout.frame) {
          const sealSize = 26
          const sealCenterY = layout.frame.y + layout.frame.h - 48
          if (sealCenterY - sealSize / 2 > ay + 16) {
            ctx.save()
            ctx.globalAlpha = 0.88
            ctx.strokeStyle = colors.seal
            ctx.lineWidth = 1.6
            ctx.strokeRect(layout.title.x - sealSize / 2, sealCenterY - sealSize / 2, sealSize, sealSize)
            put('摘', layout.title.x, sealCenterY + 1, `14px ${QUOTE_SERIF}`, colors.seal, 'center', 'middle')
            ctx.restore()
          }
        }
      } else {
        if (layout.title.text !== '') put(layout.title.text, layout.title.x, layout.title.y, layout.title.font, layout.title.color)
        if (layout.title.author !== '') put(layout.title.author, layout.title.x, layout.title.authorY, layout.title.authorFont, colors.sub)
      }

      put(layout.watermark.text, layout.watermark.x, layout.watermark.y, layout.watermark.font, layout.watermark.color, layout.watermark.align || 'center')
      ctx.restore()
      return { ok: true, scale, truncated: layout.body.truncated, dropped: layout.body.dropped }
    }

    function quoteDateStamp(seconds) {
      const when = Number(seconds) > 0 ? new Date(Number(seconds) * 1000) : new Date()
      if (!(when instanceof Date) || Number.isNaN(when.getTime())) return ''
      const pad = (value) => String(value).padStart(2, '0')
      return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`
    }

    function quoteFileName(model, styleId) {
      const style = quoteStyle(styleId)
      const book = String((model && model.bookTitle) || '').trim() || t('quote.unknownBook')
      const stamp = quoteDateStamp(model ? model.createdAt : 0)
      const raw = `数字书房-书摘-${book}-${stamp}-${QUOTE_STYLE_NAMES[style.id]}`
      return `${raw.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120)}.png`
    }

    /** Browser download. Returns false when the environment has no `a[download]`. */
    function saveQuoteBlob(filename, blob) {
      let url = ''
      try {
        if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false
        url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        link.rel = 'noopener'
        if (!link || typeof link.click !== 'function') return false
        link.click()
        return true
      } catch {
        return false
      } finally {
        if (url !== '') {
          // Revoking too early cancels the download in Safari; 4s is the same
          // grace period the markdown export uses.
          setTimeout(() => {
            try {
              URL.revokeObjectURL(url)
            } catch {
              // A leaked object URL only costs memory until the tab closes.
            }
          }, 4000)
        }
      }
    }

    function quoteCanvasBlob(canvas) {
      return new Promise((resolve, reject) => {
        if (!canvas || typeof canvas.toBlob !== 'function') {
          reject(new Error(t('quote.noCanvas')))
          return
        }
        let settled = false
        try {
          canvas.toBlob((blob) => {
            settled = true
            if (blob) resolve(blob)
            else reject(new Error(t('quote.noCanvas')))
          }, 'image/png')
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
          return
        }
        // A silent no-callback browser would otherwise hang the button forever.
        if (!settled) {
          setTimeout(() => {
            if (!settled) reject(new Error(t('quote.noCanvas')))
          }, 8000)
        }
      })
    }

    function quoteBlobDataUrl(blob) {
      return new Promise((resolve, reject) => {
        try {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => reject(new Error(t('quote.noCanvas')))
          reader.readAsDataURL(blob)
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      })
    }

    function apiQuoteImage(payload) {
      return jsonPost('/quote/image', payload)
    }

    /**
     * The byline comes from the WeRead account (`/user` → name + avatar). The host
     * downloads the picture itself and caches it as a data URL, so this call only
     * ever carries inline bytes — a remote URL is dropped here, because drawing one
     * would taint the card canvas and toBlob could never export. Any failure is
     * normal: the dialog then signs 「本地书友」 or paints the initial circle.
     */
    async function apiQuoteProfile() {
      try {
        const payload = await request('/quote/profile')
        const nickname = typeof payload.nickname === 'string' ? payload.nickname.trim() : ''
        const raw = typeof payload.avatarDataUrl === 'string' ? payload.avatarDataUrl.trim() : ''
        const avatar = /^data:image\/(png|jpeg|webp);base64,/.test(raw) ? raw : ''
        return { nickname, avatar, source: payload.source === 'weread' ? 'weread' : 'none' }
      } catch {
        return { nickname: '', avatar: '', source: 'none' }
      }
    }

    /**
     * The export dialog: live preview, four styles, 2x/3x, three switches and
     * one visible receipt per attempt (download first, host export folder as the
     * fallback). It never opens a system file picker.
     */
    function QuoteImagePanel(props) {
      const model = props.model
      const onClose = typeof props.onClose === 'function' ? props.onClose : null
      const canvasRef = useRef(null)
      const [styleId, setStyleId] = useState('ancient')
      // 2x by default: 1800×2400 已经够微信/小红书原图，3x 留给需要放大看的场合。
      const [scale, setScale] = useState(2)
      const [showIdentity, setShowIdentity] = useState(true)
      const [showChapter, setShowChapter] = useState(true)
      const [withThought, setWithThought] = useState(false)
      const [busy, setBusy] = useState(false)
      const [receipt, setReceipt] = useState(null)
      // The avatar arrives as a data URL from the host; it still has to be decoded
      // into an image before drawImage can clip it into the ring.
      const [avatarImage, setAvatarImage] = useState(null)
      // 浮层位置与尺寸：null 表示默认的居中尺寸，拖动或缩放后才固化。
      const [pos, setPos] = useState(null)
      const [size, setSize] = useState(null)
      // null = 跟随样式预设；用户点过字体后固定下来，再切样式也不覆盖他的选择。
      const [fontId, setFontId] = useState(null)
      const font = fontId || quoteStyleFont(styleId)
      const dragRef = useRef(null)
      const resizeRef = useRef(null)
      const avatarSrc = model && model.identity && typeof model.identity.avatar === 'string' ? model.identity.avatar : ''
      const hasThought = String(model && model.attached ? model.attached : '') !== ''
      const layout = useMemo(
        () => quoteCardLayout(model, styleId, { showIdentity, showChapter, withThought: hasThought && withThought, font }),
        [model, styleId, showIdentity, showChapter, hasThought, withThought, font],
      )

      useEffect(() => {
        if (avatarSrc === '' || typeof Image !== 'function') {
          setAvatarImage(null)
          return undefined
        }
        let alive = true
        try {
          const picture = new Image()
          picture.onload = () => {
            if (alive) setAvatarImage(picture)
          }
          picture.onerror = () => {
            if (alive) setAvatarImage(null)
          }
          picture.src = avatarSrc
        } catch {
          setAvatarImage(null)
        }
        return () => {
          alive = false
        }
      }, [avatarSrc])

      useEffect(() => {
        drawQuoteCard(canvasRef.current, layout, { scale, avatarImage })
      }, [layout, scale, avatarImage])

      // Esc 挂在 window 上：弹窗里的按钮不一定有焦点，只靠 div 的 onKeyDown 会漏。
      useEffect(() => {
        if (!onClose || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        const onKeyDown = (event) => {
          if (event && event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => {
          window.removeEventListener('keydown', onKeyDown)
        }
      }, [onClose])

      const exportImage = async () => {
        if (busy) return
        setBusy(true)
        setReceipt(null)
        const filename = quoteFileName(model, styleId)
        try {
          const blob = await quoteCanvasBlob(canvasRef.current)
          if (saveQuoteBlob(filename, blob)) {
            setReceipt({ tone: 'ok', text: t('quote.saved.browser', { name: filename }) })
            return
          }
          const dataUrl = await quoteBlobDataUrl(blob)
          const result = await apiQuoteImage({ filename, dataUrl })
          setReceipt({ tone: 'ok', text: t('quote.saved.host', { name: (result && result.filename) || filename, path: (result && result.path) || '' }) })
        } catch (error) {
          setReceipt({ tone: 'error', text: t('quote.saved.failed', { error: String((error && error.message) || error) }) })
        } finally {
          setBusy(false)
        }
      }

      const toggle = (checked, setter, disabled) =>
        h('input', {
          type: 'checkbox',
          className: 'wr-quote-check',
          checked: Boolean(checked),
          disabled: Boolean(disabled),
          onChange: (event) => setter(Boolean(event && event.target ? event.target.checked : !checked)),
        })

      // 拖动：按住标题行移动整个浮层。第一次按下时把当前尺寸固化，之后不再跳动。
      const startDrag = (event) => {
        if (!event || typeof window === 'undefined') return
        const panel = event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('.wr-quote-panel') : null
        const box = panel && typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect() : null
        if (!box) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        dragRef.current = { dx: event.clientX - box.left, dy: event.clientY - box.top, w: box.width, h: box.height }
        setSize({ w: box.width, h: box.height })
        setPos({ x: box.left, y: box.top })
        const move = (moveEvent) => {
          const start = dragRef.current
          if (!start) return
          const maxX = Math.max(8, (window.innerWidth || 0) - start.w - 8)
          const maxY = Math.max(8, (window.innerHeight || 0) - 48)
          setPos({
            x: Math.min(Math.max(8, moveEvent.clientX - start.dx), maxX),
            y: Math.min(Math.max(8, moveEvent.clientY - start.dy), maxY),
          })
        }
        const stop = () => {
          dragRef.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
      }

      // 缩放：右下角手柄改宽高上限为 96vw × 92vh；画布不重绘，等比撑满所以不会变形。
      const startResize = (event) => {
        if (!event || typeof window === 'undefined') return
        const panel = event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('.wr-quote-panel') : null
        const box = panel && typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect() : null
        if (!box) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        if (typeof event.stopPropagation === 'function') event.stopPropagation()
        const origin = { x: event.clientX, y: event.clientY, w: box.width, h: box.height }
        resizeRef.current = origin
        const limitW = Math.max(420, (window.innerWidth || 0) * 0.96)
        const limitH = Math.max(420, (window.innerHeight || 0) * 0.92)
        const move = (moveEvent) => {
          setSize({
            w: Math.min(Math.max(420, origin.w + (moveEvent.clientX - origin.x)), limitW),
            h: Math.min(Math.max(420, origin.h + (moveEvent.clientY - origin.y)), limitH),
          })
        }
        const stop = () => {
          resizeRef.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
      }

      const body = layout.body
      const panelStyle = {
        width: size ? `${Math.round(size.w)}px` : undefined,
        height: size ? `${Math.round(size.h)}px` : undefined,
        left: pos ? `${Math.round(pos.x)}px` : undefined,
        top: pos ? `${Math.round(pos.y)}px` : undefined,
        transform: pos ? 'none' : undefined,
      }
      return h(
        'div',
        {
          className: 'wr-modal-mask',
          onMouseDown: (event) => {
            if (onClose && event && event.target === event.currentTarget) onClose()
          },
        },
        h(
          'div',
          {
            className: 'wr-modal wr-quote-panel',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('quote.title'),
            style: panelStyle,
          },
          // 标题行兼作拖动把手：只有这一条能拖，免得拖画布时误触。
          h(
            'div',
            { className: 'wr-quote-head', onPointerDown: startDrag },
            h('h3', { className: 'wr-quote-head-title' }, t('quote.title')),
            h(
              'button',
              {
                type: 'button',
                className: 'wr-quote-close',
                'aria-label': t('quote.close'),
                title: t('quote.close'),
                onClick: onClose || undefined,
              },
              '×',
            ),
          ),
          // 左：竖版卡片占满可用高度（等比撑满，位图仍是 2x/3x，所以放大也不糊）。
          // 右：一条窄栏放样式 / 清晰度 / 开关，宽度压在面板的 1/5 以内。
          h(
            'div',
            { className: 'wr-quote-main' },
            h(
              'div',
              { className: 'wr-quote-stage' },
              h('canvas', {
                className: 'wr-quote-preview',
                ref: canvasRef,
                'data-style': layout.style,
                'data-font': font,
                'data-scale': String(scale),
                width: layout.width,
                height: layout.height,
              }),
            ),
            h(
              'div',
              { className: 'wr-quote-rail' },
              h(
                'div',
                { className: 'wr-quote-group' },
                h('span', { className: 'wr-quote-label' }, t('quote.style')),
                QUOTE_STYLES.map((style) =>
                  h(
                    'button',
                    {
                      key: style.id,
                      type: 'button',
                      className: 'wr-chip',
                      'data-active': style.id === styleId ? 'true' : 'false',
                      onClick: () => setStyleId(style.id),
                    },
                    t(style.labelKey),
                  ),
                ),
              ),
              h(
                'div',
                { className: 'wr-quote-group wr-quote-fontgroup' },
                h('span', { className: 'wr-quote-label' }, t('quote.font')),
                QUOTE_FONTS.map((item) =>
                  h(
                    'button',
                    {
                      key: item.id,
                      type: 'button',
                      className: 'wr-chip',
                      'data-font': item.id,
                      'data-active': item.id === font ? 'true' : 'false',
                      onClick: () => setFontId(item.id),
                    },
                    t(item.labelKey),
                  ),
                ),
                h('div', { className: 'wr-quote-hint wr-quote-fonthint' }, t('quote.fontFallback')),
              ),
              h(
                'div',
                { className: 'wr-quote-group' },
                h('span', { className: 'wr-quote-label' }, t('quote.scale')),
                h(
                  'button',
                  { type: 'button', className: 'wr-chip', 'data-active': scale === 2 ? 'true' : 'false', onClick: () => setScale(2) },
                  t('quote.scale2'),
                ),
                h(
                  'button',
                  { type: 'button', className: 'wr-chip', 'data-active': scale === 3 ? 'true' : 'false', onClick: () => setScale(3) },
                  t('quote.scale3'),
                ),
              ),
              h(
                'div',
                { className: 'wr-quote-group wr-quote-switches' },
                h('label', { className: 'wr-quote-opt' }, toggle(showIdentity, setShowIdentity, false), t('quote.opt.identity')),
                h('label', { className: 'wr-quote-opt' }, toggle(showChapter, setShowChapter, false), t('quote.opt.chapter')),
                h(
                  'label',
                  { className: 'wr-quote-opt', title: hasThought ? t('quote.opt.thoughtHint') : t('quote.opt.thoughtNone') },
                  toggle(withThought && hasThought, setWithThought, !hasThought),
                  t('quote.opt.thought'),
                ),
                body.truncated ? h('div', { className: 'wr-quote-hint' }, t('quote.truncated', { count: String(body.dropped) })) : null,
              ),
            ),
          ),
          h(
            'div',
            { className: 'wr-modal-foot' },
            receipt ? h('span', { className: 'wr-quote-receipt', 'data-tone': receipt.tone, role: 'status' }, receipt.text) : null,
            h(
              'div',
              { className: 'wr-quote-actions' },
              h('button', { type: 'button', className: 'wr-btn', onClick: onClose || undefined }, t('quote.close')),
              h(
                'button',
                { type: 'button', className: 'wr-btn wr-btn-primary', 'data-active': busy ? 'true' : 'false', disabled: busy, onClick: exportImage },
                busy ? t('quote.exporting') : t('quote.export'),
              ),
            ),
          ),
          // 右下角缩放把手：只改浮层尺寸，画布等比撑满所以不变形。
          h('div', { className: 'wr-quote-resize', onPointerDown: startResize, 'aria-hidden': 'true' }),
        ),
      )
    }

    // --------------------------------------------------------------- top nav
    // 1.3.0: six destinations, one row, no shell above them. The four journeys
    // (READ / THINK / CREATE / GROW) are gone; what the reader does is a place,
    // not a stage of a pipeline.
    const TOP_VIEWS = [
      ['overview', 'nav.overview'],
      ['shelf', 'nav.shelf'],
      ['notes', 'nav.notes'],
      ['thoughts', 'nav.thoughts'],
      ['insights', 'nav.insights'],
      ['walk', 'nav.walk'],
      ['atlas', 'nav.atlas'],
    ]

    function TopNav(props) {
      const counts = props.counts || {}
      return h(
        'div',
        { className: 'wr-topnav', role: 'tablist' },
        TOP_VIEWS.map(([id, labelKey]) =>
          h(
            'button',
            {
              key: id,
              className: 'wr-topnav-tab',
              type: 'button',
              role: 'tab',
              'aria-selected': props.view === id ? 'true' : 'false',
              'data-view': id,
              'data-active': props.view === id ? 'true' : 'false',
              onClick: () => props.onPick(id),
            },
            t(labelKey),
            Number(counts[id]) > 0 ? h('span', { className: 'wr-topnav-count' }, String(counts[id])) : null,
          ),
        ),
      )
    }

    function bookTitleOf(bookId, data, craft) {
      const id = String(bookId || '')
      if (id === '') return ''
      const books = data && Array.isArray(data.books) ? data.books : []
      const hit = books.find((book) => String(book.bookId) === id)
      if (hit) return String(hit.title || '')
      const index = craft && Array.isArray(craft.bookIndex) ? craft.bookIndex : []
      const row = index.find((item) => String(item.bookId) === id)
      return row ? String(row.bookTitle || '') : ''
    }

    /** One source id -> a short, honest label: the kind plus the first words. */
    function sourceLabel(sourceId, lookup) {
      const kind = sourceKind(sourceId)
      const id = sourceRawId(sourceId)
      const bag = lookup && lookup[kind] ? lookup[kind] : null
      const hit = bag ? bag.get(id) : null
      if (!hit) return `${kind === '' ? '?' : t(`src.${kind}`)}: ${clip(id, 10)}`
      const text = kind === 'thought' ? hit.content : hit.text
      return `${t(`src.${kind}`)} · ${clip(String(text || ''), 16)}`
    }

    /** The asset a source id points at, or null when it is gone from the books. */
    function craftSourceHit(sourceId, lookup) {
      const kind = sourceKind(sourceId)
      const bag = lookup && lookup[kind] ? lookup[kind] : null
      return bag ? bag.get(sourceRawId(sourceId)) || null : null
    }

    function SourceTags(props) {
      const ids = Array.isArray(props.sourceIds) ? props.sourceIds.filter((id) => String(id || '') !== '') : []
      if (ids.length === 0) return h('span', { className: 'wr-src wr-src-empty' }, t('work.noSource'))
      const open = typeof props.onOpenSource === 'function' ? props.onOpenSource : null
      return h(
        'span',
        { className: 'wr-srcs' },
        ids.map((id) => {
          const kind = sourceKind(id)
          const label = sourceLabel(id, props.lookup)
          // 1.2.2 §5.6: materials left the interface, so their chips are plain text
          // that says so, and stay that way even where other chips can be clicked.
          if (kind === 'material') {
            return h(
              'span',
              { className: 'wr-src', key: id, 'data-kind': 'material', 'data-retired': 'true', title: t('src.materialRetired') },
              label,
            )
          }
          // F3: a source chip is the way back to what it came from. When the
          // excerpt or material has moved out of the window it stays clickable
          // and says so instead of silently looking like a dead label.
          const known = craftSourceHit(id, props.lookup) !== null
          const text = known ? label : `${label} · ${t('mat.status.missing')}`
          const common = {
            className: 'wr-src',
            key: id,
            'data-kind': kind || 'other',
            'data-missing': known ? 'false' : 'true',
            title: String(id),
          }
          if (!open) return h('span', common, text)
          return h(
            'button',
            Object.assign({}, common, {
              type: 'button',
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                open(id)
              },
            }),
            text,
          )
        }),
      )
    }

    /** Two-step delete: the first tap only arms it, so a stray click cannot lose data. */
    function DangerButton(props) {
      const [armed, setArmed] = useState(false)
      return h(
        'button',
        {
          className: 'wr-btn wr-btn-ghost',
          type: 'button',
          'data-armed': armed ? 'true' : 'false',
          disabled: Boolean(props.disabled),
          onClick: (event) => {
            if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
            if (!armed) {
              setArmed(true)
              return
            }
            setArmed(false)
            if (typeof props.onDelete === 'function') props.onDelete()
          },
        },
        armed ? t('mat.sure') : t(props.labelKey || 'mat.delete'),
      )
    }

    /** Every empty screen says what to do next and offers the one button that does it. */
    /** How many records the 「挂来源」picker offers at most. */
    const PICKER_LIMIT = 40

    const hasTextSelection = () => {
      try {
        const selection = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null
        return Boolean(selection && String(selection.toString() || '') !== '')
      } catch (error) {
        return false
      }
    }

    /** Caret offset under a click, so the editor opens where the reader pointed. */
    const caretOffsetFromPoint = (element, point) => {
      if (!element) return 0
      const text = String(element.textContent || '')
      const x = point && typeof point.x === 'number' ? point.x : 0
      const y = point && typeof point.y === 'number' ? point.y : 0
      if (x === 0 && y === 0) return text.length
      try {
        const doc = element.ownerDocument || (typeof document !== 'undefined' ? document : null)
        if (!doc) return text.length
        let node = null
        let offset = 0
        if (typeof doc.caretRangeFromPoint === 'function') {
          const range = doc.caretRangeFromPoint(x, y)
          if (range) {
            node = range.startContainer
            offset = range.startOffset
          }
        } else if (typeof doc.caretPositionFromPoint === 'function') {
          const position = doc.caretPositionFromPoint(x, y)
          if (position) {
            node = position.offsetNode
            offset = position.offset
          }
        }
        if (!node || !element.contains(node)) return text.length
        const prefix = doc.createRange()
        prefix.selectNodeContents(element)
        prefix.setEnd(node, offset)
        return String(prefix.toString() || '').length
      } catch (error) {
        return text.length
      }
    }

    /**
     * The records a paragraph may cite: this book's highlights, thoughts and
     * the replies the reader kept. Materials used to feed this list, but that
     * shelf is gone — so the list is built from what the reader actually has.
     * With no book in scope every book is fair game, newest first.
     */
    function sourcePoolOf(data, craft, bookId) {
      const wanted = String(bookId || '')
      const source = data || {}
      const rows = []
      const titles = new Map()
      const books = Array.isArray(source.books) ? source.books : []
      for (const book of books) titles.set(String(book.bookId || ''), String(book.title || ''))
      const push = (kind, item, chapter, text, at, book) => {
        if (!item || item.id === undefined || item.id === null) return
        if (wanted !== '' && String(book || '') !== wanted) return
        // The picker shows which record this is, not the record: a summary short
        // enough to read at a glance, and the book it came from on the line above.
        const body = clip(String(text || '').replace(/\s+/g, ' ').trim(), 40)
        if (body === '') return
        rows.push({
          sourceId: `${kind}:${String(item.id)}`,
          kind,
          chapter: String(chapter || ''),
          text: body,
          bookTitle: String((item && item.bookTitle) || titles.get(String(book || '')) || ''),
          at: Number(at) || 0,
        })
      }
      const notes = Array.isArray(source.notes) ? source.notes : []
      notes.forEach((note) => push('note', note, note.chapterTitle, note.text, note.createTime, note.bookId))
      const thoughts = Array.isArray(source.thoughts) ? source.thoughts : []
      thoughts.forEach((thought) => push('thought', thought, thought.chapterName, thought.content, thought.createTime, thought.bookId))
      const kept = craft && Array.isArray(craft.responses) ? craft.responses : []
      kept.forEach((response) => push('response', response, '', response.text, response.adoptedAt || response.createdAt, response.bookId))
      return rows.sort((left, right) => right.at - left.at).slice(0, PICKER_LIMIT)
    }

    /** 「《书名》 · 章节」: the line that says which record a picker row is. */
    function pickWhereOf(row) {
      const item = row || {}
      const title = String(item.bookTitle || '') === '' ? t('grow.noBook') : `《${String(item.bookTitle)}》`
      const chapter = String(item.chapter || '')
      return chapter === '' ? title : `${title} · ${chapter}`
    }

    // Multi-line draft boxes: rows are computed from content because no browser
    // measures the wrapped height for us here; CSS caps the height at the same count.
    const TEXTAREA_MAX_ROWS = 6
    const TEXTAREA_CHARS_PER_ROW = 46

    /** How many visual rows a draft needs (explicit breaks + soft wraps). */
    const textareaRowsOf = (text) => {
      const value = String(text === undefined || text === null ? '' : text)
      if (value === '') return 1
      return value.split('\n').reduce((total, line) => {
        if (line === '') return total + 1
        return total + Math.max(1, Math.ceil(line.length / TEXTAREA_CHARS_PER_ROW))
      }, 0)
    }

    /** The `rows` attribute: one row to start, never more than six. */
    const textareaRows = (text) => Math.min(TEXTAREA_MAX_ROWS, Math.max(1, textareaRowsOf(text)))

    function CraftEmpty(props) {
      return h(
        'div',
        { className: 'wr-empty' },
        h('strong', null, t(props.titleKey)),
        h('p', { className: 'wr-empty-next' }, t(props.nextKey)),
        typeof props.onAction === 'function'
          ? h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: props.onAction }, t(props.actionKey))
          : null,
      )
    }


    /** A craft page's own title line: the page name, then one plain sentence. */
    function PageHead(props) {
      const count = String(props.countText || '')
      const scope = String(props.scopeTitle || '')
      return h(
        'div',
        { className: 'wr-page-head' },
        h('h2', { className: 'wr-page-title' }, t(props.titleKey)),
        // The book scope used to ride in the second navigation row; single-destination
        // pages have no such row, so it rides here and still clears with one click.
        scope === ''
          ? null
          : h(
              'button',
              {
                className: 'wr-chip',
                type: 'button',
                'data-active': 'true',
                onClick: props.onClearScope,
                title: scope,
              },
              t('thinkView.backBook', { title: clip(scope, 14) }),
            ),
        String(props.hintKey || '') === '' ? null : h('span', { className: 'wr-page-hint' }, t(props.hintKey)),
        count === '' ? null : h('span', { className: 'wr-page-count' }, count),
      )
    }


    /** F-19: the four steps of one book that still have a page, counted where the data lives. */

    /** THINK keeps only what was adopted; the conversation itself is never stored. */
    function ResponseList(props) {
      const craft = props.craft || EMPTY_CRAFT
      const scope = String(props.scopeBookId || '')
      const rows = (Array.isArray(craft.responses) ? craft.responses : [])
        .filter((item) => scope === '' || String(item.bookId) === scope)
        .slice()
        .sort((left, right) => (Number(right.adoptedAt) || 0) - (Number(left.adoptedAt) || 0))
      if (props.craftState === 'failed') {
        return h(
          'div',
          { className: 'wr-empty' },
          h('strong', null, t('craft.failed', { error: props.craftError || '' })),
          h('p', { className: 'wr-empty-next' }, t('craft.offline')),
          h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: props.onRetry }, t('craft.retry')),
        )
      }
      if (rows.length === 0) {
        return h(CraftEmpty, {
          titleKey: 'thinkView.empty.title',
          nextKey: 'thinkView.empty.next',
          actionKey: 'thinkView.empty.action',
          onAction: props.onGoShelf,
        })
      }
      return h(
        'div',
        { className: 'wr-stack' },
        rows.map((item) =>
          h(
            'div',
            { className: 'wr-item', key: item.id, 'data-focus': props.focusId === item.id ? 'true' : 'false' },
            h(
              'div',
              { className: 'wr-item-head' },
              h(
                'button',
                {
                  className: 'wr-chip',
                  type: 'button',
                  onClick: () => props.onOpenBook(item.bookId, 'thoughts'),
                  title: item.bookTitle,
                },
                clip(String(item.bookTitle || bookTitleOf(item.bookId, props.data, craft) || '—'), 22),
              ),
              item.containsAI ? h('span', { className: 'wr-tag', 'data-tone': 'ai' }, t('thinkView.ai')) : null,
              item.model ? h('span', { className: 'wr-tag' }, item.model) : null,
            ),
            h('p', { className: 'wr-item-text' }, String(item.text || '')),
            h(
              'div',
              { className: 'wr-item-meta' },
              h('span', null, `${t('thinkView.adoptedAt')} ${fmtStamp(item.adoptedAt) || '—'}`),
              h(SourceTags, { sourceIds: item.sourceIds, lookup: props.lookup, onOpenSource: props.onOpenSource }),
              h(DangerButton, { onDelete: () => props.onDelete(item.id) }),
            ),
          ),
        ),
      )
    }

    function ParagraphAI(props) {
      const [open, setOpen] = useState(false)
      const [stage, setStage] = useState('')
      const [draft, setDraft] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const abortRef = useRef(null)
      const originRef = useRef('')
      const sourceIds = Array.isArray(props.sourceIds) ? props.sourceIds : []
      const hasSource = sourceIds.length > 0
      // 入口只在「没有出处」时禁用：有没有模型由真实请求说了算，不预检、不提前置灰。
      const disabled = !hasSource || stage === 'running'
      const title = !hasSource ? t('work.aiNeedSource') : t('work.aiWriteHint')

      const run = () => {
        if (disabled) return
        const pack = buildParagraphPack({ sourceIds, lookup: props.lookup, titleOf: props.titleOf })
        setOpen(true)
        setStage('running')
        setDraft('')
        setError('')
        if (pack === '') {
          setStage('error')
          setError(t('work.aiNoSource'))
          return
        }
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        abortRef.current = controller
        const workId = props.work && props.work.id ? String(props.work.id) : ''
        originRef.current = `think:${workId}:${Date.now().toString(36)}`
        let answer = ''
        let failed = false
        streamChat(
          { pack, history: [], question: t('work.aiPrompt') },
          (event) => {
            if (!event) return
            if (event.type === 'text') {
              answer += String(event.text || '')
              setDraft(answer)
              return
            }
            if (event.type === 'error') {
              failed = true
              setStage('error')
              setDraft('')
              setError(t('work.aiFailed', { error: event.error || t('think.failed') }))
            }
          },
          controller ? controller.signal : undefined,
        )
          .then(() => {
            if (failed) return
            if (answer.trim() === '') {
              setStage('error')
              setDraft('')
              setError(t('work.aiFailed', { error: t('think.failed') }))
            } else {
              setStage('done')
            }
          })
          .catch((thrown) => {
            if (thrown && thrown.name === 'AbortError') return
            setStage('error')
            setDraft('')
            setError(t('work.aiFailed', { error: thrown instanceof Error ? thrown.message : String(thrown) }))
          })
          .finally(() => {
            abortRef.current = null
          })
      }

      const keep = () => {
        if (draft.trim() === '' || busy) return
        // A draft that came back through a re-render still needs an id to point
        // at its turn; the loaded one wins, otherwise stamp it now.
        const workId = props.work && props.work.id ? String(props.work.id) : ''
        const originId = originRef.current === '' ? `think:${workId}:${Date.now().toString(36)}` : originRef.current
        setBusy(true)
        setError('')
        Promise.resolve(props.onAdopt(draft.trim(), originId, sourceIds))
          .then(() => {
            setBusy(false)
            setStage('')
            setDraft('')
            setOpen(false)
          })
          .catch((thrown) => {
            setBusy(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
      }

      const stop = () => {
        if (abortRef.current && typeof abortRef.current.abort === 'function') abortRef.current.abort()
        setStage('')
        setDraft('')
        setOpen(false)
      }

      return h(
        'div',
        { className: 'wr-ai', 'data-open': open ? 'true' : 'false' },
        h(
          'button',
          { className: 'wr-btn wr-btn-ghost wr-ai-trigger', type: 'button', disabled, title, onClick: run },
          t('work.aiWrite'),
        ),
        // No visible hint line: "no source yet" belongs in the button's title, not
        // in the paragraph's reading width.
        open
          ? h(
              'div',
              { className: 'wr-ai-actions' },
              h('span', { className: 'wr-tag', 'data-tone': 'ai' }, t('work.aiDraft')),
              stage === 'running' ? h('span', { className: 'wr-ai-running' }, t('state.loading')) : null,
            )
          : null,
        open && draft !== '' ? h('p', { className: 'wr-ai-draft' }, draft) : null,
        open && stage === 'done'
          ? h(
              'div',
              { className: 'wr-ai-actions' },
              h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: keep }, t('work.aiAdopt')),
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy, onClick: run }, t('work.aiRetry')),
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy, onClick: stop }, t('work.aiDiscard')),
            )
          : null,
        open && stage === 'error'
          ? h(
              'div',
              { className: 'wr-ai-actions' },
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: run }, t('work.aiRetry')),
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: stop }, t('work.aiDiscard')),
            )
          : null,
        error === '' ? null : h('p', { className: 'wr-adopt-error' }, error),
      )
    }

/**
     * Attach real sources to an existing paragraph. The composer below can pick
     * sources for a new paragraph, but a paragraph written before this existed
     * (or one whose sources went stale) had no way back in — the AI helper was
     * greyed out with nothing the reader could do about it.
     */
    function ParagraphSources(props) {
      const [open, setOpen] = useState(false)
      const [picked, setPicked] = useState([])
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const paragraph = props.paragraph || {}
      const pool = Array.isArray(props.pool) ? props.pool : []
      const existing = Array.isArray(paragraph.sourceIds) ? paragraph.sourceIds.map(String) : []
      const toggle = (sourceId) => {
        setPicked((prev) => (prev.indexOf(sourceId) >= 0 ? prev.filter((id) => id !== sourceId) : prev.concat([sourceId])))
      }
      const close = () => {
        setPicked([])
        setError('')
        setOpen(false)
      }
      const attach = () => {
        const extra = picked.filter((id) => existing.indexOf(id) < 0)
        if (extra.length === 0) {
          close()
          return
        }
        setBusy(true)
        setError('')
        Promise.resolve(props.onAttach(existing.concat(extra)))
          .then(() => {
            setBusy(false)
            close()
          })
          .catch((thrown) => {
            setBusy(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
      }
      return h(
        'span',
        { className: 'wr-paragraph-sources' },
        h(
          'button',
          {
            className: 'wr-btn wr-btn-ghost',
            type: 'button',
            'data-on': open ? 'true' : 'false',
            'aria-expanded': open ? 'true' : 'false',
            disabled: busy || pool.length === 0,
            title: pool.length === 0 ? t('work.pickEmpty') : t('work.attach'),
            onClick: () => (open ? close() : setOpen(true)),
          },
          t('work.attach'),
        ),
        open
          ? h(
              'span',
              { className: 'wr-picklist' },
              h('span', { className: 'wr-muted' }, t('work.pickTitle')),
              pool.map((row) =>
                h(
                  'button',
                  {
                    key: row.sourceId,
                    className: 'wr-pickrow',
                    type: 'button',
                    'data-on': picked.indexOf(row.sourceId) >= 0 ? 'true' : 'false',
                    onClick: () => toggle(row.sourceId),
                  },
                  h('span', { className: 'wr-pickrow-mark' }, picked.indexOf(row.sourceId) >= 0 ? '✓' : ''),
                  h('span', { className: 'wr-tag' }, t(`src.${row.kind}`)),
                  h(
                    'span',
                    { className: 'wr-pickrow-main' },
                    h('span', { className: 'wr-pickrow-where' }, pickWhereOf(row)),
                    h('span', { className: 'wr-pickrow-text' }, row.text),
                  ),
                ),
              ),
              h(
                'span',
                { className: 'wr-form-row' },
                h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: attach }, t('action.save')),
                h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy, onClick: close }, t('action.cancel')),
              ),
              error === '' ? null : h('span', { className: 'wr-adopt-error' }, error),
            )
          : null,
      )
    }

    /**
     * One paragraph of a draft. Clicking the text opens it for editing where the
     * reader pointed; Esc puts the old sentence back, clicking away or
     * Cmd/Ctrl+Enter keeps the new one, and the two buttons are there because a
     * keyboard user has nowhere to click away to.
     */
    function ParagraphRow(props) {
      const paragraph = props.paragraph || {}
      const original = String(paragraph.text || '')
      const [editing, setEditing] = useState(false)
      const [text, setText] = useState(original)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const areaRef = useRef(null)
      const caretRef = useRef(-1)
      const skipBlurRef = useRef(false)
      const open = (event) => {
        if (hasTextSelection()) return
        if (event && event.currentTarget) {
          caretRef.current = caretOffsetFromPoint(event.currentTarget, { x: event.clientX, y: event.clientY })
        }
        setText(original)
        setError('')
        setEditing(true)
      }
      useEffect(() => {
        if (!editing) return
        const area = areaRef.current
        if (!area || typeof area.focus !== 'function') return
        area.focus()
        const value = String(area.value === undefined ? text : area.value)
        const at = caretRef.current >= 0 ? Math.min(caretRef.current, value.length) : value.length
        if (typeof area.setSelectionRange === 'function') {
          try {
            area.setSelectionRange(at, at)
          } catch (thrown) {
            // A detached textarea cannot take a selection; focusing is enough.
          }
        }
      }, [editing])
      const cancel = () => {
        skipBlurRef.current = false
        setText(original)
        setError('')
        setEditing(false)
      }
      const save = () => {
        const next = text.trim() === '' ? original : text.trim()
        setBusy(true)
        setError('')
        Promise.resolve(props.onSave(next))
          .then(() => {
            setBusy(false)
            setEditing(false)
          })
          .catch((thrown) => {
            setBusy(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
      }
      const onKeyDown = (event) => {
        if (!event) return
        if (event.key === 'Escape') {
          if (typeof event.preventDefault === 'function') event.preventDefault()
          cancel()
          return
        }
        if (event.key === 'Enter' && (event.ctrlKey === true || event.metaKey === true)) {
          if (typeof event.preventDefault === 'function') event.preventDefault()
          save()
        }
      }
      const onBlur = () => {
        if (skipBlurRef.current) {
          skipBlurRef.current = false
          return
        }
        if (text.trim() === original.trim()) {
          setEditing(false)
          return
        }
        save()
      }
      return h(
        'div',
        { className: 'wr-paragraph', 'data-editing': editing ? 'true' : 'false' },
        h('span', { className: 'wr-paragraph-index' }, t('work.paragraph', { index: String(props.index + 1) })),
        h(
          'div',
          { className: 'wr-paragraph-main' },
          editing
            ? h('textarea', {
                ref: areaRef,
                className: 'wr-line-input wr-paragraph-input',
                rows: textareaRows(text),
                value: text,
                placeholder: t('work.paragraphPlaceholder'),
                onChange: (event) => setText(event ? String(event.target.value || '') : ''),
                onKeyDown,
                onBlur,
              })
            : h(
                'p',
                {
                  className: 'wr-item-text',
                  'data-editable': 'true',
                  title: t('work.editHint'),
                  onClick: open,
                },
                original,
              ),
          h(
            'div',
            { className: 'wr-item-meta' },
            paragraph.ai ? h('span', { className: 'wr-tag', 'data-tone': 'ai' }, t('work.aiTag')) : null,
            h(SourceTags, { sourceIds: paragraph.sourceIds, lookup: props.lookup, onOpenSource: props.onOpenSource }),
            editing
              ? h(
                  'span',
                  { className: 'wr-form-row' },
                  h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: save }, t('action.save')),
                  h(
                    'button',
                    {
                      className: 'wr-btn wr-btn-ghost',
                      type: 'button',
                      disabled: busy,
                      onMouseDown: () => {
                        skipBlurRef.current = true
                      },
                      onClick: cancel,
                    },
                    t('action.cancel'),
                  ),
                )
              : h(
                  'button',
                  {
                    className: 'wr-btn wr-btn-ghost',
                    type: 'button',
                    onClick: () => {
                      caretRef.current = -1
                      setText(original)
                      setError('')
                      setEditing(true)
                    },
                  },
                  t('action.edit'),
                ),
            h(ParagraphSources, {
              paragraph,
              pool: props.sourcePool,
              onAttach: (sourceIds) => props.onAttachSources(sourceIds),
            }),
            h(ParagraphAI, {
              work: props.work,
              paragraph,
              sourceIds: paragraph.sourceIds,
              lookup: props.lookup,
              titleOf: props.titleOf,
              onAdopt: props.onAdopt,
            }),
            h(DangerButton, { onDelete: props.onDelete }),
          ),
          error === '' ? null : h('p', { className: 'wr-adopt-error' }, error),
        ),
      )
    }

    /**
     * 「⋯」for a whole draft. Deleting a draft is the one irreversible thing on
     * this page, so it lives behind a menu and behind a second click that says
     * what it does — it used to sit in the same row as 「加这一段」, where people
     * mistook it for clearing the input.
     */
    function WorkMenu(props) {
      const [open, setOpen] = useState(false)
      const [armed, setArmed] = useState(false)
      const work = props.work || null
      return h(
        'div',
        { className: 'wr-menu' },
        h(
          'button',
          {
            className: 'wr-btn wr-btn-ghost wr-menu-btn',
            type: 'button',
            'aria-label': t('work.menu'),
            title: t('work.menu'),
            'aria-expanded': open ? 'true' : 'false',
            disabled: Boolean(props.busy) || !work,
            onClick: () => {
              setArmed(false)
              setOpen((prev) => !prev)
            },
          },
          '⋯',
        ),
        open
          ? h(
              'div',
              { className: 'wr-menu-panel', role: 'menu' },
              h(
                'button',
                {
                  className: 'wr-menu-danger',
                  type: 'button',
                  role: 'menuitem',
                  'data-armed': armed ? 'true' : 'false',
                  disabled: Boolean(props.busy),
                  onClick: () => {
                    if (!armed) {
                      setArmed(true)
                      return
                    }
                    setArmed(false)
                    setOpen(false)
                    props.onDelete()
                  },
                },
                armed ? t('work.deleteConfirm') : t('work.deleteWhole'),
              ),
              h(
                'button',
                { className: 'wr-menu-cancel', type: 'button', onClick: () => { setArmed(false); setOpen(false) } },
                t('work.deleteCancel'),
              ),
            )
          : null,
      )
    }

    function WorkBoard(props) {
      const craft = props.craft || EMPTY_CRAFT
      // F2: with a book in scope only that book's drafts belong on screen. A
      // work has no bookIds field on purpose — its books are whatever its
      // paragraphs cite, so the filter walks that chain.
      const scoped = String(props.scopeBookId || '')
      const bookIdOf = typeof props.bookIdOf === 'function' ? props.bookIdOf : null
      const everyWork = Array.isArray(craft.works) ? craft.works : []
      const scopedWorks =
        scoped === '' || !bookIdOf
          ? everyWork
          : everyWork.filter((item) =>
              (Array.isArray(item.paragraphs) ? item.paragraphs : []).some((paragraph) =>
                (Array.isArray(paragraph.sourceIds) ? paragraph.sourceIds : []).some((sourceId) => bookIdOf(sourceId) === scoped),
              ),
            )
      const works = scopedWorks.slice().sort((left, right) => (Number(right.updatedAt) || 0) - (Number(left.updatedAt) || 0))
      // 时间线里点「作品」必须打开那一篇：多书作品本来就没有唯一归属书，
      // 靠书过滤会开错篇，所以这里按 id 定位。
      const focusWorkId = String(props.focusWorkId || '')
      const [activeId, setActiveId] = useState(focusWorkId)
      const [title, setTitle] = useState('')
      const [creating, setCreating] = useState(false)
      const [draft, setDraft] = useState('')
      const [picked, setPicked] = useState([])
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [markdown, setMarkdown] = useState('')
      const [path, setPath] = useState('')
      const work = works.find((item) => item.id === activeId) || works[0] || null
      const paragraphs = work && Array.isArray(work.paragraphs) ? work.paragraphs : []
      // Which book's records may be cited here: the book in scope, or the one
      // book this draft already quotes. With neither, every book is offered —
      // the composer is the only way in, so an empty list would be a dead end.
      const composerBookId = (() => {
        if (scoped !== '') return scoped
        const books = []
        paragraphs.forEach((paragraph) => {
          const ids = Array.isArray(paragraph.sourceIds) ? paragraph.sourceIds : []
          ids.forEach((sourceId) => {
            const bookId = bookIdOf ? bookIdOf(sourceId) : ''
            if (bookId && books.indexOf(bookId) < 0) books.push(bookId)
          })
        })
        return books.length === 1 ? books[0] : ''
      })()
      const sourcePool = sourcePoolOf(props.data, craft, composerBookId)
      // 从时间线跳进来时 focusWorkId 会变，组件若已经挂着就同步选中的那一篇。
      useEffect(() => {
        if (focusWorkId === '') return
        if (works.some((item) => item.id === focusWorkId)) setActiveId(focusWorkId)
      }, [focusWorkId])
      const call = (op, payload) => {
        setBusy(true)
        setError('')
        return Promise.resolve(props.write(op, payload))
          .then((created) => {
            setBusy(false)
            return created
          })
          .catch((thrown) => {
            setBusy(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
            throw thrown
          })
      }
      const createWork = () => {
        call('work.add', { title: title.trim() === '' ? undefined : title.trim() })
          .then((created) => {
            setTitle('')
            setCreating(false)
            if (created && created.id) setActiveId(created.id)
          })
          .catch(() => {})
      }
      const addParagraph = () => {
        if (!work || draft.trim() === '') {
          setError(t('work.needParagraph'))
          return
        }
        const sourceIds = picked.slice()
        call('work.paragraph.add', { id: work.id, text: draft.trim(), sourceIds })
          .then(() => {
            setDraft('')
            setPicked([])
          })
          .catch(() => {})
      }
      const exportWork = (mode) => {
        if (!work) return
        setBusy(true)
        setError('')
        apiCraftExport(work.id, mode)
          .then((result) => {
            setBusy(false)
            const document = result && result.document ? result.document : null
            setMarkdown(document && document.markdown ? document.markdown : '')
            setPath(result && result.path ? String(result.path) : '')
          })
          .catch((thrown) => {
            setBusy(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
      }
      if (props.craftState === 'failed') {
        return h(
          'div',
          { className: 'wr-empty' },
          h('strong', null, t('craft.failed', { error: props.craftError || '' })),
          h('p', { className: 'wr-empty-next' }, t('craft.offline')),
          h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: props.onRetry }, t('craft.retry')),
        )
      }
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-toolbar' },
          h('div', { className: 'wr-toolbar-fill' }),
          h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: () => setCreating(!creating) }, t('work.new')),
        ),
        creating
          ? h(
              'div',
              { className: 'wr-form' },
              h('div', { className: 'wr-form-row' },
                h('input', {
                  className: 'wr-input',
                  value: title,
                  placeholder: t('work.titlePlaceholder'),
                  onChange: (event) => setTitle(event ? String(event.target.value || '') : ''),
                  // Enter is the same call the button makes; Shift+Enter is left
                  // alone and Esc only closes the form. An empty title is a no-op,
                  // not an error — nothing was typed, nothing to complain about.
                  onKeyDown: (event) => {
                    if (!event || event.isComposing) return
                    if (event.key === 'Escape') {
                      setCreating(false)
                      return
                    }
                    if (event.key !== 'Enter' || event.shiftKey) return
                    if (typeof event.preventDefault === 'function') event.preventDefault()
                    if (title.trim() === '') return
                    createWork()
                  },
                }),
                h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: createWork }, t('work.create')),
                h('button', { className: 'wr-btn', type: 'button', disabled: busy, onClick: () => setCreating(false) }, t('action.cancel')),
              ),
            )
          : null,
        works.length === 0
          // The empty screen states the next step in words; a second button here
          // only competes with the one that matters.
          ? h(CraftEmpty, { titleKey: 'work.empty.title', nextKey: 'work.empty.next' })
          : h(
              'div',
              null,
              // With a single draft the picker would print the same title twice
              // (chip + card head), so it appears only once there is a choice.
              works.length > 1
                ? h(
                    'div',
                    { className: 'wr-chips' },
                    works.map((item) =>
                      h(
                        'button',
                        {
                          className: 'wr-chip',
                          key: item.id,
                          type: 'button',
                          'data-active': work && work.id === item.id ? 'true' : 'false',
                          onClick: () => {
                            setActiveId(item.id)
                            setMarkdown('')
                            setPath('')
                          },
                        },
                        clip(String(item.title || '—'), 20),
                      ),
                    ),
                  )
                : null,
              work === null
                ? null
                : h(
                    'div',
                    { className: 'wr-draft' },
                    h(
                      'div',
                      { className: 'wr-item-head wr-draft-head' },
                      h(
                        'div',
                        { className: 'wr-draft-head-title' },
                        h('strong', { className: 'wr-draft-title' }, String(work.title || t('work.new'))),
                        h('span', { className: 'wr-draft-meta' }, t('work.paragraphCount', { count: String(paragraphs.length) })),
                        work.containsAI ? h('span', { className: 'wr-tag', 'data-tone': 'ai' }, t('work.aiTag')) : null,
                      ),
                      // Deleting the whole draft stays behind this menu, away from
                      // the row where a new paragraph is added.
                      h(WorkMenu, {
                        work,
                        busy,
                        onDelete: () => {
                          call('work.delete', { id: work.id }).catch(() => {})
                        },
                      }),
                    ),
                    paragraphs.length === 0
                      ? h('p', { className: 'wr-muted' }, t('work.emptyParagraphs'))
                      : paragraphs.map((paragraph, index) =>
                          h(ParagraphRow, {
                            key: paragraph.id,
                            paragraph,
                            index,
                            work,
                            lookup: props.lookup,
                            titleOf: (bookId) => bookTitleOf(bookId, props.data, craft),
                            focusId: props.focusId,
                            onOpenSource: props.onOpenSource,
                            sourcePool,
                            onAttachSources: (sourceIds) =>
                              call('work.paragraph.update', {
                                id: work.id,
                                paragraphId: paragraph.id,
                                text: paragraph.text,
                                sourceIds,
                              }),
                            onSave: (text) => call('work.paragraph.update', { id: work.id, paragraphId: paragraph.id, text: text.trim() }),
                            // F-23: an AI paragraph lands right after the one it
                            // continues, marked ai + the id of the turn that wrote it.
                            onAdopt: (text, originId, sourceIds) =>
                              call('work.paragraph.add', {
                                id: work.id,
                                text,
                                sourceIds,
                                ai: true,
                                aiOriginIds: originId === '' ? [] : [originId],
                                index: index + 1,
                              }),
                            onDelete: () => {
                              call('work.paragraph.delete', { id: work.id, paragraphId: paragraph.id }).catch(() => {})
                            },
                          }),
                        ),
                    h(
                      'div',
                      { className: 'wr-form' },
                      h('textarea', {
                        className: 'wr-line-input',
                        rows: textareaRows(draft),
                        value: draft,
                        placeholder: t('work.paragraphPlaceholder'),
                        onChange: (event) => setDraft(event ? String(event.target.value || '') : ''),
                      }),
                      sourcePool.length === 0
                        ? h('span', { className: 'wr-muted' }, t('work.pickEmpty'))
                        : h(
                            'div',
                            null,
                            h('span', { className: 'wr-muted' }, t('work.pickSource')),
                            h(
                              'div',
                              { className: 'wr-picklist' },
                              sourcePool.map((row) =>
                                h(
                                  'button',
                                  {
                                    className: 'wr-pickrow',
                                    key: row.sourceId,
                                    type: 'button',
                                    'data-on': picked.includes(row.sourceId) ? 'true' : 'false',
                                    onClick: () =>
                                      setPicked((prev) =>
                                        prev.includes(row.sourceId) ? prev.filter((id) => id !== row.sourceId) : prev.concat([row.sourceId]),
                                      ),
                                  },
                                  h('span', { className: 'wr-pickrow-mark' }, picked.includes(row.sourceId) ? '✓' : ''),
                                  h('span', { className: 'wr-tag' }, t(`src.${row.kind}`)),
                                  h(
                                    'span',
                                    { className: 'wr-pickrow-main' },
                                    h('span', { className: 'wr-pickrow-where' }, pickWhereOf(row)),
                                    h('span', { className: 'wr-pickrow-text' }, row.text),
                                  ),
                                ),
                              ),
                            ),
                          ),
                      h(
                        'div',
                        { className: 'wr-form-row' },
                        h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: addParagraph }, t('work.addParagraph')),
                        // One button, two states: opening the preview and hiding it
                        // are the same control, so the YAML never lingers under the input.
                        h(
                          'button',
                          {
                            className: 'wr-btn wr-btn-ghost',
                            type: 'button',
                            'data-on': markdown === '' ? 'false' : 'true',
                            'aria-expanded': markdown === '' ? 'false' : 'true',
                            disabled: busy,
                            onClick: () => {
                              if (markdown !== '') {
                                setMarkdown('')
                                return
                              }
                              exportWork('preview')
                            },
                          },
                          markdown === '' ? t('work.exportPreview') : t('work.hidePreview'),
                        ),
                        h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy, onClick: () => exportWork('file') }, t('work.exportFile')),
                      ),
                    ),
                    error === '' ? null : h('p', { className: 'wr-adopt-error' }, error),
                    path === '' ? null : h('p', { className: 'wr-notice-line' }, t('work.exported', { path })),
                    markdown === ''
                      ? null
                      : h(
                          'div',
                          { className: 'wr-draft-preview' },
                          h(
                            'div',
                            { className: 'wr-item-head' },
                            h('strong', null, t('work.previewTitle')),
                            h('span', { className: 'wr-muted' }, t('work.frontMatter')),
                          ),
                          h(
                            'div',
                            { className: 'wr-draft-export' },
                            h('pre', { className: 'wr-export-text' }, markdown),
                            h(CopyButton, { text: markdown }),
                          ),
                        ),
                  ),
            ),
      )
    }

// 1.2.3：时间线是给人看的，不是给后台看的。每条只有三行——
    // 什么时候做了什么（小字次要色）、做了什么内容的摘要（主字号、两行封顶）、
    // 出自哪本书的哪一章（小字、单行省略）。整行可点，不再有「跨书」这类后台标签。
    function GrowTimeline(props) {
      const craft = props.craft || EMPTY_CRAFT
      const bookIdOf = typeof props.bookIdOf === 'function' ? props.bookIdOf : null
      const titleOf = (bookId) => bookTitleOf(bookId, props.data, craft) || bookId
      const clockOf = (at) => {
        const stamp = fmtDateTime(at)
        return stamp.length >= 16 ? stamp.slice(11, 16) : ''
      }
      const booksOf = (sourceIds) => {
        const seen = []
        for (const sourceId of Array.isArray(sourceIds) ? sourceIds : []) {
          const bookId = String((bookIdOf ? bookIdOf(sourceId) : '') || '')
          if (bookId !== '' && !seen.includes(bookId)) seen.push(bookId)
        }
        return seen
      }
      // 第三行：一本书就写书名，多本就写「第一本 等 N 本」，没有就直说未关联书。
      const whereOf = (bookIds, chapter) => {
        if (bookIds.length === 0) return t('grow.noBook')
        const head = bookIds.length > 1
          ? t('grow.multiBooks', { title: titleOf(bookIds[0]), count: String(bookIds.length) })
          : titleOf(bookIds[0])
        const name = String(chapter || '')
        return name === '' ? head : `${head} · ${name}`
      }
      // 1.2.2 §5.1: materials and topics left the interface, so their events are no
      // longer shown. The records themselves stay in craft.json untouched.
      // 1.2.4: 时间线只放「思考」与「创作」——想法与划线属于阅读，
      // 它们留在书页的记录列表里，这里不再重复一遍。
      const events = []
      for (const item of Array.isArray(craft.responses) ? craft.responses : []) {
        const bookId = String(item.bookId || '')
        events.push({
          key: `response:${item.id}`,
          kind: 'response',
          actionKey: 'grow.event.response',
          at: item.adoptedAt || item.createdAt,
          text: item.text,
          chapter: '',
          bookIds: bookId === '' ? [] : [bookId],
          open: () => {
            if (typeof props.onOpenSource === 'function') props.onOpenSource(`response:${item.id}`)
          },
        })
      }
      for (const item of Array.isArray(craft.works) ? craft.works : []) {
        const sourceIds = (Array.isArray(item.paragraphs) ? item.paragraphs : []).reduce(
          (all, paragraph) => all.concat(Array.isArray(paragraph.sourceIds) ? paragraph.sourceIds : []),
          [],
        )
        const bookIds = booksOf(sourceIds)
        events.push({
          key: `work:${item.id}`,
          kind: 'work',
          actionKey: 'grow.event.work',
          at: item.updatedAt || item.createdAt,
          text: item.title,
          chapter: '',
          bookIds,
          // 多书作品也必须能打开「那一篇」：交给上层按 id 定位，而不是猜一本书。
          open: () => {
            if (typeof props.onOpenWork === 'function') {
              props.onOpenWork(item.id)
              return
            }
            if (bookIds.length === 1 && typeof props.onOpenBook === 'function') props.onOpenBook(bookIds[0], 'thoughts')
          },
        })
      }
      const [page, setPage] = useState(0)
      const scope = String(props.scopeBookId || '')
      // B4: with a book in scope the timeline keeps only that book's events.
      const inScope = scope === '' ? events : events.filter((event) => event.bookIds.includes(scope))
      const sorted = inScope.slice().sort((left, right) => (Number(right.at) || 0) - (Number(left.at) || 0))
      const groups = []
      for (const event of sorted) {
        const month = monthKeyOf(event.at)
        if (month === '') continue
        const last = groups[groups.length - 1]
        if (last && last.month === month) last.items.push(event)
        else groups.push({ month, items: [event] })
      }
      const perPage = 6
      const pages = Math.max(1, Math.ceil(groups.length / perPage))
      const current = Math.min(page, pages - 1)
      const shown = groups.slice(current * perPage, current * perPage + perPage)
      if (props.craftState === 'failed') {
        return h(
          'div',
          { className: 'wr-empty' },
          h('strong', null, t('craft.failed', { error: props.craftError || '' })),
          h('p', { className: 'wr-empty-next' }, t('craft.offline')),
          h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: props.onRetry }, t('craft.retry')),
        )
      }
      if (groups.length === 0) {
        return h(CraftEmpty, { titleKey: 'grow.empty.title', nextKey: 'grow.empty.next', actionKey: 'grow.empty.action', onAction: props.onGoShelf })
      }
      return h(
        'div',
        { className: 'wr-tl' },
        shown.map((group) =>
          h(
            'div',
            { key: group.month, className: 'wr-tl-group' },
            // 月份只有一行：2026 年 3 月 · 7 条。不再另起一行「本月 N 条」。
            h(
              'div',
              { className: 'wr-tl-month' },
              h('span', null, t('grow.monthLabel', { year: group.month.slice(0, 4), month: group.month.slice(5, 7) })),
              h('span', { className: 'wr-tl-month-count' }, t('grow.monthCountInline', { count: String(group.items.length) })),
            ),
            h(
              'div',
              { className: 'wr-tl-items' },
              group.items.map((event) =>
                h(
                  'button',
                  {
                    className: 'wr-tl-item',
                    key: event.key,
                    type: 'button',
                    'data-kind': event.kind,
                    title: String(event.text || ''),
                    onClick: (clickEvent) => {
                      if (clickEvent && typeof clickEvent.stopPropagation === 'function') clickEvent.stopPropagation()
                      if (typeof event.open === 'function') event.open()
                    },
                  },
                  h(
                    'span',
                    { className: 'wr-tl-meta' },
                    h('span', { className: 'wr-tl-time' }, clockOf(event.at)),
                    h('span', { className: 'wr-tl-action' }, t(event.actionKey)),
                  ),
                  h('span', { className: 'wr-tl-body' }, clip(String(event.text || ''), 180)),
                  h('span', { className: 'wr-tl-where' }, whereOf(event.bookIds, event.chapter)),
                ),
              ),
            ),
          ),
        ),
        pages <= 1
          ? null
          : h(
              'div',
              { className: 'wr-pager' },
              h(
                'button',
                { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current <= 0, onClick: () => setPage(Math.max(0, current - 1)) },
                t('pager.prev'),
              ),
              h('span', { className: 'wr-muted' }, t('pager.page', { page: String(current + 1), total: String(pages) })),
              h(
                'button',
                { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current >= pages - 1, onClick: () => setPage(Math.min(pages - 1, current + 1)) },
                t('pager.next'),
              ),
            ),
      )
    }


    /** GROW reads only the yearly numbers that already exist; nothing here scores you. */
    function GrowAnnual(props) {
      const years = props.data && Array.isArray(props.data.years) ? props.data.years.map((item) => Number(item.year)).filter(Boolean) : []
      const [year, setYear] = useState(years.length > 0 ? years[0] : new Date().getFullYear())
      const [days, setDays] = useState(null)
      const [annual, setAnnual] = useState(null)
      const [error, setError] = useState('')
      const [exporting, setExporting] = useState(false)
      const [exported, setExported] = useState('')
      useEffect(() => {
        let alive = true
        apiHeat(year)
          .then((payload) => {
            if (!alive) return
            setDays(payload && payload.days ? payload.days : {})
            setAnnual(payload && payload.annual ? payload.annual : null)
          })
          .catch((thrown) => {
            if (!alive) return
            setDays({})
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
        return () => {
          alive = false
        }
      }, [year])
      // 一份年度回顾也不该在读数据时变成一颗孤零零的转圈：标题、年份、口径先站着。
      const readDays = days === null ? 0 : Object.keys(days).filter((key) => {
        const value = days[key]
        const seconds = typeof value === 'number' ? value : value && value.seconds ? value.seconds : 0
        return Number(seconds) > 0
      }).length
      const total = annual && annual.totalReadTime ? annual.totalReadTime : 0
      const counts = (props.data && props.data.counts) || {}
      const yearBooks =
        props.data && Array.isArray(props.data.books)
          ? props.data.books.filter((book) => Number(book.year) === Number(year))
          : []
      const craftCounts = (props.craft && props.craft.counts) || {}
      // B6: an empty year is a state with a next step, not a dead end.
      const empty = days !== null && readDays === 0 && yearBooks.length === 0
      const exportYear = () => {
        if (yearBooks.length === 0 || exporting) return
        setExporting(true)
        setExported('')
        const options = { excerpts: true, thoughts: true, meta: true, chapter: true, star: true, sourceUrl: true }
        apiExport({ bookIds: yearBooks.map((book) => book.bookId) }, options, 'file')
          .then((result) => {
            setExporting(false)
            const files = result && Array.isArray(result.files) ? result.files.join('、') : ''
            setExported(String((result && result.filename) || files || ''))
          })
          .catch((thrown) => {
            setExporting(false)
            setError(thrown && thrown.message ? thrown.message : String(thrown))
          })
      }
      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-toolbar' },
          h(
            'div',
            { className: 'wr-chips' },
            years.map((item) =>
              h(
                'button',
                { key: item, className: 'wr-chip', type: 'button', 'data-active': Number(item) === Number(year) ? 'true' : 'false', onClick: () => setYear(item) },
                String(item),
              ),
            ),
          ),
          h(
            'button',
            {
              className: 'wr-btn wr-btn-ghost',
              type: 'button',
              disabled: exporting || yearBooks.length === 0,
              title: yearBooks.length === 0 ? t('grow.annual.noBooks') : t('grow.annual.export'),
              onClick: exportYear,
            },
            exporting ? t('state.loading') : t('grow.annual.export'),
          ),
        ),
        error === '' ? null : h('p', { className: 'wr-adopt-error' }, `${t('error.prefix')}${error}`),
        h(
          'div',
          { className: 'wr-section' },
          h('div', { className: 'wr-section-title' }, t('grow.annual.title')),
          h('div', { className: 'wr-section-hint' }, t('grow.annual.hint')),
        ),
        days === null
          ? h('div', { className: 'wr-empty' }, h('span', { className: 'wr-spinner' }), h('div', null, t('state.loading')))
          : empty
            ? h(CraftEmpty, {
                titleKey: 'grow.annual.empty',
                nextKey: 'grow.annual.emptyNext',
                actionKey: 'grow.annual.emptyAction',
                onAction: props.onGoShelf,
              })
            : h(
                'div',
                null,
                h(
                  'div',
                  { className: 'wr-kpis' },
                  h('div', { className: 'wr-kpi' }, h('span', { className: 'wr-kpi-label' }, t('grow.annual.total')), h('strong', { className: 'wr-kpi-value' }, total ? fmtDuration(total) : '—')),
                  h('div', { className: 'wr-kpi' }, h('span', { className: 'wr-kpi-label' }, t('grow.annual.days')), h('strong', { className: 'wr-kpi-value' }, fmtCount(readDays))),
                  h('div', { className: 'wr-kpi' }, h('span', { className: 'wr-kpi-label' }, t('grow.annual.notes')), h('strong', { className: 'wr-kpi-value' }, fmtCount(Number(counts.notes) || 0))),
                  h('div', { className: 'wr-kpi' }, h('span', { className: 'wr-kpi-label' }, t('grow.annual.thoughts')), h('strong', { className: 'wr-kpi-value' }, fmtCount(Number(counts.thoughts) || 0))),
                ),
                h(
                  'p',
                  { className: 'wr-notice-line' },
                  `${t('grow.annual.craft')}：${t('nav.responses')} ${fmtCount(Number(craftCounts.responses) || 0)} · ${t('nav.works')} ${fmtCount(Number(craftCounts.works) || 0)}`,
                ),
                h(
                  'div',
                  { className: 'wr-section' },
                  h('div', { className: 'wr-section-title' }, t('grow.annual.books')),
                ),
                yearBooks.length === 0
                  ? h('p', { className: 'wr-muted' }, t('grow.annual.noBooks'))
                  : h(
                      'div',
                      { className: 'wr-chips' },
                      yearBooks.map((book) =>
                        h(
                          'button',
                          {
                            className: 'wr-chip',
                            key: book.bookId,
                            type: 'button',
                            title: String(book.title || ''),
                            onClick: () => props.onOpenBook(book.bookId, 'notes'),
                          },
                          clip(String(book.title || '—'), 20),
                        ),
                      ),
                    ),
                exported === '' ? null : h('p', { className: 'wr-notice-line' }, t('export.saved', { files: exported })),
                // 热力图在总览里已经有了，积累页再画一遍只是重复。
              ),
      )
    }

    // ---------------------------------------------------------------- export
    function fmtBytes(bytes) {
      const value = Number(bytes) || 0
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
      return `${(value / 1024 / 1024).toFixed(1)} MB`
    }

    function saveBlob(filename, text, type) {
      try {
        const blob = new Blob([text], { type: type || 'text/markdown;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = filename
        document.body.appendChild(anchor)
        anchor.click()
        document.body.removeChild(anchor)
        setTimeout(() => URL.revokeObjectURL(url), 4000)
        return true
      } catch {
        return false
      }
    }

    const EXPORT_OPTIONS = [
      ['excerpts', 'export.opt.excerpts'],
      ['thoughts', 'export.opt.thoughts'],
      ['meta', 'export.opt.meta'],
      ['chapter', 'export.opt.chapter'],
      ['star', 'export.opt.star'],
      ['sourceUrl', 'export.opt.sourceUrl'],
    ]

    /** Preview / copy / download / save-to-folder for one selection. */
    function ExportPanel(props) {
      const selector = props.selector || {}
      const [options, setOptions] = useState({ excerpts: true, thoughts: true, meta: true, chapter: true, star: true, sourceUrl: true })
      const [preview, setPreview] = useState(null)
      const [busy, setBusy] = useState(true)
      const [saving, setSaving] = useState(false)
      const [message, setMessage] = useState('')
      const [dir, setDir] = useState('')
      // Keep as the 7th useState so render-smoke hookSeeds order stays intact.
      const [format, setFormat] = useState('markdown')
      const selectorKey = JSON.stringify(selector)

      useEffect(() => {
        let cancelled = false
        void (async () => {
          try {
            const info = await apiExportDir()
            if (!cancelled) setDir(info.dir || '')
          } catch {
            // the directory is informational only
          }
        })()
        return () => {
          cancelled = true
        }
      }, [])

      useEffect(() => {
        let cancelled = false
        setBusy(true)
        void (async () => {
          try {
            const result = await apiExport(JSON.parse(selectorKey), { ...options, format }, 'preview')
            if (cancelled) return
            setPreview(result)
            setMessage('')
          } catch (error) {
            if (!cancelled) setMessage(t('export.failed', { error: String(error.message || error) }))
          } finally {
            if (!cancelled) setBusy(false)
          }
        })()
        return () => {
          cancelled = true
        }
      }, [selectorKey, options, format])

      const toggleOption = (key) => setOptions((prev) => ({ ...prev, [key]: !prev[key] }))

      const lines = preview ? String(preview.markdown || '').split('\n') : []
      const shown = lines.slice(0, 30)
      const hasConflict = Boolean(preview && preview.existing && preview.existing.handEdited)

      const onSave = async (conflictPolicy) => {
        setSaving(true)
        setMessage('')
        try {
          const payload = { ...options, format }
          if (conflictPolicy) payload.conflictPolicy = conflictPolicy
          const result = await apiExport(JSON.parse(selectorKey), payload, 'file')
          if (result.writeAction === 'appended') {
            setMessage(t('export.appended', { count: String(result.appendedCount || 0), files: result.path || '' }))
          } else if (result.writeAction === 'no-new-entries') {
            setMessage(t('export.noNewEntries', { files: result.path || '' }))
          } else {
            setMessage(t('export.saved', { files: result.path || '' }))
          }
        } catch (error) {
          setMessage(t('export.failed', { error: String(error.message || error) }))
        } finally {
          setSaving(false)
        }
      }

      const summary =
        preview === null
          ? busy
            ? t('state.loading')
            : ''
          : t('export.summary', { entries: fmtCount((preview.excerpts || 0) + (preview.thoughts || 0)), books: fmtCount(preview.books || 0) })

      return h(
        'div',
        { className: 'wr-modal-mask', onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose() } },
        h(
          'div',
          {
            className: 'wr-modal wr-export',
            role: 'dialog',
            'aria-modal': 'true',
            onKeyDown: (event) => {
              if (event.key === 'Escape') props.onClose()
            },
          },
          h('div', { className: 'wr-export-head' },
            h('h3', null, t('export.title')),
            h('span', { className: 'wr-muted' }, summary),
          ),
          h(
            'div',
            { className: 'wr-export-mode' },
            h(
              'div',
              { className: 'wr-seg', role: 'group' },
              h('button', { type: 'button', 'data-format': 'markdown', 'data-active': format === 'markdown', 'aria-pressed': format === 'markdown', onClick: () => setFormat('markdown') }, t('export.mode.markdown')),
              h('button', { type: 'button', 'data-format': 'source-pack', 'data-active': format === 'source-pack', 'aria-pressed': format === 'source-pack', onClick: () => setFormat('source-pack') }, t('export.mode.sourcePack')),
            ),
          ),
          h(
            'div',
            { className: 'wr-export-opts' },
            h('span', { className: 'wr-muted' }, t('export.options')),
            EXPORT_OPTIONS.map(([key, label]) =>
              h(
                'button',
                { key, className: 'wr-chip', type: 'button', 'data-active': options[key] ? 'true' : 'false', onClick: () => toggleOption(key) },
                t(label),
              ),
            ),
          ),
          h(
            'div',
            { className: 'wr-export-body' },
            busy
              ? h('div', { className: 'wr-empty' }, h('span', { className: 'wr-spinner' }), h('div', { style: { marginTop: '10px' } }, t('state.loading')))
              : preview === null || lines.length === 0
                ? h('div', { className: 'wr-empty' }, h('strong', null, t('export.emptySelection')))
                : h(
                    'div',
                    null,
                    h('div', { className: 'wr-export-label' },
                      h('span', null, t('export.previewLabel')),
                      h('span', { className: 'wr-muted' }, t('export.previewHint', { lines: String(shown.length), total: String(lines.length), bytes: fmtBytes(preview.bytes) })),
                    ),
                    h('pre', { className: 'wr-export-preview' }, shown.join('\n')),
                  ),
          ),
          hasConflict ? h('div', { className: 'wr-export-conflict', role: 'status' }, t('export.conflictNotice')) : null,
          message ? h('p', { className: 'wr-notice', style: { marginTop: '12px' } }, message) : null,
          dir ? h('p', { className: 'wr-muted', style: { marginTop: '10px', wordBreak: 'break-all' } }, t('settings.exportDir') + `：${dir}`) : null,
          h(
            'div',
            { className: 'wr-modal-foot' },
            h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: props.onClose }, t('export.close')),
            preview && lines.length > 0
              ? h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: () => void copyText(preview.markdown) }, t('export.copyAll'))
              : null,
            preview && lines.length > 0
              ? h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: () => saveBlob(preview.filename || 'export.md', preview.markdown) }, t('export.download'))
              : null,
            hasConflict
              ? h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: saving || busy || !preview || lines.length === 0, onClick: () => void onSave('append') }, t('export.saveAppend'))
              : null,
            h(
              'button',
              { className: 'wr-btn wr-btn-primary', type: 'button', disabled: saving || busy || !preview || lines.length === 0, onClick: () => void onSave(hasConflict ? 'new-file' : undefined) },
              saving ? t('export.saving') : hasConflict ? t('export.saveNew') : t('export.save'),
            ),
          ),
        ),
      )
    }

    function StreamView(props) {
      const data = props.data || {}
      const kind = props.kind === 'thought' ? 'thought' : 'note'
      const source = kind === 'note' ? data.notes || [] : data.thoughts || []
      const [query, setQuery] = useState('')
      const [bookFilter, setBookFilter] = useState('all')
      const [mode, setMode] = useState('wall')
      const [page, setPage] = useState(0)
      const [selected, setSelected] = useState(new Set())
      const [exporting, setExporting] = useState(null)
      // Batch selection replaces the per-card actions: one card image at a time
      // is the whole point of the format, so the entry disappears here.
      const batch = selected.size > 0
      // The panel takes (kind, record); StreamView knows its own kind, so it has
      // to hand the row a single-argument callback instead of forwarding
      // props.onQuote verbatim. Forwarding it dropped the kind and the panel
      // never opened (see docs/repro-quote-click.md).
      const quoteRow = batch || typeof props.onQuote !== 'function' ? null : (record) => props.onQuote(kind, record)

      const bookOptions = useMemo(() => {
        const seen = new Map()
        for (const item of source) {
          if (!item.bookId) continue
          seen.set(item.bookId, item.bookTitle || item.bookId)
        }
        return Array.from(seen.entries()).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'zh-Hans-CN'))
      }, [source])

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        return source.filter((item) => {
          if (bookFilter !== 'all' && item.bookId !== bookFilter) return false
          if (needle === '') return true
          if (kind === 'note') return contains(item.text, needle) || contains(item.bookTitle, needle) || contains(item.chapterTitle, needle) || contains(item.author, needle)
          return contains(item.content, needle) || contains(item.bookTitle, needle) || contains(item.chapterName, needle) || contains(item.author, needle)
        })
      }, [source, query, bookFilter, kind])

      // Thoughts carry a chapter name, highlights a chapter title, and WeRead
      // does not link them; chapter-level context is the only honest pairing.
      const chapterIndex = useMemo(() => {
        const map = new Map()
        for (const note of data.notes || []) {
          const key = `${note.bookId}|${note.chapterTitle || ''}`
          const bucket = map.get(key)
          if (bucket) bucket.push(note)
          else map.set(key, [note])
        }
        return map
      }, [data.notes])
      const contextOf = (thought) => (thought.chapterName ? chapterIndex.get(`${thought.bookId}|${thought.chapterName}`) || [] : [])

      useEffect(() => {
        setPage(0)
        setSelected(new Set())
      }, [query, bookFilter, kind, mode])

      const pageSize = kind === 'note' ? 24 : 20
      const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
      const current = Math.min(page, pageCount - 1)
      const visible = filtered.slice(current * pageSize, current * pageSize + pageSize)

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-toolbar' },
          h('input', {
            className: 'wr-input',
            style: { width: '260px' },
            placeholder: t(kind === 'note' ? 'note.search' : 'thought.search'),
            value: query,
            onChange: (event) => setQuery(event.target.value),
          }),
          h(
            'select',
            {
              className: 'wr-select',
              style: { maxWidth: '240px' },
              title: t('filter.allBooks'),
              value: bookFilter,
              onChange: (event) => setBookFilter(event.target.value),
            },
            h('option', { value: 'all' }, t('filter.allBooks')),
            // Titles are cut short: a 40-character name would otherwise blow the
            // native popup out to the width of the whole window.
            bookOptions.map(([id, title]) => h('option', { key: id, value: id, title }, clip(title, 24))),
          ),
          h('div', { className: 'wr-toolbar-fill' }),
          batch && typeof props.onQuote === 'function' ? h('span', { className: 'wr-chip-stat wr-quote-batch' }, t('quote.batchBlocked')) : null,
          selected.size > 0 ? h('span', { className: 'wr-chip-stat' }, t('export.selected', { count: String(selected.size) })) : null,
          h(
            'button',
            {
              className: 'wr-btn wr-btn-ghost',
              type: 'button',
              disabled: visible.length === 0,
              onClick: () => {
                const next = new Set(selected)
                const drop = visible.every((item) => next.has(item.id))
                for (const item of visible) {
                  if (drop) next.delete(item.id)
                  else next.add(item.id)
                }
                setSelected(next)
              },
            },
            t('export.selectPage'),
          ),
          selected.size > 0
            ? h(
                'button',
                { className: 'wr-btn', type: 'button', onClick: () => setExporting(kind === 'note' ? { noteIds: Array.from(selected) } : { thoughtIds: Array.from(selected) }) },
                t('export.exportSelected'),
              )
            : null,
          selected.size > 0 ? h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: () => setSelected(new Set()) }, t('export.clear')) : null,
          h(
            'button',
            {
              className: 'wr-btn wr-btn-ghost',
              type: 'button',
              disabled: filtered.length === 0,
              onClick: () => setExporting(kind === 'note' ? { noteIds: filtered.map((item) => item.id) } : { thoughtIds: filtered.map((item) => item.id) }),
            },
            t('export.exportAll'),
          ),
          h('span', { className: 'wr-muted' }, `${filtered.length}`),
          h(
            'div',
            { className: 'wr-tabs' },
            h('button', { className: 'wr-tab', type: 'button', 'data-active': mode === 'wall', onClick: () => setMode('wall') }, t('view.wall')),
            h('button', { className: 'wr-tab', type: 'button', 'data-active': mode === 'list', onClick: () => setMode('list') }, t('view.list')),
          ),
        ),
        filtered.length === 0
          ? h(
              'div',
              { className: 'wr-empty' },
              h('strong', null, t(kind === 'note' ? 'empty.notes' : 'empty.thoughts')),
              h('span', null, t(kind === 'note' ? 'empty.notesHint' : 'empty.thoughtsHint')),
            )
          : h(
              'div',
              { className: mode === 'wall' ? 'wr-cols' : 'wr-list' },
              visible.map((item) => {
                const pick = () =>
                  setSelected((prev) => {
                    const next = new Set(prev)
                    if (next.has(item.id)) next.delete(item.id)
                    else next.add(item.id)
                    return next
                  })
                return kind === 'note'
                  ? h(NoteRow, { key: item.id, note: item, needle: query.trim(), selected: selected.has(item.id), focus: String(props.focusId || '') === String(item.id), onToggle: pick, onQuote: quoteRow, onOpen: props.onOpenBook ? () => props.onOpenBook(item.bookId, kind) : null })
                  : h(ThoughtRow, {
                      key: item.id,
                      thought: item,
                      needle: query.trim(),
                      wall: mode === 'wall',
                      context: contextOf(item),
                      selected: selected.has(item.id),
                      focus: String(props.focusId || '') === String(item.id),
                      onToggle: pick,
                      onQuote: quoteRow,
                      onOpen: props.onOpenBook ? () => props.onOpenBook(item.bookId, kind) : null,
                    })
              }),
            ),
        filtered.length > pageSize
          ? h(
              'div',
              { className: 'wr-pager' },
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current === 0, onClick: () => setPage(Math.max(0, current - 1)) }, `‹${t('pager.prev')}`),
              h('span', { className: 'wr-muted' }, t('pager.page', { page: String(current + 1), total: String(pageCount) })),
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current >= pageCount - 1, onClick: () => setPage(Math.min(pageCount - 1, current + 1)) }, `${t('pager.next')} →`),
            )
          : null,
        exporting ? h(ExportPanel, { selector: exporting, onClose: () => setExporting(null) }) : null,
      )
    }

    function BookView(props) {
      const book = props.book || {}
      const data = props.data || {}
      const [tab, setTab] = useState(props.initialTab === 'thoughts' ? 'thoughts' : 'notes')
      const [query, setQuery] = useState('')
      const [page, setPage] = useState(0)
      const [exporting, setExporting] = useState(false)

      const notes = useMemo(() => (data.notes || []).filter((note) => note.bookId === book.bookId), [data.notes, book.bookId])
      const thoughts = useMemo(() => (data.thoughts || []).filter((thought) => thought.bookId === book.bookId), [data.thoughts, book.bookId])
      // Highlights grouped by chapter: the only honest context a thought can
      // show, because WeRead never links a thought to one specific highlight.
      const chapterIndex = useMemo(() => {
        const map = new Map()
        for (const note of notes) {
          const key = note.chapterTitle || ''
          if (key === '') continue
          const bucket = map.get(key)
          if (bucket) bucket.push(note)
          else map.set(key, [note])
        }
        return map
      }, [notes])
      const needle = query.trim().toLowerCase()
      const visibleNotes = needle === '' ? notes : notes.filter((note) => contains(note.text, needle) || contains(note.chapterTitle, needle))
      const visibleThoughts = needle === '' ? thoughts : thoughts.filter((thought) => contains(thought.content, needle) || contains(thought.chapterName, needle))

      useEffect(() => {
        setPage(0)
      }, [tab, query])

      const activeList = tab === 'notes' ? visibleNotes : visibleThoughts
      const pageSize = 24
      const pageCount = Math.max(1, Math.ceil(activeList.length / pageSize))
      const current = Math.min(page, pageCount - 1)
      const pageItems = activeList.slice(current * pageSize, current * pageSize + pageSize)

      // F3: arriving from a source chip should land on the row that was cited,
      // not on whatever page the reader left the book at.
      useEffect(() => {
        const id = String(props.focusId || '')
        if (id === '') return
        const at = activeList.findIndex((item) => String(item.id) === id)
        if (at >= 0) setPage(Math.floor(at / pageSize))
      }, [props.focusId, activeList, pageSize])

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-toolbar' },
          h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: props.onBack }, `← ${t('book.back')}`),
        ),
        h(
          'div',
          { className: 'wr-detail-head' },
          h('div', { className: 'wr-detail-cover' }, h(Cover, { book })),
          h(
            'div',
            { className: 'wr-detail-main' },
            h('h2', { className: 'wr-detail-title' }, book.title || '未命名'),
            h('div', { className: 'wr-detail-author' }, book.author || '—'),
            h(
              'div',
              { className: 'wr-flex' },
              book.group && book.group !== book.category ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', border: '1px solid var(--dsw-alias-border-l1)' } }, book.group) : null,
              book.category ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-l1)' } }, book.category) : null,
              book.finishReading === 1 ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-l1)' } }, t('shelf.finished')) : null,
              book.rating > 0 ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-state-warn-primary)', border: '1px solid var(--dsw-alias-border-l1)' } }, `${t('book.rating')} ${(book.rating / 10).toFixed(1)}${book.ratingCount > 0 ? ` (${fmtCount(book.ratingCount)})` : ''}`) : null,
              book.publisher ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-l1)' } }, book.publisher) : null,
              book.publishYear ? h('span', { className: 'wr-badge', style: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-l1)' } }, `${t('book.year')} ${book.publishYear}`) : null,
            ),
            book.readingProgress > 0
              ? h(
                  'div',
                  { style: { marginTop: '6px', maxWidth: '320px' } },
                  h('div', { className: 'wr-row-sub' }, `${t('book.progress')} ${Math.round(book.readingProgress)}%`),
                  h('div', { className: 'wr-progress' }, h('span', { style: { width: `${Math.max(2, Math.min(100, book.readingProgress))}%` } })),
                )
              : null,
            book.intro ? h('p', { className: 'wr-notice', style: { maxHeight: '80px', overflow: 'auto' } }, book.intro) : null,
          ),
        ),
        h(
          'div',
          { className: 'wr-toolbar', style: { marginTop: '18px' } },
          h(
            'div',
            { className: 'wr-tabs' },
            h('button', { className: 'wr-tab', type: 'button', 'data-active': tab === 'notes', onClick: () => setTab('notes') }, `${t('nav.notes')} ${notes.length}`),
            h('button', { className: 'wr-tab', type: 'button', 'data-active': tab === 'thoughts', onClick: () => setTab('thoughts') }, `${t('nav.thoughts')} ${thoughts.length}`),
          ),
          h('input', { className: 'wr-input', style: { width: '240px' }, placeholder: t('book.searchNotes'), value: query, onChange: (event) => setQuery(event.target.value) }),
          h('div', { className: 'wr-toolbar-fill' }),
          bookDeepLink(book.bookId) !== ''
            ? h('a', { className: 'wr-btn wr-btn-ghost wr-open-weread', href: bookDeepLink(book.bookId) }, t('book.openWeRead'))
            : null,
          h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: notes.length + thoughts.length === 0, onClick: () => setExporting(true) }, t('export.book')),
        ),
        activeList.length === 0
          ? h('div', { className: 'wr-empty' }, h('strong', null, t('book.empty')))
          : h(
              'div',
              { className: 'wr-cols' },
              pageItems.map((item) => {
                const quote = typeof props.onQuote === 'function' ? (record) => props.onQuote(tab === 'notes' ? 'note' : 'thought', record) : null
                return tab === 'notes'
                  ? h(NoteRow, { key: item.id, note: item, needle: needle, onQuote: quote })
                  : h(ThoughtRow, { key: item.id, thought: item, needle: needle, wall: true, onQuote: quote, context: chapterIndex.get(item.chapterName || '') || [] })
              }),
            ),
        activeList.length > pageSize
          ? h(
              'div',
              { className: 'wr-pager' },
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current === 0, onClick: () => setPage(Math.max(0, current - 1)) }, `‹${t('pager.prev')}`),
              h('span', { className: 'wr-muted' }, t('pager.page', { page: String(current + 1), total: String(pageCount) })),
              h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: current >= pageCount - 1, onClick: () => setPage(Math.min(pageCount - 1, current + 1)) }, `${t('pager.next')} →`),
            )
          : null,
        exporting ? h(ExportPanel, { selector: { bookIds: [book.bookId] }, onClose: () => setExporting(false) }) : null,
      )
    }

    function SearchResults(props) {
      const query = props.query.trim()
      const needle = query.toLowerCase()
      const data = props.data || {}
      const [type, setType] = useState('all')
      const groups = useMemo(() => {
        if (needle === '') return { books: [], notes: [], thoughts: [] }
        return {
          books: (data.books || []).filter((book) => contains(book.title, needle) || contains(book.author, needle) || contains(book.category, needle)).slice(0, 12),
          notes: (data.notes || []).filter((note) => contains(note.text, needle) || contains(note.bookTitle, needle) || contains(note.chapterTitle, needle)).slice(0, 30),
          thoughts: (data.thoughts || []).filter((thought) => contains(thought.content, needle) || contains(thought.bookTitle, needle)).slice(0, 30),
        }
      }, [data, needle])

      const bookIndex = useMemo(() => {
        const index = new Map()
        for (const book of data.books || []) index.set(book.bookId, book)
        return index
      }, [data])
      const openBookOf = (bookId, tab) => {
        const book = bookIndex.get(bookId)
        if (book && typeof props.onOpenBook === 'function') props.onOpenBook(book, tab)
      }

      const total = groups.books.length + groups.notes.length + groups.thoughts.length
      if (total === 0) return h('div', { className: 'wr-empty' }, h('strong', null, t('search.empty', { query })))

      const show = (key) => type === 'all' || type === key
      const chips = [
        ['all', t('search.typeAll'), total],
        ['books', t('search.typeBooks'), groups.books.length],
        ['notes', t('search.notes'), groups.notes.length],
        ['thoughts', t('search.thoughts'), groups.thoughts.length],
      ]

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-toolbar' },
          h(
            'div',
            { className: 'wr-chips' },
            chips.map(([key, label, count]) =>
              h('button', { key, className: 'wr-chip', type: 'button', 'data-active': type === key, onClick: () => setType(key) }, `${label} ${count}`),
            ),
          ),
          h('div', { className: 'wr-toolbar-fill' }),
        ),
        show('books') && groups.books.length > 0
          ? h(
              'div',
              { className: 'wr-section' },
              h('h3', { className: 'wr-section-title' }, t('search.books'), h('span', { className: 'wr-section-hint' }, String(groups.books.length))),
              h('div', { className: 'wr-grid' }, groups.books.map((book) => h(BookCard, { key: book.bookId, book, onOpen: props.onOpenBook }))),
            )
          : null,
        show('notes') && groups.notes.length > 0
          ? h(
              'div',
              { className: 'wr-section' },
              h('h3', { className: 'wr-section-title' }, t('search.notes'), h('span', { className: 'wr-section-hint' }, String(groups.notes.length))),
              h('div', { className: 'wr-cols' }, groups.notes.map((note) => h(NoteRow, { key: note.id, note, needle, onQuote: typeof props.onQuote === 'function' ? (record) => props.onQuote('note', record) : null, onOpen: () => openBookOf(note.bookId, 'notes') }))),
            )
          : null,
        show('thoughts') && groups.thoughts.length > 0
          ? h(
              'div',
              { className: 'wr-section' },
              h('h3', { className: 'wr-section-title' }, t('search.thoughts'), h('span', { className: 'wr-section-hint' }, String(groups.thoughts.length))),
              h('div', { className: 'wr-cols' }, groups.thoughts.map((thought) => h(ThoughtRow, { key: thought.id, thought, needle, wall: true, onQuote: typeof props.onQuote === 'function' ? (record) => props.onQuote('thought', record) : null, onOpen: () => openBookOf(thought.bookId, 'thoughts') }))),
            )
          : null,
      )
    }

    // ------------------------------------------------------------- new views
    // 1.3.0 的两个新地方：
    //   insights —— 六个分类（精选/回顾/决策/觉察/灵感/我的），点卡片开结果面板；
    //   walk     —— 跨书关联图谱 + 线索卡，点周边节点换中心继续走。
    // 模板与文案的真源在客户端：宿主 GET /insight/templates 只回中文。
    // 1.3.0 的洞察目录由客户端自带：宿主 GET /insight/templates 只回中文
    // title/desc，而界面必须 zh/en 成对，所以模板文案的唯一真源在这里；
    // 宿主目录只用来确认"这个版本还认识哪些模板"——不认识的卡片不渲染，
    // 免得点开必然 400 UNKNOWN_TEMPLATE。
    const INSIGHT_ICON_PATHS = {
      // 24 网格、1.5 描边、圆端点的线性图标：只用圆、方、线、弧这几种几何原语，
      // 卡片里显示 16px 依然认得出来，五套 palette 与四个 tone 下都不打架。
      spark: ['M12 4.6l2.2 5.2 5.2 2.2-5.2 2.2L12 19.4l-2.2-5.2L4.6 12l5.2-2.2z'],
      calendar: ['M7 5h10a2 2 0 012 2v11a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2Z', 'M5 9.4h14', 'M9 4.4v3M15 4.4v3'],
      clock: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M12 8.4V12l2.6 1.8'],
      revisit: ['M12 4.6a7.4 7.4 0 11-7.4 7.4', 'M4.6 8.4v4h4'],
      route: ['M6.2 6.1a1.9 1.9 0 100 3.8 1.9 1.9 0 000-3.8Z', 'M17.8 14.1a1.9 1.9 0 100 3.8 1.9 1.9 0 000-3.8Z', 'M8.1 8h4.7a3.2 3.2 0 013.2 3.2v2.9'],
      people: ['M9.2 11.4a3.1 3.1 0 100-6.2 3.1 3.1 0 000 6.2Z', 'M3.8 19.2a5.4 5.4 0 0110.8 0', 'M15.6 5.6a3.1 3.1 0 010 5.8', 'M16.2 14.2a5.4 5.4 0 014 5'],
      grid: ['M5 5h5.2v5.2H5z', 'M13.8 5H19v5.2h-5.2z', 'M5 13.8h5.2V19H5z', 'M13.8 13.8H19V19h-5.2z'],
      target: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6Z'],
      scale: ['M12 4.6v14.8', 'M6.2 8.2h11.6', 'M3.8 14.2 6.2 8.2l2.4 6a2.4 2.4 0 01-4.8 0Z', 'M15.4 14.2l2.4-6 2.4 6a2.4 2.4 0 01-4.8 0Z'],
      reverse: ['M7 8.6h9.2', 'M13.4 5.8 16.2 8.6l-2.8 2.8', 'M17 15.4H7.8', 'M10.6 12.6 7.8 15.4l2.8 2.8'],
      step: ['M4.6 18.6h3.8v-4.1h4v-4.1h4V5.4'],
      question: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M9.7 9.6a2.4 2.4 0 114 2c-.9.7-1.7 1.2-1.7 2.3', 'M12 16.4v.2'],
      eye: ['M3.4 12S6.6 6.6 12 6.6 20.6 12 20.6 12 17.4 17.4 12 17.4 3.4 12 3.4 12Z', 'M12 9.6a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8Z'],
      compass: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M15 9l-1.9 5.1L8 16l1.9-5.1z'],
      split: ['M12 4.6v5', 'M12 9.6 6.8 14v4.6', 'M12 9.6l5.2 4.4v4.6'],
      panes: ['M4.8 6.4h6v11.2h-6z', 'M13.2 6.4h6v11.2h-6z'],
      portrait: ['M12 5.4a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4Z', 'M5.6 19.4a6.4 6.4 0 0112.8 0'],
      expand: ['M14.4 4.6h5v5', 'M9.6 19.4h-5v-5', 'M19.4 4.6 14 10', 'M4.6 19.4 10 14'],
      copy: ['M8.8 8.4h10.6V20H8.8z', 'M15.2 8.4V4.4H4.6v10.8h4.2'],
      check: ['M5.2 12.6 9.6 17 18.8 7.4'],
      bolt: ['M13.2 3.8 6.6 13.4h4.4l-.6 6.8 6.8-9.8h-4.4z'],
      globe: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M4.8 12h14.4', 'M12 4.6c2.2 2.4 3.3 4.9 3.3 7.4s-1.1 5-3.3 7.4c-2.2-2.4-3.3-4.9-3.3-7.4s1.1-5 3.3-7.4Z'],
      leaf: ['M20 4.6c0 8.2-4.3 12.2-9.1 12.2A5.1 5.1 0 015.8 11.7c0-4.5 4.7-7.1 14.2-7.1Z', 'M4.6 19.4c2.3-4 4.6-6.3 8-8.2'],
      book: ['M12 6.6C10.2 5.4 7.8 4.8 5 4.8v12.9c2.8 0 5.2.6 7 1.8 1.8-1.2 4.2-1.8 7-1.8V4.8c-2.8 0-5.2.6-7 1.8Z', 'M12 6.6v12.9'],
      refresh: ['M18.8 12a6.8 6.8 0 11-2-4.8', 'M18.8 4.6v4.9h-4.9'],
      arrow: ['M4.8 12h13.6', 'M13.2 6.8 18.4 12l-5.2 5.2'],
      image: ['M5.2 5.4h13.6v13.2H5.2z', 'M5.2 15.2l4.1-4.1 3.3 3.3 2.7-2.7 3.9 3.9', 'M9.4 9.4v.01'],
      close: ['M6 6l12 12', 'M18 6L6 18'],
      star: ['M12 4.6l2.2 4.5 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5L4.8 9.8l5-.7z'],
      trash: ['M5.4 7.2h13.2', 'M9.4 7.2V4.8h5.2v2.4', 'M7.4 7.2l.9 12h7.4l.9-12'],
      save: ['M7 4.8h10v14.8l-5-3.4-5 3.4z'],
      info: ['M12 4.6a7.4 7.4 0 100 14.8 7.4 7.4 0 000-14.8Z', 'M12 11v5.2', 'M12 8.1v.01'],
    }

    const INSIGHT_CATEGORY_META = [
      { id: 'featured', titleKey: 'insight.cat.featured', descKey: 'insight.cat.desc.featured', icon: 'spark' },
      { id: 'review', titleKey: 'insight.cat.review', descKey: 'insight.cat.desc.review', icon: 'calendar' },
      { id: 'decision', titleKey: 'insight.cat.decision', descKey: 'insight.cat.desc.decision', icon: 'scale' },
      { id: 'awareness', titleKey: 'insight.cat.awareness', descKey: 'insight.cat.desc.awareness', icon: 'eye' },
      { id: 'inspiration', titleKey: 'insight.cat.inspiration', descKey: 'insight.cat.desc.inspiration', icon: 'leaf' },
      { id: 'mine', titleKey: 'insight.cat.mine', descKey: 'insight.cat.desc.mine', icon: 'book' },
    ]

    const INSIGHT_TEMPLATE_META = [
      { id: 'review.track', category: 'review', titleKey: 'insight.t.review.track.title', descKey: 'insight.t.review.track.desc', icon: 'route' },
      { id: 'review.revisit', category: 'review', titleKey: 'insight.t.review.revisit.title', descKey: 'insight.t.review.revisit.desc', icon: 'revisit' },
      { id: 'decision.multiview', category: 'decision', titleKey: 'insight.t.decision.multiview.title', descKey: 'insight.t.decision.multiview.desc', icon: 'panes' },
      { id: 'decision.reverse', category: 'decision', titleKey: 'insight.t.decision.reverse.title', descKey: 'insight.t.decision.reverse.desc', icon: 'reverse' },
      { id: 'awareness.question', category: 'awareness', titleKey: 'insight.t.awareness.question.title', descKey: 'insight.t.awareness.question.desc', icon: 'question' },
      { id: 'review.authors', category: 'awareness', titleKey: 'insight.t.review.authors.title', descKey: 'insight.t.review.authors.desc', icon: 'people' },
      { id: 'inspiration.counter', category: 'inspiration', titleKey: 'insight.t.inspiration.counter.title', descKey: 'insight.t.inspiration.counter.desc', icon: 'bolt' },
      { id: 'inspiration.expand', category: 'inspiration', titleKey: 'insight.t.inspiration.expand.title', descKey: 'insight.t.inspiration.expand.desc', icon: 'expand' },
    ]

    const INSIGHT_TEMPLATE_BY_ID = new Map(INSIGHT_TEMPLATE_META.map((item) => [item.id, item]))
    // 数据还没到（或宿主返回 null）时的空壳，任何地方都不用再写一遍守卫。
    const INSIGHT_EMPTY_DATA = { books: [], notes: [], thoughts: [], counts: {} }
    // 宿主的关系名是中文常量，界面要 zh/en 成对，所以按原文查键，查不到就原样显示。
    const WALK_RELATION_KEYS = {
      '概念共振': 'walk.rel.concept',
      '反例对照': 'walk.rel.contrast',
      '跨界隐喻': 'walk.rel.metaphor',
      '前后呼应': 'walk.rel.echo',
      '同域参照': 'walk.rel.domain',
      '时间回声': 'walk.rel.time',
      '强制对照': 'walk.rel.force',
    }

    function insightCategoryOf(id) {
      return INSIGHT_CATEGORY_META.find((item) => item.id === id) || INSIGHT_CATEGORY_META[0]
    }

    function insightRefOf(bookId, recordId) {
      return `${String(bookId || '')}:${String(recordId || '')}`
    }

    /** [bookId:recordId] → 记录本身。答案里的引用靠它变成可点的 chip。 */
    function insightRecordIndex(data) {
      const index = new Map()
      const source = data || INSIGHT_EMPTY_DATA
      for (const note of Array.isArray(source.notes) ? source.notes : []) {
        index.set(insightRefOf(note.bookId, note.id), {
          kind: 'note',
          bookId: String(note.bookId || ''),
          recordId: String(note.id || ''),
          bookTitle: String(note.bookTitle || ''),
          chapter: String(note.chapterTitle || ''),
          text: String(note.text || ''),
          createTime: Number(note.createTime) || 0,
        })
      }
      for (const thought of Array.isArray(source.thoughts) ? source.thoughts : []) {
        index.set(insightRefOf(thought.bookId, thought.id), {
          kind: 'thought',
          bookId: String(thought.bookId || ''),
          recordId: String(thought.id || ''),
          bookTitle: String(thought.bookTitle || ''),
          chapter: String(thought.chapterName || ''),
          text: String(thought.content || ''),
          createTime: Number(thought.createTime) || 0,
        })
      }
      return index
    }

    /** 「同书同章的想法」：线索卡里原文与个人想法并排出现，靠它一眼找到。 */
    function insightThoughtIndex(data) {
      const index = new Map()
      const source = data || INSIGHT_EMPTY_DATA
      for (const thought of Array.isArray(source.thoughts) ? source.thoughts : []) {
        const key = `${String(thought.bookId || '')}|${String(thought.chapterName || '')}`
        const content = String(thought.content || '').trim()
        if (content !== '' && !index.has(key)) index.set(key, content)
      }
      return index
    }

    function insightScopePayload(scope) {
      const kind = scope && scope.kind ? scope.kind : 'all'
      if (kind === 'recent') return { kind: 'recent', days: Number(scope.days) || 30 }
      if (kind === 'book' && scope.bookId) return { kind: 'book', bookId: String(scope.bookId) }
      return { kind: 'all' }
    }

    function insightScopeText(scope, bookTitle) {
      const kind = scope && scope.kind ? scope.kind : 'all'
      if (kind === 'recent') return t('insight.scope.recentLabel', { days: Number(scope.days) || 30 })
      if (kind === 'book') return t('insight.scope.bookLabel', { title: clip(bookTitle || scope.bookId || '', 16) })
      return t('insight.scope.allLabel')
    }

    /** 范围里的记录 / 书：面板一打开就给数，不等模型返回。 */
    function insightScopeCounts(data, scope) {
      const source = data || INSIGHT_EMPTY_DATA
      const kind = String((scope && scope.kind) || 'all')
      const days = Number(scope && scope.days) || 30
      const nowMs = Date.now()
      const sinceMs = nowMs - days * 86400000
      const wanted = String((scope && scope.bookId) || '')
      const books = new Set()
      let records = 0
      const take = (row) => {
        if (!row) return
        const raw = Number(row.createTime) || 0
        const at = raw > 100000000000 ? raw : raw * 1000
        const bookId = String(row.bookId || '')
        if (kind === 'book' && bookId !== wanted) return
        if (kind === 'recent' && at < sinceMs) return
        records += 1
        if (bookId !== '') books.add(bookId)
      }
      for (const note of Array.isArray(source.notes) ? source.notes : []) take(note)
      for (const thought of Array.isArray(source.thoughts) ? source.thoughts : []) take(thought)
      return { records, books: books.size }
    }

    /**
     * 书名 / 作者 / 分类 / 简介模糊匹配：范围搜索框和门禁断言共用这一条规则。
     * 只搜书名与作者会漏——比如「宋词」常常只出现在书的分类或简介里。
     */
    function insightBookMatches(book, query) {
      const q = String(query || '').trim().toLowerCase()
      if (q === '') return true
      const fields = [
        String((book && book.title) || ''),
        String((book && book.author) || ''),
        String((book && book.category) || ''),
        String((book && book.intro) || ''),
      ]
      return fields.some((field) => field.toLowerCase().indexOf(q) >= 0)
    }

    /** 宿主错误码 → 人话：面板只照这里说话，不把 i18n 键名漏给用户。 */
    function insightErrorKeys(code) {
      const table = {
        'max-tokens': ['insight.err.maxTokens.title', 'insight.err.maxTokens.next'],
        'empty-answer': ['insight.err.emptyAnswer.title', 'insight.err.emptyAnswer.next'],
        timeout: ['insight.err.timeout.title', 'insight.err.timeout.next'],
        network: ['insight.err.network.title', 'insight.err.network.next'],
        http: ['insight.err.http.title', 'insight.err.http.next'],
        'no-model': ['insight.err.noModel.title', 'insight.err.noModel.next'],
        'empty-scope': ['insight.err.emptyScope.title', 'insight.err.emptyScope.next'],
        aborted: ['insight.err.aborted.title', 'insight.err.aborted.next'],
      }
      return table[String(code || '')] || ['insight.err.other.title', 'insight.err.other.next']
    }

    // 降级不是错误：文案只说"这次少了什么"，不吓人，也不假装修好了。
    function insightDegradedKeys(reason) {
      if (reason === 'no-model') return ['insight.degraded.noModel.label', 'insight.degraded.noModel.next']
      if (reason === 'empty-answer') return ['insight.degraded.emptyAnswer.label', 'insight.degraded.emptyAnswer.next']
      if (reason === 'model-error') return ['insight.degraded.modelError.label', 'insight.degraded.modelError.next']
      if (reason === 'empty-scope') return ['insight.degraded.emptyScope.label', 'insight.degraded.emptyScope.next']
      return ['insight.degraded.other.label', 'insight.degraded.other.next']
    }

    function walkRelationText(relation) {
      const key = WALK_RELATION_KEYS[String(relation || '')]
      return key ? t(key) : String(relation || '')
    }

    function insightCitationInvalid(citations) {
      if (citations && !Array.isArray(citations) && Array.isArray(citations.invalid)) return citations.invalid.length
      return 0
    }

    function insightCitationList(citations) {
      if (Array.isArray(citations)) return citations.slice(0, 40)
      return []
    }

    /** 导出 Markdown：答案原样带走，引用清单只留能回跳的那些。 */
    function insightMarkdown(entry) {
      const lines = []
      lines.push(`# ${entry.title || ''}`)
      lines.push('')
      lines.push(`> ${entry.categoryLabel || ''} · ${entry.scopeLabel || ''}${entry.dateText ? ` · ${entry.dateText}` : ''}`)
      if (entry.degraded) lines.push(`> ${t('insight.export.degraded')}`)
      lines.push('')
      lines.push(String(entry.answer || ''))
      const citations = insightCitationList(entry.citations)
      if (citations.length > 0) {
        lines.push('')
        lines.push(`## ${t('insight.export.citations')}`)
        for (const item of citations) lines.push(`- ${item && item.label ? String(item.label) : String(item && item.ref ? item.ref : '')}`)
      }
      lines.push('')
      lines.push('---')
      lines.push(t('insight.export.footer'))
      return lines.join('\n')
    }

    // --------------------------------------------------------------- 洞察 API
    const apiInsightCatalog = () => request('/insight/templates')
    const apiInsightSaved = () => request('/insights')
    const apiWalkRound = (startId, limit) => jsonPost('/walk', startId ? { startId, limit: limit || 5 } : { limit: limit || 5 })
    // F20/F21：漫步改成"先缓存、再本地、最后模型补关系"三段，接口也拆开了。
    const apiWalkCached = () => request('/walk/cached')
    const apiWalkSaved = () => request('/walk/saved')
    const apiWalkLocal = (startId, limit) =>
      jsonPost('/walk', Object.assign({ mode: 'local', limit: limit || 5 }, startId ? { startId } : {}))

    /** POST /walk/saved 的裸调用：409 的 body 里带着最新收藏列表，必须自己读 status。 */
    async function walkSavedCall(op, payload, revision) {
      const body = revision === undefined || revision === null ? { op, payload } : { op, payload, revision }
      const response = await fetch(`${API}/walk/saved`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      let parsed = null
      try {
        parsed = await response.json()
      } catch {
        parsed = null
      }
      return { status: response.status, ok: response.ok, body: parsed || {} }
    }

    /** 把响应体里的 SSE 帧一路喂给 onFrame；运行时不支持流时退化成整包。 */
    async function pumpFrames(response, onFrame) {
      if (!response.body || typeof response.body.getReader !== 'function') {
        insightTakeFrames(await response.text(), onFrame)
        return
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })
        buffer = insightTakeFrames(buffer, onFrame)
      }
      buffer += decoder.decode()
      if (buffer.indexOf('data:') >= 0) insightTakeFrames(buffer + '\n\n', onFrame)
    }

    /**
     * POST /walk mode=refine 的流。帧序：open → local → link* → links → done。
     * 模型 8s 超时或异常时宿主仍然把本地 links 发回来，所以失败只影响关系标签。
     */
    async function streamWalkRefine(startId, limit, onFrame, signal) {
      const response = await fetch(`${API}/walk`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify(Object.assign({ mode: 'refine', limit: limit || 5 }, startId ? { startId } : {})),
        signal,
      })
      if (!response.ok) {
        let detail = null
        try {
          detail = await response.json()
        } catch {
          detail = null
        }
        throw new Error(detail && detail.error ? String(detail.error) : `HTTP ${response.status}`)
      }
      await pumpFrames(response, onFrame)
    }

    /**
     * POST /insights 的裸调用：409 时响应体里带着最新列表，request() 会把 body 丢掉，
     * 而前端恰恰需要那份 body 才能"重载重试"，所以这里自己读 status + json。
     */
    async function insightOpCall(op, payload, revision) {
      const body = revision === undefined || revision === null ? { op, payload } : { op, payload, revision }
      const response = await fetch(`${API}/insights`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      let parsed = null
      try {
        parsed = await response.json()
      } catch {
        parsed = null
      }
      return { status: response.status, ok: response.ok, body: parsed || {} }
    }

    /** 把一块缓冲里所有完整的 SSE 帧喂给 onFrame，返回没读完的尾巴。 */
    function insightTakeFrames(buffer, onFrame) {
      let rest = String(buffer || '')
      let at = rest.indexOf('\n\n')
      while (at >= 0) {
        const frame = rest.slice(0, at)
        rest = rest.slice(at + 2)
        for (const line of frame.split('\n')) {
          if (line.indexOf('data:') !== 0) continue
          const raw = line.slice(5).trim()
          if (raw === '') continue
          let parsed = null
          try {
            parsed = JSON.parse(raw)
          } catch {
            parsed = null
          }
          if (parsed && typeof parsed === 'object') onFrame(parsed)
        }
        at = rest.indexOf('\n\n')
      }
      return rest
    }

    /**
     * POST /insight 的流式读取。帧序：open → text* → (error) → (citations) → done。
     * 运行时不支持流（没有 getReader）时退化成整包读，再按同一套帧解析。
     */
    async function streamInsight(payload, onFrame, signal) {
      const response = await fetch(`${API}/insight`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify(payload),
        signal,
      })
      if (!response.ok) {
        let detail = null
        try {
          detail = await response.json()
        } catch {
          detail = null
        }
        throw new Error(detail && detail.error ? String(detail.error) : `HTTP ${response.status}`)
      }
      if (!response.body || typeof response.body.getReader !== 'function') {
        insightTakeFrames(await response.text(), onFrame)
        return
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })
        buffer = insightTakeFrames(buffer, onFrame)
      }
      buffer += decoder.decode()
      if (buffer.indexOf('data:') >= 0) insightTakeFrames(buffer + '\n\n', onFrame)
    }

    /** 读该模板类型上一次生成的结果；没有安静返回 null，不打扰主流程。 */
    async function fetchLastInsight(templateId) {
      try {
        const response = await fetch(`${API}/insight/last?templateId=${encodeURIComponent(String(templateId || ''))}`)
        const parsed = await response.json().catch(() => null)
        return parsed && parsed.ok && parsed.item ? parsed.item : null
      } catch {
        return null
      }
    }

    /** 写上次结果缓存：fire-and-forget，缓存落不了盘不算错误。 */
    async function saveLastInsight(payload) {
      try {
        await fetch(`${API}/insight/last`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload || {}),
        })
      } catch {
        /* cache write is best-effort */
      }
    }

/* -------------------------------------------------------------------------
     * AI 洞察视图：六分类页签 × 三列卡片 × 结果面板（流式 / 引用回跳 / 收藏 / 导出）
     * ----------------------------------------------------------------------- */

    /**
     * 线性图标：只用 currentColor 描边（1.5，圆角端点），颜色全部来自父级的 --wr-tone。
     * 传了 x/y/width/height 时按 24 网格等比缩放，用于 SVG 图谱节点内嵌（14px）。
     */
    function InsightIcon(props) {
      const paths = INSIGHT_ICON_PATHS[String(props.name || '')] || INSIGHT_ICON_PATHS.spark
      const box = { viewBox: '0 0 24 24' }
      if (props.className) box.className = String(props.className)
      if (props.x !== undefined) box.x = props.x
      if (props.y !== undefined) box.y = props.y
      if (props.width !== undefined) box.width = props.width
      if (props.height !== undefined) box.height = props.height
      return h(
        'svg',
        Object.assign(box, {
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        }),
        paths.map((d, index) => h('path', { key: `i${index}`, d })),
      )
    }

    /** 降级 / 空范围 / 出错的同一条横幅：只说发生了什么，以及下一步能做什么。 */
    function InsightNote(props) {
      const tone = String(props.tone || 'info')
      return h(
        'div',
        { className: 'wr-ins-note', 'data-tone': tone, role: tone === 'error' ? 'alert' : 'status' },
        h(
          'div',
          { className: 'wr-ins-note-body' },
          h('strong', null, props.titleText || (props.titleKey ? t(props.titleKey) : '')),
          props.nextText || props.nextKey
            ? h('p', null, [props.nextText || '', props.nextKey ? (props.nextText ? ' ' : '') + t(props.nextKey) : ''].join(''))
            : null,
        ),
        (Array.isArray(props.actions) ? props.actions : props.actionKey ? [{ key: props.actionKey, onClick: props.onAction }] : []).length > 0
          ? h(
              'div',
              { className: 'wr-ins-note-actions' },
              (Array.isArray(props.actions) ? props.actions : [{ key: props.actionKey, onClick: props.onAction }]).map((action, index) =>
                h('button', { key: 'a' + index, className: 'wr-btn wr-btn-ghost', type: 'button', onClick: action.onClick }, t(action.key)),
              ),
            )
          : null,
      )
    }

    function insightEmphasis(text, prefix) {
      const nodes = []
      const source = String(text || '')
      const pattern = /\*\*([^*\n]{1,160})\*\*/g
      let last = 0
      let seq = 0
      let match = pattern.exec(source)
      while (match) {
        if (match.index > last) nodes.push(source.slice(last, match.index))
        nodes.push(h('strong', { key: `${prefix}b${seq}` }, match[1]))
        seq += 1
        last = match.index + match[0].length
        match = pattern.exec(source)
      }
      if (last < source.length) nodes.push(source.slice(last))
      return nodes
    }

    function insightRefLabel(record) {
      if (!record) return ''
      const book = String(record.bookTitle || '').trim()
      const chapter = String(record.chapter || '').trim()
      if (book !== '' && chapter !== '') return `${clip(book, 8)}·${clip(chapter, 8)}`
      if (book !== '') return clip(book, 14)
      return clip(String(record.ref || ''), 18)
    }

    /**
     * 行内富文本：`[bookId:recordId]` 变成能回书的 chip，`**粗体**` 变 strong，
     * 其余原样。宿主保证引用只来自来源包，所以点得动的都是真记录；
     * 万一对不上（旧洞察、记录已删），退成不可点的灰 chip 并说明原因。
     */
    function insightRich(text, props) {
      const nodes = []
      const source = String(text || '')
      const pattern = /\[([^\]\n]{3,160})\]/g
      let last = 0
      let seq = 0
      let match = pattern.exec(source)
      const pushText = (value) => {
        if (value === '') return
        for (const node of insightEmphasis(value, `t${seq}`)) nodes.push(node)
        seq += 1
      }
      while (match) {
        if (match.index > last) pushText(source.slice(last, match.index))
        const raw = match[1].trim()
        const record = props && props.index ? props.index.get(raw) : null
        if (record && props.onOpenRecord) {
          nodes.push(
            h(
              'button',
              {
                key: `r${seq}`,
                className: 'wr-ins-ref',
                type: 'button',
                title: `${record.bookTitle || ''}${record.chapter ? ` · ${record.chapter}` : ''}`,
                onClick: () => props.onOpenRecord(record),
              },
              insightRefLabel(record),
            ),
          )
        } else if (/^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/.test(raw)) {
          nodes.push(h('span', { key: `u${seq}`, className: 'wr-ins-ref', 'data-unknown': 'true', title: t('insight.cite.unknown') }, clip(raw, 18)))
        } else {
          nodes.push(`[${raw}]`)
        }
        seq += 1
        last = match.index + match[0].length
        match = pattern.exec(source)
      }
      if (last < source.length) pushText(source.slice(last))
      return nodes
    }

    /** 极简 Markdown：标题 / 段落 / 有序无序列表已够用，别把答案当 HTML 解析。 */
    function InsightAnswer(props) {
      const text = String(props.text || '')
      if (text === '') return null
      const blocks = []
      let list = null
      const flush = () => {
        if (list) {
          blocks.push(list)
          list = null
        }
      }
      for (const rawLine of text.split('\n')) {
        const line = rawLine.replace(/\s+$/, '')
        if (line.trim() === '') {
          flush()
          continue
        }
        const heading = /^(#{1,4})\s+(.*)$/.exec(line)
        if (heading) {
          flush()
          blocks.push({ kind: 'h', text: heading[2] })
          continue
        }
        const bullet = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line)
        if (bullet) {
          const ordered = /^\d/.test(bullet[1])
          if (!list || list.ordered !== ordered) {
            flush()
            list = { kind: 'list', ordered, items: [] }
          }
          list.items.push(bullet[2])
          continue
        }
        flush()
        blocks.push({ kind: 'p', text: line })
      }
      flush()
      return h(
        'div',
        { className: 'wr-ins-answer', 'aria-live': 'polite' },
        blocks.map((block, index) => {
          const key = `${block.kind}${index}`
          if (block.kind === 'h') return h('h4', { key }, insightRich(block.text, props))
          if (block.kind === 'p') return h('p', { key }, insightRich(block.text, props))
          return h(
            block.ordered ? 'ol' : 'ul',
            { key },
            block.items.map((item, itemIndex) => h('li', { key: `l${itemIndex}` }, insightRich(item, props))),
          )
        }),
      )
    }

    function InsightTabBar(props) {
      return h(
        'div',
        { className: 'wr-ins-tabs', role: 'tablist', 'aria-label': t('nav.insights') },
        props.categories.map((category) =>
          h(
            'button',
            {
              key: category.id,
              className: 'wr-ins-tab',
              type: 'button',
              role: 'tab',
              'aria-selected': props.active === category.id ? 'true' : 'false',
              'data-active': props.active === category.id ? 'true' : 'false',
              onClick: () => props.onPick(category.id),
            },
            t(category.titleKey),
            props.counts && props.counts[category.id] ? h('span', { className: 'wr-ins-tab-count' }, String(props.counts[category.id])) : null,
          ),
        ),
      )
    }

    /**
     * 一张洞察卡。整张卡可点开结果面板，右上「···」直接进指定范围
     * （跳过一次 all → book 的来回）。两者都是键盘可达的。
     * 删除只出现在「我的」里的已保存项上：按钮嵌在卡内，点它不触发整卡。
     */
    function InsightCard(props) {
      const interactive = typeof props.onOpen === 'function'
      const open = () => {
        if (interactive) props.onOpen()
      }
      return h(
        'div',
        {
          className: 'wr-ins-card',
          'data-theme': String(props.theme || 'featured'),
          role: interactive ? 'button' : undefined,
          tabIndex: interactive ? 0 : undefined,
          'aria-label': props.title,
          onClick: interactive ? open : undefined,
          onKeyDown: interactive
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  open()
                }
              }
            : undefined,
        },
        h(
          'div',
          { className: 'wr-ins-card-top' },
          h('span', { className: 'wr-ins-icon' }, h(InsightIcon, { name: props.icon })),
          props.onMore
            ? h(
                'span',
                {
                  className: 'wr-ins-more',
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': t('insight.action.more'),
                  title: t('insight.action.more'),
                  onClick: (event) => {
                    event.stopPropagation()
                    if (props.onMore) props.onMore()
                  },
                  onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      event.stopPropagation()
                      if (props.onMore) props.onMore()
                    }
                  },
                },
                '···',
              )
            : null,
        ),
        h(
          'h3',
          { className: 'wr-ins-title' },
          h('span', null, props.title),
          props.fresh ? h('span', { className: 'wr-ins-new' }, t('insight.card.new')) : null,
        ),
        h('p', { className: 'wr-ins-desc', title: props.desc }, props.desc),
        props.metaText || props.onDelete
          ? h(
              'div',
              { className: 'wr-ins-meta' },
              props.metaText ? h('span', null, props.metaText) : null,
              props.onDelete
                ? h(
                    'button',
                    {
                      className: 'wr-ins-del',
                      type: 'button',
                      'aria-label': t('insight.mine.delete'),
                      title: t('insight.mine.delete'),
                      onClick: (event) => {
                        event.stopPropagation()
                        props.onDelete()
                      },
                    },
                    h(InsightIcon, { name: 'trash' }),
                    t('insight.mine.delete'),
                  )
                : null,
            )
          : null,
      )
    }

    /** 加载态：只有一行安静的文字——不用骨架、不用转圈、不用图标。 */
    function InsightSkeleton(props) {
      const key = props && props.textKey ? String(props.textKey) : 'insight.state.generating'
      return h('p', { className: 'wr-ins-quiet', role: 'status' }, t(key))
    }

    /**
     * 范围选择：搜索框 + 下拉列表。全库 / 最近 30 天 / 单本书三类之外，
     * 单本书按书名与作者模糊匹配；上下键移动、Enter 选中、Esc 收起。
     */
    function InsightScopePicker(props) {
      const [query, setQuery] = useState('')
      const [open, setOpen] = useState(false)
      const [active, setActive] = useState(0)
      const inputRef = useRef(null)
      const scope = props.scope || { kind: 'all' }
      const scopeKey = scope.kind === 'book' ? 'book:' + String(scope.bookId || '') : String(scope.kind || 'all')
      const allBooks = Array.isArray(props.books) ? props.books : []
      const matched = allBooks.filter((book) => insightBookMatches(book, query))
      // 只限制下拉条目数（全库 700+ 本，空关键词时渲染前 60 本）；
      // 搜索匹配始终针对全部书籍，输入关键词后把命中项全部列出。
      const shownBooks = query.trim() === '' ? matched.slice(0, 60) : matched.slice(0, 80)
      const options = [{ key: 'all', label: t('insight.scope.all') }, { key: 'recent', label: t('insight.scope.recent') }].concat(
        shownBooks.map((book) => ({
          key: 'book:' + String(book.bookId || ''),
          label: t('insight.scope.bookOption', { title: clip(String(book.title || book.bookId || ''), 16) }),
        })),
      )
      const chosen = allBooks.find((book) => String(book.bookId || '') === String(scope.bookId || ''))
      const currentText = insightScopeText(scope, chosen ? chosen.title : '')
      const pick = (option) => {
        if (!option) return
        if (option.key === 'recent') props.onPick({ kind: 'recent', days: 30 })
        else if (option.key.indexOf('book:') === 0) props.onPick({ kind: 'book', bookId: option.key.slice(5) })
        else props.onPick({ kind: 'all' })
        setOpen(false)
        setQuery('')
        setActive(0)
        // 选中后释放焦点：再次点击同一输入框会重新触发 onFocus，列表能重新打开。
        if (inputRef.current && typeof inputRef.current.blur === 'function') inputRef.current.blur()
      }
      const composing = (event) =>
        event.isComposing === true ||
        (event.nativeEvent && event.nativeEvent.isComposing === true) ||
        event.keyCode === 229
      const onKeyDown = (event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setOpen(true)
          setActive((prev) => Math.min(prev + 1, options.length - 1))
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          setActive((prev) => Math.max(prev - 1, 0))
        } else if (event.key === 'Enter') {
          if (composing(event)) return
          if (open) {
            event.preventDefault()
            pick(options[active])
          }
        } else if (event.key === 'Escape') {
          setOpen(false)
        }
      }
      const counts = props.counts || { records: 0, books: 0 }
      return h(
        'div',
        { className: 'wr-ins-scope' },
        h('label', { htmlFor: 'wr-ins-scope-search' }, t('insight.scope.label')),
        h(
          'div',
          { className: 'wr-ins-picker', 'data-open': open ? 'true' : 'false' },
          h('input', {
            id: 'wr-ins-scope-search',
            ref: inputRef,
            className: 'wr-input',
            type: 'search',
            value: query,
            disabled: props.disabled === true,
            placeholder: t('insight.scope.search'),
            autoComplete: 'off',
            'aria-expanded': open ? 'true' : 'false',
            onFocus: () => setOpen(true),
            onClick: () => setOpen(true),
            onBlur: () => setOpen(false),
            onInput: (event) => {
              setQuery(String((event.target && event.target.value) || ''))
              setOpen(true)
              setActive(0)
            },
            onKeyDown,
          }),
          open
            ? h(
                'ul',
                { className: 'wr-ins-picker-list', role: 'listbox', 'aria-label': t('insight.scope.label') },
                options.map((option, index) =>
                  h(
                    'li',
                    {
                      key: option.key,
                      role: 'option',
                      'aria-selected': option.key === scopeKey ? 'true' : 'false',
                      'data-active': index === active ? 'true' : 'false',
                      onMouseDown: (event) => event.preventDefault(),
                      onClick: () => pick(option),
                    },
                    option.label,
                  ),
                ),
                query.trim() !== '' && matched.length === 0
                  ? h('li', { className: 'wr-ins-picker-empty' }, t('insight.scope.noMatch'))
                  : null,
              )
            : null,
        ),
        h('span', { className: 'wr-ins-picker-current' }, currentText),
        h('span', { className: 'wr-ins-scope-sp' }),
        h(
          'span',
          { className: 'wr-ins-scope-count' },
          t('insight.scope.count', { records: Number(counts.records) || 0, books: Number(counts.books) || 0 }),
        ),
      )
    }

    /**
     * 结果面板。两种身份：
     *   mode='new'   —— 选范围 → 流式生成 → 收藏 / 导出
     *   mode='saved' —— 读已收藏的答案 → 置顶 / 删除 / 导出
     * 生成过程只有一条真源（answer 状态），范围一变就整体重跑，旧请求先 abort。
     */
    function InsightPanel(props) {
      const isSaved = props.mode === 'saved'
      // F18：没配模型时生成按钮停用，并在面板里写清"为什么点了没反应"。
      const modelBlocked = props.modelAvailable === false
      const data = props.data || INSIGHT_EMPTY_DATA
      const stored = isSaved && props.insight ? props.insight : null
      const template =
        (stored && INSIGHT_TEMPLATE_BY_ID.get(String(stored.templateId || ''))) || props.template || INSIGHT_TEMPLATE_META[0]
      // 线索（kind=walk）没有模板：标题/分类/图标都从收藏项本身取。
      const walkClue = Boolean(stored && String(stored.kind || '') === 'walk')
      const fallbackTitle = t(walkClue ? 'walk.saved.clue' : template.titleKey)
      const headTitle = isSaved && stored ? String(stored.title || '').trim() || fallbackTitle : fallbackTitle
      const headCategory = walkClue ? t('insights.mine.group.clue') : t(insightCategoryOf(template.category).titleKey)
      const headIcon = walkClue ? 'route' : template.icon
      const books = useMemo(() => {
        const list = Array.isArray(data.books) ? data.books.slice() : []
        list.sort((left, right) => String(left.title || '').localeCompare(String(right.title || '')))
        return list
      }, [data.books])
      const [scope, setScope] = useState(
        stored && stored.scope && stored.scope.kind ? stored.scope : props.scope || { kind: 'all' },
      )
      const [answer, setAnswer] = useState(stored ? String(stored.answer || '') : '')
      const [status, setStatus] = useState(stored ? 'done' : 'idle')
      const [stage, setStage] = useState('idle')
      const [degradedReason, setDegradedReason] = useState(stored && stored.degraded ? 'no-model' : '')
      const [citations, setCitations] = useState(stored ? stored.citations : null)
      const [counts, setCounts] = useState(null)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [savedId, setSavedId] = useState(stored ? String(stored.id || '') : '')
      const [pinned, setPinned] = useState(stored ? stored.pinned === true : false)
      const [busy, setBusy] = useState('')
      const [confirming, setConfirming] = useState(false)
      const [round, setRound] = useState(0)
      // R7-a：默认不自动生成——点「生成」才置 true；错误码单独存，用来挑人话。
      const [started, setStarted] = useState(isSaved)
      const [errorCode, setErrorCode] = useState('')
      // t24：宿主在 done 帧里说清"这次为什么没结果、下一步做什么"，前端只照它说话。
      const [noticeKey, setNoticeKey] = useState('')
      const [noticeAction, setNoticeAction] = useState('')
      const abortRef = useRef(null)
      // 上次结果缓存：打开面板默认召回；cacheHold 为 true 时流式 effect 按兵不动，
      // 点「重新生成」(round++) 时才放手请求新内容。
      const [cachedInfo, setCachedInfo] = useState(null)
      const cacheHoldRef = useRef(false)
      const [routeTag, setRouteTag] = useState(null)
      const [elapsed, setElapsed] = useState(0)
      const scopeBook = scope.kind === 'book' ? books.find((book) => String(book.bookId) === String(scope.bookId)) : null
      const scopeText = insightScopeText(scope, scopeBook ? scopeBook.title : '')
      const degradedKeys = degradedReason === '' ? null : insightDegradedKeys(degradedReason)
      const scopeKey = scope.kind === 'book' ? `book:${String(scope.bookId || '')}` : String(scope.kind || 'all')

      const scopeRef = useRef(scope)
      scopeRef.current = scope

      // 打开面板先召回该类型上次的结果：直接可见、可收藏、可导出；
      // 用户想要新内容再点「重新生成」。召回本身是静默的，失败只当没有缓存。
      useEffect(() => {
        if (isSaved) return undefined
        let live = true
        fetchLastInsight(template.id).then((item) => {
          if (!live || !item) return
          setAnswer(item.answer)
          if (item.citations) setCitations(item.citations)
          setCachedInfo({ at: item.at, scopeLabel: item.scopeLabel, provider: item.provider, model: item.model })
          setStatus('done')
          setStarted(true)
          cacheHoldRef.current = true
        })
        return () => {
          live = false
        }
      }, [template.id, isSaved])

      // 生成进度计时：只在流式期间走，进入 done/failed 自动停。
      useEffect(() => {
        if (status !== 'streaming') return undefined
        setElapsed(0)
        const id = setInterval(() => setElapsed((prev) => prev + 1), 1000)
        return () => clearInterval(id)
      }, [status])

      // 只有点了「生成」或「重新生成」(round++) 才发请求；改范围只更新计数，
      // 不会替用户发起网络请求。
      useEffect(() => {
        if (isSaved || !started || cacheHoldRef.current) return undefined
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        abortRef.current = controller
        let live = true
        let acc = ''
        let openRoute = { provider: '', model: '' }
        const activeScope = scopeRef.current
        const activeScopeLabel = scopeText
        setAnswer('')
        setStatus('streaming')
        setStage('open')
        setError('')
        setErrorCode('')
        setNotice('')
        setCitations(null)
        setCounts(null)
        setDegradedReason('')
        setNoticeKey('')
        setNoticeAction('')
        setRouteTag(null)
        setCachedInfo(null)
        streamInsight(
          { category: template.category, templateId: template.id, scope: insightScopePayload(scopeRef.current) },
          (frame) => {
            if (!live) return
            if (frame.type === 'open') {
              if (frame.degraded && frame.degradedReason) setDegradedReason(String(frame.degradedReason))
              if (frame.scope && frame.scope.counts) setCounts(frame.scope.counts)
              openRoute = { provider: String(frame.provider || ''), model: String(frame.model || '') }
              setRouteTag(openRoute)
              setStage('open')
            } else if (frame.type === 'text') {
              acc += String(frame.text || '')
              setAnswer(acc)
              setStage('text')
            } else if (frame.type === 'citations') {
              setCitations(frame)
            } else if (frame.type === 'error') {
              setErrorCode(String(frame.code || ''))
              if (frame.detail) setError(String(frame.detail))
              else if (frame.error) setError(String(frame.error))
            } else if (frame.type === 'done') {
              setStatus('done')
              setStage('done')
              setNoticeKey(String(frame.noticeKey || ''))
              setNoticeAction(String(frame.action || ''))
              if (frame.degraded && frame.degradedReason) setDegradedReason(String(frame.degradedReason))
              else if (frame.degraded === false) setDegradedReason('')
              if (frame.citations) setCitations(frame.citations)
              // 成功的生成顺手记为「上次结果」，下次打开同类面板直接召回。
              if (frame.degraded !== true && acc.trim() !== '') {
                void saveLastInsight({
                  templateId: template.id,
                  scope: insightScopePayload(activeScope),
                  scopeLabel: activeScopeLabel,
                  answer: acc,
                  citations: frame.citations || null,
                  provider: openRoute.provider,
                  model: openRoute.model,
                })
              }
            }
          },
          controller ? controller.signal : undefined,
        )
          .then(() => {
            if (!live) return
            setStatus((prev) => (prev === 'failed' ? prev : 'done'))
          })
          .catch((err) => {
            if (!live) return
            if (err && err.name === 'AbortError') return
            setStatus('failed')
            setErrorCode('network')
            setError(String(err && err.message ? err.message : err))
          })
        return () => {
          live = false
          if (controller) controller.abort()
        }
      }, [isSaved, started, round])

      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') props.onClose()
        }
        if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', onKey)
        return () => {
          if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keydown', onKey)
        }
      }, [props.onClose])

      /** 答案里出现过的 [ref] 就是这条洞察的引用清单：只收认得出来的那些。 */
      const answerRefs = () => {
        const out = []
        const seen = new Set()
        const pattern = /\[([^\]\n]{3,160})\]/g
        let match = pattern.exec(String(answer || ''))
        while (match) {
          const raw = match[1].trim()
          if (/^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/.test(raw) && !seen.has(raw)) {
            seen.add(raw)
            const record = props.index ? props.index.get(raw) : null
            out.push({
              ref: raw,
              bookId: record ? record.bookId : raw.split(':')[0],
              recordId: record ? record.recordId : raw.split(':')[1],
              label: record ? insightRefLabel(record) : raw,
            })
          }
          match = pattern.exec(String(answer || ''))
        }
        return out
      }

      const save = async () => {
        if (String(answer).trim() === '' || busy !== '') return
        setBusy('save')
        setNotice('')
        const payload = {
          id: savedId !== '' ? savedId : `ins_${Date.now().toString(36)}`,
          title: t(template.titleKey),
          category: template.category,
          templateId: template.id,
          scope: insightScopePayload(scope),
          answer: String(answer).slice(0, 20000),
          citations: answerRefs(),
          degraded: degradedReason !== '',
          pinned: false,
        }
        try {
          let out = await insightOpCall('save', payload, props.revision)
          if (out.status === 409) {
            props.onChanged(out.body)
            out = await insightOpCall('save', payload, out.body ? out.body.revision : undefined)
          }
          if (!out.ok) throw new Error(String(out.body && out.body.error ? out.body.error : `HTTP ${out.status}`))
          const body = out.body || {}
          const item = body.insight || null
          if (item && item.id) setSavedId(String(item.id))
          props.onChanged(body)
          setNotice(t('insight.panel.saved'))
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
        } finally {
          setBusy('')
        }
      }

      const togglePin = async () => {
        if (savedId === '' || busy !== '') return
        setBusy('pin')
        try {
          let out = await insightOpCall('pin', { id: savedId, pinned: !pinned }, props.revision)
          if (out.status === 409) {
            props.onChanged(out.body)
            out = await insightOpCall('pin', { id: savedId, pinned: !pinned }, out.body ? out.body.revision : undefined)
          }
          if (!out.ok) throw new Error(String(out.body && out.body.error ? out.body.error : `HTTP ${out.status}`))
          setPinned(!pinned)
          props.onChanged(out.body)
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
        } finally {
          setBusy('')
        }
      }

      const remove = async () => {
        if (savedId === '' || busy !== '') return
        if (!confirming) {
          setConfirming(true)
          return
        }
        setBusy('delete')
        try {
          let out = await insightOpCall('delete', { id: savedId }, props.revision)
          if (out.status === 409) {
            props.onChanged(out.body)
            out = await insightOpCall('delete', { id: savedId }, out.body ? out.body.revision : undefined)
          }
          if (!out.ok) throw new Error(String(out.body && out.body.error ? out.body.error : `HTTP ${out.status}`))
          props.onChanged(out.body)
          props.onClose()
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
          setBusy('')
          setConfirming(false)
        }
      }

      const exportMarkdown = () => {
        const text = insightMarkdown({
          title: headTitle,
          categoryLabel: headCategory,
          scopeLabel: walkClue ? t('walk.saved.clue') : scopeText,
          answer,
          citations: answerRefs(),
          degraded: degradedReason !== '',
          dateText: stored && (stored.updatedAt || stored.createdAt) ? fmtDateTime(stored.updatedAt || stored.createdAt) : fmtDateTime(Date.now()),
        })
        saveBlob(`数字书房-洞察-${walkClue ? 'clue' : template.id.replace(/\./g, '-')}.md`, text, 'text/markdown;charset=utf-8')
      }

      const invalidCount = insightCitationInvalid(citations)
      const invalidRefs = new Set(citations && Array.isArray(citations.invalid) ? citations.invalid.map(String) : [])
      // F18：引用清单——答案里出现过、并能对上原文的条目，点一条直接回原文。
      const citeItems = (() => {
        const seen = new Set()
        const out = []
        const push = (ref, label, record) => {
          const key = String(ref || '')
          if (key === '' || seen.has(key)) return
          seen.add(key)
          out.push({ ref: key, label: label || key, record: record || null, invalid: invalidRefs.has(key) })
        }
        for (const item of Array.isArray(citations) ? citations : []) {
          const ref = String((item && item.ref) || '')
          const record = props.index ? props.index.get(ref) : null
          push(ref, item && item.label ? String(item.label) : record ? insightRefLabel(record) : ref, record)
        }
        for (const item of answerRefs()) push(item.ref, item.label, props.index ? props.index.get(item.ref) : null)
        return out
      })()

      const copyAnswer = async () => {
        const text = String(answer || '').trim()
        if (text === '') return
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text)
          } else if (typeof document !== 'undefined' && document.body) {
            const area = document.createElement('textarea')
            area.value = text
            area.setAttribute('readonly', 'readonly')
            area.style.position = 'fixed'
            area.style.opacity = '0'
            document.body.appendChild(area)
            area.select()
            document.execCommand('copy')
            document.body.removeChild(area)
          } else {
            throw new Error(t('insight.panel.copyFailed'))
          }
          setNotice(t('insight.panel.copied'))
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
        }
      }

      const countText =
        counts && typeof counts === 'object'
          ? t('insight.scope.count', { records: Number(counts.records) || 0, books: Number(counts.books) || 0 })
          : ''

      // 空态或降级态只有「重新生成」是活的：没东西可收藏、可导出、可复制。
      const usable = String(answer).trim() !== '' && degradedReason === ''

      return h(
        'div',
        {
          className: 'wr-ins-panel',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': headTitle,
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) props.onClose()
          },
        },
        h(
          'div',
          { className: 'wr-ins-sheet', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'wr-ins-sheet-head' },
            h('span', { className: 'wr-ins-icon', 'data-theme': walkClue ? 'mine' : template.category }, h(InsightIcon, { name: headIcon })),
            h(
              'div',
              { className: 'wr-ins-sheet-titles' },
              h('h3', null, headTitle),
              h(
                'div',
                { className: 'wr-ins-sheet-sub' },
                headCategory,
                stored && (stored.updatedAt || stored.createdAt) ? ` · ${fmtDateTime(stored.updatedAt || stored.createdAt)}` : '',
              ),
            ),
            h(
              'button',
              { className: 'wr-ins-x', type: 'button', 'aria-label': t('insight.panel.close'), title: t('insight.panel.close'), onClick: props.onClose },
              h(InsightIcon, { name: 'close' }),
            ),
          ),
          isSaved
            ? null
            : h(InsightScopePicker, {
                books,
                scope,
                counts: insightScopeCounts(data, scope),
                disabled: busy !== '' || status === 'streaming',
                onPick: (next) => setScope(next),
              }),
          h(
            'div',
            { className: 'wr-ins-sheet-body' },
            cachedInfo
              ? h(
                  'div',
                  { className: 'wr-ins-cache-note' },
                  h(
                    'span',
                    { className: 'wr-ins-cache-note-main' },
                    t('insight.cache.hint', {
                      when: cachedInfo.at ? fmtDateTime(cachedInfo.at) : '-',
                      scope: cachedInfo.scopeLabel !== '' ? cachedInfo.scopeLabel : t('insight.scope.all'),
                    }),
                  ),
                  h('span', { className: 'wr-ins-cache-note-sub' }, t('insight.cache.regen')),
                )
              : null,
            noticeKey !== ''
              ? h(InsightNote, {
                  tone: noticeKey === 'insight.modelError' ? 'error' : 'warn',
                  titleKey: noticeKey,
                  actionKey: noticeAction === 'retry' ? 'insight.state.retry' : '',
                  onAction: () => setRound((prev) => prev + 1),
                })
              : degradedKeys && degradedReason !== 'no-model'
                ? h(InsightNote, { tone: degradedReason === 'model-error' ? 'error' : 'warn', titleKey: degradedKeys[0], nextKey: degradedKeys[1] })
                : null,
            modelBlocked ? h(InsightNote, { tone: 'warn', titleKey: 'insight.noModel' }) : null,
            !isSaved && !started
              ? h(
                  'div',
                  { className: 'wr-ins-start' },
                  h('p', { className: 'wr-ins-start-hint' }, t('insight.panel.startHint')),
                  h(
                    'button',
                    {
                      className: 'wr-btn wr-btn-primary',
                      type: 'button',
                      disabled: modelBlocked || busy !== '',
                      title: modelBlocked ? t('insight.noModel') : undefined,
                      onClick: () => {
                        setNotice('')
                        setError('')
                        setErrorCode('')
                        setStarted(true)
                      },
                    },
                    t('insight.panel.start'),
                  ),
                )
              : null,
            error !== ''
              ? (() => {
                  // 错误条只说 code 对应的人话；宿主给的 detail 是句子才展示，
                  // 键名形态一律丢掉，绝不把 i18n 键漏给用户。
                  const keys = insightErrorKeys(errorCode)
                  const looksLikeKey = /^[a-z0-9_.-]+$/i.test(error) && error.indexOf('.') > 0
                  const detail = error && !looksLikeKey ? error : ''
                  const actions = isSaved
                    ? []
                    : [
                        {
                          key: 'insight.panel.retryBigger',
                          onClick: () => {
                            setError('')
                            setErrorCode('')
                            setRound((prev) => prev + 1)
                          },
                        },
                      ]
                  if (!isSaved && typeof props.onOpenSettings === 'function')
                    actions.push({ key: 'insight.panel.openSettings', onClick: props.onOpenSettings })
                  // 宿主给了人话 detail 就只念它；没有 detail 才用本地那句下一步，
                  // 免得出现「…没有留下正文。这次没有留下正文。」这种叠句。
                  return h(InsightNote, { tone: 'error', titleKey: keys[0], nextText: detail, nextKey: detail === '' ? keys[1] : '', actions })
                })()
              : null,
            status === 'streaming' && answer === ''
              ? h(
                  'div',
                  { className: 'wr-ins-progress' },
                  h(InsightSkeleton, { textKey: 'insight.state.generating' }),
                  h(
                    'p',
                    { className: 'wr-ins-progress-line' },
                    routeTag && routeTag.model !== ''
                      ? t('insight.progress.named', { model: routeTag.model, seconds: elapsed })
                      : t('insight.progress.anon', { seconds: elapsed }),
                  ),
                  h('p', { className: 'wr-ins-progress-sub' }, t('insight.progress.wait')),
                )
              : null,
            status === 'streaming' && answer !== ''
              ? h('p', { className: 'wr-ins-progress-line wr-ins-progress-draft' }, t('insight.progress.draft', { seconds: elapsed }))
              : null,
            answer !== ''
              ? h(InsightAnswer, { text: answer, index: props.index, onOpenRecord: props.onOpenRecord })
              : started && status === 'done' && degradedReason === ''
                ? h(InsightNote, { tone: 'warn', titleKey: 'insight.state.emptyAnswer', nextKey: 'insight.state.emptyAnswerNext' })
                : null,
            citeItems.length > 0
              ? h(
                  'div',
                  { className: 'wr-ins-cites' },
                  h('h4', null, t('insight.cite.title')),
                  h(
                    'ul',
                    null,
                    citeItems.map((item) =>
                      h(
                        'li',
                        { key: item.ref },
                        item.record
                          ? h(
                              'button',
                              {
                                className: 'wr-ins-cite',
                                type: 'button',
                                'data-invalid': item.invalid ? 'true' : 'false',
                                onClick: () => props.onOpenRecord(item.record),
                              },
                              h(InsightIcon, { name: 'arrow' }),
                              item.label,
                            )
                          : h('span', { className: 'wr-ins-cite', 'data-invalid': 'true' }, item.label),
                      ),
                    ),
                  ),
                )
              : null,
            invalidCount > 0
              ? h('p', { className: 'wr-ins-foot-note', style: { marginTop: '10px' } }, t('insight.cite.invalid', { count: invalidCount }))
              : null,
          ),
          h(
            'div',
            { className: 'wr-ins-sheet-foot' },
            h('span', { className: 'wr-ins-foot-note' }, notice),
            h('span', { className: 'wr-ins-foot-sp' }),
            !isSaved && started
              ? h(
                  'button',
                  {
                    className: 'wr-btn wr-btn-ghost',
                    type: 'button',
                    disabled: busy !== '' || status === 'streaming' || modelBlocked,
                    title: modelBlocked ? t('insight.noModel') : undefined,
                    'aria-disabled': modelBlocked ? 'true' : undefined,
                    onClick: () => {
                      // 若正展示着上次缓存的召回结果，放手让流式 effect 真正发请求。
                      cacheHoldRef.current = false
                      setRound((prev) => prev + 1)
                    },
                  },
                  h(InsightIcon, { name: 'refresh' }),
                  t('insight.panel.regenerate'),
                )
              : null,
            isSaved
              ? h(
                  'button',
                  { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy !== '', onClick: () => void remove() },
                  h(InsightIcon, { name: 'trash' }),
                  confirming ? t('insight.panel.deleteConfirm') : t('insight.panel.delete'),
                )
              : started
                ? h(
                    'button',
                    {
                      className: 'wr-btn wr-btn-ghost',
                      type: 'button',
                      disabled: busy !== '' || status === 'streaming' || !usable,
                      onClick: () => void save(),
                    },
                    h(InsightIcon, { name: 'star' }),
                    savedId !== '' ? t('insight.panel.saved') : t('insight.panel.save'),
                  )
                : null,
            h(
              'button',
              { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: !usable, onClick: exportMarkdown },
              h(InsightIcon, { name: 'arrow' }),
              t('insight.panel.export'),
            ),
            h(
              'button',
              { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: !usable, onClick: () => void copyAnswer() },
              h(InsightIcon, { name: 'copy' }),
              t('insight.panel.copy'),
            ),
          ),
        ),
      )
    }

    /**
     * AI 洞察页。六分类页签 + 三列卡片：
    /**
     * 「我的」里整张漫步图的只读详情：起点 + 每条线索。
     * 只保留导出 / 复制 / 删除，不再出现「重新生成」。
     */
    function WalkSavedPanel(props) {
      const item = props.item || {}
      const seed = item.seed || {}
      const links = Array.isArray(item.links) ? item.links : []
      const [busy, setBusy] = useState('')
      const [confirming, setConfirming] = useState(false)
      const [notice, setNotice] = useState('')
      const dateText = item.createdAt ? fmtDateTime(item.createdAt) : ''
      const openLink = (link) => {
        const bookId = String(link.bookId || '')
        const recordId = String(link.recordId || '')
        const record = props.index && bookId !== '' && recordId !== '' ? props.index.get(bookId + ':' + recordId) : null
        if (record && typeof props.onOpenRecord === 'function') {
          props.onOpenRecord(record)
          return
        }
        if (bookId !== '' && typeof props.onOpenBook === 'function')
          props.onOpenBook(bookId, link.kind === 'thought' ? 'thoughts' : 'notes')
      }
      const plainText = () => {
        const lines = [String(item.title || t('walk.saved.untitled')), '', t('walk.detail.seed') + ' · ' + t('walk.saved.seed', { book: String(seed.bookTitle || '') })]
        if (seed.text) lines.push(String(seed.text))
        if (links.length > 0) {
          lines.push('', t('walk.detail.clues'))
          for (const link of links) {
            lines.push('- ' + walkRelationText(link.relation) + ' · ' + String(link.bookTitle || '') + (link.text ? '：' + String(link.text) : ''))
            if (link.reason) lines.push('  ' + String(link.reason))
          }
        }
        return lines.join('\n')
      }
      const exportMarkdown = () => {
        const lines = ['# ' + String(item.title || t('walk.saved.untitled')), '', '> ' + t('walk.saved.title') + (dateText ? ' · ' + dateText : ''), '']
        lines.push('## ' + t('walk.detail.seed'))
        lines.push('《' + String(seed.bookTitle || '') + '》' + (seed.chapter ? ' · ' + String(seed.chapter) : ''))
        if (seed.text) lines.push('', String(seed.text))
        if (links.length > 0) {
          lines.push('', '## ' + t('walk.detail.clues'))
          for (const link of links) {
            lines.push('', '### ' + walkRelationText(link.relation) + ' · 《' + String(link.bookTitle || '') + '》')
            if (link.chapter) lines.push('', String(link.chapter))
            if (link.text) lines.push('', String(link.text))
            if (link.reason) lines.push('', '> ' + String(link.reason))
          }
        }
        lines.push('', '---', t('insight.export.footer'))
        saveBlob('数字书房-漫步-' + String(item.id || 'walk') + '.md', lines.join('\n'), 'text/markdown;charset=utf-8')
      }
      const copyText = async () => {
        const text = plainText()
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text)
          } else if (typeof document !== 'undefined' && document.body) {
            const area = document.createElement('textarea')
            area.value = text
            area.setAttribute('readonly', 'readonly')
            area.style.position = 'fixed'
            area.style.opacity = '0'
            document.body.appendChild(area)
            area.select()
            document.execCommand('copy')
            document.body.removeChild(area)
          } else {
            throw new Error(t('insight.panel.copyFailed'))
          }
          setNotice(t('insight.panel.copied'))
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
        }
      }
      const remove = async () => {
        if (busy !== '') return
        if (!confirming) {
          setConfirming(true)
          return
        }
        setBusy('delete')
        try {
          const result = await walkSavedCall('delete', { id: String(item.id || '') }, props.revision)
          if (!result.ok) throw new Error(String((result.body && (result.body.error || result.body.code)) || 'HTTP ' + result.status))
          props.onChanged(result.body)
          props.onClose()
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
          setBusy('')
          setConfirming(false)
        }
      }
      const title = String(item.title || t('walk.saved.untitled'))
      return h(
        'div',
        {
          className: 'wr-ins-panel',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': title,
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) props.onClose()
          },
        },
        h(
          'div',
          { className: 'wr-ins-sheet', onMouseDown: (event) => event.stopPropagation() },
          h(
            'div',
            { className: 'wr-ins-sheet-head' },
            h('span', { className: 'wr-ins-icon', 'data-theme': 'mine' }, h(InsightIcon, { name: 'globe' })),
            h(
              'div',
              { className: 'wr-ins-sheet-titles' },
              h('h3', null, title),
              h('div', { className: 'wr-ins-sheet-sub' }, t('walk.saved.title'), dateText ? ' · ' + dateText : ''),
            ),
            h(
              'button',
              { className: 'wr-ins-x', type: 'button', 'aria-label': t('insight.panel.close'), title: t('insight.panel.close'), onClick: props.onClose },
              h(InsightIcon, { name: 'close' }),
            ),
          ),
          h(
            'div',
            { className: 'wr-ins-sheet-body' },
            h(
              'div',
              { className: 'wr-walk-detail' },
              h(
                'section',
                { className: 'wr-walk-detail-seed' },
                h('h4', null, t('walk.detail.seed')),
                h('p', { className: 'wr-walk-detail-book' }, '《' + String(seed.bookTitle || '') + '》' + (seed.chapter ? ' · ' + String(seed.chapter) : '')),
                seed.text ? h('p', { className: 'wr-walk-detail-text' }, String(seed.text)) : null,
              ),
              links.length === 0
                ? h('p', { className: 'wr-walk-detail-empty' }, t('walk.detail.empty'))
                : h(
                    'section',
                    null,
                    h('h4', null, t('walk.detail.clues')),
                    h(
                      'ul',
                      { className: 'wr-walk-detail-list' },
                      links.map((link, index) =>
                        h(
                          'li',
                          { key: String(link.ref || index), className: 'wr-walk-detail-item' },
                          h(
                            'div',
                            { className: 'wr-walk-detail-head' },
                            h('strong', null, walkRelationText(link.relation)),
                            h('span', null, '《' + String(link.bookTitle || '') + '》'),
                          ),
                          link.text ? h('p', { className: 'wr-walk-detail-text' }, String(link.text)) : null,
                          link.reason ? h('p', { className: 'wr-walk-detail-why' }, String(link.reason)) : null,
                          h(
                            'button',
                            { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: () => openLink(link) },
                            h(InsightIcon, { name: 'arrow' }),
                            t('walk.detail.open'),
                          ),
                        ),
                      ),
                    ),
                  ),
            ),
          ),
          h(
            'div',
            { className: 'wr-ins-sheet-foot' },
            h('span', { className: 'wr-ins-foot-note' }, notice),
            h('span', { className: 'wr-ins-foot-sp' }),
            h(
              'button',
              { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy !== '', onClick: () => void remove() },
              h(InsightIcon, { name: 'trash' }),
              confirming ? t('insight.panel.deleteConfirm') : t('insight.panel.delete'),
            ),
            h(
              'button',
              { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy !== '', onClick: exportMarkdown },
              h(InsightIcon, { name: 'arrow' }),
              t('insight.panel.export'),
            ),
            h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy !== '', onClick: () => void copyText() }, h(InsightIcon, { name: 'copy' }), t('insight.panel.copy')),
          ),
        ),
      )
    }

    /**
     * AI 洞察页。六分类页签 + 三列卡片：
     *   精选 = 当日轮换的六张（四类各一张 + 两张跨类）；四类 = 分类过滤；
     *   我的 = GET /insights 的已收藏列表。卡片本身不启动请求，点开才生成。
     */
    function InsightsView(props) {
      const data = props.data || INSIGHT_EMPTY_DATA
      const [tab, setTab] = useState(props.initialTab === 'mine' ? 'mine' : 'featured')
      useEffect(() => {
        if (props.initialTab === 'mine') setTab('mine')
      }, [props.initialTab])
      const [saved, setSaved] = useState(null)
      const [savedState, setSavedState] = useState('idle')
      const [savedError, setSavedError] = useState('')
      const [walks, setWalks] = useState(null)
      const [walksState, setWalksState] = useState('idle')
      const [walksError, setWalksError] = useState('')
      const [known, setKnown] = useState(null)
      const [panel, setPanel] = useState(null)
      const [notice, setNotice] = useState('')
      const [reloads, setReloads] = useState(0)
      const index = useMemo(() => insightRecordIndex(data), [data])
      const today = useMemo(() => Math.floor(Date.now() / 86400000), [])
      const books = useMemo(() => (Array.isArray(data.books) ? data.books : []), [data.books])
      const recordCount =
        (Array.isArray(data.notes) ? data.notes.length : 0) + (Array.isArray(data.thoughts) ? data.thoughts.length : 0)
      const savedList = saved && Array.isArray(saved.insights) ? saved.insights : []
      // 「我的」分成三类：收藏的洞察、收藏的单条线索（kind=walk）、整张漫步图。
      const clueList = savedList.filter((item) => String(item.kind || '') === 'walk')
      const insightList = savedList.filter((item) => String(item.kind || '') !== 'walk')
      const walkList = walks && Array.isArray(walks.saved) ? walks.saved : []
      const walkRevision = walks ? Number(walks.revision) || 0 : 0
      const savedTemplates = useMemo(() => {
        const set = new Set()
        for (const item of savedList) set.add(String(item.templateId || ''))
        return set
      }, [savedList])
      const bookIndex = useMemo(() => {
        const map = new Map()
        for (const book of books) map.set(String(book.bookId || ''), book)
        return map
      }, [books])
      const revision = saved ? Number(saved.revision) || 0 : 0

      useEffect(() => {
        let live = true
        setSavedState('loading')
        setSavedError('')
        apiInsightSaved()
          .then((body) => {
            if (!live) return
            setSaved({ revision: Number(body && body.revision) || 0, insights: body && Array.isArray(body.insights) ? body.insights : [] })
            setSavedState('ready')
          })
          .catch((err) => {
            if (!live) return
            setSavedState('failed')
            setSavedError(String(err && err.message ? err.message : err))
          })
        return () => {
          live = false
        }
      }, [reloads])

      // 目录只用于"宿主还认识哪些模板"：不认识的卡片不渲染，免得点开必然 400。
      useEffect(() => {
        let live = true
        apiInsightCatalog()
          .then((body) => {
            if (!live) return
            const list = body && Array.isArray(body.templates) ? body.templates : []
            if (list.length > 0) setKnown(new Set(list.map((item) => String(item.id || ''))))
          })
          .catch(() => {
            if (live) setKnown(null)
          })
        return () => {
          live = false
        }
      }, [])

      // 漫步的收藏与洞察分开存（walk.json），只在需要看「我的」时拉一次。
      useEffect(() => {
        if (tab !== 'mine') return undefined
        let live = true
        setWalksState('loading')
        setWalksError('')
        apiWalkSaved()
          .then((body) => {
            if (!live) return
            setWalks({ revision: Number(body && body.revision) || 0, saved: body && Array.isArray(body.saved) ? body.saved : [] })
            setWalksState('ready')
          })
          .catch((err) => {
            if (!live) return
            setWalksState('failed')
            setWalksError(String(err && err.message ? err.message : err))
          })
        return () => {
          live = false
        }
      }, [tab, reloads])

      const templates = useMemo(() => {
        if (!known || known.size === 0) return INSIGHT_TEMPLATE_META
        const hit = INSIGHT_TEMPLATE_META.filter((item) => known.has(item.id))
        return hit.length > 0 ? hit : INSIGHT_TEMPLATE_META
      }, [known])

      const featured = useMemo(() => {
        const picks = []
        for (const category of ['review', 'decision', 'awareness', 'inspiration']) {
          const list = templates.filter((item) => item.category === category)
          if (list.length > 0) picks.push(list[today % list.length])
        }
        const rest = templates.filter((item) => picks.indexOf(item) < 0)
        if (rest.length > 0) picks.push(rest[today % rest.length])
        if (rest.length > 1) {
          const extra = rest[(today + 5) % rest.length]
          if (picks.indexOf(extra) < 0) picks.push(extra)
        }
        return picks.slice(0, 6)
      }, [templates, today])

      const applySaved = (body) => {
        if (body && Array.isArray(body.insights)) {
          setSaved({ revision: Number(body.revision) || 0, insights: body.insights })
          setSavedState('ready')
          return
        }
        setReloads((prev) => prev + 1)
      }

      const openRecord = (record) => {
        if (!record) return
        setPanel(null)
        if (typeof props.onOpenBook === 'function') {
          props.onOpenBook(String(record.bookId || ''), record.kind === 'thought' ? 'thoughts' : 'notes')
        }
      }

      // 「我的」里的删除：洞察走 /insights，整张漫步图走 /walk/saved，冲突都以最新列表为准。
      const removeSaved = async (kind, id) => {
        try {
          if (kind === 'walk') {
            const result = await walkSavedCall('delete', { id }, walkRevision)
            if (!result.ok && result.body && Array.isArray(result.body.saved)) {
              setWalks({ revision: Number(result.body.revision) || 0, saved: result.body.saved })
              setWalksState('ready')
            }
            if (!result.ok) {
              setNotice(String((result.body && (result.body.error || result.body.code)) || t('insight.panel.copyFailed')))
              return
            }
            setWalks({ revision: Number(result.body.revision) || 0, saved: Array.isArray(result.body.saved) ? result.body.saved : [] })
            setWalksState('ready')
            setNotice(t('walk.saved.deleted'))
            return
          }
          const result = await insightOpCall('delete', { id }, revision)
          if (result.body && Array.isArray(result.body.insights)) applySaved(result.body)
          if (!result.ok) {
            setNotice(String((result.body && (result.body.error || result.body.code)) || t('insight.panel.copyFailed')))
            return
          }
          setNotice(t('insight.mine.deleted'))
        } catch (err) {
          setNotice(String(err && err.message ? err.message : err))
        }
      }

      const panelNode = (() => {
        if (!panel) return null
        const shared = {
          data,
          index,
          revision,
          modelAvailable: props.modelAvailable,
          onClose: () => setPanel(null),
          onChanged: applySaved,
          onOpenRecord: openRecord,
          onOpenSettings: props.onOpenSettings,
        }
        if (panel.mode === 'saved') {
          const item = savedList.find((entry) => String(entry.id) === String(panel.insightId))
          return item ? h(InsightPanel, Object.assign({ key: `s${panel.insightId}`, mode: 'saved', insight: item }, shared)) : null
        }
        if (panel.mode === 'walk') {
          const item = walkList.find((entry) => String(entry.id) === String(panel.walkId))
          return item
            ? h(WalkSavedPanel, Object.assign({ key: 'w' + panel.walkId, item, onOpenBook: props.onOpenBook }, shared, { revision: walkRevision }))
            : null
        }
        const template = INSIGHT_TEMPLATE_BY_ID.get(String(panel.templateId || '')) || null
        return template
          ? h(InsightPanel, Object.assign({ key: `n${template.id}`, mode: 'new', template, scope: panel.scope || { kind: 'all' } }, shared))
          : null
      })()

      const headerCount = tab === 'mine' && savedState === 'ready' ? fmtCount(savedList.length) : ''
      let content = null
      if (tab === 'mine') {
        if (savedState === 'idle' || savedState === 'loading') {
          content = h(InsightSkeleton, { textKey: 'insight.state.generating' })
        } else if (savedState === 'failed') {
          content = h(
            'div',
            { className: 'wr-empty' },
            h('strong', null, t('insights.mine.failed.title')),
            h('p', { className: 'wr-empty-next' }, t('insights.mine.failed.next')),
            h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: () => setReloads((prev) => prev + 1) }, t('insights.retry')),
          )
        } else if (savedList.length === 0 && walkList.length === 0) {
          content = h(
            'div',
            { className: 'wr-empty' },
            h('strong', null, t('insights.mine.empty.title')),
            h('p', { className: 'wr-empty-next' }, t('insights.mine.empty.next')),
            h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: () => setTab('featured') }, t('insights.mine.empty.action')),
          )
        } else {
          const cardOf = (item) => {
            const template = INSIGHT_TEMPLATE_BY_ID.get(String(item.templateId || '')) || null
            const category = insightCategoryOf(String(item.category || (template ? template.category : 'mine')))
            const walkClue = String(item.kind || '') === 'walk'
            const book = item.scope && item.scope.kind === 'book' ? bookIndex.get(String(item.scope.bookId || '')) : null
            const meta = [
              item.pinned ? t('insight.mine.pinned') : '',
              walkClue ? t('walk.saved.clue') : insightScopeText(item.scope, book ? book.title : ''),
              item.updatedAt ? fmtDateTime(item.updatedAt) : '',
            ]
              .filter((piece) => piece !== '')
              .join(' · ')
            return h(InsightCard, {
              key: String(item.id),
              theme: walkClue ? 'mine' : category.id,
              icon: walkClue ? 'route' : template ? template.icon : category.icon,
              title: String(item.title || t('insight.mine.untitled')),
              desc: walkClue ? clip(String(item.answer || ''), 64) : template ? t(template.descKey) : t(category.descKey),
              fresh: false,
              metaText: meta,
              onOpen: () => setPanel({ mode: 'saved', insightId: String(item.id) }),
              onMore: () => setPanel({ mode: 'saved', insightId: String(item.id) }),
              onDelete: () => void removeSaved('insight', String(item.id)),
            })
          }
          const sections = []
          if (insightList.length > 0) {
            sections.push(
              h(
                'section',
                { className: 'wr-ins-group', key: 'g-insight' },
                h('h3', { className: 'wr-ins-group-title' }, t('insights.mine.group.insight')),
                h('div', { className: 'wr-ins-grid' }, insightList.map(cardOf)),
              ),
            )
          }
          if (clueList.length > 0) {
            sections.push(
              h(
                'section',
                { className: 'wr-ins-group', key: 'g-clue' },
                h('h3', { className: 'wr-ins-group-title' }, t('insights.mine.group.clue')),
                h('div', { className: 'wr-ins-grid' }, clueList.map(cardOf)),
              ),
            )
          }
          if (walkList.length > 0) {
            sections.push(
              h(
                'section',
                { className: 'wr-ins-group', key: 'g-walk' },
                h('h3', { className: 'wr-ins-group-title' }, t('walk.saved.title')),
                h(
                  'div',
                  { className: 'wr-ins-grid' },
                  walkList.map((item) => {
                    const seed = item.seed || {}
                    const count = Array.isArray(item.links) ? item.links.length : 0
                    const meta = [
                      fmtCount(count) + ' ' + t('walk.saved.links'),
                      item.createdAt ? fmtDateTime(item.createdAt) : '',
                    ]
                      .filter((piece) => piece !== '')
                      .join(' · ')
                    return h(InsightCard, {
                      key: String(item.id),
                      theme: 'mine',
                      icon: 'globe',
                      title: String(item.title || t('walk.saved.untitled')),
                      desc: t('walk.saved.seed').replace('{book}', String(seed.bookTitle || '—')),
                      fresh: false,
                      metaText: meta,
                      onOpen: () => setPanel({ mode: 'walk', walkId: String(item.id) }),
                      onMore: () => setPanel({ mode: 'walk', walkId: String(item.id) }),
                      onDelete: () => void removeSaved('walk', String(item.id)),
                    })
                  }),
                ),
              ),
            )
          }
          content = h('div', { className: 'wr-ins-groups' }, sections)
        }
      } else if (recordCount === 0) {
        // 空态交给下面的常驻 live region 渲染，这里不再重复一份
        content = null
      } else {
        const cards = tab === 'featured' ? featured : templates.filter((item) => item.category === tab)
        content = h(
          'div',
          { className: 'wr-ins-grid' },
          cards.map((template) =>
            h(InsightCard, {
              key: template.id,
              theme: tab === 'featured' ? template.category : tab,
              icon: template.icon,
              title: t(template.titleKey),
              desc: t(template.descKey),
              fresh: savedState === 'ready' ? !savedTemplates.has(template.id) : false,
              metaText: '',
              onOpen: () => setPanel({ mode: 'new', templateId: template.id, scope: { kind: 'all' } }),
              onMore: () => setPanel({ mode: 'new', templateId: template.id, scope: { kind: 'recent', days: 30 } }),
            }),
          ),
        )
      }

      // 空态块常驻 DOM（role=status）：范围里没有数据时露出来，有内容时以 hidden 收起。
      // 常驻而不是条件挂载，是为了让读屏软件能在"有 → 无"时播报，也让静态渲染始终能读到这段说明。
      const emptyShown = tab !== 'mine' && recordCount === 0
      const emptyNote = h(
        'div',
        { className: 'wr-empty', role: 'status', 'aria-live': 'polite', hidden: !emptyShown },
        h('strong', null, t('insights.empty.title')),
        h('p', { className: 'wr-empty-next' }, t('insights.empty.next')),
      )

      return h(
        'div',
        { className: 'wr-page', 'data-view': 'insights' },
        h(PageHead, { titleKey: 'nav.insights', countText: headerCount }),
        props.modelAvailable === false ? h(InsightNote, { tone: 'warn', titleKey: 'insight.noModel' }) : null,
        h(
          'div',
          { className: 'wr-ins-bar' },
          h(InsightTabBar, {
            categories: INSIGHT_CATEGORY_META,
            active: tab,
            counts: { mine: savedList.length },
            onPick: (next) => {
              setTab(next)
              setNotice('')
            },
          }),
        ),
        savedState === 'failed' && tab !== 'mine'
          ? h(InsightNote, {
              tone: 'warn',
              titleKey: 'insights.mine.failed.title',
              nextKey: 'insights.mine.failed.hint',
              actionKey: 'insights.retry',
              onAction: () => setReloads((prev) => prev + 1),
            })
          : null,
        notice !== '' ? h(InsightNote, { tone: 'warn', titleText: notice }) : null,
        emptyNote,
        content,
        panelNode,
      )
    }

/* -------------------------------------------------------------------------
     * 随机漫步视图：左侧跨书关联图谱（点节点换起点）× 右侧线索卡流
     * ----------------------------------------------------------------------- */

    /**
     * 周边节点落点：hub 靠左居中，节点从上到下等距排一列，四周留足外框文字的空间。
     * 画布 460×360：行位 56–304（只有一条时落在 180），胶囊左缘 176，
     * 胶囊右侧与下方留给「完整书名」小字和个别关系标注，任何元素距画布边 ≥ 8px。
     */
    /** 图谱高度随关系数伸缩：3 条 300、5 条 360、7 条封顶 460（中间线性）。 */
    function walkGraphHeight(count) {
      const total = Math.max(0, Math.min(7, Number(count) || 0))
      if (total <= 2) return 240
      if (total <= 3) return 300
      if (total <= 5) return Math.round(300 + (total - 3) * 30)
      return Math.round(360 + (total - 5) * 50)
    }

    /**
     * hub 下方的书名最多露 14 字：≤12 字一行放得下；13–14 字拆两行（8 + 6）；
     * 再长第二行只留 5 字加省略号。完整书名始终在 <title> 里。
     */
    function walkCaptionLines(title) {
      const text = String(title || '').replace(/[《》\s·]/g, '') || '·'
      if (text.length <= 12) return [text]
      const first = text.slice(0, 8)
      const rest = text.slice(8)
      if (text.length <= 14) return [first, rest]
      return [first, rest.slice(0, 5) + '…']
    }

    /**
     * 刷新关系失败时到底哪一步断了：宿主给的 code/degradedReason 优先，
     * 缺字段才退回「模型没补上关系」这种本地口径，绝不再一律说「未关联模型」。
     */
    function walkNoticeKeys(walk) {
      const reason = String((walk && (walk.degradedReason || walk.code)) || 'model-error')
      if (reason === 'no-model') return ['walk.fail.noModel', 'walk.fail.noModelNext']
      if (reason === 'timeout' || reason === 'model-timeout' || reason === 'aborted') return ['walk.fail.timeout', 'walk.fail.retry']
      if (reason === 'max-tokens' || reason === 'empty-answer') return ['walk.fail.empty', 'walk.fail.retry']
      if (reason === 'network' || reason === 'http') return ['walk.fail.network', 'walk.fail.retry']
      if (reason === 'unparsable' || reason === 'model-unparsable') return ['walk.fail.unparsable', 'walk.fail.unparsableNext']
      return ['walk.fail.generic', 'walk.fail.retry']
    }

    function walkNodeSlots(count, height) {
      const total = Math.max(1, Math.min(7, Number(count) || 1))
      const box = Number(height) > 0 ? Number(height) : 360
      const top = 56
      const bottom = box - 56
      const step = total === 1 ? 0 : (bottom - top) / (total - 1)
      const slots = []
      for (let index = 0; index < total; index += 1) {
        slots.push({ x: 180, y: total === 1 ? Math.round(box / 2) : Math.round(top + step * index) })
      }
      return slots
    }

    /**
     * 同一本书在一批关联里只占一个节点：两条记录指向同一 bookId 时合并，
     * 关系取第一条，其余关系记成 relationExtra，记录数记成 mergedCount，
     * 由节点旁的徽标（+n / ×n）说明，避免图上出现两个一样的书名。
     */
    function mergeWalkLinks(input) {
      const list = Array.isArray(input) ? input : []
      const merged = []
      const index = new Map()
      for (const link of list) {
        const key = String(link.bookId || link.ref || '')
        const hit = index.get(key)
        const relation = String(link.relation || '')
        if (!hit) {
          const copy = Object.assign({}, link, {
            mergedCount: 1,
            mergedRelations: relation ? [relation] : [],
          })
          index.set(key, copy)
          merged.push(copy)
          continue
        }
        hit.mergedCount += 1
        if (relation && !hit.mergedRelations.includes(relation)) hit.mergedRelations.push(relation)
      }
      return merged.map((link) =>
        Object.assign({}, link, {
          relation: link.mergedRelations[0] || '',
          relationExtra: Math.max(0, link.mergedRelations.length - 1),
        }),
      )
    }

    /**
     * 节点书名片段：短名（≤6 字）整名显示；长名取前 5 字加「…」（合计 6 字）。
     * 同批撞车就逐字加长，直到两本书的片段能分开。
     * 片段只负责在图上认出是哪本，完整书名由节点下方那行常驻小字兜底。
     */
    function walkNodeLabels(titles) {
      const cleaned = titles.map((title) => String(title || '').replace(/[《》\s·]/g, '') || '·')
      const taken = new Set()
      return cleaned.map((text) => {
        let label = text.length <= 6 ? text : `${text.slice(0, 5)}…`
        if (taken.has(label) && text.length > 6) label = `${text.slice(0, 6)}…`
        if (taken.has(label)) {
          // 不同书就逐字加长到全名；同一本书被抽到两次，标签只能相同。
          let size = Math.min(text.length, 6)
          let longer = text.slice(0, size)
          while (taken.has(longer) && size < text.length) {
            size += 1
            longer = text.slice(0, size)
          }
          label = longer
        }
        taken.add(label)
        return label
      })
    }

    /** 节点书名最多两行：按 10 字均衡换行、优先完整显示，超长第二行截断加「…」。 */
    function walkNodeTitle(title) {
      const text = String(title || '').replace(/[《》]/g, '').replace(/\s+/g, ' ').trim() || '·'
      if (text.length <= 10) return [text]
      const rest = text.slice(10)
      return [text.slice(0, 10), rest.length > 9 ? `${rest.slice(0, 9)}…` : rest]
    }

    /** 两行标题里最宽那行的显示宽度。 */
    function walkNodeTitleWidth(lines) {
      let widest = 1
      for (const line of Array.isArray(lines) ? lines : []) widest = Math.max(widest, walkLabelWidth(line))
      return widest
    }

    /** 胶囊宽度用的显示宽度：全角算 1，省略号算 0.6。 */
    function walkLabelWidth(label) {
      let width = 0
      for (const char of String(label || '')) width += char === '…' ? 0.6 : 1
      return width
    }

    /**
     * 关系图例：同一关系名在节点旁重复出现只会添乱，收进右上角一次说清。
     * 实线是这批里的多数关系，虚线是少数派——和图上连线的虚实一一对应。
     */
    function WalkLegend(props) {
      const links = Array.isArray(props.links) ? props.links : []
      if (links.length === 0) return null
      const counts = new Map()
      for (const link of links) {
        const relation = String(link.relation || '')
        if (relation === '') continue
        const entry = counts.get(relation) || { relation, count: 0 }
        entry.count += 1
        counts.set(relation, entry)
      }
      let major = ''
      let majorCount = 0
      for (const entry of counts.values()) {
        if (entry.count > majorCount) {
          major = entry.relation
          majorCount = entry.count
        }
      }
      return h(
        'div',
        { className: 'wr-walk-legend', 'aria-label': t('walk.graph.legend') },
        Array.from(counts.values()).map((entry) =>
          h(
            'span',
            {
              key: entry.relation,
              className: 'wr-walk-legend-item',
              'data-count': entry.count,
              'data-dash': entry.relation === major ? 'false' : 'true',
            },
            h('i', { className: 'wr-walk-legend-line', 'data-dash': entry.relation === major ? 'false' : 'true' }),
            `${walkRelationText(entry.relation)}${entry.count > 1 ? ` ×${entry.count}` : ''}`,
          ),
        ),
      )
    }

    /**
     * 左栏图谱：起点在左、节点在右的一次漫步。
     * 每个节点是一枚胶囊——书名最多两行完整显示（只有真正超长才截断），
     * 下方常驻「关系 · 作者」：不点开也知道这本书是谁、因何概念被关联；
     * 连线从 hub 圆缘按目标角度各取锚点，虚实对应图例里的多数/少数关系。
     */
    function WalkGraph(props) {
      const seed = props.seed
      if (!seed) return null
      const links = Array.isArray(props.links) ? props.links.slice(0, 7) : []
      const height = walkGraphHeight(links.length)
      const slots = walkNodeSlots(links.length, height)
      const hubX = 86
      const hubY = Math.round(height / 2)
      const hubFull = String(seed.bookTitle || '')
      const hubAuthor = String(seed.author || '').replace(/^\[([^\]]+)\]\s*/, '').trim()
      const hubLabel = (hubFull.replace(/[《》\s·]/g, '') || '·').slice(0, 4)
      const hubLines = hubLabel.length <= 2 ? [hubLabel] : [hubLabel.slice(0, 2), hubLabel.slice(2, 4)]
      // 起点圆：书名几字决定半径 —— 1–2 字一组一行，3–4 字 2+2 两行。
      const hubR = hubLabel.length <= 2 ? 34 : 38
      const relationCounts = new Map()
      for (const link of links) {
        const key = String(link.relation || '')
        relationCounts.set(key, (relationCounts.get(key) || 0) + 1)
      }
      let majorRelation = ''
      let majorCount = 0
      for (const [key, value] of relationCounts) {
        if (value > majorCount) {
          majorRelation = key
          majorCount = value
        }
      }
      const svgProps = {
        className: 'wr-walk-svg',
        viewBox: `0 0 440 ${height}`,
        'data-relations': String(links.length),
        preserveAspectRatio: 'xMidYMid meet',
        role: 'group',
        'aria-label': t('walk.graph.title'),
      }
      return h(
        'svg',
        svgProps,
        links.map((link, index) => {
          const slot = slots[index]
          const angle = Math.atan2(slot.y - hubY, slot.x - hubX)
          const edgeR = hubR + 9
          const startX = hubX + Math.cos(angle) * edgeR
          const startY = hubY + Math.sin(angle) * edgeR
          const dashed = String(link.relation || '') !== majorRelation
          return h('path', {
            key: `e${index}`,
            className: 'wr-walk-edge',
            'data-dash': dashed ? 'true' : 'false',
            d: `M${startX.toFixed(1)} ${startY.toFixed(1)} C${(startX + 40).toFixed(1)} ${startY.toFixed(1)} ${(slot.x - 40).toFixed(1)} ${slot.y.toFixed(1)} ${slot.x} ${slot.y}`,
          })
        }),
        h(
          'g',
          { key: 'hub', className: 'wr-walk-hub-group' },
          h('title', null, hubFull),
          h('circle', { className: 'wr-walk-hub-halo', cx: hubX, cy: hubY, r: hubR + 9 }),
          h('circle', { className: 'wr-walk-hub', cx: hubX, cy: hubY, r: hubR }),
          h('circle', { className: 'wr-walk-hub-ring', cx: hubX, cy: hubY, r: hubR - 6 }),
          hubLines.length === 2
            ? h(
                'text',
                { className: 'wr-walk-hub-char', x: hubX, y: hubY - 2, 'data-len': hubLines[0].length, textAnchor: 'middle' },
                hubLines[0],
              )
            : h(
                'text',
                { className: 'wr-walk-hub-char', x: hubX, y: hubY + 5, 'data-len': hubLines[0].length, textAnchor: 'middle' },
                hubLines[0],
              ),
          hubLines.length === 2
            ? h(
                'text',
                { className: 'wr-walk-hub-char wr-walk-hub-char2', x: hubX, y: hubY + 14, 'data-len': hubLines[1].length, textAnchor: 'middle' },
                hubLines[1],
              )
            : null,
          // hub 下方只放作者（书名已经在圆里，再放一次就是重复）；
          // 没作者时显示「起点」标签保持构图平衡。
          h(
            'text',
            { className: 'wr-walk-hub-name', x: hubX, y: hubY + hubR + 24, textAnchor: 'middle' },
            hubAuthor !== '' ? hubAuthor : t('walk.kind.start'),
          ),
        ),
        links.map((link, index) => {
          const slot = slots[index]
          const full = String(link.bookTitle || '')
          const titleLines = walkNodeTitle(full)
          const titleFont = titleLines.length === 2 ? 10.5 : 13
          // 椭圆胶囊：旧 stadium 是 rect + 两端半圆，文本可顶到直边；
          // 椭圆在内接矩形才能容下同样文字，故用 rx≈文本半宽+大 padding、
          // ry 稍厚且不随 √2 过度拉高，避免单个节点即吃掉整列高度。
          const textW = walkNodeTitleWidth(titleLines) * titleFont
          const textH = titleFont * 1.28 * titleLines.length
          const rx = Math.max(Math.round(textW / 2 + 24), Math.ceil(textW / 1.4 + 16))
          const ry = Math.round(textH / 2 + 15)
          const pillW = rx * 2
          const pillH = ry * 2
          const relation = String(link.relation || '')
          const relationExtra = Number(link.relationExtra || 0)
          const mergedCount = Number(link.mergedCount || 1)
          const relationBadge = (() => {
            const base = walkRelationText(relation)
            if (!base) return ''
            if (relationExtra > 0) return `${base} +${relationExtra}`
            if (mergedCount > 1) return `${base} ×${mergedCount}`
            return base
          })()
          const cardTitle = `${full}${relationBadge ? ` · ${relationBadge}` : ''}`
          const authorShort = String(link.author || '').replace(/^\[([^\]]+)\]\s*/, '').trim()
          const nodeCaption = [relationBadge, authorShort].filter(Boolean).join(' · ')
          const pick = () => {
            if (props.onPick) props.onPick(link)
          }
          return h(
            'g',
            {
              key: `n${index}`,
              className: 'wr-walk-node',
              role: 'button',
              tabIndex: 0,
              'aria-label': `${t('walk.graph.pick')}：${cardTitle}`,
              onClick: pick,
              onKeyDown: (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  pick()
                }
              },
            },
            h('title', null, cardTitle),
            h('ellipse', { className: 'wr-walk-node-pill', cx: slot.x + rx, cy: slot.y, rx, ry }),
            h(
              'text',
              {
                className: 'wr-walk-node-char',
                x: slot.x + rx,
                y: titleLines.length === 2 ? slot.y - 3 : slot.y + 4.5,
                'data-len': titleLines[0].length,
                'data-lines': String(titleLines.length),
                textAnchor: 'middle',
              },
              titleLines[0],
            ),
            titleLines.length === 2
              ? h(
                  'text',
                  {
                    className: 'wr-walk-node-char2',
                    x: slot.x + rx,
                    y: slot.y + 10.5,
                    'data-line': '1',
                    'data-len': titleLines[1].length,
                    textAnchor: 'middle',
                  },
                  titleLines[1],
                )
              : null,
            nodeCaption !== ''
              ? h(
                  'text',
                  { className: 'wr-walk-node-name', x: slot.x + rx, y: slot.y + ry + 16, textAnchor: 'middle' },
                  clip(nodeCaption, 26),
                )
              : null,
          )
        }),
      )
    }

    /**
     * 一张线索卡：关系类型、原文、个人想法（同书同章）、出处、回书、书摘图。
     * 原文超长先截断，展开后才读全文——漫步是用来扫的，不是用来读的。
     */
    function ClueCard(props) {
      const item = props.item || {}
      const text = String(item.text || '')
      const abstractText = String(item.abstract || '').trim()
      const showAbstract = abstractText !== '' && abstractText !== text.trim()
      const [open, setOpen] = useState(false)
      const seed = props.seed === true
      const interactive = !seed && typeof props.onPick === 'function'
      const kindLabel = item.kind === 'thought' ? t('walk.kind.thought') : t('walk.kind.note')
      const bookLine = item.bookTitle ? `《${item.bookTitle}》` : ''
      const whereLine = [item.author || '', item.chapter || '', item.createTime ? fmtDateTime(item.createTime) : ''].filter(Boolean).join(' · ')
      const relationRaw = String(item.relation || '')
      const handlePick = () => {
        if (interactive) props.onPick(item)
      }
      return h(
        'div',
        {
          id: seed ? 'wr-walk-seed' : undefined,
          className: 'wr-clue',
          'data-seed': seed ? 'true' : 'false',
          'data-to': !seed ? String(item.ref || '') : undefined,
          'data-interactive': interactive ? 'true' : 'false',
          'data-hot': props.hot ? 'true' : 'false',
          'data-dim': props.dim ? 'true' : 'false',
          tabIndex: interactive ? 0 : undefined,
          role: interactive ? 'button' : undefined,
          'aria-label': interactive ? `${t('walk.graph.pick')}：${item.bookTitle || ''}` : undefined,
          onClick: interactive ? handlePick : undefined,
          onKeyDown: interactive
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  handlePick()
                }
              }
            : undefined,
          onMouseEnter: props.onHover ? () => props.onHover(String(item.ref || '')) : undefined,
          onMouseLeave: props.onHover ? () => props.onHover('') : undefined,
        },
        h(
          'div',
          { className: 'wr-clue-head' },
          h('span', { className: 'wr-clue-rel', 'data-rel': seed ? 'seed' : relationRaw }, seed ? t('walk.kind.seed') : walkRelationText(relationRaw)),
          h('span', { className: 'wr-clue-kind' }, seed ? t('walk.kind.start') : kindLabel),
          !seed && props.visited ? h('span', { className: 'wr-clue-visited' }, t('walk.clue.visited')) : null,
        ),
        showAbstract ? h('div', { className: 'wr-thought-abstract' }, abstractText) : null,
        h('p', { className: 'wr-clue-text', 'data-open': open ? 'true' : 'false' }, text),
        text.length > 140
          ? h(
              'button',
              {
                className: 'wr-btn wr-btn-ghost wr-walk-more',
                type: 'button',
                onClick: (event) => {
                  if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                  setOpen(!open)
                },
              },
              open ? t('walk.action.less') : t('walk.action.more'),
            )
          : null,
        props.thought
          ? h('p', { className: 'wr-clue-thought', title: t('walk.clue.thought') }, props.thought)
          : null,
        !seed && item.reason
          ? h('p', { className: 'wr-clue-why' }, h('b', null, t('walk.clue.why')), ` ${String(item.reason)}`)
          : null,
        h(
          'div',
          { className: 'wr-clue-foot' },
          // 出处整块占满一行：书名两行后省略，作者·章节·日期不截断。
          h(
            'div',
            { className: 'wr-clue-meta' },
            bookLine === '' ? null : h('span', { className: 'wr-clue-book', title: bookLine }, bookLine),
            whereLine === '' ? null : h('span', { className: 'wr-clue-where' }, whereLine),
          ),
          h(
            'button',
            {
              className: 'wr-btn wr-btn-ghost',
              type: 'button',
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                if (props.onOpenBook) props.onOpenBook(String(item.bookId || ''), item.kind === 'thought' ? 'thoughts' : 'notes')
              },
            },
            h(InsightIcon, { name: 'arrow' }),
            t('walk.action.openBook'),
          ),
          props.onExportCard
            ? h(
                'button',
                {
                  className: 'wr-btn wr-btn-ghost',
                  type: 'button',
                  onClick: (event) => {
                    if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                    props.onExportCard({ kind: item.kind === 'thought' ? 'thought' : 'note', bookId: String(item.bookId || ''), recordId: String(item.recordId || ''), source: 'walk' })
                  },
                },
                h(InsightIcon, { name: 'image' }),
                t('walk.action.cardImage'),
              )
            : null,
          interactive
            ? h(
                'button',
                {
                  className: 'wr-clue-jump',
                  type: 'button',
                  onClick: (event) => {
                    if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                    handlePick()
                  },
                },
                t('walk.action.jumpFrom'),
              )
            : null,
        ),
      )
    }

    /** Export the full walk trail as a writing source pack Markdown document. */
    function buildWalkTrailMarkdown(trail) {
      const steps = Array.isArray(trail) ? trail.filter((step) => step && step.seed) : []
      if (steps.length === 0) return ''
      const lines = [
        '---',
        'title: "数字书房 · 漫步轨迹来源包"',
        'kind: "writing-source-pack"',
        'source: "weread"',
        `steps: ${steps.length}`,
        'containsAI: false',
        '---',
        '',
        '## 游走路径',
        '',
        steps
          .map((step, index) => {
            const title = step.seed.bookTitle || step.seed.bookId || '未命名'
            return index === 0 ? `起点《${title}》` : `—(${step.via || '关联'})→《${title}》`
          })
          .join(' '),
        '',
        '## 逐站素材（原文与个人想法已物理隔离）',
      ]
      const verify = []
      steps.forEach((step, index) => {
        const rec = step.seed
        const ref = String(rec.ref || `${rec.bookId || ''}:${rec.recordId || ''}`)
        const title = String(rec.bookTitle || rec.bookId || '未命名')
        const date = rec.createTime ? fmtDate(rec.createTime) : ''
        const meta = [`《${title}》`]
        if (rec.chapter) meta.push(String(rec.chapter))
        if (date) meta.push(date)
        lines.push('', `### 第 ${index + 1} 站 · [${ref}] ${meta.join(' · ')}`)
        if (step.reason) lines.push('', `*衔接理由（${step.via || '关联'}）：${step.reason}*`)
        if (rec.kind === 'thought') {
          if (rec.abstract && rec.abstract !== rec.text) lines.push('', `> 原文锚点：${String(rec.abstract).split(/\r?\n/).join('\n> ')}`)
          lines.push('', String(rec.text || ''))
          verify.push(`- \`[${ref}]\` | 个人想法 | 《${title}》${date ? ` · ${date}` : ''}`)
        } else {
          const quoted = String(rec.text || '').split(/\r?\n/).map((line) => (line.trim() === '' ? '>' : `> ${line}`)).join('\n')
          lines.push('', `${quoted}\n> — [${ref}] 《${title}》${rec.author ? ` · ${rec.author}` : ''}${date ? ` · ${date}` : ''}`)
          verify.push(`- \`[${ref}]\` | 书中原文 | 《${title}》${date ? ` · ${date}` : ''}`)
        }
      })
      lines.push('', '## 引用核验表', '', ...verify)
      return lines.join('\n')
    }

    function WalkTrailDrawer(props) {
      const steps = Array.isArray(props.trail) ? props.trail : []
      const [copied, setCopied] = useState('')
      const [size, setSize] = useState(null)
      const [pos, setPos] = useState(null)
      const dragRef = useRef(null)
      const resizeRef = useRef(null)
      const cleanupRef = useRef(null)
      const markdown = useMemo(() => buildWalkTrailMarkdown(steps), [steps])
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape' && props.onClose) props.onClose()
        }
        if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', onKey)
        return () => {
          if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keydown', onKey)
          if (cleanupRef.current) {
            cleanupRef.current()
            cleanupRef.current = null
          }
        }
      }, [props.onClose])
      const startDrag = (event) => {
        if (!event || typeof window === 'undefined') return
        if (event.target && event.target.closest && event.target.closest('button')) return
        const panel = event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('.wr-walk-drawer') : null
        const box = panel && typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect() : null
        if (!box) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        dragRef.current = { dx: event.clientX - box.left, dy: event.clientY - box.top, w: box.width, h: box.height }
        setSize({ w: box.width, h: box.height })
        setPos({ x: box.left, y: box.top })
        const move = (moveEvent) => {
          const start = dragRef.current
          if (!start) return
          const maxX = Math.max(8, (window.innerWidth || 0) - start.w - 8)
          const maxY = Math.max(8, (window.innerHeight || 0) - 48)
          setPos({
            x: Math.min(Math.max(8, moveEvent.clientX - start.dx), maxX),
            y: Math.min(Math.max(8, moveEvent.clientY - start.dy), maxY),
          })
        }
        const stop = () => {
          dragRef.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
          if (cleanupRef.current === stop) cleanupRef.current = null
        }
        cleanupRef.current = stop
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
      }
      const startResize = (event) => {
        if (!event || typeof window === 'undefined') return
        const panel = event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('.wr-walk-drawer') : null
        const box = panel && typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect() : null
        if (!box) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        if (typeof event.stopPropagation === 'function') event.stopPropagation()
        const origin = { x: event.clientX, y: event.clientY, w: box.width, h: box.height }
        resizeRef.current = origin
        setPos({ x: box.left, y: box.top })
        const limitW = Math.max(360, (window.innerWidth || 0) * 0.96)
        const limitH = Math.max(280, (window.innerHeight || 0) * 0.92)
        const move = (moveEvent) => {
          setSize({
            w: Math.min(Math.max(360, origin.w + (moveEvent.clientX - origin.x)), limitW),
            h: Math.min(Math.max(280, origin.h + (moveEvent.clientY - origin.y)), limitH),
          })
        }
        const stop = () => {
          resizeRef.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
          if (cleanupRef.current === stop) cleanupRef.current = null
        }
        cleanupRef.current = stop
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
      }
      const onCopy = async () => {
        const ok = await copyText(markdown)
        setCopied(ok ? t('insight.panel.copied') : t('insight.panel.copyFailed'))
      }
      const panelStyle = {
        width: size ? `${Math.round(size.w)}px` : undefined,
        height: size ? `${Math.round(size.h)}px` : undefined,
        left: pos ? `${Math.round(pos.x)}px` : undefined,
        top: pos ? `${Math.round(pos.y)}px` : undefined,
        transform: pos ? 'none' : undefined,
      }
      return h(
        'div',
        {
          className: 'wr-modal-mask',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && props.onClose) props.onClose()
          },
        },
        h(
          'div',
          {
            className: 'wr-walk-drawer',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('walk.trail.drawerTitle'),
            style: panelStyle,
          },
          h(
            'div',
            { className: 'wr-walk-drawer-head', onPointerDown: startDrag },
            h(
              'div',
              null,
              h('h3', null, t('walk.trail.drawerTitle')),
              h('p', { className: 'wr-walk-drawer-sub' }, t('walk.trail.drawerSub', { count: fmtCount(steps.length) })),
            ),
            h(
              'button',
              {
                className: 'wr-quote-close',
                type: 'button',
                'aria-label': t('export.close'),
                title: t('export.close'),
                onClick: props.onClose,
              },
              '×',
            ),
          ),
          h(
            'div',
            { className: 'wr-walk-drawer-body' },
            h('pre', { className: 'wr-walk-drawer-pre' }, markdown),
          ),
          h(
            'div',
            { className: 'wr-walk-drawer-foot' },
            h('span', { className: 'wr-walk-drawer-status' }, copied),
            h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: props.onClose }, t('export.close')),
            h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: markdown === '', onClick: () => void onCopy() }, t('walk.trail.copyMd')),
          ),
          h('div', { className: 'wr-walk-drawer-resize', onPointerDown: startResize, 'aria-hidden': 'true' }),
        ),
      )
    }

    /**
     * 随机漫步页：左边图谱、右边线索。换一批 = 不带 startId 重抽；点节点 = 带
     * startId 以它为起点重抽。宿主对空数据也回 200 + 降级标签，所以这里没有
     * "请求失败"以外的白屏路径。
     */
    /**
     * 随机漫步页：左边图谱、右边线索。
     * 三段取数：① 挂载先读 /walk/cached（有就立刻画，不转圈）②「刷新关联」POST
     * mode=local 毫秒级出本地结果 ③ 紧接着 mode=refine 的流增量替换关系，模型失败
     * 时保留本地并把关系标签标成「本地关联，未经模型」。
     * 换一批 = 不带 startId 重抽；点节点 = 以它为起点重抽。
     */
    /** Stable `wk_` id derived from a seed ref so repeat saves upsert instead of duplicating. */
    function walkSavedId(seedRef) {
      const raw = String(seedRef || '').trim()
      if (raw === '') return ''
      let hash = 2166136261
      for (let i = 0; i < raw.length; i += 1) {
        hash ^= raw.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
      }
      const slug = raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48).replace(/^_+|_+$/g, '') || 'seed'
      return `wk_${slug}_${(hash >>> 0).toString(36)}`
    }

    function WalkView(props) {
      const data = props.data || INSIGHT_EMPTY_DATA
      const [walk, setWalk] = useState(null)
      const [walkState, setWalkState] = useState('idle')
      const [walkError, setWalkError] = useState('')
      const [round, setRound] = useState(0)
      const [startRef, setStartRef] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [receipt, setReceipt] = useState('')
      const [booted, setBooted] = useState(false)
      // 1.4.0: appended AFTER the 8 legacy useState hooks so render-smoke hookSeeds stay aligned.
      const [trail, setTrail] = useState([])
      const [relFilter, setRelFilter] = useState('all')
      const [hotRef, setHotRef] = useState('')
      const [showWires, setShowWires] = useState(true)
      const [trailOpen, setTrailOpen] = useState(false)
      const stageRef = useRef(null)
      const wireSvgRef = useRef(null)
      const pendingJumpRef = useRef(null)
      const savingRef = useRef('')
      const walkRef = useRef(null)
      // 整图不再需要导出 SVG 引用，统一走「刷新 / 换一批」触发。
      const index = useMemo(() => insightRecordIndex(data), [data])
      const thoughts = useMemo(() => insightThoughtIndex(data), [data])
      const seed = walk && walk.seed ? walk.seed : null
      const links = walk && Array.isArray(walk.links) ? walk.links : []
      const graphLinks = mergeWalkLinks(links)
      // 缓存里那批连线可能上一次已经过模型：不给自己挂"未经模型"的标签，
      // 等这一轮 local / refine 真的降级了再标。
      const localOnly = Boolean(walk && walk.empty !== true && walk.degraded === true && walk.phase !== 'cached')
      const degradedVisible = Boolean(walk && walk.empty !== true && walk.degraded === true && walk.phase !== 'cached')
      const noticeKeys = walkNoticeKeys(walk)
      const noticeReason = String((walk && walk.degradedReason) || '')

      walkRef.current = walk

      // ① 先看上次留在 walk.json 里的那张图：没有网络也要有内容。
      useEffect(() => {
        let live = true
        apiWalkCached()
          .then((body) => {
            if (!live) return
            const cached = body && body.cached
            if (cached && cached.seed) {
              setWalk({
                ok: true,
                seed: cached.seed,
                links: Array.isArray(cached.links) ? cached.links : [],
                degraded: true,
                degradedReason: 'cached',
                generatedAt: cached.generatedAt,
                phase: 'cached',
              })
              setWalkState('ready')
              setBooted(true)
              return
            }
            setBooted(true)
            setRound((prev) => prev + 1)
          })
          .catch(() => {
            if (!live) return
            setBooted(true)
            setRound((prev) => prev + 1)
          })
        return () => {
          live = false
        }
      }, [])

      // ②③ 本地先出图，再让模型补关系；切换起点/换一批都走这里。
      useEffect(() => {
        if (!booted) return undefined
        // 缓存先到位时就停在这里：不自动联网、不转圈，等用户点「刷新关联」或「换一批」。
        if (round === 0 && startRef === '') return undefined
        let live = true
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        const had = Boolean(walkRef.current && walkRef.current.seed)
        setReceipt('')
        if (had) setRefreshing(true)
        else {
          setWalkState('loading')
          setWalkError('')
        }
        const start = startRef === '' ? undefined : startRef
        apiWalkLocal(start, 5)
          .then((body) => {
            if (!live) return
            const localSeedRef = body && body.seed && body.seed.ref ? String(body.seed.ref) : ''
            const resolvedStart = localSeedRef !== '' ? localSeedRef : start
            setWalk(body && typeof body === 'object' ? Object.assign({}, body, { phase: 'local' }) : null)
            setWalkState('ready')
            setRefreshing(false)
            // Always pin refine to the exact seed chosen by local recall so the
            // graph never jumps to a different random book mid-flight.
            if (body && body.empty === true) return undefined
            return streamWalkRefine(
              resolvedStart,
              5,
              (frame) => {
                if (!live || !frame || !frame.type) return
                if (frame.type === 'local') {
                  setWalk((prev) =>
                    Object.assign({}, prev || {}, {
                      seed: frame.seed || (prev && prev.seed) || null,
                      links: Array.isArray(frame.links) ? frame.links : (prev && prev.links) || [],
                      candidates: frame.candidates,
                      phase: 'local',
                    }),
                  )
                  return
                }
                if (frame.type === 'link') {
                  setWalk((prev) => {
                    const base = prev || {}
                    const list = Array.isArray(base.links) ? base.links.slice() : []
                    const at = Number(frame.index)
                    if (Number.isInteger(at) && at >= 0) list[at] = frame.link
                    return Object.assign({}, base, { links: list })
                  })
                  return
                }
                if (frame.type === 'links' || frame.type === 'done') {
                  if (frame.degraded !== true) {
                    setReceipt(t('walk.receipt.refined', { count: fmtCount(Array.isArray(frame.links) ? frame.links.length : 0) }))
                  }
                  setWalk((prev) =>
                    Object.assign({}, prev || {}, {
                      seed: frame.seed || (prev && prev.seed) || null,
                      links: Array.isArray(frame.links) ? frame.links : (prev && prev.links) || [],
                      degraded: frame.degraded === true,
                      degradedReason: String(frame.degradedReason || ''),
                      model: frame.model || null,
                      phase: 'refine',
                    }),
                  )
                }
              },
              controller ? controller.signal : undefined,
            )
          })
          .catch((err) => {
            if (!live) return
            const name = String((err && err.name) || '')
            if (name === 'AbortError') return
            setRefreshing(false)
            // 本地结果已经在屏幕上了：只把关系标签退回本地口径，不清空图谱。
            if (walkRef.current && walkRef.current.seed) {
              setWalk((prev) => Object.assign({}, prev || {}, { degraded: true, degradedReason: 'model-error' }))
              setWalkState('ready')
              return
            }
            setWalkState('failed')
            setWalkError(String(err && err.message ? err.message : err))
          })
        return () => {
          live = false
          if (controller) controller.abort()
        }
      }, [booted, round, startRef])

      // 仅在真正完成一次新漫步的精排（phase==='refine'）时自动 upsert 到「我的」，
      // 绝不在 cached 恢复或 local 过渡态重复写入；同一个 seed.ref 共用稳定 id。
      const savedMarkerRef = useRef('')
      const pendingSaveRef = useRef(null)
      useEffect(() => {
        if (walkState !== 'ready' || !walk || walk.empty === true) return
        if (walk.phase !== 'refine') return
        const seedRef = String((walk.seed && walk.seed.ref) || '')
        if (seedRef === '') return
        const key = `${seedRef}|${links.length}|${Number(walk.generatedAt) || 0}|${walk.degraded === true ? 'd' : 'm'}`
        if (savedMarkerRef.current === key) return
        savedMarkerRef.current = key
        void autoSaveWalk(walk)
      }, [walk, walkState])

      const thoughtOf = (item) => {
        if (!item || item.kind === 'thought') return ''
        const found = thoughts.get(`${String(item.bookId || '')}|${String(item.chapter || '')}`)
        if (!found || found === String(item.text || '').trim()) return ''
        return found
      }

      const shuffle = () => {
        pendingJumpRef.current = { reset: true }
        setRelFilter('all')
        setHotRef('')
        setStartRef('')
        setRound((prev) => prev + 1)
      }
      const pick = (link) => {
        if (!link || !link.ref) return
        pendingJumpRef.current = {
          via: walkRelationText(link.relation),
          reason: String(link.reason || ''),
        }
        setRelFilter('all')
        setHotRef('')
        setStartRef(String(link.ref))
        setRound((prev) => prev + 1)
      }
      const jumpToTrailStep = (index) => {
        const list = Array.isArray(trail) ? trail : []
        if (index < 0 || index >= list.length - 1) return
        const target = list[index]
        setTrail(list.slice(0, index + 1))
        setRelFilter('all')
        setHotRef('')
        if (target && target.walkSnapshot) {
          setWalk(target.walkSnapshot)
          setWalkState('ready')
        } else if (target && target.ref) {
          pendingJumpRef.current = { keepTrail: true }
          setStartRef(String(target.ref))
          setRound((prev) => prev + 1)
        }
      }
      const clearTrail = () => {
        if (trail.length > 1) setTrail([trail[trail.length - 1]])
      }

      // Sync breadcrumb trail whenever a walk seed becomes active.
      useEffect(() => {
        if (walkState !== 'ready' || !walk || walk.empty === true || !seed || !seed.ref) return
        const ref = String(seed.ref)
        setTrail((prev) => {
          const jump = pendingJumpRef.current
          if (jump && jump.keepTrail) {
            pendingJumpRef.current = null
            return prev.map((step, i) => (i === prev.length - 1 && step.ref === ref ? { ...step, seed, walkSnapshot: walk } : step))
          }
          if (jump && jump.reset) {
            pendingJumpRef.current = null
            return [{ ref, via: t('walk.kind.seed'), reason: '', seed, walkSnapshot: walk }]
          }
          if (prev.length === 0) {
            return [{ ref, via: t('walk.kind.seed'), reason: '', seed, walkSnapshot: walk }]
          }
          const last = prev[prev.length - 1]
          if (last && last.ref === ref) {
            pendingJumpRef.current = null
            return prev.slice(0, -1).concat([{ ...last, seed, walkSnapshot: walk }])
          }
          const nextStep = {
            ref,
            via: jump && jump.via ? jump.via : t('walk.kind.seed'),
            reason: jump && jump.reason ? jump.reason : '',
            seed,
            walkSnapshot: walk,
          }
          pendingJumpRef.current = null
          return prev.concat([nextStep]).slice(-12)
        })
      }, [walk, walkState])

      // Compute effective trail for display & drawer even before effect flushes (e.g. SSR/smoke).
      const effectiveTrail =
        trail.length > 0
          ? trail
          : seed && seed.ref
            ? [{ ref: String(seed.ref), via: t('walk.kind.seed'), reason: '', seed, walkSnapshot: walk }]
            : []
      const visitedRefs = useMemo(() => new Set(effectiveTrail.map((step) => String(step.ref || ''))), [effectiveTrail])
      const relationFilters = useMemo(() => {
        const counts = new Map()
        for (const item of links) {
          const key = String(item.relation || '')
          if (key === '') continue
          counts.set(key, (counts.get(key) || 0) + 1)
        }
        return Array.from(counts.entries())
      }, [links])
      const visibleLinks = useMemo(
        () => (relFilter === 'all' ? links : links.filter((item) => String(item.relation || '') === relFilter)),
        [links, relFilter],
      )

      // Hairline Bezier wires linking the left seed card to right HTML clue cards (desktop only).
      useEffect(() => {
        const svgEl = wireSvgRef.current
        const stageEl = stageRef.current
        if (!svgEl || !stageEl || typeof svgEl.setAttribute !== 'function') return undefined
        const draw = () => {
          if (!showWires || (typeof window !== 'undefined' && window.innerWidth < 860)) {
            svgEl.innerHTML = ''
            return
          }
          const seedEl = stageEl.querySelector ? stageEl.querySelector('#wr-walk-seed') : null
          const cards = stageEl.querySelectorAll ? Array.from(stageEl.querySelectorAll('.wr-walk-cards .wr-clue')) : []
          if (!seedEl || cards.length === 0) {
            svgEl.innerHTML = ''
            return
          }
          const stageRect = stageEl.getBoundingClientRect()
          const seedRect = seedEl.getBoundingClientRect()
          svgEl.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`)
          const startX = seedRect.right - stageRect.left
          const relCounts = new Map()
          for (const item of visibleLinks) {
            const key = String(item.relation || '')
            relCounts.set(key, (relCounts.get(key) || 0) + 1)
          }
          let majorRel = ''
          let maxCount = 0
          for (const [key, value] of relCounts) {
            if (value > maxCount) {
              majorRel = key
              maxCount = value
            }
          }
          const paths = cards.map((cardEl, idx) => {
            const rect = cardEl.getBoundingClientRect()
            const endX = rect.left - stageRect.left
            const endY = rect.top - stageRect.top + Math.min(44, rect.height / 2)
            const ratio = cards.length === 1 ? 0.5 : 0.25 + (0.5 * idx) / (cards.length - 1)
            const startY = seedRect.top - stageRect.top + seedRect.height * ratio
            const cx = (startX + endX) / 2
            const to = String(cardEl.getAttribute('data-to') || '')
            const item = visibleLinks[idx]
            const dashed = Boolean(item && String(item.relation || '') !== majorRel)
            const hot = hotRef !== '' && hotRef === to
            const dim = hotRef !== '' && hotRef !== to
            return `<path class="wr-walk-wire" data-dash="${dashed}" data-hot="${hot}" data-dim="${dim}" d="M${startX.toFixed(1)},${startY.toFixed(1)} C${cx.toFixed(1)},${startY.toFixed(1)} ${cx.toFixed(1)},${endY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}" />`
          })
          svgEl.innerHTML = paths.join('')
        }
        const frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : (draw(), 0)
        if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', draw)
        return () => {
          if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
          if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('resize', draw)
        }
      }, [showWires, visibleLinks, hotRef, walkState, seed])

      // 整场漫步精排完成后按稳定 id 自动 upsert 进「我的」（walk.json 的 saved 列表）。
      // 若上一轮保存尚未结束，先记录最新快照待其完成后补写，避免丢掉模型精排结果。
      const autoSaveWalk = async (snapshot) => {
        const current = snapshot || walkRef.current
        if (!current || !current.seed || !Array.isArray(current.links) || current.links.length === 0) return
        if (savingRef.current !== '') {
          pendingSaveRef.current = current
          return
        }
        savingRef.current = 'auto'
        try {
          let next = current
          while (next) {
            pendingSaveRef.current = null
            const id = walkSavedId(next.seed && next.seed.ref)
            await walkSavedCall('save', {
              ...(id ? { id } : {}),
              seed: next.seed,
              links: next.links,
              generatedAt: Number(next.generatedAt) || Math.round(Date.now() / 1000),
            }, undefined)
            next = pendingSaveRef.current
          }
        } catch {
          // 自动保存静默失败，不打断阅读流
        }
        savingRef.current = ''
      }

      // 失败原因常驻在页内小条里：无模型给去设置，其余给再试一次，都不弹窗。
      const walkNotice = degradedVisible
        ? h(InsightNote, {
            tone: noticeReason === 'no-model' ? 'warn' : 'error',
            titleKey: noticeKeys[0],
            nextKey: noticeKeys[1],
            actions:
              noticeReason === 'no-model'
                ? [
                    { key: 'walk.action.settings', onClick: () => (props.onOpenSettings ? props.onOpenSettings() : null) },
                    { key: 'walk.action.retry', onClick: shuffle },
                  ]
                : [{ key: 'walk.action.retry', onClick: shuffle }],
          })
        : null

      const loading =
        walkState === 'idle' || walkState === 'loading'
          ? h('p', { className: 'wr-walk-quiet', role: 'status' }, t('walk.state.walking'))
          : null

      const failed =
        walkState === 'failed'
          ? h(
              'div',
              { className: 'wr-empty' },
              h('strong', null, t('walk.failed.title')),
              h('p', { className: 'wr-empty-next' }, t('walk.failed.next')),
              h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: shuffle }, t('walk.failed.retry')),
            )
          : null

      // 空态块常驻 DOM（role=status）：真的没有可走的线索时露出来，有时以 hidden 收起。
      // 常驻而不是条件挂载，读屏软件才能在"有 → 无"时播报，静态渲染也始终能读到这段说明。
      const emptyShown = walkState === 'ready' && Boolean(walk) && walk.empty === true
      const candidateGap = emptyShown && walk.reason === 'no-candidate'
      const empty = h(
        'div',
        { className: 'wr-empty', role: 'status', 'aria-live': 'polite', hidden: !emptyShown },
        h('strong', null, t(candidateGap ? 'walk.empty.candidate.title' : 'walk.empty.title')),
        h('p', { className: 'wr-empty-next' }, t(candidateGap ? 'walk.empty.candidate.next' : 'walk.empty.next')),
        h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: shuffle }, t('walk.action.shuffle')),
      )

      const ready =
        walkState === 'ready' && walk && walk.empty !== true && seed
          ? h(
              'div',
              null,
              effectiveTrail.length > 0
                ? h(
                    'div',
                    { className: 'wr-walk-trail-bar' },
                    h('span', { className: 'wr-walk-trail-label' }, t('walk.trail.label')),
                    h(
                      'nav',
                      { className: 'wr-walk-trail', 'aria-label': t('walk.trail.label') },
                      effectiveTrail.map((step, idx) => {
                        const isCurrent = idx === effectiveTrail.length - 1
                        const title = String((step.seed && step.seed.bookTitle) || step.ref || '')
                        return h(
                          React.Fragment,
                          { key: `crumb-${idx}-${step.ref}` },
                          idx > 0 ? h('span', { className: 'wr-walk-crumb-sep' }, '→') : null,
                          h(
                            'button',
                            {
                              className: 'wr-walk-crumb',
                              type: 'button',
                              'data-current': isCurrent ? 'true' : 'false',
                              onClick: () => jumpToTrailStep(idx),
                            },
                            title,
                            idx > 0 && step.via ? h('span', { className: 'wr-walk-crumb-via' }, `(${step.via})`) : null,
                          ),
                        )
                      }),
                    ),
                    h(
                      'div',
                      { className: 'wr-walk-trail-actions' },
                      h(
                        'button',
                        {
                          className: 'wr-walk-trail-btn',
                          type: 'button',
                          disabled: effectiveTrail.length <= 1,
                          onClick: () => jumpToTrailStep(effectiveTrail.length - 2),
                        },
                        t('walk.trail.back'),
                      ),
                      effectiveTrail.length > 1
                        ? h('button', { className: 'wr-walk-trail-btn', type: 'button', onClick: clearTrail }, t('walk.trail.clear'))
                        : null,
                    ),
                  )
                : null,
              relationFilters.length > 1
                ? h(
                    'div',
                    { className: 'wr-walk-filters' },
                    h(
                      'button',
                      { className: 'wr-chip', type: 'button', 'data-active': relFilter === 'all', onClick: () => { setRelFilter('all'); setHotRef('') } },
                      `${t('walk.filter.all')} ${fmtCount(links.length)}`,
                    ),
                    relationFilters.map(([rel, count]) =>
                      h(
                        'button',
                        { key: rel, className: 'wr-chip', type: 'button', 'data-active': relFilter === rel, onClick: () => { setRelFilter(rel); setHotRef('') } },
                        `${walkRelationText(rel)} ${fmtCount(count)}`,
                      ),
                    ),
                  )
                : null,
              h(
                'div',
                { className: 'wr-walk-stage', ref: stageRef },
                h('svg', { className: 'wr-walk-wires', ref: wireSvgRef, 'aria-hidden': 'true' }),
                h(
                  'div',
                  { className: 'wr-walk-anchor' },
                  h(ClueCard, {
                    key: `seed-${String(seed.ref || '')}`,
                    item: seed,
                    thought: thoughtOf(seed),
                    seed: true,
                    local: localOnly,
                    onOpenBook: props.onOpenBook,
                    onExportCard: props.onExportCard,
                  }),
                ),
                h(
                  'div',
                  { className: 'wr-walk-cards' },
                  visibleLinks.map((link, position) =>
                    h(ClueCard, {
                      key: `${String(link.ref || position)}`,
                      item: link,
                      thought: thoughtOf(link),
                      local: localOnly,
                      visited: visitedRefs.has(String(link.ref || '')) && String(link.ref || '') !== String(seed.ref || ''),
                      hot: hotRef !== '' && hotRef === String(link.ref || ''),
                      dim: hotRef !== '' && hotRef !== String(link.ref || ''),
                      onHover: setHotRef,
                      onPick: pick,
                      onOpenBook: props.onOpenBook,
                      onExportCard: props.onExportCard,
                    }),
                  ),
                  links.length === 0
                    ? h(
                        'div',
                        { className: 'wr-ins-note' },
                        h('div', { className: 'wr-ins-note-body' }, h('strong', null, t('walk.empty.link.title')), h('p', null, t('walk.empty.link.next'))),
                      )
                    : null,
                ),
              ),
            )
          : null

      const stamp = walk && walk.generatedAt ? t('walk.stamp', { time: fmtDateTime(walk.generatedAt) }) : ''

      return h(
        'div',
        { className: 'wr-page', 'data-view': 'walk' },
        h(PageHead, { titleKey: 'nav.walk', countText: graphLinks.length > 0 ? fmtCount(graphLinks.length) : '' }),
        h(
          'div',
          { className: 'wr-walk-bar' },
          h(
            'button',
            { className: 'wr-btn wr-btn-primary', type: 'button', disabled: refreshing, onClick: shuffle },
            t(walk && walk.phase === 'cached' ? 'walk.action.refresh' : 'walk.action.shuffle'),
          ),
          h(
            'button',
            { className: 'wr-btn wr-btn-ghost', type: 'button', 'aria-pressed': showWires ? 'true' : 'false', onClick: () => setShowWires(!showWires) },
            t(showWires ? 'walk.wire.on' : 'walk.wire.off'),
          ),
          effectiveTrail.length > 0
            ? h(
                'button',
                { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: () => setTrailOpen(true) },
                t('walk.trail.pack', { count: fmtCount(effectiveTrail.length) }),
              )
            : null,
          h('span', { className: 'wr-walk-bar-sp' }),
          refreshing ? h('span', { className: 'wr-walk-refining' }, t('walk.state.refining')) : null,
          stamp !== '' ? h('span', { className: 'wr-walk-stamp' }, stamp) : null,
        ),
        receipt !== ''
          ? h('div', { className: 'wr-walk-receipt', role: 'status', 'aria-live': 'polite' }, receipt)
          : h('div', { className: 'wr-walk-receipt', role: 'status', 'aria-live': 'polite', hidden: true }),
        walkNotice,
        loading,
        failed,
        empty,
        ready,
        trailOpen ? h(WalkTrailDrawer, { trail: effectiveTrail, onClose: () => setTrailOpen(false) }) : null,
      )
    }

    // --------------------------------------------------------- 1.5.0 Atlas
    const ATLAS_NARRATIVE_GROUPS = new Set(['文学', '艺术', '历史', '生活'])
    const ATLAS_ANALYTICAL_GROUPS = new Set(['哲学宗教', '社科', '经管理财', '科技'])
    const ATLAS_ARCHETYPES = {
      BRNT: { name: '轻舟漫游者', summary: '跨类广读、节奏轻快，擅长用故事与通识迅速拓展视野。', mbti: 'ENFP / ESFP' },
      BRNE: { name: '长河巡游者', summary: '广泛涉猎叙事与历史，并愿意隔一段时间重新回到旧书里。', mbti: 'INFP / ISFP' },
      BRAT: { name: '跨界侦察兵', summary: '在多个思辨领域快速切换，擅长敏锐捕捉当下的核心议题。', mbti: 'ENTP / ESTP' },
      BRAE: { name: '思想制图师', summary: '跨学科收集框架与视角，用多年时间慢慢拼出自己的认知地图。', mbti: 'INTP / ENTP' },
      BWNT: { name: '即兴注脚家', summary: '读得广、批注勤，常在文学与现实故事里记下当下灵光。', mbti: 'ENFP / ENFJ' },
      BWNE: { name: '时光抄录人', summary: '横跨叙事书海却坚持留声，旧划线会随时间不断生长新意。', mbti: 'INFJ / INFP' },
      BWAT: { name: '锐评拆解者', summary: '一边广泛摄入思辨书目，一边迅速写下自己的反问与拆解。', mbti: 'ENTP / ENTJ' },
      BWAE: { name: '跨界织网者', summary: '既保持广度又勤于输出，习惯把多领域的线索编织成长期笔记。', mbti: 'INTJ / ENTP' },
      DRNT: { name: '沉浸读诗人', summary: '聚焦少数叙事与文学作品，享受完整而安静的当下阅读。', mbti: 'ISFP / INFP' },
      DRNE: { name: '故纸重读者', summary: '偏爱在熟悉的文学与历史里反复驻足，越读越深。', mbti: 'ISFJ / INFJ' },
      DRAT: { name: '专题破壁者', summary: '阶段性锁定一两个硬核议题，集中火力完成系统输入。', mbti: 'ISTP / INTJ' },
      DRAE: { name: '冷峻学者型', summary: '少而精地深挖思辨经典，以长周期持续吸收核心脉络。', mbti: 'INTP / ISTJ' },
      DWNT: { name: '细读批注者', summary: '盯住少数好书逐章留痕，在叙事与情感细节里写下长思考。', mbti: 'INFP / INFJ' },
      DWNE: { name: '守灯手记人', summary: '反复重读少数文学与历史经典，书页间满是跨年的私人对话。', mbti: 'INFJ / ISFJ' },
      DWAT: { name: '锋利解构者', summary: '围绕当前主题死磕重点章节，用密集批注逼出底层机制。', mbti: 'ENTJ / INTJ' },
      DWAE: { name: '批注型考据者', summary: '把少数思辨与厚重经典挖到见底，愿隔几年回头校准旧判断。', mbti: 'INTJ / INFJ' },
    }

    /** Normalized Herfindahl-Hirschman Index: 0 = evenly spread across chapters, 1 = all notes in 1 chapter. */
    function chapterConcentration(counts) {
      const list = Array.isArray(counts) ? counts.map((n) => Number(n) || 0).filter((n) => n > 0) : []
      if (list.length === 0) return 0
      if (list.length === 1) return 1
      const total = list.reduce((sum, n) => sum + n, 0)
      if (total <= 0) return 0
      const hhi = list.reduce((sum, n) => sum + (n / total) ** 2, 0)
      const minHhi = 1 / list.length
      return Math.max(0, Math.min(1, (hhi - minHhi) / (1 - minHhi)))
    }

    function atlasSmoothPath(points) {
      if (!Array.isArray(points) || points.length === 0) return ''
      if (points.length === 1) return `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`
      let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`
      for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i - 1] || points[i]
        const p1 = points[i]
        const p2 = points[i + 1]
        const p3 = points[i + 2] || p2
        const cp1x = p1[0] + (p2[0] - p0[0]) / 6
        const cp1y = p1[1] + (p2[1] - p0[1]) / 6
        const cp2x = p2[0] - (p3[0] - p1[0]) / 6
        const cp2y = p2[1] - (p3[1] - p1[1]) / 6
        d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
      }
      return d
    }

    function bookDepthScore(notesCount, thoughtsCount, finish, concentration, concWeight) {
      const weight = Math.max(0, Math.min(0.6, Number(concWeight) || 0))
      const raw = Math.log1p((Number(notesCount) || 0) + 2 * (Number(thoughtsCount) || 0)) / Math.log1p(65)
      const fin = finish ? 0.12 : 0
      const conc = Math.max(0, Math.min(1, Number(concentration) || 0))
      return Math.min(1.25, raw * (1 - weight * 0.45) + conc * weight + fin)
    }

    function atlasGroupName(book) {
      const g = String((book && book.group) || '').trim()
      if (g !== '') return g
      const cat = String((book && book.category) || '').trim()
      if (cat === '') return '其他'
      const dash = cat.indexOf('-')
      return dash > 0 ? cat.slice(0, dash) : cat
    }

    function atlasYearProgress(ts) {
      const d = new Date(Number(ts) * 1000)
      if (!Number.isFinite(d.getTime())) return 0.5
      const year = d.getFullYear()
      const start = new Date(year, 0, 1).getTime()
      const end = new Date(year + 1, 0, 1).getTime()
      return Math.max(0.04, Math.min(0.96, (d.getTime() - start) / Math.max(1, end - start)))
    }

    function buildAtlasModel(data, concWeight, filterYear) {
      const safe = data && typeof data === 'object' ? data : {}
      const rawBooks = Array.isArray(safe.books) ? safe.books : []
      const rawNotes = Array.isArray(safe.notes) ? safe.notes : []
      const rawThoughts = Array.isArray(safe.thoughts) ? safe.thoughts : []
      const targetYear = Number(filterYear) > 0 ? Math.floor(Number(filterYear)) : 0

      // Collect all available years across the full history before applying any single-year filter.
      const availableYearSet = new Set()
      for (const n of rawNotes) {
        const sec = Number(n && n.createTime) || 0
        if (sec > 0) { const y = new Date(sec * 1000).getFullYear(); if (y >= 2010 && y <= 2100) availableYearSet.add(y) }
      }
      for (const th of rawThoughts) {
        const sec = Number(th && th.createTime) || 0
        if (sec > 0) { const y = new Date(sec * 1000).getFullYear(); if (y >= 2010 && y <= 2100) availableYearSet.add(y) }
      }
      for (const b of rawBooks) {
        const sec = Number((b && (b.readUpdateTime || b.lastNoteTime)) || 0)
        if (sec > 0) { const y = new Date(sec * 1000).getFullYear(); if (y >= 2010 && y <= 2100) availableYearSet.add(y) }
      }
      const availableYears = Array.from(availableYearSet).sort((a, z) => z - a)

      const inTargetYear = (sec) => {
        const n = Number(sec) || 0
        return n > 0 && new Date(n * 1000).getFullYear() === targetYear
      }
      const notes = targetYear > 0 ? rawNotes.filter((n) => n && inTargetYear(n.createTime)) : rawNotes
      const thoughts = targetYear > 0 ? rawThoughts.filter((th) => th && inTargetYear(th.createTime)) : rawThoughts
      let books = rawBooks
      if (targetYear > 0) {
        const activeIds = new Set()
        for (const n of notes) if (n && n.bookId) activeIds.add(String(n.bookId))
        for (const th of thoughts) if (th && th.bookId) activeIds.add(String(th.bookId))
        const everNotedIds = new Set()
        for (const n of rawNotes) if (n && n.bookId) everNotedIds.add(String(n.bookId))
        for (const th of rawThoughts) if (th && th.bookId) everNotedIds.add(String(th.bookId))
        books = rawBooks.filter((b) => {
          const id = String((b && b.bookId) || '')
          if (!id) return false
          if (activeIds.has(id)) return true
          if (!everNotedIds.has(id) && inTargetYear(b.readUpdateTime || b.lastNoteTime)) return true
          return false
        })
      }

      const bookById = new Map()
      for (const b of books) {
        if (b && b.bookId) bookById.set(String(b.bookId), b)
      }

      // Per-book chapter counts + per-book-per-year activity buckets
      const chMap = new Map()
      const bookAllTotals = new Map()
      const bookYearMap = new Map()
      const addActivity = (bookId, ts, kind, chapter) => {
        const id = String(bookId || '')
        if (!id) return
        const sec = Number(ts) || 0
        if (!bookAllTotals.has(id)) bookAllTotals.set(id, { notes: 0, thoughts: 0, minTs: sec || Infinity, maxTs: sec || 0 })
        const tot = bookAllTotals.get(id)
        if (kind === 'thought') tot.thoughts += 1
        else tot.notes += 1
        if (sec > 0) {
          if (sec < tot.minTs) tot.minTs = sec
          if (sec > tot.maxTs) tot.maxTs = sec
        }
        if (kind !== 'thought') {
          const chKey = String(chapter || '').trim() || '未分章'
          if (!chMap.has(id)) chMap.set(id, new Map())
          const inner = chMap.get(id)
          inner.set(chKey, (inner.get(chKey) || 0) + 1)
        }
        if (sec <= 0) return
        const year = new Date(sec * 1000).getFullYear()
        if (year < 2010 || year > 2100) return
        const byKey = `${id}|${year}`
        if (!bookYearMap.has(byKey)) bookYearMap.set(byKey, { bookId: id, year, notes: 0, thoughts: 0, tsList: [] })
        const slot = bookYearMap.get(byKey)
        if (kind === 'thought') slot.thoughts += 1
        else slot.notes += 1
        slot.tsList.push(sec)
      }
      for (const n of notes) if (n) addActivity(n.bookId, n.createTime, 'note', n.chapter)
      for (const th of thoughts) if (th) addActivity(th.bookId, th.createTime, 'thought', th.chapter)

      // Evolution events (exact note/thought year for active books; readUpdateTime fallback for read-only books)
      const events = []
      const revisitYears = new Map()
      for (const slot of bookYearMap.values()) {
        const b = bookById.get(slot.bookId) || { bookId: slot.bookId, title: slot.bookId, author: '', group: '其他', finishReading: 0 }
        const sortedTs = slot.tsList.slice().sort((a, z) => a - z)
        const midTs = sortedTs[Math.floor(sortedTs.length / 2)] || 0
        const group = atlasGroupName(b)
        const chCounts = chMap.has(slot.bookId) ? Array.from(chMap.get(slot.bookId).values()) : []
        events.push({
          bookId: slot.bookId,
          title: String(b.title || slot.bookId),
          author: String(b.author || ''),
          group,
          year: slot.year,
          m: atlasYearProgress(midTs),
          notes: slot.notes,
          thoughts: slot.thoughts,
          hasNotes: true,
          conc: chapterConcentration(chCounts),
        })
        if (!revisitYears.has(slot.bookId)) revisitYears.set(slot.bookId, new Set())
        revisitYears.get(slot.bookId).add(slot.year)
      }
      for (const b of books) {
        const id = String((b && b.bookId) || '')
        if (!id || bookAllTotals.has(id)) continue
        const sec = Number(b.readUpdateTime || b.lastNoteTime) || 0
        if (sec <= 0) continue
        const year = new Date(sec * 1000).getFullYear()
        if (year < 2010 || year > 2100) continue
        events.push({
          bookId: id,
          title: String(b.title || id),
          author: String(b.author || ''),
          group: atlasGroupName(b),
          year,
          m: atlasYearProgress(sec),
          notes: 0,
          thoughts: 0,
          hasNotes: false,
          conc: 0,
        })
      }

      const years = Array.from(new Set(events.map((e) => e.year))).sort((a, z) => a - z)
      const catCounts = new Map()
      for (const e of events) catCounts.set(e.group, (catCounts.get(e.group) || 0) + 1)
      const activeCats = Array.from(catCounts.entries()).sort((a, z) => z[1] - a[1]).map(([k]) => k).slice(0, 8)
      const revisitCounts = new Map()
      for (const [id, set] of revisitYears.entries()) revisitCounts.set(id, set.size)

      // Depth per category
      const depthMap = new Map()
      for (const b of books) {
        const id = String((b && b.bookId) || '')
        if (!id) continue
        const g = atlasGroupName(b)
        const tot = bookAllTotals.get(id) || { notes: Number(b.noteCount) || 0, thoughts: Number(b.reviewCount) || 0, minTs: 0, maxTs: Number(b.readUpdateTime) || 0 }
        const chCounts = chMap.has(id) ? Array.from(chMap.get(id).values()).sort((a, z) => z - a) : []
        const conc = chapterConcentration(chCounts)
        const finish = Number(b.finishReading) === 1 || Number(b.markedStatus) === 1
        const score = bookDepthScore(tot.notes, tot.thoughts, finish, conc, concWeight)
        if (!depthMap.has(g)) depthMap.set(g, [])
        depthMap.get(g).push({
          bookId: id,
          title: String(b.title || id),
          author: String(b.author || ''),
          notes: tot.notes,
          thoughts: tot.thoughts,
          finish,
          chCounts,
          conc,
          score,
          at: tot.maxTs || Number(b.readUpdateTime) || 0,
        })
      }
      const depthCategories = Array.from(depthMap.entries())
        .map(([key, list]) => {
          const sorted = list.slice().sort((a, z) => a.at - z.at)
          const totalNotes = sorted.reduce((s, item) => s + item.notes, 0)
          const totalThoughts = sorted.reduce((s, item) => s + item.thoughts, 0)
          const withMultiCh = sorted.filter((item) => item.chCounts.length >= 2)
          const avgConc = withMultiCh.length > 0 ? withMultiCh.reduce((s, item) => s + item.conc, 0) / withMultiCh.length : -1
          const peak = sorted.reduce((best, item) => (item.score > best.score ? item : best), sorted[0])
          return { key, books: sorted, totalNotes, totalThoughts, avgConc, peak }
        })
        .sort((a, z) => z.books.length - a.books.length || z.totalNotes - a.totalNotes)

      // 4D continuous reading spectrum
      const uniqueBooks = books.length
      const totalNotes = notes.length
      const totalThoughts = thoughts.length
      const sufficient = uniqueBooks >= 8 && totalNotes >= 20
      const groupDist = Array.from(catCounts.values())
      const groupSum = groupDist.reduce((s, v) => s + v, 0) || 1
      const entropy = groupDist.length <= 1
        ? 0
        : -groupDist.reduce((s, v) => { const p = v / groupSum; return s + (p > 0 ? p * Math.log(p) : 0) }, 0) / Math.log(groupDist.length)
      const notesPerBook = uniqueBooks > 0 ? totalNotes / uniqueBooks : 0
      const pctDepth = Math.round(Math.max(10, Math.min(92, (1 - entropy) * 45 + Math.min(1, notesPerBook / 25) * 55)))

      const rwRatio = totalNotes > 0 ? totalThoughts / totalNotes : 0
      const pctWrite = Math.round(Math.max(8, Math.min(94, 15 + Math.min(1, rwRatio / 0.35) * 75)))

      let narCount = 0
      let anaCount = 0
      for (const b of books) {
        const g = atlasGroupName(b)
        const w = 1 + ((bookAllTotals.get(String(b.bookId)) || {}).notes || 0) * 0.1
        if (ATLAS_NARRATIVE_GROUPS.has(g)) narCount += w
        else if (ATLAS_ANALYTICAL_GROUPS.has(g)) anaCount += w
      }
      const pctAnalytical = narCount + anaCount > 0 ? Math.round(Math.max(8, Math.min(92, (anaCount / (narCount + anaCount)) * 100))) : 50

      const multiYearBooks = Array.from(revisitYears.values()).filter((s) => s.size >= 2).length
      const activeBookCount = Math.max(1, revisitYears.size)
      const revisitRate = multiYearBooks / activeBookCount
      let longSpan = 0
      for (const tot of bookAllTotals.values()) {
        if (tot.maxTs > tot.minTs && (tot.maxTs - tot.minTs) >= 30 * 86400) longSpan += 1
      }
      const longRate = longSpan / activeBookCount
      const pctEvergreen = Math.round(Math.max(10, Math.min(92, 18 + Math.min(1, revisitRate / 0.25) * 42 + Math.min(1, longRate / 0.5) * 32)))

      const code = `${pctDepth >= 50 ? 'D' : 'B'}${pctWrite >= 50 ? 'W' : 'R'}${pctAnalytical >= 50 ? 'A' : 'N'}${pctEvergreen >= 50 ? 'E' : 'T'}`
      const archInfo = ATLAS_ARCHETYPES[code] || ATLAS_ARCHETYPES.DWAE
      const topRevisitBook = Array.from(revisitCounts.entries())
        .sort((a, z) => z[1] - a[1])
        .map(([id, cnt]) => ({ title: String((bookById.get(id) || {}).title || id), cnt }))[0]
      const deepestBook = depthCategories
        .map((c) => c.peak)
        .filter(Boolean)
        .sort((a, z) => (z.notes + 2 * z.thoughts) - (a.notes + 2 * a.thoughts))[0]

      const dims = [
        {
          left: ['B', '广度'], right: ['D', '专精'], pctRight: pctDepth,
          formula: `类目分布熵 ${entropy.toFixed(2)}，平均每本划线 ${notesPerBook.toFixed(1)} 条`,
          evidence: `共覆盖 ${activeCats.length} 个大类${deepestBook ? `，批注最深为《${deepestBook.title}》（${deepestBook.notes} 划线 / ${deepestBook.thoughts} 想法）` : ''}。`,
        },
        {
          left: ['R', '输入'], right: ['W', '输出'], pctRight: pctWrite,
          formula: `想法 / 划线比 = ${totalThoughts} / ${totalNotes} = ${(rwRatio * 100).toFixed(1)}%`,
          evidence: `累计写下 ${totalThoughts} 条个人想法，与 ${totalNotes} 条划线对照。`,
        },
        {
          left: ['N', '叙事'], right: ['A', '思辨'], pctRight: pctAnalytical,
          formula: `思辨类（哲学/社科/经管/科技）权重占比 ${pctAnalytical}%`,
          evidence: `叙事类（文学/艺术/历史/生活）占比 ${100 - pctAnalytical}%。`,
        },
        {
          left: ['T', '当下'], right: ['E', '长线'], pctRight: pctEvergreen,
          formula: `跨年回访书籍 ${multiYearBooks} 本（${(revisitRate * 100).toFixed(1)}%），跨度≥30天 ${longSpan} 本`,
          evidence: topRevisitBook && topRevisitBook.cnt > 1 ? `跨年出现最多：《${topRevisitBook.title}》（${topRevisitBook.cnt} 个年份）。` : '目前以单年度集中阅读为主。',
        },
      ]

      // Cross-category jumps count across all years
      let totalJumps = 0
      for (const yr of years) {
        const list = events.filter((e) => e.hasNotes && e.year === yr).sort((a, z) => a.m - z.m)
        for (let i = 1; i < list.length; i += 1) if (list[i].group !== list[i - 1].group) totalJumps += 1
      }
      const finishCount = books.filter((b) => Number(b.finishReading) === 1 || Number(b.markedStatus) === 1).length
      const finishRate = uniqueBooks > 0 ? Math.round((finishCount / uniqueBooks) * 100) : 0
      const realCats = depthCategories.filter((c) => c.key !== '其他')
      const rankedCats = realCats.length > 0 ? realCats : depthCategories
      const topCat = rankedCats.slice().sort((a, z) => z.totalNotes - a.totalNotes)[0]
      const booksWithNotes = Array.from(bookAllTotals.values()).filter((t) => t.notes > 0).length
      const avgNotesActive = booksWithNotes > 0 ? totalNotes / booksWithNotes : 0
      const spanLabel = targetYear > 0
        ? String(targetYear)
        : years.length >= 2
          ? `${years[0]}–${years[years.length - 1]}`
          : years.length === 1
            ? String(years[0])
            : String(new Date().getFullYear())
      const isSingleYear = targetYear > 0 || years.length <= 1
      const topCatSub = topCat
        ? topCat.avgConc >= 0
          ? `多章集中度 ${Math.round(topCat.avgConc * 100)}%`
          : '章节样本不足'
        : '暂无数据'
      const archiveTabs = [
        { num: '01', bg: '#D94D2B', fg: '#161616', title: '性格代码', val: sufficient ? code : '待定型', sub: sufficient ? `${archInfo.name} · 输出 ${pctWrite}%` : '样本不足' },
        { num: '02', bg: '#BCAEE2', fg: '#1B1A22', title: isSingleYear ? '当年阅读' : '累计阅读', val: `${uniqueBooks} 本`, sub: `跨 ${rankedCats.length} 个大类 · ${spanLabel}` },
        { num: '03', bg: '#C6D1D6', fg: '#1A2024', title: '划线总数', val: `${totalNotes} 条`, sub: booksWithNotes > 0 ? `有划线 ${booksWithNotes} 本 · 均 ${avgNotesActive.toFixed(1)} 条` : '暂无划线' },
        { num: '04', bg: '#181A19', fg: '#F4F4F1', title: '个人想法', val: `${totalThoughts} 条`, sub: `想法 / 划线 ${(rwRatio * 100).toFixed(1)}%` },
        { num: '05', bg: '#4E7B43', fg: '#101A0D', title: '最深类目', val: topCat ? topCat.key : '—', sub: topCatSub },
        { num: '06', bg: '#111312', fg: '#F4F4F1', title: '跨类跳转', val: `${totalJumps} 次`, sub: isSingleYear ? `${spanLabel} 年内切换` : `跨 ${years.length || 1} 个活跃年份` },
        { num: '07', bg: '#5B92D6', fg: '#131D2B', title: '重读锚点', val: topRevisitBook && topRevisitBook.cnt > 1 ? `《${topRevisitBook.title}》` : '—', sub: topRevisitBook && topRevisitBook.cnt > 1 ? `跨越 ${topRevisitBook.cnt} 个年份` : (isSingleYear ? '单年视图不计跨年' : '暂无跨年重读'), isBook: true },
        { num: '08', bg: '#E39045', fg: '#1C140C', title: '最深一本书', val: deepestBook ? `《${deepestBook.title}》` : '—', sub: deepestBook ? `${deepestBook.notes} 划线 · ${deepestBook.thoughts} 想法` : '暂无数据', isBook: true },
        { num: '09', bg: '#F1EEE8', fg: '#1A1C1B', title: '完读率', val: `${finishRate}%`, sub: `${finishCount} / ${uniqueBooks} 本已标记读完` },
      ]

      return {
        years,
        availableYears,
        activeCats,
        events,
        revisitCounts,
        depthCategories,
        rankedCats,
        isSingleYear,
        personality: {
          sufficient,
          sampleBooks: uniqueBooks,
          sampleNotes: totalNotes,
          sampleThoughts: totalThoughts,
          spanYears: years.length,
          code,
          archetype: archInfo.name,
          summary: archInfo.summary,
          mbtiFun: archInfo.mbti,
          dims,
        },
        archiveTabs,
        defaultYearLabel: spanLabel,
      }
    }

    function drawArchivePosterCanvas(opts) {
      const W = 1080
      const H = 1760
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      const yr = String(opts.yearLabel || new Date().getFullYear())
      const isSingleYear = Boolean(opts.isSingleYear)
      const spanYears = Math.max(1, Number(opts.spanYears) || 1)
      const sub = String(opts.subtitle || (isSingleYear ? '年度阅读海报' : '私人阅读海报')).trim() || (isSingleYear ? '年度阅读海报' : '私人阅读海报')
      const chipText = String(opts.chipText || '')
      const summary = String(opts.summary || '')
      const dims = Array.isArray(opts.dims) ? opts.dims : []
      const topCats = Array.isArray(opts.topCats) ? opts.topCats : []
      const tabs = Array.isArray(opts.tabs) ? opts.tabs : []
      const SERIF = '"Source Han Serif SC", "Noto Serif SC", "Songti SC", STSong, SimSun, Georgia, serif'
      const SANS = '"Inter", "Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
      const DISPLAY = '"Inter", "Helvetica Neue", "Segoe UI", "SF Pro Display", sans-serif'
      const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

      const roundRect = (x, y, w, h, r) => {
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath()
          ctx.roundRect(x, y, w, h, r)
          return
        }
        const rad = Array.isArray(r) ? r[0] : r
        ctx.beginPath()
        ctx.moveTo(x + rad, y)
        ctx.lineTo(x + w - rad, y)
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
        ctx.lineTo(x + w, y + h - rad)
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
        ctx.lineTo(x + rad, y + h)
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
        ctx.lineTo(x, y + rad)
        ctx.quadraticCurveTo(x, y, x + rad, y)
        ctx.closePath()
      }
      const fitText = (text, maxW) => {
        const s = String(text || '')
        if (ctx.measureText(s).width <= maxW) return s
        let out = s
        while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1)
        return `${out}…`
      }
      const wrapText = (text, x, y, maxW, lineH, maxLines) => {
        let line = ''
        let cy = y
        let count = 0
        for (const ch of String(text || '')) {
          const test = line + ch
          if (ctx.measureText(test).width > maxW && line !== '') {
            count += 1
            if (count >= maxLines) {
              ctx.fillText(fitText(line, maxW), x, cy)
              return cy + lineH
            }
            ctx.fillText(line, x, cy)
            line = ch
            cy += lineH
          } else {
            line = test
          }
        }
        if (line !== '') {
          ctx.fillText(line, x, cy)
          cy += lineH
        }
        return cy
      }
      const drawAdaptiveCardValue = (text, x, y, maxW, family) => {
        const s = String(text || '')
        for (const size of [42, 34, 28, 24]) {
          ctx.font = `700 ${size}px ${family}`
          if (ctx.measureText(s).width <= maxW) {
            ctx.fillText(s, x, y)
            return
          }
        }
        ctx.font = `700 22px ${family}`
        ctx.fillText(fitText(s, maxW), x, y)
      }

      ctx.fillStyle = '#EFEFED'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = 'rgba(31,41,37,0.14)'
      for (let y = 26; y < H; y += 44) {
        for (let x = 26; x < W; x += 44) ctx.fillRect(x, y, 2, 2)
      }
      ctx.strokeStyle = 'rgba(31,41,37,0.10)'
      ctx.lineWidth = 1.5
      for (let y = 132; y < H; y += 176) {
        for (let x = 132; x < W; x += 176) {
          ctx.beginPath()
          ctx.moveTo(x - 6, y)
          ctx.lineTo(x + 6, y)
          ctx.moveTo(x, y - 6)
          ctx.lineTo(x, y + 6)
          ctx.stroke()
        }
      }

      // Corner emblems (dynamic year count + Line by Line)
      ctx.fillStyle = '#1F2421'
      ctx.strokeStyle = '#1F2421'
      ctx.lineWidth = 2
      ctx.font = `20px ${SERIF}`
      ctx.textAlign = 'center'
      const leftL1 = isSingleYear ? 'A Year' : `${spanYears} Years`
      for (const [cx, cy, l1, l2] of [[96, 86, leftL1, 'of Reading'], [W - 96, 86, 'Line', 'by Line']]) {
        ctx.beginPath(); ctx.arc(cx, cy, 32, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke()
        ctx.beginPath(); ctx.arc(cx, cy - 9, 4, 0, Math.PI * 2); ctx.fill()
        ctx.fillText(l1, cx, cy + 36)
        ctx.fillText(l2, cx, cy + 60)
        ctx.beginPath(); ctx.arc(cx, cy + 116, 32, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke()
        ctx.beginPath(); ctx.arc(cx, cy + 125, 4, 0, Math.PI * 2); ctx.fill()
      }

      // Main title: READING ATLAS
      ctx.fillStyle = '#141615'
      ctx.font = `600 120px ${DISPLAY}`
      ctx.fillText('READING', W / 2, 160)
      ctx.fillText('ATLAS', W / 2, 276)

      // Blue text-selection serif subtitle highlight
      ctx.font = `600 58px ${SERIF}`
      const tw = ctx.measureText(sub).width
      const bx = W / 2 - tw / 2 - 28
      const by = 320
      const bw = tw + 56
      const bh = 84
      ctx.fillStyle = 'rgba(114, 161, 232, 0.34)'
      ctx.fillRect(bx, by, bw, bh)
      ctx.fillStyle = '#2E64C7'
      ctx.fillRect(bx - 3, by - 10, 6, bh + 20)
      ctx.fillRect(bx + bw - 3, by - 10, 6, bh + 20)
      ctx.beginPath(); ctx.arc(bx, by - 14, 10, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(bx + bw, by + bh + 14, 10, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#1A2330'
      ctx.fillText(sub, W / 2, by + 62)

      // 3x3 real-data colored cards (no selection blue border on static export!)
      const gridX = 52
      const gridY = 452
      const cardGap = 20
      const cardW = (W - gridX * 2 - cardGap * 2) / 3
      const cardH = 172
      for (let i = 0; i < 9; i += 1) {
        const item = tabs[i]
        if (!item) continue
        const col = i % 3
        const row = Math.floor(i / 3)
        const cx = gridX + col * (cardW + cardGap)
        const cy = gridY + row * (cardH + cardGap)
        ctx.fillStyle = item.bg
        roundRect(cx, cy, cardW, cardH, 22)
        ctx.fill()
        ctx.fillStyle = item.fg
        ctx.globalAlpha = 0.78
        ctx.textAlign = 'left'
        ctx.font = `600 21px ${MONO}`
        ctx.fillText(fitText(`${item.num} · ${item.title}`, cardW - 40), cx + 20, cy + 44)
        ctx.globalAlpha = 1
        drawAdaptiveCardValue(item.val, cx + 20, cy + 102, cardW - 40, item.isBook ? SERIF : SANS)
        ctx.globalAlpha = 0.80
        ctx.font = `400 19px ${SANS}`
        ctx.fillText(fitText(item.sub, cardW - 40), cx + 20, cy + 142)
        ctx.globalAlpha = 1
      }

      // Frosted-glass rounded pocket (clean bottom — no arrow, no footer pagination!)
      const px = 42
      const py = 1044
      const pw = W - 84
      const ph = 668
      ctx.save()
      roundRect(px, py, pw, ph, 46)
      ctx.clip()
      const gBase = ctx.createLinearGradient(0, py, 0, py + ph)
      gBase.addColorStop(0, '#D7DFEA')
      gBase.addColorStop(0.55, '#DF9E96')
      gBase.addColorStop(1, '#DC5B37')
      ctx.fillStyle = gBase
      ctx.fillRect(px, py, pw, ph)
      for (const [cx, cy, r, c0, c1] of [
        [px + 200, py + 150, 380, 'rgba(62,110,60,0.92)', 'rgba(62,110,60,0)'],
        [px + pw - 190, py + 130, 400, 'rgba(72,130,206,0.90)', 'rgba(72,130,206,0)'],
        [W / 2, py + 270, 360, 'rgba(205,188,232,0.82)', 'rgba(205,188,232,0)'],
      ]) {
        const rad = ctx.createRadialGradient(cx, cy, 20, cx, cy, r)
        rad.addColorStop(0, c0)
        rad.addColorStop(1, c1)
        ctx.fillStyle = rad
        ctx.fillRect(px, py, pw, ph)
      }
      ctx.fillStyle = 'rgba(20, 26, 28, 0.16)'
      ctx.fillRect(px, py, pw, ph)
      ctx.restore()
      ctx.strokeStyle = 'rgba(255,255,255,0.88)'
      ctx.lineWidth = 4
      roundRect(px, py, pw, ph, 46)
      ctx.stroke()

      if (chipText !== '') {
        ctx.font = `600 28px ${SANS}`
        const cw = Math.min(pw - 240, ctx.measureText(chipText).width + 48)
        ctx.fillStyle = 'rgba(255,255,255,0.22)'
        roundRect(px + 48, py + 46, cw, 54, 27)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'
        ctx.lineWidth = 1.5
        ctx.stroke()
        ctx.fillStyle = '#FFFFFF'
        ctx.textAlign = 'left'
        ctx.fillText(fitText(chipText, cw - 40), px + 72, py + 82)
      }
      ctx.fillStyle = '#FFFFFF'
      ctx.textAlign = 'right'
      ctx.font = `600 26px ${SANS}`
      ctx.fillText('数字书房', px + pw - 48, py + 72)
      ctx.font = `500 16px ${MONO}`
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.fillText('DIGITAL STUDY', px + pw - 48, py + 98)

      // Editorial serif summary sentence
      ctx.textAlign = 'left'
      ctx.fillStyle = 'rgba(255,255,255,0.96)'
      ctx.font = `400 29px ${SERIF}`
      const afterSumY = wrapText(summary, px + 50, py + 152, pw - 100, 42, 2)

      // 4D continuous reading spectrum bars
      let barY = Math.max(py + 236, afterSumY + 26)
      const labelW = 148
      const trackX = px + 50 + labelW
      const trackW = pw - 100 - labelW * 2
      dims.forEach((d) => {
        const pctR = Math.max(0, Math.min(100, Number(d.pctRight) || 50))
        const pctL = 100 - pctR
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `600 23px ${MONO}, ${SANS}`
        ctx.textAlign = 'left'
        ctx.fillText(`${d.left[0]} ${d.left[1]} ${pctL}%`, px + 50, barY + 9)
        ctx.textAlign = 'right'
        ctx.fillText(`${pctR}% ${d.right[1]} ${d.right[0]}`, px + pw - 50, barY + 9)
        ctx.fillStyle = 'rgba(255,255,255,0.28)'
        roundRect(trackX, barY - 6, trackW, 13, 6.5)
        ctx.fill()
        ctx.fillStyle = '#FFFFFF'
        if (pctR >= 50) {
          roundRect(trackX + trackW / 2, barY - 6, ((pctR - 50) / 100) * trackW, 13, 6.5)
        } else {
          roundRect(trackX + (pctR / 100) * trackW, barY - 6, ((50 - pctR) / 100) * trackW, 13, 6.5)
        }
        ctx.fill()
        barY += 54
      })

      if (topCats.length > 0) {
        ctx.textAlign = 'left'
        ctx.fillStyle = 'rgba(255,255,255,0.92)'
        ctx.font = `500 24px ${SANS}`
        ctx.fillText(fitText(`常读大类 · ${topCats.join(' · ')}`, pw - 100), px + 50, py + ph - 196)
      }

      ctx.textAlign = 'left'
      ctx.fillStyle = 'rgba(255,255,255,0.90)'
      ctx.font = `600 22px ${MONO}`
      ctx.fillText(isSingleYear ? 'WEREAD · ANNUAL ATLAS' : 'WEREAD · PERSONAL ATLAS', px + 50, py + ph - 142)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = yr.length > 5 ? `700 106px ${DISPLAY}` : `700 148px ${DISPLAY}`
      ctx.fillText(yr, px + 44, py + ph - 30)
      return canvas
    }

    function AtlasEvolution(props) {
      const model = props.model
      const [mode, setMode] = useState('active')
      const [hotYear, setHotYear] = useState(0)
      const [hotBook, setHotBook] = useState('')
      const years = model.years || []
      const cats = model.activeCats || []
      const visible = mode === 'active' ? model.events.filter((e) => e.hasNotes) : model.events

      const W = 980
      const rowH = 82
      const top = 56
      const bottom = 24
      const left = 96
      const right = 36
      const H = Math.max(240, top + bottom + Math.max(1, years.length) * rowH)
      const colW = (W - left - right) / Math.max(1, cats.length)
      const colX = (group) => {
        const idx = cats.indexOf(group)
        return left + ((idx < 0 ? 0 : idx) + 0.5) * colW
      }
      const rowY = (yr, m) => top + Math.max(0, years.indexOf(yr)) * rowH + 14 + m * (rowH - 28)

      const curves = []
      for (const yr of years) {
        const list = visible.filter((e) => e.year === yr).sort((a, z) => a.m - z.m)
        for (let i = 1; i < list.length; i += 1) {
          const a = list[i - 1]
          const b = list[i]
          const x1 = colX(a.group)
          const y1 = rowY(yr, a.m)
          const x2 = colX(b.group)
          const y2 = rowY(yr, b.m)
          const mx = (x1 + x2) / 2
          const my = (y1 + y2) / 2 + (Math.abs(x2 - x1) < 2 ? 0 : -10)
          curves.push({ yr, d: `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}` })
        }
      }

      let inspector = h('span', null, t('atlas.evo.prompt'))
      if (hotBook !== '') {
        const hit = visible.find((e) => e.bookId === hotBook)
        if (hit) {
          const rep = model.revisitCounts.get(hit.bookId) || 1
          const detail = hit.hasNotes
            ? `${hit.notes} / ${hit.thoughts} · ${t('atlas.depth.concPct', { pct: fmtCount(Math.round(hit.conc * 100)) })}${rep > 1 ? ` · ${t('atlas.evo.revisit', { count: fmtCount(rep) })}` : ''}`
            : t('atlas.evo.readOnly')
          inspector = h(
            React.Fragment,
            null,
            h('div', null, h('strong', null, `《${hit.title}》`), ` ${hit.author ? `${hit.author} · ` : ''}${hit.group}`),
            h('div', null, detail),
          )
        }
      } else if (hotYear > 0) {
        const list = visible.filter((e) => e.year === hotYear).sort((a, z) => a.m - z.m)
        let jumps = 0
        for (let i = 1; i < list.length; i += 1) if (list[i].group !== list[i - 1].group) jumps += 1
        const topBook = list.slice().sort((a, z) => (z.notes + 2 * z.thoughts) - (a.notes + 2 * a.thoughts))[0]
        inspector = h(
          React.Fragment,
          null,
          h('div', null, h('strong', null, t('atlas.evo.yearSummary', { year: String(hotYear), books: fmtCount(list.length), jumps: fmtCount(jumps) }))),
          topBook ? h('div', null, t('atlas.evo.yearTop', { title: topBook.title, notes: fmtCount(topBook.notes), thoughts: fmtCount(topBook.thoughts) })) : null,
        )
      }

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-atlas-toolbar' },
          h('span', null, t('atlas.evo.hint')),
          h(
            'div',
            { className: 'wr-atlas-seg', role: 'group' },
            h('button', { type: 'button', 'data-active': mode === 'active' ? 'true' : 'false', onClick: () => setMode('active') }, t('atlas.evo.modeActive')),
            h('button', { type: 'button', 'data-active': mode === 'all' ? 'true' : 'false', onClick: () => setMode('all') }, t('atlas.evo.modeAll')),
          ),
        ),
        h(
          'div',
          { className: 'wr-atlas-panel' },
          h(
            'div',
            { className: 'wr-evo-wrap' },
            h(
              'svg',
              { className: 'wr-evo-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('atlas.title.evolution') },
              years.map((yr, yi) => {
                const y0 = top + yi * rowH
                const count = visible.filter((e) => e.year === yr).length
                return h(
                  'g',
                  {
                    key: `yr-${yr}`,
                    onMouseEnter: () => { setHotBook(''); setHotYear(yr) },
                    onMouseLeave: () => setHotYear(0),
                  },
                  h('rect', { className: 'wr-evo-row-band', 'data-hot': hotYear === yr ? 'true' : 'false', x: left - 8, y: y0 + 2, width: W - left - right + 16, height: rowH - 4, rx: 8 }),
                  h('line', { className: 'wr-evo-grid-line', x1: left, y1: y0, x2: W - right, y2: y0 }),
                  h('text', { className: 'wr-evo-year-label', x: 20, y: y0 + rowH * 0.48 }, String(yr)),
                  h('text', { className: 'wr-evo-year-sub', x: 20, y: y0 + rowH * 0.68 }, `${count}`),
                )
              }),
              h('line', { className: 'wr-evo-grid-line', x1: left, y1: H - bottom, x2: W - right, y2: H - bottom }),
              cats.map((g, ci) => h('text', { key: `cat-${g}`, className: 'wr-evo-col-title', x: left + (ci + 0.5) * colW, y: 30 }, g)),
              curves.map((c, idx) =>
                h('path', {
                  key: `cv-${c.yr}-${idx}`,
                  className: 'wr-evo-curve',
                  'data-hot': hotYear === c.yr ? 'true' : 'false',
                  'data-dim': hotYear > 0 && hotYear !== c.yr ? 'true' : 'false',
                  d: c.d,
                }),
              ),
              visible.map((e, idx) => {
                const x = colX(e.group)
                const y = rowY(e.year, e.m)
                const strength = e.hasNotes ? Math.min(1, Math.log1p(e.notes + 2 * e.thoughts) / Math.log1p(65)) : 0
                const r = e.hasNotes ? 3.5 + strength * 5.2 : 3.6
                const hr = r + (e.hasNotes ? 5 + strength * 4 : 0)
                const hot = (hotBook !== '' && hotBook === e.bookId) || (hotBook === '' && hotYear === e.year)
                const dim = (hotBook !== '' && hotBook !== e.bookId) || (hotBook === '' && hotYear > 0 && hotYear !== e.year)
                return h(
                  'g',
                  {
                    key: `nd-${e.bookId}-${e.year}-${idx}`,
                    className: 'wr-evo-node',
                    'data-hot': hot ? 'true' : 'false',
                    'data-dim': dim ? 'true' : 'false',
                    onMouseEnter: () => { setHotYear(e.year); setHotBook(e.bookId) },
                    onMouseLeave: () => { setHotBook(''); setHotYear(0) },
                    onClick: () => { if (props.onOpenBook) props.onOpenBook(e.bookId, 'notes') },
                  },
                  h('title', null, `《${e.title}》 · ${e.group} · ${e.year}${e.hasNotes ? ` · ${e.notes}/${e.thoughts}` : ''}`),
                  e.hasNotes ? h('circle', { className: 'wr-evo-halo', cx: x.toFixed(1), cy: y.toFixed(1), r: hr.toFixed(1) }) : null,
                  h('circle', { className: 'wr-evo-dot', 'data-hollow': e.hasNotes ? 'false' : 'true', cx: x.toFixed(1), cy: y.toFixed(1), r: r.toFixed(1) }),
                )
              }),
            ),
          ),
          h(
            'div',
            { className: 'wr-evo-legend' },
            h('span', null, h('i', { className: 'wr-evo-ldot', 'data-kind': 'solid' }), t('atlas.evo.legendSolid')),
            h('span', null, h('i', { className: 'wr-evo-ldot', 'data-kind': 'hollow' }), t('atlas.evo.legendHollow')),
            h('span', null, t('atlas.evo.legendCurve')),
          ),
          h('div', { className: 'wr-evo-inspector' }, inspector),
        ),
      )
    }

    function AtlasDepth(props) {
      const model = props.model
      const cats = model.depthCategories || []
      const [activeCat, setActiveCat] = useState(cats[0] ? cats[0].key : '')
      const currentKey = cats.some((c) => c.key === activeCat) ? activeCat : (cats[0] ? cats[0].key : '')
      const current = cats.find((c) => c.key === currentKey) || null
      const top3 = current ? current.books.slice().sort((a, z) => z.score - a.score).slice(0, 3) : []

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'wr-atlas-toolbar' },
          h('span', null, t('atlas.depth.hint')),
          h(
            'label',
            { className: 'wr-depth-slider' },
            t('atlas.depth.weightLabel'),
            h('strong', null, `${Math.round(props.concWeight * 100)}%`),
            h('input', {
              type: 'range',
              min: 0,
              max: 60,
              step: 5,
              value: Math.round(props.concWeight * 100),
              onChange: (event) => props.onChangeWeight(Number(event.target.value) / 100),
            }),
          ),
        ),
        h(
          'div',
          { className: 'wr-depth-grid' },
          cats.map((c) => {
            const n = c.books.length
            const angleStep = n >= 8 ? 0.85 : n >= 5 ? 1.38 : 1.15
            const pts = c.books.map((b, i) => {
              const theta = i * angleStep - Math.PI / 2
              const baseR = 16 + (i / Math.max(1, n)) * 56
              const mod = (b.score - 0.52) * 34
              const r = Math.max(12, Math.min(82, baseR + mod))
              return [100 + Math.cos(theta) * r, 100 + Math.sin(theta) * r]
            })
            const focused = c.avgConc >= 0.42
            return h(
              'button',
              {
                key: c.key,
                type: 'button',
                className: 'wr-depth-card',
                'data-active': currentKey === c.key ? 'true' : 'false',
                onClick: () => setActiveCat(c.key),
              },
              h(
                'svg',
                { viewBox: '0 0 200 200', 'aria-hidden': 'true' },
                h('circle', { className: 'wr-depth-ring', cx: 100, cy: 100, r: 82 }),
                h('path', { className: 'wr-depth-path', d: atlasSmoothPath(pts) }),
                h('circle', { className: 'wr-depth-origin', cx: 100, cy: 100, r: 2.2 }),
                pts.map((p, idx) => {
                  const b = c.books[idx]
                  const isPeak = c.peak && b.bookId === c.peak.bookId
                  return h('circle', {
                    key: b.bookId,
                    className: 'wr-depth-dot',
                    'data-peak': isPeak ? 'true' : 'false',
                    cx: p[0].toFixed(1),
                    cy: p[1].toFixed(1),
                    r: (2.4 + b.score * 3.1).toFixed(1),
                  }, h('title', null, `《${b.title}》 · ${b.notes}/${b.thoughts} · ${Math.round(b.conc * 100)}%`))
                }),
              ),
              h('div', { className: 'wr-depth-cat' }, c.key),
              h('div', { className: 'wr-depth-stats' }, `${n} · ${c.totalNotes} / ${c.totalThoughts}`),
              h(
                'div',
                { className: 'wr-depth-badge', 'data-focused': focused ? 'true' : 'false' },
                t(focused ? 'atlas.depth.focused' : 'atlas.depth.spread', { pct: fmtCount(Math.round(c.avgConc * 100)) }),
              ),
            )
          }),
        ),
        current
          ? h(
              'div',
              { className: 'wr-depth-detail' },
              h(
                'div',
                { className: 'wr-depth-detail-head' },
                h('h3', null, t('atlas.depth.detailTitle', { cat: current.key, count: fmtCount(top3.length) })),
                h('span', { className: 'wr-muted', style: { fontSize: '10.5px' } }, t('atlas.depth.formula')),
              ),
              h(
                'div',
                { className: 'wr-depth-books' },
                top3.map((b) => {
                  const maxCh = Math.max(1, ...b.chCounts)
                  return h(
                    'div',
                    { key: b.bookId, className: 'wr-depth-book', onClick: () => { if (props.onOpenBook) props.onOpenBook(b.bookId, 'notes') } },
                    h('div', { className: 'wr-depth-book-title' }, `《${b.title}》`),
                    h('div', { className: 'wr-depth-book-meta' }, t('atlas.depth.bookStats', { notes: fmtCount(b.notes), thoughts: fmtCount(b.thoughts), score: fmtCount(Math.round(b.score * 100)) })),
                    b.chCounts.length > 0
                      ? h(
                          'div',
                          { className: 'wr-ch-bars' },
                          b.chCounts.slice(0, 12).map((cnt, ci) =>
                            h('div', { key: ci, className: 'wr-ch-bar', 'data-hot': cnt === maxCh ? 'true' : 'false', style: { height: `${Math.max(12, Math.round((cnt / maxCh) * 100))}%` } }),
                          ),
                        )
                      : h('div', { style: { fontSize: '10.5px', color: 'var(--wr-ink-mute)', padding: '8px 0' } }, t('atlas.depth.noChapters')),
                    h(
                      'div',
                      { className: 'wr-ch-cap' },
                      h('span', null, t('atlas.depth.chapterCount', { count: fmtCount(b.chCounts.length) })),
                      h('span', null, t('atlas.depth.concPct', { pct: fmtCount(Math.round(b.conc * 100)) })),
                    ),
                  )
                }),
              ),
            )
          : null,
      )
    }

    function AtlasPersonality(props) {
      const p = props.model.personality
      const [openIdx, setOpenIdx] = useState(0)

      return h(
        'div',
        null,
        h('div', { className: 'wr-atlas-toolbar' }, h('span', null, t('atlas.pers.hint'))),
        h(
          'div',
          { className: 'wr-pers-hero' },
          h(
            'div',
            null,
            h(
              'div',
              { className: 'wr-pers-code-row' },
              h('div', { className: 'wr-pers-code' }, p.sufficient ? p.code : '----'),
              h('div', { className: 'wr-pers-arch' }, p.sufficient ? p.archetype : t('atlas.pers.insufficient')),
            ),
            h(
              'p',
              { className: 'wr-pers-summary' },
              p.sufficient ? p.summary : t('atlas.pers.insufficientDesc', { books: fmtCount(p.sampleBooks), notes: fmtCount(p.sampleNotes) }),
            ),
            h(
              'div',
              { className: 'wr-pers-meta' },
              h('span', { className: 'wr-pers-pill', 'data-tone': p.sufficient ? 'ok' : '' }, t(p.sufficient ? 'atlas.pers.sufficient' : 'atlas.pers.insufficient')),
              h('span', { className: 'wr-pers-pill' }, `${p.sampleBooks} · ${p.sampleNotes} / ${p.sampleThoughts}`),
              h('span', { className: 'wr-pers-pill' }, t('atlas.pers.localOnly')),
            ),
            props.showMbti && p.sufficient
              ? h('div', { className: 'wr-pers-mbti' }, t('atlas.pers.mbtiNote', { mbti: p.mbtiFun }))
              : null,
          ),
          h(
            'div',
            { className: 'wr-pers-side' },
            h(
              'label',
              { className: 'wr-pers-toggle' },
              h('input', { type: 'checkbox', checked: Boolean(props.showMbti), onChange: (event) => props.onToggleMbti(Boolean(event.target.checked)) }),
              t('atlas.pers.mbtiToggle'),
            ),
            h('button', { className: 'wr-btn', type: 'button', onClick: props.onOpenPoster }, t('atlas.pers.jumpPoster')),
          ),
        ),
        h(
          'div',
          { className: 'wr-spec-list' },
          p.dims.map((d, idx) => {
            const rightWin = d.pctRight >= 50
            const pctL = 100 - d.pctRight
            const fillStyle = rightWin ? { left: '50%', width: `${d.pctRight - 50}%` } : { left: `${d.pctRight}%`, width: `${50 - d.pctRight}%` }
            const isOpen = openIdx === idx
            return h(
              'div',
              { key: d.left[0] + d.right[0], className: 'wr-spec-card', onClick: () => setOpenIdx(isOpen ? -1 : idx) },
              h(
                'div',
                { className: 'wr-spec-top' },
                h('div', { className: 'wr-spec-pole', 'data-win': !rightWin ? 'true' : 'false' }, h('code', null, d.left[0]), d.left[1], ` ${pctL}%`),
                h('div', { className: 'wr-spec-pole', 'data-win': rightWin ? 'true' : 'false' }, `${d.pctRight}% `, d.right[1], h('code', null, d.right[0])),
              ),
              h('div', { className: 'wr-spec-track' }, h('div', { className: 'wr-spec-mid' }), h('div', { className: 'wr-spec-fill', style: fillStyle })),
              isOpen
                ? h(
                    'div',
                    { className: 'wr-spec-ev' },
                    h('div', null, h('strong', null, t('atlas.pers.formula')), d.formula),
                    h('div', { style: { marginTop: '4px' } }, h('strong', null, t('atlas.pers.evidence')), d.evidence),
                  )
                : null,
              h('div', { className: 'wr-spec-hint' }, t('atlas.pers.expandHint')),
            )
          }),
        ),
      )
    }

    function AtlasPosterModal(props) {
      const fullModel = props.model
      const sourceData = props.data || null
      const concWeight = Number.isFinite(Number(props.concWeight)) ? Number(props.concWeight) : 0.35
      const [activeIdx, setActiveIdx] = useState(0)
      const [selectedYear, setSelectedYear] = useState(0)
      const [subtitle, setSubtitle] = useState(t('atlas.poster.defaultSub'))
      const [withMbti, setWithMbti] = useState(Boolean(props.showMbti))
      const [status, setStatus] = useState('')
      const model = useMemo(
        () => (sourceData && selectedYear > 0 ? buildAtlasModel(sourceData, concWeight, selectedYear) : fullModel),
        [sourceData, selectedYear, concWeight, fullModel],
      )
      const tabs = model.archiveTabs || []
      const availableYears = (fullModel && Array.isArray(fullModel.availableYears) ? fullModel.availableYears : model.years) || []
      const curTab = tabs[activeIdx] || tabs[0] || { num: '01', title: '', val: '—', sub: '' }
      const p = model.personality
      const rankedCats = model.rankedCats || (model.depthCategories || []).filter((c) => c.key !== '其他')
      const topCats = rankedCats.slice(0, 3).map((c) => `${c.key} (${c.books.length})`)
      const summaryText = p.sufficient ? p.summary : t('atlas.pers.insufficientDesc', { books: fmtCount(p.sampleBooks), notes: fmtCount(p.sampleNotes) })
      const chipText = p.sufficient ? (withMbti ? `${p.code} · ${p.archetype} · ${p.mbtiFun}` : `${p.code} · ${p.archetype}`) : ''
      const yearLabel = model.defaultYearLabel || String(new Date().getFullYear())
      const isSingleYear = Boolean(model.isSingleYear)
      const leftEmblemL1 = isSingleYear ? 'A Year' : `${Math.max(1, p.spanYears || 1)} Years`
      const displaySub = subtitle || t(isSingleYear ? 'atlas.poster.annualSub' : 'atlas.poster.defaultSub')

      useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape' && props.onClose) props.onClose() }
        if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', onKey)
        return () => { if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keydown', onKey) }
      }, [props.onClose])

      const onSelectYear = (nextVal) => {
        const yr = Number(nextVal) || 0
        const prevDefault = selectedYear > 0 ? t('atlas.poster.annualSub') : t('atlas.poster.defaultSub')
        setSelectedYear(yr)
        if (subtitle === '' || subtitle === prevDefault) {
          setSubtitle(t(yr > 0 ? 'atlas.poster.annualSub' : 'atlas.poster.defaultSub'))
        }
      }

      const onDownload = () => {
        try {
          const canvas = drawArchivePosterCanvas({
            yearLabel,
            isSingleYear,
            spanYears: p.spanYears || 1,
            subtitle: displaySub,
            chipText,
            summary: summaryText,
            dims: p.dims || [],
            topCats,
            tabs,
          })
          const file = `weread-atlas-${yearLabel.replace(/[^0-9A-Za-z_-]/g, '') || 'all'}.png`
          canvas.toBlob((blob) => {
            if (!blob) { setStatus(t('atlas.poster.failed')); return }
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = file
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 1200)
            setStatus(t('atlas.poster.done', { file }))
          }, 'image/png')
        } catch {
          setStatus(t('atlas.poster.failed'))
        }
      }

      return h(
        'div',
        { className: 'wr-modal-mask', onMouseDown: (event) => { if (event.target === event.currentTarget && props.onClose) props.onClose() } },
        h(
          'div',
          { className: 'wr-poster-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('atlas.poster.title') },
          h(
            'div',
            { className: 'wr-poster-head' },
            h('h3', null, t('atlas.poster.title')),
            h('button', { className: 'wr-quote-close', type: 'button', 'aria-label': t('export.close'), title: t('export.close'), onClick: props.onClose }, '×'),
          ),
          h(
            'div',
            { className: 'wr-poster-body' },
            h(
              'div',
              { className: 'wr-archive-poster' },
              h(
                'div',
                { className: 'wr-ap-top' },
                h('div', { className: 'wr-ap-emblem' }, h('svg', { viewBox: '0 0 36 16' }, h('path', { d: 'M4,13 A14,14 0 0,1 32,13', fill: 'none', stroke: '#1F2421', strokeWidth: 1 }), h('circle', { cx: 18, cy: 10, r: 1.8, fill: '#1F2421' })), leftEmblemL1, h('br'), 'of Reading'),
                h('div', { className: 'wr-ap-title' }, 'READING', h('br'), 'ATLAS'),
                h('div', { className: 'wr-ap-emblem' }, h('svg', { viewBox: '0 0 36 16', style: { transform: 'rotate(180deg)' } }, h('path', { d: 'M4,13 A14,14 0 0,1 32,13', fill: 'none', stroke: '#1F2421', strokeWidth: 1 }), h('circle', { cx: 18, cy: 10, r: 1.8, fill: '#1F2421' })), 'Line', h('br'), 'by Line'),
              ),
              h(
                'div',
                { className: 'wr-ap-sel-wrap' },
                h('div', { className: 'wr-ap-sel' }, h('i', { 'data-p': 'tl' }), displaySub, h('i', { 'data-p': 'br' })),
              ),
              h(
                'div',
                { className: 'wr-ap-cards' },
                tabs.map((item, idx) =>
                  h(
                    'button',
                    {
                      key: item.num,
                      type: 'button',
                      className: 'wr-ap-card',
                      style: { background: item.bg, color: item.fg },
                      onClick: () => setActiveIdx(idx),
                    },
                    h('span', { className: 'wr-ap-card-num' }, `${item.num} · ${item.title}`),
                    h('span', { className: 'wr-ap-card-val', 'data-book': item.isBook ? 'true' : 'false' }, item.val),
                    h('span', { className: 'wr-ap-card-sub' }, item.sub),
                  ),
                ),
              ),
              h(
                'div',
                { className: 'wr-ap-pocket' },
                h('div', { className: 'wr-ap-bleed' }),
                h(
                  'div',
                  { className: 'wr-ap-ptop' },
                  chipText !== '' ? h('span', { className: 'wr-ap-chip' }, chipText) : h('span'),
                  h('span', { style: { textAlign: 'right', lineHeight: 1.2 } }, '数字书房', h('br'), h('span', { style: { fontSize: '6px', opacity: 0.8, letterSpacing: '0.1em' } }, 'DIGITAL STUDY')),
                ),
                h('div', { className: 'wr-ap-sum' }, summaryText),
                h(
                  'div',
                  { className: 'wr-ap-bars' },
                  (p.dims || []).map((d) => {
                    const pctR = Math.max(0, Math.min(100, Number(d.pctRight) || 50))
                    const fillStyle = pctR >= 50 ? { left: '50%', width: `${pctR - 50}%` } : { left: `${pctR}%`, width: `${50 - pctR}%` }
                    return h(
                      'div',
                      { key: d.left[0] + d.right[0], className: 'wr-ap-brow' },
                      h('span', null, `${d.left[0]}${d.left[1]} ${100 - pctR}%`),
                      h('div', { className: 'wr-ap-btrack' }, h('div', { className: 'wr-ap-bfill', style: fillStyle })),
                      h('span', null, `${pctR}% ${d.right[1]}${d.right[0]}`),
                    )
                  }),
                ),
                topCats.length > 0 ? h('div', { className: 'wr-ap-topcats' }, `常读大类 · ${topCats.join(' · ')}`) : null,
                h(
                  'div',
                  null,
                  h('div', { className: 'wr-ap-kicker' }, isSingleYear ? 'WEREAD · ANNUAL ATLAS' : 'WEREAD · PERSONAL ATLAS'),
                  h('div', { className: 'wr-ap-year', 'data-long': yearLabel.length > 5 ? 'true' : 'false' }, yearLabel),
                ),
              ),
            ),
            h(
              'div',
              { className: 'wr-poster-side' },
              h(
                'div',
                { className: 'wr-poster-card' },
                h('h4', null, t('atlas.poster.yearLabel')),
                h(
                  'select',
                  { className: 'wr-select', style: { width: '100%' }, value: String(selectedYear), onChange: (event) => onSelectYear(event.target.value) },
                  h('option', { value: '0' }, t('atlas.poster.allYears', { span: fullModel.defaultYearLabel || yearLabel })),
                  availableYears.map((yr) => h('option', { key: yr, value: String(yr) }, `${yr}`)),
                ),
                h('h4', { style: { marginTop: '10px' } }, t('atlas.poster.subLabel')),
                h('input', { className: 'wr-input', value: subtitle, maxLength: 12, onChange: (event) => setSubtitle(event.target.value) }),
                h(
                  'label',
                  { className: 'wr-pers-toggle', style: { marginTop: '10px' } },
                  h('input', { type: 'checkbox', checked: withMbti, onChange: (event) => setWithMbti(Boolean(event.target.checked)) }),
                  t('atlas.poster.mbtiOpt'),
                ),
              ),
              h(
                'div',
                { className: 'wr-poster-card' },
                h('h4', null, t('atlas.poster.tabPreview')),
                h(
                  'div',
                  { className: 'wr-poster-tabcard' },
                  h('span', null, `Archive ${curTab.num} · ${curTab.title}`),
                  h('strong', null, curTab.val),
                  h('span', null, curTab.sub),
                ),
              ),
              h(
                'div',
                { className: 'wr-poster-card' },
                h('p', null, t('atlas.poster.desc')),
                h('button', { className: 'wr-btn wr-btn-primary', type: 'button', style: { width: '100%', marginTop: '12px' }, onClick: onDownload }, t('atlas.poster.download')),
                status !== '' ? h('div', { style: { marginTop: '6px', fontSize: '11px', color: 'var(--wr-moss)' } }, status) : null,
              ),
            ),
          ),
        ),
      )
    }

    function AtlasView(props) {
      const data = props.data || INSIGHT_EMPTY_DATA
      const [subTab, setSubTab] = useState('evolution')
      const [concWeight, setConcWeight] = useState(0.35)
      const [showMbti, setShowMbti] = useState(false)
      const [posterOpen, setPosterOpen] = useState(false)
      const model = useMemo(() => buildAtlasModel(data, concWeight), [data, concWeight])
      const hasData = (Array.isArray(data.books) && data.books.length > 0) || (Array.isArray(data.notes) && data.notes.length > 0)
      const titleKey = subTab === 'depth' ? 'atlas.title.depth' : subTab === 'personality' ? 'atlas.title.personality' : 'atlas.title.evolution'
      const titleEn = subTab === 'depth' ? 'DEPTH' : subTab === 'personality' ? 'SPECTRUM' : 'EVOLUTION'

      return h(
        'div',
        { className: 'wr-page', 'data-view': 'atlas' },
        h(
          'div',
          { className: 'wr-atlas-head' },
          h(
            'div',
            null,
            h('div', { className: 'wr-atlas-kicker' }, t('atlas.kicker', { books: fmtCount(model.personality.sampleBooks), notes: fmtCount(model.personality.sampleNotes), thoughts: fmtCount(model.personality.sampleThoughts) })),
            h('h1', { className: 'wr-atlas-title' }, t(titleKey), h('span', null, titleEn)),
          ),
          hasData
            ? h('button', { className: 'wr-btn wr-btn-primary', type: 'button', onClick: () => setPosterOpen(true) }, t('atlas.exportPoster'))
            : null,
        ),
        !hasData
          ? h(
              'div',
              { className: 'wr-empty', role: 'status' },
              h('strong', null, t('atlas.empty.title')),
              h('p', { className: 'wr-empty-next' }, t('atlas.empty.next')),
            )
          : h(
              React.Fragment,
              null,
              h(
                'div',
                { className: 'wr-atlas-subtabs', role: 'tablist' },
                h('button', { type: 'button', className: 'wr-atlas-subtab', 'data-active': subTab === 'evolution' ? 'true' : 'false', onClick: () => setSubTab('evolution') }, t('atlas.sub.evolution')),
                h('button', { type: 'button', className: 'wr-atlas-subtab', 'data-active': subTab === 'depth' ? 'true' : 'false', onClick: () => setSubTab('depth') }, t('atlas.sub.depth')),
                h('button', { type: 'button', className: 'wr-atlas-subtab', 'data-active': subTab === 'personality' ? 'true' : 'false', onClick: () => setSubTab('personality') }, t('atlas.sub.personality')),
              ),
              subTab === 'evolution' ? h(AtlasEvolution, { model, onOpenBook: props.onOpenBook }) : null,
              subTab === 'depth' ? h(AtlasDepth, { model, concWeight, onChangeWeight: setConcWeight, onOpenBook: props.onOpenBook }) : null,
              subTab === 'personality' ? h(AtlasPersonality, { model, showMbti, onToggleMbti: setShowMbti, onOpenPoster: () => setPosterOpen(true) }) : null,
            ),
        posterOpen ? h(AtlasPosterModal, { model, data, concWeight, showMbti, onClose: () => setPosterOpen(false) }) : null,
      )
    }

    // craft.json is not a place in the product any more: it is an archive the
    // reader may look at and take away. Nothing here writes.
    const ARCHIVE_GROUPS = [
      ['works', 'craftArchive.works', (item) => String(item.title || '')],
      ['responses', 'craftArchive.responses', (item) => clip(String(item.text || item.content || item.question || ''), 60)],
      ['materials', 'craftArchive.materials', (item) => clip(String(item.text || ''), 60)],
      ['topics', 'craftArchive.topics', (item) => String(item.title || '')],
    ]
    const archiveTimeOf = (item) => Number(item && (item.updatedAt || item.createdAt || item.adoptedAt)) || 0

    function archiveRows(craft) {
      return ARCHIVE_GROUPS.map(([key, labelKey, label]) => {
        const all = Array.isArray(craft[key]) ? craft[key] : []
        const rows = all.slice().sort((left, right) => archiveTimeOf(right) - archiveTimeOf(left)).slice(0, 3)
        const count = Number(craft.counts && craft.counts[key]) || all.length
        return { key, labelKey, count, rows: rows.map((item) => ({ id: String(item.id || ''), text: label(item) || t('craftArchive.untitled') })) }
      })
    }

    function CraftArchive(props) {
      const craft = props.craft || EMPTY_CRAFT
      const groups = archiveRows(craft)
      const failed = props.craftState === 'failed'
      const exportFile = (format) => {
        if (format === 'json') {
          saveBlob('数字书房-历史创作数据.json', JSON.stringify(craft, null, 2), 'application/json')
          return
        }
        const lines = ['# 数字书房 · 历史创作数据（只读）', '', `${t('craftArchive.exportedAt')} ${fmtDateTime(Math.floor(Date.now() / 1000))}`, '']
        for (const group of groups) {
          lines.push(`## ${t(group.labelKey)} · ${group.count}`)
          if (group.rows.length === 0) lines.push('', t('craftArchive.emptyGroup'), '')
          else {
            for (const row of group.rows) lines.push(`- ${row.text}`)
            lines.push('')
          }
        }
        saveBlob('数字书房-历史创作数据.md', lines.join('\n'), 'text/markdown')
      }
      return h(
        'div',
        { className: 'wr-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('craftArchive.title') },
        h(
          'div',
          { className: 'wr-overlay-card wr-archive' },
          h(
            'div',
            { className: 'wr-overlay-head' },
            h('strong', null, t('craftArchive.title')),
            h('span', { className: 'wr-page-hint' }, t('craftArchive.hint')),
            h('button', { className: 'wr-relate-close', type: 'button', 'data-action': 'close', 'aria-label': t('action.dismiss'), onClick: props.onClose }, '×'),
          ),
          h(
            'div',
            { className: 'wr-overlay-body' },
            failed
              ? h('p', { className: 'wr-relate-offline' }, t('craftArchive.failed'))
              : h(
                  'div',
                  { className: 'wr-archive-groups' },
                  groups.map((group) =>
                    h(
                      'div',
                      { className: 'wr-archive-group', key: group.key, 'data-group': group.key },
                      h('div', { className: 'wr-archive-count' }, String(group.count)),
                      h('div', { className: 'wr-archive-label' }, t(group.labelKey)),
                      group.rows.length === 0
                        ? h('p', { className: 'wr-archive-empty' }, t('craftArchive.emptyGroup'))
                        : h(
                            'ul',
                            { className: 'wr-archive-list' },
                            group.rows.map((row) => h('li', { key: `${group.key}:${row.id}` }, row.text)),
                          ),
                    ),
                  ),
                ),
            h('p', { className: 'wr-relate-offline' }, t('craftArchive.readonly')),
          ),
          h(
            'div',
            { className: 'wr-overlay-foot' },
            h('button', { className: 'wr-btn', type: 'button', disabled: failed, onClick: () => exportFile('md') }, t('craftArchive.exportMd')),
            h('button', { className: 'wr-btn', type: 'button', disabled: failed, onClick: () => exportFile('json') }, t('craftArchive.exportJson')),
            h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', onClick: props.onClose }, t('craftArchive.close')),
          ),
        ),
      )
    }

    function SettingsModal(props) {
      const state = props.state || {}
      const [key, setKey] = useState('')
      const [maxBooks, setMaxBooks] = useState(String(state.maxBooks || 60))
      const [notesPerBook, setNotesPerBook] = useState(String(state.notesPerBook || 200))
      const [busy, setBusy] = useState(false)
      const [message, setMessage] = useState('')
      const [dir, setDir] = useState(state.exportDir || '')
      const [dataMessage, setDataMessage] = useState('')
      const [pending, setPending] = useState(null)
      const [busyData, setBusyData] = useState(false)
      const fileRef = useRef(null)

      const saveDir = async () => {
        setBusyData(true)
        setDataMessage('')
        try {
          const next = await apiSetExportDir(dir.trim())
          if (next && next.dir) setDir(next.dir)
          props.onChanged(next)
          setDataMessage(t('settings.dirSaved'))
        } catch (error) {
          setDataMessage(String(error.message || error))
        } finally {
          setBusyData(false)
        }
      }

      const downloadBackup = async () => {
        setBusyData(true)
        setDataMessage('')
        try {
          const payload = await apiBackup()
          const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16)
          saveBlob(`weread-gather-backup-${stamp}.json`, JSON.stringify(payload.bundle, null, 2), 'application/json;charset=utf-8')
          setDataMessage(`${t('settings.backup')} ✓`)
        } catch (error) {
          setDataMessage(String(error.message || error))
        } finally {
          setBusyData(false)
        }
      }

      const pickFile = () => {
        if (fileRef.current) fileRef.current.click()
      }

      /** Ignore the incremental ledger and re-read every book's highlights. */
      const fullRebuild = async () => {
        setBusyData(true)
        setDataMessage('')
        try {
          await apiSync({ full: true })
          setDataMessage(t('settings.fullSyncStarted'))
          if (typeof props.onSyncStarted === 'function') props.onSyncStarted()
        } catch (error) {
          setDataMessage(String(error.message || error))
        } finally {
          setBusyData(false)
        }
      }

      const onFile = async (event) => {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        try {
          const bundle = JSON.parse(await file.text())
          if (!bundle || typeof bundle !== 'object' || !bundle.files) throw new Error(t('export.failed', { error: 'bundle' }))
          setPending(bundle)
          setDataMessage('')
        } catch (error) {
          setPending(null)
          setDataMessage(String(error.message || error))
        }
      }

      const doRestore = async () => {
        if (!pending) return
        setBusyData(true)
        setDataMessage('')
        try {
          const result = await apiRestore(pending)
          setPending(null)
          setDataMessage(t('settings.restored', { files: String((result.restored || []).length) }))
          if (typeof props.onDataChanged === 'function') props.onDataChanged()
        } catch (error) {
          setDataMessage(String(error.message || error))
        } finally {
          setBusyData(false)
        }
      }

      const save = async (patch, closeAfter) => {
        setBusy(true)
        setMessage('')
        try {
          const next = await apiConfig(patch)
          props.onChanged(next)
          if (closeAfter) props.onClose()
          else setMessage(t('settings.saved'))
          return true
        } catch (error) {
          setMessage(String(error.message || error))
          return false
        } finally {
          setBusy(false)
        }
      }

      /**
       * F-28: 配色是「选了就看见」的开关，所以先让父级立刻换根节点属性，再写 config.json。
       * 写盘失败不回滚（否则用户点了没反应），只在下面提示「这次会话有效、下次打开会还原」。
       */
      const applyPalette = async (value) => {
        const name = paletteOf(value)
        if (paletteOf(state.palette) === name) return
        if (typeof props.onPalette === 'function') props.onPalette(name)
        // 五套都是实体配色，没有「空值 = 跟随宿主」这一档，所以总是写回一个具体名字。
        const saved = await save({ palette: name }, false)
        if (!saved) setMessage(t('appearance.sessionOnly'))
      }

      return h(
        'div',
        { className: 'wr-modal-mask', onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose() } },
        h(
          'div',
          { className: 'wr-modal', role: 'dialog', 'aria-modal': 'true', onKeyDown: (event) => { if (event.key === 'Escape') props.onClose() } },
          h('h3', null, t('settings.title')),
          h('p', { className: 'wr-muted' }, state.configured ? t('settings.keyMasked', { key: state.maskedKey }) : t('settings.keyNone')),
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('settings.key')),
            h('input', { className: 'wr-input', type: 'password', placeholder: 'wrk-…', value: key, autoFocus: true, onChange: (event) => setKey(event.target.value) }),
            h('p', { className: 'wr-muted', style: { margin: 0 } }, t('setup.hint')),
          ),
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('settings.maxBooks')),
            h('input', { className: 'wr-input', type: 'number', min: '5', max: '300', value: maxBooks, onChange: (event) => setMaxBooks(event.target.value) }),
            h('p', { className: 'wr-muted', style: { margin: 0 } }, t('settings.maxBooksHint')),
          ),
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('settings.notesPerBook')),
            h('input', { className: 'wr-input', type: 'number', min: '20', max: '2000', value: notesPerBook, onChange: (event) => setNotesPerBook(event.target.value) }),
          ),
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('appearance.title')),
            h(
              'select',
              {
                className: 'wr-input wr-palette-select',
                value: paletteOf(state.palette),
                disabled: busy,
                'aria-label': t('appearance.title'),
                onChange: (event) => void applyPalette(event.target.value),
              },
              PALETTES.map((name) => h('option', { key: name, value: name }, t(PALETTE_KEYS[name]))),
            ),
          ),
          state.dir ? h('p', { className: 'wr-muted', style: { marginTop: '14px', wordBreak: 'break-all' } }, t('settings.dir', { dir: state.dir })) : null,
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('settings.dataTitle')),
            h(
              'div',
              { className: 'wr-flex' },
              h('input', {
                className: 'wr-input',
                style: { flex: '1 1 auto' },
                value: dir,
                placeholder: t('settings.exportDir'),
                onChange: (event) => setDir(event.target.value),
              }),
              h('button', { className: 'wr-btn', type: 'button', disabled: busyData || dir.trim() === '', onClick: () => void saveDir() }, t('settings.dirSave')),
            ),
            h(
              'div',
              { className: 'wr-flex', style: { marginTop: '10px' } },
              h('button', { className: 'wr-btn', type: 'button', disabled: busyData, onClick: () => void downloadBackup() }, t('settings.backup')),
              h('button', { className: 'wr-btn', type: 'button', disabled: busyData, onClick: pickFile }, t('settings.restore')),
              h('button', { className: 'wr-btn', type: 'button', disabled: busyData, onClick: () => void fullRebuild() }, t('settings.fullSync')),
              h('input', { ref: fileRef, type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onChange: (event) => void onFile(event) }),
            ),
            h(
              'div',
              { className: 'wr-flex', style: { marginTop: '12px' } },
              h('button', { className: 'wr-btn', type: 'button', onClick: () => props.onOpenArchive && props.onOpenArchive() }, t('craftArchive.settingsEntry')),
            ),
            pending
              ? h(
                  'div',
                  { className: 'wr-notice', style: { marginTop: '10px' } },
                  h('div', null, t('settings.restoreConfirm')),
                  h(
                    'div',
                    { className: 'wr-flex', style: { marginTop: '8px' } },
                    h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busyData, onClick: () => void doRestore() }, t('settings.restoreYes')),
                    h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busyData, onClick: () => setPending(null) }, t('action.cancel')),
                  ),
                )
              : null,
            dataMessage ? h('p', { className: 'wr-muted', style: { margin: '8px 0 0' } }, dataMessage) : null,
            state.version ? h('p', { className: 'wr-muted', style: { margin: '8px 0 0' } }, t('settings.version', { version: state.version })) : null,
            h(
              'div',
              { className: 'wr-settings-notes' },
              h('p', null, t('settings.dataDirHint')),
              h('p', null, t('settings.exportDirHint')),
              h('p', null, t('settings.dirSaveHint')),
              h('p', null, t('settings.notesPerBookHint')),
              h('p', null, t('settings.backupHint')),
              h('p', null, t('settings.fullSyncHint')),
              h('p', null, t('craftArchive.settingsHint')),
              h('p', null, t('settings.agentToolsHint')),
            ),
          ),
          message ? h('p', { className: 'wr-notice', style: { color: 'var(--dsw-alias-state-error-primary)' } }, message) : null,
          h(
            'div',
            { className: 'wr-modal-foot' },
            h('button', { className: 'wr-btn wr-btn-ghost', type: 'button', disabled: busy, onClick: () => save({ apiKey: '' }, true) }, t('action.clearKey')),
            h('button', { className: 'wr-btn', type: 'button', onClick: props.onClose }, t('action.cancel')),
            h(
              'button',
              {
                className: 'wr-btn wr-btn-primary',
                type: 'button',
                disabled: busy,
                onClick: () => save({ apiKey: key.trim() === '' ? undefined : key.trim(), maxBooks: Number(maxBooks), notesPerBook: Number(notesPerBook) }, true),
              },
              t('action.save'),
            ),
          ),
        ),
      )
    }

    function SetupPanel(props) {
      const state = props.state || {}
      const [key, setKey] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')

      const submit = async () => {
        const value = key.trim()
        if (!/^wrk-/.test(value)) {
          setError(t('setup.badKey'))
          return
        }
        setBusy(true)
        setError('')
        try {
          const next = await apiConfig({ apiKey: value })
          props.onChanged(next)
          await apiSync()
          props.onStarted()
        } catch (issue) {
          setError(String(issue.message || issue))
        } finally {
          setBusy(false)
        }
      }

      return h(
        'div',
        { className: 'wr-setup' },
        h('div', { className: 'wr-card' },
          h('h2', null, t('setup.title')),
          h('p', { style: { marginTop: '8px' } }, t('setup.desc')),
          state.fromEnv ? h('p', { style: { marginTop: '8px' } }, t('setup.onEnv')) : null,
          h(
            'div',
            { className: 'wr-field' },
            h('label', null, t('setup.keyLabel')),
            h('input', { className: 'wr-input', type: 'password', placeholder: t('setup.keyPlaceholder'), value: key, onChange: (event) => setKey(event.target.value), onKeyDown: (event) => { if (event.key === 'Enter') void submit() } }),
            h('p', { className: 'wr-muted', style: { margin: 0 } }, t('setup.hint')),
          ),
          error ? h('p', { className: 'wr-notice', style: { color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
          h(
            'div',
            { className: 'wr-modal-foot' },
            h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: busy, onClick: () => void submit() }, busy ? t('setup.saving') : t('setup.save')),
          ),
        ),
      )
    }

    // ------------------------------------------------------------------- page
    /**
     * Sync feedback line.
     *
     * A running sync stays until it finishes, because it is live progress. A
     * finished one (done or failed) clears itself after a few seconds so the
     * reading area is not permanently occupied, and the × dismisses it right
     * away. Any new sync resets both, so a second run always shows up again.
     */
    function SyncBanner(props) {
      const sync = props && props.sync ? props.sync : null
      const phase = sync && sync.phase ? String(sync.phase) : ''
      const running = Boolean(sync && sync.running)
      const signature = [
        sync && sync.startedAt ? sync.startedAt : '',
        phase,
        sync && sync.message ? sync.message : '',
        sync && sync.error ? sync.error : '',
      ].join('|')
      const [dismissed, setDismissed] = useState(false)
      const [expired, setExpired] = useState(false)

      useEffect(() => {
        setDismissed(false)
        setExpired(false)
      }, [signature])

      useEffect(() => {
        if (!sync || running) return undefined
        if (phase !== 'done' && phase !== 'error') return undefined
        if (typeof setTimeout !== 'function') return undefined
        const timer = setTimeout(() => setExpired(true), AUTO_HIDE_MS)
        return () => clearTimeout(timer)
      }, [signature, running, phase])

      if (!sync) return null
      if (dismissed || expired) return null

      const close = h('button', {
        className: 'wr-banner-close',
        type: 'button',
        'aria-label': t('action.dismiss'),
        title: t('action.dismiss'),
        onClick: () => setDismissed(true),
      }, '×')

      if (running) {
        const total = sync.total || 0
        const done = sync.done || 0
        return h('div', { className: 'wr-banner', 'data-tone': 'run' },
          h('span', { className: 'wr-spinner' }),
          h('span', { className: 'wr-banner-text' }, total > 0 ? t('sync.running', { label: sync.label || '', done, total }) : (sync.label || t('action.syncing'))),
          sync.message ? h('span', { className: 'wr-banner-text wr-muted' }, sync.message) : null,
          close,
        )
      }
      if (phase === 'done' && sync.message) {
        return h('div', { className: 'wr-banner' },
          h('span', { className: 'wr-banner-text' }, t('sync.done', { message: sync.message })),
          close,
        )
      }
      if (phase === 'error' && sync.error) {
        return h('div', { className: 'wr-banner', 'data-tone': 'error' },
          h('span', { className: 'wr-banner-text' }, t('sync.failed', { error: sync.error })),
          close,
        )
      }
      return null
    }

    function StudyPanel() {
      const [state, setState] = useState(null)
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [view, setView] = useState('overview')
      const [activeBookId, setActiveBookId] = useState('')
      const [bookTab, setBookTab] = useState('notes')
      const [query, setQuery] = useState('')
      const [showSettings, setShowSettings] = useState(false)
      // 1.3.0: craft.json is read-only in the interface — the only way in is a
      // panel that lists what is stored and can export it, never edit it.
      const [showArchive, setShowArchive] = useState(false)
      const [booting, setBooting] = useState(true)
      // The writing side loads on its own request: if it fails, READ keeps working.
      const [craft, setCraft] = useState(EMPTY_CRAFT)
      const [craftState, setCraftState] = useState('loading')
      const [craftError, setCraftError] = useState('')
      const [scopeBookId, setScopeBookId] = useState('')
      const [insightsTab, setInsightsTab] = useState('')
      // One excerpt at a time: { kind, record }. The card image dialog is the
      // only consumer, and the record is resolved here so the batch views never
      // need to know about the renderer.
      const [quoteCard, setQuoteCard] = useState(null)
      // The account byline is fetched once and may stay empty; the card falls
      // back to 「本地书友」 instead of failing.
      const [profile, setProfile] = useState(null)
      const mounted = useRef(true)
      const craftRef = useRef(EMPTY_CRAFT)

      useEffect(() => {
        mounted.current = true
        return () => {
          mounted.current = false
        }
      }, [])

      // One request for the byline; a stale or missing account is not an error.
      useEffect(() => {
        let alive = true
        apiQuoteProfile().then((next) => {
          if (alive) setProfile(next)
        })
        return () => {
          alive = false
        }
      }, [])

      const loadData = useCallback(async () => {
        try {
          const payload = await apiData()
          if (mounted.current) setData(payload)
          return payload
        } catch (issue) {
          if (mounted.current) setError(String(issue.message || issue))
          return null
        }
      }, [])

      const refreshState = useCallback(async () => {
        try {
          const next = await apiState()
          if (mounted.current) setState(next)
          return next
        } catch (issue) {
          if (mounted.current) setError(String(issue.message || issue))
          return null
        }
      }, [])

      // The shelf's card/list choice is a preference, not content: it is written to
      // config.json and restored on the next open. A failed write leaves the toggle
      // showing what the user just picked; the next launch simply falls back.
      const saveShelfView = useCallback(async (next) => {
        const mode = next === 'list' ? 'list' : 'card'
        try {
          const payload = await apiConfig({ shelfView: mode })
          if (mounted.current && payload) setState(payload)
        } catch (issue) {
          /* keep the local toggle; the preference just did not persist */
        }
      }, [])

      const loadCraft = useCallback(async () => {
        try {
          const payload = await apiCraft()
          const next = asCraft(payload)
          craftRef.current = next
          if (mounted.current) {
            setCraft(next)
            setCraftState('ready')
            setCraftError('')
          }
          return next
        } catch (issue) {
          if (mounted.current) {
            setCraftState('failed')
            setCraftError(String((issue && issue.message) || issue))
          }
          return null
        }
      }, [])

      /**
       * Every write carries the revision it was based on. A conflict means the
       * file moved under us, so we reload once and let the caller retry rather
       * than overwriting someone else's paragraph.
       */
      const craftWrite = useCallback(
        async (op, payload) => {
          try {
            const result = await apiCraftWrite(op, payload, craftRef.current.revision)
            const next = result && result.craft ? asCraft(result.craft) : await loadCraft()
            if (next) {
              craftRef.current = next
              if (mounted.current) {
                setCraft(next)
                setCraftState('ready')
                setCraftError('')
              }
            }
            return result && result.created ? result.created : null
          } catch (issue) {
            await loadCraft()
            throw issue
          }
        },
        [loadCraft],
      )

      // One lookup table, so a `kind:id` chip can show the first words of the
      // thing it names instead of an opaque id.
      const lookup = useMemo(() => {
        const bag = { note: new Map(), thought: new Map(), response: new Map(), material: new Map() }
        for (const note of (data && data.notes) || []) bag.note.set(String(note.id), note)
        for (const thought of (data && data.thoughts) || []) bag.thought.set(String(thought.id), thought)
        for (const item of craft.responses || []) bag.response.set(String(item.id), item)
        for (const item of craft.materials || []) bag.material.set(String(item.id), item)
        return bag
      }, [data, craft])

      useEffect(() => {
        let cancelled = false
        ;(async () => {
          const next = await refreshState()
          if (cancelled) return
          if (next && next.configured) {
            await loadData()
            await loadCraft()
          }
          if (!cancelled) setBooting(false)
        })()
        return () => {
          cancelled = true
        }
      }, [loadCraft, loadData, refreshState])

      const running = Boolean(state && state.sync && state.sync.running)

      useEffect(() => {
        if (!running) return undefined
        const timer = setInterval(async () => {
          const next = await refreshState()
          if (next && !(next.sync && next.sync.running)) {
            clearInterval(timer)
            await loadData()
          }
        }, 900)
        return () => clearInterval(timer)
      }, [running, loadData, refreshState])

      const startSync = useCallback(async () => {
        try {
          setError('')
          const next = await apiSync()
          if (mounted.current) setState(next)
        } catch (issue) {
          if (mounted.current) setError(String(issue.message || issue))
        }
      }, [])

      const openBook = useCallback((book, tab) => {
        setActiveBookId(book.bookId)
        setBookTab(tab === 'thoughts' ? 'thoughts' : 'notes')
        setView('book')
        setQuery('')
      }, [])

      const books = (data && data.books) || []
      const openBookById = useCallback((bookId, tab) => {
        const found = books.find((book) => book.bookId === bookId)
        if (found) openBook(found, tab)
      }, [books, openBook])
      const activeBook = useMemo(() => books.find((book) => book.bookId === activeBookId) || null, [books, activeBookId])
      const counts = (data && data.counts) || (state && state.counts) || {}
      const synced = Boolean(data && data.updatedAt)

      const navCounts = {
        shelf: Number(counts.books) || 0,
        notes: Number(counts.notes) || 0,
        thoughts: Number(counts.thoughts) || 0,
      }
      const scopeTitle = scopeBookId === '' ? '' : bookTitleOf(scopeBookId, data, craft) || ''
      // F3: every source chip walks back to the asset it names — an excerpt or a
      // thought opens the book it sits in. Kept replies and materials are archive
      // data now (settings → 历史创作数据), so their chips stay inert.
      const sourceFocus = useRef('')
      const openSource = (sourceId) => {
        const hit = craftSourceHit(sourceId, lookup)
        if (!hit) return
        const kind = sourceKind(sourceId)
        sourceFocus.current = sourceRawId(sourceId)
        if (kind !== 'note' && kind !== 'thought') return
        const tab = kind === 'note' ? 'notes' : 'thoughts'
        const bookId = String(hit.bookId || '')
        if (bookId !== '' && books.some((book) => book.bookId === bookId)) {
          openBookById(bookId, tab)
          return
        }
        // The book left the sync window: land on the stream that still holds
        // the excerpt instead of opening a book page with nothing on it.
        setQuery('')
        setView(tab)
      }
      // F2: a work carries no bookIds of its own; the answer comes from its
      // paragraphs' sources, which is also what the reader can verify.
      const bookIdOfSource = (sourceId) => {
        const hit = craftSourceHit(sourceId, lookup)
        return hit && hit.bookId ? String(hit.bookId) : ''
      }

      // One card image per excerpt. The record is resolved here so the list and
      // walk views never need to know how a card is built; the book is looked up
      // from the sync data because an entry may carry only its id.
      const bookMetaOf = (bookId) => {
        const id = String(bookId || '')
        const hit = books.find((book) => String(book.bookId) === id)
        return hit ? { title: String(hit.title || ''), author: String(hit.author || '') } : { title: '', author: '' }
      }
      const thoughtOfChapter = (record) => {
        const chapter = String(record.chapterTitle || '')
        if (chapter === '') return ''
        const pool = data && Array.isArray(data.thoughts) ? data.thoughts : []
        const hit = pool.find((entry) => String(entry.bookId) === String(record.bookId) && String(entry.chapterName || '') === chapter)
        return hit ? String(hit.content || '') : ''
      }
      // Accepts (kind, record) and, defensively, a lone record: a caller that
      // forwards a row's one-argument callback must not make the click a no-op
      // again. The kind is recovered from the record's own shape.
      const openQuoteCard = useCallback((kindOrRecord, maybeRecord) => {
        const named = kindOrRecord === 'note' || kindOrRecord === 'thought' ? kindOrRecord : ''
        const record = maybeRecord || (named === '' && kindOrRecord && typeof kindOrRecord === 'object' ? kindOrRecord : null)
        if (!record) return
        const kind = named !== '' ? named : record.content !== undefined && record.text === undefined ? 'thought' : 'note'
        setQuoteCard({ kind, record })
      }, [])
      // A walk clue asks for an image by id, not by object: look the record up
      // in the same data the walk was built from.
      const openQuoteCardById = useCallback(
        (payload) => {
          const input = payload && typeof payload === 'object' ? payload : {}
          const kind = input.kind === 'thought' ? 'thought' : 'note'
          const pool = kind === 'thought' ? (data && data.thoughts) || [] : (data && data.notes) || []
          const hit = pool.find((entry) => String(entry.id) === String(input.recordId || ''))
          if (hit) setQuoteCard({ kind, record: hit })
        },
        [data],
      )
      const quoteModel = useMemo(() => {
        if (!quoteCard) return null
        const record = quoteCard.record
        const meta = bookMetaOf(record.bookId)
        return quoteCardModel({
          kind: quoteCard.kind,
          record,
          bookTitle: record.bookTitle || meta.title,
          author: record.author || meta.author,
          thoughtText: quoteCard.kind === 'note' ? thoughtOfChapter(record) : '',
          // `/user` gives the nickname and the host hands the picture over as a
          // data URL (it fetched the bytes itself). Missing ones fall back to
          // 「本地书友」 and the initial circle, never to an invented name.
          user: profile && (profile.nickname !== '' || profile.avatar !== '') ? { nickname: profile.nickname, avatar: profile.avatar } : null,
        })
      }, [quoteCard, data, profile])
      // 1.3.0: the four craft pages left the interface. The data stays on disk and
      // is readable through 设置 → 历史创作数据（只读）; nothing here can edit it.

      // 1.3.1: 标题下不再写统计副标题；搜索框并入导航行，站在「随机漫步」右侧。
      const head = h(
        'div',
        { className: 'wr-head' },
        h('div', { className: 'wr-brand' },
          h('div', { className: 'wr-brand-title' }, t('page.title')),
        ),
        h(
          'div',
          { className: 'wr-head-right' },
          h(TopNav, {
            view: query.trim() !== '' ? 'overview' : view === 'book' ? 'shelf' : view,
            counts: navCounts,
            onPick: (id) => {
              setQuery('')
              setActiveBookId('')
              setScopeBookId('')
              setInsightsTab('')
              setView(id)
            },
          }),
          h(
            'div',
            { className: 'wr-head-search' },
            h('div', { className: 'wr-search' },
              h('input', {
                placeholder: t('action.searchGlobal'),
                value: query,
                'aria-label': t('action.search'),
                onChange: (event) => setQuery(event.target.value),
              }),
              query === '' ? null : h('button', { className: 'wr-search-clear', type: 'button', 'aria-label': t('action.cancel'), onClick: () => setQuery('') }, '×'),
            ),
          ),
          h('button', { className: 'wr-btn wr-btn-primary', type: 'button', disabled: running || !state || !state.configured, onClick: () => void startSync() },
            running ? h('span', { className: 'wr-spinner' }) : null,
            running ? t('action.syncing') : t('action.sync'),
          ),
          h('button', { className: 'wr-btn', type: 'button', 'aria-label': t('action.settings'), onClick: () => setShowSettings(true) }, '⚙'),
        ),
      )

      const syncBanner = h(SyncBanner, { sync: state && state.sync })

      let body = null
      if (booting) {
        body = h('div', { className: 'wr-empty' }, h('span', { className: 'wr-spinner' }), h('div', { style: { marginTop: '10px' } }, t('state.loading')))
      } else if (state && !state.configured) {
        body = h(SetupPanel, {
          state,
          onChanged: (next) => setState(next),
          onStarted: () => { void refreshState() },
        })
      } else if (query.trim() !== '') {
        body = h(SearchResults, { data: data || {}, query, onQuote: openQuoteCard, onOpenBook: openBook })
      } else if (view === 'book' && activeBook) {
        body = h(BookView, {
          key: `${activeBook.bookId}:${bookTab}`,
          data: data || {},
          book: activeBook,
          initialTab: bookTab,
          focusId: sourceFocus.current,
          craft,
          craftState,
          onWrite: craftWrite,
          onOpenSource: openSource,
          onQuote: openQuoteCard,
          onBack: () => { setView('shelf'); setActiveBookId('') },
        })
      } else if (view === 'shelf') {
        body = h(ShelfView, {
          data: data || {},
          shelfView: state && state.shelfView,
          onShelfView: saveShelfView,
          onOpenBook: openBook,
        })
      } else if (view === 'notes') {
        body = h(StreamView, { data: data || {}, kind: 'note', onQuote: openQuoteCard, onOpenBook: openBookById })
      } else if (view === 'thoughts') {
        body = h(StreamView, { data: data || {}, kind: 'thought', onQuote: openQuoteCard, onOpenBook: openBookById })
      } else if (view === 'insights') {
        // t24：以宿主 /state.modelRoute.available 为准（它会回退到模型目录），
        // 旧 modelAvailable 只作兜底，避免老宿主上把"有模型"读成"没模型"。
        const modelRoute = state && state.modelRoute ? state.modelRoute : null
        const modelReady =
          modelRoute && typeof modelRoute.available === 'boolean'
            ? modelRoute.available
            : state && typeof state.modelAvailable === 'boolean'
              ? state.modelAvailable
              : undefined
        body = h(InsightsView, {
          data: data || {},
          initialTab: insightsTab,
          modelAvailable: modelReady,
          onOpenBook: openBookById,
          onOpenSettings: () => setShowSettings(true),
        })
      } else if (view === 'walk') {
        body = h(WalkView, { data: data || {}, onExportCard: openQuoteCardById, onOpenBook: openBookById, onOpenSettings: () => setShowSettings(true) })
      } else if (view === 'atlas') {
        body = h(AtlasView, { data: data || {}, onOpenBook: openBookById })
      } else {
        body = h(Overview, {
          data: data || {},
          insightCount: state && state.insights ? Number(state.insights.total) || 0 : 0,
          onGoInsights: (tab) => {
            setQuery('')
            setInsightsTab(tab === 'mine' ? 'mine' : '')
            setView('insights')
          },
          onGoWalk: () => { setQuery(''); setView('walk') },
          onGoNotes: () => { setQuery(''); setView('notes') },
        })
      }

      // Each room gets its own paper tint, and the tint follows the tab you are
      // standing in — a book's thought tab keeps the thought-room warmth.
      const room = query.trim() !== ''
        ? 'search'
        : view === 'book'
          ? (bookTab === 'thoughts' ? 'thoughts' : 'notes')
          : view

      return h(
        'div',
        Object.assign(
          { className: 'wr-root', 'data-view': room, 'data-dsh-weread-gather': '' },
          // F-28: one attribute is the whole switch — every colour below reads var(--wr-*).
          paletteAttr(state && state.palette),
        ),
        h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
        head,
        h(
          'div',
          { className: 'wr-body' },
          h(
            'div',
            { className: 'wr-body-inner' },
            syncBanner,
            error ? h('div', { className: 'wr-banner', 'data-tone': 'error' }, h('span', null, t('error.prefix') + error)) : null,
            data && data.warnings && data.warnings.length > 0 && synced
              ? h('div', { className: 'wr-banner' }, h('span', null, `部分数据同步失败：${data.warnings.slice(0, 2).join('；')}`))
              : null,
            body,
            // One clock only: what the page shows is the reading data, so the
            // footer stamps that refresh and nothing else.
            synced
              ? h('p', { className: 'wr-notice', style: { marginTop: '22px' } }, t('synced.at', { time: fmtDateTime(data.updatedAt) }))
              : null,
          ),
        ),
        showSettings
          ? h(SettingsModal, {
              state: state || {},
              onClose: () => setShowSettings(false),
              onChanged: (next) => {
      setState(next)
      void loadData()
    },
              onDataChanged: () => { void loadData(); void refreshState() },
              onSyncStarted: () => { void refreshState() },
              onOpenArchive: () => {
                setShowSettings(false)
                setShowArchive(true)
              },
            })
          : null,
        showArchive
          ? h(CraftArchive, {
              craft,
              craftState,
              onClose: () => setShowArchive(false),
            })
          : null,
        // Sits last so it stacks above every other surface, including settings.
        quoteModel
          ? h(QuoteImagePanel, {
              model: quoteModel,
              onClose: () => setQuoteCard(null),
            })
          : null,
      )
    }

    function PanelIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 20
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block' },
        },
        h('path', { d: 'M3.2 19.4h17.6' }),
        h('path', { d: 'M4.6 19.4V6.2c0-.5.4-.9.9-.9h2.4c.5 0 .9.4.9.9v13.2' }),
        h('path', { d: 'M8.8 19.4V9.6c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v9.8' }),
        h('path', { d: 'M12.8 19.4V7.6l3-.9c.5-.1 1 .2 1.1.7l2.6 11.2' }),
        h('path', { d: 'M6.9 8.6h1.2M10.6 11.6h1.1M15.3 9h.9' }),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'weread-gather: dictionaries')
        } catch {
          // A deployment without the locale service still renders with the fallback copy.
        }
        try {
          translate = ctx.locale.bind(NS)
        } catch {
          translate = null
        }

        const disposers = []
        try {
          disposers.push(
            ctx.slots.inject('sidebar.panellist', () =>
              ctx.slots.register(
                { name: 'sidebar.panellist', id: PANEL_ID, order: 26, label: () => t('entry.label') },
                PanelIcon,
              ),
            ),
          )
        } catch (error) {
          console.warn('[weread-gather] sidebar entry not mounted', error)
        }
        try {
          disposers.push(
            ctx.slots.inject('main', () =>
              ctx.slots.register({ name: 'main', key: PANEL_ID }, StudyPanel),
            ),
          )
        } catch (error) {
          console.warn('[weread-gather] main panel not mounted', error)
        }
        ctx.effect(() => () => {
          for (const dispose of disposers.splice(0)) {
            try {
              dispose()
            } catch {
              // The seat owner already collapsed.
            }
          }
        }, 'weread-gather: panel seats')
      },
      // Test-only handles: the render smoke test mounts these directly, because
      // the export panel normally only appears after a click. Nothing else reads it.
      __smoke: {
        PageHead,
        InsightPanel,
        InsightCard,
        InsightScopePicker,
        WalkSavedPanel,
        insightBookMatches,
        insightScopeCounts,
        insightErrorKeys,
        WalkGraph,
        HourChart,
        WalkLegend,
        mergeWalkLinks,
        walkGraphHeight,
        walkCaptionLines,
        walkRelationText,
        walkNodeTitle,
        walkNodeTitleWidth,
        walkNoticeKeys,
        ClueCard,
        BookCard,
        Cover,
        ShelfView,
        ExportPanel,
        MarkedText,
        PickButton,
        SyncBanner,
        clip,
        ThoughtRow,
        THOUGHT_CLAMP_CHARS,
        buildSourcePack,
        NoteRow,
        StreamView,
        WorkMenu,
        textareaRows,
        textareaRowsOf,
        TEXTAREA_MAX_ROWS,
        ParagraphRow,
        ParagraphAI,
        ParagraphSources,
        sourcePoolOf,
        hasTextSelection,
        caretOffsetFromPoint,
        PICKER_LIMIT,
        buildParagraphPack,
        paragraphSourceEntry,
        packKindLabel,
        packKindOf,
        materialAuthorIsAI,
        PACK_KIND_KEYS,
        THINK_LIMITS,
        TOP_VIEWS,
        TopNav,
        InsightsView,
        WalkView,
        CraftArchive,
        archiveRows,
        ARCHIVE_GROUPS,
        ResponseList,
        CraftEmpty,
        WorkBoard,
        GrowTimeline,
        GrowAnnual,
        asCraft,
        EMPTY_CRAFT,
        SourceTags,
        craftSourceHit,
        MATERIAL_TYPES,
        SettingsModal,
        PALETTES,
        PALETTE_KEYS,
        paletteOf,
        paletteAttr,
        QuoteImagePanel,
        QUOTE_STYLES,
        QUOTE_STYLE_NAMES,
        QUOTE_FONTS,
        QUOTE_FONT_PRESET,
        quoteFont,
        quoteStyleFont,
        QUOTE_MAX_LINES,
        quoteStyle,
        quoteIdentityOf,
        quoteCardModel,
        quoteCardLayout,
        drawQuoteCard,
        wrapQuoteText,
        quoteMeasure,
        quoteFitLine,
        quoteColumnPlan,
        quoteStripPrefix,
        quoteTrimJoiners,
        QUOTE_JOINERS,
        quoteFileName,
        bookDeepLink,
        bookmarkDeepLink,
        BookView,
        walkSavedId,
        buildWalkTrailMarkdown,
        WalkTrailDrawer,
        AtlasView,
        AtlasEvolution,
        AtlasDepth,
        AtlasPersonality,
        AtlasPosterModal,
        chapterConcentration,
        bookDepthScore,
        buildAtlasModel,
      },
    }
  },
})