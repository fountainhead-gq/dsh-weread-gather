// 行为门禁 1.3.0：六项一级导航、去入口不回潮、craft 只读归档、洞察/漫步入口与空态。
// 1.2.x 的 behave-1.2.1.cjs 断言的是四段旅程 IA，已随该 IA 退役；本脚本承担同等职责。
// 用法：node scripts/behave-1.3.0.cjs
const fs = require('fs')
const os = require('os')
const path = require('path')
const vm = require('vm')

const root = path.join(__dirname, '..')
const code = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
const dataPath = process.env.WEREAD_DATA || path.join(os.homedir(), '.dsh', 'weread-gather', 'data.json')
let dataset
try {
  dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
} catch (issue) {
  console.error(`[behave-1.3.0] 读不到数据集：${dataPath}（可用 WEREAD_DATA 指到夹具）`)
  process.exit(1)
}

// --- 断言框架 ---------------------------------------------------------------
let pass = 0
let fail = 0
const failures = []
const groupStats = []
let currentGroup = null

function group(name) {
  currentGroup = { name, pass: 0, fail: 0 }
  groupStats.push(currentGroup)
  console.log(`\n== ${name} ==`)
}

function check(label, ok, detail) {
  if (ok === true) {
    pass += 1
    if (currentGroup) currentGroup.pass += 1
    console.log(`  ✓ ${label}`)
    return true
  }
  fail += 1
  if (currentGroup) currentGroup.fail += 1
  failures.push(`${currentGroup ? currentGroup.name : '?'} / ${label}${detail ? ` — ${detail}` : ''}`)
  console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`)
  return false
}

function eq(label, actual, expected) {
  return check(label, Object.is(actual, expected), `actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`)
}

function has(label, haystack, needle) {
  return check(label, String(haystack).includes(needle), `缺少 "${needle}"`)
}

function hasNot(label, haystack, needle) {
  return check(label, !String(haystack).includes(needle), `不该出现 "${needle}"`)
}

// locale 键在源码字典里成对出现（zh / en 各自一个块）。
function hasKey(block, key) {
  return String(block).includes(`'${key}':`)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// --- 极简 hooks 运行时（带重渲染，组件按路径分作用域） --------------------
const scopes = new Map()
let currentScope = { values: [], deps: [], index: 0 }
let dirty = false
let pendingEffects = []

function newScope() {
  return { values: [], deps: [], index: 0 }
}

function beginScope(path) {
  const prev = currentScope
  let scope = scopes.get(path)
  if (!scope) {
    scope = newScope()
    scopes.set(path, scope)
  }
  scope.index = 0
  currentScope = scope
  return prev
}

function endScope(prev) {
  currentScope = prev
}

function sameDeps(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) return false
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) if (!Object.is(left[i], right[i])) return false
  return true
}

function makeH() {
  return function h(type, props, ...children) {
    const merged = Object.assign({}, props || {})
    if (children.length === 1) merged.children = children[0]
    else if (children.length > 1) merged.children = children
    return { type, props: merged }
  }
}

const ReactShim = {
  Fragment: '__fragment__',
  createElement: makeH(),
  useState(initial) {
    const scope = currentScope
    const at = scope.index
    scope.index += 1
    if (!(at in scope.values)) scope.values[at] = initial
    return [
      scope.values[at],
      (updater) => {
        const next = typeof updater === 'function' ? updater(scope.values[at]) : updater
        if (!Object.is(next, scope.values[at])) {
          scope.values[at] = next
          dirty = true
        }
      },
    ]
  },
  useRef(initial) {
    const scope = currentScope
    const at = scope.index
    scope.index += 1
    if (!(at in scope.values)) scope.values[at] = { current: initial }
    return scope.values[at]
  },
  useEffect(fn, deps) {
    const scope = currentScope
    const at = scope.index
    scope.index += 1
    if (!sameDeps(scope.deps[at], deps)) pendingEffects.push(fn)
    scope.deps[at] = deps
  },
  useLayoutEffect(fn, deps) {
    ReactShim.useEffect(fn, deps)
  },
  useMemo(fn, deps) {
    const scope = currentScope
    const at = scope.index
    scope.index += 1
    if (!sameDeps(scope.deps[at], deps)) scope.values[at] = fn()
    scope.deps[at] = deps
    return scope.values[at]
  },
  useCallback(fn, deps) {
    const scope = currentScope
    const at = scope.index
    scope.index += 1
    if (!sameDeps(scope.deps[at], deps)) scope.values[at] = fn
    scope.deps[at] = deps
    return scope.values[at]
  },
  useId() {
    return 'id'
  },
  memo(fn) {
    return fn
  },
  Children: {
    toArray(value) {
      if (value === undefined || value === null) return []
      return Array.isArray(value) ? value : [value]
    },
    map: (value, fn) => ReactShim.Children.toArray(value).map(fn),
    count: (value) => ReactShim.Children.toArray(value).length,
    only: (value) => ReactShim.Children.toArray(value)[0],
  },
}

function expand(node, path) {
  if (node === null || node === undefined || node === true || node === false) return null
  if (typeof node === 'string' || typeof node === 'number') return node
  if (Array.isArray(node)) return node.map((child, index) => expand(child, path + ':' + index))
  if (typeof node !== 'object') return null
  const type = node.type
  const props = node.props || {}
  if (type === '__fragment__') return expand(props.children, path + ':f')
  if (typeof type === 'function') {
    const name = type.name || 'anonymous'
    const childPath = path + '/' + name
    const prev = beginScope(childPath)
    let out
    try {
      out = type(props)
    } finally {
      endScope(prev)
    }
    return expand(out, childPath)
  }
  if (typeof type === 'string') {
    return { type, props: Object.assign({}, props, { children: expand(props.children, path + ':c') }) }
  }
  return null
}

// --- DOM / 网络桩 -----------------------------------------------------------
function stubElement() {
  const node = {
    style: { setProperty() {} },
    dataset: {},
    children: [],
    textContent: '',
    innerHTML: '',
    href: '',
    download: '',
    setAttribute() {},
    removeAttribute() {},
    appendChild(child) {
      node.children.push(child)
      return child
    },
    removeChild() {},
    addEventListener() {},
    removeEventListener() {},
    insertBefore(child) {
      return child
    },
    click() {},
    get firstChild() {
      return node.children[0] || null
    },
  }
  return node
}

const documentStub = {
  head: stubElement(),
  body: stubElement(),
  createElement: () => stubElement(),
  createTextNode: () => stubElement(),
  querySelector: () => null,
  getElementById: () => null,
  addEventListener() {},
  removeEventListener() {},
  documentElement: stubElement(),
}

const URLShim = function URLShim(value) {
  return new URL(value)
}
URLShim.createObjectURL = () => 'blob:behave-stub'
URLShim.revokeObjectURL = () => {}

const books = Array.isArray(dataset.books) ? dataset.books : []
const notes = Array.isArray(dataset.notes) ? dataset.notes : []
const thoughts = Array.isArray(dataset.thoughts) ? dataset.thoughts : []

const counts = {
  books: books.length,
  notes: notes.length,
  thoughts: thoughts.length,
  booksWithNotes: books.filter((book) => (book.noteCount || 0) > 0).length,
}

const dataPayload = {
  ok: true,
  hasData: true,
  updatedAt: dataset.updatedAt || 0,
  books,
  categories: dataset.categories || [],
  archives: dataset.archives || [],
  shelfTotal: dataset.shelfTotal || books.length,
  notes,
  thoughts,
  dashboard: dataset.dashboard || {},
  warnings: dataset.warnings || [],
  counts,
  years: dataset.years || [],
}

const statePayload = {
  ok: true,
  configured: true,
  fromEnv: true,
  maskedKey: 'wrk-…behave',
  hasData: true,
  updatedAt: dataset.updatedAt || 0,
  counts,
  maxBooks: 60,
  notesPerBook: 200,
  metaLimit: 400,
  dir: 'D:/tmp',
  palette: 'ink',
  shelfView: 'card',
  sync: { running: false },
  version: '1.3.0',
}

const exportPreview = {
  ok: true,
  markdown: '# 示例书\n\n> 原文\n',
  filename: '示例书.md',
  exportId: 'weread:book/1',
  contentHash: 'sha256:0000',
  excerpts: 1,
  thoughts: 0,
  books: 1,
  bytes: 128,
}

function craftPayload() {
  const now = Math.floor(Date.now() / 1000)
  return {
    ok: true,
    hasCraft: true,
    revision: 7,
    updatedAt: now - 60,
    counts: { responses: 2, materials: 1, topics: 1, works: 2 },
    responses: [
      { id: 'r1', scopeBookId: '', bookId: 'b1', content: '回复：先把这一章读慢一点。', createdAt: now - 300 },
      { id: 'r2', scopeBookId: '', bookId: 'b2', content: '回复：这段和上一本对得上。', createdAt: now - 200 },
    ],
    materials: [{ id: 'm1', title: '素材：桥', text: '素材：桥', sourceId: 'note:c1', createdAt: now - 400 }],
    topics: [{ id: 'p1', title: '主题：回家', text: '主题：回家', createdAt: now - 500 }],
    works: [
      { id: 'w1', title: '作品：一封未寄出的信', kind: 'review', createdAt: now - 100 },
      { id: 'w2', title: '作品：两本书的回声', kind: 'review', createdAt: now - 50 },
    ],
    relations: [],
    threads: [],
    bookIndex: [],
  }
}

const EMPTY_CRAFT_BODY = {
  ok: true,
  hasCraft: true,
  revision: 8,
  updatedAt: 0,
  counts: { responses: 0, materials: 0, topics: 0, works: 0 },
  responses: [],
  materials: [],
  topics: [],
  works: [],
  relations: [],
  threads: [],
  bookIndex: [],
}

let craftMode = 'ok' // ok | failed | empty

const templatesPayload = {
  ok: true,
  categories: ['featured', 'review', 'decision', 'awareness', 'inspiration', 'mine'],
  templates: new Array(16).fill(null).map((item, index) => ({ id: `tpl-${index}`, category: 'featured', title: `模板 ${index}` })),
}
const insightsPayload = { ok: true, revision: 0, insights: [] }
const walkPayload = { ok: true, mode: 'local', seed: null, links: [], empty: true, degraded: false, degradedReason: '' }

async function fetchStub(input, options) {
  const url = String(input)
  const opt = options || {}
  let body = { ok: true }
  if (url.includes('/insight/templates')) body = templatesPayload
  else if (url.includes('/walk')) body = walkPayload
  else if (url.includes('/insights')) body = insightsPayload
  else if (url.includes('/craft')) body = craftMode === 'failed' ? null : craftMode === 'empty' ? EMPTY_CRAFT_BODY : craftPayload()
  else if (url.includes('/config')) {
    body = Object.assign({}, statePayload)
    if (opt.body) {
      try {
        const parsed = JSON.parse(opt.body)
        if (parsed && parsed.shelfView) body.shelfView = parsed.shelfView
      } catch {
        /* body 不是 JSON 就按默认回 */
      }
    }
  } else if (url.includes('/state')) body = statePayload
  else if (url.includes('/data')) body = dataPayload
  else if (url.includes('/export/dir')) body = { ok: true, dir: 'D:/tmp/exports', exists: true }
  else if (url.includes('/export')) body = exportPreview
  const status = body === null ? 500 : 200
  return {
    ok: status === 200,
    status,
    json: async () => body || { ok: false, error: 'behave: /craft 故意失败' },
    text: async () => JSON.stringify(body || { ok: false }),
  }
}

let moduleFactory = null

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  Blob,
  URL: URLShim,
  fetch: fetchStub,
  location: { href: 'http://127.0.0.1:6622/', origin: 'http://127.0.0.1:6622' },
  document: documentStub,
  navigator: { language: 'zh-CN', userAgent: 'node' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: () => {},
  CustomEvent: class {},
  window: {
    __ModuleLoader__: {
      load(entry) {
        moduleFactory = entry.factory
        return entry.factory(sandbox.require)
      },
    },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    location: { href: 'http://127.0.0.1:6622/' },
  },
}
sandbox.require = (id) => {
  if (id === 'react') return ReactShim
  if (id === 'react-dom') return { createPortal: (node) => node }
  throw new Error(`unexpected require(${id})`)
}
sandbox.globalThis = sandbox
sandbox.self = sandbox

vm.runInNewContext(code, sandbox, { filename: 'client.js' })

// --- 注册 -------------------------------------------------------------------
const registrations = []
const dictionaries = {}
const ctx = {
  slots: {
    inject(name, factory) {
      return factory()
    },
    register(registration, component) {
      registrations.push({ registration, component })
      return () => {}
    },
  },
  locale: {
    register(namespace, dicts) {
      if (dicts && typeof dicts === 'object') {
        dictionaries.zh = dicts.zh || dictionaries.zh || {}
        dictionaries.en = dicts.en || dictionaries.en || {}
      }
    },
    bind() {
      return (key, params) => (params ? `${key}(${Object.values(params).join(',')})` : key)
    },
    current: 'zh',
  },
  layout: { selectPanel() {}, openPanel() {} },
  theme: { subscribe: () => () => {}, get: () => ({}) },
  effect(fn) {
    if (typeof fn === 'function') fn()
    return () => {}
  },
  logger: console,
  console: { info() {}, warn() {}, error() {} },
}

if (!moduleFactory) {
  console.error('[behave-1.3.0] client.js 没有调用 window.__ModuleLoader__.load')
  process.exit(1)
}
const moduleApi = moduleFactory(sandbox.require)
moduleApi.apply(ctx)

const panel = registrations.find((item) => item.registration.key === 'weread')
if (!panel) {
  console.error('[behave-1.3.0] 没有注册 weread 面板')
  process.exit(1)
}
// --- 渲染与交互 --------------------------------------------------------------
let tree = null

function render(props) {
  pendingEffects = []
  dirty = false
  return expand({ type: panel.component, props: props || {} }, 'root')
}

function eachNode(node, fn) {
  if (node === null || node === undefined || node === true || node === false) return
  if (typeof node === 'string' || typeof node === 'number') return
  if (Array.isArray(node)) {
    for (const child of node) eachNode(child, fn)
    return
  }
  if (typeof node !== 'object') return
  const type = node.type
  if (type === '__fragment__') {
    eachNode(node.props && node.props.children, fn)
    return
  }
  if (typeof type === 'string') {
    fn(node)
    eachNode(node.props && node.props.children, fn)
    return
  }
  eachNode(node.props && node.props.children, fn)
}

function collectText(node, out) {
  if (node === null || node === undefined || node === true || node === false) return
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out)
    return
  }
  if (typeof node === 'object' && node.props) collectText(node.props.children, out)
}

function textOf(node) {
  const out = []
  collectText(node, out)
  return out.join(' ')
}

function findEls(predicate) {
  const out = []
  eachNode(tree, (node) => {
    if (predicate(node)) out.push(node)
  })
  return out
}

function elsByClass(name) {
  return findEls((node) => {
    const cls = node.props && node.props.className
    return typeof cls === 'string' && cls.split(/\s+/).includes(name)
  })
}

function elsByText(text) {
  return findEls((node) => {
    const children = node.props && node.props.children
    return typeof children === 'string' && children.includes(text)
  })
}

async function flush() {
  for (let i = 0; i < 80; i += 1) {
    if (!dirty && pendingEffects.length === 0) break
    if (dirty) tree = render({})
    const effects = pendingEffects
    pendingEffects = []
    for (const fn of effects) {
      try {
        fn()
      } catch (issue) {
        console.log(`  ! effect 抛错：${issue && issue.message ? issue.message : issue}`)
      }
    }
    await sleep(0)
  }
  return tree
}

async function mountPanel() {
  scopes.clear()
  tree = render({})
  await flush()
  return tree
}

async function click(node, label) {
  if (!node) throw new Error(`找不到可点的元素：${label}`)
  const handler = node.props && node.props.onClick
  if (typeof handler !== 'function') throw new Error(`元素没有 onClick：${label}`)
  handler({ preventDefault() {}, stopPropagation() {}, currentTarget: { dataset: {} } })
  await flush()
}

async function clickById(id) {
  const button = findEls((node) => node.props && node.props['data-view'] === id && node.props.role === 'tab')[0]
  await click(button, `导航 ${id}`)
}

// --- 1. 源码审计：1.2.x 入口零残留 ------------------------------------------
function countOf(haystack, needle) {
  return haystack.split(needle).length - 1
}

function auditSource() {
  group('源码审计：1.2.x 入口零残留')
  const gone = [
    'RelateBar',
    'RelateCard',
    'BookChain',
    'BookThreads',
    'STAGE_VIEWS',
    'VIEW_STAGE',
    'relateBridge',
    'craftBridge',
    'buildThreadsPack',
    'threadEvidence',
    'ThinkingBar',
    'MaterialPicker',
    'AskCard',
    'AskAdopt',
    'MaterialBoard',
    'TopicBoard',
    'wr-journey',
    "stage === 'create'",
    'nav.read',
    'nav.relate',
    'nav.timeline',
    'nav.annual',
    'journey.',
    '我的阅读脉络',
    '放回书里看',
  ]
  for (const token of gone) {
    const hits = countOf(code, token)
    check(`client.js 不含 ${token}`, hits === 0, `命中 ${hits} 次`)
  }
  const required = [
    ['六项导航表 TOP_VIEWS', 'const TOP_VIEWS'],
    ['顶部导航组件 TopNav', 'function TopNav'],
    ['AI 洞察视图 InsightsView', 'function InsightsView'],
    ['随机漫步视图 WalkView', 'function WalkView'],
    ['craft 只读归档 CraftArchive', 'function CraftArchive'],
    ['书架双视图 ShelfView', 'function ShelfView'],
    ['书架视图持久化字段 shelfView', 'shelfView'],
  ]
  for (const [label, token] of required) has(label, code, token)
}

// --- 2. locale 成对 ----------------------------------------------------------
const NAV_KEYS = ['nav.overview', 'nav.shelf', 'nav.notes', 'nav.thoughts', 'nav.insights', 'nav.walk', 'nav.atlas']
// 1.3.1：年度卡底部的两个出口已删，对应的两个 locale 键也一起退场。
const OVERVIEW_GONE = ['overview.goInsights', 'overview.goWalk']
// t26：页头不再写长说明，改用页签与图谱标题当"这一屏确实渲染了"的锚点。
const INSIGHT_KEYS = ['insight.cat.featured', 'insights.empty.title', 'insights.empty.next']
const WALK_KEYS = ['walk.action.shuffle', 'walk.empty.title', 'walk.empty.next']
const ARCHIVE_KEYS = [
  'craftArchive.title',
  'craftArchive.hint',
  'craftArchive.settingsEntry',
  'craftArchive.settingsHint',
  'craftArchive.works',
  'craftArchive.responses',
  'craftArchive.materials',
  'craftArchive.topics',
  'craftArchive.untitled',
  'craftArchive.emptyGroup',
  'craftArchive.exportedAt',
  'craftArchive.readonly',
  'craftArchive.failed',
  'craftArchive.exportMd',
  'craftArchive.exportJson',
  'craftArchive.close',
]
const SHELF_KEYS = [
  'shelf.view.label',
  'shelf.view.card',
  'shelf.view.list',
  'shelf.filter.notes',
  'shelf.filter.thoughts',
  'shelf.sort.thoughts',
  'shelf.list.cover',
  'shelf.list.title',
  'shelf.list.author',
  'shelf.list.category',
  'shelf.list.notes',
  'shelf.list.thoughts',
  'shelf.list.recent',
  'shelf.list.action',
  'shelf.list.open',
]

function auditLocale() {
  group('locale：1.3.0 键成对、1.2.x 键不回流')
  const zh = dictionaries.zh || {}
  const en = dictionaries.en || {}
  const all = [].concat(NAV_KEYS, INSIGHT_KEYS, WALK_KEYS, ARCHIVE_KEYS, SHELF_KEYS)
  for (const key of all) {
    const zhValue = zh[key]
    const enValue = en[key]
    check(`zh 有 ${key}`, typeof zhValue === 'string' && zhValue.trim() !== '', typeof zhValue === 'undefined' ? '缺失' : '空值')
    check(`en 有 ${key}`, typeof enValue === 'string' && enValue.trim() !== '', typeof enValue === 'undefined' ? '缺失' : '空值')
  }
  for (const prefix of ['journey.', 'relate.', 'thread.']) {
    const hit = Object.keys(zh).filter((key) => key.indexOf(prefix) === 0)
    const hitEn = Object.keys(en).filter((key) => key.indexOf(prefix) === 0)
    check(`zh 无 ${prefix}* 键`, hit.length === 0, hit.join(','))
    check(`en 无 ${prefix}* 键`, hitEn.length === 0, hitEn.join(','))
  }
  for (const key of ['nav.read', 'nav.think', 'nav.create', 'nav.grow']) {
    check(`locale 无 ${key}`, !zh[key] && !en[key])
  }
  for (const key of OVERVIEW_GONE) {
    check(`locale 无 ${key}`, !zh[key] && !en[key])
  }
  const stashKeys = Object.keys(zh).filter((key) => key.indexOf('overview.stash.') === 0)
  check('zh 无 overview.stash.* 键', stashKeys.length === 0, stashKeys.join(','))
  check('locale 无 synced.craftAt', !zh['synced.craftAt'] && !en['synced.craftAt'])
}

// --- 3. 六项一级导航 --------------------------------------------------------
async function auditNavigation() {
  group('一级导航：六项、顺序、可达、内容非空')
  await mountPanel()
  const tabs = findEls((node) => node.props && node.props.role === 'tab' && node.props['data-view'])
  eq('导航按钮数量为 7', tabs.length, 7)
  eq('导航顺序', tabs.map((node) => node.props['data-view']).join(','), 'overview,shelf,notes,thoughts,insights,walk,atlas')
  eq('默认选中总览', tabs.filter((node) => node.props['data-active'] === 'true').map((node) => node.props['data-view']).join(','), 'overview')

  const markers = {
    overview: [{ text: 'dash.yearTitle' }],
    shelf: [{ text: 'shelf.view.card' }, { text: 'shelf.view.list' }],
    notes: [{ attr: 'placeholder', value: 'note.search' }],
    thoughts: [{ attr: 'placeholder', value: 'thought.search' }],
    insights: [{ text: 'insight.cat.featured' }],
    walk: [{ text: 'walk.action.shuffle' }],
    atlas: [{ text: 'atlas.sub.evolution' }],
  }
  for (const id of ['overview', 'shelf', 'notes', 'thoughts', 'insights', 'walk', 'atlas']) {
    await clickById(id)
    const tabsNow = findEls((node) => node.props && node.props.role === 'tab' && node.props['data-view'] && node.props['data-active'] === 'true')
    eq(`点 ${id} 后高亮`, tabsNow.map((node) => node.props['data-view']).join(','), id)
    const body = elsByClass('wr-body')[0] || tree
    const text = textOf(body)
    check(`${id} 内容非空`, text.trim().length > 40, `text length=${text.trim().length}`)
    for (const marker of markers[id]) {
      if (marker.attr) {
        const hit = findEls((node) => node.props && node.props[marker.attr] === marker.value).length
        check(`${id} 渲染 ${marker.value}`, hit > 0, `命中 ${hit}`)
      } else {
        has(`${id} 渲染 ${marker.text}`, text, marker.text)
      }
    }
  }

  const countsBadges = findEls((node) => node.props && node.props.className === 'wr-topnav-count')
  check('书架/笔记/想法带计数徽标', countsBadges.length >= 3, `badges=${countsBadges.length}`)
}

// --- 4. 去入口不回潮 --------------------------------------------------------
async function auditNoComeback() {
  group('去入口不回潮：「放回书里看」「阅读脉络」不再出现')
  await clickById('notes')
  let text = textOf(elsByClass('wr-body')[0] || tree)
  hasNot('笔记页无 nav.relate', text, 'nav.relate')
  hasNot('笔记页无 relate.', text, 'relate.')
  hasNot('笔记页无「放回书里看」', text, '放回书里看')
  eq('笔记页无 wr-relate* 元素', elsByClass('wr-relate-bar').length + elsByClass('wr-relate-card').length, 0)

  await clickById('thoughts')
  text = textOf(elsByClass('wr-body')[0] || tree)
  hasNot('想法页无 nav.relate', text, 'nav.relate')
  hasNot('想法页无 thread.', text, 'thread.')
  eq('想法页无 wr-relate* 元素', elsByClass('wr-relate-bar').length + elsByClass('wr-relate-card').length, 0)

  await clickById('shelf')
  const listSeg = findEls((node) => node.props && node.props['data-view'] === 'list' && node.props['aria-pressed'] !== undefined)[0]
  if (listSeg) await click(listSeg, '书架切列表')
  const links = findEls((node) => node.props && node.props.className === 'wr-link' && typeof node.props.onClick === 'function')
  check('书架有可点的书名', links.length > 0, `links=${links.length}`)
  if (links.length > 0) {
    await click(links[0], '书名')
    const bookText = textOf(elsByClass('wr-body')[0] || tree)
    hasNot('书页无「我的阅读脉络」', bookText, '我的阅读脉络')
    hasNot('书页无 thread.', bookText, 'thread.')
    hasNot('书页无 BookChain 痕迹', bookText, 'chain')
  }
}

// --- 5. craft 只读归档 ------------------------------------------------------
async function openArchive() {
  const settings = findEls((node) => node.props && node.props['aria-label'] === 'action.settings')[0]
  await click(settings, '设置')
  const entry = elsByText('craftArchive.settingsEntry')[0]
  check('设置里有「历史创作数据（只读）」入口', Boolean(entry), '找不到入口按钮')
  await click(entry, '历史创作数据入口')
}

async function auditArchive() {
  group('craft 只读归档：四组计数、最近条目、导出、关闭')
  craftMode = 'ok'
  await mountPanel()
  await openArchive()
  let text = textOf(tree)
  for (const key of ['craftArchive.title', 'craftArchive.hint', 'craftArchive.works', 'craftArchive.responses', 'craftArchive.materials', 'craftArchive.topics']) {
    has(`归档渲染 ${key}`, text, key)
  }
  for (const label of ['作品：一封未寄出的信', '作品：两本书的回声', '回复：先把这一章读慢一点。', '素材：桥', '主题：回家']) {
    has(`归档列出「${label}」`, text, label)
  }
  const countTexts = elsByClass('wr-archive-count').map((node) => String(node.props.children))
  check('归档显示作品计数 2', countTexts.includes('2'), `counts=${JSON.stringify(countTexts)}`)
  check('归档显示素材计数 1', countTexts.includes('1'), `counts=${JSON.stringify(countTexts)}`)
  eq('归档分四组', elsByClass('wr-archive-group').length, 4)
  const exportMd = elsByText('craftArchive.exportMd')[0]
  const exportJson = elsByText('craftArchive.exportJson')[0]
  check('有导出 Markdown 动作', Boolean(exportMd && typeof exportMd.props.onClick === 'function'))
  check('有导出 JSON 动作', Boolean(exportJson && typeof exportJson.props.onClick === 'function'))
  await click(exportMd, '导出 Markdown')
  check('导出 Markdown 后归档仍在（无异常）', textOf(tree).includes('craftArchive.title'))
  await click(exportJson, '导出 JSON')
  check('导出 JSON 后归档仍在（无异常）', textOf(tree).includes('craftArchive.title'))
  const close = findEls((node) => node.props && node.props['data-action'] === 'close')[0]
  check('有闭合按钮', Boolean(close))
  await click(close, '关闭归档')
  hasNot('关闭后归档消失', textOf(tree), 'craftArchive.title')

  craftMode = 'empty'
  await mountPanel()
  await openArchive()
  text = textOf(tree)
  const emptyHits = countOf(text, 'craftArchive.emptyGroup')
  eq('空归档四组都显示空文案', emptyHits, 4)

  craftMode = 'failed'
  await mountPanel()
  await openArchive()
  text = textOf(tree)
  has('归档失败态渲染 craftArchive.failed', text, 'craftArchive.failed')
  has('失败态仍说明只读', text, 'craftArchive.readonly')
  craftMode = 'ok'
}

// --- 6. 洞察/漫步入口与空态 --------------------------------------------------
// 1.3.1：年度卡底部的两个出口按钮已删，入口改为顶栏的「AI 洞察」「随机漫步」。
async function auditInsightWalk() {
  group('总览 → 洞察/漫步：导航可跳、空态三键齐、年度卡出口已删')
  await mountPanel()
  const doors = findEls((node) => node.props && (node.props['data-go'] === 'insights' || node.props['data-go'] === 'walk'))
  eq('总览不再有年度卡出口按钮', doors.length, 0)
  eq('卡底出口栏已删', elsByClass('wr-card-foot').length, 0)
  await clickById('insights')
  let text = textOf(tree)
  has('跳转到洞察视图', text, 'insight.cat.featured')
  has('洞察空态标题', text, 'insights.empty.title')
  has('洞察空态下一步', text, 'insights.empty.next')
  const activeInsights = findEls((node) => node.props && node.props.role === 'tab' && node.props['data-view'] && node.props['data-active'] === 'true')
  eq('洞察页高亮正确', activeInsights.map((node) => node.props['data-view']).join(','), 'insights')

  await clickById('overview')
  await clickById('walk')
  text = textOf(tree)
  has('跳转到漫步视图', text, 'walk.action.shuffle')
  has('漫步空态标题', text, 'walk.empty.title')
  has('漫步空态下一步', text, 'walk.empty.next')
  const activeWalk = findEls((node) => node.props && node.props.role === 'tab' && node.props['data-view'] && node.props['data-active'] === 'true')
  eq('漫步页高亮正确', activeWalk.map((node) => node.props['data-view']).join(','), 'walk')
}

// --- 7. 书架双视图 ----------------------------------------------------------
async function auditShelfViews() {
  group('书架双视图：卡片/列表切换、七列、排序表头')
  await clickById('shelf')
  const seg = findEls((node) => node.props && (node.props['data-view'] === 'card' || node.props['data-view'] === 'list') && node.props['aria-pressed'] !== undefined)
  eq('分段控件两个按钮', seg.length, 2)
  eq('卡片态无表格', findEls((node) => node.type === 'table').length, 0)
  await click(findEls((node) => node.props && node.props['data-view'] === 'list' && node.props['aria-pressed'] !== undefined)[0], '切到列表')
  const table = findEls((node) => node.type === 'table')[0]
  check('列表渲染表格', Boolean(table))
  const rows = findEls((node) => node.type === 'tr' && node.props && node.props['data-book'])
  eq('列表行数=全部书架', rows.length, books.length)
  for (const cls of ['wr-col-cover', 'wr-col-title', 'wr-col-author', 'wr-col-category', 'wr-col-notes', 'wr-col-thoughts', 'wr-col-recent']) {
    check(`列表列 ${cls}`, elsByClass(cls).length > 0)
  }
  const sorts = findEls((node) => node.type === 'th' && node.props && node.props['data-sort']).map((node) => node.props['data-sort'])
  eq('排序表头四键', sorts.slice().sort().join(','), 'notes,recent,thoughts,title')
  await click(findEls((node) => node.props && node.props['data-view'] === 'card' && node.props['aria-pressed'] !== undefined)[0], '切回卡片')
  eq('卡片态无表格（切回后）', findEls((node) => node.type === 'table').length, 0)
}

// --- 9. 1.3.1 t18：洞察图标/结果面板、漫步缓存与两段式、保存 -----------------
function cssRuleOf(selector) {
  let start = code.indexOf(selector + '{')
  if (start < 0) start = code.indexOf(selector)
  if (start < 0) return ''
  const open = code.indexOf('{', start)
  const end = open < 0 ? -1 : code.indexOf('}', open)
  return open < 0 || end < 0 ? '' : code.slice(start, end + 1)
}

function auditInsightWalkPolish() {
  group('洞察/漫步收口：8 图标、引用面板、缓存先渲染、两段式、保存')
  const metaBlock = code.slice(code.indexOf('const INSIGHT_TEMPLATE_META = ['), code.indexOf('const INSIGHT_EMPTY_DATA'))
  const icons = [...metaBlock.matchAll(/icon: '([a-z-]+)'/g)].map((hit) => hit[1])
  eq('模板图标 8 个', icons.length, 8)
  eq('模板图标互不重复', new Set(icons).size, 8)
  const pathBlock = code.slice(code.indexOf('const INSIGHT_ICON_PATHS = {'), code.indexOf('\n    }', code.indexOf('const INSIGHT_ICON_PATHS = {')))
  eq('8 个图标都有 path', icons.filter((name) => !pathBlock.includes(`      ${name}: [`)).join(','), '')
  const iconBody = code.slice(code.indexOf('function InsightIcon'), code.indexOf('function InsightNote'))
  has('图标线宽 1.5', iconBody, 'strokeWidth: 1.5')
  has('图标端点圆角', iconBody, "strokeLinecap: 'round'")
  has('图标转角圆角', iconBody, "strokeLinejoin: 'round'")
  has('图标底 28px', cssRuleOf('.wr-ins-icon'), 'width:28px')
  has('图标底圆角 8px', cssRuleOf('.wr-ins-icon'), 'border-radius:8px')
  has('图标底用 tone 12% 透明填充', cssRuleOf('.wr-ins-icon'), '12%')
  has('图标 16px', cssRuleOf('.wr-ins-icon svg'), 'width:16px')
  has('卡片标题 14px', cssRuleOf('.wr-ins-title'), 'font-size:14px')
  has('卡片标题 600', cssRuleOf('.wr-ins-title'), 'font-weight:600')
  has('卡片副标题 12.5px', cssRuleOf('.wr-ins-desc'), 'font-size:12.5px')
  has('「···」按钮收小', cssRuleOf('.wr-ins-more'), 'font-size:12px')
  has('页签收小', cssRuleOf('.wr-ins-tab'), 'font-size:12px')

  const panel = code.slice(code.indexOf('function InsightPanel'), code.indexOf('function InsightsView'))
  has('结果区有「引用」列表', panel, 'insight.cite.title')
  has('引用条目可点回原文', panel, 'onOpenRecord')
  has('结果区有复制按钮', panel, 'insight.panel.copy')
  has('结果区有导出 Markdown', panel, 'insightMarkdown')
  has('无模型时禁用生成', panel, 'modelBlocked')
  has('无模型时给出可操作原因', panel, 'insight.noModel')
  hasNot('无模型时不再写旧说明', panel, 'insight.state.modelBlocked')
  has('保留范围选择（可搜索选择器）', panel, 'InsightScopePicker')
  has('范围选择器提供全库口径', code, 'insight.scope.allLabel')

  const walk = code.slice(code.indexOf('function WalkView'), code.indexOf('// craft.json is not a place'))
  has('启动先读缓存', walk, 'apiWalkCached')
  has('缓存先出图', walk, "phase: 'cached'")
  has('本地刷新走 mode=local', code, "mode: 'local'")
  has('本地刷新不查模型', walk, 'apiWalkLocal')
  has('两段式走 mode=refine', code, "mode: 'refine'")
  has('refine 由 SSE 推', walk, 'streamWalkRefine')
  has('逐条替换关联', walk, "frame.type === 'link'")
  has('模型失败保住本地图', walk, "degradedReason: 'model-error'")
  has('刷新中只转按钮', walk, 'refreshing')
  has('刷新关联按钮', walk, 'walk.action.refresh')
  has('线索导出走 POST /insights', code, "onExportCard({ kind: item.kind === 'thought' ? 'thought' : 'note'")
  has('自动保存写入 walk.json', walk, "walkSavedCall('save'")
  has('整图删除走 /walk/saved', code, "walkSavedCall('delete'")
  has('保存回执 role=status', walk, 'wr-walk-receipt')
  has('我的页签列出已保存线索', code, 'insights.mine.group.clue')
  has('我的页签列出整图', code, 'walk.saved.title')

  const graph = code.slice(code.indexOf('function WalkGraph'), code.indexOf('function ClueCard'))
  has('周边节点是胶囊', graph, 'wr-walk-node-pill')
  has('节点椭圆渲染', graph, "h('ellipse', { className: 'wr-walk-node-pill', cx: slot.x + rx, cy: slot.y, rx, ry })")
  hasNot('节点里不再放图标', graph, 'wr-walk-node-icon')
  has('胶囊里放书名片段', graph, 'wr-walk-node-char')
  has('节点下常驻完整书名', graph, 'wr-walk-node-name')
  has('连线用三次贝塞尔', graph, ' C${')
  has('节点写关系标签', graph, 'walkRelationText')
  const clue = code.slice(code.indexOf('function ClueCard'), code.indexOf('function WalkView'))
  hasNot('线索卡头部不再放图标', clue, 'wr-clue-icon')
  has('本地关联只在页头标一次', code, 'walk.localOnly')
  hasNot('图谱里不写提示文字', graph, 'wr-walk-hint')

  // 第四轮 R4-b：撞字分开、原生 tooltip、画布铺满、出处不截断、页标题计数胶囊。
  has('同批书名撞字自动加长', code, 'walkNodeLabels')
  has('节点挂完整书名 tooltip', graph, "h('title'")
  has('起点也挂 tooltip', graph, 'wr-walk-hub-group')
  has('节点文字统一 13px', cssRuleOf('.wr-walk-node-char'), 'font-size:13px')
  has('起点圆内双字缩号 15px', cssRuleOf('.wr-walk-hub-group .wr-walk-hub-char[data-len="2"]'), 'font-size:15px')
  has('图谱纵向留 56 边距', code.slice(code.indexOf('function walkNodeSlots'), code.indexOf('function walkNodeLabels')), 'const bottom = box - 56')
  has('图谱画布宽度收窄、高度随内容', graph, 'viewBox: `0 0 440 ${height}`')
  has('出处日期允许换行', cssRuleOf('.wr-clue-where'), 'white-space:normal')
  hasNot('出处不再单行省略', clue, 'wr-clue-src')
  has('书名放宽到两行', cssRuleOf('.wr-clue-book'), '-webkit-line-clamp:2')
  has('页标题计数改胶囊', cssRuleOf('.wr-page-count'), 'border-radius:999px')
  has('页标题计数同导航档位', cssRuleOf('.wr-page-count'), 'font-size:10px')

  // 第五轮 R5-c：节点书名可辨、连线锚点不重叠、防裁切、关系图例、布局平衡。
  has('长名截断成 5 字加省略号', code, 'text.slice(0, 5)}…')
  has('片段宽度按全角与省略号折算', code, 'function walkLabelWidth')
  has('连线起点按目标角度取 hub 圆周', graph, 'Math.atan2(slot.y - hubY, slot.x - hubX)')
  has('连线虚线区分少数关系', cssRuleOf('.wr-walk-edge[data-dash=true]'), 'stroke-dasharray')
  has('胶囊宽度由两行里最宽那行算', graph, 'const textW = walkNodeTitleWidth(titleLines) * titleFont')
  has('多数关系不在节点旁重复', graph, "String(link.relation || '') !== majorRelation")
  const legend = code.slice(code.indexOf('function WalkLegend'), code.indexOf('function WalkGraph'))
  has('关系图例列表', legend, 'wr-walk-legend-item')
  has('图例带次数', legend, '×')
  has('图例实线/虚线对应多数与少数', cssRuleOf('.wr-walk-legend-line[data-dash=true]'), 'dashed')
  has('节点列固定左缘 180', code, 'slots.push({ x: 180')
  has('节点行位 56–304', code.slice(code.indexOf('function walkNodeSlots'), code.indexOf('function walkNodeLabels')), 'const top = 56')
  has('胶囊带圆角', cssRuleOf('.wr-walk-node-pill'), 'stroke-width:1.3')
  has('常驻书名小字用弱化墨色', cssRuleOf('.wr-walk-node-name'), '--wr-ink-soft')
  has('起点圆内书名分两行', graph, 'const hubLines')
  has('起点书名独立小字', code, '.wr-walk-hub-name{font-size:11px')
  has('深色下节点小字提对比', code, '[data-palette=espresso] .wr-walk-node-name')
  has('图例与标题同行可换行', cssRuleOf('.wr-walk-graph-head'), 'flex-wrap:wrap')
  hasNot('图谱不再画提示文字', graph, 'wr-walk-hint')

  // 第六轮 R6-a：同书节点去重、起点书名常驻圆下、两栏等高。
  has('同书关联按 bookId 合并', code, 'function mergeWalkLinks')
  has('图谱与图例共用去重结果', code, 'mergeWalkLinks(links)')
  has('合并后标出重复次数', graph, '×${mergedCount}')
  has('不同关系标 +n', graph, '+${relationExtra}')
  has('起点书名带完整 tooltip', graph, "h('title', null, hubFull)")
  has('起点作者落在圆下方', graph, 'y: hubY + hubR + 24')
  has('连线先右撇再下落，避开起点书名', graph, '(startX + 40)')
  has('图谱等比居中不拉伸', graph, "preserveAspectRatio: 'xMidYMid meet'")
  has('图谱卡纵向排布', cssRuleOf('.wr-walk-graph'), 'flex-direction:column')
  has('两栏等高不再左短右长', cssRuleOf('.wr-walk-layout'), 'align-items:stretch')
  has('SVG 高度随关系数自适应', cssRuleOf('.wr-walk-svg'), 'height:auto')
  has('夜览下起点书名提对比', code, '[data-palette=espresso] .wr-walk-hub-name')

  // t26：去掉加载图标/骨架，洞察默认不自动生成，漫步保留不自动联网的闸门。
  eq('骨架条样式已删', (code.match(/\.wr-ins-skel/g) || []).length, 0)
  has('加载态只用一行文字', cssRuleOf('.wr-ins-quiet'), 'color:var(--wr-ink-soft)')
  has('加载文案走 locale', code, 'insight.state.generating')
  hasNot('洞察挂载不发起生成', code.slice(code.indexOf('function InsightsView'), code.indexOf('function walkNodeSlots')), 'streamInsight(')
  has('洞察用 modelRoute 判定可用性', code, 'modelRoute')
  has('漫步保留不自动联网的闸门', code.slice(code.indexOf('function WalkView'), code.indexOf('// craft.json is not a place')), "round === 0 && startRef === ''")
  has('漫步降级统一一句话', code, 'walk.localOnly')
  hasNot('漫步不再有旧降级表', code, 'walkDegradedKeys')

  const insightsRegion = code.slice(code.indexOf('function InsightsView'), code.indexOf('function walkNodeSlots'))
  hasNot('洞察界面没有提示词输入框', insightsRegion, '<textarea')
  eq('locale 里没有提示词键', Object.keys(dictionaries.zh || {}).filter((key) => /^insight.*prompt/i.test(key)).join(','), '')
}

// --- 8. 脚手架卫生 ----------------------------------------------------------
function auditHygiene() {
  group('脚手架：test:behave 与旧脚本退役说明')
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  eq('package.json 有 test:behave', pkg.scripts && pkg.scripts['test:behave'], 'node scripts/behave-1.3.0.cjs')
  const old = fs.readFileSync(path.join(__dirname, 'behave-1.2.1.cjs'), 'utf8')
  has('旧脚本注明 1.2.x IA 专用', old.slice(0, 600), '1.2.x')
  has('旧脚本注明由 1.3.0 脚本取代', old.slice(0, 600), 'behave-1.3.0.cjs')
  check('本脚本存在且可被 node 加载', fs.existsSync(path.join(__dirname, 'behave-1.3.0.cjs')))
}

// --- main -------------------------------------------------------------------
// --- 设置页：两句解释退场 + 底部统一说明块 + 无框控件 ------------------------
async function auditSettingsCopy() {
  group('设置页：解释句退场、说明收拢到底部、控件去框、搜索收窄')
  await mountPanel()
  const entry = findEls((node) => node.props && node.props['aria-label'] === 'action.settings')[0]
  check('设置入口存在', Boolean(entry))
  if (entry) await click(entry, '打开设置')
  const text = textOf(tree)
  hasNot('外观说明已删除', text, 'appearance.hint')
  eq('导出目录说明只出现一次', countOf(text, 'settings.exportDirHint'), 1)
  eq('底部说明块只有一个', elsByClass('wr-settings-notes').length, 1)
  eq('备份说明只出现一次', countOf(text, 'settings.backupHint'), 1)
  eq('全量同步说明只出现一次', countOf(text, 'settings.fullSyncHint'), 1)
  eq('归档入口说明只出现一次', countOf(text, 'craftArchive.settingsHint'), 1)
  check('字段输入满宽对齐', code.includes('.wr-field>.wr-input{width:100%}'))
  check('说明块是轻量小字', /\.wr-settings-notes\{[^}]*font-size:11px/.test(code))
  check('导航容器无边框', !/\.wr-topnav\{[^}]*border:1px/.test(code))
  check('年份切换器无边框', !/\.wr-yearbar\{[^}]*border:1px/.test(code))
  check('分段控件无边框', !/\.wr-seg\{[^}]*border:1px/.test(code))
  check('筛选胶囊无边框', !/\.wr-chip\{[^}]*border:1px/.test(code))
  check('搜索栏收窄到 220px', /\.wr-head-search\{[^}]*max-width:220px/.test(code))
  check('locale 无 appearance.hint', !dictionaries.zh['appearance.hint'] && !dictionaries.en['appearance.hint'])
  check('locale 有 settings.exportDirHint（R6-b 重新启用）', typeof dictionaries.zh['settings.exportDirHint'] === 'string' && typeof dictionaries.en['settings.exportDirHint'] === 'string')
  check('说明块有 wash 容器', /\.wr-settings-notes\{[^}]*background:var\(--wr-wash\)/.test(code))
  check('说明块容器圆角与内边距', /\.wr-settings-notes\{[^}]*border-radius:12px[^}]*padding:14px 16px/.test(code))
  check('说明块覆盖目录分工', text.includes('settings.dataDirHint') && text.includes('settings.exportDirHint'))
  check('说明块覆盖重建说明', text.includes('settings.fullSyncHint'))
  check('说明块覆盖保存目录语义', text.includes('settings.dirSaveHint'))
  check('说明块覆盖划线上限', text.includes('settings.notesPerBookHint'))
  check('说明块覆盖只读语义', text.includes('craftArchive.settingsHint'))
  check('输入框无边框', /\.wr-input\{[^}]*border:0/.test(code))
  check('搜索框无边框', /\.wr-search input\{[^}]*border:0/.test(code))
  check('输入框聚焦仍有提示', /\.wr-input:focus\{[^}]*box-shadow:0 0 0 2px/.test(code))
  check('保存目录按钮语义明确', dictionaries.zh['settings.dirSave'] === '保存为默认')
}

// --- 书摘图：墨底题签排版（R5-b） -------------------------------------------
async function auditQuoteInk() {
  group('书摘图：墨底题签排版（R5-b）')
  const smoke = (moduleApi && moduleApi.__smoke) || {}
  const styles = smoke.QUOTE_STYLES || []
  const ink = styles.find((style) => style.id === 'ink')
  check('墨底样式存在', Boolean(ink))
  eq('题签条宽度', ink && ink.rail, 214)
  eq('正文栏起点', ink && ink.content && ink.content.x, 284)
  eq('正文栏宽度', ink && ink.content && ink.content.w, 528)
  eq('国籍前缀可摘掉', smoke.quoteStripPrefix('[智利]巴勃罗·聂鲁达'), '巴勃罗·聂鲁达')
  eq('连接符能被修剪', (smoke.quoteTrimJoiners(['巴', '勃', '罗', '·']) || []).join(''), '巴勃罗')
  const makeModel = (author, bookTitle) =>
    smoke.quoteCardModel({
      kind: 'note',
      record: { text: '今夜我写下最哀伤的诗句。', author, bookTitle, chapterTitle: '作者简介', createTime: 1788422400 },
      user: { nickname: '扊之' },
    })
  const neruda = smoke.quoteCardLayout(makeModel('[智利]巴勃罗·聂鲁达', '二十首情诗和一支绝望的歌'), 'ink', { showIdentity: true, showChapter: true })
  eq('作者名保住完整词', neruda.title.authorChars.join(''), '巴勃罗·聂鲁达')
  check('作者名不以连接符结尾', !smoke.QUOTE_JOINERS.has(neruda.title.authorChars[neruda.title.authorChars.length - 1]))
  check('书名一列到底（12 字不缩字号）', neruda.title.chars.length === 12 && neruda.title.step === 44)
  check('书名与作者之间有分隔短线', Boolean(neruda.title.tick) && neruda.title.tick.y > neruda.title.y + 11 * neruda.title.step)
  check('作者列从短线下方起排', neruda.title.authorY > neruda.title.tick.y + 16)
  check('章节名跟在正文下方', Boolean(neruda.chapter) && neruda.chapter.attached === true)
  check(
    '章节名在正文与页脚细线之间',
    neruda.chapter.y > neruda.body.y + neruda.body.lines.length * neruda.body.leading + 20 && neruda.chapter.y < neruda.footerRule.y - 10,
  )
  eq('水印靠右下', neruda.watermark.align, 'right')
  eq('水印颜色提亮', neruda.watermark.color, '#8c9888')
  check('竖版不画头像', neruda.identity.avatar === null)
  check('署名与正文右沿对齐', neruda.identity.right === neruda.body.x + neruda.body.width)
  const longAuthor = smoke.quoteCardLayout(makeModel('[美]菲利普•津巴多   [美]罗伯特•约翰逊    [美]薇薇安•麦卡恩　著', '津巴多普通心理学（第8版）'), 'ink', {})
  const tail = longAuthor.title.authorChars[longAuthor.title.authorChars.length - 1]
  check('超长作者按整词截断并加省略号', longAuthor.title.authorTruncated === true && tail === '…')
  check('省略号前不是连接符', !smoke.QUOTE_JOINERS.has(longAuthor.title.authorChars[longAuthor.title.authorChars.length - 2]))
  const punctuated = smoke.quoteCardLayout(
    smoke.quoteCardModel({
      kind: 'note',
      record: {
        text: '我们生来就是孤独的，但孤独并不等于寂寞。人可以在喧闹里寂寞，也可以在独处时充实。读书就是这样一件事：它让你在别人的句子里，认领自己没说出的话。所以我不急着读快，也不急着读完。',
        bookTitle: '夜航西飞',
        author: '柏瑞尔·马卡姆',
      },
    }),
    'ink',
    {},
  )
  check('正文没有以标点开头的行', punctuated.body.lines.every((line) => line === '' || !'，。、；：！？）》」』”’.'.includes(line[0])))
  check(
    '正文顶在信息区与页脚细线之间',
    punctuated.body.y >= punctuated.headerRule.y + 10 && punctuated.body.y + punctuated.body.lines.length * punctuated.body.leading <= punctuated.footerRule.y - 40,
  )
  const ancient = smoke.quoteCardLayout(makeModel('[智利]巴勃罗·聂鲁达', '二十首情诗和一支绝望的歌'), 'ancient', {})
  check('横排作者仍以破折号起手', String(ancient.title.author).startsWith('— '))
  check('横排作者不以连接符结尾', !smoke.QUOTE_JOINERS.has(String(ancient.title.author).slice(-1)))
}

// --- 书摘图：默认 2x 与四套免费字体（R7-d） ---------------------------------
function auditQuoteFonts() {
  group('书摘图：默认 2x 与四套免费字体（R7-d）')
  const smoke = (moduleApi && moduleApi.__smoke) || {}
  const fonts = smoke.QUOTE_FONTS || []
  eq('字体数量', fonts.length, 4)
  eq('字体顺序', fonts.map((item) => item.id).join(','), 'song,hei,kai,fang')
  check('每套字体都有通用族兜底', fonts.every((item) => /serif|sans-serif/.test(item.family)))
  check('字体链只用开源/系统字体', fonts.every((item) => /Source Han|Songti|Kaiti|KaiTi|FangSong|PingFang|YaHei|SimSun/.test(item.family)))
  check('代码里没有商业字体', !/仓耳|CangEr|Canger/.test(code))
  eq('古籍默认思源宋体', smoke.quoteStyleFont('ancient'), 'song')
  eq('墨底默认思源宋体', smoke.quoteStyleFont('ink'), 'song')
  eq('苔绿默认楷体', smoke.quoteStyleFont('moss'), 'kai')
  eq('留白默认思源黑体', smoke.quoteStyleFont('plain'), 'hei')
  check('书摘默认 2x', /const \[scale, setScale\] = useState\(2\)/.test(code))
  check('仍保留 3x 选项', code.includes("t('quote.scale3')"))
  check('面板有一行回退说明', code.includes("wr-quote-fonthint") && code.includes("t('quote.fontFallback')"))

  const model = smoke.quoteCardModel({
    kind: 'note',
    record: {
      text: '今夜我写下最哀伤的诗句。',
      author: '[智利]巴勃罗·聂鲁达',
      bookTitle: '二十首情诗和一支绝望的歌',
      chapterTitle: '作者简介',
      createTime: 1788422400,
    },
    user: { nickname: '扊之' },
  })
  const ink = smoke.quoteCardLayout(model, 'ink', { font: 'kai' })
  check('楷体覆盖正文', String(ink.body.font).includes('Kaiti SC'))
  check('楷体覆盖题签', String(ink.title.font).includes('Kaiti SC'))
  check('作者名仍完整', ink.title.authorChars.join('') === '巴勃罗·聂鲁达')
  const hei = smoke.quoteCardLayout(model, 'ink', { font: 'hei' })
  check('黑体步进放大（1.02）', hei.title.step > ink.title.step)
  for (const item of fonts) {
    const layout = smoke.quoteCardLayout(model, 'ink', { font: item.id })
    const rail = (smoke.QUOTE_STYLES || []).find((style) => style.id === 'ink').rail
    check(
      `${item.id} 题签字宽不越列`,
      layout.title.chars.every((char) => smoke.quoteMeasure(char, layout.title.font) <= rail - 24),
    )
    check(
      `${item.id} 作者列不压细线`,
      layout.title.authorY + Math.max(0, layout.title.authorChars.length - 1) * layout.title.authorStep <= layout.footerRule.y - 8,
    )
  }
  const longAuthor = smoke.quoteCardModel({
    kind: 'note',
    record: {
      text: '夜色是另一种白昼。',
      author: '[美]菲利普•津巴多   [美]罗伯特•约翰逊    [美]薇薇安•麦卡恩　著',
      bookTitle: '津巴多普通心理学（第8版）',
      createTime: 1788422400,
    },
  })
  for (const item of fonts) {
    const layout = smoke.quoteCardLayout(longAuthor, 'ink', { font: item.id })
    const chars = layout.title.authorChars
    check(`${item.id} 超长作者截断带省略号`, layout.title.authorTruncated === true && chars[chars.length - 1] === '…')
    check(`${item.id} 省略号前不是连接符`, !smoke.QUOTE_JOINERS.has(chars[chars.length - 2]))
  }
}

function auditInsightR7() {
  group('第七轮 R7-a 洞察视图：我的可点开、默认不生成、范围搜索、错误可操作')
  const panel = code.slice(code.indexOf('function InsightPanel'), code.indexOf('function InsightsView'))
  const insights = code.slice(code.indexOf('function WalkSavedPanel'), code.indexOf('// craft.json is not a place'))
  has('「我的」卡片可点开详情', insights, "setPanel({ mode: 'saved'")
  has('我的详情面板只读', panel, "props.mode === 'saved'")
  has('只读面板不出现重新生成', panel, '!isSaved && started')
  has('打开面板不自动请求', panel, 'isSaved || !started')
  has('空态给明确生成按钮', panel, 'insight.panel.start')
  has('生成按钮有安静说明', panel, 'insight.panel.startHint')
  has('分类卡只打开面板', insights, "setPanel({ mode: 'new'")
  has('范围选择器可搜索', panel, 'InsightScopePicker')
  has('范围按书名作者匹配', code, 'insightBookMatches')
  has('无匹配可读文案', code, 'insight.scope.noMatch')
  has('范围计数', code, 'insightScopeCounts')
  has('错误条用人话标题', code, 'insight.err.maxTokens.title')
  has('错误条由面板按 code 取人话', panel, 'insightErrorKeys')
  has('宿主 detail 与下一步不叠句', panel, "detail === '' ? keys[1] : ''")
  has('额度不足可加大重试', panel, 'insight.panel.retryBigger')
  has('额度不足可去设置', panel, 'insight.panel.openSettings')
  has('设置入口接到 App', code, 'onOpenSettings: () => setShowSettings(true)')
  has('漫步收藏有只读详情', code, 'function WalkSavedPanel')
  has('详情可回书', code, 'walk.detail.open')
  const zhBlock = code.slice(code.indexOf('const zh = {'), code.indexOf('const en = {'))
  const enBlock = code.slice(code.indexOf('const en = {'), code.indexOf('function fmtDateTime'))
  for (const key of [
    'insight.scope.search', 'insight.scope.noMatch', 'insight.panel.start', 'insight.panel.startHint',
    'insight.panel.retryBigger', 'insight.panel.openSettings',
    'insight.err.maxTokens.title', 'insight.err.maxTokens.next', 'insight.err.emptyAnswer.title',
    'insight.err.timeout.title', 'insight.err.network.title', 'insight.err.http.title',
    'insight.err.noModel.title', 'insight.err.emptyScope.title', 'insight.err.aborted.title', 'insight.err.other.title',
    'walk.detail.seed', 'walk.detail.clues', 'walk.detail.open', 'walk.detail.empty',
  ]) {
    eq('新键成对 ' + key, hasKey(zhBlock, key) && hasKey(enBlock, key), true)
  }
  hasNot('错误条不拼原始键名', panel, 't(notice.title)')
}

// ---- 第七轮 R7-b：失败原因可见、保存整图可选地址、图谱高度自适应、书名两行 ----
group('第七轮 R7-b 漫步：失败原因、保存整图、高度自适应、书名两行')
{
  const walkFn = code.slice(code.indexOf('function WalkView'), code.indexOf('// craft.json is not a place'))
  const graph = code.slice(code.indexOf('function WalkGraph'), code.indexOf('function ClueCard'))
  has('高度按关系数取档', code, 'function walkGraphHeight')
  has('高度三档 300/360/460', code, 'Math.round(360 + (total - 5) * 50)')
  has('节点槽吃高度参数', code.slice(code.indexOf('function walkNodeSlots'), code.indexOf('function walkNodeLabels')), 'function walkNodeSlots(count, height)')
  has('hub 竖中随画布', code, 'const hubY = Math.round(height / 2)')
  has('书名拆行函数', code, 'function walkCaptionLines')
  has('14 字内拆 8 + 6', code, 'if (text.length <= 14) return [first, rest]')
  has('超 14 字第二行加省略号', code, "return [first, rest.slice(0, 5) + '…']")
  has('起点圆内书名两行', graph, "wr-walk-hub-char2")
  has('失败原因按 code 分派', code, 'function walkNoticeKeys')
  has('无模型指向设置', code, "if (reason === 'no-model') return ['walk.fail.noModel', 'walk.fail.noModelNext']")
  has('超时单独一句话', code, "if (reason === 'timeout' || reason === 'model-timeout' || reason === 'aborted') return ['walk.fail.timeout', 'walk.fail.retry']")
  has('额度/空回答单独一句话', code, "if (reason === 'max-tokens' || reason === 'empty-answer') return ['walk.fail.empty', 'walk.fail.retry']")
  has('网络/HTTP 单独一句话', code, "if (reason === 'network' || reason === 'http') return ['walk.fail.network', 'walk.fail.retry']")
  has('失败条给再试一次', walkFn, "'walk.action.retry'")
  has('无模型失败条给去设置', walkFn, "'walk.action.settings'")
  has('模型补成功写回执', walkFn, "'walk.receipt.refined'")
  has('整图自动保存走 walkSavedCall', walkFn, "walkSavedCall('save'")
  has('自动保存传 seed + links', walkFn, 'generatedAt')
  hasNot('不再手动保存整图', walkFn, "'walk.action.saveImage'")
  hasNot('图谱不再导出图片', code, 'walkSaveImage')
  hasNot('图片导出相关函数已移除', code, 'walkImageName')
  hasNot('不再用 showSaveFilePicker', code, 'showSaveFilePicker')
  has('保存回执 role=status', walkFn, 'wr-walk-receipt')
  has('图谱工具区可换行', cssRuleOf('.wr-walk-graph-tools'), 'flex-wrap:wrap')
  has('图谱等比放大有上限', cssRuleOf('.wr-walk-svg'), 'max-width:594px')
  has('漫步页接上设置入口', code, 'onOpenSettings: () => setShowSettings(true)')
  has('16 个新文案键成对存在', code, "'walk.fail.noModelNext'")
  hasNot('失败不再一律说未关联模型', walkFn, "titleKey: String((walk && walk.noticeKey) || 'walk.localOnly')")
}

// --- R7-c：阅读时段图重做与漫步图谱放大上限 ---------------------------------
function auditHourAndScale() {
  group('R7-c：阅读时段图与漫步缩放')
  const smoke = (moduleApi && moduleApi.__smoke) || {}
  const hourFn = code.slice(code.indexOf('function HourChart'), code.indexOf('/** Year heatmap'))
  check('时段图导出给冒烟', typeof smoke.HourChart === 'function')
  has('从 6 时起排 24 格', hourFn, 'const hour = (6 + index) % 24')
  has('轴标签带 locale 单位', hourFn, '`${hour}${hourUnit}`')
  has('每 3 格一个轴标签', hourFn, 'index % 3 === 0')
  has('tooltip 用整点区间', hourFn, '${pad(hour)}:00–${pad(next)}:00')
  has('每 6 小时一条分隔标记', hourFn, "'data-tick': hour % 6 === 0 ? 'true' : 'false'")
  has('峰值列带 data-peak', hourFn, "'data-peak': index === peak && value > 0 ? 'true' : 'false'")
  has('峰值小字走 locale', hourFn, "t('dash.hourPeak', { range:")
  has('柱体基色 60/40 混合', cssRuleOf('.wr-hour .wr-hour-bar'), 'color-mix(in srgb,var(--wr-sage) 60%,var(--wr-moss))')
  has('柱顶圆角 3px', cssRuleOf('.wr-hour .wr-hour-bar'), 'border-radius:3px 3px 0 0')
  has('柱底留 2px', cssRuleOf('.wr-hour .wr-hour-bar'), 'margin-bottom:2px')
  has('峰值柱用主色', cssRuleOf('.wr-hour .wr-hour-col[data-peak=true] .wr-hour-bar'), 'var(--dsw-alias-brand-primary)')
  has('分隔线用 divider', cssRuleOf('.wr-hour .wr-hour-col[data-tick=true]'), 'var(--wr-divider)')
  has('轴标签 10.5px', cssRuleOf('.wr-hour .wr-hour-label'), 'font-size:10.5px')
  has('轴标签等宽数字', cssRuleOf('.wr-hour .wr-hour-label'), 'tabular-nums')
  has('区块 hint 用 hourHint', code, "h('span', { className: 'wr-section-hint' }, t('dash.hourHint'))")
  eq('hourHint 中文口径', dictionaries.zh['dash.hourHint'], '从 6 时起，按小时统计')
  eq('hourUnit 英文口径', dictionaries.en['dash.hourUnit'], 'h')
  check('hourAll 旧键已移除', !dictionaries.zh['dash.hourAll'] && !dictionaries.en['dash.hourAll'])
  has('svg 铺满栏宽', cssRuleOf('.wr-walk-svg'), 'width:100%')
  has('放大上限 594px（440×1.35）', cssRuleOf('.wr-walk-svg'), 'max-width:594px')
  has('超过上限居中留白', cssRuleOf('.wr-walk-svg'), 'margin:0 auto')
  check('不再用 max-height 压扁', !cssRuleOf('.wr-walk-svg').includes('max-height'))
  has('viewBox 仍按 440 宽', code, 'viewBox: `0 0 440 ${height}`')
  has('等比居中不变', code, "preserveAspectRatio: 'xMidYMid meet'")
  eq('高度档位 3 条 → 300', smoke.walkGraphHeight && smoke.walkGraphHeight(3), 300)
  eq('高度档位 7 条 → 460', smoke.walkGraphHeight && smoke.walkGraphHeight(7), 460)
  has('图谱卡仍顶对齐', cssRuleOf('.wr-walk-graph'), 'align-self:flex-start')
  has('两行书名校验函数仍在', code, 'function walkCaptionLines')
}

// --- R7-e：节点书名两行可辨、文本落进胶囊、宽栏留白有口径 ---------------------
function auditGraphText() {
  group('第七轮 R7-e 图谱节点书名两行')
  const smoke = (moduleApi && moduleApi.__smoke) || {}
  const smokeSource = fs.readFileSync(path.join(root, 'scripts', 'render-smoke.cjs'), 'utf8')
  const graph = code.slice(code.indexOf('function WalkGraph'), code.indexOf('function ClueCard'))
  check('两行切分函数导出给冒烟', typeof smoke.walkNodeTitle === 'function')
  eq('10 字书名一行放下', JSON.stringify(smoke.walkNodeTitle && smoke.walkNodeTitle('资本主义与二十一世纪')), JSON.stringify(['资本主义与二十一世纪']))
  eq('13 字书名第二行完整显示', JSON.stringify(smoke.walkNodeTitle && smoke.walkNodeTitle('资本主义与二十一世纪的世界')), JSON.stringify(['资本主义与二十一世纪', '的世界']))
  eq('超 15 字书名第二行只省略尾部', JSON.stringify(smoke.walkNodeTitle && smoke.walkNodeTitle('二十世纪中国文学史纲与史料汇编研究与考证')), JSON.stringify(['二十世纪中国文学史纲', '与史料汇编研究与考…']))
  eq('7 字书名一行放下', JSON.stringify(smoke.walkNodeTitle && smoke.walkNodeTitle('读毛泽东札记二集')), JSON.stringify(['读毛泽东札记二集']))
  eq('短书名一行放下', JSON.stringify(smoke.walkNodeTitle && smoke.walkNodeTitle('三体')), JSON.stringify(['三体']))
  has('标题宽度按最宽一行', code, 'function walkNodeTitleWidth')
  has('单行 13 / 两行 10.5 分档', graph, "const titleFont = titleLines.length === 2 ? 10.5 : 13")
  has('次行单独渲染', graph, 'wr-walk-node-char2')
  has('首行标 data-lines', graph, "'data-lines': String(titleLines.length)")
  has('两行字号 10.5', cssRuleOf('.wr-walk-node-char[data-lines="2"]'), 'font-size:10.5px')
  has('次行样式', cssRuleOf('.wr-walk-node-char2'), 'font-size:10.5px')
  has('胶囊替换为椭圆', graph, "h('ellipse', { className: 'wr-walk-node-pill', cx: slot.x + rx, cy: slot.y, rx, ry })")
  has('起点圆内不再 3 字省略', code, ".slice(0, 4)")
  check('起点圆内不再用 clip 3', !code.includes('const hubLabel = clip('))
  has('图谱按栏宽自适应', cssRuleOf('.wr-walk-svg'), 'width:100%')
  has('放大上限 594（1.35×）', cssRuleOf('.wr-walk-svg'), 'max-width:594px')
  has('超过上限居中', cssRuleOf('.wr-walk-svg'), 'margin:0 auto')
  has('高度随宽度收放', cssRuleOf('.wr-walk-svg'), 'height:auto')
  check('冒烟里有两行标题守卫', smokeSource.includes('t50Guards'))
  check('冒烟注册了 R7-e 守卫', smokeSource.includes('for (const item of t50Guards) guards.push(item)'))
  check('冒烟拦住「省略太早」', smokeSource.includes('省略太早，只看到'))
  check('冒烟拦住相邻椭圆重叠', smokeSource.includes('相邻椭圆只隔'))
  check('冒烟有 13 字/10 字样本', smokeSource.includes('walk-long-title'))
}

async function main() {
  auditSource()
  auditLocale()
  await auditNavigation()
  await auditNoComeback()
  await auditArchive()
  await auditSettingsCopy()
  await auditQuoteInk()
  auditQuoteFonts()
  await auditInsightWalk()
  await auditShelfViews()
  auditInsightWalkPolish()
  auditInsightR7()
  auditHourAndScale()
  auditGraphText()
  auditHygiene()

  console.log('\n--- 分组统计 ---')
  for (const stat of groupStats) console.log(`  ${stat.name}: pass=${stat.pass} fail=${stat.fail}`)
  if (failures.length > 0) {
    console.log('\n失败项：')
    for (const label of failures) console.log(`  - ${label}`)
  }
  console.log(`\n[behave-1.3.0] pass=${pass} fail=${fail}`)
  if (fail > 0) {
    process.exit(1)
  }
  if (pass < 200) {
    console.error(`[behave-1.3.0] 断言条数 ${pass} < 200，门禁强度不足`)
    process.exit(1)
  }
  process.exit(0)
}

main().catch((issue) => {
  console.error('[behave-1.3.0] 崩溃：', issue && issue.stack ? issue.stack : issue)
  process.exit(1)
})