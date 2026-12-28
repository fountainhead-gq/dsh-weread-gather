#!/usr/bin/env node
/**
 * DSH Agent Tools & safe export self-test (v1.4.0).
 *
 * Covers:
 * - Cordis inject/apply/dispose lifecycle (full host & minimal host)
 * - `weread_search` (keyword, Chinese bigram, archive, category, year, colorStyle, voice, invalid args)
 * - `weread_book` (bookId, fuzzy title, alternatives, chapter filter, savedInsights)
 * - `weread_echo` (local IDF recall, lenses, model rerank, forged ref rejection, timeout/no-model fallback, sourcePackMarkdown)
 * - `runExport` safe overwrite / conflict detection / incremental append
 */
const assert = require('node:assert/strict')
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const http = require('node:http')

const results = []
function check(name, cond, detail) {
  if (cond) results.push({ name, ok: true })
  else results.push({ name, ok: false, error: detail || 'assertion failed' })
}
function eq(name, actual, expected) {
  const ok = actual === expected
  check(name, ok, ok ? '' : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}

function buildFixture() {
  const ts2024 = Math.floor(new Date(2024, 5, 10, 20, 0, 0).getTime() / 1000)
  const ts2025 = Math.floor(new Date(2025, 2, 15, 21, 0, 0).getTime() / 1000)
  const ts2026 = Math.floor(new Date(2026, 8, 20, 22, 0, 0).getTime() / 1000)
  return {
    version: 1,
    updatedAt: ts2026,
    books: [
      {
        bookId: 'b_af',
        title: '反脆弱',
        author: '纳西姆·塔勒布',
        category: '经济理财-投资',
        group: '经管理财',
        publisher: '中信出版社',
        publishYear: '2014',
        rating: 86,
        readingProgress: 82,
        finishReading: 0,
        readUpdateTime: ts2025,
        lastNoteTime: ts2025,
        intro: '从不确定性中获益。',
      },
      {
        bookId: 'b_design',
        title: '设计心理学',
        author: '唐·诺曼',
        category: '科学技术-设计',
        group: '科技',
        publisher: '中信出版社',
        publishYear: '2015',
        rating: 84,
        readingProgress: 100,
        finishReading: 1,
        readUpdateTime: ts2024,
        lastNoteTime: ts2024,
        intro: '日常事物如何被理解。',
      },
      {
        bookId: 'b_design2',
        title: '设计中的设计',
        author: '原研哉',
        category: '艺术-设计',
        group: '艺术',
        publisher: '山东人民出版社',
        publishYear: '2010',
        rating: 85,
        readingProgress: 60,
        finishReading: 0,
        readUpdateTime: ts2026,
        lastNoteTime: ts2026,
        intro: '重新认识设计。',
      },
    ],
    categories: [
      { name: '经管理财', count: 1 },
      { name: '科技', count: 1 },
      { name: '艺术', count: 1 },
    ],
    archives: [
      { name: '年度思维书单', bookIds: ['b_af', 'b_design'] },
      { name: '审美随手翻', bookIds: ['b_design2'] },
    ],
    notes: [
      {
        id: 'n_af_1',
        bookId: 'b_af',
        bookTitle: '反脆弱',
        author: '纳西姆·塔勒布',
        chapterUid: 11,
        chapterTitle: '第二章 过度补偿',
        range: '120-210',
        colorStyle: 2,
        text: '冗余是应对不确定性的天然保险，但是过度追求效率往往会剥夺系统面对冲击的缓冲空间。',
        createTime: ts2025,
        kind: 'note',
      },
      {
        id: 'n_af_2',
        bookId: 'b_af',
        bookTitle: '反脆弱',
        author: '纳西姆·塔勒布',
        chapterUid: 12,
        chapterTitle: '第三章 脆弱的陷阱',
        range: '300-390',
        colorStyle: 1,
        text: '警惕没有代价的优化，局部效率的极限提升常常以全局脆弱性为代价。',
        createTime: ts2025 + 60,
        kind: 'note',
      },
      {
        id: 'n_d_1',
        bookId: 'b_design',
        bookTitle: '设计心理学',
        author: '唐·诺曼',
        chapterUid: 21,
        chapterTitle: '第一章 日用品的烦恼',
        range: '50-120',
        colorStyle: 3,
        text: '好的设计会通过清晰的反馈与容错冗余，让人在犯错时依然不会陷入彻底混乱。',
        createTime: ts2024,
        kind: 'note',
      },
      {
        id: 'n_d2_1',
        bookId: 'b_design2',
        bookTitle: '设计中的设计',
        author: '原研哉',
        chapterUid: 31,
        chapterTitle: '第四章 留白',
        range: '10-80',
        colorStyle: 2,
        text: '空白不是空无一物，而是让意义得以发生的缓冲与容器。',
        createTime: ts2026,
        kind: 'note',
      },
    ],
    thoughts: [
      {
        id: 't_af_1',
        bookId: 'b_af',
        bookTitle: '反脆弱',
        author: '纳西姆·塔勒布',
        chapterUid: 11,
        chapterName: '第二章 过度补偿',
        range: '120-210',
        abstract: '冗余是应对不确定性的天然保险，但是过度追求效率往往会剥夺系统面对冲击的缓冲空间。',
        content: '我在做系统架构时也遇到过：看似浪费的冗余备份，其实是买来的长期期权。',
        createTime: ts2025 + 120,
        star: 5,
        kind: 'thought',
      },
      {
        id: 't_d_1',
        bookId: 'b_design',
        bookTitle: '设计心理学',
        author: '唐·诺曼',
        chapterUid: 21,
        chapterName: '第一章 日用品的烦恼',
        range: '',
        abstract: '',
        content: '然而过度的容错提示也可能带来决策疲劳，关键要守住清晰的交互边界。',
        createTime: ts2024 + 120,
        star: 4,
        kind: 'thought',
      },
    ],
    dashboard: {},
    warnings: [],
  }
}

function makeFakeCtx(opts = {}) {
  const routes = []
  const tools = new Map()
  const sections = []
  const effects = []
  const ctx = {
    get(svc) {
      if (svc === 'connection') {
        if (Object.prototype.hasOwnProperty.call(opts, 'connection')) return opts.connection
        return { requestRejection: () => undefined }
      }
      if (svc === 'llm') return opts.llm || null
      if (svc === 'agentDefaultModel') return opts.agentDefaultModel || null
      if (svc === 'tools') return opts.withTools === false ? null : {
        register(def) {
          tools.set(def.name, def)
          return () => tools.delete(def.name)
        },
      }
      if (svc === 'systemPrompt') return opts.withPrompt === false ? null : {
        section(sec) {
          sections.push(sec)
          return () => {
            const idx = sections.indexOf(sec)
            if (idx >= 0) sections.splice(idx, 1)
          }
        },
      }
      if (svc === 'webServer') return ctx.webServer
      return null
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {
          const idx = routes.indexOf(route)
          if (idx >= 0) routes.splice(idx, 1)
        }
      },
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') effects.push(dispose)
      return dispose
    },
    disposeAll() {
      for (const fn of effects.splice(0).reverse()) fn()
    },
  }
  return { ctx, routes, tools, sections }
}

function callRoute(routes, path, peer) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const route = routes[0]
      if (!route) {
        res.writeHead(404)
        res.end('no route')
        return
      }
      route.handler(req, res, peer)
    })
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      http.get({ host: '127.0.0.1', port: addr.port, path }, (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (c) => (body += c))
        res.on('end', () => {
          server.close(() => {
            resolve({ status: res.statusCode, json: JSON.parse(body) })
          })
        })
      }).on('error', (err) => {
        server.close(() => reject(err))
      })
    })
  })
}

async function main() {
  const prevHome = process.env.DSH_HOME
  const tempHome = mkdtempSync(join(tmpdir(), 'wr-tools-'))
  process.env.DSH_HOME = tempHome

  try {
    const dataDir = join(tempHome, 'weread-gather')
    mkdirSync(dataDir, { recursive: true })
    const fixture = buildFixture()
    writeFileSync(join(dataDir, 'data.json'), JSON.stringify(fixture), 'utf8')
    writeFileSync(join(dataDir, 'insights.json'), JSON.stringify({
      schemaVersion: 1,
      revision: 1,
      updatedAt: fixture.updatedAt,
      insights: [{
        id: 'ins_af_1',
        category: 'decision',
        templateId: 'decision.reverse',
        title: '事前验尸：系统冗余',
        answer: '不要牺牲冗余换短期效率 [b_af:n_af_1]。',
        citations: ['b_af:n_af_1'],
        scope: { kind: 'book', bookId: 'b_af', label: '《反脆弱》' },
        createdAt: fixture.updatedAt,
        updatedAt: fixture.updatedAt,
      }],
    }), 'utf8')
    writeFileSync(join(dataDir, 'walk.json'), JSON.stringify({
      schemaVersion: 1,
      revision: 1,
      updatedAt: fixture.updatedAt,
      cached: null,
      saved: [{
        id: 'wk_saved_1',
        title: '冗余与留白',
        seed: { ref: 'b_af:n_af_1', bookId: 'b_af', recordId: 'n_af_1', kind: 'note', bookTitle: '反脆弱', text: '冗余是保险' },
        links: [{ ref: 'b_design2:n_d2_1', bookId: 'b_design2', recordId: 'n_d2_1', kind: 'note', bookTitle: '设计中的设计', relation: '跨界隐喻', reason: '空白也是系统的缓冲', text: '空白不是空无一物' }],
        generatedAt: fixture.updatedAt,
        createdAt: fixture.updatedAt,
      }],
    }), 'utf8')

    const mod = await import('../index.js')
    const { inject, apply, name, __internals } = mod
    const { createHost, executeWereadSearch, executeWereadBook, executeWereadEcho } = __internals

    // 1) Module exports & Cordis lifecycle
    eq('plugin name export', name, 'dsh-weread-gather')
    check('inject contains webServer/tools/systemPrompt', ['webServer', 'tools', 'systemPrompt'].every((k) => inject.includes(k)), JSON.stringify(inject))

    const fakeFull = makeFakeCtx()
    apply(fakeFull.ctx)
    eq('registered 3 tools', fakeFull.tools.size, 3)
    check('tool names exact', ['weread_search', 'weread_book', 'weread_echo'].every((n) => fakeFull.tools.has(n)))
    eq('registered 1 prompt section', fakeFull.sections.length, 1)
    check('prompt section isolates voice', fakeFull.sections[0].text.includes('book_excerpt') && fakeFull.sections[0].text.includes('reader_thought'))
    const stateRes = await callRoute(fakeFull.routes, '/dsh-weread/api/state')
    eq('GET /state 200', stateRes.status, 200)
    check('GET /state exposes agentTools.registered=true', stateRes.json.agentTools && stateRes.json.agentTools.registered === true && stateRes.json.agentTools.promptRegistered === true, JSON.stringify(stateRes.json.agentTools))
    fakeFull.ctx.disposeAll()
    eq('dispose cleans tools', fakeFull.tools.size, 0)
    eq('dispose cleans routes', fakeFull.routes.length, 0)
    eq('dispose cleans prompt', fakeFull.sections.length, 0)

    // Minimal ctx without tools/systemPrompt must not crash
    const fakeMin = makeFakeCtx({ withTools: false, withPrompt: false })
    apply(fakeMin.ctx)
    const minState = await callRoute(fakeMin.routes, '/dsh-weread/api/state')
    eq('minimal ctx /state 200', minState.status, 200)
    check('minimal ctx agentTools.registered=false', minState.json.agentTools && minState.json.agentTools.registered === false && minState.json.agentTools.promptRegistered === false)
    fakeMin.ctx.disposeAll()

    // 2) weread_search
    const host = createHost({})
    const sKeyword = executeWereadSearch({ query: '冗余 效率' }, host)
    check('weread_search ok', sKeyword.ok === true && sKeyword.data.records.length >= 2, JSON.stringify(sKeyword))
    check('weread_search separates voice', sKeyword.data.records.some((r) => r.voice === 'reader_thought') && sKeyword.data.records.some((r) => r.voice === 'book_excerpt'))
    check('weread_search attaches weread://bestbookmark', sKeyword.data.records.some((r) => String(r.wereadUrl || '').startsWith('weread://bestbookmark?')))

    const sArchive = executeWereadSearch({ archive: '年度思维书单', kind: 'books' }, host)
    eq('weread_search archive filter', sArchive.data.totalMatchedBooks, 2)

    const sColor = executeWereadSearch({ colorStyle: 2, kind: 'notes' }, host)
    eq('weread_search colorStyle filter', sColor.data.totalMatchedRecords, 2)

    const sYear = executeWereadSearch({ year: 2024, kind: 'all' }, host)
    eq('weread_search year filter books', sYear.data.totalMatchedBooks, 1)

    const sBad = executeWereadSearch({ unknownField: 1 }, host)
    eq('weread_search rejects unknown field', sBad.ok, false)
    eq('weread_search bad code', sBad.code, 'E_BAD_REQUEST')

    // 3) weread_book
    const bFuzzy = executeWereadBook({ title: '设计' }, host)
    eq('weread_book fuzzy ok', bFuzzy.ok, true)
    check('weread_book returns alternatives', bFuzzy.data.alternatives.length >= 1, JSON.stringify(bFuzzy.data.alternatives))

    const bExact = executeWereadBook({ bookId: 'b_af' }, host)
    eq('weread_book exact ok', bExact.ok, true)
    eq('weread_book includes archive', bExact.data.book.archives[0], '年度思维书单')
    check('weread_book includes savedInsights & saved walk', bExact.data.savedInsights.length === 2, JSON.stringify(bExact.data.savedInsights))

    const bMissing = executeWereadBook({}, host)
    eq('weread_book requires bookId or title', bMissing.ok, false)
    eq('weread_book missing code', bMissing.code, 'E_BAD_REQUEST')

    // 4) weread_echo (local + model rerank + forged ref rejection + fallback)
    const eLocal = await executeWereadEcho({ text: '系统设计中冗余与效率的权衡边界在哪里？', lens: 'all', refine: false }, host, null)
    eq('weread_echo local ok', eLocal.ok, true)
    eq('weread_echo local degraded=true', eLocal.data.degraded, true)
    check('weread_echo returns echoes', eLocal.data.echoes.length >= 2)
    check('weread_echo returns sourcePackMarkdown', eLocal.data.sourcePackMarkdown.includes('## 引用核验表'))

    const eVoice = await executeWereadEcho({ text: '架构冗余长期期权与交互边界', lens: 'voice', refine: false }, host, null)
    eq('weread_echo voice lens prioritizes reader_thought', eVoice.data.echoes[0].voice, 'reader_thought')

    const mockLlmGood = {
      async listProviders() { return [{ id: 'mock' }] },
      async listModels() { return [{ id: 'm1' }] },
      stream() {
        async function* gen() {
          yield {
            type: 'text-delta',
            text: JSON.stringify({
              echoes: [
                { id: 'b_af:n_af_1', stance: '共鸣佐证', why: '直接点明冗余是应对不确定性的保险。' },
                { id: 'b_af:FAKE_HALLUCINATED', stance: '反例张力', why: '伪造引用必须被拦截。' },
                { id: 'b_af:t_af_1', stance: '自我回声', why: '你曾把冗余备份视为长期期权。' },
                { id: 'b_design:n_d_1', stance: '跨界隐喻', why: '交互设计同样需要容错冗余。' },
              ],
            }),
          }
          yield { type: 'finish', reason: { kind: 'stop' } }
        }
        return gen()
      },
    }
    const ctxWithLlm = makeFakeCtx({ llm: mockLlmGood, agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'm1' }) } }).ctx
    const eRefined = await executeWereadEcho({ text: '冗余与效率的边界', lens: 'all', refine: true }, host, ctxWithLlm)
    eq('weread_echo model rerank degraded=false', eRefined.data.degraded, false)
    check('weread_echo filters out forged ref', !eRefined.data.echoes.some((x) => x.ref.includes('FAKE_HALLUCINATED')), JSON.stringify(eRefined.data.echoes))
    eq('weread_echo keeps 3 valid echoes', eRefined.data.echoes.length, 3)

    const mockLlmBroken = {
      async listProviders() { return [{ id: 'mock' }] },
      async listModels() { return [{ id: 'm1' }] },
      stream() { throw new Error('gateway down') },
    }
    const ctxBroken = makeFakeCtx({ llm: mockLlmBroken }).ctx
    const eFallback = await executeWereadEcho({ text: '冗余与效率', lens: 'tension', refine: true }, host, ctxBroken)
    eq('weread_echo falls back on llm error', eFallback.ok, true)
    eq('weread_echo fallback marked degraded', eFallback.data.degraded, true)
    check('weread_echo fallback still has echoes', eFallback.data.echoes.length >= 2)

    // 5) runExport safe overwrite & incremental append
    const exp1 = host.runExport({ bookIds: ['b_af'] }, {}, 'file')
    eq('export 1st creates file', exp1.writeAction, 'created')
    const exp2 = host.runExport({ bookIds: ['b_af'] }, {}, 'file')
    eq('export 2nd clean unchanged in-place', exp2.writeAction, 'unchanged')
    eq('export 2nd reuses same path (no -2.md)', exp2.path, exp1.path)

    // Simulate user hand-editing the exported Markdown file
    const original = readFileSync(exp1.path, 'utf8')
    const edited = `${original}\n## 我的读后补充\n\n这是我手工修改的段落，不能被覆盖。\n`
    writeFileSync(exp1.path, edited, 'utf8')
    const previewEdited = host.runExport({ bookIds: ['b_af'] }, {}, 'preview')
    check('preview detects manual edit', previewEdited.existing && previewEdited.existing.handEdited === true, JSON.stringify(previewEdited.existing))

    // Default safe policy saves sibling file without touching hand-edited file
    const expSafeNew = host.runExport({ bookIds: ['b_af'] }, {}, 'file')
    eq('hand-edited default saves new file', expSafeNew.writeAction, 'saved-new')
    check('new sibling path differs from edited file', expSafeNew.path !== exp1.path)
    check('hand-edited original untouched', readFileSync(exp1.path, 'utf8').includes('这是我手工修改的段落，不能被覆盖。'))

    // Append policy appends only newly synced entries while preserving manual edits
    const updatedFixture = JSON.parse(JSON.stringify(fixture))
    updatedFixture.notes.push({
      id: 'n_af_3',
      bookId: 'b_af',
      bookTitle: '反脆弱',
      author: '纳西姆·塔勒布',
      chapterUid: 13,
      chapterTitle: '第四章 杠铃策略',
      range: '500-560',
      colorStyle: 3,
      text: '杠铃策略把极度安全与极度进取组合在一起，规避脆弱的中间地带。',
      createTime: fixture.updatedAt + 50,
      kind: 'note',
    })
    writeFileSync(join(dataDir, 'data.json'), JSON.stringify(updatedFixture), 'utf8')
    const host2 = createHost({})
    const expAppend = host2.runExport({ bookIds: ['b_af'] }, { conflictPolicy: 'append' }, 'file')
    eq('append policy action', expAppend.writeAction, 'appended')
    eq('append policy appendedCount=1', expAppend.appendedCount, 1)
    const afterAppend = readFileSync(exp1.path, 'utf8')
    check('append preserves manual edits', afterAppend.includes('这是我手工修改的段落，不能被覆盖。'))
    check('append includes new highlight', afterAppend.includes('杠铃策略把极度安全与极度进取组合在一起'))
    check('append does not duplicate old highlight', afterAppend.split('冗余是应对不确定性的天然保险').length === 2)

    // 6) Insight prompt pack upgrade & strict walk JSON parsing
    const { planInsight, buildInsightPrompt, parseWalkLinks } = __internals
    const revisitPlan = planInsight({ templateId: 'review.revisit', scope: { kind: 'all' } }, fixture)
    check('insight pack includes time span', revisitPlan.pack.includes('时间跨度：2024-06-10 ~ 2026-09-20'), revisitPlan.pack.slice(0, 260))
    check('insight pack includes top authors digest', revisitPlan.pack.includes('全范围高频作者：') && revisitPlan.pack.includes('纳西姆·塔勒布(3)'), revisitPlan.pack.slice(0, 320))
    check('insight pack includes top groups digest', revisitPlan.pack.includes('全范围分类分布：'), revisitPlan.pack.slice(0, 360))
    check('insight pack includes thought abstract anchor', revisitPlan.pack.includes('原文锚点：冗余是应对不确定性的天然保险'), revisitPlan.pack)
    const userPrompt = buildInsightPrompt({ template: revisitPlan.template, pack: revisitPlan.pack })
    check('insight user prompt drops duplicated boundary boilerplate', !userPrompt.includes('【写作边界】'))

    // Dual-window revisit test on 80 synthetic records spanning 2021..2026
    const manyNotes = Array.from({ length: 80 }, (_, idx) => ({
      id: `n_${idx}`,
      bookId: idx < 40 ? 'b_old' : 'b_new',
      bookTitle: idx < 40 ? '旧书' : '新书',
      author: idx < 40 ? '作者甲' : '作者乙',
      text: `第 ${idx} 条测试划线，讨论系统边界与演化节奏。`,
      createTime: Math.floor(new Date(2021 + Math.floor(idx / 16), idx % 12, 10).getTime() / 1000),
      kind: 'note',
    }))
    const bigDataset = {
      books: [
        { bookId: 'b_old', title: '旧书', author: '作者甲', group: '历史' },
        { bookId: 'b_new', title: '新书', author: '作者乙', group: '科技' },
      ],
      notes: manyNotes,
      thoughts: [],
    }
    const bigRevisit = planInsight({ templateId: 'review.revisit', scope: { kind: 'all' } }, bigDataset)
    check('revisit includes both oldest and newest books', bigRevisit.records.some((r) => r.bookId === 'b_old') && bigRevisit.records.some((r) => r.bookId === 'b_new'))

    // Walk link parser rejects bare numeric index guessing
    const numericParsed = parseWalkLinks(JSON.stringify({ links: [{ id: '1', relation: '概念共振', reason: '不要猜数字下标' }] }), ['b_af:n_af_1', 'b_design:n_d_1'])
    eq('parseWalkLinks rejects numeric index alias', numericParsed.size, 0)
    const validParsed = parseWalkLinks(JSON.stringify({ links: [{ id: 'b_af:n_af_1', relation: '反例对照', reason: '两处对冗余的代价看法相反。' }] }), ['b_af:n_af_1'])
    eq('parseWalkLinks accepts exact ref', validParsed.size, 1)

    // 7) WalkView bug-fix source guards (pinned seed & upsert only on refine)
    const clientSrc = readFileSync(join(__dirname, '..', 'client.js'), 'utf8')
    check('WalkView pins refine to local seed.ref', clientSrc.includes('const resolvedStart = localSeedRef !== \'\' ? localSeedRef : start'))
    check('WalkView uses deterministic walkSavedId for upsert', clientSrc.includes('const id = walkSavedId(next.seed && next.seed.ref)'))
    check('WalkView skips auto-save outside refine phase', clientSrc.includes("if (walk.phase !== 'refine') return"))

    // 8) Route auth gate: /model-test guarded + new DSH Peer compatibility
    const oldDeny401 = makeFakeCtx({ connection: { requestRejection: () => 401 } })
    apply(oldDeny401.ctx)
    eq('route declares auth=required', oldDeny401.routes[0].auth, 'required')
    const mt401 = await callRoute(oldDeny401.routes, '/dsh-weread/api/model-test')
    eq('old host 401 rejects /model-test', mt401.status, 401)
    check('/model-test 401 does not leak candidates', !mt401.json.candidates)
    oldDeny401.ctx.disposeAll()

    const oldDeny403 = makeFakeCtx({ connection: { requestRejection: () => 403 } })
    apply(oldDeny403.ctx)
    const mt403 = await callRoute(oldDeny403.routes, '/dsh-weread/api/model-test')
    eq('old host 403 rejects /model-test', mt403.status, 403)
    oldDeny403.ctx.disposeAll()

    const oldAllow = makeFakeCtx({ connection: { requestRejection: () => undefined } })
    apply(oldAllow.ctx)
    const mtOldOk = await callRoute(oldAllow.routes, '/dsh-weread/api/model-test')
    eq('old host allow serves /model-test', mtOldOk.status, 200)
    oldAllow.ctx.disposeAll()

    const newHost = makeFakeCtx({ connection: null })
    apply(newHost.ctx)
    const mtNewNoPeer = await callRoute(newHost.routes, '/dsh-weread/api/model-test')
    eq('new host without peer rejects /model-test', mtNewNoPeer.status, 401)
    const mtNewNullPeer = await callRoute(newHost.routes, '/dsh-weread/api/model-test', null)
    eq('new host with null peer rejects /model-test', mtNewNullPeer.status, 401)
    const mtNewPeerOk = await callRoute(newHost.routes, '/dsh-weread/api/model-test', { id: 'peer_test' })
    eq('new host with peer object serves /model-test', mtNewPeerOk.status, 200)
    const stNewPeerOk = await callRoute(newHost.routes, '/dsh-weread/api/state', { id: 'peer_test' })
    eq('new host with peer object serves /state', stNewPeerOk.status, 200)
    newHost.ctx.disposeAll()
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(tempHome, { recursive: true, force: true })
  }

  const failed = results.filter((r) => !r.ok)
  for (const row of results) {
    console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${row.name}${row.ok ? '' : ` — ${row.error}`}`)
  }
  console.log(`\n[agent-tools] ${results.length - failed.length}/${results.length} passed`)
  if (failed.length > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error('[agent-tools] crash:', error)
  process.exitCode = 1
})
