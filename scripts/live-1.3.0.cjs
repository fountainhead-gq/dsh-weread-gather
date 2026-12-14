// 真机走查（1.3.0）：洞察 SSE、引用可解析、随机漫步降级、insights.json 独立存储。
//
// 默认安全：没有模型 Key 时只跑「不需要模型」的本地断言，然后打印 SKIP 并以 0 退出。
//   QUANR_AI_API_KEY  模型网关的 Key（DSH 运行时按 llm-pi-ai.providers 配置注入）
//   LIVE_BASE_URL     可选，默认 http://llm.api.corp.qunar.com/v1
//   LIVE_MODEL        可选，默认 aliyun/deepseek-v4.1-flash-1017
//   LIVE_OUT          可选，把 JSON 结果写到这个路径
//   KEEP=1            保留临时 DSH_HOME（排查用）
//
// 安全约定：不打印 Key；所有读写都在 mkdtemp 出来的临时 DSH_HOME 里完成，真实
// ~/.dsh/weread-gather 只被只读复制；结束时校验 data.json 的 sha256 前后一致。
// 真实请求最多 5 次：四个洞察分类各一次 + 一次随机漫步。
const fs = require('fs')
const os = require('os')
const path = require('path')
const http = require('http')
const crypto = require('crypto')
const { pathToFileURL } = require('url')

const root = path.join(__dirname, '..')
const KEY = String(process.env.QUANR_AI_API_KEY || '')
const BASE = String(process.env.LIVE_BASE_URL || 'http://llm.api.corp.qunar.com/v1').replace(/\/+$/, '')
const MODEL = String(process.env.LIVE_MODEL || 'aliyun/deepseek-v4.1-flash-1017')
const MAX_CALLS = 5

const CATEGORY_IDS = ['featured', 'review', 'decision', 'awareness', 'inspiration', 'mine']
const GENERATABLE = ['featured', 'review', 'decision', 'awareness', 'inspiration']
const INSIGHT_CATEGORIES = ['review', 'decision', 'awareness', 'inspiration']
const WALK_RELATIONS = ['概念共振', '反例对照', '跨界隐喻', '前后呼应', '同域参照', '时间回声', '强制对照']

function redact(text) {
  let out = String(text)
    .replace(/\bwrk-[A-Za-z0-9_-]{8,}/g, 'wrk-<redacted>')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, 'sk-<redacted>')
  if (KEY !== '') out = out.split(KEY).join('<key>')
  return out
}

const results = []
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail: detail === undefined ? '' : redact(String(detail)).slice(0, 600) })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${redact(String(detail)).slice(0, 320)}`}`)
}

// --- 临时 DSH_HOME：只读复制真实数据，之后的写全在临时目录 --------------------
const realHome = path.join(os.homedir(), '.dsh', 'weread-gather')
const realDataPath = path.join(realHome, 'data.json')
if (!fs.existsSync(realDataPath)) {
  console.error(`[live-1.3.0] FAIL 找不到真实 data.json：${realDataPath}`)
  console.error('[live-1.3.0] 这个脚本必须跑在已有书房数据的机器上；无数据时请先同步，而不是用假数据绕过入口。')
  process.exit(1)
}
const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-live-1.3.0-'))
const tempDir = path.join(tempHome, 'weread-gather')
fs.mkdirSync(tempDir, { recursive: true })
for (const name of ['config.json', 'data.json']) {
  const from = path.join(realHome, name)
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(tempDir, name))
}
const tempDataPath = path.join(tempDir, 'data.json')
process.env.DSH_HOME = tempHome

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}
const realHashBefore = sha256(realDataPath)
const tempHashBefore = sha256(tempDataPath)

// --- 真实宿主的 llm 适配器：脚本里按 DSH llm 的契约接真实网关 ------------------
function textOf(chunk) {
  const content = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content
  return typeof content === 'string' ? content : ''
}
const llm = {
  async listProviders() {
    return [{ id: 'live-gateway', name: 'live-gateway' }]
  },
  async listModels() {
    return [{ id: MODEL, name: MODEL }]
  },
  async *stream(input) {
    const response = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model: input.model,
        stream: true,
        max_tokens: input.maxTokens,
        temperature: 0.4,
        // 宿主把用户消息写成 content parts；真实网关要字符串，这里如实摊平。
        messages: [
          { role: 'system', content: input.system },
          ...(input.messages || []).map((message) => ({
            role: message.role,
            content: Array.isArray(message.content)
              ? message.content.map((part) => (part && typeof part.text === 'string' ? part.text : '')).join('\n')
              : String(message.content || ''),
          })),
        ],
      }),
      signal: input.signal,
    })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`HTTP ${response.status} ${redact(body).slice(0, 200)}`)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split('\n\n')
      buffer = parts.pop() || ''
      for (const frame of parts) {
        for (const line of frame.split('\n')) {
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (payload === '' || payload === '[DONE]') continue
          const chunk = JSON.parse(payload)
          const text = textOf(chunk)
          if (text !== '') yield { type: 'text-delta', text }
        }
      }
    }
    yield { type: 'finish', reason: 'stop' }
  },
}

// 「宿主报告没有模型」也算无模型：先看适配器能不能列出 provider/model。
async function detectModel() {
  if (KEY === '') return false
  try {
    const providers = await llm.listProviders()
    if (!Array.isArray(providers) || providers.length === 0) return false
    const models = await llm.listModels(providers[0].id)
    return Array.isArray(models) && models.length > 0
  } catch {
    return false
  }
}

// --- 真实 index.js 的路由 -----------------------------------------------------
let server = null
let callCount = 0
function bumpCall(label) {
  if (callCount >= MAX_CALLS) throw new Error(`超过真实调用上限 ${MAX_CALLS}（${label}）`)
  callCount += 1
}

function parseSseFrame(frame) {
  const lines = String(frame).split('\n')
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (payload === '') continue
    try {
      return JSON.parse(payload)
    } catch {
      return { type: 'invalid-json', raw: payload.slice(0, 200) }
    }
  }
  return null
}

function openSse(route, body) {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: '127.0.0.1',
        port: server.address().port,
        path: `/dsh-weread/api${route}`,
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      },
      (response) => {
        const events = []
        let buffer = ''
        let raw = ''
        let text = ''
        let firstByteMs = 0
        const decoder = new TextDecoder()
        response.on('data', (chunk) => {
          if (firstByteMs === 0) firstByteMs = Date.now() - started
          const piece = decoder.decode(chunk, { stream: true })
          raw += piece
          buffer += piece
          let index = buffer.indexOf('\n\n')
          while (index >= 0) {
            const frame = buffer.slice(0, index)
            buffer = buffer.slice(index + 2)
            const event = parseSseFrame(frame)
            if (event) {
              events.push(event)
              if (event.type === 'text') text += String(event.text || '')
            }
            index = buffer.indexOf('\n\n')
          }
        })
        response.on('end', () => {
          if (buffer.trim() !== '') {
            const event = parseSseFrame(buffer)
            if (event) {
              events.push(event)
              if (event.type === 'text') text += String(event.text || '')
            }
          }
          resolve({
            status: response.statusCode,
            events,
            frames: events.map((event) => event.type),
            text,
            raw,
            firstByteMs,
            totalMs: Date.now() - started,
          })
        })
        response.on('error', reject)
      },
    )
    request.on('error', reject)
    request.end(JSON.stringify(body))
  })
}

function postJson(route, body) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: '127.0.0.1',
        port: server.address().port,
        path: `/dsh-weread/api${route}`,
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      },
      (response) => {
        let text = ''
        response.on('data', (chunk) => { text += chunk.toString('utf8') })
        response.on('end', () => {
          let json = null
          try { json = JSON.parse(text) } catch { json = null }
          resolve({ status: response.statusCode, text, json })
        })
      },
    )
    request.on('error', reject)
    request.end(JSON.stringify(body))
  })
}

function getJson(route) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port: server.address().port, path: `/dsh-weread/api${route}`, method: 'GET' },
      (response) => {
        let text = ''
        response.on('data', (chunk) => { text += chunk.toString('utf8') })
        response.on('end', () => {
          let json = null
          try { json = JSON.parse(text) } catch { json = null }
          resolve({ status: response.statusCode, text, json })
        })
      },
    )
    request.on('error', reject)
    request.end()
  })
}

// --- 引用 → data.json 的可解析性 ---------------------------------------------
function buildRecordIndex(dataset) {
  const index = new Map()
  for (const note of Array.isArray(dataset && dataset.notes) ? dataset.notes : []) {
    index.set(`${note.bookId}:${note.id}`, { kind: 'note', bookId: String(note.bookId || ''), recordId: String(note.id || '') })
  }
  for (const thought of Array.isArray(dataset && dataset.thoughts) ? dataset.thoughts : []) {
    index.set(`${thought.bookId}:${thought.id}`, { kind: 'thought', bookId: String(thought.bookId || ''), recordId: String(thought.id || '') })
  }
  return index
}

function splitRef(ref) {
  const text = String(ref || '')
  const at = text.search(/[:：]/)
  if (at <= 0) return null
  return { bookId: text.slice(0, at), recordId: text.slice(at + 1) }
}

function answerRefs(text) {
  const refs = []
  const pattern = /\[([^\[\]\s:：]+)[:：]([^\[\]\s]+)\]/g
  let match
  while ((match = pattern.exec(String(text || ''))) !== null) refs.push(`${match[1]}:${match[2]}`)
  return refs
}

function unresolvedRefs(refs, index) {
  const bad = []
  for (const ref of refs) {
    const parts = splitRef(ref)
    if (!parts || !index.has(`${parts.bookId}:${parts.recordId}`)) bad.push(ref)
  }
  return [...new Set(bad)]
}

async function main() {
  const mod = await import(pathToFileURL(path.join(root, 'index.js')).href)
  const I = mod.__internals
  const hasModel = await detectModel()
  const host = I.createHost({})
  const ctx = {
    get(name) {
      if (name === 'connection') return { requestRejection: () => undefined }
      if (name === 'llm') return hasModel ? llm : null
      return null
    },
  }
  const routes = I.makeRoutes(host, ctx)
  server = http.createServer((req, res) => routes[0].handler(req, res))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

  const data = await getJson('/data')
  const dataset = data.json || {}
  const notes = Array.isArray(dataset.notes) ? dataset.notes : []
  const thoughts = Array.isArray(dataset.thoughts) ? dataset.thoughts : []
  const note = notes.find((item) => String(item.text || '').trim().length >= 10) || notes[0]
  const thought = thoughts.find((item) => String(item.content || '').trim().length >= 10) || thoughts[0]
  check('/data 读到了真实书房数据', data.status === 200 && notes.length > 0 && thoughts.length > 0,
    `books=${Array.isArray(dataset.books) ? dataset.books.length : 0} notes=${notes.length} thoughts=${thoughts.length}`)
  check('有 1 条真实划线可做起点', Boolean(note && note.id && note.bookId),
    note ? `《${note.bookTitle || ''}》${String(note.text || '').slice(0, 40)}` : '')
  check('有 1 条真实想法可做起点', Boolean(thought && thought.id && thought.bookId),
    thought ? `《${thought.bookTitle || ''}》${String(thought.content || '').slice(0, 40)}` : '')
  if (!note || !thought) throw new Error('真实 data.json 里没有同时具备划线与想法，无法做起点')

  const recordIndex = buildRecordIndex(dataset)
  const noteRef = `${note.bookId}:${note.id}`
  const thoughtRef = `${thought.bookId}:${thought.id}`
  console.log(`[live] 起点划线：${noteRef} 《${note.bookTitle || ''}》`)
  console.log(`[live] 起点想法：${thoughtRef} 《${thought.bookTitle || ''}》`)

  // 0) 预算常量是契约：思考模型必须有机会在重试后给出正文。
  check('洞察预算 16000', I.INSIGHT_MAX_TOKENS === 16_000, `INSIGHT_MAX_TOKENS=${I.INSIGHT_MAX_TOKENS}`)
  check('漫步预算 8000', I.WALK_MAX_TOKENS === 8_000, `WALK_MAX_TOKENS=${I.WALK_MAX_TOKENS}`)
  check('重试预算上限 32000', I.MODEL_RETRY_MAX_TOKENS === 32_000, `MODEL_RETRY_MAX_TOKENS=${I.MODEL_RETRY_MAX_TOKENS}`)

  // 1) 模板目录：先证明真路由、真分类数、真模板数。
  const catalog = await getJson('/insight/templates')
  const catalogJson = catalog.json || {}
  const categories = (Array.isArray(catalogJson.categories) ? catalogJson.categories : []).map((item) => item.id)
  const templates = Array.isArray(catalogJson.templates) ? catalogJson.templates : []
  check('GET /insight/templates 返回 200', catalog.status === 200 && catalogJson.ok === true, `status=${catalog.status}`)
  check('洞察分类 6 个齐全', categories.length === 6 && CATEGORY_IDS.every((id) => categories.includes(id)), categories.join(','))
  check('洞察模板 16 个', templates.length === 16, `templates=${templates.length}`)
  const perCategory = INSIGHT_CATEGORIES.map((id) => ({ id, count: templates.filter((item) => item.category === id).length }))
  check('四类生成型模板各 4 个', perCategory.every((item) => item.count === 4), perCategory.map((item) => `${item.id}=${item.count}`).join(','))
  check('mine 不可重新生成（generatable 不含 mine）',
    Array.isArray(catalogJson.generatable) && catalogJson.generatable.length === 5 && !catalogJson.generatable.includes('mine'),
    (catalogJson.generatable || []).join(','))
  console.log(`[live] 模板目录：${categories.length} 分类 / ${templates.length} 模板`)

  // 2) 漫步：真路由。无模型时必须本地成图并带显式降级标记。
  async function checkWalk(label, walk) {
    const links = Array.isArray(walk.json && walk.json.links) ? walk.json.links : []
    check(`${label}：POST /walk 返回 200`, walk.status === 200 && walk.json && walk.json.ok === true,
      `status=${walk.status} code=${walk.json && walk.json.code ? walk.json.code : ''}`)
    check(`${label}：起点解析为真实记录`, Boolean(walk.json && walk.json.seed && walk.json.seed.ref === thoughtRef),
      walk.json && walk.json.seed ? walk.json.seed.ref : '')
    check(`${label}：至少 3 个关联节点`, links.length >= 3, `links=${links.length}`)
    const badRefs = unresolvedRefs(links.map((link) => link.ref), recordIndex)
    check(`${label}：每个节点都能在 data.json 解析`, badRefs.length === 0, badRefs.length ? badRefs.join(',') : `${links.length} 条全部命中`)
    const badRelations = links.filter((link) => !WALK_RELATIONS.includes(String(link.relation || '')))
    check(`${label}：关系类型都在 7 种白名单内`, badRelations.length === 0,
      links.map((link) => link.relation).join('/'))
    const emptyReason = links.filter((link) => String(link.reason || '').trim() === '')
    check(`${label}：每条线索都有理由`, emptyReason.length === 0, `empty=${emptyReason.length}`)
    return links
  }

  if (!hasModel) {
    // 无模型时洞察必须给出明确、可读的降级，而不是 500 或原始 i18n 键。
    const insight = await openSse('/insight', { templateId: 'review.track', scope: { kind: 'all' } })
    const insightDone = insight.events.find((event) => event.type === 'done') || null
    check('无模型洞察：SSE 正常收尾而非 500', insight.status === 200 && Boolean(insightDone), `status=${insight.status} frames=${insight.frames.join(',')}`)
    check('无模型洞察：done.code=no-model', Boolean(insightDone && insightDone.degraded === true && insightDone.code === 'no-model'),
      insightDone ? `degraded=${insightDone.degraded} code=${insightDone.code} reason=${insightDone.degradedReason || ''}` : 'no-done')
    check('无模型洞察：人话 detail 含下一步',
      Boolean(insightDone && /DSH|模型/.test(String(insightDone.detail || '')) && String(insightDone.detail || '').length >= 12),
      insightDone ? insightDone.detail : '')
    check('无模型洞察：标题键在 Client locale 内', Boolean(insightDone && insightDone.noticeKey === 'insight.noModel'),
      insightDone ? `noticeKey=${insightDone.noticeKey}` : '')

    const walk = await postJson('/walk', { startId: thoughtRef })
    const links = await checkWalk('本地漫步', walk)
    check('无模型漫步带「本地关联，未经模型」',
      Boolean(walk.json && walk.json.degraded === true && walk.json.degradedReason === 'no-model' && walk.json.degradedLabel === '本地关联，未经模型'),
      walk.json ? `degraded=${walk.json.degraded} reason=${walk.json.degradedReason || ''} label=${walk.json.degradedLabel || ''}` : '')
    check('无模型漫步给设置动作', Boolean(walk.json && walk.json.action === 'open-model-settings' && walk.json.code === 'no-model'),
      walk.json ? `action=${walk.json.action} code=${walk.json.code}` : '')
    check('无模型漫步全部来自本地规则', links.every((link) => link.source === 'local'),
      links.map((link) => link.source).join(','))
  } else {
    // 有模型：四个生成型分类各来一次，读完整条 SSE。
    const insights = []
    for (const category of INSIGHT_CATEGORIES) {
      bumpCall(`insight:${category}`)
      const result = await openSse('/insight', { category, scope: { kind: 'all' } })
      const open = result.events.find((event) => event.type === 'open') || null
      const citations = result.events.find((event) => event.type === 'citations') || null
      const done = result.events.find((event) => event.type === 'done') || null
      const textIndexes = result.frames.map((type, index) => (type === 'text' ? index : -1)).filter((index) => index >= 0)
      const citationsIndex = result.frames.indexOf('citations')
      const doneIndex = result.frames.lastIndexOf('done')
      const ordered = result.frames[0] === 'open' &&
        textIndexes.length >= 1 &&
        citationsIndex > textIndexes[textIndexes.length - 1] &&
        doneIndex === result.frames.length - 1 &&
        doneIndex > citationsIndex &&
        !result.frames.includes('error')
      check(`洞察 ${category}：SSE 帧序 open→text*→citations→done`, ordered, `frames=${result.frames.join(',')}`)
      check(`洞察 ${category}：open.mode=insight 且没降级`,
        Boolean(open && open.mode === 'insight' && open.category === category && open.degraded === false),
        open ? `mode=${open.mode} category=${open.category} degraded=${open.degraded} reason=${open.degradedReason || ''}` : 'no-open')
      check(`洞察 ${category}：正文非空`, result.text.trim() !== '', `chars=${result.text.length} firstByte=${result.firstByteMs}ms total=${result.totalMs}ms`)
      const refs = answerRefs(result.text)
      const badRefs = unresolvedRefs(refs, recordIndex)
      check(`洞察 ${category}：引用都能在 data.json 解析`, refs.length > 0 && badRefs.length === 0,
        refs.length === 0 ? '回答里没有 [bookId:recordId] 引用' : badRefs.length ? badRefs.join(',') : `${refs.length} 条引用全部命中`)
      check(`洞察 ${category}：citations 帧没有无效引用`,
        Boolean(citations && Array.isArray(citations.invalid) && citations.invalid.length === 0),
        citations ? `total=${citations.total} valid=${citations.valid} invalid=${(citations.invalid || []).join(',') || 'none'}` : 'no-citations')
      check(`洞察 ${category}：done 帧收尾`, Boolean(done && done.degraded === false), done ? `degraded=${done.degraded}` : 'no-done')
      check(`洞察 ${category}：预算与尝试次数可诊断`,
        Boolean(done && done.attempts >= 1 && done.budget >= 16_000 && typeof done.retried === 'boolean'),
        done ? `attempts=${done.attempts} budget=${done.budget} retried=${done.retried}` : 'no-done')
      console.log(`[live] ${category} model=${open ? open.model : ''} 引用=${refs.length} 输出=${result.text.length}字 总耗时=${result.totalMs}ms`)
      console.log(`[live] ${category} 样例：${redact(result.text).slice(0, 240).replace(/\n/g, ' / ')}`)
      insights.push({ category, result, open, citations, done, refs })
    }

    bumpCall('walk')
    const walk = await postJson('/walk', { startId: thoughtRef })
    const links = await checkWalk('模型漫步', walk)
    check('模型漫步没有降级', Boolean(walk.json && walk.json.degraded === false),
      walk.json ? `degraded=${walk.json.degraded} reason=${walk.json.degradedReason || ''} label=${walk.json.degradedLabel || ''}` : '')
    check('模型漫步 lastCall 可诊断',
      Boolean(walk.json && walk.json.route && walk.json.route.lastCall && walk.json.route.lastCall.phase === 'walk' &&
        walk.json.route.lastCall.attempts >= 1 && walk.json.route.lastCall.budget >= 8_000),
      walk.json && walk.json.route && walk.json.route.lastCall
        ? `phase=${walk.json.route.lastCall.phase} attempts=${walk.json.route.lastCall.attempts} budget=${walk.json.route.lastCall.budget}`
        : 'no-lastCall')
    const modelLinks = links.filter((link) => link.source === 'model')
    check('模型至少改写了一条关系与理由', modelLinks.length >= 1, `model=${modelLinks.length}/${links.length}`)
    console.log(`[live] walk model=${walk.json && walk.json.model ? walk.json.model.model : ''} links=${links.length} modelLinks=${modelLinks.length}`)
    for (const link of links) console.log(`[live] walk ${link.relation} | ${redact(link.reason).slice(0, 80)}`)

    // 3) insights.json：save → pin → delete，revision 递增 + 409 冲突。
    const review = insights.find((item) => item.category === 'review') || insights[0] || null
    const storeAnswer = review && review.result.text.trim() !== '' ? review.result.text : 'live-1.3.0 走查：模型未返回可用正文。'
    const storeRefs = review && review.refs.length > 0 ? [...new Set(review.refs)] : []
    const templateId = review && review.open && review.open.template ? review.open.template.id : 'review.track'
    const scope = review && review.open && review.open.scope ? review.open.scope : { kind: 'all', label: '全部记录' }
    const viewRes = await getJson('/insights')
    const revision0 = Number(viewRes.json && viewRes.json.revision) || 0
    const save = await postJson('/insights', {
      op: 'save',
      revision: revision0,
      payload: {
        title: 'live-1.3.0 走查',
        category: 'review',
        templateId,
        scope,
        answer: storeAnswer,
        citations: storeRefs,
        model: review && review.open ? { provider: review.open.provider, model: review.open.model } : null,
        degraded: false,
      },
    })
    const savedId = save.json && save.json.insight ? save.json.insight.id : ''
    check('POST /insights save 成功且 revision +1',
      save.status === 200 && save.json && save.json.ok === true && save.json.revision === revision0 + 1 && /^ins_[A-Za-z0-9_-]{3,80}$/.test(savedId),
      `status=${save.status} revision=${save.json ? save.json.revision : ''} id=${savedId}`)
    check('insights.json 独立落盘', fs.existsSync(path.join(tempDir, 'insights.json')),
      path.join(tempDir, 'insights.json'))
    const staleSave = await postJson('/insights', {
      op: 'save',
      revision: revision0,
      payload: { title: 'stale', category: 'review', templateId, scope, answer: storeAnswer, citations: storeRefs },
    })
    check('旧 revision 再 save 返回 409 CONFLICT',
      staleSave.status === 409 && staleSave.json && staleSave.json.code === 'CONFLICT',
      `status=${staleSave.status} code=${staleSave.json ? staleSave.json.code : ''} error=${staleSave.json ? staleSave.json.error : ''}`)
    const afterConflict = await getJson('/insights')
    check('409 冲突没有改动 revision',
      Number(afterConflict.json && afterConflict.json.revision) === revision0 + 1,
      `revision=${afterConflict.json ? afterConflict.json.revision : ''}`)
    const pin = await postJson('/insights', { op: 'pin', revision: revision0 + 1, payload: { id: savedId, pinned: true } })
    check('POST /insights pin 成功且 revision +1',
      pin.status === 200 && pin.json && pin.json.ok === true && pin.json.revision === revision0 + 2 && pin.json.insight && pin.json.insight.pinned === true,
      `status=${pin.status} revision=${pin.json ? pin.json.revision : ''} pinned=${pin.json && pin.json.insight ? pin.json.insight.pinned : ''}`)
    const staleDelete = await postJson('/insights', { op: 'delete', revision: revision0 + 1, payload: { id: savedId } })
    check('旧 revision 再 delete 返回 409 CONFLICT',
      staleDelete.status === 409 && staleDelete.json && staleDelete.json.code === 'CONFLICT',
      `status=${staleDelete.status} code=${staleDelete.json ? staleDelete.json.code : ''}`)
    const removed = await postJson('/insights', { op: 'delete', revision: revision0 + 2, payload: { id: savedId } })
    check('POST /insights delete 成功且回到空列表',
      removed.status === 200 && removed.json && removed.json.ok === true && removed.json.revision === revision0 + 3 &&
        Array.isArray(removed.json.insights) && removed.json.insights.length === 0,
      `status=${removed.status} revision=${removed.json ? removed.json.revision : ''} total=${removed.json && Array.isArray(removed.json.insights) ? removed.json.insights.length : ''}`)
    const finalView = await getJson('/insights')
    check('删除后 GET /insights 归零且 revision 不回退',
      finalView.status === 200 && finalView.json && finalView.json.total === 0 && finalView.json.revision === revision0 + 3,
      `revision=${finalView.json ? finalView.json.revision : ''} total=${finalView.json ? finalView.json.total : ''}`)
    const stored = JSON.parse(fs.readFileSync(path.join(tempDir, 'insights.json'), 'utf8'))
    check('insights.json schemaVersion=1 且 revision 为最终值',
      stored.schemaVersion === 1 && stored.revision === revision0 + 3 && Array.isArray(stored.insights) && stored.insights.length === 0,
      `schemaVersion=${stored.schemaVersion} revision=${stored.revision} insights=${Array.isArray(stored.insights) ? stored.insights.length : ''}`)
  }

  // 4) data.json 没被宿主写过：真实目录与临时副本都要前后一致。
  const realHashAfter = sha256(realDataPath)
  const tempHashAfter = sha256(tempDataPath)
  check('真实 data.json sha256 前后一致', realHashBefore === realHashAfter, `${realHashBefore.slice(0, 12)}… → ${realHashAfter.slice(0, 12)}…`)
  check('临时 data.json sha256 前后一致（宿主没有脏写）', tempHashBefore === tempHashAfter, `${tempHashBefore.slice(0, 12)}… → ${tempHashAfter.slice(0, 12)}…`)

  if (!hasModel) {
    console.log('[live-1.3.0] SKIP 模型部分未跑：环境变量 QUANR_AI_API_KEY 为空（或宿主没有可用模型）')
    console.log('[live-1.3.0] 已跑：真宿主、真路由、模板目录、无模型漫步降级、data.json 哈希。')
    console.log('[live-1.3.0] 未跑：四类洞察的真实模型输出、引用解析、模型漫步、insights save/pin/delete。')
    console.log('[live-1.3.0] 在注入了 Key 的终端里重跑：')
    console.log("  PowerShell:  $env:QUANR_AI_API_KEY='<你的 key>'; node scripts/live-1.3.0.cjs")
    console.log('  bash:        QUANR_AI_API_KEY=... node scripts/live-1.3.0.cjs')
    console.log(`[live-1.3.0] 计划：${BASE} / ${MODEL}，最多 ${MAX_CALLS} 次真实调用（4 次洞察 + 1 次漫步）。`)
  }

  const failed = results.filter((item) => !item.ok)
  const summary = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    model: MODEL,
    hasModel,
    calls: callCount,
    checks: results,
    samples: {},
    tempHome,
  }
  if (process.env.LIVE_OUT) fs.writeFileSync(process.env.LIVE_OUT, JSON.stringify(summary, null, 2))
  console.log(`[live-1.3.0] pass=${results.length - failed.length} fail=${failed.length} calls=${callCount}`)
  if (failed.length > 0) process.exitCode = 1
}

main()
  .catch((error) => {
    console.error(`FAIL ${redact(error && error.message ? error.message : error)}`)
    process.exitCode = 1
  })
  .finally(() => {
    if (server) server.close()
    if (process.env.KEEP === '1') console.log(`[live-1.3.0] 保留临时目录 ${tempHome}`)
    else fs.rmSync(tempHome, { recursive: true, force: true })
  })