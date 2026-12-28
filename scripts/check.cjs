// 静态自检：组件引用、locale 键完整性、宿主/客户端契约字段
const fs = require('fs')
const path = require('path')

const dir = path.join(__dirname, '..')
const client = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')
const host = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')

// 1) 组件引用
const declared = new Set([...client.matchAll(/^\s{4}function ([A-Za-z0-9_]+)/gm)].map((m) => m[1]))
const used = new Set([...client.matchAll(/\bh\(([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1]))
const assigned = new Set([...client.matchAll(/const ([A-Z][A-Za-z0-9_]*)\s*=\s*(?:\(|React|function)/g)].map((m) => m[1]))
const missingComponents = [...used].filter((name) => !declared.has(name) && !assigned.has(name))
console.log('[components] declared=%d used=%d missing=%s', declared.size, used.size, missingComponents.join(',') || 'none')

// 2) locale 键
const zhBlock = client.slice(client.indexOf('const zh = {'), client.indexOf('const en = {') > 0 ? client.indexOf('const en = {') : undefined)
const enBlock = client.indexOf('const en = {') > 0 ? client.slice(client.indexOf('const en = {'), client.indexOf('const en = {') + 60000) : ''
const keysOf = (block) => new Set([...block.matchAll(/^\s*'([\w.]+)':/gm)].map((m) => m[1]))
const zhKeys = keysOf(zhBlock)
const enKeys = keysOf(enBlock)
const usedKeys = new Set([...client.matchAll(/\bt\('([\w.]+)'/g)].map((m) => m[1]))
const templateKeys = new Set([...client.matchAll(/t\(`([\w.]+)\$\{/g)].map((m) => m[1]))
const missingZh = [...usedKeys].filter((k) => !zhKeys.has(k) && !k.startsWith('nav.'))
const missingEn = [...zhKeys].filter((k) => !enKeys.has(k))
console.log('[locale] zh=%d en=%d missingZh=%s missingEn=%s', zhKeys.size, enKeys.size, missingZh.join(',') || 'none', missingEn.join(',') || 'none')

// 3) nav.* 模板键是否齐全（1.5.0 起：一级导航为七个地方，含新增「画像」）
const navKeys = ['overview', 'shelf', 'notes', 'thoughts', 'insights', 'walk', 'atlas'].map((k) => `nav.${k}`)
const missingNav = navKeys.filter((k) => !zhKeys.has(k) || !enKeys.has(k))
// nav.responses / nav.works 仍被只读的旧时间线组件引用来标注来源，所以留键不留入口。
const retiredNav = ['read', 'think', 'create', 'grow', 'relate', 'timeline', 'annual']
  .map((k) => `nav.${k}`)
  .filter((k) => zhKeys.has(k) || enKeys.has(k))
console.log('[nav] missing=%s retired=%s', missingNav.join(',') || 'none', retiredNav.join(',') || 'none')
if (missingNav.length > 0 || retiredNav.length > 0) process.exitCode = 1

// 4) 客户端读取的数据字段 vs 宿主写入的字段
const hostFields = new Set([...host.matchAll(/^\s{2,}(\w+):/gm)].map((m) => m[1]))
const clientReads = new Set([...client.matchAll(/\bdata\.(\w+)/g)].map((m) => m[1]))
const unread = [...clientReads].filter((f) => !host.includes(`${f}:`) && !host.includes(`${f} =`))
console.log('[contract] clientReads=%s hostMissing=%s', [...clientReads].join(','), unread.join(',') || 'none')
// 5) 书架分类必须折叠到 10 个以内（9 个固定桶 + 兜底「其他」）
const groupBlock = host.slice(host.indexOf('const CATEGORY_GROUPS = ['), host.indexOf('const FALLBACK_GROUP'))
const bucketCount = (groupBlock.match(/\{ name: '/g) || []).length
const bucketOk = bucketCount + 1 <= 10
console.log('[buckets] fixed=%d +其他=%d ok=%s', bucketCount, bucketCount + 1, bucketOk)
const usesGroup = /book\.group/.test(client)
console.log('[shelf] filtersByGroup=%s', usesGroup)

// 6) 包身份一致性：package.json / cordis.patch.yml / 客户端模块 id 必须是同一个名字
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
const patch = fs.readFileSync(path.join(dir, 'cordis.patch.yml'), 'utf8')
const patchName = (patch.match(/name:\s*(\S+)/) || [])[1]
const loaderId = (client.match(/__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/) || [])[1]
const identityOk = patchName === manifest.name && loaderId === manifest.name
console.log('[identity] package=%s patch=%s client=%s ok=%s', manifest.name, patchName, loaderId, identityOk)
if (!identityOk) process.exitCode = 1

// 7) 每个 HTTP 路由都必须先过认证闸门（新版宿主 Peer / 旧版 connection.requestRejection 双兼容）
const handleStart = host.indexOf('async function handle(req, res, peer)')
const guardPos = handleStart < 0 ? -1 : host.indexOf('if (rejected(req, res, peer)) return true', handleStart)
const firstRoutePos = handleStart < 0 ? -1 : host.indexOf('if (route ===', handleStart)
const guardBeforeRoutes = handleStart >= 0 && guardPos > handleStart && (firstRoutePos < 0 || guardPos < firstRoutePos)
const guardOk =
  /const rejected = \(req, res, peer\) =>/.test(host) &&
  /auth:\s*'required'/.test(host) &&
  /handler:\s*\(req, res, peer\) =>/.test(host) &&
  /handle\(req, res, peer\)/.test(host) &&
  /connection\.requestRejection\(\{ headers: req\.headers \}\)/.test(host) &&
  /makeRoutes\(host, ctx\)/.test(host) &&
  guardBeforeRoutes
const guardCalls = (host.match(/rejected\(req, res, peer\)/g) || []).length
console.log('[auth] guard=%s beforeRoutes=%s calls=%d ok=%s', guardOk, guardBeforeRoutes, guardCalls, guardOk && guardCalls >= 1)
if (!guardOk || guardCalls < 1) process.exitCode = 1

if (!bucketOk || !usesGroup) process.exitCode = 1

// 8) 配色（F-28）：客户端与宿主认同五套色板，且每套都写全了同一组 token。
//    少一个 token 不会报错，只会在那套配色下悄悄用上一套的颜色 —— 所以在这里卡住。
//    `cream` 与「跟随 DSH」都已退役：前者整套删掉，后者不再是一个可选状态（默认就是 glacier），
//    任何一个名字若又出现在名单或样式块里，说明有人把旧方案搬回来了。
const PALETTE_TOKENS = [
  '--wr-bg', '--wr-paper', '--wr-paper-soft', '--wr-wash', '--wr-ink', '--wr-ink-soft', '--wr-ink-mute',
  '--wr-line', '--wr-line-2', '--wr-card-line', '--wr-divider', '--wr-surface', '--wr-scrim',
  '--wr-accent', '--wr-accent-deep', '--wr-sage', '--wr-moss', '--wr-clay', '--wr-clay-soft',
  '--wr-info', '--wr-info-soft', '--wr-gold', '--wr-progress', '--wr-track', '--wr-on-accent',
  '--wr-glow', '--wr-radius',
  '--wr-heat-0', '--wr-heat-1', '--wr-heat-2', '--wr-heat-3', '--wr-heat-4',
]
const clientPalettes = [...client.matchAll(/const PALETTES = \[([^\]]*)\]/g)]
  .map((m) => [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]))
  .filter((list) => list.length > 0)[0] || []
const hostPalettes = (() => {
  const block = host.match(/const PALETTES = \[([^\]]*)\]/)
  return block ? [...block[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]) : []
})()
const blockOf = (name) => {
  const at = client.indexOf(`.wr-root[data-palette="${name}"]{`)
  if (at < 0) return ''
  const end = client.indexOf('}', at)
  return end > at ? client.slice(at, end) : ''
}
const baseBlock = (() => {
  const at = client.indexOf('.wr-root{')
  const end = client.indexOf('}', at)
  return at >= 0 && end > at ? client.slice(at, end) : ''
})()
const tokenGaps = []
for (const token of PALETTE_TOKENS) {
  if (!baseBlock.includes(`${token}:`)) tokenGaps.push(`base:${token}`)
  for (const name of clientPalettes) {
    if (!blockOf(name).includes(`${token}:`)) tokenGaps.push(`${name}:${token}`)
  }
}
// 退役名字回潮（旧 7 套 + cream + follow）必须在这里红，而不是等到界面里点出来。
const retired = []
for (const name of ['cream', 'follow', 'glacier', 'mint', 'night', 'mist', 'iris', 'ember', 'sakura']) {
  if (clientPalettes.indexOf(name) >= 0 || hostPalettes.indexOf(name) >= 0) retired.push(`list:${name}`)
  if (client.indexOf(`data-palette="${name}"`) >= 0) retired.push(`css:${name}`)
  if (client.indexOf(`'appearance.${name}'`) >= 0) retired.push(`locale:${name}`)
}
const palettesAligned = clientPalettes.length > 0 && clientPalettes.join(',') === hostPalettes.join(',')
console.log('[palette] client=%s host=%s aligned=%s tokenGaps=%s retired=%s',
  clientPalettes.join(',') || 'none', hostPalettes.join(',') || 'none', palettesAligned, tokenGaps.slice(0, 8).join(',') || 'none', retired.join(',') || 'none')
if (!palettesAligned || tokenGaps.length > 0 || retired.length > 0) process.exitCode = 1

// 9. 界面退场名单：1.2.2 收掉了素材篮/选题板；1.3.0 又收掉了四段旅程壳
//    与「放回书里看」。这些名字复活不是「多一个入口」，是把用户拍板要收掉的
//    东西又摆回来 —— 组件、帮助函数、桥接对象都算。
const GONE_NAMES = [
  'AskCard', 'AskAdopt', 'MaterialPicker', 'ThinkingBar', 'MaterialBoard', 'TopicBoard',
  'JourneyBar', 'SubNav', 'STAGES', 'STAGE_VIEWS', 'VIEW_STAGE',
  'RelateBar', 'RelateCard', 'relateBridge', 'craftBridge', 'relateCandidates',
  'BookThreads', 'BookChain', 'buildThreadsPack', 'threadEvidence',
]
const gone = []
for (const name of GONE_NAMES) {
  if (new RegExp(`\\b${name}\\b`).test(client)) gone.push(`component:${name}`)
}
// 「放回书里看」和四段旅程的文案键整体退役：键还在，就说明入口会被写回来。
for (const prefix of ['relate', 'thread', 'journey']) {
  if (new RegExp(`'${prefix}\\.[\\w.]+':`).test(client)) gone.push(`locale:${prefix}.*`)
}
if (client.indexOf("'nav.materials'") >= 0) gone.push('nav:materials')
console.log('[retired] %s', gone.length === 0 ? 'none' : gone.join(','))
if (gone.length > 0) process.exitCode = 1

// 10. 模板拼接取用的 key：静态 grep 查不出这类引用。
// 删文案键之前要问「有没有模板字符串在取它」——上一轮清理把 `src.response`
// 和 `src.material` 当无引用键删掉，而 `t(`src.${kind}`)` 照样去取它们，
// 界面于是把 "src.response · …" 直接渲染给用户；第 2 节的模板正则虽然算出了
// `templateKeys`，但没有枚举值域，所以 check 还是全绿。这里把「值域」写死成
// 一处：域里每个值都必须在 zh/en 字典里有对应 key，缺一个就红。
// 新增动态前缀时，只需在这里补一行，不要在别处散落第二份。
const dynamicDomains = []

// 10.1 SOURCE_PREFIX 的值域 → src.<kind>
const prefixBlock = (() => {
  const at = client.indexOf('const SOURCE_PREFIX = {')
  if (at < 0) return null
  const close = client.indexOf('}', at)
  return close < 0 ? null : client.slice(at, close)
})()
const sourceKinds = prefixBlock === null ? [] : [...prefixBlock.matchAll(/(\w+):\s*'[^']*'/g)].map((m) => m[1])
dynamicDomains.push({ name: 'sourceKind', values: sourceKinds, keyOf: (v) => `src.${v}` })

// 10.2 TOP_VIEWS 的 id → nav.<id>：一级导航只有这七个地方，多一个少一个都在这里红。
const TOP_ORDER = ['overview', 'shelf', 'notes', 'thoughts', 'insights', 'walk', 'atlas']
const topBlock = (() => {
  const at = client.indexOf('const TOP_VIEWS = [')
  if (at < 0) return null
  const close = client.indexOf('\n    ]', at)
  return close < 0 ? null : client.slice(at, close)
})()
const topIds = topBlock === null ? [] : [...topBlock.matchAll(/\['([a-z0-9]+)'/g)].map((m) => m[1])
dynamicDomains.push({ name: 'view', values: topIds, keyOf: (v) => `nav.${v}` })
if (topIds.join(',') !== TOP_ORDER.join(',')) {
  console.log('[topnav] order=%s expected=%s', topIds.join(',') || 'none', TOP_ORDER.join(','))
  process.exitCode = 1
} else {
  console.log('[topnav] order=%s ok=true', topIds.join(','))
}

// 10.3 时间线实际构造的事件 kind → grow.event.<kind>
// 只按 GrowTimeline 里真会 push 进去的 kind 算：事件没了，键也该跟着删。
const timelineBlock = (() => {
  const at = client.indexOf('function GrowTimeline(')
  if (at < 0) return null
  const rest = client.slice(at)
  const next = rest.indexOf('\n    function ')
  return next < 0 ? rest : rest.slice(0, next)
})()
const eventKinds = timelineBlock === null ? [] : [...new Set([...timelineBlock.matchAll(/kind: '([a-z]+)'/g)].map((m) => m[1]))]
dynamicDomains.push({ name: 'eventKind', values: eventKinds, keyOf: (v) => `grow.event.${v}` })

const dynamicGaps = []
for (const domain of dynamicDomains) {
  if (domain.values.length === 0) dynamicGaps.push(`${domain.name}:empty`)
  for (const value of domain.values) {
    const key = domain.keyOf(value)
    if (!zhKeys.has(key)) dynamicGaps.push(`zh:${key}`)
    if (!enKeys.has(key)) dynamicGaps.push(`en:${key}`)
  }
}
const domainSummary = dynamicDomains.map((d) => `${d.name}=${d.values.join('/') || '-'}`).join(' ')
console.log('[dynamickeys] %s gaps=%s', domainSummary, dynamicGaps.join(',') || 'none')
if (dynamicGaps.length > 0) process.exitCode = 1
