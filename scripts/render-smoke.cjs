// 渲染冒烟测试：用极简 hooks 运行时把客户端的各个视图真跑一遍。
// 目的：在没有浏览器（GUI 需要登录 URL）的情况下，抓住组件里的引用错误、
// 空数据崩溃、map 未保护等问题。用法：node scripts/render-smoke.cjs
const fs = require('fs')
const os = require('os')
const path = require('path')
const vm = require('vm')

const root = path.join(__dirname, '..')
const code = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
// 需要一个已经同步过的数据集；可用 WEREAD_DATA 指到别处（例如测试夹具）。
const dataPath = process.env.WEREAD_DATA || path.join(os.homedir(), '.dsh', 'weread-gather', 'data.json')
const dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8'))

// --- 极简 React 兼容层 -------------------------------------------------------
function makeH() {
  return function h(type, props, ...children) {
    const merged = Object.assign({}, props || {})
    if (children.length === 1) merged.children = children[0]
    else if (children.length > 1) merged.children = children
    return { type, props: merged }
  }
}

let hookSeeds = []
let hookIndex = 0
// Setters are no-ops here (nothing re-renders), but recording them lets a guard
// tell "this button calls setState" from "this button does nothing".
let smokeSetters = []
function resetHooks(seeds) {
  hookSeeds = seeds || []
  hookIndex = 0
  smokeSetters = []
}
const ReactShim = {
  Fragment: '__fragment__',
  createElement: makeH(),
  useState(initial) {
    const at = hookIndex
    const seeded = hookSeeds[hookIndex]
    hookIndex += 1
    return [
      seeded === undefined ? initial : seeded,
      (updater) => {
        smokeSetters.push({ at, updater })
      },
    ]
  },
  useRef(initial) {
    return { current: initial }
  },
  useEffect() {},
  useLayoutEffect() {},
  useMemo(fn) {
    return fn()
  },
  useCallback(fn) {
    return fn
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

// --- 极简 DOM / fetch 桩 -----------------------------------------------------
function stubElement() {
  const node = {
    style: { setProperty() {} },
    dataset: {},
    children: [],
    textContent: '',
    innerHTML: '',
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

const payload = {
  ok: true,
  hasData: true,
  updatedAt: dataset.updatedAt,
  books: dataset.books,
  categories: dataset.categories,
  archives: dataset.archives || [],
  shelfTotal: dataset.shelfTotal,
  notes: dataset.notes,
  thoughts: dataset.thoughts,
  dashboard: dataset.dashboard,
  warnings: dataset.warnings || [],
  counts: { books: dataset.books.length, notes: dataset.notes.length, thoughts: dataset.thoughts.length, booksWithNotes: 0 },
}
const statePayload = {
  ok: true,
  configured: true,
  fromEnv: true,
  maskedKey: 'wrk-…5gAA',
  hasData: true,
  updatedAt: dataset.updatedAt,
  counts: payload.counts,
  maxBooks: 60,
  notesPerBook: 200,
  metaLimit: 400,
  dir: 'D:/tmp',
  sync: { running: false },
}

let loaded = null
let loadedModule = null
const exportPreview = {
  ok: true,
  markdown: [
    '---',
    'title: "示例书"',
    'author: "示例作者"',
    'source: "weread"',
    'exportedAt: "2026-11-08T19:00:00+08:00"',
    'excerptCount: 1',
    'thoughtCount: 1',
    'containsAI: false',
    '---',
    '',
    '# 示例书',
    '',
    '*示例作者*',
    '',
    '## 第一章',
    '',
    '> 原文只有一行。',
    '> — 2026-07-28 12:52',
    '',
    '**想法**（2026-07-28 12:55）',
    '',
    '这里是我的想法。',
  ].join('\n'),
  filename: '示例书 - 示例作者.md',
  exportId: 'weread:book/1',
  contentHash: 'sha256:0000',
  excerpts: 1,
  thoughts: 1,
  books: 1,
  bytes: 512,
}
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: async (url) => {
    const text = String(url)
    let body = payload
    if (text.includes('/state')) body = statePayload
    else if (text.includes('/export/dir')) body = { ok: true, dir: 'D:/tmp/exports', exists: true }
    else if (text.includes('/export')) body = exportPreview
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }
  },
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
        loaded = entry
        loadedModule = entry.factory(sandbox.require)
        return loadedModule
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

if (!loaded) {
  console.error('FAIL: client.js never called window.__ModuleLoader__.load')
  process.exit(1)
}

// --- 注册 & 渲染 -------------------------------------------------------------
const registrations = []
// F-35：默认渲染文本里出现的是 locale key（断言好写），但「标签是不是中文、
// 有没有把 src.xxx 直接印出来」这类事故只有用真实文案才看得见，所以留一个开关。
let localeText = false
const localeDictionaries = {}
const drawCalls = []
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
    register(namespace, dictionaries) {
      // F-32：把真实字典留下来。渲染文本里出现的是 locale key，但「AI 那条含 AI」这句话
      // 只有在真实文案上才有意义，所以这里既断言 pack 的返回值，也断言上架的那句中文。
      if (dictionaries && typeof dictionaries === 'object') {
        localeDictionaries.zh = dictionaries.zh || localeDictionaries.zh
        localeDictionaries.en = dictionaries.en || localeDictionaries.en
      }
    },
    bind() {
      return (key, params) => {
        if (localeText) {
          const template = (localeDictionaries.zh || {})[key]
          if (typeof template === 'string') {
            if (!params) return template
            return template.replace(/\{(\w+)\}/g, (all, name) => (params[name] === undefined ? all : String(params[name])))
          }
        }
        return params ? `${key}(${Object.values(params).join(',')})` : key
      }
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

loadedModule.apply(ctx)
console.log('[register] count=%d ids=%s', registrations.length, registrations.map((r) => r.registration.id || r.registration.key).join(','))

const panel = registrations.find((r) => r.registration.key === 'weread')
if (!panel) {
  console.error('FAIL: no main panel registered for key "weread"')
  process.exit(1)
}

function renderNode(node, depth, out) {
  if (node === null || node === undefined || node === false || node === true) return
  if (typeof node === 'string' || typeof node === 'number') {
    out.text += String(node.length > 120 ? `${String(node).slice(0, 120)}…` : node)
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) renderNode(child, depth, out)
    return
  }
  const type = node.type
  const props = node.props || {}
  if (type === '__fragment__') {
    renderNode(props.children, depth, out)
    return
  }
  if (typeof type === 'function') {
    out.components.add(type.name || 'anonymous')
    const rendered = type(props)
    renderNode(rendered, depth + 1, out)
    return
  }
  if (typeof type === 'string') {
    out.tags[type] = (out.tags[type] || 0) + 1
    // 结构断言（F1 置灰、F3 可点 chip）需要读属性，文字探针对它们无能为力。
    if (out.elements) out.elements.push({ tag: type, props })
    renderNode(props.children, depth, out)
    return
  }
  // React 元素形状兜底（万一内部用了 React.createElement 的其它来源）
  if (node.$$typeof && props.children !== undefined) renderNode(props.children, depth, out)
}

function renderPanel(label, seeds) {
  resetHooks(seeds)
  const out = { text: '', tags: {}, components: new Set(), elements: [] }
  try {
    const tree = panel.component({})
    renderNode(tree, 0, out)
    drawCalls.push({ label, ok: true, text: out.text, tags: Object.keys(out.tags).length, nodes: Object.values(out.tags).reduce((a, b) => a + b, 0), textLength: out.text.length, components: [...out.components].join(','), elements: out.elements })
    console.log('[render] %s ok tags=%d nodes=%d text=%d components=%s', label, Object.keys(out.tags).length, Object.values(out.tags).reduce((a, b) => a + b, 0), out.text.length, [...out.components].join(','))
    return tree
  } catch (error) {
    drawCalls.push({ label, ok: false, error: String(error && error.stack ? error.stack.split('\n').slice(0, 4).join(' | ') : error) })
    console.error('[render] %s FAILED %s', label, error && error.stack ? error.stack.split('\n').slice(0, 6).join('\n') : error)
    return null
  }
}

const anyBook = dataset.books.find((book) => (book.noteCount || 0) + (book.reviewCount || 0) > 0) || dataset.books[0]

// 写作侧（craft.json）的样例：形状与 GET /craft 完全一致，来源 id 全部取自
// 真实 dataset，所以「来源」chip 能解析出原文而不是 id。
const EMPTY_CRAFT_FIXTURE = { hasCraft: false, revision: 0, updatedAt: 0, counts: { responses: 0, materials: 0, topics: 0, works: 0 }, responses: [], materials: [], topics: [], works: [], relations: [], threads: [], bookIndex: [] }
function smokeCraft() {
  const stamp = Math.floor(Date.now() / 1000) - 3600
  const book = anyBook || { bookId: 'weread:book/1', title: '书名', author: '作者' }
  const note = (dataset.notes || []).find((item) => item.bookId === book.bookId) || (dataset.notes || [])[0] || { id: 'n_1', text: '划线原文', bookId: book.bookId }
  const thought = (dataset.thoughts || []).find((item) => item.bookId === book.bookId) || (dataset.thoughts || [])[0] || null
  const responseId = 'r_smoke1'
  const materialId = 'm_smoke1'
  const topicId = 't_smoke1'
  const workId = 'w_smoke1'
  return {
    hasCraft: true,
    revision: 7,
    updatedAt: stamp,
    counts: { responses: 1, materials: 1, topics: 1, works: 1 },
    responses: [{
      id: responseId,
      bookId: book.bookId,
      bookTitle: book.title,
      author: book.author || '',
      sourceIds: [`note:${note.id}`],
      text: '这句回应是从对话里采纳下来的。',
      origin: 'think',
      containsAI: true,
      model: 'gpt-4o-mini',
      promptVersion: 'think-v1',
      adoptedAt: stamp - 600,
      createdAt: stamp - 600,
    }],
    materials: [{
      id: materialId,
      type: '金句',
      text: note.text || '素材正文',
      bookId: book.bookId,
      bookTitle: book.title,
      author: book.author || '',
      sourceIds: [`note:${note.id}`],
      authorType: 'ai',
      origin: 'craft',
      containsAI: true,
      verification: { status: 'ok', checkedAt: stamp, hash: 'abc123', snapshot: (note.text || '').slice(0, 40) },
      createdAt: stamp,
      updatedAt: stamp,
    }],
    topics: [{
      id: topicId,
      statement: '想写清楚「为什么读过的书记不住」这件事。',
      materialIds: [materialId],
      bookIds: [book.bookId],
      gapNote: '还缺一组反例。',
      candidates: [],
      createdAt: stamp,
      updatedAt: stamp,
    }],
    works: [{
      id: workId,
      title: '为什么读过的书记不住',
      status: 'draft',
      exportId: `craft:work/${workId}`,
      containsAI: true,
      paragraphs: [{
        id: 'p_smoke1',
        text: '第一段：先把问题摆出来。',
        sourceIds: [`material:${materialId}`],
        ai: true,
        aiOriginIds: [responseId],
        editedAt: 0,
      }],
      createdAt: stamp,
      updatedAt: stamp,
      confirmedAt: 0,
    }],
    // 1.2.2：素材/选题还在文件里（旧作品的溯源链要用），但界面不再显示它们。
    // 夹具故意留着这两类数据，这样「时间线/链路/计数里没有它们」是可验证的。
    bookIndex: [{
      bookId: book.bookId,
      bookTitle: book.title,
      author: book.author || '',
      counts: { responses: 1, materials: 1, topics: 1, works: 1 },
      cached: true,
    }],
    relations: [],
    threads: [],
  }
}
// 一本书的素材 + 另一本书的素材被同一篇初稿引用：时间线上这条必须降级成「跨书」。
function crossCraft() {
  const base = smokeCraft()
  const other = 'weread:book/888888888'
  const material = base.materials[0]
  base.materials = base.materials.concat([Object.assign({}, material, { id: 'm_smoke2', bookId: other, bookTitle: '另一本书' })])
  const work = base.works[0]
  base.works = [Object.assign({}, work, {
    id: 'w_smoke2',
    title: '跨两本书的初稿',
    paragraphs: work.paragraphs.concat([{
      id: 'p_smoke2',
      text: '第二段：引另一本书。',
      sourceIds: ['material:m_smoke2'],
      ai: false,
      aiOriginIds: [],
      editedAt: 0,
    }]),
  })].concat(base.works)
  return base
}
// 时间线夹具：三个月、四种动作、一条没有书归属、一篇跨两本书的稿子。
// 时间写死，月份分组才是可断言的（不跟着今天跑）。
function timelineFixture() {
  const at = (iso) => Math.floor(Date.parse(iso) / 1000)
  const bookA = { bookId: 'weread:book/T1', title: '时间线之书', author: '作者甲' }
  const bookB = { bookId: 'weread:book/T2', title: '另一本', author: '作者乙' }
  const data = {
    books: [bookA, bookB],
    notes: [],
    thoughts: [
      { id: 'th_t1', bookId: bookA.bookId, chapterName: '第一卷', content: '三月的想法：把整段文字放上来，看它会不会在第二行被截断。'.repeat(2), createTime: at('2026-03-05T10:20:00Z') },
      { id: 'th_t2', bookId: bookA.bookId, chapterName: '第二卷', content: '一月的想法。', createTime: at('2026-01-09T08:05:00Z') },
      { id: 'th_t3', bookId: '', chapterName: '', content: '没有书归属的想法。', createTime: at('2026-01-02T09:00:00Z') },
    ],
    counts: { notes: 0, thoughts: 3 },
  }
  const craft = {
    hasCraft: true,
    revision: 3,
    updatedAt: at('2026-03-06T00:00:00Z'),
    counts: { responses: 3, materials: 0, topics: 0, works: 2 },
    responses: [{
      id: 'r_t1',
      bookId: bookA.bookId,
      bookTitle: bookA.title,
      author: bookA.author,
      sourceIds: [],
      text: '采纳的一句回应。',
      origin: 'think',
      containsAI: true,
      model: 'gpt-4o-mini',
      promptVersion: 'think-v1',
      adoptedAt: at('2026-03-06T21:40:00Z'),
      createdAt: at('2026-03-06T21:40:00Z'),
    }, {
      id: 'r_t2',
      bookId: bookB.bookId,
      bookTitle: bookB.title,
      author: bookB.author,
      sourceIds: [],
      text: '另一本书里采纳的回应。',
      origin: 'think',
      containsAI: true,
      model: 'gpt-4o-mini',
      promptVersion: 'think-v1',
      adoptedAt: at('2026-01-20T10:00:00Z'),
      createdAt: at('2026-01-20T10:00:00Z'),
    }, {
      id: 'r_t3',
      bookId: '',
      bookTitle: '',
      author: '',
      sourceIds: [],
      text: '没有书归属的一句回应。',
      origin: 'think',
      containsAI: false,
      model: '',
      promptVersion: 'think-v1',
      adoptedAt: at('2026-02-02T10:00:00Z'),
      createdAt: at('2026-02-02T10:00:00Z'),
    }],
    materials: [],
    topics: [],
    works: [
      // 更新更早的那篇更新，默认选中它是第一次；从时间线点它时 focusWorkId 必须赢。
      { id: 'w_t1', title: '单书初稿', status: 'confirmed', exportId: 'craft:work/w_t1', containsAI: false, paragraphs: [{ id: 'p_t1', text: '单书的一段。', sourceIds: ['note:n_t1'], ai: false, aiOriginIds: [], editedAt: 0 }], createdAt: at('2026-02-20T11:00:00Z'), updatedAt: at('2026-02-20T11:00:00Z'), confirmedAt: at('2026-02-20T11:30:00Z') },
      { id: 'w_t2', title: '跨两本书的初稿', status: 'draft', exportId: 'craft:work/w_t2', containsAI: false, paragraphs: [{ id: 'p_t2', text: '两本书的一段。', sourceIds: ['note:n_t1', 'note:n_t2'], ai: false, aiOriginIds: [], editedAt: 0 }], createdAt: at('2026-02-11T09:00:00Z'), updatedAt: at('2026-02-11T09:00:00Z'), confirmedAt: 0 },
    ],
    bookIndex: [],
    relations: [],
    threads: [],
  }
  const bookIdOf = (sourceId) => {
    const id = String(sourceId || '')
    if (id === 'note:n_t1') return bookA.bookId
    if (id === 'note:n_t2') return bookB.bookId
    return ''
  }
  return { data, craft, bookIdOf }
}
// 已存下来的关系：对照行上的标签要能读回来（改标签、删除都靠它）。
function relatedCraft() {
  const base = smokeCraft()
  const noteId = String(base.responses[0].sourceIds[0] || '').split(':')[1] || ''
  base.relations = [{
    id: 'rel_smoke1',
    bookId: base.bookIndex[0].bookId,
    from: { kind: 'note', id: noteId },
    to: { kind: 'thought', id: 'th_smoke1' },
    label: '呼应',
    reason: '都在说诗先给人画面。',
    origin: 'ai',
    createdAt: base.updatedAt,
  }]
  return base
}
// 我的阅读脉络：一条线索 = 一串已确认的关系。证据必须落到真实记录上，
// 校验靠的就是这两个 Map —— 编号对不上时，那一整条线索都不该出现。
function threadsCraft() {
  const base = relatedCraft()
  const relation = base.relations[0]
  base.responses = base.responses.concat([{
    id: 'r_smoke2',
    bookId: base.bookIndex[0].bookId,
    bookTitle: base.bookIndex[0].bookTitle,
    author: '',
    sourceIds: [`note:${relation.from.id}`],
    text: '我读诗的时候，先要一个画面。',
    origin: 'think',
    containsAI: true,
    model: 'gpt-4o-mini',
    promptVersion: 'think-v1',
    adoptedAt: base.updatedAt,
    createdAt: base.updatedAt,
  }])
  base.threads = [{
    id: 'th_smoke1',
    bookId: base.bookIndex[0].bookId,
    title: '读诗时我总先要一个画面',
    why: '两次都停在「先看见」这件事上。',
    relationIds: [relation.id],
    coverage: { chapters: ['开场白'], notes: 3, thoughts: 1, hasFullText: false },
    createdAt: base.updatedAt,
    updatedAt: base.updatedAt,
  }]
  return base
}
// StudyPanel 的 useState 调用顺序（改动 client.js 里那段 state 声明时必须同步这里）：
// state, data, error, view, activeBookId, bookTab, query, showSettings, showArchive, booting, craft, craftState, craftError, scopeBookId
function seeds(input) {
  const it = input || {}
  return [
    it.state === undefined ? statePayload : it.state,
    it.data === undefined ? payload : it.data,
    it.error === undefined ? '' : it.error,
    it.view === undefined ? 'overview' : it.view,
    it.bookId === undefined ? '' : it.bookId,
    it.bookTab === undefined ? 'notes' : it.bookTab,
    it.query === undefined ? '' : it.query,
    it.showSettings === undefined ? false : it.showSettings,
    it.showArchive === undefined ? false : it.showArchive,
    it.booting === undefined ? false : it.booting,
    it.craft === undefined ? smokeCraft() : it.craft,
    it.craftState === undefined ? 'ready' : it.craftState,
    it.craftError === undefined ? '' : it.craftError,
    it.scopeBookId === undefined ? '' : it.scopeBookId,
  ]
}
const seedBase = (view, extra) => seeds({ view, bookId: extra && extra.bookId, query: extra && extra.query })

renderPanel('overview', seedBase('overview'))
renderPanel('shelf', seedBase('shelf'))
// 1.3.0：书架双视图。列表态由宿主 config 里的 shelfView 决定，缺省/非法一律卡片。
renderPanel('shelf-list', seeds({ view: 'shelf', state: Object.assign({}, statePayload, { shelfView: 'list' }) }))
renderPanel('shelf-card', seeds({ view: 'shelf', state: Object.assign({}, statePayload, { shelfView: 'card' }) }))
renderPanel('notes', seedBase('notes'))
renderPanel('notes-scoped', seeds({ view: 'notes', scopeBookId: anyBook.bookId }))
renderPanel('thoughts', seedBase('thoughts'))
renderPanel('thoughts-scoped', seeds({ view: 'thoughts', scopeBookId: anyBook.bookId }))
renderPanel('book', seedBase('book', { bookId: anyBook.bookId }))
renderPanel('search', seedBase('shelf', { query: '中国' }))
renderPanel('setup(no key)', seeds({ state: Object.assign({}, statePayload, { configured: false }), data: null }))
renderPanel('empty(no data)', seeds({ state: Object.assign({}, statePayload, { hasData: false }), data: null }))
renderPanel('error-banner', seeds({ error: '网络开小差了' }))
renderPanel('sync-running', seeds({ state: Object.assign({}, statePayload, { sync: { running: true, phase: 'meta', label: '补全书籍信息', done: 120, total: 400, message: '已补全 120/400 本' } }) }))
// 1.2.2：CREATE 只剩作品；素材篮与选题板退场，所以它们不再有面板视图。
const smoke = loadedModule.__smoke || {}
// 1.3.0：一级导航六页。AI 洞察与随机漫步是新增页，各自有空态与失败态。
renderPanel('insights', seedBase('insights'))
renderPanel('walk', seedBase('walk'))
renderPanel('atlas', seedBase('atlas'))
renderPanel('archive', seeds({ view: 'shelf', showArchive: true }))
renderPanel('archive-failed', seeds({ view: 'shelf', showArchive: true, craftState: 'failed', craftError: '网络开小差了' }))
renderPanel('archive-empty', seeds({ view: 'shelf', showArchive: true, craft: EMPTY_CRAFT_FIXTURE }))
// 作品 / 回复 / 时间线 / 年表已经从导航上退场，但组件还在（归档导出复用），
// 所以用只读页壳单独挂一次：既保住视图数，也不让这些代码悄悄腐化。
const craftPage = (label, titleKey, component, props) =>
  renderStandalone(label, (p) => ReactShim.createElement('div', { className: 'wr-page' }, smoke.PageHead(p.head), component(p.body)), { head: { titleKey, countText: '' }, body: props }, [])
let craftTeam = smokeCraft()
craftPage('responses', 'nav.responses', smoke.ResponseList, { craft: craftTeam, scopeBookId: '', craftState: 'ready', craftError: '', onRetry() {} })
craftPage('works', 'nav.works', smoke.WorkBoard, { craft: craftTeam, scopeBookId: '', bookIdOf: () => '', write: () => Promise.resolve({}), onOpenSource() {}, onOpenBook() {} })
craftPage('timeline', 'nav.timeline', smoke.GrowTimeline, { craft: craftTeam, data: payload, bookIdOf: () => '' })
craftPage('annual', 'nav.annual', smoke.GrowAnnual, { data: payload })
craftTeam = EMPTY_CRAFT_FIXTURE
craftPage('craft-empty-works', 'nav.works', smoke.WorkBoard, { craft: craftTeam, scopeBookId: '', bookIdOf: () => '', write: () => Promise.resolve({}), onOpenSource() {}, onOpenBook() {} })
craftPage('craft-empty-grow', 'nav.annual', smoke.GrowAnnual, { data: Object.assign({}, payload, { notes: [], thoughts: [], books: [], counts: {} }) })
craftPage('craft-failed', 'nav.works', smoke.CraftEmpty, { titleKey: 'craft.failed.title', nextKey: 'craft.failed.next', onAction() {}, actionKey: 'craft.retry' })
craftPage('works-single', 'nav.works', smoke.WorkBoard, { craft: Object.assign(smokeCraft(), { works: smokeCraft().works.slice(0, 1) }), scopeBookId: '', bookIdOf: () => '' })
// 1.5.0 外观：7 套精品预设，默认松烟藏蓝 `ink`；旧版与未知配色一律回落 `ink`。
const paletteState = (palette) => Object.assign({}, statePayload, { palette })
renderPanel('palette-default', seeds({ view: 'overview', state: paletteState('') }))
renderPanel('overview-archive', seeds({ view: 'overview', state: paletteState('archive') }))
renderPanel('palette-obsidian', seeds({ view: 'overview', state: paletteState('obsidian') }))
renderPanel('palette-unknown', seeds({ view: 'overview', state: paletteState('neon-bogus') }))

// 导出面板只在点击之后才出现，所以直接拿模块里的组件挂载一次。
function renderStandalone(label, component, props, hookSeeds) {
  resetHooks(hookSeeds)
  const out = { text: '', tags: {}, components: new Set(), elements: [] }
  try {
    const tree = component(props)
    renderNode(tree, 0, out)
    drawCalls.push({ label, ok: true, text: out.text, tags: Object.keys(out.tags).length, nodes: Object.values(out.tags).reduce((a, b) => a + b, 0), textLength: out.text.length, components: [...out.components].join(','), elements: out.elements })
    console.log('[render] %s ok tags=%d nodes=%d text=%d components=%s', label, Object.keys(out.tags).length, Object.values(out.tags).reduce((a, b) => a + b, 0), out.text.length, [...out.components].join(','))
  } catch (error) {
    drawCalls.push({ label, ok: false, error: String(error && error.stack ? error.stack.split('\n').slice(0, 4).join(' | ') : error) })
    console.error('[render] %s FAILED %s', label, error && error.stack ? error.stack.split('\n').slice(0, 6).join('\n') : error)
  }
}



// 初稿页的「挂记录」列表与「建这篇」输入框：这两处只有打开表单/展开列表才出现，
// 所以单独挂载一次 WorkBoard（播种顺序：activeId, title, creating, draft, picked, busy, error, markdown, path）。
const pickerBook = anyBook || { bookId: 'weread:book/1', title: '书名', author: '作者' }
const pickerCraft = smokeCraft()
const pickerBoardProps = {
  craft: pickerCraft,
  data: payload,
  scopeBookId: pickerBook.bookId,
  bookIdOf: () => pickerBook.bookId,
  focusWorkId: '',
  write: () => Promise.resolve({}),
  onOpenSource: () => {},
  onGoShelf: () => {},
  onRetry: () => {},
}
renderStandalone('work-new-form', smoke.WorkBoard, pickerBoardProps, [pickerCraft.works[0].id, '新的一篇', true, '', [], false, '', '', ''])
if (typeof smoke.ExportPanel !== 'function') {
  console.error('FAIL: client module did not expose __smoke.ExportPanel')
  process.exit(1)
}
// ExportPanel 的 useState 顺序：options, preview, busy, saving, message, dir
renderStandalone('export-panel', smoke.ExportPanel, { selector: { noteIds: [dataset.notes[0].id] }, onClose() {} }, [
  { excerpts: true, thoughts: true, meta: true, chapter: true, star: true, sourceUrl: true },
  exportPreview,
  false,
  false,
  '',
  'D:/tmp/exports',
])

// 同步提示条：进行中必须常驻且带关闭键；结束后同样可以手动关掉。
// SyncBanner 的 useState 顺序：dismissed, expired
const bannerGuards = []
const byLabel0 = (label) => drawCalls.find((item) => item.label === label && item.ok)
if (typeof smoke.SyncBanner !== 'function') bannerGuards.push('client module 未暴露 SyncBanner')
const bannerDone = { phase: 'done', message: '更新 0 本 · 跳过 470 本', running: false }
const bannerRun = { running: true, phase: 'meta', label: '补全书籍信息', done: 120, total: 400, message: '已补全 120/400 本' }
renderStandalone('banner-running', smoke.SyncBanner, { sync: bannerRun }, [false, false])
renderStandalone('banner-done', smoke.SyncBanner, { sync: bannerDone }, [false, false])
renderStandalone('banner-dismissed', smoke.SyncBanner, { sync: bannerDone }, [true, false])
for (const label of ['banner-running', 'banner-done']) {
  const draw = byLabel0(label)
  if (!draw) { bannerGuards.push(`${label}: 未渲染`); continue }
  // 关闭键的文案就是 ×，aria-label 不进渲染文本，所以断言这个字符。
  if (!draw.text.includes('×')) bannerGuards.push(`${label}: 缺关闭按钮`)
}
if (byLabel0('banner-running') && !byLabel0('banner-running').text.includes('sync.running')) bannerGuards.push('banner-running: 缺进度文案')
if (byLabel0('banner-done') && !byLabel0('banner-done').text.includes('sync.done')) bannerGuards.push('banner-done: 缺完成文案')
const dismissedDraw = byLabel0('banner-dismissed')
if (dismissedDraw && dismissedDraw.text.length > 0) bannerGuards.push('banner-dismissed: 关闭后仍然有内容')

// 想法卡：墙视图长文折叠、来源完整、同章上下文按钮。
// ThoughtRow 的 useState 顺序：expanded, threadOpen
const thoughtGuards = []
if (typeof smoke.ThoughtRow !== 'function') thoughtGuards.push('client module 未暴露 ThoughtRow')
const longText = '关于这本书的这一段，我想了很久：' .repeat(20)
const thoughtBase = {
  id: 't1',
  bookId: 'b1',
  bookTitle: '一本名字很长很长的书，长到足以验证来源不会被截断',
  chapterName: '第一章',
  content: longText,
  createTime: 1794193279,
  star: -1,
}
const shortThought = { ...thoughtBase, id: 't2', content: '短想法' }
const contextNotes = [1, 2, 3].map((i) => ({ id: `n${i}`, text: `同章划线 ${i}`, createTime: 1794193279 }))
renderStandalone('thought-wall-long', smoke.ThoughtRow, { thought: thoughtBase, wall: true }, [false, false])
renderStandalone('thought-wall-expanded', smoke.ThoughtRow, { thought: thoughtBase, wall: true }, [true, false])
renderStandalone('thought-wall-short', smoke.ThoughtRow, { thought: shortThought, wall: true }, [false, false])
renderStandalone('thought-context-toggle', smoke.ThoughtRow, { thought: thoughtBase, wall: true, context: contextNotes }, [false, false])
renderStandalone('thought-context-open', smoke.ThoughtRow, { thought: thoughtBase, wall: true, context: contextNotes }, [false, true])
const longDraw = byLabel0('thought-wall-long')
if (!longDraw) thoughtGuards.push('thought-wall-long: 未渲染')
else {
  if (!longDraw.text.includes('thought.expand')) thoughtGuards.push('thought-wall-long: 长想法缺展开按钮')
  if (!longDraw.text.includes('一本名字很长很长的书')) thoughtGuards.push('thought-wall-long: 来源书名没有完整渲染')
}
const expandedDraw = byLabel0('thought-wall-expanded')
if (!expandedDraw) thoughtGuards.push('thought-wall-expanded: 未渲染')
else if (!expandedDraw.text.includes('thought.collapse')) thoughtGuards.push('thought-wall-expanded: 展开态缺收起按钮')
// 渲染桩会把超过 120 字的字符串截断，所以只能断言「展开按钮消失」，不能比长度。
else if (expandedDraw.text.includes('thought.expand')) thoughtGuards.push('thought-wall-expanded: 展开后仍显示展开按钮')
const shortDraw = byLabel0('thought-wall-short')
if (shortDraw && shortDraw.text.includes('thought.expand')) thoughtGuards.push('thought-wall-short: 短想法不该出现展开按钮')
if (byLabel0('thought-context-toggle') && !byLabel0('thought-context-toggle').text.includes('thought.contextToggle')) thoughtGuards.push('thought-context-toggle: 缺同章上下文按钮')
if (byLabel0('thought-context-open') && !byLabel0('thought-context-open').text.includes('thought.contextTitle')) thoughtGuards.push('thought-context-open: 展开后缺上下文标题')

// 同章划线：默认收起，展开是一块有界的小面板，条数只在入口出现一次、引文不带日期。
const byClass = (draw, name) => (draw && draw.elements ? draw.elements : []).filter((el) => String(el.props.className || '').split(/\s+/).indexOf(name) !== -1)
const toggleDraw = byLabel0('thought-context-toggle')
const openDraw = byLabel0('thought-context-open')
if (toggleDraw) {
  const triggers = (toggleDraw.text.match(/thought\.contextToggle/g) || []).length
  if (triggers !== 1) thoughtGuards.push(`thought-context-toggle: 入口条数出现 ${triggers} 次（应为 1）`)
  if (toggleDraw.text.includes('thought.contextTitle')) thoughtGuards.push('thought-context-toggle: 默认就展开了')
  if (byClass(toggleDraw, 'wr-thread-pop').length !== 0) thoughtGuards.push('thought-context-toggle: 默认收起时不该有面板')
}
if (openDraw) {
  const pops = byClass(openDraw, 'wr-thread-pop')
  if (pops.length !== 1) thoughtGuards.push(`thought-context-open: 面板数量是 ${pops.length}`)
  const closes = byClass(openDraw, 'wr-thread-pop-close')
  if (closes.length !== 1) thoughtGuards.push('thought-context-open: 没有唯一的关闭按钮')
  else if (closes[0].tag !== 'button' || typeof closes[0].props.onClick !== 'function') thoughtGuards.push('thought-context-open: 关闭按钮不可点')
  if (openDraw.text.includes('thought.contextToggle')) thoughtGuards.push('thought-context-open: 展开后入口还在（条数会重复）')
  if (byClass(openDraw, 'wr-thread-date').length !== 0) thoughtGuards.push('thought-context-open: 引文还带日期（与卡片脚重复）')
  if (openDraw.text.includes('> 同章划线')) thoughtGuards.push('thought-context-open: 还在用 > 引文堆叠')
  const quotes = byClass(openDraw, 'wr-thread-quote')
  if (quotes.length !== contextNotes.length) thoughtGuards.push(`thought-context-open: 引文 ${quotes.length} 条（应为 ${contextNotes.length}）`)
}
const popCss = (() => {
  const at = code.indexOf('.wr-thread-pop{')
  return at < 0 ? '' : code.slice(at, code.indexOf('}', at))
})()
if (popCss === '') thoughtGuards.push('CSS: 找不到 .wr-thread-pop 规则')
else {
  if (popCss.indexOf('max-height:240px') < 0) thoughtGuards.push('CSS: 同章划线的面板没有上限高度')
  if (popCss.indexOf('overflow:hidden') < 0) thoughtGuards.push('CSS: 同章划线的面板没有裁掉溢出')
}
const popBodyCss = (() => {
  const at = code.indexOf('.wr-thread-pop-body{')
  return at < 0 ? '' : code.slice(at, code.indexOf('}', at))
})()
if (popBodyCss === '') thoughtGuards.push('CSS: 找不到 .wr-thread-pop-body 规则')
else if (popBodyCss.indexOf('overflow-y:auto') < 0) thoughtGuards.push('CSS: 同章划线的面板不能内部滚动')
if (code.indexOf('.wr-thread-date') >= 0) thoughtGuards.push('CSS: 旧的引文日期样式还在')

// 来源包：字段齐、原文带引用、想法带同章上下文、缺书名不瞎猜、长文被截断。
const packGuards = []
if (typeof smoke.buildSourcePack !== 'function') packGuards.push('client module 未暴露 buildSourcePack')
else {
  const note = {
    id: 'n1',
    bookId: 'b1',
    bookTitle: '顾随诗词讲记',
    author: '顾随',
    chapterTitle: '开场白',
    text: '诗根本不是教训人的，是感动人的。'.repeat(80),
    createTime: 1794193279,
  }
  const notePack = smoke.buildSourcePack({ entry: note, kind: 'note', question: '这段话在说什么？' })
  for (const needle of ['think.packHead', 'think.packBook', '《顾随诗词讲记》', 'think.packAuthor', 'think.packChapter', 'think.packKindNote', 'think.packOriginal', 'think.packFoot']) {
    if (!notePack.includes(needle)) packGuards.push(`note pack: 缺 ${needle}`)
  }
  if (!notePack.includes('\n> ')) packGuards.push('note pack: 原文没有用引用块')
  if (!notePack.trimEnd().endsWith('这段话在说什么？')) packGuards.push('note pack: 问题没有放到末尾')
  if (notePack.length > 1600) packGuards.push(`note pack: 太长（${notePack.length} 字），原文没截断`)

  const thought = { id: 't1', bookId: 'b1', bookTitle: '书名', chapterName: '第一章', content: '我的想法', createTime: 1794193279 }
  const thoughtPack = smoke.buildSourcePack({
    entry: thought,
    kind: 'thought',
    context: [1, 2, 3, 4].map((i) => ({ id: `n${i}`, text: `同章 ${i}` })),
  })
  for (const needle of ['think.packKindThought', 'think.packMine', 'think.packContext', '1. 同章 1']) {
    if (!thoughtPack.includes(needle)) packGuards.push(`thought pack: 缺 ${needle}`)
  }
  if (thoughtPack.includes('4. 同章 4')) packGuards.push('thought pack: 上下文条数没有上限')

  const bare = smoke.buildSourcePack({ entry: { id: 'n2', text: '没有书名的划线' }, kind: 'note' })
  if (!bare.includes('think.packUnknown')) packGuards.push('bare pack: 缺书名时没有写明未记录')
  if (bare.includes('undefined') || bare.includes('null')) packGuards.push('bare pack: 出现了 undefined/null')

  // F-29：来源包按类型标角色——金句是书里的原文，不是我的想法。
  if (typeof smoke.packKindLabel !== 'function') packGuards.push('client module 未暴露 packKindLabel')
  else {
    const labels = ['note', 'thought', 'response', 'material'].map((kind) => smoke.packKindLabel(kind, '金句'))
    if (new Set(labels).size !== 4) packGuards.push(`角色标签有重复：${labels.join(' | ')}`)
    if (smoke.packKindLabel('note', '') !== 'think.packKindNote') packGuards.push('note 没落到「书里的原文」')
    if (smoke.packKindLabel('thought', '') !== 'think.packKindThought') packGuards.push('thought 没落到「我的想法」')
    if (smoke.packKindLabel('response', '') !== 'think.packKindResponse') packGuards.push('response 没落到「我采纳的 AI 回应」')
    const quoteLabel = smoke.packKindLabel('material', '金句')
    if (quoteLabel === 'think.packKindThought') packGuards.push('金句素材被标成了「我的想法」')
    for (const needle of ['think.packKindMaterialOf', 'think.packKindMaterial']) {
      if (!quoteLabel.includes(needle)) packGuards.push(`金句素材标签缺 ${needle}`)
    }
    if (!quoteLabel.includes('mat.type.quote')) packGuards.push('金句素材标签没带类型键')
    if (smoke.packKindLabel('mystery', '') !== smoke.packKindLabel('material', '')) {
      packGuards.push('判不出来的来源没有降级为「我整理的素材」')
    }
    const bogusLabel = smoke.packKindLabel('material', '读书笔记')
    if (bogusLabel !== 'think.packKindMaterial') packGuards.push(`未知素材类型没走中性标签：${bogusLabel}`)
    if (bogusLabel.includes('think.packKindMaterialOf')) packGuards.push('未知素材类型仍带了括号类型')
    if (smoke.packKindLabel('material', '观点').indexOf('mat.type.idea') < 0) packGuards.push('真「观点」素材反而丢了类型键')
    const quotePack = smoke.buildSourcePack({
      entry: { id: 'm1', bookTitle: '书名', text: '金句正文' },
      kind: 'material',
      type: '金句',
    })
    for (const needle of ['think.packKindMaterialOf', 'mat.type.quote', 'think.packFiled', '金句正文', 'think.packFoot']) {
      if (!quotePack.includes(needle)) packGuards.push(`金句 pack: 缺 ${needle}`)
    }
    if (quotePack.includes('think.packMine') || quotePack.includes('think.packOriginal')) {
      packGuards.push('金句 pack: 冒充了「我的想法」或「原文」')
    }
    const adoptedPack = smoke.buildSourcePack({ entry: { content: '采纳的回应的正文', bookTitle: '书名' }, kind: 'response' })
    for (const needle of ['think.packKindResponse', 'think.packAdopted']) {
      if (!adoptedPack.includes(needle)) packGuards.push(`回应 pack: 缺 ${needle}`)
    }
    if (adoptedPack.includes('think.packMine')) packGuards.push('回应 pack: 被标成了「我的想法」')
    const mixedPack = smoke.buildSourcePack({
      entry: note,
      kind: 'note',
      context: [
        { text: '同章想法', kind: 'thought' },
        { text: '金句素材', kind: 'material', type: '金句' },
      ],
    })
    if (!mixedPack.includes('think.packContextMixed')) packGuards.push('混合来源 pack: 缺「其他来源」抬头')
    if (!mixedPack.includes('1. think.packKindThought')) packGuards.push('混合来源 pack: 第 1 条没标角色')
    if (!mixedPack.includes('2. think.packKindMaterialOf')) packGuards.push('混合来源 pack: 第 2 条没标角色')
    const limits = smoke.THINK_LIMITS
    if (!limits || limits.body !== 600 || limits.context !== 3 || limits.contextEach !== 200) {
      packGuards.push('THINK_LIMITS 变了（应仍是 600/3/200）')
    }

    // F-32：同 type 的两条素材，一条是采纳 AI 回应整理出来的、一条是自己写的，
    // 进包以后标签必须不同，AI 那条必须带「AI」。取的是 buildSourcePack 的真实返回值。
    const aiMaterialPack = smoke.buildSourcePack({
      entry: { id: 'm-ai', bookTitle: '书名', text: 'AI 采纳来的金句' },
      kind: 'material',
      type: '金句',
      authorType: 'ai',
    })
    const humanMaterialPack = smoke.buildSourcePack({
      entry: { id: 'm-human', bookTitle: '书名', text: '自己写的金句' },
      kind: 'material',
      type: '金句',
      authorType: 'human',
    })
    const kindLineOf = (pack) => pack.split('\n').find((line) => line.startsWith('think.packKind')) || ''
    const aiKindLine = kindLineOf(aiMaterialPack)
    const humanKindLine = kindLineOf(humanMaterialPack)
    if (aiKindLine === '' || humanKindLine === '') packGuards.push('F-32: 素材 pack 没有内容类型行')
    else if (aiKindLine === humanKindLine) packGuards.push(`F-32: AI 素材与自写素材同标签（${aiKindLine}）`)
    if (aiKindLine.indexOf('AI') < 0) packGuards.push(`F-32: AI 素材标签不含「AI」（${aiKindLine}）`)
    if (humanKindLine.indexOf('AI') >= 0) packGuards.push(`F-32: 自写素材被标成了 AI（${humanKindLine}）`)
    if (!aiMaterialPack.includes('think.packFiledAI')) packGuards.push('F-32: AI 素材正文没有独立抬头')
    if (humanMaterialPack.includes('think.packFiledAI')) packGuards.push('F-32: 自写素材正文用了 AI 抬头')
    // 正文也不能挤在同一个标签下：两段正文各自跟随自己的抬头。
    const aiBodyIndex = aiMaterialPack.indexOf('AI 采纳来的金句')
    const aiHeadIndex = aiMaterialPack.indexOf('think.packFiledAI')
    if (aiHeadIndex < 0 || aiBodyIndex < 0 || aiHeadIndex > aiBodyIndex) {
      packGuards.push('F-32: AI 素材正文没跟在 AI 抬头后面')
    }
    // 缺字段 / 写错值一律按自写处理——宁可漏标，不能把用户的话标成 AI。
    for (const value of [undefined, '', 'human', 'AI', 'model', null]) {
      const label = smoke.packKindLabel('material', '金句', value)
      if (String(label).indexOf('AI') >= 0) packGuards.push(`F-32: authorType=${String(value)} 被误标成 AI`)
    }
    if (smoke.packKindLabel('material', '金句', 'ai') === smoke.packKindLabel('material', '金句', undefined)) {
      packGuards.push('F-32: 显式 ai 与缺省值没分开')
    }
    // 上下文条目也要分身份：同一条 pack 里 AI 素材与自写素材逐条带标。
    const aiContextPack = smoke.buildSourcePack({
      entry: note,
      kind: 'note',
      context: [
        { text: 'AI 侧素材', kind: 'material', type: '金句', authorType: 'ai' },
        { text: '自写侧素材', kind: 'material', type: '金句', authorType: 'human' },
      ],
    })
    const numbered = aiContextPack.split('\n').filter((line) => /^\d+\. /.test(line))
    if (numbered.length < 2) packGuards.push('F-32: 上下文条目没有逐条渲染')
    else {
      if (numbered[0].indexOf('AI') < 0) packGuards.push(`F-32: 上下文第 1 条（AI 素材）没有 AI 标记（${numbered[0]}）`)
      if (numbered[1].indexOf('AI') >= 0) packGuards.push(`F-32: 上下文第 2 条（自写素材）被标成 AI（${numbered[1]}）`)
      if (numbered[0] === numbered[1]) packGuards.push('F-32: 上下文中 AI 与自写素材同标签')
    }
    if (typeof smoke.materialAuthorIsAI !== 'function') packGuards.push('client module 未暴露 materialAuthorIsAI')
    else {
      if (smoke.materialAuthorIsAI('ai') !== true) packGuards.push('F-32: materialAuthorIsAI 认不出 ai')
      for (const value of ['AI', 'ai ', 'human', '', undefined, null, 'Ai'])
        if (smoke.materialAuthorIsAI(value) !== false) packGuards.push(`F-32: materialAuthorIsAI(${String(value)}) 误判为 true`)
    }
    // 上架的那句中文：AI 素材的说法里真的要出现「AI」，自写素材的说法里不能出现。
    const zhDict = (localeDictionaries && localeDictionaries.zh) || {}
    const enDict = (localeDictionaries && localeDictionaries.en) || {}
    for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
      const aiText = String(dict['think.packKindMaterialAI'] || '')
      const humanText = String(dict['think.packKindMaterial'] || '')
      if (aiText === '') packGuards.push(`F-32: ${name} 缺 think.packKindMaterialAI`)
      else if (aiText.indexOf('AI') < 0) packGuards.push(`F-32: ${name} 的 AI 素材标签里没有「AI」（${aiText}）`)
      if (humanText.indexOf('AI') >= 0) packGuards.push(`F-32: ${name} 的自写素材标签里出现了「AI」（${humanText}）`)
      if (String(dict['think.packFiledAI'] || '').indexOf('AI') < 0) packGuards.push(`F-32: ${name} 的 AI 素材正文抬头没写「AI」`)
    }
    // 包尾：写了「其余 N 类」，括号里就得正好列 N 个角色；新增标签不能把这句话变成错数。
    const footZh = String(zhDict['think.packFoot'] || '')
    const footMatch = footZh.match(/其余([一二三四五六])类（([^）]+)）/)
    const countWord = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 }
    if (footZh === '') packGuards.push('F-32: zh 缺 think.packFoot')
    else if (!footMatch) packGuards.push('F-32: 包尾没有「其余 N 类（…）」句式，无法核对数量')
    else if (footMatch[2].split('/').length !== countWord[footMatch[1]]) {
      packGuards.push(`F-32: 包尾说「其余${footMatch[1]}类」但列了 ${footMatch[2].split('/').length} 个`)
    }
    if (footZh.indexOf('AI') < 0) packGuards.push('F-32: 包尾没有说明「带 AI 字样的素材来自采纳」')

    // 真正的漏洞点在 paragraphSourceEntry：它曾经把 authorType 丢掉。这里走
    // buildParagraphPack 的完整链路（sourceId → 素材 → pack），而不是直接调 buildSourcePack。
    if (typeof smoke.buildParagraphPack !== 'function') packGuards.push('client module 未暴露 buildParagraphPack')
    else {
      // 正文别带「AI」两个字：这里要验的是标签，不是素材正文里的巧合。
      const aiMat = { id: 'm_ai', type: '金句', text: '采纳来的金句', bookTitle: '书名', author: '作者', authorType: 'ai', createdAt: 1794193279 }
      const humanMat = { id: 'm_h', type: '金句', text: '我自己写的金句', bookTitle: '书名', author: '作者', authorType: 'human', createdAt: 1794193279 }
      const plainMat = { id: 'm_plain', type: '金句', text: '没写作者身份的素材', bookTitle: '书名', author: '作者', createdAt: 1794193279 }
      const paraLookup = {
        note: new Map(),
        thought: new Map(),
        response: new Map(),
        material: new Map([[aiMat.id, aiMat], [humanMat.id, humanMat], [plainMat.id, plainMat]]),
      }
      const chainPack = smoke.buildParagraphPack({
        sourceIds: [`material:${plainMat.id}`, `material:${humanMat.id}`, `material:${aiMat.id}`],
        lookup: paraLookup,
        titleOf: () => '书名',
      })
      const chainLines = chainPack.split('\n').filter((line) => /^\d+\. /.test(line))
      if (chainLines.length < 2) packGuards.push('F-32: buildParagraphPack 没有带出两条上下文')
      else {
        if (chainLines[0].indexOf('AI') >= 0) packGuards.push(`F-32: buildParagraphPack 把自写素材标成了 AI（${chainLines[0]}）`)
        if (chainLines[1].indexOf('AI') < 0) packGuards.push(`F-32: buildParagraphPack 丢了 AI 素材的身份（${chainLines[1]}）`)
      }
      // 段落只有一条 AI 素材时，正文抬头也得是 AI 那一句。
      const aiOnly = smoke.buildParagraphPack({ sourceIds: [`material:${aiMat.id}`], lookup: paraLookup, titleOf: () => '书名' })
      if (!aiOnly.includes('think.packFiledAI')) packGuards.push('F-32: 单条 AI 素材的段落没有 AI 正文抬头')
      // 身份缺失的素材按自写处理。
      const plainOnly = smoke.buildParagraphPack({ sourceIds: [`material:${plainMat.id}`], lookup: paraLookup, titleOf: () => '书名' })
      if (plainOnly.indexOf('AI') >= 0) packGuards.push('F-32: 没写 authorType 的素材被标成了 AI')
    }
  }
}

// F-23：段落行上的「AI 补写这一段」。三种状态都要能一眼看出：能写、无模型、
// 没有出处；草稿在采纳之前只是草稿（带 AI 标记与三个出口）。
const paragraphGuards = []
if (typeof smoke.ParagraphAI === 'function') {
  const aiCraft = smokeCraft()
  const aiMaterial = aiCraft.materials[0]
  const aiLookup = {
    note: new Map(),
    thought: new Map(),
    response: new Map(),
    material: new Map([[aiMaterial.id, aiMaterial]]),
  }
  const aiProps = {
    work: { id: aiCraft.works[0].id, title: aiCraft.works[0].title },
    paragraph: aiCraft.works[0].paragraphs[0],
    sourceIds: [`material:${aiMaterial.id}`],
    lookup: aiLookup,
    titleOf: () => aiMaterial.bookTitle,
    onAdopt: () => Promise.resolve(),
  }
  renderStandalone('paragraph-ai', smoke.ParagraphAI, aiProps, [true, 'done', '秩序感先给画面，再给判断。', '', false])
  renderStandalone('paragraph-ai-error', smoke.ParagraphAI, aiProps, [true, 'error', '', 'provider rate limited (429)', false])
  renderStandalone('paragraph-ai-nosource', smoke.ParagraphAI, Object.assign({}, aiProps, { sourceIds: [] }), [false, '', '', '', false])
  const aiDraw = byLabel0('paragraph-ai')
  if (!aiDraw) paragraphGuards.push('paragraph-ai: 未渲染')
  else {
    for (const needle of ['work.aiDraft', 'work.aiAdopt', 'work.aiRetry', 'work.aiDiscard', '秩序感先给画面'])
      if (!aiDraw.text.includes(needle)) paragraphGuards.push('paragraph-ai: 缺 ' + needle)
    const triggers = (aiDraw.elements || []).filter((el) => String(el.props.className || '').indexOf('wr-ai-trigger') >= 0)
    if (triggers.length === 0) paragraphGuards.push('paragraph-ai: 缺「AI 补写这一段」入口')
    else if (triggers.some((el) => el.tag !== 'button' || typeof el.props.onClick !== 'function'))
      paragraphGuards.push('paragraph-ai: 入口不是可点的 button')
    const keeps = (aiDraw.elements || []).filter((el) => el.tag === 'button' && String(el.props.children || '') === 'work.aiAdopt')
    if (keeps.length === 0) paragraphGuards.push('paragraph-ai: 草稿没有「采纳」出口')
  }
  const aiError = byLabel0('paragraph-ai-error')
  if (!aiError) paragraphGuards.push('paragraph-ai-error: 未渲染')
  else {
    const triggers = (aiError.elements || []).filter((el) => String(el.props.className || '').indexOf('wr-ai-trigger') >= 0)
    if (triggers.length === 0) paragraphGuards.push('paragraph-ai-error: 缺入口')
    else if (triggers.some((el) => el.props.disabled === true)) paragraphGuards.push('paragraph-ai-error: 失败后入口被置灰（预检已拆，入口该一直可点）')
    if (!aiError.text.includes('provider rate limited (429)')) paragraphGuards.push('paragraph-ai-error: 没有显示真实错误原文')
    const retries = (aiError.elements || []).filter((el) => el.tag === 'button' && String(el.props.children || '') === 'work.aiRetry')
    if (retries.length === 0) paragraphGuards.push('paragraph-ai-error: 失败后没有重试按钮')
    else if (typeof retries[0].props.onClick !== 'function') paragraphGuards.push('paragraph-ai-error: 重试按钮不可点')
  }
  const aiNoSource = byLabel0('paragraph-ai-nosource')
  if (!aiNoSource) paragraphGuards.push('paragraph-ai-nosource: 未渲染')
  else {
    const triggers = (aiNoSource.elements || []).filter((el) => String(el.props.className || '').indexOf('wr-ai-trigger') >= 0)
    if (triggers.length === 0) paragraphGuards.push('paragraph-ai-nosource: 缺入口')
    else if (!triggers.every((el) => el.props.disabled === true)) paragraphGuards.push('paragraph-ai-nosource: 没出处时入口没有置灰')
    // 说明搬进按钮的 title，不在正文里另占一行灰字。
    else if (!triggers.every((el) => String(el.props.title || '') === 'work.aiNeedSource')) paragraphGuards.push('paragraph-ai-nosource: 没出处时按钮没有 title 说明')
    const hintNodes = (aiNoSource.elements || []).filter((el) => String(el.props.className || '') === 'wr-ai-hint')
    if (hintNodes.length > 0) paragraphGuards.push('paragraph-ai-nosource: 正文里还留着「先挑素材」的灰字')
  }
} else {
  paragraphGuards.push('client module 未暴露 ParagraphAI')
}

// 段落可编辑（t39）：点正文进编辑态、Esc/失焦/快捷键、失败不丢输入；出处只能从
// 这本书的记录里挂，不再读已经下线的 materials。
const editGuards = paragraphGuards
if (typeof smoke.ParagraphRow === 'function') {
  const editCraft = smokeCraft()
  const editParagraph = Object.assign({}, editCraft.works[0].paragraphs[0], {
    text: '秩序感先给画面，再给判断。',
    sourceIds: ['note:n_smoke1'],
  })
  const editRows = smoke.sourcePoolOf(payload, editCraft, editParagraph.bookId === undefined ? '' : editParagraph.bookId)
  const editProps = {
    paragraph: editParagraph,
    index: 0,
    work: { id: editCraft.works[0].id, title: editCraft.works[0].title },
    lookup: { note: new Map(), thought: new Map(), response: new Map(), material: new Map() },
    titleOf: () => '示例书',
    sourcePool: editRows,
    onOpenSource: () => {},
    onSave: () => Promise.resolve(),
    onAttachSources: () => Promise.resolve(),
    onDelete: () => {},
    onAdopt: () => Promise.resolve(),
  }
  renderStandalone('paragraph-read', smoke.ParagraphRow, editProps, [false, '', false, ''])
  renderStandalone('paragraph-edit', smoke.ParagraphRow, editProps, [true, '改过的句子，还没保存。', false, ''])
  renderStandalone('paragraph-edit-failed', smoke.ParagraphRow, editProps, [true, '改过的句子，保存失败了。', false, 'provider rate limited (429)'])

  const readDraw = byLabel0('paragraph-read')
  if (!readDraw) editGuards.push('paragraph-read: 未渲染')
  else {
    const texts = (readDraw.elements || []).filter((el) => String(el.props.className || '') === 'wr-item-text')
    if (texts.length === 0) editGuards.push('paragraph-read: 正文没有渲染')
    else {
      if (texts[0].props['data-editable'] !== 'true') editGuards.push('paragraph-read: 正文没有标成可编辑')
      if (typeof texts[0].props.onClick !== 'function') editGuards.push('paragraph-read: 点正文不进编辑态')
      if (String(texts[0].props.title || '') !== 'work.editHint') editGuards.push('paragraph-read: 正文没有说明「点一下就能改」')
      if (typeof texts[0].props.onClick === 'function') {
        const before = smokeSetters.length
        texts[0].props.onClick({ currentTarget: { textContent: '秩序感先给画面，再给判断。', contains: () => true }, clientX: 0, clientY: 0 })
        if (smokeSetters.length === before) editGuards.push('paragraph-read: 点正文没有触发任何状态变化（进不了编辑态）')
      }
    }
    if ((readDraw.elements || []).some((el) => el.tag === 'textarea')) editGuards.push('paragraph-read: 未进入编辑态却渲染了输入框')
    for (const needle of ['work.attach', 'action.edit']) if (!readDraw.text.includes(needle)) editGuards.push('paragraph-read: 缺 ' + needle)
  }

  const editDraw = byLabel0('paragraph-edit')
  if (!editDraw) editGuards.push('paragraph-edit: 未渲染')
  else {
    const areas = (editDraw.elements || []).filter((el) => el.tag === 'textarea')
    if (areas.length === 0) editGuards.push('paragraph-edit: 编辑态没有输入框')
    else {
      if (String(areas[0].props.value || '') !== '改过的句子，还没保存。') editGuards.push('paragraph-edit: 输入框没有带上正在改的文字')
      if (typeof areas[0].props.onChange !== 'function') editGuards.push('paragraph-edit: 输入框不可编辑')
      if (typeof areas[0].props.onBlur !== 'function') editGuards.push('paragraph-edit: 失焦不保存')
      if (typeof areas[0].props.onKeyDown !== 'function') editGuards.push('paragraph-edit: 没有键盘处理（Esc / Ctrl+Enter）')
    }
    const buttons = (editDraw.elements || []).filter((el) => el.tag === 'button')
    const hasSave = buttons.some((el) => String(el.props.children || '') === 'action.save' && typeof el.props.onClick === 'function')
    const hasCancel = buttons.some((el) => String(el.props.children || '') === 'action.cancel' && typeof el.props.onClick === 'function')
    if (!hasSave) editGuards.push('paragraph-edit: 编辑态没有「保存」按钮')
    if (!hasCancel) editGuards.push('paragraph-edit: 编辑态没有「取消」按钮')
    if (editDraw.text.indexOf('action.edit') >= 0) editGuards.push('paragraph-edit: 编辑态还留着「编辑」按钮')
  }

  const failedDraw = byLabel0('paragraph-edit-failed')
  if (!failedDraw) editGuards.push('paragraph-edit-failed: 未渲染')
  else {
    if (!failedDraw.text.includes('provider rate limited (429)')) editGuards.push('paragraph-edit-failed: 保存失败没有显示原因')
    const areas = (failedDraw.elements || []).filter((el) => el.tag === 'textarea')
    if (areas.length === 0) editGuards.push('paragraph-edit-failed: 失败后输入框消失了')
    else if (String(areas[0].props.value || '') !== '改过的句子，保存失败了。') editGuards.push('paragraph-edit-failed: 失败后把用户改的文字丢了')
  }

  // 出处选择器：三类记录都能挂，且不接受 material:（那条线已经下线）。
  if (typeof smoke.ParagraphSources === 'function') {
    const pool = [
      { sourceId: 'note:n_smoke1', kind: 'note', chapter: '开场白', text: '诗是生命的流露。', at: 3 },
      { sourceId: 'thought:t_smoke1', kind: 'thought', chapter: '开场白', text: '读诗要先把自己放进去。', at: 2 },
      { sourceId: 'response:r_smoke1', kind: 'response', chapter: '', text: '秩序感先给画面。', at: 1 },
    ]
    renderStandalone('paragraph-sources', smoke.ParagraphSources, { paragraph: editParagraph, pool, onAttach: () => Promise.resolve() }, [true, [], false, ''])
    const sourceDraw = byLabel0('paragraph-sources')
    if (!sourceDraw) editGuards.push('paragraph-sources: 未渲染')
    else {
      const rows = (sourceDraw.elements || []).filter((el) => String(el.props.className || '') === 'wr-pickrow')
      if (rows.length !== 3) editGuards.push(`paragraph-sources: 出处行数 ${rows.length}（应为 3）`)
      for (const needle of ['src.note', 'src.thought', 'src.response'])
        if (!sourceDraw.text.includes(needle)) editGuards.push('paragraph-sources: 缺 ' + needle)
      if (sourceDraw.text.indexOf('material:') >= 0) editGuards.push('paragraph-sources: 还在用已经下线的 material: 来源')
      if (rows.some((el) => typeof el.props.onClick !== 'function')) editGuards.push('paragraph-sources: 出处行不可点')
    }
  } else {
    editGuards.push('client module 未暴露 ParagraphSources')
  }

  // composer 里的出处选择器：换掉恒空的 materials，改列这本书的划线/想法/回应。
  const composerDraw = byLabel0('works')
  if (!composerDraw) editGuards.push('works: 未渲染，无法断言 composer 的出处选择器')
  else {
    const rows = (composerDraw.elements || []).filter((el) => String(el.props.className || '') === 'wr-pickrow')
    if (rows.length === 0) editGuards.push('works: composer 没有渲染出处选择器')
    const kinds = new Set(rows.map((el) => (String(el.props.key || '').split(':')[0] || '')))
    if (![...kinds].every((kind) => ['note', 'thought', 'response'].indexOf(kind) >= 0))
      editGuards.push('works: composer 的出处里混进了 ' + [...kinds].filter((kind) => ['note', 'thought', 'response'].indexOf(kind) < 0).join(','))
    if (!composerDraw.text.includes('work.pickSource')) editGuards.push('works: composer 没有出处选择器的说明')
  }
} else {
  editGuards.push('client module 未暴露 ParagraphRow')
}

if (typeof smoke.sourcePoolOf !== 'function') editGuards.push('client module 未暴露 sourcePoolOf')
else {
  const poolCraft = smokeCraft()
  const poolRows = smoke.sourcePoolOf(payload, poolCraft, '')
  if (poolRows.length === 0) editGuards.push('sourcePoolOf: 没有从真实数据里取出任何记录')
  if (poolRows.length > 40) editGuards.push('sourcePoolOf: 超过 40 条上限')
  if (poolRows.some((row) => String(row.sourceId).indexOf('material:') === 0)) editGuards.push('sourcePoolOf: 素材不该再出现在出处里')
  const firstBookId = poolRows.length > 0 ? payload.notes.find((note) => `note:${note.id}` === poolRows[0].sourceId) : null
  if (firstBookId) {
    const scopedRows = smoke.sourcePoolOf(payload, poolCraft, firstBookId.bookId)
    if (scopedRows.some((row) => !String(row.sourceId).startsWith('note:') && !String(row.sourceId).startsWith('thought:')))
      editGuards.push('sourcePoolOf: 按书过滤后混进了别的书的记录')
  }
}
// F-28 外观：只有一支选择器、五套预设，默认就是 glacier（没有「跟随 DSH」这一档）。
// SettingsModal 的 useState 顺序：key, maxBooks, notesPerBook, busy, message, dir, dataMessage, pending, busyData
const paletteGuards = []
if (typeof smoke.SettingsModal !== 'function') {
  paletteGuards.push('client module 未暴露 SettingsModal')
} else {
  renderStandalone('settings-palette', smoke.SettingsModal, {
    state: Object.assign({}, statePayload, { palette: 'obsidian' }),
    onClose() {},
    onChanged() {},
    onDataChanged() {},
    onSyncStarted() {},
    onPalette() {},
  }, ['', '60', '200', false, '', 'D:/tmp/exports', '', null, false])
  const settingsDraw = byLabel0('settings-palette')
  if (!settingsDraw) paletteGuards.push('settings-palette: 未渲染')
  else {
    for (const needle of ['appearance.title', 'appearance.ink', 'appearance.obsidian'])
      if (!settingsDraw.text.includes(needle)) paletteGuards.push('settings-palette: 缺 ' + needle)
    for (const gone of ['appearance.follow', 'appearance.cream', 'appearance.glacier', 'appearance.mint', 'appearance.night', 'appearance.mist', 'appearance.iris', 'appearance.ember', 'appearance.sakura'])
      if (settingsDraw.text.includes(gone)) paletteGuards.push('settings-palette: 退役选项又出现了 —— ' + gone)
    // 1.3.1 第五轮 R5-a：两句解释退场，其余说明收进页面底部统一小字块。
    for (const gone of ['appearance.hint'])
      if (settingsDraw.text.includes(gone)) paletteGuards.push('settings-palette: 该删的说明还在 —— ' + gone)
    const noteEls = (settingsDraw.elements || []).filter((el) => String(el.props.className || '') === 'wr-settings-notes')
    if (noteEls.length !== 1) paletteGuards.push(`settings-palette: 说明块应恰好 1 个，实际 ${noteEls.length}`)
    else {
      const els = settingsDraw.elements || []
      const noteAt = els.indexOf(noteEls[0])
      const saveAt = els.findIndex((el) => el.tag === 'button' && String(el.props.children || '') === 'action.save')
      if (!(saveAt > noteAt)) paletteGuards.push('settings-palette: 说明块没排在页脚上方')
    }
    for (const needle of ['settings.dataDirHint', 'settings.exportDirHint', 'settings.dirSaveHint', 'settings.notesPerBookHint', 'settings.backupHint', 'settings.fullSyncHint', 'craftArchive.settingsHint']) {
      const hits = settingsDraw.text.split(needle).length - 1
      if (hits !== 1) paletteGuards.push(`settings-palette: ${needle} 出现 ${hits} 次（应只在底部说明块出现 1 次）`)
    }
    const selects = (settingsDraw.elements || []).filter((el) => el.tag === 'select' && String(el.props.className || '').indexOf('wr-palette-select') >= 0)
    if (selects.length !== 1) paletteGuards.push(`settings-palette: 期望 1 支外观选择器，实际 ${selects.length}`)
    else {
      const options = (settingsDraw.elements || []).filter((el) => el.tag === 'option')
      const values = [...new Set(options.map((el) => el.props.value))]
      const expected = ['ink', 'archive', 'cobalt', 'forest', 'vermilion', 'espresso', 'obsidian']
      if (values.length !== expected.length || expected.some((name) => values.indexOf(name) < 0))
        paletteGuards.push(`settings-palette: 选项不是七套精品（${values.join(',')}）`)
      if (selects[0].props.value !== 'obsidian') paletteGuards.push('settings-palette: 选择器没跟着 state.palette 走')
      if (typeof selects[0].props.onChange !== 'function') paletteGuards.push('settings-palette: 选择器不可选')
    }
    // 除此之外不能再有第二个主题开关（深色/字重之类）。
    const switches = (settingsDraw.elements || []).filter((el) => ['checkbox', 'radio'].indexOf(el.props.type) >= 0)
    if (switches.length > 0) paletteGuards.push('settings-palette: 多出了第二个主题开关')
  }
}
const paletteOf = smoke.paletteOf
if (typeof paletteOf !== 'function') paletteGuards.push('client module 未暴露 paletteOf')
else {
  if (paletteOf('obsidian') !== 'obsidian') paletteGuards.push('paletteOf: 认不出 obsidian')
  if (paletteOf('neon-bogus') !== 'ink') paletteGuards.push('paletteOf: 未知值没有回落 ink')
  if (paletteOf(undefined) !== 'ink') paletteGuards.push('paletteOf: 缺省不是 ink')
  for (const legacy of ['cream', 'follow', 'glacier', 'mint', 'night', 'mist', 'iris', 'ember', 'sakura']) {
    if (paletteOf(legacy) !== 'ink') paletteGuards.push(`paletteOf: 退役的 ${legacy} 没有回落到 ink`)
  }
}
const rootOf = (label) => {
  const draw = byLabel0(label)
  if (!draw) return null
  return (draw.elements || []).find((el) => String(el.props.className || '') === 'wr-root') || null
}
const defaultRoot = rootOf('palette-default')
if (!defaultRoot) paletteGuards.push('palette-default: 没找到根节点')
else if (defaultRoot.props['data-palette'] !== 'ink') paletteGuards.push('palette-default: 没设置时根节点不是 ink')
const obsRoot = rootOf('palette-obsidian')
if (!obsRoot) paletteGuards.push('palette-obsidian: 没找到根节点')
else if (obsRoot.props['data-palette'] !== 'obsidian') paletteGuards.push('palette-obsidian: 根节点没有 data-palette=obsidian')
const unknownRoot = rootOf('palette-unknown')
if (!unknownRoot) paletteGuards.push('palette-unknown: 没找到根节点')
else if (unknownRoot.props['data-palette'] !== 'ink') paletteGuards.push('palette-unknown: 未知配色没有回落 ink')
// 样式表里不许再留 cream 的 token 块（整套退役），也不许再出现 follow 这个状态。
if (code.indexOf('.wr-root[data-palette="cream"]') >= 0) paletteGuards.push('CSS: cream 的 token 块还在')
if (code.indexOf("data-palette', name") >= 0 && code.indexOf("=== 'follow' ? {}") >= 0) paletteGuards.push('CSS: 跟随 DSH 的分支还在')

// 四段旅程：二层导航、六个内页、三个空/失败态、书页链路块。
// F-35：来源标签是 `t(`src.${kind}`)` 拼出来的，静态 grep 看不见它取了哪些键。
// 用真实中文文案渲染一条 response: 与一条 material: 来源，确认标签是中文，
// 而不是把 key 本身（src.response · …）印到界面上。
const sourceGuards = []
if (typeof smoke.SourceTags !== 'function') sourceGuards.push('client module 未暴露 SourceTags')
else {
  const sourceLookup = {
    note: new Map(),
    thought: new Map(),
    response: new Map([['r_source', { id: 'r_source', text: '秩序感先给画面，再给判断。' }]]),
    material: new Map([['m_source', { id: 'm_source', type: '金句', text: '诗是生命的流露。' }]]),
  }
  localeText = true
  renderStandalone('source-tags-real', smoke.SourceTags, {
    sourceIds: ['response:r_source', 'material:m_source'],
    lookup: sourceLookup,
  }, [])
  localeText = false
  const sourceDraw = byLabel0('source-tags-real')
  if (!sourceDraw) sourceGuards.push('source-tags-real: 未渲染')
  else {
    if (sourceDraw.text.includes('src.')) sourceGuards.push(`source-tags-real: 来源标签把 locale key 印出来了（${sourceDraw.text.slice(0, 60)}）`)
    if (!sourceDraw.text.includes('我采纳的 AI 回应')) sourceGuards.push('source-tags-real: 回应的来源标签不是中文')
    if (!sourceDraw.text.includes('我整理的素材')) sourceGuards.push('source-tags-real: 素材的来源标签不是中文')
    if (!sourceDraw.text.includes('秩序感先给画面')) sourceGuards.push('source-tags-real: 回应正文没渲染出来')
  }
}

// 断言：页面没有退化成「加载中」空壳，分页与复制控件确实渲染出来了
const guards = []
const byLabel = (label) => drawCalls.find((item) => item.label === label && item.ok)
for (const label of ['overview', 'shelf', 'notes', 'thoughts', 'book', 'search']) {
  const draw = byLabel(label)
  if (!draw) { guards.push(`${label}: 未渲染`); continue }
  if (draw.text.length < 500) guards.push(`${label}: 只渲染出 ${draw.text.length} 字，疑似退回加载态`)
}
for (const label of ['notes', 'thoughts']) {
  const draw = byLabel(label)
  if (draw && !draw.text.includes('pager.page')) guards.push(`${label}: 缺分页控件`)
  if (draw && !draw.text.includes('action.copy')) guards.push(`${label}: 缺复制按钮`)
}
const bookDraw = byLabel('book')
if (bookDraw && !bookDraw.text.includes('action.copy')) guards.push('book: 缺复制按钮')
const exportDraw = byLabel('export-panel')
if (!exportDraw) guards.push('export-panel: 未渲染')
else {
  if (process.env.SMOKE_DUMP) console.log('[export-panel text]', exportDraw.text)
  // 预览容器里的长文本会被渲染桩截断，所以断言前 120 字里一定出现的东西。
  for (const needle of ['export.opt.excerpts', 'export.previewLabel', 'export.save', 'export.download', 'title:', 'exportedAt'])
    if (!exportDraw.text.includes(needle)) guards.push(`export-panel: 缺 ${needle}`)
}
const searchDraw = byLabel('search')
if (searchDraw && !searchDraw.text.includes('search.typeAll')) guards.push('search: 缺类型筛选')
// 书籍下拉的选项必须截断，否则原生弹层会被长书名撑满窗口。
if (typeof smoke.clip !== 'function') guards.push('client module 未暴露 clip')
else {
  const short = '顾随诗词讲记'
  const long = '这一本书的书名特别长特别长特别长特别长特别长特别长特别长特别长'
  if (smoke.clip(short, 24) !== short) guards.push('clip: 短标题不该被改动')
  const cut = smoke.clip(long, 24)
  if (cut.length > 24 || !cut.endsWith('…')) guards.push(`clip: 长标题没截断（${cut.length} 字）`)
}
const overviewDraw = byLabel('overview')
if (overviewDraw && !overviewDraw.text.includes('dash.heat.none')) guards.push('overview: 热力图图例缺「无阅读」')
// 从渲染树里取纯文本：children 可能是字符串、数组或嵌套节点。
const nodeText = (node) => {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  const kids = node && node.props ? node.props.children : undefined
  return kids === undefined ? '' : nodeText(kids)
}
// 时间线：按月分组、每条三行、整行可点（作品带 focusWorkId 的那一篇）。
const timelineGuards = []
if (typeof smoke.GrowTimeline === 'function') {
  const fixture = timelineFixture()
  const opened = []
  const timelineProps = {
    craft: fixture.craft,
    craftState: 'ready',
    craftError: '',
    data: fixture.data,
    bookIdOf: fixture.bookIdOf,
    scopeBookId: '',
    onOpenSource: (sourceId) => opened.push(sourceId),
    onOpenWork: (workId) => opened.push(`work:${workId}`),
    onOpenBook: (bookId) => opened.push(`book:${bookId}`),
    onGoShelf: () => {},
    onRetry: () => {},
  }
  renderStandalone('timeline-rows', smoke.GrowTimeline, timelineProps, [0])
  const draw = byLabel0('timeline-rows')
  const elements = (draw && draw.elements) || []
  const itemOf = (el) => String(el.props.className || '').split(' ').includes('wr-tl-item')
  const items = elements.filter(itemOf)
  if (items.length !== 5) timelineGuards.push(`timeline-rows: 事件行 ${items.length}（应为 5）`)
  // 一条 = 三行：时间+动作 / 正文 / 书名·章节。
  for (const item of items) {
    const kids = (item.props.children || []).filter((kid) => kid && typeof kid === 'object')
    if (kids.length !== 3) timelineGuards.push(`timeline-rows: 一条记录不是三行（${kids.length}）`)
    const classes = kids.map((kid) => String((kid.props && kid.props.className) || ''))
    if (classes.join(',') !== 'wr-tl-meta,wr-tl-body,wr-tl-where') timelineGuards.push('timeline-rows: 三行的层级不是 meta/body/where')
    const meta = kids[0] && (kids[0].props.children || []).filter((kid) => kid && typeof kid === 'object')
    if (!meta || meta.length !== 2) timelineGuards.push('timeline-rows: 第一行不是「时间 + 动作」')
    if (item.tag !== 'button' || typeof item.props.onClick !== 'function' || item.props.disabled === true)
      timelineGuards.push('timeline-rows: 事件行不可点')
  }
  // 月份标题一行就说完：月份 + 该月条数；不再有「共 N 条」。
  const months = elements.filter((el) => String(el.props.className || '') === 'wr-tl-month')
  if (months.length !== 3) timelineGuards.push(`timeline-rows: 月份分组 ${months.length}（应为 3）`)
  // 三页收敛：时间线只放「思考（回应）」与「创作（作品）」。
  const kinds = new Set(items.map((el) => String(el.props['data-kind'] || '')))
  for (const stray of kinds) {
    if (stray !== 'response' && stray !== 'work') timelineGuards.push(`timeline-rows: 时间线混进了 ${stray} 这类事件`)
  }
  if (months[0]) {
    const kids = (months[0].props.children || []).filter((kid) => kid && typeof kid === 'object')
    const texts = kids.map(nodeText)
    if (kids.length !== 2) timelineGuards.push('timeline-rows: 月份标题不是「月份 + 条数」')
    if (!String(texts[0] || '').includes('grow.monthLabel')) timelineGuards.push('timeline-rows: 月份标题缺月份')
    if (!String(texts[1] || '').includes('grow.monthCountInline')) timelineGuards.push('timeline-rows: 月份标题缺条数')
  }
  if (draw && draw.text.includes('grow.total')) timelineGuards.push('timeline-rows: 还在显示「共 N 条」')
  if (draw && draw.text.includes('grow.cross')) timelineGuards.push('timeline-rows: 还在显示「跨书」')
  if (draw && draw.text.indexOf('grow.noBook') < 0) timelineGuards.push('timeline-rows: 没有书归属的记录没写「未关联书」')
  if (draw && draw.text.indexOf('grow.multiBooks') < 0) timelineGuards.push('timeline-rows: 跨两本书的稿子没写「等 N 本」')
  // 两种动作都要出现过（想法随三页收敛退出时间线，「确认初稿」已随状态退场）。
  for (const key of ['grow.event.response', 'grow.event.work'])
    if (draw && draw.text.indexOf(key) < 0) timelineGuards.push(`timeline-rows: 缺动作 ${key}`)
  if (draw && draw.text.indexOf('grow.event.thought') >= 0) timelineGuards.push('timeline-rows: 想法还在时间线里')
  // 夹具里有想法，但时间线一条都不该渲染 —— 过滤在装配处，不靠 CSS 藏。
  if (draw && draw.text.indexOf('三月的想法') >= 0) timelineGuards.push('timeline-rows: 想法正文出现在时间线里')
  if (draw && draw.text.indexOf('grow.event.workConfirmed') >= 0) timelineGuards.push('timeline-rows: 还在显示「确认初稿」这类动作')
  // 点一行 = 回到它该去的地方：想法/回应带 sourceId，作品带 workId。
  const click = (kind, needle) => {
    const row = items.find((el) => el.props['data-kind'] === kind && (!needle || String(el.props.title || '').includes(needle)))
    if (!row) {
      timelineGuards.push(`timeline-rows: 找不到 ${kind} 行`)
      return
    }
    row.props.onClick({ stopPropagation() {} })
  }
  click('response', '采纳的一句回应')
  click('work', '跨两本书')
  if (opened[0] !== 'response:r_t1') timelineGuards.push(`timeline-rows: 回应行没回到原记录（${opened[0]}）`)
  if (opened[1] !== 'work:w_t2') timelineGuards.push(`timeline-rows: 作品行没带 focusWorkId（${opened[1]}）`)
  // 按书筛要真的少几行（真实数据里可能恰好全属于同一本，用夹具做对照）。
  const scopedProps = Object.assign({}, timelineProps, { scopeBookId: 'weread:book/T1' })
  renderStandalone('timeline-rows-scoped', smoke.GrowTimeline, scopedProps, [0])
  const scoped = byLabel0('timeline-rows-scoped')
  const scopedItems = scoped ? (scoped.elements || []).filter(itemOf) : []
  if (scopedItems.length !== 3) timelineGuards.push(`timeline-rows-scoped: 按书筛后留下 ${scopedItems.length} 行（应为 3）`)
  if (!scoped) timelineGuards.push('timeline-rows-scoped: 未渲染')
  else {
    if (scoped.text.includes('另一本')) timelineGuards.push('timeline-rows-scoped: 混进了别的书的记录')
    if (!scoped.text.includes('时间线之书')) timelineGuards.push('timeline-rows-scoped: 留下来的行没写这本滤过的书')
  }
  const emptyProps = Object.assign({}, timelineProps, { scopeBookId: 'weread:book/TX' })
  renderStandalone('timeline-rows-other', smoke.GrowTimeline, emptyProps, [0])
  const other = byLabel0('timeline-rows-other')
  if (other && !other.text.includes('grow.empty.title')) timelineGuards.push('timeline-rows-other: 别的书的事件串进来了')
} else {
  timelineGuards.push('client module 未暴露 GrowTimeline')
}

// 作品页：带着 focusWorkId 进来时必须选中的就是那一篇（否则多书作品会开错篇）。
if (typeof smoke.WorkBoard === 'function') {
  const fixture = timelineFixture()
  const writes = []
  renderStandalone(
    'works-focus',
    smoke.WorkBoard,
    {
      craft: fixture.craft,
      craftState: 'ready',
      craftError: '',
      data: fixture.data,
      bookIdOf: fixture.bookIdOf,
      scopeBookId: '',
      focusWorkId: 'w_t2',
      lookup: {},
      write: (op, resPayload) => {
        writes.push([op, resPayload])
        return Promise.resolve({})
      },
      onOpenSource: () => {},
      onOpenBook: () => {},
    },
    [],
  )
  const activeTitle = (label) => {
    const draw = byLabel0(label)
    const head = ((draw && draw.elements) || []).find((el) => String(el.props.className || '') === 'wr-draft-head-title')
    if (!head) return null
    const kids = head.props.children || []
    return nodeText(kids)
  }
  const focusTitle = activeTitle('works-focus')
  if (focusTitle === null) timelineGuards.push('works-focus: 未渲染')
  else {
    if (focusTitle.indexOf('跨两本书的初稿') < 0) timelineGuards.push(`works-focus: 没打开 focusWorkId 指定的那一篇（${focusTitle}）`)
    if (focusTitle.indexOf('单书初稿') >= 0) timelineGuards.push('works-focus: 打开了另一篇（focusWorkId 没生效）')
  }
  // 反向：不传 focusWorkId 时，默认选中更新时间最新的那篇。
  renderStandalone(
    'works-nofocus',
    smoke.WorkBoard,
    Object.assign({}, {
      craft: fixture.craft,
      data: fixture.data,
      bookIdOf: fixture.bookIdOf,
      lookup: {},
      write: () => Promise.resolve({}),
      onOpenSource: () => {},
      onOpenBook: () => {},
    }, { focusWorkId: '' }),
    [],
  )
  const noFocusTitle = activeTitle('works-nofocus')
  if (noFocusTitle === null || noFocusTitle.indexOf('单书初稿') < 0) timelineGuards.push(`works-nofocus: 没有 focusWorkId 时应选中最近更新的一篇（${noFocusTitle}）`)
}

// 年度回顾：不再挂常驻说明，也不再重复画一次热力图。
const annualDraw2 = byLabel('annual')
if (annualDraw2) {
  if (annualDraw2.text.includes('grow.annual.note')) journeyGuards.push('annual: 还挂着常驻说明')
  const hasHeat = (annualDraw2.elements || []).some((el) => String(el.props.className || '').indexOf('wr-heat') >= 0)
  if (hasHeat) journeyGuards.push('annual: 又画了一次热力图（总览里已经有了）')
}
for (const item of bannerGuards) guards.push(item)
for (const item of timelineGuards) guards.push(item)
for (const item of thoughtGuards) guards.push(item)
for (const item of packGuards) guards.push(item)
for (const item of sourceGuards) guards.push(item)
for (const item of paragraphGuards) guards.push(item)
for (const item of paletteGuards) guards.push(item)
// 1.3.0：组件级视图补位。四段旅程与关系卡退场后，视图数不能跟着塌下来，
// 所以把还在用的组件逐个挂一次：导航六种状态、书架卡、记录行、只读归档的分组态。
const navCounts = { shelf: 779, notes: 693, thoughts: 192 }
for (const id of ['overview', 'shelf', 'notes', 'thoughts', 'insights', 'walk', 'atlas']) {
  renderStandalone(`topnav-${id}`, smoke.TopNav, { view: id, counts: navCounts, onPick() {} }, [])
}
renderStandalone('topnav-counts', smoke.TopNav, { view: 'shelf', counts: navCounts, onPick() {} }, [])
renderStandalone('topnav-selected-count', smoke.TopNav, { view: 'notes', counts: navCounts, onPick() {} }, [])
renderStandalone('topnav-zero-counts', smoke.TopNav, { view: 'overview', counts: {}, onPick() {} }, [])
const bookOne = (payload.books && payload.books[0]) || { bookId: 'weread:book/1', title: '书名', author: '作者' }
renderStandalone('book-card-plain', smoke.BookCard, { book: bookOne, onOpen() {} }, [])
renderStandalone('book-card-stats', smoke.BookCard, { book: Object.assign({}, bookOne, { noteCount: 12, thoughtCount: 3 }) }, [])
const rowNote = (payload.notes && payload.notes[0]) || { id: 'n1', text: '划线', bookId: bookOne.bookId, createTime: 1794193279 }
renderStandalone('note-row-plain', smoke.NoteRow, { note: rowNote }, [false, false])
renderStandalone('note-row-picked', smoke.NoteRow, { note: rowNote, picked: true, onToggle() {} }, [false, false])
renderStandalone('note-row-long', smoke.NoteRow, { note: Object.assign({}, rowNote, { text: '长划线'.repeat(40) }) }, [false, false])
renderStandalone('response-empty', smoke.ResponseList, { craft: EMPTY_CRAFT_FIXTURE, scopeBookId: '', craftState: 'ready', craftError: '', onRetry() {} }, [])
renderStandalone('response-one', smoke.ResponseList, { craft: smokeCraft(), scopeBookId: '', craftState: 'ready', craftError: '', onRetry() {} }, [])
renderStandalone('response-failed', smoke.ResponseList, { craft: EMPTY_CRAFT_FIXTURE, scopeBookId: '', craftState: 'failed', craftError: 'provider rate limited (429)', onRetry() {} }, [])
renderStandalone('works-empty', smoke.WorkBoard, { craft: EMPTY_CRAFT_FIXTURE, scopeBookId: '', bookIdOf: () => '' }, [])
renderStandalone('works-many', smoke.WorkBoard, { craft: Object.assign(smokeCraft(), { works: smokeCraft().works.concat([Object.assign({}, smokeCraft().works[0], { id: 'w_smoke2', title: '第二篇初稿', updatedAt: smokeCraft().works[0].updatedAt + 60 })]) }), scopeBookId: '', bookIdOf: () => '' }, [])
renderStandalone('works-scoped', smoke.WorkBoard, { craft: smokeCraft(), scopeBookId: bookOne.bookId, bookIdOf: () => bookOne.bookId }, [])
renderStandalone('timeline-cross', smoke.GrowTimeline, { craft: smokeCraft(), data: payload, bookIdOf: () => '' }, [])
renderStandalone('timeline-scoped-other', smoke.GrowTimeline, { craft: smokeCraft(), data: payload, bookIdOf: () => 'weread:book/999999999' }, [])
renderStandalone('annual-empty', smoke.GrowAnnual, { data: Object.assign({}, payload, { notes: [], thoughts: [], books: [], counts: {} }) }, [])
renderStandalone('archive-groups', smoke.CraftArchive, { craft: smokeCraft(), craftState: 'ready', onClose() {} }, [])
renderStandalone('archive-all-empty', smoke.CraftArchive, { craft: EMPTY_CRAFT_FIXTURE, craftState: 'ready', onClose() {} }, [])
renderStandalone('settings-panel', smoke.SettingsModal, { state: statePayload, onClose() {}, onSaved() {} }, ['sk-test', '60', '200', false, '', '', '', null, false])
renderStandalone('craft-empty-title', smoke.CraftEmpty, { titleKey: 'craft.empty.title', nextKey: 'craft.empty.next', onAction() {}, actionKey: 'craft.empty.action' }, [])
renderStandalone('page-head-plain', smoke.PageHead, { titleKey: 'nav.notes', countText: '' }, [])
renderStandalone('page-head-count', smoke.PageHead, { titleKey: 'nav.notes', countText: '693 条' }, [])
renderStandalone('page-head-scope', smoke.PageHead, { titleKey: 'nav.notes', scopeTitle: bookOne.title, onClearScope() {} }, [])
renderStandalone('pick-button-on', smoke.PickButton, { picked: true, onToggle() {} }, [])
renderStandalone('pick-button-off', smoke.PickButton, { picked: false, onToggle() {} }, [])
renderStandalone('source-tags-empty', smoke.SourceTags, { ids: [] }, [])
renderStandalone('insights-data', smoke.InsightsView, { data: payload, onOpenBook() {} }, [])
renderStandalone('insights-model-off', smoke.InsightsView, { data: payload, modelAvailable: false, onOpenBook() {} }, [])
renderStandalone('insights-model-on', smoke.InsightsView, { data: payload, modelAvailable: true, onOpenBook() {} }, [])
renderStandalone('insights-model-unknown', smoke.InsightsView, { data: payload, onOpenBook() {} }, [])
renderStandalone('walk-data', smoke.WalkView, { data: payload, onOpenBook() {} }, [])
// ---- t46：阅读时段图与漫步图谱缩放 ----
const hourValues = new Array(24).fill(0)
hourValues[0] = 600
hourValues[6] = 1200
hourValues[14] = 3600
hourValues[20] = 1800
renderStandalone('hour-chart', smoke.HourChart, { values: hourValues }, [])
renderStandalone('hour-chart-empty', smoke.HourChart, { values: [] }, [])
// ---- t18：洞察结果面板（引用 / 复制 / 无模型停用）与漫步 ready 态（图谱 / 保存 / 换中心） ----
const t18Index = new Map()
for (const note of payload.notes || []) {
  const ref = `${note.bookId}:${note.id}`
  t18Index.set(ref, { ref, kind: 'note', bookId: note.bookId, recordId: note.id, bookTitle: note.bookTitle, chapter: note.chapterTitle, text: note.text, createTime: note.createTime })
}
for (const thought of payload.thoughts || []) {
  const ref = `${thought.bookId}:${thought.id}`
  t18Index.set(ref, { ref, kind: 'thought', bookId: thought.bookId, recordId: thought.id, bookTitle: thought.bookTitle, chapter: thought.chapterName, text: thought.content, createTime: thought.createTime })
}
const t18Refs = [...t18Index.keys()].slice(0, 5)
const t18Template = { id: 'review.track', category: 'review', titleKey: 'insight.t.review.track.title', descKey: 'insight.t.review.track.desc', icon: 'calendar' }
const t18Answer = `## 最近反复出现的两件事\n\n- 第一条：[${t18Refs[0] || ''}] 里提到的那件事\n- 第二条：[${t18Refs[1] || ''}] 的对照\n`
// InsightPanel 的 useState 顺序：scope, answer, status, stage, degradedReason, citations, counts, error, notice, savedId, pinned, busy, confirming, round
const t18PanelSeeds = [
  { kind: 'all' },
  t18Answer,
  'done',
  'done',
  '',
  { type: 'citations', total: 2, valid: 2, invalid: [] },
  { records: 120, notes: 100, thoughts: 20, books: 8 },
  '',
  '',
  '',
  false,
  '',
  false,
  0,
]
const t18PanelProps = {
  mode: 'new',
  template: t18Template,
  data: payload,
  index: t18Index,
  revision: 1,
  onClose() {},
  onChanged() {},
  onOpenRecord() {},
}
renderStandalone('insight-panel-cites', smoke.InsightPanel, Object.assign({ modelAvailable: true }, t18PanelProps), t18PanelSeeds)
renderStandalone('insight-panel-nomodel', smoke.InsightPanel, Object.assign({ modelAvailable: false }, t18PanelProps), t18PanelSeeds)
// 面板处于流式生成中：没有骨架条、没有转圈，只有一行「生成中…」
renderStandalone('insight-panel-streaming', smoke.InsightPanel, Object.assign({ modelAvailable: true }, t18PanelProps), [
  { kind: 'all' },
  '',
  'streaming',
  'streaming',
  '',
  { type: 'citations', total: 0, valid: 0, invalid: [] },
  null,
  '',
  '',
  '',
  false,
  '',
  false,
  0,
])

// WalkView 的 useState 顺序：walk, walkState, walkError, round, startRef, refreshing, receipt, saving, booted
const t18WalkSeed = t18Index.get(t18Refs[0]) || { ref: 'b:1', kind: 'note', bookId: 'b', recordId: '1', bookTitle: '书名', chapter: '章', text: '起点原文' }
const t18Relations = ['概念共振', '反例对照', '前后呼应', '同域参照']
const t18WalkLinkRefs = (() => {
  const picked = []
  const seen = new Set([String(t18WalkSeed.bookId)])
  for (const ref of t18Refs.slice(1)) {
    const item = t18Index.get(ref)
    const book = String((item && item.bookId) || '')
    if (!item || seen.has(book)) continue
    seen.add(book)
    picked.push(ref)
    if (picked.length === 4) break
  }
  return picked
})()
const t18WalkLinks = t18WalkLinkRefs.map((ref, position) =>
  Object.assign({}, t18Index.get(ref), {
    relation: t18Relations[position % t18Relations.length],
    reason: '两条划线共享同一个词，而且时间挨得近。',
    evidence: [],
    score: 0.7 - position * 0.05,
    source: 'local',
  }),
)
const t18WalkReady = {
  ok: true,
  mode: 'walk',
  phase: 'refine',
  empty: false,
  reason: '',
  seed: t18WalkSeed,
  links: t18WalkLinks,
  candidates: 12,
  degraded: true,
  degradedReason: 'no-model',
  degradedLabel: '本地关联，未经模型',
  model: null,
  generatedAt: 1794193279,
}
const renderWalkGraphFixture = (label, seed, links) =>
  renderStandalone(
    label,
    (p) =>
      ReactShim.createElement(
        'div',
        { className: 'wr-walk-graph-body' },
        smoke.WalkGraph({ seed: p.seed, links: p.links, onPick() {} }),
        smoke.WalkLegend({ links: p.links }),
      ),
    { seed, links },
    [],
  )
renderStandalone('walk-ready', smoke.WalkView, { data: payload, onOpenBook() {}, onExportCard() {} }, [
  t18WalkReady,
  'ready',
  '',
  0,
  '',
  false,
  '',
  true,
  [],
  'all',
  '',
  true,
  false,
])
renderWalkGraphFixture('walk-graph-ready', t18WalkSeed, smoke.mergeWalkLinks(t18WalkLinks))

// 1.4.0: Trail source-pack drawer & Markdown builder.
const tWalkTrailFixture = [
  {
    ref: 't18:s1',
    via: '起点',
    reason: '',
    seed: {
      ref: 't18:s1',
      bookId: 'b1',
      recordId: 'n1',
      kind: 'note',
      bookTitle: '乡土中国',
      author: '费孝通',
      chapter: '差序格局',
      text: '我们的格局不是一捆一捆扎清楚的柴。',
      createTime: 1794000000,
    },
  },
  {
    ref: 't18:s2',
    via: '反例对照',
    reason: '把熟人网络和现代组织边界放在一起对照。',
    seed: {
      ref: 't18:s2',
      bookId: 'b2',
      recordId: 'r2',
      kind: 'thought',
      bookTitle: '规训与惩罚',
      chapter: '全景敞视',
      abstract: '可见性是一个陷阱。',
      text: '同样是关系结构，一个是亲疏由近及远，一个是规则均质穿透。',
      createTime: 1794100000,
    },
  },
]
renderStandalone('walk-trail-drawer', smoke.WalkTrailDrawer, { trail: tWalkTrailFixture, onClose() {} }, ['', null, null])

// 第四轮 R4-b：同批书名首字撞车时，圆内短标签要能分开；每个圆都要挂完整书名 <title>。
const t30DupLinks = [
  { ref: 'dup:a', bookId: 'dup-b1', recordId: 'a', kind: 'note', bookTitle: '读毛泽东札记', chapter: '第一章', text: '第一本书的划线。', createTime: 1794100000, relation: '概念共振', reason: '同一批起点。', evidence: [], score: 0.7, source: 'local' },
  { ref: 'dup:b', bookId: 'dup-b2', recordId: 'b', kind: 'note', bookTitle: '读毛泽东札记二集', chapter: '第二章', text: '第二本书的划线。', createTime: 1794100100, relation: '概念共振', reason: '同一批起点。', evidence: [], score: 0.66, source: 'local' },
  { ref: 'dup:c', bookId: 'dup-b3', recordId: 'c', kind: 'note', bookTitle: '三体', chapter: '第三章', text: '第三本书的划线。', createTime: 1794100200, relation: '前后呼应', reason: '同一批起点。', evidence: [], score: 0.62, source: 'local' },
]
const t30DupSeed = { ref: 'dup:seed', bookId: 'dup-seed', recordId: 's', kind: 'note', bookTitle: '枪炮、病菌与钢铁', chapter: '序', text: '起点原文。', createTime: 1794000000 }
renderStandalone(
  'walk-dupes',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {} },
  [
    {
      ok: true,
      mode: 'walk',
      phase: 'local',
      empty: false,
      reason: '',
      seed: t30DupSeed,
      links: t30DupLinks,
      candidates: 9,
      degraded: true,
      degradedReason: 'mode-local',
      degradedLabel: '本地关联，未经模型',
      model: null,
      generatedAt: 1794193279,
    },
    'ready',
    '',
    0,
    '',
    false,
    '',
    true,
    [],
    'all',
    '',
    true,
    false,
  ],
)
renderWalkGraphFixture('walk-graph-dupes', t30DupSeed, t30DupLinks)


// ---- 第七轮 R7-b：高度随关系数、书名两行、失败原因三分支 ----
const t45Titles = ['枪炮、病菌与钢铁', '三体', '读毛泽东札记二集', '万历十五年', '人类简史', '乡土中国', '局外人']
const t45Seed = {
  ref: 't45:seed',
  bookId: 't45-seed',
  recordId: 's',
  kind: 'note',
  bookTitle: '资本主义与二十一世纪',
  chapter: '导论',
  text: '起点原文，用来判断书名一行能不能放下。',
  createTime: 1794000000,
}
const t45Link = (index) =>
  Object.assign({}, t45Seed, {
    ref: `t45:l${index}`,
    bookId: `t45-b${index}`,
    recordId: `r${index}`,
    bookTitle: t45Titles[index],
    chapter: `第 ${index + 1} 章`,
    relation: ['概念共振', '反例对照', '前后呼应', '同域参照'][index % 4],
    reason: '两条划线共享同一个词。',
    evidence: [],
    score: 0.6,
    source: 'local',
  })
const t45Walk = (count) => ({
  ok: true,
  mode: 'walk',
  phase: 'refine',
  empty: false,
  reason: '',
  seed: t45Seed,
  links: Array.from({ length: count }, (_, index) => t45Link(index)),
  candidates: 12,
  degraded: false,
  degradedReason: '',
  model: {},
  generatedAt: 1794193279,
})
const t45SeedOf = (seed, links, reason) => [
  Object.assign({}, t45Walk(links.length), { seed, links, degraded: true, degradedReason: reason, model: null }),
  'ready',
  '',
  0,
  '',
  false,
  '',
  true,
  [],
  'all',
  '',
  true,
  false,
]
for (const count of [3, 5, 7]) {
  const sampleLinks = Array.from({ length: count }, (_, index) => t45Link(index))
  renderStandalone('walk-links-' + count, smoke.WalkView, { data: payload, onOpenBook() {}, onExportCard() {}, onOpenSettings() {} }, t45SeedOf(t45Seed, sampleLinks, ''))
  renderWalkGraphFixture('walk-graph-links-' + count, t45Seed, sampleLinks)
}
renderStandalone(
  'walk-caption-14',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {}, onOpenSettings() {} },
  t45SeedOf(Object.assign({}, t45Seed, { bookTitle: '资本主义与二十一世纪的世界史' }), [t45Link(0), t45Link(1), t45Link(2)], ''),
)
renderWalkGraphFixture(
  'walk-graph-caption-14',
  Object.assign({}, t45Seed, { bookTitle: '资本主义与二十一世纪的世界史' }),
  [t45Link(0), t45Link(1), t45Link(2)],
)
renderStandalone(
  'walk-fail-timeout',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {}, onOpenSettings() {} },
  t45SeedOf(t45Seed, [t45Link(0), t45Link(1), t45Link(2)], 'timeout'),
)
renderStandalone(
  'walk-fail-nomodel',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {}, onOpenSettings() {} },
  t45SeedOf(t45Seed, [t45Link(0), t45Link(1), t45Link(2)], 'no-model'),
)

// 守卫：高度档位、节点数、防裁切、书名两行、失败三分支、保存入口。
// R7-e：13 字与 10 字书名各一条，验证两行能放下或只省略尾部。
const t45LongLinks = [
  Object.assign({}, t45Link(0), { bookTitle: '资本主义与二十一世纪的世界' }),
  Object.assign({}, t45Link(1), { bookTitle: '资本主义与二十一世纪' }),
  t45Link(2),
]
renderStandalone(
  'walk-long-title',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {}, onOpenSettings() {} },
  t45SeedOf(t45Seed, t45LongLinks, ''),
)
renderWalkGraphFixture('walk-graph-long-title', t45Seed, t45LongLinks)

const t45Guards = []
for (const [label, count, height] of [['walk-graph-links-3', 3, 300], ['walk-graph-links-5', 5, 360], ['walk-graph-links-7', 7, 460]]) {
  const draw = byLabel0(label)
  if (!draw) {
    t45Guards.push(label + ': 未渲染')
    continue
  }
  const svg = byClass(draw, 'wr-walk-svg')[0]
  const box = String((svg && svg.props.viewBox) || '').split(/\s+/).map(Number)
  if (box.length !== 4 || box[3] !== height) t45Guards.push(label + ': 画布高度 ' + box[3] + '（应为 ' + height + '）')
  const pills = byClass(draw, 'wr-walk-node-pill')
  if (pills.length !== count) t45Guards.push(label + ': 节点 ' + pills.length + ' 个（应为 ' + count + '）')
  const names = byClass(draw, 'wr-walk-node-name')
  for (const pill of pills) {
    const x = Number(pill.props.cx) - Number(pill.props.rx)
    const y = Number(pill.props.cy) - Number(pill.props.ry)
    const w = Number(pill.props.rx) * 2
    const h = Number(pill.props.ry) * 2
    if (x < 8 || y < 8 || y + h > box[3] - 8 || x + w > box[2] - 8) t45Guards.push(label + ': 节点出画布')
  }
  for (const name of names) {
    const x = Number(name.props.x)
    const y = Number(name.props.y)
    const halfWidth = (String(name.props.children || '').length * 10.5) / 2
    if (x - halfWidth < 8 || y > box[3] - 8 || x + halfWidth > box[2] - 8) t45Guards.push(label + ': 书名小字出画布')
  }
  const hubChars = byClass(draw, 'wr-walk-hub-char')
  if (hubChars.length < 1 || hubChars.length > 2) t45Guards.push(label + ': 起点圆应有一到两行短标签')
  // commit 4517259 移除了手动保存图谱按钮（改为自动存「我的」），这里防止旧入口回潮。
  if (byClass(draw, 'wr-walk-imgbtn').length !== 0) t45Guards.push(label + ': 不应再出现旧的手动保存图片按钮')
}
const t45Caption = byLabel0('walk-graph-caption-14')
if (!t45Caption) t45Guards.push('walk-graph-caption-14: 未渲染')
else {
  const lines = byClass(t45Caption, 'wr-walk-hub-char').map((el) => String(el.props.children || ''))
  if (lines.length !== 2) t45Guards.push('walk-caption-14: 起点短标签两行（' + lines.length + ' 行）')
  else if (lines[0].length !== 2 || lines[1].length !== 2) t45Guards.push('walk-caption-14: 两行字数 ' + lines[0].length + '+' + lines[1].length + '（应为 2+2）')
  const seedTitle = '资本主义与二十一世纪的世界史'
  const fullTitles = (t45Caption.elements || []).filter((el) => el.tag === 'title').map((el) => String(el.props.children || ''))
  if (!fullTitles.includes(seedTitle)) t45Guards.push('walk-caption-14: 完整书名没留在 <title>')
}
for (const [label, firstKey, secondKey, actions] of [
  ['walk-fail-timeout', 'walk.fail.timeout', 'walk.fail.retry', ['walk.action.retry']],
  ['walk-fail-nomodel', 'walk.fail.noModel', 'walk.fail.noModelNext', ['walk.action.settings', 'walk.action.retry']],
]) {
  const draw = byLabel0(label)
  if (!draw) {
    t45Guards.push(label + ': 未渲染')
    continue
  }
  if (!draw.text.includes(firstKey)) t45Guards.push(label + ': 缺失败原因 ' + firstKey)
  if (!draw.text.includes(secondKey)) t45Guards.push(label + ': 缺下一步 ' + secondKey)
  for (const action of actions) if (!draw.text.includes(action)) t45Guards.push(label + ': 缺操作 ' + action)
  if (draw.text.includes('walk.localOnly')) t45Guards.push(label + ': 仍停留在含糊的「未关联模型」')
}

// ---- 第七轮 R7-e：书名两行可辨、文本落在胶囊内、宽栏留白有口径 ----
const t50Guards = []
const t50TitlesOf = { 'walk-graph-long-title': ['资本主义与二十一世纪的世界', '资本主义与二十一世纪', t45Titles[2]] }
for (const label of ['walk-graph-links-3', 'walk-graph-links-5', 'walk-graph-links-7', 'walk-graph-long-title']) {
  const draw = byLabel0(label)
  if (!draw) {
    t50Guards.push(label + ': 未渲染')
    continue
  }
  const t50Titles = t50TitlesOf[label] || t45Titles
  const svg = byClass(draw, 'wr-walk-svg')[0]
  const box = String((svg && svg.props.viewBox) || '').split(/\s+/).map(Number)
  const pills = byClass(draw, 'wr-walk-node-pill')
  const chars = byClass(draw, 'wr-walk-node-char')
  const seconds = byClass(draw, 'wr-walk-node-char2')
  if (chars.length !== pills.length) t50Guards.push(label + ': 每个节点应有一行主标题（' + chars.length + '/' + pills.length + '）')
  if (pills.length !== t50Titles.length && label === 'walk-graph-links-7') t50Guards.push(label + ': 节点数与样本不符')
  pills.forEach((pill, index) => {
    const x = Number(pill.props.cx) - Number(pill.props.rx)
    const y = Number(pill.props.cy) - Number(pill.props.ry)
    const w = Number(pill.props.rx) * 2
    const h = Number(pill.props.ry) * 2
    if (!(Number(pill.props.rx) > 0 && Number(pill.props.ry) > 0)) t50Guards.push(label + '#' + index + ': 椭圆没有正半径')
    const cx = Number(pill.props.cx)
    const lineAt = (list) =>
      list.find((el) => Math.abs(Number(el.props.x) - cx) < 0.6 && Number(el.props.y) >= y && Number(el.props.y) <= y + h)
    const first = lineAt(chars)
    const second = lineAt(seconds)
    if (!first) {
      t50Guards.push(label + '#' + index + ': 缺第一行书名')
      return
    }
    const one = String(first.props.children || '')
    const two = second ? String(second.props.children || '') : ''
    const full = String((t50Titles[index] || '')).replace(/[《》\s·]/g, '')
    if (one.length < 1 || one.length > 10) t50Guards.push(label + '#' + index + ': 首行 ' + one.length + ' 字（应 1–10）')
    if (one.includes('…')) t50Guards.push(label + '#' + index + ': 首行还在省略：' + one)
    if (two !== '' && two.replace('…', '').length > 9) t50Guards.push(label + '#' + index + ': 次行超过 9 字：' + two)
    const visible = (one + two.replace('…', '')).replace(/…/g, '')
    if (full && !full.startsWith(visible)) t50Guards.push(label + '#' + index + ': 两行不是书名前缀：' + visible)
    // 不许出现「一个字 + 省略号」这种等于没说的省略
    if (full.length > visible.length && visible.length < Math.min(full.length, 8)) {
      t50Guards.push(label + '#' + index + ': 省略太早，只看到 ' + visible.length + ' 字：' + visible)
    }
    if (full.length > visible.length && !two.includes('…')) t50Guards.push(label + '#' + index + ': 还有未显示的字却没有省略号')
    // 文本宽高都要落在椭圆内接矩形内：宽 ≤ 2rx·0.7、高 ≤ 2ry·0.7（保守取法）
    const fontOne = two === '' ? 13 : 10.5
    const widthOne = one.length * fontOne
    const widthTwo = two.length * (two === '' ? 0 : 10.5)
    const textWidth = Math.max(widthOne, widthTwo)
    if (textWidth > w * 0.7) t50Guards.push(label + '#' + index + ': 标题宽 ' + textWidth.toFixed(1) + 'px 超出椭圆内接宽度 ' + (w * 0.7).toFixed(1) + 'px')
    const textHeight = two === '' ? 13 * 1.28 : 10.5 * 1.28 * 2
    if (textHeight > h * 0.72) t50Guards.push(label + '#' + index + ': 标题高 ' + textHeight.toFixed(1) + 'px 超出椭圆内接高度 ' + (h * 0.72).toFixed(1) + 'px')
    if (Number(first.props.y) < y + 4 || Number(first.props.y) > y + h - 4) t50Guards.push(label + '#' + index + ': 首行压到椭圆边')
  })
  // 相邻椭圆不重叠（按实际外接矩形比较）
  const ordered = pills.slice().sort((a, b) => Number(a.props.cy) - Number(b.props.cy))
  for (let i = 1; i < ordered.length; i += 1) {
    const gap = (Number(ordered[i].props.cy) - Number(ordered[i].props.ry)) - (Number(ordered[i - 1].props.cy) + Number(ordered[i - 1].props.ry))
    if (gap < 4) t50Guards.push(label + ': 相邻椭圆只隔 ' + gap.toFixed(1) + 'px')
  }
  // hub 圆内标签：纯前缀，不带省略号，1–2 行，共 2–4 字。
  const hubChars = byClass(draw, 'wr-walk-hub-char')
  if (hubChars.length === 0) t50Guards.push(label + ': 起点圆内缺标签')
  else {
    const joined = hubChars.map((el) => String(el.props.children || '')).join('')
    if (joined.includes('…')) t50Guards.push(label + ': 起点圆内还在省略：' + joined)
    if (joined.length < 2 || joined.length > 4) t50Guards.push(label + ': 起点圆内标签 ' + joined.length + ' 字（应 2–4）')
    if (joined.length * 15 > 36 * 2 - 10) t50Guards.push(label + ': 起点圆内标签过宽：' + joined)
  }
  if (box.length === 4) {
    const widest = Math.max(...pills.map((pill) => Number(pill.props.rx) * 2))
    const leftmost = Math.min(...pills.map((pill) => Number(pill.props.cx) - Number(pill.props.rx)))
    if (leftmost + widest > box[2] - 8) t50Guards.push(label + ': 椭圆右缘压到画布边')
  }
}
// 10 字书名一行放下；13 字书名切成 10+3。
const t50Long = byLabel0('walk-graph-long-title')
if (t50Long) {
  const one = String(((byClass(t50Long, 'wr-walk-node-char')[1] || {}).props || {}).children || '')
  const two = String(((byClass(t50Long, 'wr-walk-node-char2')[1] || {}).props || {}).children || '')
  if (one !== '资本主义与二十一世纪') t50Guards.push('R7-e: 10 字书名应一行放下：' + one)
  if (two !== '') t50Guards.push('R7-e: 10 字书名不该有第二行：' + two)
  const longOne = String(((byClass(t50Long, 'wr-walk-node-char')[0] || {}).props || {}).children || '')
  const longTwo = String(((byClass(t50Long, 'wr-walk-node-char2')[0] || {}).props || {}).children || '')
  if (longOne !== '资本主义与二十一世纪') t50Guards.push('R7-e: 13 字书名首行不是前 10 字：' + longOne)
  if (longTwo !== '的世界') t50Guards.push('R7-e: 13 字书名次行不是「的世界」：' + longTwo)
}
// 宽栏留白口径：图谱按 1.35 倍（594/440）居中，1440 视口下左右各约 59px，不再是一大片空洞。
const t50SvgRule = (() => {
  const at = code.indexOf('.wr-walk-svg{')
  if (at < 0) return ''
  const close = code.indexOf('}', at)
  return close < 0 ? '' : code.slice(at, close)
})()
if (!t50SvgRule.includes('width:100%')) t50Guards.push('R7-e: 图谱没有按栏宽自适应')
if (!t50SvgRule.includes('max-width:594px')) t50Guards.push('R7-e: 图谱放大上限不是 594px')
if (!t50SvgRule.includes('margin:0 auto')) t50Guards.push('R7-e: 图谱没有居中')
if (Math.abs(594 / 440 - 1.35) > 0.01) t50Guards.push('R7-e: 放大倍数口径不是 1.35')
if (!t50SvgRule.includes('height:auto')) t50Guards.push('R7-e: 图谱高度没有随宽度收放')

const t46Guards = []
if (typeof smoke.HourChart !== 'function') t46Guards.push('client module 未暴露 HourChart')
const cssRule = (selector) => {
  const at = code.indexOf(selector)
  if (at < 0) return ''
  const open = code.indexOf('{', at)
  const close = open < 0 ? -1 : code.indexOf('}', open)
  return open < 0 || close < 0 ? '' : code.slice(open + 1, close)
}
const hourBarRule = cssRule('.wr-hour .wr-hour-bar')
if (!hourBarRule.includes('color-mix(in srgb,var(--wr-sage) 60%,var(--wr-moss))')) t46Guards.push('时段柱没用 sage/moss 混合基色')
if (!hourBarRule.includes('border-radius:3px 3px 0 0')) t46Guards.push('时段柱圆角不是 3px')
if (!hourBarRule.includes('margin-bottom:2px')) t46Guards.push('时段柱底部没留 2px')
const hourTickRule = cssRule('.wr-hour .wr-hour-col[data-tick=true]')
if (!hourTickRule.includes('box-shadow:inset 1px 0 0 var(--wr-divider)')) t46Guards.push('每 6 小时的分隔线缺失')
const hourPeakRule = cssRule('.wr-hour .wr-hour-col[data-peak=true] .wr-hour-bar')
if (!hourPeakRule.includes('var(--dsw-alias-brand-primary)')) t46Guards.push('峰值柱没用主色')
const hourLabelRule = cssRule('.wr-hour .wr-hour-label')
if (!hourLabelRule.includes('font-size:10.5px') || !hourLabelRule.includes('var(--wr-ink-mute)')) t46Guards.push('轴标签字号/颜色不是 10.5px ink-mute')
if (!hourLabelRule.includes('tabular-nums')) t46Guards.push('轴标签没用等宽数字')

const hourDraw = byLabel0('hour-chart')
if (!hourDraw) t46Guards.push('hour-chart: 未渲染')
else {
  const cols = byClass(hourDraw, 'wr-hour-col')
  if (cols.length !== 24) t46Guards.push('hour-chart: 柱子 ' + cols.length + ' 根（应为 24）')
  else {
    const expect = ['6时', '9时', '12时', '15时', '18时', '21时', '0时', '3时']
    const labels = byClass(hourDraw, 'wr-hour-label')
      .map((el) => String(el.props.children || '').trim())
      .filter((text) => text.length > 0)
    if (labels.length !== expect.length) t46Guards.push('hour-chart: 轴标签 ' + labels.length + ' 个（应为 ' + expect.length + '）')
    else {
      const heads = ['6', '9', '12', '15', '18', '21', '0', '3']
      for (let index = 0; index < heads.length; index += 1) {
        if (!labels[index].startsWith(heads[index])) t46Guards.push('hour-chart: 第 ' + index + ' 个轴标签 ' + labels[index] + '（应以 ' + heads[index] + ' 开头）')
      }
    }
    if (cols[0].props['data-tick'] !== 'true') t46Guards.push('hour-chart: 6 时没有分隔线')
    const firstTitle = String(cols[0].props.title || '')
    if (!/^06:00–07:00 · /.test(firstTitle)) t46Guards.push('hour-chart: 6 时 tooltip 不是 06:00–07:00 区间：' + firstTitle)
    const peakCols = cols.filter((el) => el.props['data-peak'] === 'true')
    if (peakCols.length !== 1) t46Guards.push('hour-chart: 峰值柱 ' + peakCols.length + ' 根（应为 1）')
    else if (String(peakCols[0].props.title || '').indexOf('20:00–21:00') !== 0) t46Guards.push('hour-chart: 峰值柱不在 20 时')
    if (!hourDraw.text.includes('dash.hourPeak')) t46Guards.push('hour-chart: 缺峰值小字（dash.hourPeak）')
    if (String((cols[14] && cols[14].props['data-peak']) || '') !== 'true') t46Guards.push('hour-chart: 20 时不是峰值柱')
  }
}
const hourEmpty = byLabel0('hour-chart-empty')
if (!hourEmpty) t46Guards.push('hour-chart-empty: 未渲染')
else if (!hourEmpty.text.includes('—')) t46Guards.push('hour-chart-empty: 空数据没有回落占位')

const walkSvgRule = cssRule('.wr-walk-svg')
if (!walkSvgRule.includes('width:100%')) t46Guards.push('漫步 svg 没有铺满栏宽')
const walkMax = /max-width:(\d+)px/.exec(walkSvgRule)
if (!walkMax) t46Guards.push('漫步 svg 缺放大上限')
else {
  if (Number(walkMax[1]) !== Math.round(440 * 1.35)) t46Guards.push('漫步 svg 放大上限 ' + walkMax[1] + 'px（应为 594px = 440×1.35）')
  if (Number(walkMax[1]) / 440 > 1.35) t46Guards.push('放大倍数超过 1.35×，右边界可能越出容器')
  if (Number(walkMax[1]) > 594) t46Guards.push('放大后右边界会越出容器')
}
if (!walkSvgRule.includes('margin:0 auto')) t46Guards.push('漫步 svg 超过上限后没有居中留白')
if (walkSvgRule.includes('max-height')) t46Guards.push('漫步 svg 仍按 max-height 压扁，宽栏会留白')
const walkOverview = byLabel0('overview')
if (walkOverview && !walkOverview.text.includes('dash.hourHint')) t46Guards.push('overview: 时段图缺 dash.hourHint 说明')
if (typeof smoke.walkGraphHeight !== 'function') t46Guards.push('walkGraphHeight 丢失，高度档位不受控')
else for (const [count, height] of [[3, 300], [5, 360], [7, 460]]) {
  if (smoke.walkGraphHeight(count) !== height) t46Guards.push('漫步高度档位 ' + count + ' 条 → ' + smoke.walkGraphHeight(count) + '（应为 ' + height + '）')
}

const t18Guards = []
const t18PanelDraw = byLabel0('insight-panel-cites')
if (!t18PanelDraw) t18Guards.push('insight-panel-cites: 未渲染')
else {
  if (!t18PanelDraw.text.includes('insight.cite.title')) t18Guards.push('insight-panel-cites: 结果区没有「引用」列表')
  if (byClass(t18PanelDraw, 'wr-ins-cite').length < 2) t18Guards.push(`insight-panel-cites: 引用条目只有 ${byClass(t18PanelDraw, 'wr-ins-cite').length} 条`)
  if (!t18PanelDraw.text.includes('insight.panel.copy')) t18Guards.push('insight-panel-cites: 缺「复制」按钮')
  if (!t18PanelDraw.text.includes('insight.panel.export')) t18Guards.push('insight-panel-cites: 缺「导出 Markdown」按钮')
  if (!t18PanelDraw.text.includes('insight.scope.all')) t18Guards.push('insight-panel-cites: 范围选择没了')
}
const t18NoModelDraw = byLabel0('insight-panel-nomodel')
if (!t18NoModelDraw) t18Guards.push('insight-panel-nomodel: 未渲染')
else {
  if (!t18NoModelDraw.text.includes('insight.noModel')) t18Guards.push('insight-panel-nomodel: 没说明为什么不能生成')
  if (byClass(t18NoModelDraw, 'wr-spinner').length !== 0) t18Guards.push('insight-panel-nomodel: 说明旁还挂着转圈图标')
}
const t18WalkDraw = byLabel0('walk-ready')
if (!t18WalkDraw) t18Guards.push('walk-ready: 未渲染')
else {
  // 1.4.0: WalkView renders HTML walk cards + breadcrumb trail + toggleable Bezier wires.
  if (byClass(t18WalkDraw, 'wr-walk-stage').length !== 1) t18Guards.push('walk-ready: 缺漫步舞台 wr-walk-stage')
  if (byClass(t18WalkDraw, 'wr-walk-trail-bar').length !== 1) t18Guards.push('walk-ready: 缺轨迹面包屑条 wr-walk-trail-bar')
  if (byClass(t18WalkDraw, 'wr-walk-anchor').length !== 1) t18Guards.push('walk-ready: 缺起点锚定卡 wr-walk-anchor')
  if (byClass(t18WalkDraw, 'wr-walk-cards').length !== 1) t18Guards.push('walk-ready: 缺线索卡列表 wr-walk-cards')
  if (byClass(t18WalkDraw, 'wr-walk-wires').length !== 1) t18Guards.push('walk-ready: 缺贝塞尔连线层 wr-walk-wires')
  if (byClass(t18WalkDraw, 'wr-clue-icon').length !== 0) t18Guards.push('walk-ready: 线索卡还画着图标')
  if (byClass(t18WalkDraw, 'wr-walk-imgbtn').length !== 0) t18Guards.push('walk-ready: 不应再出现旧的手动保存图片按钮')
  const interactiveClues = byClass(t18WalkDraw, 'wr-clue').filter((el) => el.props['data-interactive'] === 'true')
  if (interactiveClues.length !== t18WalkLinks.length) t18Guards.push(`walk-ready: 可交互线索卡 ${interactiveClues.length} 张（应为 ${t18WalkLinks.length}）`)
  if (!t18WalkDraw.text.includes('walk.wire.on')) t18Guards.push('walk-ready: 缺连线开关 walk.wire.on')
  if (!t18WalkDraw.text.includes('walk.trail.pack')) t18Guards.push('walk-ready: 缺轨迹导出按钮 walk.trail.pack')
  // commit 4517259 移除线索手动保存按钮（漫步自动入库），线索卡保留回看书/书摘入口。
  if (t18WalkDraw.text.includes('walk.action.save')) t18Guards.push('walk-ready: 手动保存入口不应回潮')
  if (t18WalkDraw.text.includes('walk.action.saveWalk')) t18Guards.push('walk-ready: 整图保存入口还没删')
  if (!t18WalkDraw.text.includes('walk.fail.noModel')) t18Guards.push('walk-ready: 降级原因没按 code 说清楚')
  if (!t18WalkDraw.text.includes('walk.action.settings')) t18Guards.push('walk-ready: 无模型时没有去设置入口')
  if (!t18WalkDraw.text.includes('walk.action.retry')) t18Guards.push('walk-ready: 失败时没有再试一次')
  if (!t18WalkDraw.text.includes('walk.rel.concept')) t18Guards.push('walk-ready: 关系类型没走 locale')
  if (byClass(t18WalkDraw, 'wr-walk-filters').length !== 1) t18Guards.push('walk-ready: 多关系类型时缺筛选条 wr-walk-filters')
  // 点「从这里出发 →」= 换中心：必须落到 startRef（第 5 个 state）并让 round +1，且阻止冒泡。
  const jumpBtns = byClass(t18WalkDraw, 'wr-clue-jump')
  if (jumpBtns.length !== t18WalkLinks.length) t18Guards.push(`walk-ready: 跳转按钮 ${jumpBtns.length} 个（应为 ${t18WalkLinks.length}）`)
  else {
    const target = t18WalkLinks[0]
    let stopped = false
    const before = smokeSetters.length
    jumpBtns[0].props.onClick({ stopPropagation() { stopped = true } })
    const fresh = smokeSetters.slice(before)
    const startHit = fresh.find((item) => item.at === 4)
    const roundHit = fresh.find((item) => item.at === 3)
    if (!stopped) t18Guards.push('walk-ready: 点跳转按钮没有阻止冒泡')
    if (!startHit || String(startHit.updater) !== String(target.ref)) t18Guards.push('walk-ready: 点跳转按钮没有把起点换成它')
    if (!roundHit || (typeof roundHit.updater === 'function' ? roundHit.updater(0) : roundHit.updater) !== 1) t18Guards.push('walk-ready: 点跳转按钮没有触发重抽')
  }
}
const tWalkDrawer = byLabel0('walk-trail-drawer')
if (!tWalkDrawer) t18Guards.push('walk-trail-drawer: 未渲染')
else {
  if (byClass(tWalkDrawer, 'wr-modal-mask').length !== 1) t18Guards.push('walk-trail-drawer: 应使用居中高 z-index 浮层 wr-modal-mask')
  if (byClass(tWalkDrawer, 'wr-walk-drawer-resize').length !== 1) t18Guards.push('walk-trail-drawer: 缺右下角缩放手柄')
  if (byClass(tWalkDrawer, 'wr-quote-close').length !== 1) t18Guards.push('walk-trail-drawer: 缺右上角关闭按钮')
  if (!tWalkDrawer.text.includes('export.close')) t18Guards.push('walk-trail-drawer: 缺关闭文案 export.close')
  if (!tWalkDrawer.text.includes('walk.trail.drawerTitle')) t18Guards.push('walk-trail-drawer: 缺抽屉标题')
  const preEl = byClass(tWalkDrawer, 'wr-walk-drawer-pre')[0]
  const preText = String((preEl && preEl.props && preEl.props.children) || '')
  if (!preText.includes('## 游走路径')) t18Guards.push('walk-trail-drawer: 缺游走路径')
  if (!preText.includes('## 引用核验表')) t18Guards.push('walk-trail-drawer: 缺引用核验表')
  if (!preText.includes('containsAI: false')) t18Guards.push('walk-trail-drawer: 缺 containsAI: false')
}
if (typeof smoke.buildWalkTrailMarkdown !== 'function') t18Guards.push('client module 未暴露 buildWalkTrailMarkdown')
else {
  const md = smoke.buildWalkTrailMarkdown(tWalkTrailFixture)
  if (!md.includes('> 原文锚点：可见性是一个陷阱。')) t18Guards.push('buildWalkTrailMarkdown: 缺想法原文锚点')
  if (!md.includes('| 书中原文 |') || !md.includes('| 个人想法 |')) t18Guards.push('buildWalkTrailMarkdown: 未隔离书中原文与个人想法')
}
// ---- t26：去掉加载图标与骨架、16 图标尺寸上限、图谱新版结构、洞察不自动生成 ----
const t26Guards = []
for (const label of ['insights-data', 'insights-model-off', 'insights-model-on', 'walk-data', 'walk-ready']) {
  const draw = byLabel0(label)
  if (!draw) {
    t26Guards.push(label + ': 未渲染')
    continue
  }
  const spinners = byClass(draw, 'wr-spinner').length
  const skels = byClass(draw, 'wr-ins-skel').length
  if (spinners !== 0) t26Guards.push(label + ': 还留着转圈图标 ' + spinners)
  if (skels !== 0) t26Guards.push(label + ': 还留着骨架条 ' + skels)
  // 图标不许当装饰满天飞：洞察视图里最多出现页签/卡片/按钮上的那几个
  if (label.startsWith('insights') && byClass(draw, 'wr-ins-icon').length > 8) t26Guards.push(label + ': 图标过多')
}
const t26Streaming = byLabel0('insight-panel-streaming')
if (!t26Streaming) t26Guards.push('insight-panel-streaming: 未渲染')
else {
  if (!t26Streaming.text.includes('insight.state.generating')) t26Guards.push('insight-panel-streaming: 生成中没有安静文字')
  if (byClass(t26Streaming, 'wr-spinner').length !== 0) t26Guards.push('insight-panel-streaming: 还有转圈图标')
  if (byClass(t26Streaming, 'wr-ins-skel').length !== 0) t26Guards.push('insight-panel-streaming: 还有骨架条')
  if (t26Streaming.text.includes('insight.state.thinkingHint')) t26Guards.push('insight-panel-streaming: 还在念旧的长说明')
}
// 卡片/面板里的图标尺寸上限：16px（视觉上不超过 20px）
const iconSize = /\.wr-ins-icon svg\{width:(\d+)px/.exec(code)
if (!iconSize) t26Guards.push('图标尺寸没写死在 CSS 里')
else if (Number(iconSize[1]) > 20) t26Guards.push('卡片图标 ' + iconSize[1] + 'px，超过 20px 上限')
// 图谱（保留的 WalkGraph 组件单测）：曲线而不是直线，节点直径不超过 56（半径 23）
const t26Graph = byLabel0('walk-graph-ready')
if (t26Graph) {
  const edges = byClass(t26Graph, 'wr-walk-edge')
  if (edges.length !== t18WalkLinks.length) t26Guards.push('图谱连线 ' + edges.length + ' 条（应为 ' + t18WalkLinks.length + '）')
  if (edges.some((edge) => !String(edge.props.d || '').includes('C'))) t26Guards.push('图谱连线还是直线')
  const pills = byClass(t26Graph, 'wr-walk-node-pill')
  if (pills.some((pill) => Number(pill.props.ry) * 2 > 60)) t26Guards.push('图谱节点高度超过 60px')
  if (byClass(t26Graph, 'wr-walk-hint').length !== 0) t26Guards.push('图谱里还写着提示文字')
}

// ---- t36 (R5-c)：书名片段可辨、连线锚点不重叠、不裁切、关系去冗余、布局平衡 ----
const t36Guards = []
const t36Graph = byLabel0('walk-graph-ready')
if (!t36Graph) t36Guards.push('walk-graph-ready: 未渲染')
else {
  const pills = byClass(t36Graph, 'wr-walk-node-pill')
  const labels = byClass(t36Graph, 'wr-walk-node-char')
  const names = byClass(t36Graph, 'wr-walk-node-name')
  const svg = byClass(t36Graph, 'wr-walk-svg')[0]
  const box = String((svg && svg.props.viewBox) || '').split(/\s+/).map(Number)
  // 1) 节点片段：2–5 字（长名带「…」），是书名前缀，且与常驻完整书名对得上。
  const cleaned = t18WalkLinks.map((link) => String(link.bookTitle || '').replace(/[《》\s·]/g, ''))
  const nodeTitles = (t36Graph.elements || []).filter((el) => el.tag === 'title').map((el) => String(el.props.children || ''))
  labels.forEach((labelEl, index) => {
    const text = String(labelEl.props.children || '')
    if (text.length < 1 || text.length > 8) t36Guards.push('图谱片段长度异常：' + text)
    if (cleaned[index] && !cleaned[index].startsWith(text.replace('…', ''))) t36Guards.push('图谱片段不是书名开头：' + text)
    if (cleaned[index] && !nodeTitles.some((title) => title.includes(cleaned[index]))) t36Guards.push('节点缺完整书名 tooltip：' + text)
    if (names[index] && String(names[index].props.children || '').trim() === '') t36Guards.push('节点缺常驻说明：' + text)
  })
  // 2) 连线锚点：每条线从 hub 圆缘的不同位置出发。
  const edges = byClass(t36Graph, 'wr-walk-edge')
  const anchors = edges.map((edge) => {
    const match = /^M([\d.]+) ([\d.]+)/.exec(String(edge.props.d || ''))
    return match ? `${match[1]},${match[2]}` : ''
  })
  if (anchors.some((anchor) => anchor === '')) t36Guards.push('图谱连线缺起点')
  if (new Set(anchors).size !== anchors.length) t36Guards.push('图谱连线从同一点发出：' + anchors.join(' / '))
  const hubX = Number((/const hubX = (\d+)/.exec(code) || [])[1])
  const hubY = box.length === 4 ? box[3] / 2 : 180
  // hubR is now conditional: 34 for 1-2 chars, 38 for 3-4 (seed title is 15 chars → hubLabel=4 chars → 38)
  const hubR = 38
  for (const anchor of anchors) {
    if (anchor === '') continue
    const parts = anchor.split(',').map(Number)
    const distance = Math.hypot(parts[0] - hubX, parts[1] - hubY)
    if (Math.abs(distance - (hubR + 9)) > 1.2) t36Guards.push('连线起点不在 hub 光晕外缘：' + anchor + ' 距 ' + distance.toFixed(1))
  }
  // 3) 防裁切：所有椭圆、书名小字与图例都落在 viewBox 内并留 8px 边。
  if (box.length !== 4 || box.some((value) => !Number.isFinite(value))) t36Guards.push('图谱 viewBox 缺失')
  else {
    for (const pill of pills) {
      const x = Number(pill.props.cx) - Number(pill.props.rx)
      const y = Number(pill.props.cy) - Number(pill.props.ry)
      const w = Number(pill.props.rx) * 2
      const h = Number(pill.props.ry) * 2
      if (x < 8 || y < 8 || x + w > box[2] - 8 || y + h > box[3] - 8) t36Guards.push(`图谱节点出画布：x=${x.toFixed(1)} y=${y.toFixed(1)} w=${w.toFixed(1)}`)
    }
    for (const name of names) {
      const x = Number(name.props.x)
      const y = Number(name.props.y)
      const width = String(name.props.children || '').length * 10.5
      if (x - width / 2 < 8 || y > box[3] - 8 || x + width / 2 > box[2] - 8) t36Guards.push('图谱书名小字出画布：' + String(name.props.children || ''))
    }
    const hubNames = byClass(t36Graph, 'wr-walk-hub-name')
    if (hubNames.length !== 1) t36Guards.push('起点圆下缺常驻短说明')
    else {
      const hubText = String(hubNames[0].props.children || '')
      const placeholder = /^[a-z]+\./.test(hubText)
      for (const line of hubNames) {
        const text = String(line.props.children || '')
        if (text.length === 0) t36Guards.push('起点圆下短说明是空的')
        if (placeholder) continue
        const half = (text.length * 11) / 2
        const cx = Number(line.props.x)
        if (!(cx - half >= 8 && cx + half <= box[2] - 8)) t36Guards.push('起点说明横向出画布：' + text)
        if (!(Number(line.props.y) <= box[3] - 8)) t36Guards.push('起点说明掉出画布底部：' + text)
      }
    }
  }
  // 4) 关系去冗余：图例只列一次，多数关系不在每个节点旁重复。
  const legendItems = byClass(t36Graph, 'wr-walk-legend-item')
  const relations = t18WalkLinks.map((link) => String(link.relation || ''))
  const distinct = Array.from(new Set(relations.filter((relation) => relation !== '')))
  if (legendItems.length !== distinct.length) t36Guards.push(`关系图例 ${legendItems.length} 条（应为 ${distinct.length}）`)
  const nodeRel = names.map((el) => String(el.props.children || ''))
  relations.forEach((relation, index) => {
    if (relation === '') return
    const relText = smoke.walkRelationText ? smoke.walkRelationText(relation) : relation
    if (!nodeRel[index] || !nodeRel[index].includes(relText)) t36Guards.push(`节点说明缺关系：${relation}`)
  })
  // 5) 布局平衡：椭圆左缘对齐（同一 slot.x）、行距均匀、整体重心落在画布中线附近。
  const xs = new Set(pills.map((pill) => Number(pill.props.cx) - Number(pill.props.rx)))
  if (xs.size !== 1) t36Guards.push('图谱节点不在同一列：' + Array.from(xs).join('/'))
  const centers = pills.map((pill) => Number(pill.props.cy))
  if (centers.length > 2) {
    const gaps = centers.slice(1).map((center, index) => center - centers[index])
    if (gaps.some((gap) => Math.abs(gap - gaps[0]) > 1)) t36Guards.push('图谱节点行距不均匀：' + gaps.join('/'))
  }
  if (box.length === 4 && centers.length > 0) {
    const middle = (Math.min(...centers) + Math.max(...centers)) / 2
    if (Math.abs(middle - box[3] / 2) > 12) t36Guards.push('图谱节点群没有竖向居中')
  }
  if (byClass(t36Graph, 'wr-walk-legend').length !== 1) t36Guards.push('图谱缺关系图例')
  // 6) 文字容器：圆里只留 3 字标签；完整起点书名常驻圆下方，按 10.5px 估算宽度且不出画布。
  const hubChar = byClass(t36Graph, 'wr-walk-hub-char')[0]
  const hubName = byClass(t36Graph, 'wr-walk-hub-name')[0]
  if (!hubChar) t36Guards.push('起点圆内缺书名标签')
  else if (String(hubChar.props.children || '').length * 13 > hubR * 2 - 10) {
    t36Guards.push('起点圆内标签过宽：' + String(hubChar.props.children || ''))
  }
  if (!hubName) t36Guards.push('R6-a: 起点圆下缺常驻书名')
  else {
    const hubText = String(hubName.props.children || '')
    if (hubText.length === 0) t36Guards.push('R6-a: 起点圆下书名是空的')
    if (!(Number(hubName.props.y) > hubY + hubR + 2)) t36Guards.push('R6-a: 起点书名没有落在圆下方')
    if (box.length === 4 && !/^[a-z]+\./.test(hubText)) {
      const half = (hubText.length * 11) / 2
      const cx = Number(hubName.props.x)
      if (!(cx - half >= 8 && cx + half <= box[2] - 8)) t36Guards.push('R6-a: 起点说明横向出画布：' + hubText)
      if (!(Number(hubName.props.y) <= box[3] - 8)) t36Guards.push('R6-a: 起点说明掉出画布底部：' + hubText)
    }
    const hubTitles = (t36Graph.elements || []).filter((el) => el.tag === 'title').map((el) => String(el.props.children || ''))
    const seedTitle = String((t18WalkSeed && t18WalkSeed.bookTitle) || '')
    if (seedTitle && !hubTitles.includes(seedTitle)) t36Guards.push('R6-a: 起点书名缺完整 <title>：' + seedTitle)
  }
  const cubic = (p0, p1, p2, p3, t) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3
  const edgePoints = edges.map((edge) => {
    const nums = String(edge.props.d || '').match(/[-\d.]+/g) || []
    const values = nums.map(Number)
    if (values.length < 8) return []
    const points = []
    for (let t = 0.08; t <= 0.9; t += 0.02) {
      points.push([
        cubic(values[0], values[2], values[4], values[6], t),
        cubic(values[1], values[3], values[5], values[7], t),
      ])
    }
    return points
  })
  if (hubName && box.length === 4 && !/^[a-z]+\./.test(String(hubName.props.children || ''))) {
    const half = (String(hubName.props.children || '').length * 11) / 2
    const hubBox = {
      x1: Number(hubName.props.x) - half,
      x2: Number(hubName.props.x) + half,
      y1: Number(hubName.props.y) - 10,
      y2: Number(hubName.props.y) + 3,
    }
    const hubCx = Number((/const hubX = (\d+)/.exec(code) || [])[1] || 76)
    const hubCy = box[3] / 2
    edgePoints.forEach((points) => {
      for (const [px, py] of points) {
        if (Math.hypot(px - hubCx, py - hubCy) < hubR + 12) continue
        if (px >= hubBox.x1 - 2 && px <= hubBox.x2 + 2 && py >= hubBox.y1 && py <= hubBox.y2) {
          t36Guards.push('R6-a: 连线压住起点说明')
          break
        }
      }
    })
  }
  pills.forEach((pill, index) => {
    const x = Number(pill.props.cx) - Number(pill.props.rx)
    const y = Number(pill.props.cy) - Number(pill.props.ry)
    const w = Number(pill.props.rx) * 2
    const hh = Number(pill.props.ry) * 2
    const name = names[index]
    const nameText = name ? String(name.props.children || '') : ''
    const nameWidth = /^walk\./.test(nameText) ? 64 : nameText.length * 10.5
    const nameBox = name
      ? {
          x1: Number(name.props.x) - nameWidth / 2,
          x2: Number(name.props.x) + nameWidth / 2,
          y1: Number(name.props.y) - 10,
          y2: Number(name.props.y) + 3,
        }
      : null
    const ownEdge = edgePoints[index] || []
    for (const [px, py] of ownEdge) {
      if (px >= x - 2 && px <= x + w + 2 && py >= y - hh / 2 && py <= y + hh / 2) t36Guards.push('连线穿过胶囊：' + index)
      if (nameBox && px >= nameBox.x1 - 2 && px <= nameBox.x2 + 2 && py >= nameBox.y1 && py <= nameBox.y2) t36Guards.push('连线压住书名小字：' + index)
    }
  })
}
// 洞察：挂载后不自动生成（不主动发起 SSE）
const insightsFn = code.slice(code.indexOf('function InsightsView'), code.indexOf('function walkNodeSlots'))
if (insightsFn.includes('streamInsight(')) t26Guards.push('洞察视图在挂载时就发起生成')
const walkFn = code.slice(code.indexOf('function WalkView'), code.indexOf('// craft.json is not a place'))
if (!walkFn.includes("round === 0 && startRef === ''")) t26Guards.push('漫步视图失去了"不自动联网"的闸门')

// 1.3.0：一级导航只有六项；四段旅程、关系卡与脉络块必须真的下线。
const versionGuards = []
const topDraw = byLabel('overview')
const topNav = topDraw ? (topDraw.elements || []).filter((el) => String(el.props.className || '') === 'wr-topnav-tab') : []
if (topNav.length !== 7) versionGuards.push(`一级导航有 ${topNav.length} 项（应为 7）`)
if (topNav.map((el) => el.props['data-view']).join(',') !== 'overview,shelf,notes,thoughts,insights,walk,atlas') versionGuards.push(`一级导航顺序不对（${topNav.map((el) => el.props['data-view']).join(',')}）`)
if (!topNav.some((el) => el.props['data-active'] === 'true')) versionGuards.push('一级导航没有标出当前页')
if ((topDraw && topDraw.text) && /journey\.|nav\.read|nav\.think|nav\.create|nav\.grow/.test(topDraw.text)) versionGuards.push('总览里还有四段旅程的残留')
const insightsDraw = byLabel('insights')
if (!insightsDraw) versionGuards.push('insights: 未渲染')
else for (const needle of ['insights.empty.title', 'insights.empty.next']) if (!insightsDraw.text.includes(needle)) versionGuards.push('insights: 空态缺 ' + needle)
// 无可用模型时常显「本地整理」，可用时不误报，字段缺失按未知处理。
const insightsOff = byLabel('insights-model-off')
const insightsOn = byLabel('insights-model-on')
const insightsUnknown = byLabel('insights-model-unknown')
if (!insightsOff) versionGuards.push('insights-model-off: 未渲染')
else if (!insightsOff.text.includes('insight.noModel')) versionGuards.push('insights-model-off: 缺可操作的模型提示')
if (!insightsOn) versionGuards.push('insights-model-on: 未渲染')
else if (insightsOn.text.includes('insight.noModel') || insightsOn.text.includes('insights.degradedLocal')) versionGuards.push('insights-model-on: 有模型时误报降级')
if (!insightsUnknown) versionGuards.push('insights-model-unknown: 未渲染')
else if (insightsUnknown.text.includes('insight.noModel')) versionGuards.push('insights-model-unknown: 字段缺失时误报降级')
// 1.3.1：洞察沉淀卡已删；年度卡底部的两个出口也删了，热力图自己带年份条。
if (!topDraw) versionGuards.push('overview: 未渲染')
else {
  if (topDraw.text.includes('overview.stash.title')) versionGuards.push('overview: 洞察沉淀卡还留着')
  if (topDraw.text.includes('dash.heatHint')) versionGuards.push('overview: 热力图还留着旧副标题')
  const doors = (topDraw.elements || []).filter((el) => ['insights', 'walk'].includes(String(el.props['data-go'] || '')))
  if (doors.length !== 0) versionGuards.push(`overview: 年度卡出口按钮还有 ${doors.length} 个（应为 0）`)
  const foot = (topDraw.elements || []).filter((el) => String(el.props.className || '').includes('wr-card-foot'))
  if (foot.length !== 0) versionGuards.push(`overview: 还留着卡底出口栏 ${foot.length} 个`)
  const heatBar = (topDraw.elements || []).filter((el) => el.props['data-heat-year'] !== undefined)
  if (heatBar.length !== 1) versionGuards.push(`overview: 热力图年份条有 ${heatBar.length} 个`)
}
const walkDraw = byLabel('walk')
if (!walkDraw) versionGuards.push('walk: 未渲染')
else for (const needle of ['walk.empty.title', 'walk.empty.next']) if (!walkDraw.text.includes(needle)) versionGuards.push('walk: 空态缺 ' + needle)
if (byLabel('book') && /thread\.|chain\.title/.test(byLabel('book').text)) versionGuards.push('书页还留着脉络块')
if (byLabel('notes') && byLabel('notes').text.includes('nav.relate')) versionGuards.push('笔记卡上还有「放回书里看」')
if (byLabel('thoughts') && byLabel('thoughts').text.includes('nav.relate')) versionGuards.push('想法卡上还有「放回书里看」')
// 只读归档：四组计数、最近条目、导出与关闭入口。
const archiveDraw = byLabel('archive')
if (!archiveDraw) versionGuards.push('archive: 未渲染')
else {
  for (const key of ['craftArchive.works', 'craftArchive.responses', 'craftArchive.materials', 'craftArchive.topics']) if (!archiveDraw.text.includes(key)) versionGuards.push('archive: 缺分组 ' + key)
  for (const key of ['craftArchive.exportMd', 'craftArchive.exportJson', 'craftArchive.readonly']) if (!archiveDraw.text.includes(key)) versionGuards.push('archive: 缺 ' + key)
  const closes = (archiveDraw.elements || []).filter((el) => el.props['data-action'] === 'close')
  if (closes.length !== 1) versionGuards.push(`archive: 关闭入口有 ${closes.length} 个`)
}
const archiveFailed = byLabel('archive-failed')
if (!archiveFailed) versionGuards.push('archive-failed: 未渲染')
else if (!archiveFailed.text.includes('craftArchive.failed')) versionGuards.push('archive-failed: 没交代读取失败')
const archiveEmpty = byLabel('archive-empty')
if (!archiveEmpty) versionGuards.push('archive-empty: 未渲染')
else if (!archiveEmpty.text.includes('craftArchive.emptyGroup')) versionGuards.push('archive-empty: 空分组没有说明')
// 1.3.1 G1：标题下不再写统计副标题；搜索框并入导航行，站在「随机漫步」右侧。
const ruleText = (selector) => {
  const at = code.indexOf(selector + '{')
  if (at < 0) return ''
  const end = code.indexOf('}', at)
  return code.slice(at, end)
}
if (topDraw) {
  const els = topDraw.elements || []
  const at = (test) => els.findIndex(test)
  const headAt = at((el) => String(el.props.className || '') === 'wr-head')
  const rightAt = at((el) => String(el.props.className || '') === 'wr-head-right')
  const navAt = at((el) => String(el.props.className || '') === 'wr-topnav')
  const searchAt = at((el) => String(el.props.className || '') === 'wr-head-search')
  const bodyAt = at((el) => String(el.props.className || '').split(' ').includes('wr-body'))
  if (els.some((el) => String(el.props.className || '') === 'wr-brand-sub')) versionGuards.push('顶栏: 还留着统计副标题')
  if (headAt < 0 || rightAt < 0) versionGuards.push('顶栏: 结构不完整')
  else if (!(rightAt > headAt)) versionGuards.push('顶栏: 右侧动作区不在顶栏里')
  if (navAt < 0 || searchAt < 0) versionGuards.push('顶栏: 导航或搜索没渲染')
  else {
    if (!(navAt > rightAt)) versionGuards.push('顶栏: 导航不在右侧动作区')
    if (!(searchAt > navAt)) versionGuards.push('顶栏: 搜索框不在导航右侧')
    if (bodyAt > 0 && !(searchAt < bodyAt)) versionGuards.push('顶栏: 搜索框跑到内容区去了')
  }
}
if (ruleText('.wr-brand-sub') !== '') versionGuards.push('CSS: .wr-brand-sub 规则还在')
const searchRule = ruleText('.wr-head-search')
if (!searchRule.includes('flex:1 1 170px') || !searchRule.includes('max-width:220px')) versionGuards.push('CSS: 搜索框没有收窄到 220px')
if (!ruleText('.wr-search input:focus').includes('box-shadow:0 0 0 2px')) versionGuards.push('CSS: 搜索聚焦没有品牌色提示')
// 1.3.1 G1c：总览卡片去边框，night 下用 wash 托起层次。
const dashRule = ruleText('.wr-card-dash')
if (!dashRule.includes('border:0')) versionGuards.push('CSS: 总览卡片还带边框')
if (dashRule.includes('border:1px solid')) versionGuards.push('CSS: 总览卡片还有 1px 边框线')
const darkDash = ruleText('.wr-root[data-view=overview][data-palette=espresso] .wr-card-dash,.wr-root[data-view=overview][data-palette=obsidian] .wr-card-dash')
if (!darkDash.includes('background:var(--wr-wash)')) versionGuards.push('CSS: 暗色下卡片与纸色糊成一片')
// 1.3.1 第四轮 R4-a：年度卡里的 kpi 小格也不许带边框，暗色下改成纸色内嵌。
const kpiRule = ruleText('.wr-kpi')
if (!kpiRule.includes('border:0')) versionGuards.push('CSS: kpi 小格还带边框')
if (kpiRule.includes('border:1px solid')) versionGuards.push('CSS: kpi 小格还有 1px 边框线')
if (!ruleText('.wr-root[data-view=overview][data-palette=espresso] .wr-kpi,.wr-root[data-view=overview][data-palette=obsidian] .wr-kpi').includes('background:var(--wr-paper)')) versionGuards.push('CSS: 暗色下 kpi 与卡底糊成一片')
// 1.3.1 第五轮 R5-a：导航组、年份切换器、分段控件、筛选胶囊一律去框，选中态靠底色/下划线。
const navRule = ruleText('.wr-topnav')
if (!navRule.includes('border:0') || navRule.includes('border:1px solid')) versionGuards.push('CSS: 导航容器还带边框')
const yearbarRule = ruleText('.wr-yearbar')
if (!yearbarRule.includes('border:0') || yearbarRule.includes('border:1px solid')) versionGuards.push('CSS: 年份切换器还带边框')
if (!ruleText('.wr-seg').includes('border:0')) versionGuards.push('CSS: 分段控件还带边框')
const chipRule = ruleText('.wr-chip')
if (!chipRule.includes('border:0') || chipRule.includes('border:1px solid')) versionGuards.push('CSS: 筛选胶囊还带边框')
if (!ruleText('.wr-topnav-tab[data-active=true],.wr-topnav-tab[data-active=true]:hover').includes('box-shadow:inset 0 -2px 0')) versionGuards.push('CSS: 导航选中态没有下划线强调')
// 1.3.1 第六轮 R6-b：搜索/输入去边框改 wash 底，聚焦仍有品牌色环；说明块加 wash 容器。
if (!ruleText('.wr-search input').includes('border:0')) versionGuards.push('CSS: 搜索框还带边框')
if (!ruleText('.wr-search input').includes('background:var(--wr-wash)')) versionGuards.push('CSS: 搜索框没有 wash 底')
if (!ruleText('.wr-input').includes('border:0')) versionGuards.push('CSS: 输入框还带边框')
if (!ruleText('.wr-input').includes('background:var(--wr-wash)')) versionGuards.push('CSS: 输入框没有 wash 底')
if (!ruleText('.wr-input:focus').includes('box-shadow:0 0 0 2px')) versionGuards.push('CSS: 输入框聚焦没有品牌色提示')
const notesRule = ruleText('.wr-settings-notes')
if (!notesRule.includes('background:var(--wr-wash)')) versionGuards.push('CSS: 说明块没有 wash 容器')
if (!notesRule.includes('border-radius:12px')) versionGuards.push('CSS: 说明块容器圆角不是 12px')
if (!notesRule.includes('padding:14px 16px')) versionGuards.push('CSS: 说明块容器内边距不是 14px 16px')
// 1.3.1 G1d：六页共用同一个内容容器与页宽。
const innerRule = ruleText('.wr-body-inner')
if (!innerRule.includes('max-width:1180px') || !innerRule.includes('width:100%')) versionGuards.push('CSS: 内容区页宽不统一')
for (const label of ['overview', 'shelf', 'notes', 'thoughts', 'insights', 'walk', 'atlas']) {
  const draw = byLabel(label)
  if (!draw) { versionGuards.push(`${label}: 未渲染`); continue }
  const inners = (draw.elements || []).filter((el) => String(el.props.className || '') === 'wr-body-inner')
  if (inners.length !== 1) versionGuards.push(`${label}: 内容区容器有 ${inners.length} 个（应为 1）`)
}
// 1.3.1 G1e：导航计数退成轻量小字，不再当胶囊。
const countRule = ruleText('.wr-topnav-count')
if (!countRule.includes('background:none') || !countRule.includes('opacity:.68')) versionGuards.push('CSS: 导航计数没有弱化')
if (countRule.includes('border-radius:999px')) versionGuards.push('CSS: 导航计数还是胶囊底')
// 1.3.1 G1f：年度卡出口按钮整块删除，locale 也清干净。
if (ruleText('.wr-card-foot') !== '') versionGuards.push('CSS: .wr-card-foot 规则还在')
for (const key of ["'overview.goInsights'", "'overview.goWalk'", "'overview.stash.", "'synced.craftAt'"]) {
  if (code.includes(key)) versionGuards.push('locale: 还留着已删的键 ' + key)
}
// 设置里的只读归档入口：文案在、点得动，且不会顺带把写接口露出来。
const settingsDraw = byLabel('settings-palette') || byLabel('settings-panel')
if (!settingsDraw) versionGuards.push('settings: 未渲染')
else {
  const entry = (settingsDraw.elements || []).find((el) => String(el.props.className || '') === 'wr-btn' && el.props.onClick && String((el.props.children || '')).includes('craftArchive.settingsEntry'))
  if (!entry) versionGuards.push('settings: 没有「历史创作数据（只读）」入口')
}
// 归档导出：两颗按钮都在且都能点（导出走 saveBlob，不需要写接口）。
if (archiveDraw) {
  const exports = (archiveDraw.elements || []).filter((el) => el.tag === 'button' && String(el.props.children || '').includes('craftArchive.export'))
  if (exports.length !== 2) versionGuards.push(`archive: 导出按钮有 ${exports.length} 个（应为 2）`)
  if (!exports.every((el) => typeof el.props.onClick === 'function')) versionGuards.push('archive: 导出按钮点不动')
}
// 旧内页的键还留着（GrowAnnual 仍用），但一级导航不该再露出它们。
if (topNav.some((el) => ['responses', 'works', 'timeline', 'annual', 'relate'].includes(el.props['data-view']))) versionGuards.push('一级导航里还有旧内页')
// 风格：主按钮走品牌色，稿子标题走正文墨色。
const styleOf = (name) => {
  const at = code.indexOf(`.${name}{`)
  if (at < 0) return ''
  const end = code.indexOf('}', at)
  return end > at ? code.slice(at, end) : ''
}
const primaryCss = styleOf('wr-btn-primary')
const titleCss = styleOf('wr-draft-title')
if (primaryCss.indexOf('var(--dsw-alias-brand-primary)') < 0) versionGuards.push('CSS: 主按钮不是品牌色')
if (titleCss.indexOf('color:var(--wr-ink)') < 0) versionGuards.push('CSS: 稿子标题没有用正文墨色')
// 1.3.0：书架双视图。列表与卡片吃同一份 filtered：成员一致，只是呈现与排序不同。
const shelfGuards = []
// 与 ShelfView 同一口径：明细（data.notes 里 kind==='note'、data.thoughts 按 bookId）
// 优先，书对象上的计数只在该类明细整块缺席时兜底。
const noteIndex = new Map()
for (const item of Array.isArray(payload.notes) ? payload.notes : []) {
  if (!item || item.kind !== 'note' || !item.bookId) continue
  noteIndex.set(item.bookId, (noteIndex.get(item.bookId) || 0) + 1)
}
const thoughtIndex = new Map()
for (const item of Array.isArray(payload.thoughts) ? payload.thoughts : []) {
  if (!item || !item.bookId) continue
  thoughtIndex.set(item.bookId, (thoughtIndex.get(item.bookId) || 0) + 1)
}
const noteTotalOf = (book) => (Array.isArray(payload.notes) ? noteIndex.get(book.bookId) || 0 : book.noteCount || 0)
const thoughtTotalOf = (book) => (Array.isArray(payload.thoughts) ? thoughtIndex.get(book.bookId) || 0 : Number(book.thoughtCount) || 0)
const recentOf = (book) => Number(book.readUpdateTime || book.lastNoteTime) || 0
const shelfBooks = payload.books || []
const rowsOf = (draw) => ((draw && draw.elements) || []).filter((el) => el.tag === 'tr' && el.props['data-book'])
const segOf = (draw) =>
  ((draw && draw.elements) || []).filter((el) => el.tag === 'button' && (el.props['data-view'] === 'card' || el.props['data-view'] === 'list'))
const cardDraw = byLabel('shelf')
if (!cardDraw) shelfGuards.push('shelf: 未渲染')
else {
  if ((cardDraw.elements || []).some((el) => el.tag === 'table')) shelfGuards.push('shelf: 默认应是卡片视图，却渲染了表格')
  const seg = segOf(cardDraw)
  if (seg.length !== 2) shelfGuards.push(`shelf: 视图切换有 ${seg.length} 个按钮（应为 2）`)
  else if (seg[0].props['data-active'] !== true || seg[1].props['data-active'] !== false)
    shelfGuards.push('shelf: 卡片态没把「卡片」标成选中')
}
const listDraw = byLabel('shelf-list')
if (!listDraw) shelfGuards.push('shelf-list: 未渲染')
else {
  const table = (listDraw.elements || []).find((el) => el.tag === 'table' && String(el.props.className || '').includes('wr-shelf-table'))
  if (!table) shelfGuards.push('shelf-list: 没有表格')
  // 列表必须是「全部当前筛选结果」，不是分页或抽样。
  const rows = rowsOf(listDraw)
  if (rows.length !== shelfBooks.length) shelfGuards.push(`shelf-list: 只列出 ${rows.length}/${shelfBooks.length} 本`)
  // 七列都在：小封面 / 书名 / 作者 / 分类 / 划线 / 想法 / 最近阅读（外加操作）。
  const classNames = ((listDraw.elements || []).map((el) => String(el.props.className || '')).join(' '))
  for (const col of ['wr-col-cover', 'wr-col-title', 'wr-col-author', 'wr-col-category', 'wr-col-notes', 'wr-col-thoughts', 'wr-col-recent'])
    if (!classNames.includes(col)) shelfGuards.push(`shelf-list: 缺列 ${col}`)
  // 表头排序：四个键都能点，默认按最近阅读降序。
  const sortKeys = ((listDraw.elements || []).filter((el) => el.tag === 'th' && el.props['data-sort'])).map((el) => el.props['data-sort'])
  if (sortKeys.sort().join(',') !== 'notes,recent,thoughts,title') shelfGuards.push(`shelf-list: 可排序表头是 ${sortKeys.join(',')}`)
  const sortedBy = (listDraw.elements || []).filter((el) => el.tag === 'th' && el.props['aria-sort'] === 'descending').map((el) => el.props['data-sort'])
  if (sortedBy.join(',') !== 'recent') shelfGuards.push(`shelf-list: 默认排序标在 ${sortedBy.join(',') || '无'}`)
  const seg = segOf(listDraw)
  if (seg.length !== 2 || seg[1].props['data-active'] !== true) shelfGuards.push('shelf-list: 「列表」没标成选中')
  // 列表独有的两个快捷筛选。
  const filterText = (listDraw.elements || []).map((el) => (el.tag === 'button' ? nodeText(el.props.children || '') : '')).join('|')
  for (const key of ['shelf.filter.notes', 'shelf.filter.thoughts'])
    if (!filterText.includes(key)) shelfGuards.push(`shelf-list: 缺快捷筛选 ${key}`)
  if ((cardDraw && nodeText(cardDraw.elements || []).includes('shelf.filter.notes')) === true)
    shelfGuards.push('shelf: 卡片态不该出现列表的快捷筛选')
  // 列表行点得开：书名与「看笔记」都回到书页。
  const firstRow = rows[0]
  if (!firstRow) shelfGuards.push('shelf-list: 一行都没有')
  else {
    const openers = (listDraw.elements || []).filter((el) => el.tag === 'button' && typeof el.props.onClick === 'function' && String(el.props.className || '').includes('wr-link'))
    if (openers.length !== rows.length) shelfGuards.push(`shelf-list: 书名可点 ${openers.length} 个（应为 ${rows.length}）`)
    else openers[0].props.onClick()
    const quiet = (listDraw.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '').includes('wr-btn-quiet'))
    if (quiet.length !== rows.length) shelfGuards.push(`shelf-list: 「看笔记」按钮 ${quiet.length} 个（应为 ${rows.length}）`)
  }
}
// 搜索框在书架页是「整页转到搜索结果」，所以筛选只测列表自带的两个快捷筛选。
// 排序与筛选的组合：直接挂组件，用 hook 种子把 state 摆到目标值。
const shelfMount = (label, seedList, extra) =>
  renderStandalone(label, smoke.ShelfView, Object.assign({ data: payload, shelfView: 'list', onOpenBook() {} }, extra || {}), seedList)
shelfMount('shelf-sort-notes', ['all', '', 'notes', 'all', 'list', false, false])
const notesDrawn = rowsOf(byLabel('shelf-sort-notes')).map((el) => el.props['data-book'])
const notesExpected = shelfBooks.slice().sort((a, b) => noteTotalOf(b) - noteTotalOf(a)).map((book) => book.bookId)
if (notesDrawn.length === 0 || notesDrawn.join(',') !== notesExpected.join(','))
  shelfGuards.push('shelf-sort-notes: 按划线数排序没排对')
shelfMount('shelf-filter-notes', ['all', '', 'recent', 'all', 'list', true, false])
const onlyNotesRows = rowsOf(byLabel('shelf-filter-notes'))
const notesBooks = shelfBooks.filter((book) => noteTotalOf(book) > 0)
if (onlyNotesRows.length !== notesBooks.length) shelfGuards.push(`shelf-filter-notes: ${onlyNotesRows.length} 行，有笔记的应为 ${notesBooks.length}`)
if (!onlyNotesRows.every((el) => notesBooks.some((book) => book.bookId === el.props['data-book'])))
  shelfGuards.push('shelf-filter-notes: 混进了没有笔记的书')
shelfMount('shelf-filter-thoughts', ['all', '', 'recent', 'all', 'list', false, true])
const thoughtRows = rowsOf(byLabel('shelf-filter-thoughts'))
const thoughtBooks = shelfBooks.filter((book) => thoughtTotalOf(book) > 0)
if (thoughtRows.length !== thoughtBooks.length) shelfGuards.push(`shelf-filter-thoughts: ${thoughtRows.length} 行，有想法的应为 ${thoughtBooks.length}`)
// 非法配置回落卡片：客户端初始化与同步都只认 'list'，其余一律 card。
shelfMount('shelf-mode-bogus', ['all', '', 'recent', 'all', 'list', false, false], { shelfView: 'bogus' })
const normHits = (code.match(/props\.shelfView === 'list' \? 'list' : 'card'/g) || []).length
if (normHits < 2) shelfGuards.push(`shelf: shelfView 归一化只剩 ${normHits} 处（初始 + 同步都要有）`)
// --------------------------------------------------------------- 1.3.0 书摘图
// 四套样式全部走纯几何排版：每行不超栏宽、行数不超上限、正文不压页脚书名，
// 长文必须标截断且末行带省略号；单卡有入口，批量模式没有入口但有提示。
const quoteGuards = []
const quoteLong = '在漫长而安静的夜里，灯下的字句比白天更清楚，人也就更容易承认自己真正想的是什么。'
const quoteNoteFixture = {
  id: 'n_quote_smoke',
  bookId: bookOne.bookId,
  createTime: 1700000000,
  text: quoteLong.repeat(24),
  chapterTitle: '第一章 观火',
  bookTitle: '夜航西飞',
  author: '柏瑞尔·马卡姆',
}
if (
  typeof smoke.quoteCardModel !== 'function' ||
  typeof smoke.quoteCardLayout !== 'function' ||
  typeof smoke.wrapQuoteText !== 'function' ||
  typeof smoke.quoteMeasure !== 'function'
) {
  quoteGuards.push('quote: __smoke 没导出排版/取宽函数')
} else {
  const qModel = smoke.quoteCardModel({
    kind: 'note',
    record: quoteNoteFixture,
    thoughtText: '自己的想法也算进去。',
    user: { nickname: '青果' },
  })
  if (qModel.identity.nickname !== '青果') quoteGuards.push(`quote: 昵称没被采用（${qModel.identity.nickname}）`)
  if (qModel.identity.initial !== '青') quoteGuards.push(`quote: 首字圆章是「${qModel.identity.initial}」（应为「青」）`)
  if (qModel.identity.fallback) quoteGuards.push('quote: 拿到昵称却仍标成降级')
  const anonModel = smoke.quoteCardModel({ kind: 'note', record: quoteNoteFixture })
  if (!anonModel.identity.fallback) quoteGuards.push('quote: 没昵称时没降级')
  // smoke 沙箱里 t() 只回键名，所以断言键名而不是中文。
  if (anonModel.identity.nickname !== 'quote.bylineFallback') quoteGuards.push(`quote: 降级笔名是「${anonModel.identity.nickname}」`)
  if (anonModel.identity.initial !== anonModel.identity.nickname.slice(0, 1).toUpperCase())
    quoteGuards.push(`quote: 降级首字与笔名不一致（${anonModel.identity.initial}）`)
  const styleIds = (smoke.QUOTE_STYLES || []).map((style) => style.id)
  if (styleIds.join(',') !== 'ancient,ink,moss,plain') quoteGuards.push(`quote: 样式只有 ${styleIds.join(',')}`)
  for (const style of smoke.QUOTE_STYLES || []) {
    const layout = smoke.quoteCardLayout(qModel, style.id, { withThought: true })
    const tag = `quote[${style.id}]`
    if (layout.body.lines.length === 0) quoteGuards.push(`${tag}: 正文一行都没排出来`)
    if (layout.body.lines.length > layout.body.maxLines) quoteGuards.push(`${tag}: 排了 ${layout.body.lines.length} 行，超过 ${layout.body.maxLines}`)
    // 行尾允许悬挂一个收尾标点（标点避头），所以宽限放一个标点宽。
    const hangAllowance = smoke.quoteMeasure('，', layout.body.font)
    for (const line of layout.body.lines) {
      const allowed = layout.body.width + (line.slice(-1) === '，' ? hangAllowance : 0) + 0.5
      if (smoke.quoteMeasure(line, layout.body.font) > allowed) quoteGuards.push(`${tag}: 有一行超出栏宽`)
      if (line !== '' && '，。、；：！？）》」』”’.'.includes(line[0])) quoteGuards.push(`${tag}: 有行以标点开头（${line.slice(0, 6)}）`)
    }
    const bodyBottom = layout.body.y + layout.body.lines.length * layout.body.leading
    if (bodyBottom > layout.watermark.y - 12) quoteGuards.push(`${tag}: 正文压到水印区（${bodyBottom} > ${layout.watermark.y - 12}）`)
    if (layout.chapter && bodyBottom > layout.chapter.y - 16) quoteGuards.push(`${tag}: 正文压到章节行`)
    if (layout.title && !layout.title.vertical && bodyBottom > layout.title.y - 34) quoteGuards.push(`${tag}: 正文压到书名`)
    if (layout.title && layout.title.vertical && layout.body.x < layout.title.x + 40) quoteGuards.push(`${tag}: 竖题与正文重叠`)
    if (!layout.body.truncated) quoteGuards.push(`${tag}: 长文没标截断`)
    if (layout.body.dropped <= 0) quoteGuards.push(`${tag}: 截断字数是 ${layout.body.dropped}`)
    const lastLine = layout.body.lines[layout.body.lines.length - 1] || ''
    if (!lastLine.endsWith('…')) quoteGuards.push(`${tag}: 末行没有省略号`)
    if (layout.thought && layout.thought.lines.length > 0) {
      const thoughtBottom = layout.thought.y + layout.thought.lines.length * layout.thought.leading
      if (thoughtBottom > layout.watermark.y - 8) quoteGuards.push(`${tag}: 附带的想法压到水印区`)
    }
  }
  const shortLayout = smoke.quoteCardLayout(
    smoke.quoteCardModel({ kind: 'thought', record: { content: '读到这里忽然明白了。', createTime: 1700000100, chapterName: '第二章' } }),
    'plain',
    {},
  )
  if (shortLayout.body.truncated) quoteGuards.push('quote: 短句也被标成截断')
  if ((shortLayout.body.lines[shortLayout.body.lines.length - 1] || '').endsWith('…')) quoteGuards.push('quote: 短句末行多出省略号')
  const fileName = smoke.quoteFileName(qModel, 'ancient')
  if (!fileName.endsWith('.png')) quoteGuards.push(`quote: 文件名不是 png（${fileName}）`)
  if (!fileName.includes('夜航西飞') || !fileName.includes('古籍暗夜')) quoteGuards.push(`quote: 文件名缺书名或样式名（${fileName}）`)
  if (/[\\/:*?"<>|]/.test(fileName)) quoteGuards.push(`quote: 文件名含非法字符（${fileName}）`)
  if (!/20\d\d-\d\d-\d\d/.test(fileName)) quoteGuards.push(`quote: 文件名没有日期（${fileName}）`)
}

// 头像：宿主把图片下载成 data URL 再交给页面，所以只有内联图片能进版式；远端 URL
// 必须被丢掉（远端图会污染画布，toBlob 会抛 SecurityError）。竖排题签不放圆章，
// 只留竖排名；其余三套按各自版式给半径，圆不压正文。
const quoteAvatarDataUrl = 'data:image/jpeg;base64,AAAA'
let avatarModel = null
let avatarFallback = null
let avatarFallbackLayout = null
if (typeof smoke.quoteIdentityOf !== 'function') {
  quoteGuards.push('quote[avatar]: __smoke 没导出 quoteIdentityOf')
} else {
  if (smoke.quoteIdentityOf({ nickname: '青果', avatar: quoteAvatarDataUrl }).avatar !== quoteAvatarDataUrl)
    quoteGuards.push('quote[avatar]: 内联 data URL 头像没被采用')
  for (const remote of ['https://res.weread.qq.com/head/a.jpg', 'http://example.com/a.png', 'data:text/html;base64,AAAA']) {
    const kept = smoke.quoteIdentityOf({ nickname: '青果', avatar: remote }).avatar
    if (kept !== '') quoteGuards.push(`quote[avatar]: 非内联图片没被拦下（${remote.slice(0, 18)}）`)
  }
  const avatarModelWithPicture = smoke.quoteCardModel({ kind: 'note', record: quoteNoteFixture, user: { nickname: '青果', avatar: quoteAvatarDataUrl } })
  const avatarFallbackModel = smoke.quoteCardModel({ kind: 'note', record: quoteNoteFixture, user: { nickname: '' } })
  avatarModel = avatarModelWithPicture
  avatarFallback = avatarFallbackModel
  for (const style of smoke.QUOTE_STYLES || []) {
    const tag = `quote[avatar:${style.id}]`
    const layout = smoke.quoteCardLayout(avatarModel, style.id, {})
    const avatar = layout.identity ? layout.identity.avatar : null
    if (style.vertical) {
      if (avatar !== null) quoteGuards.push(`${tag}: 竖排样式仍留了头像位`)
      continue
    }
    if (avatar === null) {
      quoteGuards.push(`${tag}: 没有头像位`)
      continue
    }
    if (avatar.src !== quoteAvatarDataUrl) quoteGuards.push(`${tag}: 头像 data URL 没进版式`)
    if (!(avatar.r > 0)) quoteGuards.push(`${tag}: 头像半径是 ${avatar.r}`)
    if (avatar.cx - avatar.r < layout.identity.x - 1) quoteGuards.push(`${tag}: 头像超出左栏`)
    if (avatar.cy + avatar.r > layout.body.y) quoteGuards.push(`${tag}: 头像压到正文`)
    if (avatar.cy - avatar.r < 0) quoteGuards.push(`${tag}: 头像超出画布顶部`)
  }
  const noAvatarLayout = smoke.quoteCardLayout(avatarFallback, 'ancient', {})
  avatarFallbackLayout = noAvatarLayout
  if (noAvatarLayout.identity.avatar.src !== '') quoteGuards.push('quote[avatar]: 没头像却带着 src')
  if (noAvatarLayout.identity.avatar.initial !== 'quote.bylineFallback'.slice(0, 1).toUpperCase())
    quoteGuards.push(`quote[avatar]: 降级首字是「${noAvatarLayout.identity.avatar.initial}」`)
}

// 绘制：有头像时走 save→arc→clip→drawImage→restore，不画首字；没有时画首字圆章。
if (typeof smoke.drawQuoteCard !== 'function') {
  quoteGuards.push('quote[avatar]: __smoke 没导出 drawQuoteCard')
} else {
  const recorder = () => {
    const calls = []
    const ctx = new Proxy(
      {},
      {
        get(target, key) {
          if (key === 'measureText') return (text) => ({ width: String(text).length * 10 })
          return (...args) => {
            calls.push({ name: String(key), args })
          }
        },
        set() {
          return true
        },
      },
    )
    return { calls, canvas: { width: 0, height: 0, getContext: () => ctx } }
  }
  const avatarShot = { width: 64, height: 64, tag: 'avatar' }
  const withAvatar = recorder()
  const avatarLayout = smoke.quoteCardLayout(avatarModel, 'ancient', {})
  const painted = smoke.drawQuoteCard(withAvatar.canvas, avatarLayout, { scale: 3, avatarImage: avatarShot })
  if (!painted || painted.ok !== true) quoteGuards.push('quote[avatar]: 带头像的卡片没画出来')
  if (painted && painted.scale !== 3) quoteGuards.push(`quote[avatar]: 倍率是 ${painted && painted.scale}`)
  if (withAvatar.canvas.width !== avatarLayout.width * 3) quoteGuards.push(`quote[avatar]: 画布宽是 ${withAvatar.canvas.width}`)
  if (!withAvatar.calls.some((call) => call.name === 'drawImage')) quoteGuards.push('quote[avatar]: 有头像却没 drawImage')
  const imageCall = withAvatar.calls.find((call) => call.name === 'drawImage')
  if (imageCall && imageCall.args[0] !== avatarShot) quoteGuards.push('quote[avatar]: drawImage 拿到的不是加载好的图片')
  if (imageCall && imageCall.args[3] !== imageCall.args[4])
    quoteGuards.push('quote[avatar]: 圆形裁剪不是正方形')
  if (withAvatar.calls.some((call) => call.name === 'fillText' && call.args[0] === '青'))
    quoteGuards.push('quote[avatar]: 有头像还画了首字')
  if (!withAvatar.calls.some((call) => call.name === 'clip')) quoteGuards.push('quote[avatar]: 头像没做圆形裁剪')

  const initialOnly = recorder()
  smoke.drawQuoteCard(initialOnly.canvas, avatarFallbackLayout, { scale: 2 })
  if (initialOnly.calls.some((call) => call.name === 'drawImage')) quoteGuards.push('quote[avatar]: 没头像却 drawImage')
  if (!initialOnly.calls.some((call) => call.name === 'fillText' && call.args[0] === avatarFallbackLayout.identity.avatar.initial))
    quoteGuards.push('quote[avatar]: 没头像也没画首字')

  const inkLayout = smoke.quoteCardLayout(avatarModel, 'ink', {})
  const inkShot = recorder()
  smoke.drawQuoteCard(inkShot.canvas, inkLayout, { scale: 2, avatarImage: avatarShot })
  if (inkShot.calls.some((call) => call.name === 'drawImage')) quoteGuards.push('quote[avatar]: 竖排样式画了头像')
}

// R5-b 墨底题签：真机截图里的四个毛病各配一条守卫——作者名截在「·」上、竖排节距
// 不匀、章节名孤立贴底、水印挤在缝里；正文的三段式网格也一并锁死，防止回退成
// 「整块居中漂在卡片中间」。
if (typeof smoke.quoteColumnPlan !== 'function' || !smoke.QUOTE_JOINERS || typeof smoke.QUOTE_JOINERS.has !== 'function') {
  quoteGuards.push('quote[r5-b]: 没导出 quoteColumnPlan / QUOTE_JOINERS')
} else {
  const joiners = smoke.QUOTE_JOINERS
  const tailOf = (chars) => (chars && chars.length ? chars[chars.length - 1] : '')
  const endsOnJoiner = (chars) => Boolean(tailOf(chars)) && joiners.has(tailOf(chars))
  // 截断时末字必须是省略号，且省略号前一个字也不能是连接符（「巴勃罗·…」同样读不通）。
  const badCut = (chars, truncated) => {
    if (!chars || chars.length === 0) return 'empty'
    if (truncated) return tailOf(chars) !== '…' || joiners.has(chars[chars.length - 2] || '') ? 'cut' : ''
    return endsOnJoiner(chars) ? 'joiner' : ''
  }
  const r5cases = [
    // 真机截图那本：国籍前缀 + 全名带「·」，旧代码 slice(0, 8) 正好截成「[智利]巴勃罗·」。
    { tag: '聂鲁达', author: '[智利]巴勃罗·聂鲁达', bookTitle: '二十首情诗和一支绝望的歌', keepAuthor: '巴勃罗·聂鲁达' },
    // 779 本书里最长的一条作者（39 字，带「•」与全角空格），书名 12 字。
    { tag: '最长作者', author: '[美]菲利普•津巴多   [美]罗伯特•约翰逊    [美]薇薇安•麦卡恩　著', bookTitle: '津巴多普通心理学（第8版）' },
    // 最长的一条书名（114 字英文），必须整词截断加省略号。
    { tag: '最长书名', author: 'JOSEPH NGUYEN', bookTitle: 'Dont Believe Everything You Think Why Your Brain Tricks You Into Thinking Everything Is Wrong' },
  ]
  for (const item of r5cases) {
    const r5Model = smoke.quoteCardModel({
      kind: 'note',
      record: { ...quoteNoteFixture, author: item.author, bookTitle: item.bookTitle, text: '我在这里等你，等一场不会来的雨。' },
    })
    for (const style of smoke.QUOTE_STYLES || []) {
      const tag = `quote[r5-b:${item.tag}/${style.id}]`
      const layout = smoke.quoteCardLayout(r5Model, style.id, { showIdentity: true, showChapter: true })
      const title = layout.title || {}
      const bodyBottom = layout.body.y + layout.body.lines.length * layout.body.leading
      if (title.vertical) {
        const titleBad = badCut(title.chars, title.truncated)
        if (titleBad) quoteGuards.push(`${tag}: 竖题${titleBad === 'cut' ? '截断不干净' : '收在连接符上'}（${title.chars.join('')}）`)
        const authorBad = badCut(title.authorChars, title.authorTruncated)
        if (authorBad) quoteGuards.push(`${tag}: 竖排作者${authorBad === 'cut' ? '截断不干净' : '收在连接符上'}（${title.authorChars.join('')}）`)
        if (item.keepAuthor && title.authorChars.join('') !== item.keepAuthor)
          quoteGuards.push(`${tag}: 作者没保住完整名（${title.authorChars.join('')}）`)
        if (!(title.step >= 32 && title.step <= 44)) quoteGuards.push(`${tag}: 竖题节距 ${title.step} 越界`)
        if (!(title.authorStep >= 23 && title.authorStep < title.step)) quoteGuards.push(`${tag}: 作者节距 ${title.authorStep} 与书名节距不成层级`)
        if (!title.tick || title.tick.w < 16) quoteGuards.push(`${tag}: 书名与作者之间缺分隔短线`)
        const titleColBottom = title.y + Math.max(0, title.chars.length - 1) * title.step
        if (titleColBottom > title.tick.y - 6) quoteGuards.push(`${tag}: 书名列压到分隔短线`)
        const authorColBottom = title.authorY + Math.max(0, title.authorChars.length - 1) * title.authorStep
        if (authorColBottom > layout.watermark.y - 10) quoteGuards.push(`${tag}: 作者列压到水印`)
        if (!layout.rail || layout.rail.w < 60) quoteGuards.push(`${tag}: 左侧题签条太窄（${layout.rail && layout.rail.w}）`)
        if (title.x >= layout.divider.x || title.x <= layout.frame.x) quoteGuards.push(`${tag}: 竖题没落在左侧题签条里`)
      } else {
        if (!String(title.author || '').startsWith('— ')) quoteGuards.push(`${tag}: 横排作者没带破折号起手`)
        if (endsOnJoiner(Array.from(String(title.author || '')))) quoteGuards.push(`${tag}: 横排作者收在连接符上（${title.author}）`)
        if (endsOnJoiner(Array.from(String(title.text || '')))) quoteGuards.push(`${tag}: 横排书名收在连接符上`)
      }
      if (layout.chapter) {
        if (title.vertical) {
          if (layout.chapter.attached !== true) quoteGuards.push(`${tag}: 竖版章节名没跟着正文`)
          if (layout.chapter.y < bodyBottom + 20) quoteGuards.push(`${tag}: 章节名贴到正文上`)
        } else if (layout.chapter.attached !== false) quoteGuards.push(`${tag}: 横版章节名被标成附着正文`)
        if (layout.chapter.y > layout.watermark.y - 10) quoteGuards.push(`${tag}: 章节名掉进水印区`)
      }
      if (title.vertical) {
        if (!layout.headerRule || layout.headerRule.y > layout.body.y - 10) quoteGuards.push(`${tag}: 正文顶没被信息区细线压住`)
        if (!layout.footerRule || (layout.chapter && layout.chapter.y > layout.footerRule.y - 10))
          quoteGuards.push(`${tag}: 署名区细线没托住章节名`)
        if (layout.body.y < layout.headerRule.y + 10) quoteGuards.push(`${tag}: 正文钻进信息区`)
      }
      if (title.vertical && (layout.watermark.align !== 'right' || layout.watermark.x < layout.body.x + layout.body.width * 0.5))
        quoteGuards.push(`${tag}: 水印没挪到右下角`)
      if (layout.identity) {
        if (layout.identity.right !== layout.body.x + layout.body.width) quoteGuards.push(`${tag}: 署名没和正文右沿对齐`)
        if (title.vertical && layout.identity.avatar) quoteGuards.push(`${tag}: 竖版又画了头像`)
        if (!title.vertical && layout.identity.avatar && layout.identity.centerY !== layout.identity.avatar.cy)
          quoteGuards.push(`${tag}: 姓名没和头像对齐中线`)
      }
      if (style.id === 'ink' && layout.colors.watermark !== '#8c9888')
        quoteGuards.push(`${tag}: 墨底水印颜色回退了（${layout.colors.watermark}）`)
    }
  }
}

if (typeof smoke.QuoteImagePanel !== 'function') {
  quoteGuards.push('quote: __smoke 没导出 QuoteImagePanel')
} else {
  const panelModel = smoke.quoteCardModel({
    kind: 'note',
    record: quoteNoteFixture,
    thoughtText: '自己的想法也算进去。',
    user: { nickname: '青果' },
  })
  // useState 顺序：styleId, scale, showIdentity, showChapter, withThought, busy, receipt
  renderStandalone('quote-panel', smoke.QuoteImagePanel, { model: panelModel, onClose() {} }, ['moss', 3, true, true, true, false, null])
  const panel = byLabel('quote-panel')
  if (!panel) {
    quoteGuards.push('quote-panel: 没渲染出来')
  } else {
    const canvas = (panel.elements || []).find((el) => el.tag === 'canvas')
    if (!canvas) quoteGuards.push('quote-panel: 没有预览画布')
    else {
      if (canvas.props['data-style'] !== 'moss') quoteGuards.push(`quote-panel: 画布样式是 ${canvas.props['data-style']}`)
      if (canvas.props['data-scale'] !== '3') quoteGuards.push(`quote-panel: 画布倍率是 ${canvas.props['data-scale']}`)
    }
    const boxes = (panel.elements || []).filter((el) => el.tag === 'input' && el.props.type === 'checkbox')
    if (boxes.length !== 3) quoteGuards.push(`quote-panel: 开关是 ${boxes.length} 个（应为 3）`)
    for (const text of ['quote.style.ancient', 'quote.style.ink', 'quote.style.moss', 'quote.style.plain', 'quote.export', 'quote.scale2', 'quote.scale3', 'quote.opt.identity', 'quote.opt.chapter', 'quote.opt.thought'])
      if (!panel.text.includes(text)) quoteGuards.push(`quote-panel: 缺「${text}」`)
    if (!panel.text.includes('quote.truncated')) quoteGuards.push('quote-panel: 长文没有截断提示')
    // 三期：一栏竖版预览 + 一条窄栏控件，缩略图、放大层与说明文字全部退场。
    for (const gone of ['quote.subtitle', 'quote.preview', 'quote.bylineNote', 'quote.bylineWeRead', 'quote.zoom', 'quote.zoomClose'])
      if (panel.text.includes(gone)) quoteGuards.push(`quote-panel: 还带着说明文字 ${gone}`)
    const panelNodes = panel.elements || []
    const head = panelNodes.find((el) => el.props.className === 'wr-quote-head')
    if (!head || typeof head.props.onPointerDown !== 'function') quoteGuards.push('quote-panel: 标题行不是拖动把手')
    if (!head || !(panelNodes.some((el) => String(el.props.className || '').includes('wr-quote-close')))) quoteGuards.push('quote-panel: 标题行没有关闭按钮')
    if (panelNodes.filter((el) => el.props.className === 'wr-quote-resize').length !== 1) quoteGuards.push('quote-panel: 右下角缩放手柄缺失')
  }
  // 没昵称：署名降级只印在卡片上，弹窗里不再多一行解释。
  renderStandalone(
    'quote-panel-fallback',
    smoke.QuoteImagePanel,
    { model: smoke.quoteCardModel({ kind: 'note', record: quoteNoteFixture }), onClose() {} },
    ['plain', 2, true, false, false, false, null],
  )
  const fallbackPanel = byLabel('quote-panel-fallback')
  if (!fallbackPanel) quoteGuards.push('quote-panel-fallback: 没渲染出来')
  else {
    if (fallbackPanel.text.includes('quote.bylineNote') || fallbackPanel.text.includes('quote.bylineWeRead'))
      quoteGuards.push('quote-panel-fallback: 又出现了署名说明文字')
    const canvas = (fallbackPanel.elements || []).find((el) => el.tag === 'canvas')
    if (!canvas || canvas.props['data-style'] !== 'plain') quoteGuards.push('quote-panel-fallback: 样式没跟着种子走')
    if (canvas && canvas.props['data-scale'] !== '2') quoteGuards.push(`quote-panel-fallback: 倍率是 ${canvas && canvas.props['data-scale']}`)
  }
  // 回执：成功的路径给文件名。
  renderStandalone(
    'quote-panel-receipt',
    smoke.QuoteImagePanel,
    { model: panelModel, onClose() {} },
    ['ancient', 2, true, true, false, false, { tone: 'ok', text: '已下载 数字书房-书摘-夜航西飞-2026-12-11-古籍暗夜.png' }],
  )
  const receiptPanel = byLabel('quote-panel-receipt')
  if (!receiptPanel) quoteGuards.push('quote-panel-receipt: 没渲染出来')
  else {
    const receipt = (receiptPanel.elements || []).find((el) => String(el.props.className || '').includes('wr-quote-receipt'))
    if (!receipt) quoteGuards.push('quote-panel-receipt: 没有回执')
    else {
      if (receipt.props['data-tone'] !== 'ok') quoteGuards.push(`quote-panel-receipt: 回执语气是 ${receipt.props['data-tone']}`)
      if (!String(receipt.props.children || '').includes('.png')) quoteGuards.push('quote-panel-receipt: 回执没给文件名')
      if (receipt.props.role !== 'status') quoteGuards.push('quote-panel-receipt: 回执不是 status 角色')
    }
  }
}

// 单卡入口：单条笔记/想法各有一枚；批量选择（selected.size > 0）时按钮消失并提示。
const quoteCalls = []
renderStandalone(
  'quote-note-row',
  smoke.NoteRow,
  { note: (payload.notes || [])[0], onQuote: (record) => quoteCalls.push(record) },
  [],
)
const quoteRowDraw = byLabel('quote-note-row')
if (!quoteRowDraw) quoteGuards.push('quote-note-row: 没渲染出来')
else {
  const buttons = (quoteRowDraw.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '') === 'wr-quote-img')
  if (buttons.length !== 1) quoteGuards.push(`quote-note-row: 导出入口 ${buttons.length} 个（应为 1）`)
  else buttons[0].props.onClick({ stopPropagation() {} })
  if (quoteCalls.length !== 1) quoteGuards.push(`quote-note-row: 点按钮回调了 ${quoteCalls.length} 次`)
}
renderStandalone('quote-note-row-off', smoke.NoteRow, { note: (payload.notes || [])[0] }, [])
const quietRow = byLabel('quote-note-row-off')
const quietButtons = quietRow ? (quietRow.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '') === 'wr-quote-img') : []
if (quietButtons.length !== 0) quoteGuards.push(`quote-note-row-off: 没传回调仍画出 ${quietButtons.length} 个入口`)

const quoteStreamProps = { data: payload, kind: 'note', onQuote: () => {}, onOpenBook() {}, onToggle() {} }
// StreamView 播种顺序：query, bookFilter, mode, page, selected, exporting
renderStandalone('quote-stream-single', smoke.StreamView, quoteStreamProps, ['', 'all', 'wall', 0, new Set(), null])
const streamSingle = byLabel('quote-stream-single')
if (!streamSingle) quoteGuards.push('quote-stream-single: 没渲染出来')
else {
  const buttons = (streamSingle.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '') === 'wr-quote-img')
  const cards = (streamSingle.elements || []).filter((el) => el.tag === 'div' && String(el.props.className || '') === 'wr-quote')
  if (buttons.length === 0) quoteGuards.push('quote-stream-single: 单卡上没有导出书摘图入口')
  if (cards.length > 0 && buttons.length !== cards.length) quoteGuards.push(`quote-stream-single: ${buttons.length} 个入口对 ${cards.length} 张卡（每卡应有一枚）`)
  if (streamSingle.text.includes('quote.batchBlocked')) quoteGuards.push('quote-stream-single: 单卡却提示批量限制')
}
const pickedId = String(((payload.notes || [])[0] || {}).id || 'n_one')
renderStandalone('quote-stream-batch', smoke.StreamView, quoteStreamProps, ['', 'all', 'wall', 0, new Set([pickedId]), null])
const streamBatch = byLabel('quote-stream-batch')
if (!streamBatch) quoteGuards.push('quote-stream-batch: 没渲染出来')
else {
  const buttons = (streamBatch.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '').includes('wr-quote-img'))
  if (buttons.length !== 0) quoteGuards.push(`quote-stream-batch: 批量模式还剩 ${buttons.length} 个单卡入口`)
  if (!streamBatch.text.includes('quote.batchBlocked')) quoteGuards.push('quote-stream-batch: 没提示批量不支持')
}
// ---------------------------------------------- 1.3.1 卡片排版与书摘面板（t17）
// F10 入口与复制同规则；F11 点击必须把 kind 一起传下去（否则面板永远打不开）；
// F12/F13 卡的阅读顺序；F23 面板两栏、默认 3x、1:1 画布。
const cardGuards = []
const ruleOf = (selector) => {
  const at = code.indexOf(`${selector}{`)
  return at < 0 ? '' : code.slice(at, code.indexOf('}', at))
}
const imgCss = ruleOf('.wr-quote-img')
if (imgCss.indexOf('opacity:0') < 0) cardGuards.push('CSS: 书摘入口没有和「复制」一样默认隐形')
if (code.indexOf('.wr-quote:hover .wr-quote-img') < 0 || code.indexOf('.wr-thought:hover .wr-quote-img') < 0)
  cardGuards.push('CSS: hover 没把书摘入口带出来')
if (code.indexOf('.wr-quote:focus-within .wr-quote-img') < 0 || code.indexOf('.wr-thought:focus-within .wr-quote-img') < 0)
  cardGuards.push('CSS: 键盘聚焦时书摘入口不可见')
if (!/@media \(hover:none\)\{\.wr-quote-img\{opacity:1\}\}/.test(code)) cardGuards.push('CSS: 无悬停设备上书摘入口一直不可见')
if (/['"]书摘图['"]/.test(code)) cardGuards.push('文案: 界面上还留着「书摘图」')

// F11：StreamView 必须把 kind 与记录一起交给面板（旧实现只转发记录，点击无效）。
const q17Calls = []
renderStandalone(
  'quote-stream-kind',
  smoke.StreamView,
  { data: payload, kind: 'thought', onQuote: (kind, record) => q17Calls.push([kind, record && record.id]), onOpenBook() {}, onToggle() {} },
  ['', 'all', 'wall', 0, new Set(), null],
)
const q17KindDraw = byLabel('quote-stream-kind')
if (!q17KindDraw) cardGuards.push('quote-stream-kind: 没渲染出来')
else {
  const q17Buttons = (q17KindDraw.elements || []).filter((el) => el.tag === 'button' && String(el.props.className || '') === 'wr-quote-img')
  if (q17Buttons.length === 0) cardGuards.push('quote-stream-kind: 想法流没有书摘入口')
  else q17Buttons[0].props.onClick({ stopPropagation() {} })
  if (q17Calls.length !== 1) cardGuards.push(`quote-stream-kind: 点击回调 ${q17Calls.length} 次（应为 1）`)
  else if (q17Calls[0][0] !== 'thought' || !q17Calls[0][1]) cardGuards.push(`quote-stream-kind: 回调参数是 ${JSON.stringify(q17Calls[0])}（应为 ('thought', 记录)）`)
}

// F13：笔记卡底部三段式。
if (quoteRowDraw) {
  for (const name of ['wr-quote-src', 'wr-quote-book', 'wr-quote-chapter', 'wr-quote-date'])
    if (byClass(quoteRowDraw, name).length !== 1) cardGuards.push(`quote-note-row: .${name} 出现 ${byClass(quoteRowDraw, name).length} 次（应为 1）`)
  const srcCss = ruleOf('.wr-quote-src')
  if (srcCss.indexOf('min-width:0') < 0 || srcCss.indexOf('flex:1 1 auto') < 0) cardGuards.push('CSS: 书名·章节列不会收缩省略')
  if (/flex-wrap/.test(ruleOf('.wr-quote-foot'))) cardGuards.push('CSS: 笔记卡底部还会换行（应单行三段）')
}

// F12：想法卡顺序「书名+时间 → 正文 → … → 底部只有两个动作」。
const q17Thought = {
  id: 't_quote_smoke',
  bookId: bookOne.bookId,
  createTime: 1700000100,
  content: '这本书里最打动我的，是他写夜航的那一段：人到了高处，话就少了。',
  chapterName: '第一章 观火',
  bookTitle: '夜航西飞',
  author: '柏瑞尔·马卡姆',
  star: 4,
}
renderStandalone('quote-thought-card', smoke.ThoughtRow, { thought: q17Thought, wall: true, onQuote() {}, onOpen() {} }, [false, false])
const q17ThoughtDraw = byLabel('quote-thought-card')
if (!q17ThoughtDraw) cardGuards.push('quote-thought-card: 没渲染出来')
else {
  if (byClass(q17ThoughtDraw, 'wr-thought-meta').length !== 1) cardGuards.push('quote-thought-card: 没有「书名+时间」顶部行')
  if (byClass(q17ThoughtDraw, 'wr-thought-book').length !== 1) cardGuards.push('quote-thought-card: 顶部行缺书名')
  if (byClass(q17ThoughtDraw, 'wr-thought-time').length !== 1) cardGuards.push('quote-thought-card: 顶部行缺时间')
  if (byClass(q17ThoughtDraw, 'wr-stars').length !== 0) cardGuards.push('quote-thought-card: 还画着星级')
  if (byClass(q17ThoughtDraw, 'wr-quote-book').length !== 0) cardGuards.push('quote-thought-card: 底部还重复书名')
  if (q17ThoughtDraw.text.indexOf(q17Thought.chapterName) >= 0) cardGuards.push('quote-thought-card: 还重复章节名')
  const q17Foot = byClass(q17ThoughtDraw, 'wr-quote-foot')
  if (q17Foot.length !== 1) cardGuards.push(`quote-thought-card: 底部操作行 ${q17Foot.length} 个（应为 1）`)
  if (byClass(q17ThoughtDraw, 'wr-quote-img').length !== 1) cardGuards.push('quote-thought-card: 底部没有书摘入口')
  if (byClass(q17ThoughtDraw, 'wr-copy').length !== 1) cardGuards.push('quote-thought-card: 底部没有复制')
  const thoughtCss = ruleOf('.wr-thought')
  const hasOrder = (rule) => /[;{\s]order:-?\d/.test(rule)
  if (thoughtCss.indexOf('border-left') >= 0) cardGuards.push('CSS: 想法卡还带左竖线（wall 应与笔记卡同皮肤）')
  if (thoughtCss.indexOf('display:flex') >= 0) cardGuards.push('CSS: 想法卡又变成 flex 容器（多列里会和 order 打架）')
  if (hasOrder(thoughtCss)) cardGuards.push('CSS: 想法卡又在用 order 排位（DOM 顺序必须等于阅读顺序）')
  if (hasOrder(ruleOf('.wr-thought .wr-quote-foot'))) cardGuards.push('CSS: 想法卡底部操作行又在用 order 排位')
  if (hasOrder(ruleOf('.wr-thought-meta'))) cardGuards.push('CSS: 想法卡顶部行又在用 order 排位')
}

// G3：卡底的「同章划线」必须和书摘 / 复制在同一行，展开的面板接在这一行之后。
const q25Context = [{ id: 'n-ctx-1', text: '同章的另一条划线', chapterTitle: '第一章 观火' }]
renderStandalone('quote-thought-footer', smoke.ThoughtRow, { thought: q17Thought, wall: true, context: q25Context, onQuote() {} }, [false, false])
const q25Footer = byLabel('quote-thought-footer')
if (!q25Footer) cardGuards.push('quote-thought-footer: 没渲染出来')
else {
  const q25Nodes = q25Footer.elements || []
  const at = (cls) => q25Nodes.findIndex((el) => String(el.props.className || '').split(' ').indexOf(cls) >= 0)
  const footAt = at('wr-quote-foot')
  const toggleAt = at('wr-thread-toggle')
  const tailAt = at('wr-quote-tail')
  if (toggleAt < 0) cardGuards.push('quote-thought-footer: 没有同章划线入口')
  if (footAt < 0) cardGuards.push('quote-thought-footer: 没有底部操作行')
  if (!(footAt >= 0 && footAt < toggleAt && toggleAt < tailAt))
    cardGuards.push(`quote-thought-footer: 同章划线不在操作行里（foot=${footAt} toggle=${toggleAt} tail=${tailAt}）`)
  if (footAt >= 0 && at('wr-quote-text') > footAt) cardGuards.push('quote-thought-footer: 正文排到操作行之后了')
}
renderStandalone('quote-thought-thread', smoke.ThoughtRow, { thought: q17Thought, wall: true, context: q25Context, onQuote() {} }, [false, true])
const q25Thread = byLabel('quote-thought-thread')
if (!q25Thread) cardGuards.push('quote-thought-thread: 没渲染出来')
else {
  const q25Nodes = q25Thread.elements || []
  const at = (cls) => q25Nodes.findIndex((el) => String(el.props.className || '').split(' ').indexOf(cls) >= 0)
  const popAt = at('wr-thread-pop')
  const footAt = at('wr-quote-foot')
  if (popAt < 0) cardGuards.push('quote-thought-thread: 展开后没有上下文面板')
  else if (!(footAt >= 0 && popAt > footAt)) cardGuards.push('quote-thought-thread: 上下文面板压到操作行之前')
}

// G2：一栏竖版预览 + 右侧 ≤1/5 窄栏，可拖动、可缩放，去掉缩略图与全部说明文字。
if (typeof smoke.QuoteImagePanel === 'function') {
  const q25PanelModel = smoke.quoteCardModel({ kind: 'note', record: quoteNoteFixture, user: { nickname: '青果' } })
  renderStandalone('quote-panel-single', smoke.QuoteImagePanel, { model: q25PanelModel, onClose() {} }, [])
  const q25Panel = byLabel('quote-panel-single')
  if (!q25Panel) cardGuards.push('quote-panel-single: 没渲染出来')
  else {
    const q25Nodes = q25Panel.elements || []
    const q25Canvases = q25Nodes.filter((el) => el.tag === 'canvas')
    if (q25Canvases.length !== 1) cardGuards.push(`quote-panel-single: 画布 ${q25Canvases.length} 块（只留竖版预览一块）`)
    const q25Preview = q25Canvases[0]
    if (q25Preview && q25Preview.props['data-scale'] !== '2') cardGuards.push(`quote-panel-single: 默认倍率是 ${q25Preview.props['data-scale']}（应为 2）`)
    if (q25Preview && q25Preview.props.style) cardGuards.push('quote-panel-single: 预览画布还被写死尺寸（应该由可用高度撑满）')
    if (byClass(q25Panel, 'wr-quote-rail').length !== 1) cardGuards.push('quote-panel-single: 没有右侧窄栏')
    if (byClass(q25Panel, 'wr-quote-stage').length !== 1) cardGuards.push('quote-panel-single: 没有预览区')
    if (byClass(q25Panel, 'wr-quote-head').length !== 1) cardGuards.push('quote-panel-single: 没有标题行')
    for (const gone of ['wr-quote-side', 'wr-quote-thumb', 'wr-quote-zoom', 'wr-quote-caption', 'wr-quote-controls'])
      if (byClass(q25Panel, gone).length !== 0) cardGuards.push(`quote-panel-single: 还留着 ${gone}`)
    for (const banned of ['微信读书', '摘录于', '头像']) {
      if (q25Panel.text.indexOf(banned) >= 0) cardGuards.push(`quote-panel-single: 面板还写着「${banned}」`)
    }
    if (ruleOf('.wr-quote-panel').indexOf('min(760px,92vw)') < 0) cardGuards.push('CSS: 面板默认宽度没改成窄版浮层')
    if (ruleOf('.wr-quote-panel').indexOf('position:fixed') < 0) cardGuards.push('CSS: 浮层不是 fixed（拖动会失效）')
    const railCss = ruleOf('.wr-quote-rail')
    if (railCss.indexOf('clamp(132px,18%,196px)') < 0) cardGuards.push(`CSS: 右侧窄栏宽度没压到 1/5 以内（${railCss.slice(0, 60)}）`)
    if (ruleOf('.wr-quote-preview').indexOf('aspect-ratio:900/1200') < 0) cardGuards.push('CSS: 预览没按 900/1200 等比撑满')
    if (ruleOf('.wr-quote-preview').indexOf('height:100%') < 0) cardGuards.push('CSS: 预览没撑满可用高度')
    if (ruleOf('.wr-quote-resize').indexOf('position:absolute') < 0) cardGuards.push('CSS: 缩放手柄没钉在右下角')
    if (ruleOf('.wr-quote-head').indexOf('cursor:move') < 0) cardGuards.push('CSS: 标题行没有拖动手势')
  }
}
// 第七轮 R7-d：默认 2x、四套免费字体、换字体不溢出、回退说明可见。
const r7dGuards = []
if (typeof smoke.QuoteImagePanel !== 'function') r7dGuards.push('R7-d: __smoke 没导出 QuoteImagePanel')
if (!Array.isArray(smoke.QUOTE_FONTS)) r7dGuards.push('R7-d: __smoke 没导出 QUOTE_FONTS')
else {
  const r7dFontIds = smoke.QUOTE_FONTS.map((item) => item.id)
  if (r7dFontIds.join(',') !== 'song,hei,kai,fang') r7dGuards.push(`R7-d: 字体清单是 ${r7dFontIds.join(',')}`)
  if (smoke.QUOTE_FONTS.length !== 4) r7dGuards.push(`R7-d: 字体有 ${smoke.QUOTE_FONTS.length} 个（应为 4）`)
  if (smoke.QUOTE_FONTS.some((item) => !/serif|sans-serif/.test(String(item.family || '')))) r7dGuards.push('R7-d: 字体链没有通用族兜底')
  if (smoke.QUOTE_FONTS.some((item) => !/Source Han|Songti|Kaiti|KaiTi|FangSong|PingFang|YaHei|SimSun/.test(item.family)))
    r7dGuards.push('R7-d: 字体链缺系统/开源字体名')
  if (code.includes('仓耳') || /CangEr|Canger/.test(code)) r7dGuards.push('R7-d: 代码里混进了商业字体')
  const r7dPreset = smoke.QUOTE_FONT_PRESET || {}
  if (r7dPreset.ancient !== 'song' || r7dPreset.ink !== 'song' || r7dPreset.moss !== 'kai' || r7dPreset.plain !== 'hei')
    r7dGuards.push('R7-d: 样式默认字体映射不对')
  if (typeof smoke.quoteStyleFont !== 'function' || smoke.quoteStyleFont('moss') !== 'kai') r7dGuards.push('R7-d: quoteStyleFont 没按预设回落')

  const r7dNeruda = smoke.quoteCardModel({
    kind: 'note',
    record: {
      id: 'n_r7d_neruda',
      bookId: bookOne.bookId,
      createTime: 1700000000,
      text: '我要在你身上做，春天对樱桃树做的事。',
      chapterTitle: '作者简介',
      bookTitle: '二十首情诗和一支绝望的歌',
      author: '[智利]巴勃罗·聂鲁达',
    },
    user: { nickname: '青果' },
  })
  const r7dLongAuthor = smoke.quoteCardModel({
    kind: 'note',
    record: {
      id: 'n_r7d_long',
      bookId: bookOne.bookId,
      createTime: 1700000000,
      text: '夜色是另一种白昼。',
      chapterTitle: '第一章 观火',
      bookTitle: '津巴多普通心理学（第8版）',
      author: '[美]菲利普•津巴多   [美]罗伯特•约翰逊    [美]薇薇安•麦卡恩　著',
    },
    user: { nickname: '青果' },
  })
  const r7dRecorder = () => {
    const ctx = new Proxy(
      {},
      {
        get(target, key) {
          if (key === 'measureText') return (text) => ({ width: String(text).length * 10 })
          return () => undefined
        },
        set() {
          return true
        },
      },
    )
    return { width: 0, height: 0, getContext: () => ctx }
  }
  for (const style of smoke.QUOTE_STYLES || []) {
    const railWidth = Number(style.rail || 0)
    for (const fontItem of smoke.QUOTE_FONTS) {
      const primary = String(fontItem.family).split(',')[0].replace(/"/g, '')
      for (const model of [r7dNeruda, r7dLongAuthor]) {
        const tag = `R7-d[${style.id}/${fontItem.id}]`
        const layout = smoke.quoteCardLayout(model, style.id, { font: fontItem.id })
        if (!String(layout.body.font).includes(primary)) r7dGuards.push(`${tag}: 正文没换字体`)
        const hangAllowance = smoke.quoteMeasure('，', layout.body.font) + 0.5
        for (const line of layout.body.lines) {
          if (smoke.quoteMeasure(line, layout.body.font) > layout.body.width + hangAllowance)
            r7dGuards.push(`${tag}: 有一行超出栏宽`)
        }
        if (layout.title && layout.title.vertical) {
          if (!String(layout.title.font).includes(primary)) r7dGuards.push(`${tag}: 题签没换字体`)
          for (const char of layout.title.chars) {
            const width = smoke.quoteMeasure(char, layout.title.font)
            if (width > railWidth - 24) r7dGuards.push(`${tag}: 题签字宽 ${width.toFixed(1)} 超出列宽`)
          }
          const authorName = layout.title.author
          if (/[·•・‧∙\-—–~～、，,；;：:/|]$/.test(authorName)) r7dGuards.push(`${tag}: 作者名收在连接符上`)
          if (layout.title.authorTruncated && !authorName.endsWith('…')) r7dGuards.push(`${tag}: 作者名截断没有省略号`)
          if (model === r7dNeruda && !authorName.includes('聂鲁达')) r7dGuards.push(`${tag}: 作者名又被截断了（${authorName}）`)
          const titleBottom = layout.title.y + Math.max(0, layout.title.chars.length - 1) * layout.title.step
          if (titleBottom > layout.footerRule.y - 30) r7dGuards.push(`${tag}: 题签书名压到署名区细线`)
          const authorBottom = layout.title.authorY + Math.max(0, layout.title.authorChars.length - 1) * layout.title.authorStep
          if (authorBottom > layout.footerRule.y - 8) r7dGuards.push(`${tag}: 作者列压线（${authorBottom}）`)
          if (layout.rail && layout.body.x < layout.rail.x + layout.rail.w + 20) r7dGuards.push(`${tag}: 正文压上题签`)
        }
        const painted = smoke.drawQuoteCard(r7dRecorder(), layout, { scale: 2 })
        if (!painted || painted.ok !== true) r7dGuards.push(`${tag}: 绘制失败`)
      }
    }
  }

  const r7dSeeds = (fontId) => ['plain', 2, true, true, false, false, null, null, null, null, fontId]
  renderStandalone('quote-panel-font-default', smoke.QuoteImagePanel, { model: r7dNeruda, onClose() {} }, ['plain', 2, true, true, false, false, null, null, null, null])
  const r7dDefault = byLabel('quote-panel-font-default')
  if (!r7dDefault) r7dGuards.push('R7-d: 默认字体面板没渲染')
  else {
    const chips = (r7dDefault.elements || []).filter((el) => el.tag === 'button' && el.props && el.props['data-font'])
    if (chips.length !== 4) r7dGuards.push(`R7-d: 字体 chip 有 ${chips.length} 个（应为 4）`)
    const active = chips.filter((el) => el.props['data-active'] === 'true').map((el) => el.props['data-font'])
    if (active.join(',') !== 'hei') r7dGuards.push(`R7-d: 极简留白默认字体是 ${active.join(',')}（应为 hei）`)
    if (!r7dDefault.text.includes('quote.fontFallback')) r7dGuards.push('R7-d: 面板没有字体回退说明')
    const canvas = (r7dDefault.elements || []).filter((el) => el.tag === 'canvas')[0]
    if (canvas && canvas.props['data-font'] !== 'hei') r7dGuards.push(`R7-d: 画布字体是 ${canvas.props['data-font']}（应为 hei）`)
    if (canvas && canvas.props['data-scale'] !== '2') r7dGuards.push(`R7-d: 默认倍率是 ${canvas.props['data-scale']}（应为 2）`)
  }
  renderStandalone('quote-panel-font-manual', smoke.QuoteImagePanel, { model: r7dNeruda, onClose() {} }, r7dSeeds('fang'))
  const r7dManual = byLabel('quote-panel-font-manual')
  if (!r7dManual) r7dGuards.push('R7-d: 手选字体面板没渲染')
  else {
    const activeManual = (r7dManual.elements || [])
      .filter((el) => el.tag === 'button' && el.props && el.props['data-font'] && el.props['data-active'] === 'true')
      .map((el) => el.props['data-font'])
    if (activeManual.join(',') !== 'fang') r7dGuards.push(`R7-d: 手选字体没生效（${activeManual.join(',')}）`)
    const manualCanvas = (r7dManual.elements || []).filter((el) => el.tag === 'canvas')[0]
    if (manualCanvas && manualCanvas.props['data-font'] !== 'fang')
      r7dGuards.push(`R7-d: 手选后画布字体是 ${manualCanvas.props['data-font']}`)
  }
  if (!ruleOf('.wr-quote-fonthint').includes('font-size:11px')) r7dGuards.push('CSS: 字体回退说明不是 11px')
}
for (const item of r7dGuards) guards.push(item)
for (const item of cardGuards) guards.push(item)
for (const item of quoteGuards) guards.push(item)
for (const item of shelfGuards) guards.push(item)
for (const item of versionGuards) guards.push(item)
for (const item of t18Guards) guards.push(item)
// 第四轮 R4-b：图谱短标签去重、原生 tooltip、线索卡出处不截断、页标题计数改胶囊。
// 第六轮 R6-a（R5-D1）：同一本书的多条记录只能占一个节点，重复次数标在关系徽标上。
const t39DupLinks = t30DupLinks.concat([
  { ref: 'dup:b2', bookId: 'dup-b2', recordId: 'b2', kind: 'note', bookTitle: '读毛泽东札记二集', chapter: '第四章', text: '同一本书的第二条划线。', createTime: 1794100300, relation: '概念共振', reason: '同一批起点。', evidence: [], score: 0.6, source: 'local' },
])
renderStandalone(
  'walk-book-dedupe',
  smoke.WalkView,
  { data: payload, onOpenBook() {}, onExportCard() {} },
  [
    Object.assign({}, t18WalkReady, { phase: 'local', links: t39DupLinks, degradedReason: 'mode-local', degradedLabel: '本地关联，未经模型' }),
    'ready',
    '',
    0,
    '',
    false,
    '',
    true,
    [],
    'all',
    '',
    true,
    false,
  ],
)
renderWalkGraphFixture('walk-graph-book-dedupe', t18WalkSeed, smoke.mergeWalkLinks(t39DupLinks))
const t30Guards = []
const t30DupDraw = byLabel0('walk-dupes')
const t30DupGraph = byLabel0('walk-graph-dupes')
if (!t30DupGraph) t30Guards.push('walk-graph-dupes: 未渲染')
else {
  const chars = byClass(t30DupGraph, 'wr-walk-node-char').map((el) => String(el.props.children || ''))
  if (chars.length !== t30DupLinks.length) t30Guards.push(`walk-graph-dupes: 节点短标签 ${chars.length} 个（应为 ${t30DupLinks.length}）`)
  // R7-e：节点改成两行后，撞车的两本书靠第二行（书名第 7 字起）分开，判定要看两行合起来的标签。
  const dupLabels = byClass(t30DupGraph, 'wr-walk-node-pill').map((pill) => {
    const cx = Number(pill.props.cx)
    const top = Number(pill.props.cy) - Number(pill.props.ry)
    const bottom = Number(pill.props.cy) + Number(pill.props.ry)
    const pick = (name) => {
      const hit = byClass(t30DupGraph, name).find(
        (el) => Math.abs(Number(el.props.x) - cx) < 0.6 && Number(el.props.y) >= top && Number(el.props.y) <= bottom,
      )
      return hit ? String(hit.props.children || '') : ''
    }
    return (pick('wr-walk-node-char') + pick('wr-walk-node-char2')).replace('…', '')
  })
  if (new Set(dupLabels).size !== dupLabels.length) t30Guards.push('walk-graph-dupes: 首字撞车的节点还是同一个字 ' + dupLabels.join('/'))
  const titles = (t30DupGraph.elements || []).filter((el) => el.tag === 'title').map((el) => String(el.props.children || ''))
  if (titles.length !== t30DupLinks.length + 1) t30Guards.push(`walk-graph-dupes: 原生 <title> 只有 ${titles.length} 个（起点 + 每节点各 1）`)
  for (const link of t30DupLinks) {
    if (!titles.some((text) => text.indexOf(link.bookTitle) >= 0)) t30Guards.push('walk-graph-dupes: 节点缺完整书名 <title> ' + link.bookTitle)
  }
}
if (!t30DupDraw) t30Guards.push('walk-dupes: 未渲染')
else {
  const where = byClass(t30DupDraw, 'wr-clue-where').map((el) => String(el.props.children || ''))
  if (where.length !== t30DupLinks.length + 1) t30Guards.push(`walk-dupes: 出处日期行 ${where.length} 个（应为 ${t30DupLinks.length + 1}）`)
  if (where.some((text) => !/^\d{4}-\d{2}-\d{2}/.test(text.replace(/^[^0-9]*/, '')))) t30Guards.push('walk-dupes: 出处日期没有完整渲染')
  if (byClass(t30DupDraw, 'wr-clue-src').length !== 0) t30Guards.push('walk-dupes: 还在用单行省略的出处样式')
}
const t30WhereRule = ruleText('.wr-clue-where')
if (t30WhereRule === '') t30Guards.push('CSS: 缺 .wr-clue-where 规则')
else {
  if (t30WhereRule.includes('text-overflow:ellipsis')) t30Guards.push('CSS: 出处日期还是会被省略号截断')
  if (!t30WhereRule.includes('white-space:normal')) t30Guards.push('CSS: 出处日期不能换行，窄栏下会被切')
}
if (!ruleText('.wr-clue-book').includes('-webkit-line-clamp:2')) t30Guards.push('CSS: 书名没有放宽到两行')
const t30CountRule = ruleText('.wr-page-count')
if (!t30CountRule.includes('border-radius:999px')) t30Guards.push('CSS: 页标题计数还是裸数字')
if (!t30CountRule.includes('font-size:10px')) t30Guards.push('CSS: 页标题计数没跟导航计数同档')
const t39Guards = []
if (typeof smoke.mergeWalkLinks !== 'function') t39Guards.push('R6-a: __smoke 没导出 mergeWalkLinks')
else {
  const once = smoke.mergeWalkLinks(t39DupLinks)
  const books = new Set(t39DupLinks.map((link) => String(link.bookId || link.ref)))
  if (once.length !== books.size) t39Guards.push(`R6-a: 合并后 ${once.length} 个节点（应为 ${books.size}）`)
  const repeated = once.find((link) => String(link.bookId) === 'dup-b2')
  if (!repeated || repeated.mergedCount !== 2) t39Guards.push('R6-a: 同书两条记录没合成一个节点')
  if (repeated && repeated.relationExtra !== 0) t39Guards.push('R6-a: 关系相同却标了多条')
  const mixed = smoke.mergeWalkLinks([
    { bookId: 'x', ref: 'x1', relation: '概念共振' },
    { bookId: 'x', ref: 'x2', relation: '前后呼应' },
  ])
  if (mixed.length !== 1 || !mixed[0].relationExtra) t39Guards.push('R6-a: 不同关系没标 +n')
  if (String(mixed[0].relation) !== '概念共振') t39Guards.push('R6-a: 合并后没保留主要关系')
}
const t39DupDraw = byLabel0('walk-book-dedupe')
const t39DupGraph = byLabel0('walk-graph-book-dedupe')
if (!t39DupDraw) t39Guards.push('walk-book-dedupe: 未渲染')
else if (byClass(t39DupDraw, 'wr-clue').length !== t39DupLinks.length + 1) {
  t39Guards.push(`walk-book-dedupe: 卡片数 ${byClass(t39DupDraw, 'wr-clue').length}（应为 ${t39DupLinks.length + 1}）`)
}
if (!t39DupGraph) t39Guards.push('walk-graph-book-dedupe: 未渲染')
else {
  const pills = byClass(t39DupGraph, 'wr-walk-node-pill')
  const books = new Set(t39DupLinks.map((link) => String(link.bookId)))
  if (pills.length !== books.size) t39Guards.push(`walk-graph-book-dedupe: 图上 ${pills.length} 个节点（同一本书占了多个）`)
  if (pills.length === t39DupLinks.length) t39Guards.push('walk-graph-book-dedupe: 同书记录没有合并')
  const rels = byClass(t39DupGraph, 'wr-walk-node-name').map((el) => String(el.props.children || ''))
  if (!rels.some((text) => text.includes('×2') || text.includes('+1'))) t39Guards.push('walk-graph-book-dedupe: 合并后的次数没标出来')
  const svg = byClass(t39DupGraph, 'wr-walk-svg')[0]
  if (!svg || String(svg.props.preserveAspectRatio || '') !== 'xMidYMid meet') t39Guards.push('R6-a: 图谱没有等比居中')
  if (byClass(t39DupGraph, 'wr-walk-graph-body').length !== 1) t39Guards.push('R6-a: 图谱卡没有撑满容器')
}

// ---------------------------------------------------------------- R7-a
// useState 顺序：scope, answer, status, stage, degradedReason, citations, counts, error, notice,
// savedId, pinned, busy, confirming, round, started, errorCode, noticeKey, noticeAction
const r7Template = { id: 'review-panorama', titleKey: 'insight.t.review.panorama.title', descKey: 'insight.t.review.panorama.desc', icon: 'compass', category: 'review', promptKey: 'x' }
const r7PanelProps = { data: payload, template: r7Template, onClose() {}, onOpenBook() {}, onExportCard() {}, index: t18Index, modelAvailable: true, onOpenSettings() {} }
renderStandalone('insight-panel-start', smoke.InsightPanel, Object.assign({}, r7PanelProps), [
  { kind: 'all' }, '', 'idle', 'idle', '', null, null, '', '', '', false, '', false, 0, false, '', '', '',
])
renderStandalone('insight-panel-error-limit', smoke.InsightPanel, Object.assign({}, r7PanelProps), [
  { kind: 'all' }, '', 'error', 'idle', '', null, null, '模型额度用尽', '', '', false, '', false, 1, true, 'max-tokens', '', '',
])
const r7WalkSaved = {
  id: 'walk-1',
  title: '顺着「个体与结构」走了一圈',
  seed: { bookId: 'b1', bookTitle: '乡土中国', chapter: '差序格局', text: '我们的格局不是一捆一捆扎清楚的柴。' },
  links: [
    { ref: 'b2:n1', bookId: 'b2', recordId: 'n1', kind: 'note', bookTitle: '江村经济', relation: '概念共振', text: '家与村的边界互相嵌套。', reason: '都在讲关系如何由近及远。' },
    { ref: 'b3:n2', bookId: 'b3', recordId: 'n2', kind: 'note', bookTitle: '规训与惩罚', relation: '反向提问', text: '关系网之外还剩什么？', reason: '一个讲结构，一个问结构之外。' },
  ],
  createdAt: 1794193279,
}
renderStandalone('walk-saved-detail', smoke.WalkSavedPanel, { item: r7WalkSaved, revision: 1, index: t18Index, onClose() {}, onChanged() {}, onOpenBook() {}, onOpenRecord() {} }, ['', false, ''])

const r7Guards = []
if (typeof smoke.WalkSavedPanel !== 'function') r7Guards.push('R7-a: __smoke 没导出 WalkSavedPanel')
if (typeof smoke.InsightScopePicker !== 'function') r7Guards.push('R7-a: __smoke 没导出 InsightScopePicker')
if (typeof smoke.insightBookMatches !== 'function') r7Guards.push('R7-a: __smoke 没导出 insightBookMatches')
else {
  const books = [
    { id: 'b1', title: '乡土中国', author: '费孝通' },
    { id: 'b2', title: '江村经济', author: '费孝通' },
    { id: 'b3', title: '规训与惩罚', author: '福柯' },
  ]
  const matchCount = (query) => books.filter((book) => smoke.insightBookMatches(book, query)).length
  if (matchCount('江村') !== 1) r7Guards.push('R7-a: 书名搜索没过滤出唯一一本')
  if (matchCount('费孝通') !== 2) r7Guards.push('R7-a: 作者搜索没匹配两本')
  if (matchCount('不存在的书') !== 0) r7Guards.push('R7-a: 无匹配时没有返回空')
  if (matchCount('《江村') !== 0) r7Guards.push('R7-a: 书名号不该参与匹配')
  if (matchCount('') !== books.length) r7Guards.push('R7-a: 空查询应返回全部')
}
if (!code.includes("setPanel({ mode: 'saved'")) r7Guards.push('R7-a: 「我的」收藏卡没有打开详情面板')
if (!code.includes('function WalkSavedPanel')) r7Guards.push('R7-a: 漫步收藏没有只读详情')
if (code.includes("t('insight.panel.regenerate')") && !code.includes('!isSaved && started')) r7Guards.push('R7-a: 只读面板仍会露出「重新生成」')

const r7Start = byLabel0('insight-panel-start')
if (!r7Start) r7Guards.push('insight-panel-start: 未渲染')
else {
  if (!r7Start.text.includes('insight.panel.start')) r7Guards.push('insight-panel-start: 空态没有「生成」按钮')
  if (!r7Start.text.includes('insight.panel.startHint')) r7Guards.push('insight-panel-start: 没说明打开面板不会自动请求')
  if (byClass(r7Start, 'wr-ins-picker').length !== 1) r7Guards.push('insight-panel-start: 范围不是可搜索选择器')
  if (byClass(r7Start, 'wr-ins-skel').length !== 0) r7Guards.push('insight-panel-start: 还没生成就有骨架条')
  if (r7Start.text.includes('insight.cite.title')) r7Guards.push('insight-panel-start: 打开面板就自动生成了结果')
  if (byClass(r7Start, 'wr-ins-cite').length !== 0) r7Guards.push('insight-panel-start: 自动冒出了引用条目')
}
const r7Err = byLabel0('insight-panel-error-limit')
if (!r7Err) r7Guards.push('insight-panel-error-limit: 未渲染')
else {
  if (!r7Err.text.includes('insight.err.maxTokens.title')) r7Guards.push('insight-panel-error-limit: 没把 max-tokens 翻成人话')
  if (!r7Err.text.includes('insight.panel.retryBigger')) r7Guards.push('insight-panel-error-limit: 额度不足没有加大重试')
  if (!r7Err.text.includes('insight.panel.openSettings')) r7Guards.push('insight-panel-error-limit: 额度不足没有换模型入口')
  if (!code.includes('looksLikeKey')) r7Guards.push('insight-panel-error-limit: 没有挡掉键名形态的 detail')
  if (!code.includes('insightErrorKeys(errorCode)')) r7Guards.push('insight-panel-error-limit: 错误码没经过人话表')
}
const r7Saved = byLabel0('walk-saved-detail')
if (!r7Saved) r7Guards.push('walk-saved-detail: 未渲染')
else {
  if (!r7Saved.text.includes('乡土中国') || !r7Saved.text.includes('差序格局')) r7Guards.push('walk-saved-detail: 缺起点书名或章节')
  if (!r7Saved.text.includes('江村经济') || !r7Saved.text.includes('规训与惩罚')) r7Guards.push('walk-saved-detail: 线索里的书没显示')
  if (!r7Saved.text.includes('insight.panel.export') || !r7Saved.text.includes('insight.panel.copy') || !r7Saved.text.includes('insight.panel.delete')) r7Guards.push('walk-saved-detail: 缺导出/复制/删除按钮')
  if (r7Saved.text.includes('insight.panel.regenerate')) r7Guards.push('walk-saved-detail: 只读详情仍然出现「重新生成」')
  if (byClass(r7Saved, 'wr-walk-detail-item').length !== 2) r7Guards.push('walk-saved-detail: 线索条目数与保存的不一致')
}
for (const item of r7Guards) guards.push(item)

// --------------------------------------------------------------- 1.4.0 新能力守卫
const v14Guards = []
// 1) ShelfView 支持个人书单（archives）筛选
const archBooks = shelfBooks.slice(0, 2)
const archPayload = Object.assign({}, payload, {
  archives: [{ name: '年度精选', bookIds: archBooks.map((b) => b.bookId) }],
})
shelfMount('shelf-archive-select', ['all', '', 'recent', 'all', 'list', false, false, 'all'], { data: archPayload })
const archSelectDraw = byLabel('shelf-archive-select')
if (!archSelectDraw || byClass(archSelectDraw, 'wr-archive-select').length !== 1) v14Guards.push('shelf-archive-select: 有书单时未渲染书单选择器')
shelfMount('shelf-archive-filtered', ['all', '', 'recent', 'all', 'list', false, false, '年度精选'], { data: archPayload })
const archFilteredRows = rowsOf(byLabel('shelf-archive-filtered'))
if (archFilteredRows.length !== archBooks.length) v14Guards.push(`shelf-archive-filtered: 预期 ${archBooks.length} 行，实际 ${archFilteredRows.length}`)

// 2) NoteRow 划线色标（桌面 WebView 无协议处理器，已移除失效的「微读」按钮）
const deepNoteFixture = Object.assign({}, rowNote, { colorStyle: 2, chapterUid: 107, range: '900-2004' })
renderStandalone('note-row-deep-color', smoke.NoteRow, { note: deepNoteFixture, onQuote() {} }, [])
const deepNoteDraw = byLabel('note-row-deep-color')
if (!deepNoteDraw) v14Guards.push('note-row-deep-color: 未渲染')
else {
  if (byClass(deepNoteDraw, 'wr-color-dot').length !== 1) v14Guards.push('note-row-deep-color: 缺色标圆点')
  const markLinks = (deepNoteDraw.elements || []).filter((el) => el.tag === 'a' && String(el.props.className || '').includes('wr-open-mark'))
  if (markLinks.length !== 0) v14Guards.push('note-row-deep-color: 已移除的微读定位按钮不应再出现')
}

// 3) ThoughtRow 展示原句锚点 abstract
const absThought = Object.assign({}, q17Thought, { abstract: '人到了高处，话就少了。', chapterUid: 12, range: '100-140' })
renderStandalone('thought-abstract', smoke.ThoughtRow, { thought: absThought, wall: true, onQuote() {} }, [false, false])
const absThoughtDraw = byLabel('thought-abstract')
if (!absThoughtDraw || byClass(absThoughtDraw, 'wr-thought-abstract').length !== 1) v14Guards.push('thought-abstract: 未渲染原句锚点')

// 4) BookView 展示「在微读打开」按钮
renderStandalone('book-view-open-weread', smoke.BookView, { book: bookOne, data: payload, onBack() {}, onQuote() {} }, ['notes', '', 0, false])
const bookOpenDraw = byLabel('book-view-open-weread')
if (!bookOpenDraw) v14Guards.push('book-view-open-weread: 未渲染')
else {
  const openLinks = (bookOpenDraw.elements || []).filter((el) => el.tag === 'a' && String(el.props.className || '').includes('wr-open-weread'))
  if (openLinks.length !== 1 || !String(openLinks[0].props.href || '').startsWith('weread://reading?bId=')) {
    v14Guards.push('book-view-open-weread: 缺 weread://reading 打开链接')
  }
}

// 5) ExportPanel 含「读书归档 / 写作来源包」切换及冲突提示
const conflictPreview = Object.assign({}, exportPreview, { existing: { exists: true, handEdited: true, unchanged: false } })
renderStandalone('export-panel-source-pack', smoke.ExportPanel, { selector: { noteIds: [dataset.notes[0].id] }, onClose() {} }, [
  { excerpts: true, thoughts: true, meta: true, chapter: true, star: true, sourceUrl: true },
  conflictPreview,
  false,
  false,
  '',
  'D:/tmp/exports',
  'source-pack',
])
const expSpDraw = byLabel('export-panel-source-pack')
if (!expSpDraw) v14Guards.push('export-panel-source-pack: 未渲染')
else {
  if (!expSpDraw.text.includes('export.mode.markdown') || !expSpDraw.text.includes('export.mode.sourcePack')) v14Guards.push('export-panel-source-pack: 缺模式切换')
  if (!expSpDraw.text.includes('export.conflictNotice') || !expSpDraw.text.includes('export.saveAppend') || !expSpDraw.text.includes('export.saveNew')) {
    v14Guards.push('export-panel-source-pack: 手改冲突时缺提示或追加/另存按钮')
  }
}

for (const item of v14Guards) guards.push(item)

// --------------------------------------------------------------- 1.5.0 阅读画像守卫
const v15Guards = []
if (typeof smoke.chapterConcentration !== 'function') v15Guards.push('client module 未暴露 chapterConcentration')
else {
  const even = smoke.chapterConcentration([5, 5, 5, 5])
  const focused = smoke.chapterConcentration([18, 1, 1])
  const single = smoke.chapterConcentration([10])
  if (even !== 0) v15Guards.push(`chapterConcentration 均匀分布应为 0（实为 ${even}）`)
  if (!(focused > 0.6 && focused < 1)) v15Guards.push(`chapterConcentration 集中分布异常（${focused}）`)
  if (single !== 1) v15Guards.push(`chapterConcentration 单章应为 1（实为 ${single}）`)
}
if (typeof smoke.buildAtlasModel !== 'function') v15Guards.push('client module 未暴露 buildAtlasModel')
else {
  const sampleAtlasData = {
    books: [
      { bookId: 'a1', title: '乡土中国', author: '费孝通', group: '社科', finishReading: 1, readUpdateTime: 1735689600 },
      { bookId: 'a2', title: '规训与惩罚', author: '福柯', group: '哲学宗教', finishReading: 1, readUpdateTime: 1738368000 },
      { bookId: 'a3', title: '文学样书', author: '甲', group: '文学', finishReading: 0, readUpdateTime: 1740787200 },
    ],
    notes: [
      { bookId: 'a1', chapter: '第一章', text: 'n1', createTime: 1735689600 },
      { bookId: 'a1', chapter: '第一章', text: 'n2', createTime: 1735776000 },
      { bookId: 'a1', chapter: '第二章', text: 'n3', createTime: 1735862400 },
      { bookId: 'a2', chapter: '第一章', text: 'n4', createTime: 1738368000 },
      { bookId: 'a1', chapter: '第一章', text: 'n5', createTime: 1767225600 },
    ],
    thoughts: [
      { bookId: 'a1', chapter: '第一章', text: 't1', createTime: 1735689600 },
    ],
  }
  const atlasModel = smoke.buildAtlasModel(sampleAtlasData, 0.35)
  if (!atlasModel.years.includes(2025) || !atlasModel.years.includes(2026)) v15Guards.push('buildAtlasModel 缺跨年活跃年份')
  if (atlasModel.revisitCounts.get('a1') !== 2) v15Guards.push('buildAtlasModel 未识别《乡土中国》跨年重读')
  if (atlasModel.personality.sufficient !== false) v15Guards.push('buildAtlasModel 小样本不应强行定型')
  if (atlasModel.archiveTabs.length !== 9) v15Guards.push(`buildAtlasModel archiveTabs 应为 9 张（实为 ${atlasModel.archiveTabs.length}）`)
  renderStandalone('atlas-evolution', smoke.AtlasView, { data: sampleAtlasData, onOpenBook() {} }, ['evolution', 0.35, false, false])
  renderStandalone('atlas-depth', smoke.AtlasView, { data: sampleAtlasData, onOpenBook() {} }, ['depth', 0.35, false, false])
  renderStandalone('atlas-personality', smoke.AtlasView, { data: sampleAtlasData, onOpenBook() {} }, ['personality', 0.35, true, false])
  renderStandalone('atlas-poster', smoke.AtlasPosterModal, { model: atlasModel, data: sampleAtlasData, concWeight: 0.35, showMbti: false, onClose() {} }, [0, 0, '私人阅读海报', false, ''])
  const posterYearModel = smoke.buildAtlasModel(sampleAtlasData, 0.35, 2025)
  if (!posterYearModel.isSingleYear || posterYearModel.defaultYearLabel !== '2025') v15Guards.push('buildAtlasModel 单年筛选未生效')
  if (posterYearModel.personality.sampleNotes !== 4) v15Guards.push(`buildAtlasModel 2025 划线数应为 4（实为 ${posterYearModel.personality.sampleNotes}）`)
  if (atlasModel.rankedCats.some((c) => c.key === '其他')) v15Guards.push('buildAtlasModel rankedCats 未排除「其他」')
  for (const [label, needle] of [
    ['atlas-evolution', 'wr-evo-svg'],
    ['atlas-depth', 'wr-depth-grid'],
    ['atlas-personality', 'wr-spec-list'],
    ['atlas-poster', 'wr-archive-poster'],
  ]) {
    const draw = byLabel0(label)
    if (!draw) v15Guards.push(`${label}: 未渲染`)
    else if (byClass(draw, needle).length !== 1) v15Guards.push(`${label}: 缺 ${needle}`)
  }
  const posterDraw = byLabel0('atlas-poster')
  if (posterDraw) {
    if (byClass(posterDraw, 'wr-ap-card').length !== 9) v15Guards.push('atlas-poster: 缺 9 张真实数据彩签卡')
    if (byClass(posterDraw, 'wr-ap-brow').length !== 4) v15Guards.push('atlas-poster: 缺 4 条光谱进度条')
    if (byClass(posterDraw, 'wr-ap-foot').length !== 0) v15Guards.push('atlas-poster: 不应再出现底部多页进度条')
    if (posterDraw.text.includes('READING ARCHIVE')) v15Guards.push('atlas-poster: 不应再使用旧标题 READING ARCHIVE')
  }
}
for (const item of v15Guards) guards.push(item)

for (const item of t39Guards) guards.push(item)
for (const item of t30Guards) guards.push(item)
for (const item of t36Guards) guards.push(item)
for (const item of t45Guards) guards.push(item)
for (const item of t50Guards) guards.push(item)
for (const item of t46Guards) guards.push(item)
console.log('[guards] %s', guards.length === 0 ? 'ok' : guards.join(' | '))

const failed = drawCalls.filter((item) => !item.ok)
console.log('\n=== summary ===')
console.log('rendered %d/%d views, %d failed', drawCalls.length - failed.length, drawCalls.length, failed.length)
for (const item of failed) console.log(' - %s: %s', item.label, item.error)
process.exit(failed.length === 0 && guards.length === 0 ? 0 : 1)