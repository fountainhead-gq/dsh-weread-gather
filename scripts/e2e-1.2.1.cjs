// 1.2.1 放行门槛 · 宿主级端到端自检
//
// 目的：在没有浏览器、没有真实微信读书 key、没有真实模型的环境里，把
// 「书页 → 摘录 → 对话 → 回应 → 素材 → 选题 → 初稿 → 导出 → 刷新 → 备份/清空」
// 这条链路在真实 index.js 上真跑一遍，并检查认证闸门、跨书隔离、降级路径。
//
// 用法（仓库根目录一条命令）：
//   node scripts/e2e-1.2.1.cjs
//
// 安全：只用 mkdtemp 出来的临时 DSH_HOME，不读写 ~/.dsh/weread-gather；
// 结束后删除临时目录（KEEP=1 可保留以便排查）。

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const crypto = require('node:crypto')
const { pathToFileURL } = require('node:url')

const root = path.join(__dirname, '..')
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-e2e121-'))
const dir = path.join(home, 'weread-gather')
fs.mkdirSync(dir, { recursive: true })

const BOOK_A = { bookId: '3300043210', title: '诗经', author: '佚名', category: '文学', noteCount: 1, reviewCount: 1, readUpdateTime: 1762000000 }
const BOOK_B = { bookId: '900001', title: '另一本书', author: '某作者', category: '社会', noteCount: 1, reviewCount: 1, readUpdateTime: 1762000001 }
const NOTE_A = { id: 'nt_a1', bookId: BOOK_A.bookId, bookTitle: BOOK_A.title, author: BOOK_A.author, chapterTitle: '周南·关雎', text: '关关雎鸠，在河之洲。窈窕淑女，君子好逑。', createTime: 1762000100, star: 1 }
const NOTE_B = { id: 'nt_b1', bookId: BOOK_B.bookId, bookTitle: BOOK_B.title, author: BOOK_B.author, chapterTitle: '第一章', text: '这一段只属于第二本书。', createTime: 1762000101, star: 0 }
const THOUGHT_A = { id: 'th_a1', bookId: BOOK_A.bookId, bookTitle: BOOK_A.title, author: BOOK_A.author, chapterName: '周南·关雎', content: '读起来像在讲一种自然的秩序。', createTime: 1762000200, star: -1 }
const THOUGHT_B = { id: 'th_b1', bookId: BOOK_B.bookId, bookTitle: BOOK_B.title, author: BOOK_B.author, chapterName: '第一章', content: '第二本书的想法。', createTime: 1762000201, star: -1 }

const dataset = {
  updatedAt: 1762000300,
  shelfTotal: 2,
  books: [BOOK_A, BOOK_B],
  notes: [NOTE_A, NOTE_B],
  thoughts: [THOUGHT_A, THOUGHT_B],
  archives: [],
  dashboard: { totalBooks: 2, totalNotes: 2, totalThoughts: 2, readDays: 1 },
  warnings: [],
}
const SECRET = 'wrk-verify-secret-1234'
fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(dataset, null, 2), 'utf8')
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ apiKey: SECRET }, null, 2), 'utf8')
const dataBefore = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'data.json'))).digest('hex')

const results = []
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail: detail === undefined ? '' : String(detail) })
  return Boolean(ok)
}
function eq(name, actual, expected) {
  return check(name, actual === expected, `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}
function has(name, haystack, needle) {
  const text = String(haystack === undefined || haystack === null ? '' : haystack)
  return check(name, text.includes(needle), `缺少 ${JSON.stringify(needle)}`)
}

// --- 假宿主服务 --------------------------------------------------------------
// connection.requestRejection 由请求头决定，这样同一台服务器能演三种来访者：
// 没有票据（401）、来源不可信（403）、正常浏览器（放行）。
function connectionFor(mode) {
  return {
    requestRejection({ headers }) {
      const ticket = String((headers && headers['x-wr-test']) || '')
      if (ticket === 'unauth') return 401
      if (ticket === 'untrusted') return 403
      return undefined
    },
    mode,
  }
}
const llmState = { mode: 'ok', calls: [], selections: 0, providerCalls: 0 }
const llm = {
  async listProviders() {
    llmState.providerCalls += 1
    if (llmState.mode === 'none') return []
    if (llmState.mode === 'twin') return [{ id: 'fake-vision', name: 'Fake 视觉路由' }, { id: 'fake', name: 'Fake 出品' }]
    return [{ id: 'fake', name: 'Fake 出品' }]
  },
  async listModels() {
    return [{ id: 'fake-1', name: 'Fake One' }]
  },
  stream(args) {
    llmState.calls.push(args)
    if (llmState.mode === 'rate') throw new Error('429 Too Many Requests')
    const system = String((args && args.system) || '')
    const prompt = args && args.messages && args.messages[0] && args.messages[0].content[0] ? String(args.messages[0].content[0].text) : ''
    // 模型有路由但一个字都不吐：宿主必须说明「没有生成」，不能拿本地整理冒充。
    if (llmState.mode === 'empty') {
      async function* emptyFrames() {
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      return emptyFrames()
    }
    // 真实 qwen 的另一种收尾：完整回答只在 reasoning 通道，正文为空且
    // finish=stop。宿主应把思考内容作为带标记的可用草稿，而不是空回答。
    if (llmState.mode === 'reasoning') {
      async function* reasoningFrames() {
        yield { type: 'reasoning-delta', text: '这三条划线都在处理「比喻」：' }
        yield { type: 'reasoning-delta', text: '可以先并置原文，再看各自语境。' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      return reasoningFrames()
    }
    if (llmState.mode === 'walk-reasoning') {
      async function* walkReasoningFrames() {
        const ids = (prompt.match(/^- id: (.+)$/gm) || []).map((line) => line.replace(/^- id: /, '').trim())
        yield {
          type: 'reasoning-delta',
          text: JSON.stringify({ links: ids.map((id) => ({ id, relation: '主题呼应', reason: '两处都在解释同一个意象。' })) }),
        }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      return walkReasoningFrames()
    }
    if (llmState.mode === 'walk-http') {
      throw Object.assign(new Error('HTTP 500 upstream unavailable'), { code: 'http' })
    }
    if (llmState.mode === 'walk-timeout') {
      const timeout = new Error('漫步模型超时')
      timeout.name = 'AbortError'
      throw timeout
    }
    // 思考模型把额度用在 reasoning 上：真实服务先推 reasoning-delta，再以
    // max-tokens 收尾，没有 text-delta。第一次耗尽后，宿主会自动加倍预算重试
    // 一次；这个模式第一次复现 4096 被吃满，第二次给出正文。
    if (llmState.mode === 'retry') {
      llmState.retryCount = (llmState.retryCount || 0) + 1
      if (llmState.retryCount === 1) {
        async function* retryFirst() {
          yield { type: 'reasoning-delta', text: '先把问题拆开，再看材料，'.repeat(30) }
          yield { type: 'finish', reason: { kind: 'max-tokens' } }
        }
        return retryFirst()
      }
      async function* retrySecond() {
        yield { type: 'text-delta', text: '重试后给出正文：三条划线都在处理「比喻」。' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      return retrySecond()
    }
    if (llmState.mode === 'maxtokens') {
      async function* maxtokensFrames() {
        yield { type: 'reasoning-delta', text: '先拆问题，再看材料，'.repeat(20) }
        yield { type: 'finish', reason: { kind: 'max-tokens' } }
      }
      return maxtokensFrames()
    }
    // 真实模型 9s 才出字：旧的 refine 8s 硬超时会误判为「本地关联」。
    if (llmState.mode === 'delayed') {
      return {
        [Symbol.asyncIterator]() {
          return {
            next() {
              if (this.sent) return Promise.resolve({ done: true })
              this.sent = true
              return new Promise((resolve, reject) => {
                const timer = setTimeout(() => {
                  const text = JSON.stringify({
                    links: (prompt.match(/^- id: (.+)$/gm) || []).map((line) => ({
                      id: line.replace(/^- id: /, '').trim(),
                      relation: '概念共振',
                      reason: '两处文字都先给画面，再谈判断。',
                    })),
                  })
                  resolve({ done: false, value: { type: 'text-delta', text } })
                }, 9_000)
                const onAbort = () => {
                  clearTimeout(timer)
                  const error = new Error('aborted')
                  error.name = 'AbortError'
                  reject(error)
                }
                if (args.signal) {
                  if (args.signal.aborted) onAbort()
                  else args.signal.addEventListener('abort', onAbort, { once: true })
                }
              })
            },
            return() {
              return Promise.resolve({ done: true })
            },
          }
        },
      }
    }
    // 快速的中断：用于验证 model-timeout 分类，避免 e2e 真等 60s。
    if (llmState.mode === 'abort') {
      return {
        [Symbol.asyncIterator]() {
          return {
            next() {
              return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
            },
            return() {
              return Promise.resolve({ done: true })
            },
          }
        },
      }
    }
    // 用于验证宿主超时：模型永不返回，只在 abort 时失败。
    if (llmState.mode === 'slow') {
      return {
        [Symbol.asyncIterator]() {
          return {
            next() {
              return new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('slow model never answered')), 30_000)
                const onAbort = () => {
                  clearTimeout(timer)
                  const error = new Error('aborted')
                  error.name = 'AbortError'
                  reject(error)
                }
                if (args.signal) {
                  if (args.signal.aborted) onAbort()
                  else args.signal.addEventListener('abort', onAbort, { once: true })
                }
              })
            },
            return() {
              return Promise.resolve({ done: true })
            },
          }
        },
      }
    }
    // 随机漫步要的是 JSON；从提示词里读出候选 id，避免测试写死一个 id。
    if (system.includes('随机漫步')) {
      const ids = Array.from(prompt.matchAll(/^- id: (.+)$/gm)).map((match) => match[1].trim()).filter(Boolean)
      const text = JSON.stringify({
        links: ids.map((id) => ({ id, relation: '概念共振', reason: '两处文字都先给画面，再谈判断。' })),
      })
      async function* walkFrames() {
        yield { type: 'text-delta', text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      return walkFrames()
    }
    async function* frames() {
      yield { type: 'text-delta', text: '先看原文，' }
      await new Promise((resolve) => setTimeout(resolve, 20))
      yield { type: 'text-delta', text: '再谈自己的感受。' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
    return frames()
  },
}

async function main() {
  process.env.DSH_HOME = home
  const mod = await import(pathToFileURL(path.join(root, 'index.js')).href)
  const I = mod.__internals
  const ROUTE_PREFIX = mod.ROUTE_PREFIX
  check('index.js 导出 ROUTE_PREFIX', typeof ROUTE_PREFIX === 'string' && ROUTE_PREFIX.length > 0, ROUTE_PREFIX)

  // R7-model：预算常量与重试上限是契约，不能被静默改回小值。
  eq('洞察预算 16000', I.INSIGHT_MAX_TOKENS, 16_000)
  eq('漫步预算 8000', I.WALK_MAX_TOKENS, 8_000)
  eq('重试预算上限 32000', I.MODEL_RETRY_MAX_TOKENS, 32_000)

  // 宿主发出的每个 noticeKey / noticeNextKey 都必须在 Client 的 locale 表里，
  // 否则面板会把原始键名直接显示给读者。
  const hostSource = fs.readFileSync(path.join(root, 'index.js'), 'utf8')
  const clientSource = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  const noticeKeys = [...hostSource.matchAll(/notice(?:Next)?Key:\s*'([^']+)'/g)].map((match) => match[1])
  const missingNoticeKeys = [...new Set(noticeKeys)].filter((key) => !clientSource.includes(`'${key}':`))
  check('index.js 的 noticeKey 全部在 Client locale 中', missingNoticeKeys.length === 0, missingNoticeKeys.join(',') || `${new Set(noticeKeys).size} 个键全部命中`)
  // 动态三元表达式里的两个键不会被上面的字面量扫描捕获，单独校验。
  const dynamicNoticeKeys = ['walk.failed.title', 'walk.localOnly']
  const missingDynamic = dynamicNoticeKeys.filter((key) => !clientSource.includes(`'${key}':`))
  check('index.js 动态 noticeKey 也在 Client locale 中', missingDynamic.length === 0, missingDynamic.join(',') || dynamicNoticeKeys.join(','))
  check('index.js 不再发原始 insight.emptyScope 键', !hostSource.includes("noticeKey: 'insight.emptyScope'"))

  const host = I.createHost({})
  const ctx = {
    get(name) {
      if (name === 'connection') return connectionFor('browser')
      if (name === 'llm') return llm
      // F16: the host model route comes from DSH, never from plugin settings.
      if (name === 'agentDefaultModel') {
        return {
          currentSelection() {
            llmState.selections += 1
            // `noselect`：DSH 服务在、但选择为空（真机最常见的降级来源）。
            // `none`：连服务都没有。
            if (llmState.mode === 'none' || llmState.mode === 'noselect') return null
            if (llmState.mode === 'twin') return { provider: 'fake-vision', model: 'fake-1' }
            return { provider: 'fake', model: 'fake-1' }
          },
        }
      }
      return null
    },
  }
  const ctxBroken = {
    get(name) {
      // 宿主的 connection 服务缺失：一切都必须挡在门外。
      if (name === 'llm') return llm
      return null
    },
  }
  const routes = I.makeRoutes(host, ctx)
  const routesBroken = I.makeRoutes(host, ctxBroken)
  const handler = routes[0].handler
  const handlerBroken = routesBroken[0].handler

  // 一台服务器，两个入口：默认走正常 ctx，带 x-wr-ctx: none 的走缺服务版本。
  const server = http.createServer((req, res) => {
    const which = String(req.headers['x-wr-ctx'] || '')
    const target = which === 'none' ? handlerBroken : handler
    if (!String(req.url || '').startsWith(ROUTE_PREFIX)) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: false, error: 'not found' }))
      return
    }
    target(req, res)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  process.on('exit', () => {
    try {
      server.close()
    } catch {}
  })

  function call(method, route, { body, headers, onStart } = {}) {
    return new Promise((resolve, reject) => {
      const text = body === undefined ? '' : JSON.stringify(body)
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          method,
          path: `${ROUTE_PREFIX}${route}`,
          headers: Object.assign({ 'content-type': 'application/json' }, headers || {}),
        },
        (res) => {
          let chunks = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => {
            chunks += chunk
            if (typeof onStart === 'function') onStart({ req, res, chunks })
          })
          res.on('end', () => {
            let json = null
            try {
              json = JSON.parse(chunks)
            } catch {}
            resolve({ status: res.statusCode, headers: res.headers, text: chunks, json })
          })
        },
      )
      req.on('error', (error) => {
        if (error && error.code === 'ECONNRESET') resolve({ status: 0, headers: {}, text: '', json: null })
        else reject(error)
      })
      if (text !== '') req.write(text)
      req.end()
    })
  }

  const post = (route, body, extra) => call('POST', route, Object.assign({ body }, extra || {}))
  const get = (route, extra) => call('GET', route, extra || {})

  function frames(text) {
    return String(text)
      .split('\n\n')
      .map((part) => part.trim())
      .filter((part) => part.startsWith('data: '))
      .map((part) => {
        try {
          return JSON.parse(part.slice(6))
        } catch {
          return null
        }
      })
      .filter(Boolean)
  }

  // --- 1. 认证闸门 -----------------------------------------------------------
  const guarded = [
    ['GET', '/state'],
    ['GET', '/data'],
    ['GET', '/craft'],
    ['POST', '/craft'],
    ['POST', '/craft/export'],
    ['POST', '/reset/data'],
    ['POST', '/chat'],
    ['GET', '/insight/templates'],
    ['POST', '/insight'],
    ['GET', '/insights'],
    ['POST', '/insights'],
    ['POST', '/walk'],
    ['GET', '/walk/cached'],
    ['GET', '/walk/saved'],
    ['POST', '/walk/saved'],
    ['GET', '/backup'],
    ['POST', '/restore'],
  ]
  for (const [method, route] of guarded) {
    const res = await call(method, route, { headers: { 'x-wr-test': 'unauth' }, body: method === 'POST' ? {} : undefined })
    check(`未认证 ${method} ${route} → 401`, res.status === 401, res.status)
    has(`未认证 ${method} ${route} 文案`, res.json && res.json.error, '未通过 DSH 认证')
  }
  const untrusted = await get('/state', { headers: { 'x-wr-test': 'untrusted' } })
  check('来源不可信 → 403', untrusted.status === 403, untrusted.status)
  has('来源不可信文案', untrusted.json && untrusted.json.error, '请求来源不被信任')
  const noService = await get('/state', { headers: { 'x-wr-ctx': 'none' } })
  check('缺少 connection 服务 → 401', noService.status === 401, noService.status)
  const outside = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port, path: '/dsh-weread/other' }, (res) => {
      res.resume()
      resolve(res.statusCode)
    })
  })
  eq('前缀之外的路由不归书房管 → 404', outside, 404)

  // --- 2. 冷启动：有数据但还没有 craft.json ---------------------------------
  const state0 = await get('/state')
  check('/state 200', state0.status === 200, state0.status)
  check('/state configured', state0.json && state0.json.configured === true, state0.json && state0.json.configured)
  check('/state 不含明文 apiKey', !JSON.stringify(state0.json || {}).includes(SECRET), 'raw key leaked')
  check('/state modelAvailable 是布尔', state0.json && typeof state0.json.modelAvailable === 'boolean', state0.json && typeof state0.json.modelAvailable)
  check('/state 模型可用时 modelAvailable=true', state0.json && state0.json.modelAvailable === true, state0.json && state0.json.modelAvailable)
  llmState.mode = 'none'
  const stateNone = await get('/state')
  check('/state 无可用模型时 modelAvailable=false', stateNone.json && stateNone.json.modelAvailable === false, stateNone.json && stateNone.json.modelAvailable)
  llmState.mode = 'ok'
  const craft0 = await get('/craft')
  check('冷启动 hasCraft=false', craft0.json && craft0.json.hasCraft === false, craft0.json && craft0.json.hasCraft)
  eq('冷启动 revision=0', craft0.json && craft0.json.revision, 0)
  eq('冷启动 schemaVersion 等于宿主常量', craft0.json && craft0.json.schemaVersion, I.CRAFT_SCHEMA_VERSION)
  check('冷启动有 craft 版本常量', typeof I.CRAFT_SCHEMA_VERSION === 'number' && I.CRAFT_SCHEMA_VERSION >= 2, I.CRAFT_SCHEMA_VERSION)
  check('冷启动素材/选题/作品都为空', craft0.json && [craft0.json.materials, craft0.json.topics, craft0.json.works].every((list) => Array.isArray(list) && list.length === 0))
  check('冷启动关系/线索都为空', craft0.json && [craft0.json.relations, craft0.json.threads].every((list) => Array.isArray(list) && list.length === 0), craft0.json && JSON.stringify({ relations: craft0.json.relations, threads: craft0.json.threads }))
  // R1：网关的 upgrade_info 只是提示，不是失败。以前它被抛成错误，前端把
  // 「微信读书技能需要升级」当正文渲染，总览热力图因此空掉。
  const realFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => ({
      status: 200,
      text: async () =>
        JSON.stringify({
          errcode: 0,
          data: { books: [] },
          upgrade_info: { message: '请把微读技能升级到 1.4.0', version: '1.4.0' },
        }),
    })
    let upgradePayload = null
    let upgradeThrow = null
    try {
      upgradePayload = await I.gateway('test-key', 'book.shelf', {})
    } catch (error) {
      upgradeThrow = error
    }
    check('upgrade_info 不再抛错', upgradeThrow === null && upgradePayload && upgradePayload.errcode === 0, upgradeThrow && upgradeThrow.message)
    const notice = I.getLastUpgradeNotice()
    check('upgrade_info 记录为提示', notice && notice.message === '请把微读技能升级到 1.4.0' && notice.version === '1.4.0', JSON.stringify(notice))
    const stateNotice = await get('/state')
    check('/state 暴露 upgradeNotice 供诊断', stateNotice.json && stateNotice.json.upgradeNotice && stateNotice.json.upgradeNotice.version === '1.4.0', JSON.stringify(stateNotice.json && stateNotice.json.upgradeNotice))

    globalThis.fetch = async () => ({ status: 200, text: async () => JSON.stringify({ errcode: 1000, errmsg: '业务失败' }) })
    let businessThrow = null
    try {
      await I.gateway('test-key', 'book.shelf', {})
    } catch (error) {
      businessThrow = error
    }
    check('errcode≠0 仍然抛错', businessThrow instanceof Error, businessThrow && businessThrow.message)
    check('业务错误不夹带 upgrade 原文', businessThrow && !/升级|upgrade/i.test(businessThrow.message), businessThrow && businessThrow.message)
  } finally {
    globalThis.fetch = realFetch
  }

  const data0 = await get('/data')
  check('/data 有数据', data0.json && data0.json.hasData === true)
  eq('/data 书目数', data0.json && data0.json.books && data0.json.books.length, 2)
  eq('/data 摘录数', data0.json && data0.json.notes && data0.json.notes.length, 2)

  // --- 3. 对话（模型可用） ---------------------------------------------------
  const models = await get('/chat/models')
  check('/chat/models available', models.json && models.json.available === true, JSON.stringify(models.json && models.json.providers))
  eq('/chat/models 当前模型', models.json && models.json.current && models.json.current.model, 'fake-1')
  llmState.mode = 'ok'
  const chat = await post('/chat', { pack: '【书房来源包】《诗经》 关关雎鸠', question: '这句话在说什么？' })
  eq('/chat 200', chat.status, 200)
  has('SSE content-type', chat.headers['content-type'], 'text/event-stream')
  const chatFrames = frames(chat.text)
  const open = chatFrames.find((item) => item.type === 'open')
  check('/chat 首帧 open 带 provider/model', open && open.provider === 'fake' && open.model === 'fake-1', JSON.stringify(open))
  const said = chatFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  has('/chat 文本流式返回', said, '先看原文')
  has('/chat 第二帧也到了', said, '再谈自己的感受')
  check('/chat 最后一帧 done', chatFrames[chatFrames.length - 1] && chatFrames[chatFrames.length - 1].type === 'done', JSON.stringify(chatFrames[chatFrames.length - 1]))
  const seen = llmState.calls[llmState.calls.length - 1]
  check('/chat 只发一条 user 消息', seen && seen.messages && seen.messages.length === 1)
  has('/chat 提示词折进来源包', seen && seen.messages[0].content[0].text, '【书房来源包】')
  has('/chat 提示词折进问题', seen && seen.messages[0].content[0].text, '这句话在说什么？')
  has('/chat 系统提示来自宿主', seen && seen.system, '书房')
  eq('/chat maxTokens=1200', seen && seen.maxTokens, 1200)

  // 「梳理这本书」本来就没有用户提问：threads 模式必须接受空问题。
  const callsBeforeThreads = llmState.calls.length
  const threads = await post('/chat', { pack: '【书房来源包】《诗经》 全书按章记录', question: '', mode: 'threads' })
  eq('threads 空问题 200', threads.status, 200)
  has('threads 空问题仍走 SSE', threads.headers['content-type'], 'text/event-stream')
  const threadsFrames = frames(threads.text)
  check('threads 空问题有 open 帧', threadsFrames.some((item) => item.type === 'open'), JSON.stringify(threadsFrames.slice(0, 2)))
  check('threads 空问题以 done 收尾', threadsFrames[threadsFrames.length - 1] && threadsFrames[threadsFrames.length - 1].type === 'done')
  const threadsSeen = llmState.calls.length > callsBeforeThreads ? llmState.calls[llmState.calls.length - 1] : null
  const threadsPrompt = threadsSeen && threadsSeen.messages && threadsSeen.messages[0] ? String(threadsSeen.messages[0].content[0].text) : ''
  check('threads 提示词不留空的「现在的问题」', threadsPrompt !== '' && !threadsPrompt.includes('【现在的问题】'), JSON.stringify(threadsPrompt.slice(-60)))
  check('threads 提示词不出现空的「我：」标签', !/(^|\n)我：\s*(\n|$)/.test(threadsPrompt), JSON.stringify(threadsPrompt.slice(-60)))
  has('threads 提示词仍带来源包', threadsPrompt, '【书房来源包】')
  has('threads 系统提示来自宿主', threadsSeen && threadsSeen.system, 'JSON')
  check('threads 提示词结尾不留空行', threadsPrompt === threadsPrompt.replace(/\n+$/, ''), JSON.stringify(threadsPrompt.slice(-12)))
  // 只放开 threads：默认模式与 relate 模式对空问题的要求不变。
  eq('默认模式空问题仍是 400', (await post('/chat', { pack: 'p', question: '' })).status, 400)
  eq('relate 模式空问题仍是 400', (await post('/chat', { pack: 'p', question: '', mode: 'relate' })).status, 400)

  // --- 4. 429：明确报错、不写坏数据 -----------------------------------------
  const revisionBeforeRate = (await get('/craft')).json.revision
  llmState.mode = 'rate'
  const rate = await post('/chat', { pack: 'pack', question: '再来一次' })
  const rateFrames = frames(rate.text)
  const rateError = rateFrames.find((item) => item.type === 'error')
  check('429 有 error 帧', Boolean(rateError), JSON.stringify(rateFrames))
  has('429 文案带状态码', rateError && rateError.error, '429')
  check('429 后仍以 done 收尾', rateFrames[rateFrames.length - 1] && rateFrames[rateFrames.length - 1].type === 'done')
  eq('429 不改动 craft 版本', (await get('/craft')).json.revision, revisionBeforeRate)
  llmState.mode = 'ok'

  // --- 5. 取消：客户端断开后服务端仍然健康 -----------------------------------
  await new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port, method: 'POST', path: `${ROUTE_PREFIX}/chat`, headers: { 'content-type': 'application/json' } },
      (res) => {
        let seenFirst = false
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          if (!seenFirst) {
            seenFirst = true
            req.destroy()
            setTimeout(resolve, 120)
          }
        })
      },
    )
    req.on('error', () => {})
    req.write(JSON.stringify({ pack: 'pack', question: '半路取消' }))
    req.end()
  })
  const afterAbort = await get('/state')
  eq('取消后服务端仍可响应', afterAbort.status, 200)
  eq('取消不改动 craft 版本', (await get('/craft')).json.revision, revisionBeforeRate)

  // --- 6. A 书：摘录 → 回应 → 素材 → 选题 → 初稿 → 确认（revision 递增） -----
  let revision = 0
  const responseA = await post('/craft', { op: 'response.add', payload: { text: '这句话好在不解释，先给你看画面。', sourceIds: [`note:${NOTE_A.id}`] }, revision })
  eq('response.add 200', responseA.status, 200)
  eq('response.add revision 1', responseA.json && responseA.json.revision, 1)
  const responseAId = responseA.json && responseA.json.created && responseA.json.created.response && responseA.json.created.response.id
  check('response.add 生成 r_ 前缀 id', typeof responseAId === 'string' && responseAId.startsWith('r_'), responseAId)
  revision = responseA.json.revision

  const materialA = await post('/craft', {
    op: 'material.add',
    payload: { type: '观点', text: '秩序感是先给画面再给判断。', sourceIds: [`note:${NOTE_A.id}`, `response:${responseAId}`] },
    revision,
  })
  eq('material.add 200', materialA.status, 200)
  eq('material.add revision 2', materialA.json && materialA.json.revision, 2)
  const materialAItem = materialA.json && materialA.json.created && materialA.json.created.material
  const materialAId = materialAItem && materialAItem.id
  check('素材带 bookId', materialAItem && materialAItem.bookId === BOOK_A.bookId, materialAItem && materialAItem.bookId)
  eq('素材来源链完整', JSON.stringify(materialAItem && materialAItem.sourceIds), JSON.stringify([`note:${NOTE_A.id}`, `response:${responseAId}`]))
  eq('素材校验状态 ok', materialAItem && materialAItem.verification && materialAItem.verification.status, 'ok')
  check('素材快照可见', materialAItem && materialAItem.verification && String(materialAItem.verification.snapshot || '').length > 0)
  revision = materialA.json.revision

  const topicA = await post('/craft', { op: 'topic.add', payload: { statement: '《关雎》里的秩序感', materialIds: [materialAId], gapNote: '还缺一个反例。' }, revision })
  eq('topic.add 200', topicA.status, 200)
  const topicAItem = topicA.json && topicA.json.created && topicA.json.created.topic
  eq('选题从素材推出书', JSON.stringify(topicAItem && topicAItem.bookIds), JSON.stringify([BOOK_A.bookId]))
  revision = topicA.json.revision

  const workA = await post('/craft', { op: 'work.add', payload: { title: '关雎里的秩序感' }, revision })
  eq('work.add 200', workA.status, 200)
  const workAItem = workA.json && workA.json.created && workA.json.created.work
  const workAId = workAItem && workAItem.id
  check('初稿 exportId 形态', workAItem && /^craft:work\/w_/.test(String(workAItem.exportId)), workAItem && workAItem.exportId)
  eq('初稿初始 status', workAItem && workAItem.status, 'draft')
  revision = workA.json.revision

  const paraA = await post('/craft', {
    op: 'work.paragraph.add',
    payload: { id: workAId, text: '先是鸟鸣，再是人的心思。', sourceIds: [`material:${materialAId}`], ai: true, aiOriginIds: [responseAId] },
    revision,
  })
  eq('work.paragraph.add 200', paraA.status, 200)
  const paraAItem = paraA.json && paraA.json.created && paraA.json.created.paragraph
  const paraAId = paraAItem && paraAItem.id
  eq('段落来源指向素材', JSON.stringify(paraAItem && paraAItem.sourceIds), JSON.stringify([`material:${materialAId}`]))
  revision = paraA.json.revision

  const editA = await post('/craft', { op: 'work.paragraph.update', payload: { id: workAId, paragraphId: paraAId, text: '先是鸟鸣，再是人的心思（手改）。' }, revision })
  eq('手改段落 200', editA.status, 200)
  const editedPara = editA.json && editA.json.craft && editA.json.craft.works[0] && editA.json.craft.works[0].paragraphs[0]
  has('手改后的正文', editedPara && editedPara.text, '（手改）')
  eq('手改不清来源链', JSON.stringify(editedPara && editedPara.sourceIds), JSON.stringify([`material:${materialAId}`]))
  eq('手改仍保留 AI 标记', editedPara && editedPara.ai, true)
  check('手改写入 editedAt', editedPara && Number(editedPara.editedAt) > 0, editedPara && editedPara.editedAt)
  revision = editA.json.revision

  const confirmA = await post('/craft', { op: 'work.confirm', payload: { id: workAId }, revision })
  eq('work.confirm 200', confirmA.status, 200)
  const confirmed = confirmA.json && confirmA.json.craft && confirmA.json.craft.works[0]
  eq('确认后 status=confirmed', confirmed && confirmed.status, 'confirmed')
  revision = confirmA.json.revision

  // --- 7. 拒绝路径：孤儿、跨书、空稿、旧版本、未知操作 -----------------------
  const noSource = await post('/craft', { op: 'material.add', payload: { type: '金句', text: '没有来源的素材' }, revision })
  eq('无来源素材 → 400', noSource.status, 400)
  has('无来源素材文案', noSource.json && noSource.json.error, '至少要有一个来源')
  const orphan = await post('/craft', { op: 'material.add', payload: { type: '金句', text: '孤儿来源', sourceIds: ['note:not-exist'] }, revision })
  eq('孤儿来源 → 400', orphan.status, 400)
  has('孤儿来源文案', orphan.json && orphan.json.error, '已经找不到了')
  const cross = await post('/craft', { op: 'material.add', payload: { type: '金句', text: '跨书声明', sourceIds: [`note:${NOTE_A.id}`], bookId: BOOK_B.bookId }, revision })
  eq('声明书与来源不一致 → 400', cross.status, 400)
  has('跨书文案', cross.json && cross.json.error, '不属于同一本书')
  const badTopic = await post('/craft', { op: 'topic.add', payload: { statement: '', materialIds: [materialAId] }, revision })
  eq('空选题 → 400', badTopic.status, 400)
  const emptyWork = await post('/craft', { op: 'work.add', payload: { title: '空稿' }, revision })
  const emptyWorkId = emptyWork.json && emptyWork.json.created && emptyWork.json.created.work && emptyWork.json.created.work.id
  const confirmEmpty = await post('/craft', { op: 'work.confirm', payload: { id: emptyWorkId }, revision: emptyWork.json.revision })
  eq('空稿不能确认 → 400', confirmEmpty.status, 400)
  revision = emptyWork.json.revision
  const stale = await post('/craft', { op: 'response.add', payload: { text: '旧窗口写回', sourceIds: [`note:${NOTE_A.id}`] }, revision: revision - 1 })
  eq('旧 revision → 409', stale.status, 409)
  eq('409 带回最新版本', stale.json && stale.json.revision, revision)
  const unknownOp = await post('/craft', { op: 'craft.magic', payload: {}, revision })
  eq('未知 op → 400', unknownOp.status, 400)

  // --- 8. 导出：来源可读、containsAI 真实、exportId/contentHash 稳定 ----------
  const preview1 = await post('/craft/export', { kind: 'work', id: workAId, mode: 'preview' })
  eq('导出预览 200', preview1.status, 200)
  const doc1 = preview1.json && preview1.json.document
  check('导出带 front-matter', doc1 && String(doc1.markdown).startsWith('---'))
  has('front-matter 有 workId 字段', doc1 && doc1.markdown, 'workId:')
  has('front-matter 的 workId 是本作品', doc1 && doc1.markdown, workAId)
  has('front-matter 有 exportId 字段', doc1 && doc1.markdown, 'exportId:')
  has('front-matter 的 exportId 稳定形态', doc1 && doc1.markdown, `craft:work/${workAId}`)
  has('front-matter containsAI 与段落一致', doc1 && doc1.markdown, 'containsAI: true')
  has('front-matter 书名取自来源书', doc1 && doc1.markdown, BOOK_A.title)
  // 「确认初稿」退场：导出件不再写这两行，其余字段照旧。
  eq('front-matter 不再写 status', (doc1 && doc1.markdown) ? /^status:/m.test(doc1.markdown) : true, false)
  eq('front-matter 不再写 confirmedAt', (doc1 && doc1.markdown) ? /^confirmedAt:/m.test(doc1.markdown) : true, false)
  has('front-matter 仍有 source / bookIds / bookTitles / contentHash', doc1 && doc1.markdown, 'contentHash:')
  has('导出正文标出处', doc1 && doc1.markdown, `> 来源：[material:${materialAId}]`)
  has('导出出处带书名', doc1 && doc1.markdown, `《${BOOK_A.title}》`)
  has('导出文件名按作品名', doc1 && doc1.filename, '关雎里的秩序感 - 初稿.md')
  const preview2 = await post('/craft/export', { kind: 'work', id: workAId, mode: 'preview' })
  eq('两次导出 exportId 相同', preview2.json.document.exportId, doc1.exportId)
  eq('两次导出 contentHash 相同', preview2.json.document.contentHash, doc1.contentHash)
  const file1 = await post('/craft/export', { kind: 'work', id: workAId, mode: 'file' })
  check('导出落盘 200', file1.status === 200 && file1.json && file1.json.saved === true, file1.status)
  const file1Path = file1.json && file1.json.path
  check('落盘文件存在', Boolean(file1Path) && fs.existsSync(file1Path), file1Path)
  const file2 = await post('/craft/export', { kind: 'work', id: workAId, mode: 'file' })
  eq('二次导出覆盖同一文件', file2.json && file2.json.path, file1Path)
  check('没有产生 -2 副本', !fs.existsSync(String(file1Path).replace(/\.md$/, '-2.md')))
  const badKind = await post('/craft/export', { kind: 'book', id: workAId })
  eq('只支持导出初稿 → 400', badKind.status, 400)

  // --- 9. 刷新：新 host 读同一份磁盘 = 刷新后仍在 ----------------------------
  const host2 = I.createHost({})
  const afterReload = host2.craftView()
  check('刷新后作品仍在', afterReload.works.some((item) => item.id === workAId), JSON.stringify(afterReload.works.map((item) => item.id)))
  eq('刷新后素材仍在', afterReload.materials.length, 1)
  eq('刷新后 revision 不回退', afterReload.revision, revision)
  const dataAfter = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'data.json'))).digest('hex')
  eq('原始四件套未被写入', dataAfter, dataBefore)
  const craftRaw = JSON.parse(fs.readFileSync(path.join(dir, 'craft.json'), 'utf8'))
  // 数据形状随 schema 演进：只钉「必需键都在」，多出来的键不算失败。
  const requiredCraftKeys = ['schemaVersion', 'updatedAt', 'revision', 'responses', 'materials', 'topics', 'works', 'relations', 'threads']
  const missingCraftKeys = requiredCraftKeys.filter((key) => !Object.prototype.hasOwnProperty.call(craftRaw, key))
  check('craft.json 含全部必需键（允许多余键）', missingCraftKeys.length === 0, `missing=${missingCraftKeys.join(',') || 'none'}`)
  eq('craft.json 版本与宿主常量一致', craftRaw.schemaVersion, I.CRAFT_SCHEMA_VERSION)
  const indexA = afterReload.bookIndex.find((item) => item.bookId === BOOK_A.bookId)
  eq('书页链路计数（回应）', indexA && indexA.counts.responses, 1)
  eq('书页链路计数（素材）', indexA && indexA.counts.materials, 1)
  eq('书页链路计数（选题）', indexA && indexA.counts.topics, 1)
  eq('书页链路计数（作品）', indexA && indexA.counts.works, 1)
  eq('书页缓存标记', indexA && indexA.cached, true)

  // --- 10. B 书：同样的动作只落在 B 书的链路里 -------------------------------
  revision = afterReload.revision
  const responseB = await post('/craft', { op: 'response.add', payload: { text: '第二本书的回应。', sourceIds: [`note:${NOTE_B.id}`] }, revision })
  const responseBId = responseB.json.created.response.id
  revision = responseB.json.revision
  const materialB = await post('/craft', { op: 'material.add', payload: { type: '案例', text: '第二本书的案例。', sourceIds: [`note:${NOTE_B.id}`, `response:${responseBId}`] }, revision })
  const materialBId = materialB.json.created.material.id
  eq('B 素材归属 B 书', materialB.json.created.material.bookId, BOOK_B.bookId)
  revision = materialB.json.revision
  const topicB = await post('/craft', { op: 'topic.add', payload: { statement: '第二本书的选题', materialIds: [materialBId] }, revision })
  eq('B 选题归属 B 书', JSON.stringify(topicB.json.created.topic.bookIds), JSON.stringify([BOOK_B.bookId]))
  revision = topicB.json.revision
  const workB = await post('/craft', { op: 'work.add', payload: { title: '第二本书的初稿' }, revision })
  const workBId = workB.json.created.work.id
  revision = workB.json.revision
  const paraB = await post('/craft', { op: 'work.paragraph.add', payload: { id: workBId, text: '手写一段，没有 AI 参与。', sourceIds: [`material:${materialBId}`] }, revision })
  eq('B 段落不带 AI 标记', paraB.json.created.paragraph.ai, false)
  revision = paraB.json.revision

  const view = (await get('/craft')).json
  const materialAView = view.materials.find((item) => item.id === materialAId)
  const materialBView = view.materials.find((item) => item.id === materialBId)
  eq('A 素材来源只有 A 书摘录', JSON.stringify(materialAView.sourceIds), JSON.stringify([`note:${NOTE_A.id}`, `response:${responseAId}`]))
  eq('B 素材来源只有 B 书摘录', JSON.stringify(materialBView.sourceIds), JSON.stringify([`note:${NOTE_B.id}`, `response:${responseBId}`]))
  check('两本书的素材互不出现在对方的 bookIndex 计数之外', view.bookIndex.every((entry) => entry.bookId === BOOK_A.bookId || entry.bookId === BOOK_B.bookId), JSON.stringify(view.bookIndex.map((item) => item.bookId)))
  const indexB = view.bookIndex.find((item) => item.bookId === BOOK_B.bookId)
  eq('B 书作品计数', indexB && indexB.counts.works, 1)
  const exportA = await post('/craft/export', { kind: 'work', id: workAId, mode: 'preview' })
  const exportB = await post('/craft/export', { kind: 'work', id: workBId, mode: 'preview' })
  eq('A 稿只声明 A 书', JSON.stringify(exportA.json.document.bookIds), JSON.stringify([BOOK_A.bookId]))
  eq('B 稿只声明 B 书', JSON.stringify(exportB.json.document.bookIds), JSON.stringify([BOOK_B.bookId]))
  check('A 稿里没有 B 书正文', !String(exportA.json.document.markdown).includes('第二本书'))
  has('B 稿 containsAI 与事实一致（手写=false）', exportB.json.document.markdown, 'containsAI: false')
  check('B 稿里没有 A 书原文', !String(exportB.json.document.markdown).includes('关雎'))

  // --- 11. 降级：没有模型服务时聊天明确报错，craft 仍可用 --------------------
  const noLlmRoutes = I.makeRoutes(host, { get: (name) => (name === 'connection' ? connectionFor('browser') : null) })
  const noLlmServer = http.createServer((req, res) => noLlmRoutes[0].handler(req, res))
  await new Promise((resolve) => noLlmServer.listen(0, '127.0.0.1', resolve))
  const noLlmPort = noLlmServer.address().port
  const callNoLlm = (route, body) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port: noLlmPort, method: body ? 'POST' : 'GET', path: `${ROUTE_PREFIX}${route}`, headers: { 'content-type': 'application/json' } },
        (res) => {
          let text = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => (text += chunk))
          res.on('end', () => {
            let json = null
            try {
              json = JSON.parse(text)
            } catch {}
            resolve({ status: res.statusCode, json, text })
          })
        },
      )
      req.on('error', reject)
      if (body) req.write(JSON.stringify(body))
      req.end()
    })
  const noModels = await callNoLlm('/chat/models')
  eq('无模型服务时 /chat/models available=false', noModels.json && noModels.json.available, false)
  const noLlmChat = await callNoLlm('/chat', { pack: 'p', question: '在吗' })
  eq('无模型服务时 /chat 400', noLlmChat.status, 400)
  has('无模型服务时说明原因', noLlmChat.json && noLlmChat.json.error, '没有可用的模型服务')
  const noLlmCraft = await callNoLlm('/craft', { op: 'response.add', payload: { text: '没有模型也能手写回应。', sourceIds: [`note:${NOTE_A.id}`] }, revision })
  eq('无模型时手写回应仍成功', noLlmCraft.status, 200)
  revision = noLlmCraft.json.revision

  // 洞察与漫步可以离线成立：没有模型服务时必须是 200 + 明确降级，而不是 500/400。
  const noLlmInsight = await callNoLlm('/insight', { category: 'review', templateId: 'review.track', scope: { kind: 'all' } })
  eq('无模型时 /insight 仍 200', noLlmInsight.status, 200)
  has('无模型洞察也走 SSE', noLlmInsight.text, 'data: ')
  const noLlmInsightFrames = frames(noLlmInsight.text)
  const noLlmInsightOpen = noLlmInsightFrames.find((item) => item.type === 'open')
  check('无模型洞察 open 帧标记降级', noLlmInsightOpen && noLlmInsightOpen.degraded === true && noLlmInsightOpen.degradedReason === 'no-model', JSON.stringify(noLlmInsightOpen))
  const noLlmInsightBody = noLlmInsightFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  has('无模型洞察给出可操作提示', noLlmInsightBody, 'DSH 设置')
  check('无模型洞察不再生成本地伪结果', !noLlmInsightBody.includes('本地整理，未经模型'), noLlmInsightBody.slice(0, 80))
  const noLlmInsightDone = noLlmInsightFrames[noLlmInsightFrames.length - 1]
  check('无模型洞察以降级 done 收尾', noLlmInsightDone && noLlmInsightDone.type === 'done' && noLlmInsightDone.degraded === true, JSON.stringify(noLlmInsightDone))
  eq('无模型洞察降级标签', noLlmInsightDone && noLlmInsightDone.degradedLabel, '未生成：未配置模型')
  eq('无模型洞察提示键', noLlmInsightDone && noLlmInsightDone.noticeKey, 'insight.noModel')
  eq('无模型洞察动作', noLlmInsightDone && noLlmInsightDone.action, 'open-model-settings')

  const noLlmWalk = await callNoLlm('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('无模型时 /walk 200', noLlmWalk.status, 200)
  check('无模型漫步返回本地关联', noLlmWalk.json && noLlmWalk.json.ok === true && Array.isArray(noLlmWalk.json.links) && noLlmWalk.json.links.length >= 3, JSON.stringify(noLlmWalk.json && noLlmWalk.json.links))
  eq('无模型漫步标记降级', noLlmWalk.json && noLlmWalk.json.degraded, true)
  eq('无模型漫步降级标签', noLlmWalk.json && noLlmWalk.json.degradedLabel, '本地关联，未经模型')
  eq('无模型漫步提示键', noLlmWalk.json && noLlmWalk.json.noticeKey, 'walk.localOnly')
  check('无模型漫步每条都是本地来源', noLlmWalk.json && noLlmWalk.json.links.every((link) => link.source === 'local'), JSON.stringify(noLlmWalk.json && noLlmWalk.json.links.map((link) => link.source)))

  // F21：无模型时 refine 也必须先落本地，并明确标降级，不能 500。
  const noLlmRefine = await callNoLlm('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5, mode: 'refine' })
  eq('无模型 refine 仍 200', noLlmRefine.status, 200)
  const noLlmRefineFrames = frames(noLlmRefine.text)
  const noLlmRefineOpen = noLlmRefineFrames.find((item) => item.type === 'open')
  check('无模型 refine open 标降级', noLlmRefineOpen && noLlmRefineOpen.degraded === true && noLlmRefineOpen.degradedReason === 'no-model', JSON.stringify(noLlmRefineOpen))
  const noLlmRefineLinks = noLlmRefineFrames.find((item) => item.type === 'links')
  check('无模型 refine 保留本地关联', noLlmRefineLinks && noLlmRefineLinks.links.length >= 3 && noLlmRefineLinks.links.every((link) => link.source === 'local'), JSON.stringify(noLlmRefineLinks && noLlmRefineLinks.links))
  eq('无模型 refine 降级标签', noLlmRefineLinks && noLlmRefineLinks.degradedLabel, '本地关联，未经模型')
  const noLlmRefineDone = noLlmRefineFrames[noLlmRefineFrames.length - 1]
  check('无模型 refine 以 done 收尾', noLlmRefineDone && noLlmRefineDone.type === 'done' && noLlmRefineDone.degraded === true, JSON.stringify(noLlmRefineDone))

  await new Promise((resolve) => noLlmServer.close(resolve))

  // --- 12. 旧版导出（READ）与选择器边界 -------------------------------------
  const exportEmpty = await post('/export', { selector: {}, options: {}, mode: 'preview' })
  eq('空选择 → 400', exportEmpty.status, 400)
  const exportUnknown = await post('/export', { selector: { bookIds: ['nope'] }, options: {}, mode: 'preview' })
  eq('未知书 → 400', exportUnknown.status, 400)
  const exportMulti = await post('/export', { selector: { bookIds: [BOOK_A.bookId, BOOK_B.bookId] }, options: {}, mode: 'preview' })
  eq('多书导出 200', exportMulti.status, 200)
  has('多书导出文件名', exportMulti.json.filename, '数字书房 · 摘录 4 条.md')
  has('多书导出含 A 书', exportMulti.json.markdown, BOOK_A.title)
  has('多书导出含 B 书', exportMulti.json.markdown, BOOK_B.title)
  const exportOne = await post('/export', { selector: { bookIds: [BOOK_A.bookId] }, options: {}, mode: 'preview' })
  eq('单书导出文件名', exportOne.json.filename, '诗经 - 佚名.md')
  has('单书导出 containsAI 与事实一致', exportOne.json.markdown, 'containsAI: false')

  // --- 12.5 AI 洞察 / 随机漫步：真入口、引用、无模型降级、独立存储 ----------
  const catalog = await get('/insight/templates')
  eq('洞察模板目录 200', catalog.status, 200)
  eq('洞察一级分类 6 个', catalog.json && catalog.json.categories.length, 6)
  eq('洞察模板 16 个', catalog.json && catalog.json.templates.length, 16)
  check(
    '回顾/决策/觉察/灵感各 4 个模板',
    catalog.json &&
      ['review', 'decision', 'awareness', 'inspiration'].every((id) => {
        const category = catalog.json.categories.find((item) => item.id === id)
        return category && category.templates.length === 4
      }),
    JSON.stringify(catalog.json && catalog.json.categories.map((item) => [item.id, item.templates.length])),
  )

  llmState.mode = 'ok'
  const callsBeforeInsight = llmState.calls.length
  const insightRes = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  eq('模型可用时 /insight 200', insightRes.status, 200)
  has('洞察走 SSE', insightRes.headers['content-type'], 'text/event-stream')
  const insightFrames = frames(insightRes.text)
  const insightOpen = insightFrames.find((item) => item.type === 'open')
  check('洞察 open 帧标记模式与模板', insightOpen && insightOpen.mode === 'insight' && insightOpen.template && insightOpen.template.id === 'review.track', JSON.stringify(insightOpen))
  check('洞察 open 帧不标降级', insightOpen && insightOpen.degraded === false, JSON.stringify(insightOpen))
  const insightText = insightFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  has('洞察文本流式返回', insightText, '先看原文')
  const insightDone = insightFrames[insightFrames.length - 1]
  check('洞察以 done 收尾且未降级', insightDone && insightDone.type === 'done' && insightDone.degraded === false, JSON.stringify(insightDone))
  const insightSeen = llmState.calls.length > callsBeforeInsight ? llmState.calls[llmState.calls.length - 1] : null
  const insightPrompt = insightSeen && insightSeen.messages && insightSeen.messages[0] ? String(insightSeen.messages[0].content[0].text) : ''
  has('洞察来源包带真实引用标记', insightPrompt, `[${BOOK_A.bookId}:${NOTE_A.id}]`)
  has('洞察来源包要求原样引用', insightPrompt, '引用标记')
  has('洞察系统提示来自宿主', insightSeen && insightSeen.system, '数字书房')
  check('洞察系统提示使用模板角色', insightSeen && String(insightSeen.system).includes('【本模板角色】'), insightSeen && String(insightSeen.system).slice(0, 40))
  check('洞察系统提示 300–600 字', insightSeen && String(insightSeen.system).length >= 300 && String(insightSeen.system).length <= 600, insightSeen && String(insightSeen.system).length)
  check('模板目录不返回提示词正文', catalog.json && catalog.json.templates.every((item) => !('system' in item) && !('user' in item) && !('prompt' in item)), JSON.stringify(catalog.json && catalog.json.templates[0]))
  eq('洞察 maxTokens=16000', insightSeen && insightSeen.maxTokens, 16_000)
  check('/state 暴露模型路由来源', state0.json && state0.json.modelRoute && state0.json.modelRoute.source === 'selection', JSON.stringify(state0.json && state0.json.modelRoute))

  // 默认模型被 dsh-vision-router 包成 `<provider>-vision` twin：
  // 候选列表保留原始 selection 排首位（自证真实选择），当 twin 失败时自动
  // failover 到源 provider（fake）并成功产出洞察。
  llmState.mode = 'twin'
  const twinState = await get('/state')
  const twinRoute = twinState.json && twinState.json.modelRoute
  check(
    'vision twin 保留原始 selection 并可路由',
    twinRoute && twinRoute.available === true && twinRoute.provider === 'fake-vision' && twinRoute.model === 'fake-1' && twinRoute.selectionProvider === 'fake-vision' && twinRoute.source === 'selection',
    JSON.stringify(twinRoute),
  )
  const twinInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const twinFrames = frames(twinInsight.text)
  const twinOpen = twinFrames.find((item) => item.type === 'open')
  const twinSeen = llmState.calls[llmState.calls.length - 1]
  check('twin 洞察 open 记录原始 selection provider', twinOpen && twinOpen.provider === 'fake-vision', JSON.stringify(twinOpen))
  eq('twin 洞察优先调用 selection provider', twinSeen && twinSeen.provider, 'fake-vision')
  const twinDone = twinFrames[twinFrames.length - 1]
  eq('twin 洞察仍产出模型文本', twinDone && twinDone.degraded, false)
  llmState.mode = 'ok'

  // 真机根因回归：selector 服务在、但 currentSelection 为空。旧实现直接 return
  // null 去走本地摘要；现在必须回退到 llm 的 provider/model 目录。
  llmState.mode = 'noselect'
  const noselectState = await get('/state')
  check(
    'selection 为空时 /state 回退 catalog',
    noselectState.json &&
      noselectState.json.modelAvailable === true &&
      noselectState.json.modelRoute &&
      noselectState.json.modelRoute.source === 'catalog' &&
      noselectState.json.modelRoute.reason === 'selection-empty' &&
      noselectState.json.modelRoute.provider === 'fake',
    JSON.stringify(noselectState.json && noselectState.json.modelRoute),
  )
  const noselectInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const noselectFrames = frames(noselectInsight.text)
  const noselectOpen = noselectFrames.find((item) => item.type === 'open')
  check('selection 为空时洞察仍走模型', noselectOpen && noselectOpen.degraded === false && noselectOpen.provider === 'fake', JSON.stringify(noselectOpen))
  const noselectDone = noselectFrames[noselectFrames.length - 1]
  check('selection 为空时洞察未降级', noselectDone && noselectDone.type === 'done' && noselectDone.degraded === false, JSON.stringify(noselectDone))
  has('selection 为空时仍有模型文本', noselectFrames.filter((item) => item.type === 'text').map((item) => item.text).join(''), '先看原文')

  // 模型有路由但零输出：同样不能拿本地整理冒充洞察。
  llmState.mode = 'empty'
  const emptyAnswerInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const emptyAnswerFrames = frames(emptyAnswerInsight.text)
  const emptyAnswerText = emptyAnswerFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  has('空回答给出重试提示', emptyAnswerText, '模型没有返回内容')
  check('空回答不再生成本地伪结果', !emptyAnswerText.includes('本地整理，未经模型'), emptyAnswerText.slice(0, 80))
  const emptyAnswerDone = emptyAnswerFrames[emptyAnswerFrames.length - 1]
  eq('空回答提示键', emptyAnswerDone && emptyAnswerDone.noticeKey, 'insight.emptyAnswer')
  eq('空回答动作', emptyAnswerDone && emptyAnswerDone.action, 'retry')

  // R7-model：4096 被 reasoning 吃满时自动翻倍重试一次，第二次必须出正文。
  llmState.mode = 'retry'
  llmState.retryCount = 0
  const retryCallsBefore = llmState.calls.length
  const retriedInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const retriedFrames = frames(retriedInsight.text)
  const retriedDone = retriedFrames[retriedFrames.length - 1]
  const retriedText = retriedFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  const retryCalls = llmState.calls.slice(retryCallsBefore)
  eq('重试路径确实发起了两次调用', retryCalls.length, 2)
  eq('首次预算 16000', retryCalls[0] && retryCalls[0].maxTokens, 16_000)
  eq('重试预算翻倍到 32000', retryCalls[1] && retryCalls[1].maxTokens, 32_000)
  has('重试后仍返回正文', retriedText, '重试后给出正文')
  eq('重试成功不降级', retriedDone && retriedDone.degraded, false)
  eq('重试成功标记 retried', retriedDone && retriedDone.retried, true)
  eq('重试成功 attempts=2', retriedDone && retriedDone.attempts, 2)
  eq('重试成功 budget=32000', retriedDone && retriedDone.budget, 32_000)
  check('重试成功 lastCall 记录两次尝试', retriedDone && retriedDone.route && retriedDone.route.lastCall && retriedDone.route.lastCall.retried === true && retriedDone.route.lastCall.attempts === 2 && retriedDone.route.lastCall.budget === 32_000, JSON.stringify(retriedDone && retriedDone.route && retriedDone.route.lastCall))
  llmState.mode = 'ok'

  // 真机根因回归：qwen3.8-max 先思考，1400 tokens 被 reasoning 吃光，服务以
  // finish max-tokens 收尾且没有 text-delta。旧实现把它当空回答；现在必须是
  // 明确的「额度耗尽」错误，并留下 lastCall 诊断。
  llmState.mode = 'maxtokens'
  const truncatedInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const truncatedFrames = frames(truncatedInsight.text)
  const truncatedDone = truncatedFrames[truncatedFrames.length - 1]
  const truncatedError = truncatedFrames.find((item) => item.type === 'error')
  eq('max-tokens 洞察不改判为空回答', truncatedDone && truncatedDone.noticeKey, 'insight.modelError')
  eq('max-tokens 洞察 done 错误码', truncatedDone && truncatedDone.code, 'max-tokens')
  eq('max-tokens 流内给出错误码', truncatedError && truncatedError.code, 'max-tokens')
  check('max-tokens 诊断记录 finish', truncatedDone && truncatedDone.route && truncatedDone.route.lastCall && truncatedDone.route.lastCall.finish === 'max-tokens', JSON.stringify(truncatedDone && truncatedDone.route && truncatedDone.route.lastCall))
  check('max-tokens 诊断记录 reasoningChars', truncatedDone && truncatedDone.route && truncatedDone.route.lastCall.reasoningChars > 0, JSON.stringify(truncatedDone && truncatedDone.route && truncatedDone.route.lastCall))
  check('max-tokens 自动重试后 attempts>=2', truncatedDone && truncatedDone.attempts >= 2, JSON.stringify(truncatedDone && truncatedDone.attempts))
  eq('max-tokens 自动重试后 budget=32000', truncatedDone && truncatedDone.budget, 32_000)
  has('max-tokens 错误 detail 含预算', truncatedDone && truncatedDone.detail, '32000')
  eq('max-tokens 错误 phase', truncatedDone && truncatedDone.route && truncatedDone.route.lastCall && truncatedDone.route.lastCall.phase, 'insight')
  const maxtokensState = await get('/state')
  check(
    'state.modelRoute.lastCall 暴露上次调用',
    maxtokensState.json && maxtokensState.json.modelRoute && maxtokensState.json.modelRoute.lastCall && maxtokensState.json.modelRoute.lastCall.mode === 'insight' && maxtokensState.json.modelRoute.lastCall.ok === false,
    JSON.stringify(maxtokensState.json && maxtokensState.json.modelRoute && maxtokensState.json.modelRoute.lastCall),
  )
  llmState.mode = 'ok'

  // 真机证据：qwen 把完整回答放在 reasoning，正文为空、finish=stop。旧实现
  // 命中 emptyAnswer；现在必须把思考内容作为带 reasoningFallback 标记的草稿。
  llmState.mode = 'reasoning'
  const reasoningInsight = await post('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
  const reasoningFrames = frames(reasoningInsight.text)
  const reasoningDone = reasoningFrames[reasoningFrames.length - 1]
  const reasoningText = reasoningFrames.filter((item) => item.type === 'text').map((item) => item.text).join('')
  has('reasoning-only 洞察仍返回文字', reasoningText, '三条划线都在处理')
  eq('reasoning-only 洞察不降级', reasoningDone && reasoningDone.degraded, false)
  eq('reasoning-only 洞察带标记', reasoningDone && reasoningDone.reasoningFallback, true)
  has('reasoning-only 草稿带可见标注', reasoningText, '模型只返回了思考内容')
  eq('reasoning-only 不借用空回答提示键', reasoningDone && reasoningDone.noticeKey, '')
  check('reasoning-only 诊断 chars>0', reasoningDone && reasoningDone.route && reasoningDone.route.lastCall && reasoningDone.route.lastCall.ok === true && reasoningDone.route.lastCall.chars > 0, JSON.stringify(reasoningDone && reasoningDone.route && reasoningDone.route.lastCall))

  llmState.mode = 'walk-reasoning'
  const walkReasoning = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('reasoning-only 漫步 200', walkReasoning.status, 200)
  check('reasoning-only 漫步仍由模型补齐', walkReasoning.json && walkReasoning.json.links.every((link) => link.source === 'model'), JSON.stringify(walkReasoning.json && walkReasoning.json.links.map((link) => link.source)))
  eq('reasoning-only 漫步未降级', walkReasoning.json && walkReasoning.json.degraded, false)
  llmState.mode = 'ok'

  const badTemplate = await post('/insight', { templateId: 'review.nope', scope: { kind: 'all' } })
  eq('未知洞察模板 → 400', badTemplate.status, 400)
  eq('未知洞察模板错误码', badTemplate.json && badTemplate.json.code, 'UNKNOWN_TEMPLATE')
  const emptyScope = await post('/insight', { templateId: 'review.track', scope: { kind: 'book', bookId: 'no-such-book' } })
  eq('空范围洞察仍 200', emptyScope.status, 200)
  const emptyFrames = frames(emptyScope.text)
  const emptyOpen = emptyFrames.find((item) => item.type === 'open')
  check('空范围洞察标记 empty-scope', emptyOpen && emptyOpen.empty === true && emptyOpen.degradedReason === 'empty-scope', JSON.stringify(emptyOpen))
  const emptyDone = emptyFrames[emptyFrames.length - 1]
  check('空范围洞察以降级 done 收尾', emptyDone && emptyDone.type === 'done' && emptyDone.degradedReason === 'empty-scope', JSON.stringify(emptyDone))
  eq('空范围洞察标题键对齐 Client', emptyDone && emptyDone.noticeKey, 'insight.degraded.emptyScope.label')
  eq('空范围洞察下一步键对齐 Client', emptyDone && emptyDone.noticeNextKey, 'insight.degraded.emptyScope.next')

  const callsBeforeWalk = llmState.calls.length
  const walk = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('模型可用时 /walk 200', walk.status, 200)
  check('漫步至少三条关联', walk.json && Array.isArray(walk.json.links) && walk.json.links.length >= 3, JSON.stringify(walk.json && walk.json.links && walk.json.links.length))
  check('漫步关联来自模型', walk.json && walk.json.links.every((link) => link.source === 'model'), JSON.stringify(walk.json && walk.json.links.map((link) => link.source)))
  eq('漫步未降级', walk.json && walk.json.degraded, false)
  check('漫步关系类型合法', walk.json && walk.json.links.every((link) => I.WALK_RELATIONS.includes(link.relation)), JSON.stringify(walk.json && walk.json.links.map((link) => link.relation)))
  check('漫步关系理由非空', walk.json && walk.json.links.every((link) => String(link.reason || '').length > 0), JSON.stringify(walk.json && walk.json.links.map((link) => link.reason)))
  const walkSeen = llmState.calls.length > callsBeforeWalk ? llmState.calls[llmState.calls.length - 1] : null
  has('漫步提示词带候选 id', walkSeen && walkSeen.messages && walkSeen.messages[0] && walkSeen.messages[0].content[0].text, '- id: ')
  has('漫步系统提示来自宿主', walkSeen && walkSeen.system, '随机漫步')

  // R7-model：模型路由可用但调用失败时，绝不能说「未关联模型」。
  llmState.mode = 'walk-http'
  const walkHttp = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('漫步 HTTP 失败仍 200', walkHttp.status, 200)
  eq('漫步 HTTP 失败降级原因', walkHttp.json && walkHttp.json.degradedReason, 'http')
  eq('漫步 HTTP 失败错误码', walkHttp.json && walkHttp.json.code, 'http')
  eq('漫步 HTTP 失败不冒充未关联', walkHttp.json && walkHttp.json.action, '')
  eq('漫步 HTTP 失败标题键', walkHttp.json && walkHttp.json.noticeKey, 'walk.failed.title')
  has('漫步 HTTP 失败 detail 含状态码', walkHttp.json && walkHttp.json.degradedDetail, '500')
  check('漫步 HTTP 失败 lastCall 记录 phase', walkHttp.json && walkHttp.json.route && walkHttp.json.route.lastCall && walkHttp.json.route.lastCall.phase === 'walk' && walkHttp.json.route.lastCall.ok === false, JSON.stringify(walkHttp.json && walkHttp.json.route && walkHttp.json.route.lastCall))

  llmState.mode = 'walk-timeout'
  const walkTimeout = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('漫步超时降级原因', walkTimeout.json && walkTimeout.json.degradedReason, 'model-timeout')
  has('漫步超时标签说明原因', walkTimeout.json && walkTimeout.json.degradedLabel, '超时')
  has('漫步超时 detail 含超时', walkTimeout.json && walkTimeout.json.degradedDetail, '60s')

  llmState.mode = 'none'
  const walkNoModel = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5 })
  eq('无模型漫步降级原因', walkNoModel.json && walkNoModel.json.degradedReason, 'no-model')
  eq('无模型漫步才说未关联', walkNoModel.json && walkNoModel.json.degradedLabel, '本地关联，未经模型')
  eq('无模型漫步给设置动作', walkNoModel.json && walkNoModel.json.action, 'open-model-settings')
  eq('无模型漫步标题键', walkNoModel.json && walkNoModel.json.noticeKey, 'walk.localOnly')
  llmState.mode = 'ok'

  const badStart = await post('/walk', { startId: 'no-such-record' })
  eq('未知漫步起点 → 400', badStart.status, 400)
  eq('未知漫步起点错误码', badStart.json && badStart.json.code, 'UNKNOWN_START')

  // F20：最近一次漫步独立落盘为 walk.json，随时能恢复现场。
  const cachedWalk = await get('/walk/cached')
  eq('漫步缓存 200', cachedWalk.status, 200)
  eq('漫步缓存不为空', cachedWalk.json && cachedWalk.json.empty, false)
  check('漫步缓存记住起点', cachedWalk.json && cachedWalk.json.cached && cachedWalk.json.cached.seed && cachedWalk.json.cached.seed.ref === `${BOOK_A.bookId}:${NOTE_A.id}`, JSON.stringify(cachedWalk.json && cachedWalk.json.cached && cachedWalk.json.cached.seed))
  check('漫步缓存保留关联', cachedWalk.json && cachedWalk.json.cached && cachedWalk.json.cached.links.length >= 3, JSON.stringify(cachedWalk.json && cachedWalk.json.cached && cachedWalk.json.cached.links.length))
  const walkPath = path.join(dir, 'walk.json')
  check('walk.json 独立落盘', fs.existsSync(walkPath))
  const rawWalk = JSON.parse(fs.readFileSync(walkPath, 'utf8'))
  eq('walk.json schemaVersion', rawWalk.schemaVersion, 1)
  eq('walk.json 不写 data.json', crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'data.json'))).digest('hex'), dataBefore)

  // F21 第一段：local 必须立即返回，不列 provider、不调模型。
  const callsBeforeLocal = llmState.calls.length
  const providersBeforeLocal = llmState.providerCalls
  const localWalk = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5, mode: 'local' })
  eq('mode=local 200', localWalk.status, 200)
  eq('mode=local 标记阶段', localWalk.json && localWalk.json.phase, 'local')
  eq('mode=local 不走模型', llmState.calls.length, callsBeforeLocal)
  eq('mode=local 不列 provider', llmState.providerCalls, providersBeforeLocal)
  check('mode=local 全部本地关联', localWalk.json && localWalk.json.links.length >= 3 && localWalk.json.links.every((link) => link.source === 'local'), JSON.stringify(localWalk.json && localWalk.json.links.map((link) => link.source)))
  eq('mode=local 降级原因', localWalk.json && localWalk.json.degradedReason, 'mode-local')
  has('mode=local 降级标签', localWalk.json && localWalk.json.degradedLabel, '本地关联，未经模型')

  // F21 第二段：refine 先用 local 帧占位，再把模型合并结果逐条推进来。
  const refine = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5, mode: 'refine' })
  eq('mode=refine 200', refine.status, 200)
  has('mode=refine 走 SSE', refine.headers['content-type'], 'text/event-stream')
  const refineFrames = frames(refine.text)
  const refineTypes = refineFrames.map((item) => item.type)
  eq('refine 首帧 open', refineTypes[0], 'open')
  check('refine 先给本地现场', refineFrames.some((item) => item.type === 'local' && item.links.length >= 3), JSON.stringify(refineTypes))
  check('refine 逐条推送模型关联', refineFrames.filter((item) => item.type === 'link').length >= 3, JSON.stringify(refineTypes))
  check('refine 以 links 快照和 done 收尾', refineTypes.includes('links') && refineTypes[refineTypes.length - 1] === 'done', JSON.stringify(refineTypes))
  const refineOpen = refineFrames.find((item) => item.type === 'open')
  eq('refine open 标记 phase', refineOpen && refineOpen.phase, 'refine')
  const refineLinksFrame = refineFrames.find((item) => item.type === 'links')
  check('refine 模型结果替换本地来源', refineLinksFrame && refineLinksFrame.links.every((link) => link.source === 'model'), JSON.stringify(refineLinksFrame && refineLinksFrame.links.map((link) => link.source)))
  eq('refine 未降级', refineLinksFrame && refineLinksFrame.degraded, false)
  check('refine 关系仍在白名单', refineLinksFrame && refineLinksFrame.links.every((link) => I.WALK_RELATIONS.includes(link.relation)), JSON.stringify(refineLinksFrame && refineLinksFrame.links.map((link) => link.relation)))
  const refineDone = refineFrames[refineFrames.length - 1]
  eq('refine done 与快照一致', refineDone && refineDone.links.length, refineLinksFrame && refineLinksFrame.links.length)

  // 真实模型 9s 才出字：旧 refine 8s 硬超时会误判为「本地关联」。60s 预算
  // 下必须拿到模型结果，并用 heartbeat 告诉读者还在等。
  llmState.mode = 'delayed'
  const delayedStarted = Date.now()
  const delayedRefine = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5, mode: 'refine' })
  const delayedElapsed = Date.now() - delayedStarted
  llmState.mode = 'ok'
  eq('9s 慢模型 refine 仍 200', delayedRefine.status, 200)
  check('9s 慢模型确实等过旧 8s 阈值', delayedElapsed >= 8_500, String(delayedElapsed))
  const delayedFrames = frames(delayedRefine.text)
  const delayedLinks = delayedFrames.find((item) => item.type === 'links')
  check('9s 慢模型仍拿到模型关联', delayedLinks && delayedLinks.degraded === false && delayedLinks.links.every((link) => link.source === 'model'), JSON.stringify(delayedLinks && delayedLinks.degraded))
  check('refine 等待期间有 heartbeat', delayedFrames.filter((item) => item.type === 'heartbeat').length >= 1, JSON.stringify(delayedFrames.map((item) => item.type)))
  const delayedState = await get('/state')
  check(
    'walk refine 写入 lastCall 诊断',
    delayedState.json && delayedState.json.modelRoute && delayedState.json.modelRoute.lastCall && delayedState.json.modelRoute.lastCall.mode === 'walk-refine' && delayedState.json.modelRoute.lastCall.ok === true && delayedState.json.modelRoute.lastCall.ms >= 8_500,
    JSON.stringify(delayedState.json && delayedState.json.modelRoute && delayedState.json.modelRoute.lastCall),
  )
  check('refine 超时预算放宽到 60s', I.WALK_REFINE_TIMEOUT_MS >= 60_000, String(I.WALK_REFINE_TIMEOUT_MS))

  // 模型中断必须落到本地结果，而不是让图谱一直转圈。这里用快速 AbortError
  // 覆盖分类路径；真实 60s 定时器由上面的常量断言兜底（e2e 不真等 60s）。
  llmState.mode = 'abort'
  const refineTimeout = await post('/walk', { startId: `${BOOK_A.bookId}:${NOTE_A.id}`, limit: 5, mode: 'refine' })
  llmState.mode = 'ok'
  eq('refine 中断仍 200', refineTimeout.status, 200)
  const timeoutFrames = frames(refineTimeout.text)
  const timeoutLinks = timeoutFrames.find((item) => item.type === 'links')
  eq('refine 中断降级为本地', timeoutLinks && timeoutLinks.degraded, true)
  eq('refine 中断原因', timeoutLinks && timeoutLinks.degradedReason, 'model-timeout')
  check('refine 中断保留本地关联', timeoutLinks && timeoutLinks.links.every((link) => link.source === 'local'), JSON.stringify(timeoutLinks && timeoutLinks.links.map((link) => link.source)))

  // F22：整图保存与删除。
  const savedWalks0 = await get('/walk/saved')
  eq('漫步收藏冷启动为空', savedWalks0.json && savedWalks0.json.total, 0)
  const savedWalkRes = await post('/walk/saved', { op: 'save', payload: { title: '测试漫步' } })
  eq('保存整图漫步 200', savedWalkRes.status, 200)
  const savedWalkId = savedWalkRes.json && savedWalkRes.json.item && savedWalkRes.json.item.id
  check('漫步收藏 id 形态', typeof savedWalkId === 'string' && /^wk_[A-Za-z0-9_-]{3,80}$/.test(savedWalkId), savedWalkId)
  eq('漫步收藏标题', savedWalkRes.json && savedWalkRes.json.item && savedWalkRes.json.item.title, '测试漫步')
  check('漫步收藏带关联', savedWalkRes.json && savedWalkRes.json.item && savedWalkRes.json.item.links.length >= 3)
  eq('漫步收藏列表 1 条', (await get('/walk/saved')).json.total, 1)
  const staleWalk = await post('/walk/saved', { op: 'delete', payload: { id: savedWalkId }, revision: savedWalkRes.json.revision - 1 })
  eq('旧 revision 删除漫步 → 409', staleWalk.status, 409)
  eq('删除漫步收藏 200', (await post('/walk/saved', { op: 'delete', payload: { id: savedWalkId } })).status, 200)
  eq('删除后漫步收藏归零', (await get('/walk/saved')).json.total, 0)

  check('/state 走 agentDefaultModel 而不是插件设置', llmState.selections > 0, llmState.selections)

  const insights0 = await get('/insights')
  eq('冷启动洞察列表 200', insights0.status, 200)
  eq('冷启动洞察为空', insights0.json && insights0.json.total, 0)
  check('冷启动无 insights.json', insights0.json && insights0.json.hasInsights === false, JSON.stringify(insights0.json))
  const saved = await post('/insights', {
    op: 'save',
    payload: {
      insight: {
        templateId: 'review.track',
        category: 'review',
        title: '测试洞察',
        answer: '## 判断\n先给画面，再给判断。[3300043210:nt_a1]',
        scope: { kind: 'all', label: '全部记录' },
        citations: ['3300043210:nt_a1'],
      },
    },
  })
  eq('保存洞察 200', saved.status, 200)
  eq('保存洞察 revision=1', saved.json && saved.json.revision, 1)
  const savedId = saved.json && saved.json.insight && saved.json.insight.id
  check('洞察 id 形态', typeof savedId === 'string' && /^ins_[A-Za-z0-9_-]{3,80}$/.test(savedId), savedId)
  const insightsPath = path.join(dir, 'insights.json')
  check('insights.json 已独立落盘', fs.existsSync(insightsPath))
  const rawInsights = JSON.parse(fs.readFileSync(insightsPath, 'utf8'))
  eq('insights.json schemaVersion', rawInsights.schemaVersion, 1)
  const listed = await get('/insights')
  eq('洞察列表读到 1 条', listed.json && listed.json.total, 1)
  eq('洞察列表 id 一致', listed.json && listed.json.insights[0] && listed.json.insights[0].id, savedId)
  const dataAfterInsight = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'data.json'))).digest('hex')
  eq('保存洞察不写 data.json', dataAfterInsight, dataBefore)
  const staleInsight = await post('/insights', { op: 'delete', payload: { id: savedId }, revision: saved.json.revision - 1 })
  eq('旧 revision 保存洞察 → 409', staleInsight.status, 409)
  const deleted = await post('/insights', { op: 'delete', payload: { id: savedId } })
  eq('删除洞察 200', deleted.status, 200)
  eq('删除后列表归零', (await get('/insights')).json.total, 0)
  const kept = await post('/insights', {
    op: 'save',
    payload: { insight: { templateId: 'inspiration.daily', title: '备份前的洞察', answer: '给备份留一条。[3300043210:nt_a1]' } },
  })
  eq('为备份再存一条 200', kept.status, 200)
  const keptId = kept.json && kept.json.insight && kept.json.insight.id

  // F22：单条线索作为 kind=walk 的洞察保存，不要求 templateId；存完即删，
  // 不影响后面的备份计数。
  const clue = await post('/insights', { kind: 'walk', link: refineLinksFrame.links[0] })
  eq('保存单条漫步线索 200', clue.status, 200)
  eq('线索种类为 walk', clue.json && clue.json.insight && clue.json.insight.kind, 'walk')
  eq('线索归入我的洞察', clue.json && clue.json.insight && clue.json.insight.category, 'mine')
  eq('线索不需要模板', clue.json && clue.json.insight && clue.json.insight.templateId, '')
  check('线索引用落在关联记录上', clue.json && clue.json.insight && clue.json.insight.citations.includes(refineLinksFrame.links[0].ref), JSON.stringify(clue.json && clue.json.insight && clue.json.insight.citations))
  has('线索标题带关系类型', clue.json && clue.json.insight && clue.json.insight.title, refineLinksFrame.links[0].relation)
  const clueId = clue.json && clue.json.insight && clue.json.insight.id
  eq('删除线索 200', (await post('/insights', { op: 'delete', payload: { id: clueId } })).status, 200)

  check('/state 走 agentDefaultModel 而不是插件设置', llmState.selections > 0, llmState.selections)

  // --- 13. 备份 / 恢复 / 旧备份包 / 清空 -------------------------------------
  const backupRes = await get('/backup')
  const bundle = backupRes.json && backupRes.json.bundle
  check('备份 200', backupRes.status === 200)
  check('备份声明 apiKey 已剔除', bundle && bundle.apiKeyOmitted === true)
  check('备份文件含 craft.json', bundle && bundle.files && Object.prototype.hasOwnProperty.call(bundle.files, 'craft.json'))
  check('备份文件含 insights.json', bundle && bundle.files && Object.prototype.hasOwnProperty.call(bundle.files, 'insights.json'), JSON.stringify(bundle && bundle.files && Object.keys(bundle.files)))
  check('备份文件含 walk.json（仅 saved）', bundle && bundle.files && Object.prototype.hasOwnProperty.call(bundle.files, 'walk.json') && bundle.files['walk.json'].cached === null)
  check('备份文案不含明文 key', !JSON.stringify(bundle || {}).includes(SECRET))
  const legacy = {
    format: bundle.format,
    formatVersion: bundle.formatVersion,
    schemaVersion: bundle.schemaVersion,
    exportedAt: bundle.exportedAt,
    files: { 'data.json': bundle.files['data.json'] },
  }
  const restoredLegacy = await post('/restore', { bundle: legacy })
  eq('旧备份包（无 craft）导入 200', restoredLegacy.status, 200)
  check('旧备份包不覆盖现有 craft', restoredLegacy.json && restoredLegacy.json.craftKept === true, JSON.stringify(restoredLegacy.json && restoredLegacy.json.craftKept))
  check('旧备份包不覆盖现有洞察', restoredLegacy.json && restoredLegacy.json.insightsKept === true, JSON.stringify(restoredLegacy.json && restoredLegacy.json.insightsKept))
  check('旧备份包不覆盖现有漫步收藏', restoredLegacy.json && restoredLegacy.json.walkKept === true, JSON.stringify(restoredLegacy.json && restoredLegacy.json.walkKept))
  eq('旧备份包导入后素材还在', (await get('/craft')).json.materials.length, 2)
  eq('旧备份包导入后洞察还在', (await get('/insights')).json.total, 1)
  const restored = await post('/restore', { bundle })
  eq('完整备份恢复 200', restored.status, 200)
  check('完整备份恢复列出 craft.json', restored.json && Array.isArray(restored.json.restored) && restored.json.restored.includes('craft.json'), JSON.stringify(restored.json && restored.json.restored))
  check('完整备份恢复列出 insights.json', restored.json && Array.isArray(restored.json.restored) && restored.json.restored.includes('insights.json'), JSON.stringify(restored.json && restored.json.restored))
  eq('完整备份恢复后洞察仍在', (await get('/insights')).json.total, 1)
  const restoredInsights = (await get('/insights')).json
  eq('完整备份恢复后洞察 id 一致', restoredInsights.insights[0] && restoredInsights.insights[0].id, keptId)

  const noConfirm = await post('/reset/data', {})
  eq('清空缺 confirm → 400', noConfirm.status, 400)
  has('清空缺确认文案', noConfirm.json && noConfirm.json.error, '二次确认')
  const cleared = await post('/reset/data', { confirm: true })
  eq('清空 200', cleared.status, 200)
  check('清空删掉 craft.json', !fs.existsSync(path.join(dir, 'craft.json')))
  check('清空删掉 insights.json', !fs.existsSync(path.join(dir, 'insights.json')))
  check('清空删掉 walk.json', !fs.existsSync(path.join(dir, 'walk.json')))
  check('清空结果列出 walk.json', cleared.json && Array.isArray(cleared.json.cleared) && cleared.json.cleared.includes('walk.json'), JSON.stringify(cleared.json && cleared.json.cleared))
  eq('清空后漫步缓存为空', (await get('/walk/cached')).json.empty, true)
  eq('清空后漫步收藏归零', (await get('/walk/saved')).json.total, 0)
  check('清空结果列出 insights.json', cleared.json && Array.isArray(cleared.json.cleared) && cleared.json.cleared.includes('insights.json'), JSON.stringify(cleared.json && cleared.json.cleared))
  eq('清空后洞察归零', (await get('/insights')).json.total, 0)
  const clearBackupDir = fs.existsSync(path.join(dir, 'backups'))
  check('清空前自动备份', clearBackupDir && fs.readdirSync(path.join(dir, 'backups')).length > 0)
  const clearedCraft = (await get('/craft')).json
  eq('清空后 craft 归零', clearedCraft.revision, 0)
  eq('清空后作品为空', clearedCraft.works.length, 0)
  eq('清空后 hasCraft=false', clearedCraft.hasCraft, false)
  eq('清空后 data 也没了', (await get('/data')).json.hasData, false)

  // --- 汇总 ------------------------------------------------------------------
  const failed = results.filter((item) => !item.ok)
  console.log('[e2e-1.2.1] pass=%d fail=%d', results.length - failed.length, failed.length)
  for (const item of failed) console.log('  ✗ %s %s', item.name, item.detail ? `— ${item.detail}` : '')
  if (failed.length === 0) console.log('[e2e-1.2.1] ok：宿主链路、认证、隔离、备份/清空全部通过')
  if (!process.env.KEEP) {
    try {
      fs.rmSync(home, { recursive: true, force: true })
    } catch {}
  } else {
    console.log('[e2e-1.2.1] 临时 DSH_HOME 保留在 %s', home)
  }
  process.exit(failed.length === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error('[e2e-1.2.1] 崩溃：', error && error.stack ? error.stack : error)
  process.exit(1)
})