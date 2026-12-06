/**
 * dsh-ops-kit — a small server operations kit for DeepSeek Harness.
 *
 * Design notes
 * - Zero dependencies: it shells out to the system `ssh` client, so it works on
 *   any host where you can already ssh by key (BatchMode; no password prompts).
 * - Host inventory lives in `$DSH_HOME/ops-kit/hosts.json` (default
 *   `~/.dsh/ops-kit/hosts.json`), never in the profile.
 * - Read-only checks are free; state-changing actions (service restart, docker
 *   restart) require an explicit `confirm: true`, and a short denylist guards
 *   the free-form `ops_run` tool.
 *
 * @module dsh-ops-kit
 */

import { execFile, spawn } from 'node:child_process'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { chmod } from 'node:fs/promises'

const run = promisify(execFile)

export const name = 'dsh-ops-kit'
export const inject = ['tools', 'webServer']

const MAX_OUTPUT = 8_000
/** Password-auth sessions have no ssh maxBuffer; cap what we keep. */
const PASSWORD_OUTPUT_LIMIT = 2 * 1024 * 1024

/** Host context, set in apply; used for the optional AI diagnosis. */
let hostCtx = null


/** Best-effort loads: surface the reason instead of swallowing it silently. */
function softFail(where, error) {
  const message = error && error.message ? error.message : String(error || '')
  if (!message || /ENOENT|no such file/i.test(message)) return
  console.warn('[dsh-ops-kit]', where + ':', message)
}

function kitDir() {
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'ops-kit')
}

function hostsFile() {
  return join(kitDir(), 'hosts.json')
}

function historyFile() {
  return join(kitDir(), 'history.json')
}

function secretsFile() {
  return join(kitDir(), 'secrets.json')
}

/**
 * SSH passwords live in the system keychain (macOS `security`, Linux
 * `secret-tool`). Only when neither exists do we fall back to a 0600 file —
 * and that file is base64, i.e. obfuscation, not encryption. The panel says so.
 */
const KEYCHAIN_SERVICE = 'dsh-ops-kit'

async function keychainGet(name) {
  if (process.platform === 'darwin') {
    const { stdout } = await run('security', ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', String(name), '-w'], { timeout: 10_000 })
    return String(stdout).replace(/\n$/, '')
  }
  if (process.platform === 'linux') {
    const { stdout } = await run('secret-tool', ['lookup', 'service', KEYCHAIN_SERVICE, 'account', String(name)], { timeout: 10_000 })
    return String(stdout).replace(/\n$/, '')
  }
  throw new Error('no system keychain on this platform')
}

async function keychainSet(name, password) {
  if (process.platform === 'darwin') {
    await run('security', ['add-generic-password', '-U', '-s', KEYCHAIN_SERVICE, '-a', String(name), '-w', String(password)], { timeout: 10_000 })
    return
  }
  if (process.platform === 'linux') {
    await new Promise((resolve, reject) => {
      const child = spawn('secret-tool', ['store', '--label', 'dsh-ops-kit ' + name, 'service', KEYCHAIN_SERVICE, 'account', String(name)])
      child.on('error', reject)
      child.on('close', (code) => { if (code === 0) resolve(); else reject(new Error('secret-tool exit ' + code)) })
      child.stdin.end(String(password))
    })
    return
  }
  throw new Error('no system keychain on this platform')
}

async function keychainDelete(name) {
  if (process.platform === 'darwin') {
    await run('security', ['delete-generic-password', '-s', KEYCHAIN_SERVICE, '-a', String(name)], { timeout: 10_000 })
    return
  }
  if (process.platform === 'linux') {
    await run('secret-tool', ['clear', 'service', KEYCHAIN_SERVICE, 'account', String(name)], { timeout: 10_000 })
    return
  }
}

/** Legacy 0600 file; only consulted when the keychain has nothing. */
async function loadSecrets() {
  try {
    const data = JSON.parse(await readFile(secretsFile(), 'utf8'))
    return data && typeof data === 'object' ? data : {}
  } catch (error) {
    softFail('loadSecrets', error)
    return {}
  }
}

/** Password for one host: keychain first, 0600 file as the fallback. */
async function readPassword(name) {
  try {
    const value = await keychainGet(name)
    if (value) return value
  } catch { /* no keychain entry or no keychain tool */ }
  const all = await loadSecrets()
  const secret = all[name]
  return secret && secret.password ? Buffer.from(secret.password, 'base64').toString('utf8') : ''
}

async function hasPassword(name) {
  return Boolean(await readPassword(name))
}

async function saveSecret(name, password) {
  const all = await loadSecrets()
  const label = String(name)
  if (password) {
    let inKeychain = false
    try { await keychainSet(label, String(password)); inKeychain = true } catch { inKeychain = false }
    if (inKeychain) delete all[label]
    else all[label] = { password: Buffer.from(String(password), 'utf8').toString('base64'), enc: 'base64', at: new Date().toISOString() }
  } else {
    delete all[label]
    try { await keychainDelete(label) } catch { /* nothing stored */ }
  }
  await mkdir(kitDir(), { recursive: true })
  await writeFile(secretsFile(), JSON.stringify(all, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  try { await chmod(secretsFile(), 0o600) } catch { /* best effort */ }
  return all
}

const HISTORY_LIMIT = 100

async function loadHistory() {
  try {
    const raw = await readFile(historyFile(), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data.entries) ? data.entries : []
  } catch (error) {
    softFail('loadHistory', error)
    return []
  }
}

async function appendHistory(entries) {
  const all = [...entries, ...(await loadHistory())].slice(0, HISTORY_LIMIT)
  await mkdir(kitDir(), { recursive: true })
  await writeFile(historyFile(), JSON.stringify({ entries: all }, null, 2) + '\n', 'utf8')
  return all
}

async function loadHosts() {
  try {
    const raw = await readFile(hostsFile(), 'utf8')
    const data = JSON.parse(raw)
    return { hosts: Array.isArray(data.hosts) ? data.hosts : [], defaultHost: data.defaultHost }
  } catch (error) {
    softFail('loadHosts', error)
    return { hosts: [], defaultHost: undefined }
  }
}

async function saveHosts(data) {
  await mkdir(dirname(hostsFile()), { recursive: true })
  await writeFile(hostsFile(), JSON.stringify(data, null, 2) + '\n', 'utf8')
}

function pickHost(data, wanted) {
  const name = (wanted ?? data.defaultHost ?? '').trim()
  const list = data.hosts
  if (list.length === 0) {
    throw new Error('no hosts configured: call ops_hosts with action="add" first')
  }
  if (!name) {
    if (list.length === 1) return list[0]
    throw new Error(`host is required; configured hosts: ${list.map(h => h.name).join(', ')}`)
  }
  const found = list.find(h => h.name === name || h.host === name)
  if (!found) throw new Error(`unknown host "${name}"; configured: ${list.map(h => h.name).join(', ')}`)
  return found
}

function target(cfg) {
  return `${cfg.user ? `${cfg.user}@` : ''}${cfg.host}`
}

let ssh2Module
/**
 * Resolve ssh2 from the profile, not from this package: a locally linked bundle
 * lives in the workspace, while profile dependencies (ssh2 among them) are
 * installed next to the profile's own node_modules.
 */
function loadSsh2() {
  if (ssh2Module !== undefined) return ssh2Module
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const bases = [
    process.env.DSH_PROFILE_DIR ? join(process.env.DSH_PROFILE_DIR, 'package.json') : null,
    join(home, 'profiles', process.env.DSH_PROFILE || 'desktop', 'package.json'),
    import.meta.url,
  ].filter(Boolean)
  ssh2Module = null
  for (const base of bases) {
    try {
      ssh2Module = createRequire(base)('ssh2')
      break
    } catch { /* try next base */ }
  }
  return ssh2Module
}

/** One password-authenticated command over SSH (no system ssh, no key needed). */
function sshPassword(cfg, password, command, timeoutMs = 20_000) {
  const ssh2 = loadSsh2()
  if (!ssh2) {
    return Promise.resolve({ ok: false, code: 127, stdout: '', stderr: 'ssh2 is not installed in this profile; add it or use key authentication' })
  }
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { conn.end() } catch { /* ignore */ }
      resolve(result)
    }
    const conn = new ssh2.Client()
    const timer = setTimeout(() => done({ ok: false, code: 124, stdout, stderr: stderr + '\n(connect or command timed out)' }), timeoutMs)
    timer.unref?.()
    conn.on('ready', () => {
      conn.exec(command, (error, stream) => {
        if (error) return done({ ok: false, code: 1, stdout, stderr: String(error.message || error) })
        stream.on('data', (chunk) => { if (stdout.length < PASSWORD_OUTPUT_LIMIT) stdout += chunk.toString('utf8') })
        stream.stderr.on('data', (chunk) => { if (stderr.length < PASSWORD_OUTPUT_LIMIT) stderr += chunk.toString('utf8') })
        stream.on('close', (code) => done({ ok: code === 0, code: code ?? 1, stdout, stderr }))
      })
    })
    conn.on('error', (error) => done({ ok: false, code: 255, stdout, stderr: String(error.message || error) }))
    try {
      conn.connect({
        host: cfg.host,
        port: Number(cfg.port || 22),
        username: cfg.user || process.env.USER,
        password,
        readyTimeout: Math.min(timeoutMs, 15_000),
        keepaliveInterval: 15_000,
        keepaliveCountMax: 3,
        tryKeyboard: false,
      })
    } catch (error) {
      done({ ok: false, code: 255, stdout, stderr: String(error.message || error) })
    }
  })
}

async function ssh(cfg, command, timeoutMs = 20_000) {
  const password = await readPassword(cfg.name)
  if (password) return sshPassword(cfg, password, command, timeoutMs)
  const args = [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=8',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ServerAliveInterval=15',
    '-o', 'ServerAliveCountMax=3',
  ]
  if (cfg.port) args.push('-p', String(cfg.port))
  if (cfg.key) args.push('-i', cfg.key)
  args.push(target(cfg), command)
  try {
    const { stdout, stderr } = await run('ssh', args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 })
    return { ok: true, code: 0, stdout, stderr }
  } catch (error) {
    if (error && (error.killed || error.signal === 'SIGTERM')) {
      return { ok: false, code: 124, stdout: error.stdout ?? '', stderr: `命令超时（${Math.round(timeoutMs / 1000)}s）` }
    }
    return {
      ok: false,
      code: typeof error.code === 'number' ? error.code : 1,
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? error.message ?? String(error),
    }
  }
}

function clip(text, limit = MAX_OUTPUT) {
  const value = String(text ?? '')
  return value.length > limit ? `${value.slice(0, limit)}\n… (${value.length - limit} 字符已省略)` : value
}

function cleanStderr(text) {
  const lines = String(text ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  return lines.filter(line => !line.startsWith('**') && !/post-quantum/i.test(line)).join('\n')
}

/** One actionable next step for the most common ssh failures. */
function hintFor(stderr, cfg) {
  const text = String(stderr ?? '')
  const addr = `${cfg?.user ? `${cfg.user}@` : ''}${cfg?.host ?? ''}`
  if (/Permission denied|publickey/i.test(text)) {
    return `目标机还没装你的公钥。先执行一次：ssh-copy-id -i ~/.ssh/id_ed25519.pub ${addr}`
  }
  if (/Could not resolve hostname/i.test(text)) return '主机名解析失败，检查 ops_hosts 里的地址。'
  if (/timed out/i.test(text)) return '连接超时：检查网络、防火墙和端口是否放行。'
  if (/Connection refused/i.test(text)) return '端口拒绝：目标机没开 SSH，或端口不对。'
  if (/超时|timed out|timeout/i.test(text)) return '命令超时：减少读取行数，或稍后重试。'
  return ''
}

function summary(result, cfg) {
  const stderr = cleanStderr(result.stderr)
  const hint = result.ok ? '' : hintFor(stderr, cfg)
  return {
    ok: result.ok,
    code: result.code,
    stdout: clip(result.stdout),
    stderr: clip(stderr),
    ...(hint ? { hint } : {}),
  }
}

const STATUS_COMMAND = [
  'echo "## uptime"; uptime',
  'echo "## memory"; (free -h 2>/dev/null || vm_stat 2>/dev/null | head -5)',
  'echo "## disk"; df -h / 2>/dev/null | tail -1',
  'echo "## failed-units"; (systemctl --failed --no-legend 2>/dev/null || echo "systemd not available")',
  'echo "## docker"; (docker ps --format "{{.Names}}\\t{{.Status}}" 2>/dev/null || echo "docker not available")',
].join('; ')

function runStatus(cfg) {
  return ssh(cfg, Array.isArray(STATUS_COMMAND) ? STATUS_COMMAND.join('\n') : STATUS_COMMAND, 25_000)
}

function statusOf(cfg) {
  return ssh(cfg, STATUS_COMMAND, 25_000)
}

function firstLines(text, count = 2) {
  return String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean).slice(0, count).join(' · ')
}

/** Check every configured host in parallel and record one history entry per host. */
async function statusAll() {
  if (!(await acquireLock('.status-pass.lock', 3 * 60_000))) {
    return { at: new Date().toISOString(), skipped: true, elapsedMs: 0, results: [] }
  }
  try {
  const data = await loadHosts()
  if (data.hosts.length === 0) throw new Error('no hosts configured: ask the agent to call ops_hosts with action="add", or add one in the panel')
  const started = Date.now()
  const results = await Promise.all(data.hosts.map(async (cfg) => {
    const t0 = Date.now()
    const result = await statusOf(cfg)
    return {
      host: cfg.name,
      address: target(cfg),
      ok: result.ok,
      code: result.code,
      elapsedMs: Date.now() - t0,
      output: clip(result.stdout, 4_000),
      error: cleanStderr(clip(result.stderr, 1_000)),
      hint: result.ok ? '' : hintFor(cleanStderr(result.stderr), cfg),
    }
  }))
  const at = new Date().toISOString()
  await appendHistory(results.map(row => ({
    at,
    host: row.host,
    ok: row.ok,
    code: row.code,
    elapsedMs: row.elapsedMs,
    summary: row.ok ? firstLines(row.output) : clip(row.error, 200),
  })))
  return { at, elapsedMs: Date.now() - started, results }
  } finally {
    await releaseLock('.status-pass.lock')
  }
}

/**
 * Commands that can destroy data or take the server down. Every one of these
 * needs an explicit `confirm: true` — the panel shows the reasons first, the
 * tools tell the model to re-run with confirm.
 */
const RISK_RULES = [
  { id: 'rm-recursive', rx: /(^|[\s;|&])rm\s+(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\b/, why: '递归删除（rm -r / rm -rf），会连同目录内容一起删掉' },
  { id: 'rm-root', rx: /(^|[\s;|&])rm\s+[^;|&]*\s(\/+|\/\*|~|\$HOME)(\s|;|$)/, why: '删除根目录、通配符或家目录' },
  { id: 'dd-device', rx: /(^|[\s;|&])dd\b[^;|&]*\bof=\/dev\//, why: 'dd 直接写块设备，会覆盖磁盘数据' },
  { id: 'mkfs', rx: /(^|[\s;|&])(mkfs(\.[a-z0-9]+)?|wipefs|fdisk|parted|sfdisk)\b/, why: '格式化、分区或擦除磁盘' },
  { id: 'shutdown', rx: /(^|[\s;|&])(shutdown|reboot|halt|poweroff)\b/, why: '关机或重启服务器' },
  { id: 'systemctl-power', rx: /systemctl\s+(poweroff|reboot|halt|kexec)\b/, why: 'systemctl 关机或重启' },
  { id: 'init0', rx: /(^|[\s;|&])init\s+0(\s|$)/, why: 'init 0 会让服务器关机' },
  { id: 'fork-bomb', rx: /:\(\)\s*\{\s*:\|:&\s*\}\s*;\s*:/, why: 'fork 炸弹，会耗尽系统进程' },
  { id: 'crontab-flush', rx: /crontab\s+-r\b/, why: '清空当前用户的全部定时任务' },
  { id: 'chmod-zero', rx: /chmod\s+(-R\s+)?(0{3,4}|a=)(\s|\/)/, why: '把文件权限改成 000，可能锁死服务' },
  { id: 'find-delete', rx: /find\s+\/[^;|&]*\s-delete\b/, why: '从根目录 find 并删除文件' },
  { id: 'overwrite-system', rx: /(^|[\s;|&])>\s*\/(etc|boot|dev|var\/lib)\//, why: '用重定向覆盖系统目录里的文件' },
  { id: 'truncate-zero', rx: /truncate\s+-s\s*0\b/, why: '把文件截断成 0 字节' },
  { id: 'drop-db', rx: /(drop\s+database|drop\s+table|truncate\s+table)/i, why: '删除数据库或表' },
  { id: 'docker-prune', rx: /docker\s+(system|volume|image|container)\s+prune/, why: '批量清理 Docker 数据（镜像、卷、容器）' },
  { id: 'kill-init', rx: /kill\s+-9\s+1(\s|$)/, why: '杀 init 进程，等于停机' },
  { id: 'git-clean', rx: /git\s+clean\s+-[a-z]*f/, why: 'git clean 会删掉未跟踪文件' },
]

/** @returns {{dangerous: boolean, reasons: string[]}} */
function classifyCommand(command) {
  const text = String(command ?? '')
  const reasons = []
  for (const rule of RISK_RULES) {
    if (rule.rx.test(text)) reasons.push(rule.why)
  }
  return { dangerous: reasons.length > 0, reasons: [...new Set(reasons)] }
}

function looksDangerous(command) {
  return classifyCommand(command).dangerous
}

/** Unit names are user input; keep them to what systemd actually accepts. */
const UNIT_NAME = /^[A-Za-z0-9@._:-]{1,120}$/

function safeUnit(name) {
  const value = String(name ?? '').trim()
  if (!value) throw new Error('service is required')
  if (!UNIT_NAME.test(value)) throw new Error('service 名称不合法：只允许字母、数字和 @ . _ : -')
  return value
}

function asTool(def) {
  return {
    name: def.name,
    description: def.description,
    parameters: {
      type: 'object',
      properties: def.parameters ?? {},
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    execute: def.execute,
  }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/** Read a small JSON body from a Node request. */
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) { resolve(null); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')) } catch { resolve({}) }
    })
    req.on('error', () => resolve({}))
  })
}

/* ---------- background jobs: backup / restore / cleanup / deploy ---------- */

const jobs = new Map()
const JOB_TTL = 60 * 60_000
let jobSeq = 0

function jobSnapshot(job) {
  return {
    id: job.id,
    kind: job.kind,
    label: job.label,
    host: job.host,
    status: job.status,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt ?? null,
    error: job.error,
    output: clip(job.output || '', 2_000),
    ...(job.status === 'done' ? { result: job.result } : {}),
  }
}

/** Run fn in the background; the panel polls GET /ops-kit/api/job?id=… */
function startJob(meta, fn) {
  const id = `j${++jobSeq}-${Date.now().toString(36)}`
  const job = {
    id,
    kind: meta.kind || 'task',
    label: meta.label || '',
    host: meta.host || '',
    status: 'running',
    startedAt: new Date().toISOString(),
    output: '',
    error: '',
    result: null,
  }
  jobs.set(id, job)
  Promise.resolve()
    .then(fn)
    .then((result) => {
      job.status = 'done'
      job.result = result
      job.output = typeof result === 'string' ? result : JSON.stringify(result ?? {}, null, 2)
    })
    .catch((error) => {
      job.status = 'failed'
      job.error = String(error?.message || error)
    })
    .finally(() => {
      job.finishedAt = new Date().toISOString()
      const cutoff = Date.now() - JOB_TTL
      for (const [key, value] of jobs) {
        if (Date.parse(value.startedAt) < cutoff) jobs.delete(key)
      }
    })
  return job
}

/**
 * The panel's JSON API: Node request/response handlers registered on the web
 * server. Authentication reuses the same trust gate as DSH's own routes.
 */
function createApiHandler({ connection } = {}) {
  return async function apiHandler(req, res) {
    const method = String(req.method || 'GET').toUpperCase()

    if (connection && typeof connection.requestRejection === 'function') {
      let rejection
      try { rejection = await connection.requestRejection(req) } catch { rejection = 403 }
      if (rejection === 401 || rejection === 403) {
        sendJson(res, rejection, { error: 'unauthorized' })
        return
      }
    }

    const url = new URL(String(req.url || '/'), 'http://127.0.0.1')
    const route = url.pathname.replace(/^\/ops-kit\/api\/?/, '').replace(/\/$/, '')

    // This API can run commands on your servers, so reject anything that did not
    // come from the panel itself: foreign Origin, cross-site fetch, or a body
    // that is not JSON (a text/plain POST is a classic CSRF bypass because it
    // skips the browser preflight).
    const selfHost = String(req.headers.host || '')
    const origin = String(req.headers.origin || '')
    if (origin) {
      let sameOrigin = false
      try { sameOrigin = new URL(origin).host === selfHost } catch { sameOrigin = false }
      if (!sameOrigin) { sendJson(res, 403, { error: 'cross-origin request rejected' }); return }
    }
    if (String(req.headers['sec-fetch-site'] || '') === 'cross-site') {
      sendJson(res, 403, { error: 'cross-site request rejected' })
      return
    }
    if (method !== 'GET') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase()
      if (!contentType.startsWith('application/json')) {
        sendJson(res, 415, { error: 'content-type must be application/json' })
        return
      }
    }

    try {
      if (route === 'hosts' && method === 'GET') {
        const data = await loadHosts()
        sendJson(res, 200, { hosts: data.hosts, defaultHost: data.defaultHost ?? null, file: hostsFile() })
        return
      }

      if (route === 'hosts' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const data = await loadHosts()
        if (body.action === 'update') {
          const host = data.hosts.find(h => h.name === body.name)
          if (!host) { sendJson(res, 404, { error: 'unknown host' }); return }
          if (body.host) host.host = String(body.host)
          if (body.user) host.user = String(body.user)
          if (body.port) host.port = Number(body.port)
          if (body.alias !== undefined) host.alias = body.alias ? String(body.alias) : null
          if (body.key !== undefined) host.key = body.key ? String(body.key) : null
          await saveHosts(data)
          if (body.password) await saveSecret(host.name, body.password)
          sendJson(res, 200, { updated: host, hosts: data.hosts })
          return
        }
        if (body.action === 'remove') {
          const before = data.hosts.length
          data.hosts = data.hosts.filter(h => h.name !== body.name)
          if (data.defaultHost === body.name) data.defaultHost = data.hosts[0]?.name ?? null
          await saveHosts(data)
          await saveSecret(body.name, null)
          sendJson(res, 200, { removed: before - data.hosts.length, hosts: data.hosts, defaultHost: data.defaultHost ?? null })
          return
        }
        if (!body.name || !body.host) {
          sendJson(res, 400, { error: 'name and host are required' })
          return
        }
        const row = {
          name: String(body.name),
          host: String(body.host),
          user: body.user ? String(body.user) : process.env.USER ?? null,
          port: Number(body.port ?? 22),
          key: body.key ? String(body.key) : null,
          sudo: body.sudo === true,
        }
        data.hosts = data.hosts.filter(h => h.name !== row.name)
        data.hosts.push(row)
        if (body.defaultHost === true || !data.defaultHost) data.defaultHost = row.name
        await saveHosts(data)
        if (body.password) await saveSecret(row.name, body.password)
        const probe = await ssh(row, 'echo ok', 12_000)
        sendJson(res, 200, {
          added: row,
          hosts: data.hosts,
          defaultHost: data.defaultHost ?? null,
          passwordStored: Boolean(body.password),
          tested: { ok: probe.ok, code: probe.code, error: probe.ok ? '' : cleanStderr(probe.stderr) },
        })
        return
      }

      if (route === 'status' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const started = Date.now()
        const result = await statusOf(cfg)
        sendJson(res, 200, {
          host: cfg.name,
          address: target(cfg),
          ok: result.ok,
          code: result.code,
          elapsedMs: Date.now() - started,
          output: clip(result.stdout, MAX_OUTPUT),
          error: cleanStderr(clip(result.stderr, 2_000)),
          hint: result.ok ? '' : hintFor(cleanStderr(result.stderr), cfg),
        })
        return
      }

      if (route === 'status-all' && method === 'GET') {
        sendJson(res, 200, await statusAll())
        return
      }

      if (route === 'history' && method === 'GET') {
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 20) || 20, HISTORY_LIMIT)
        sendJson(res, 200, { entries: (await loadHistory()).slice(0, limit) })
        return
      }

      if (route === 'alerts' && method === 'GET') {
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 20) || 20, ALERT_LIMIT)
        sendJson(res, 200, { entries: (await loadAlerts()).slice(0, limit) })
        return
      }

      if (route === 'config') {
        if (method === 'GET') {
          const state = await loadState()
          sendJson(res, 200, { config: await loadConfig(), lastRunAt: state.lastRunAt ? new Date(state.lastRunAt).toISOString() : null })
          return
        }
        if (method === 'POST') {
          const body = (await readBody(req)) || {}
          const patch = {}
          if (typeof body.enabled === 'boolean') patch.enabled = body.enabled
          if (typeof body.intervalMinutes === 'number') patch.intervalMinutes = Math.max(1, Math.min(Math.round(body.intervalMinutes), 1440))
          if (typeof body.diskWarnPercent === 'number') patch.diskWarnPercent = Math.max(50, Math.min(Math.round(body.diskWarnPercent), 99))
          if (typeof body.metricsMinutes === 'number') patch.metricsMinutes = Math.max(1, Math.min(Math.round(body.metricsMinutes), 60))
          if (body.uiMode === 'simple' || body.uiMode === 'pro') patch.uiMode = body.uiMode
          if (typeof body.logKeepDays === 'number') patch.logKeepDays = Math.max(1, Math.min(Math.round(body.logKeepDays), 90))
          if (typeof body.logJournalMb === 'number') patch.logJournalMb = Math.max(50, Math.min(Math.round(body.logJournalMb), 4096))
          if (typeof body.logAutoEnabled === 'boolean') patch.logAutoEnabled = body.logAutoEnabled
          if (typeof body.logAutoHour === 'number') patch.logAutoHour = Math.max(0, Math.min(Math.round(body.logAutoHour), 23))
          if (typeof body.logAutoMinute === 'number') patch.logAutoMinute = Math.max(0, Math.min(Math.round(body.logAutoMinute), 59))
          if (typeof body.logAutoMinDisk === 'number') patch.logAutoMinDisk = Math.max(50, Math.min(Math.round(body.logAutoMinDisk), 99))
          if (typeof body.logGrowAlertMb === 'number') patch.logGrowAlertMb = Math.max(50, Math.min(Math.round(body.logGrowAlertMb), 10240))
          if (typeof body.aiEnabled === 'boolean') patch.aiEnabled = body.aiEnabled
          if (typeof body.aiProvider === 'string') patch.aiProvider = body.aiProvider.slice(0, 80)
          if (typeof body.aiModel === 'string') patch.aiModel = body.aiModel.slice(0, 120)
          if (Array.isArray(body.quickCommands)) {
            patch.quickCommands = body.quickCommands
              .map(item => String(item ?? '').trim())
              .filter(Boolean)
              .slice(0, 12)
              .map(item => item.slice(0, 160))
          }
          if (typeof body.timeoutSec === 'number') patch.timeoutSec = Math.max(5, Math.min(Math.round(body.timeoutSec), 300))
          if (typeof body.scanSec === 'number') patch.scanSec = Math.max(10, Math.min(Math.round(body.scanSec), 600))
          if (typeof body.actionSec === 'number') patch.actionSec = Math.max(10, Math.min(Math.round(body.actionSec), 600))
          sendJson(res, 200, { config: Object.keys(patch).length ? await saveConfig(patch) : await loadConfig() })
          return
        }
      }

      if (route === 'run' && method === 'POST') {
        sendJson(res, 200, await runScheduledPass(true))
        return
      }

      if (route === 'exec' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const command = String(body.command ?? '').trim()
        if (!command) { sendJson(res, 400, { error: 'command is required' }); return }
        const risk = classifyCommand(command)
        if (risk.dangerous && body.confirm !== true) {
          sendJson(res, 200, { needsConfirm: true, command, reasons: risk.reasons })
          return
        }
        if (risk.dangerous) {
          await appendAudit({ host: Array.isArray(body.hosts) ? body.hosts.join(',') : 'all', action: '执行命令', detail: command.slice(0, 200) })
        }
        sendJson(res, 200, await batchRun(command, Array.isArray(body.hosts) ? body.hosts : undefined))
        return
      }

      if (route === 'units' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await listUnits(cfg))
        return
      }

      if (route === 'containers' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await listContainers(cfg))
        return
      }

      if (route === 'service' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const action = String(body.action ?? 'status')
        if (['start', 'stop', 'restart'].includes(action) && body.confirm !== true) {
          sendJson(res, 400, { error: 'changing a service needs confirm=true' })
          return
        }
        const cfg = pickHost(await loadHosts(), body.host)
        const result = await audited(cfg, `服务 ${action}`, String(body.service ?? ''), () => hostAction('service', cfg, String(body.service ?? ''), action))
        sendJson(res, 200, result)
        return
      }

      if (route === 'docker' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const action = String(body.action ?? 'logs')
        if (action === 'restart' && body.confirm !== true) {
          sendJson(res, 400, { error: 'restarting a container needs confirm=true' })
          return
        }
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await hostAction('docker', cfg, String(body.container ?? ''), action))
        return
      }

      if (route === 'metrics' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const hours = Math.min(Math.max(Number(url.searchParams.get('hours') ?? 6) || 6, 1), 24 * 30)
        const rows = await loadMetrics(cfg.name, Date.now() - hours * 3_600_000)
        sendJson(res, 200, { host: cfg.name, hours, samples: rows })
        return
      }

      if (route === 'inventory' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const cached = await loadInventory(cfg.name)
        if (cached) { sendJson(res, 200, cached); return }
        sendJson(res, 200, await discover(cfg))
        return
      }

      if (route === 'aliases' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, { host: cfg.name, aliases: await loadAliases(cfg.name) })
        return
      }

      if (route === 'aliases' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const key = String(body.key ?? '').trim()
        if (!key) { sendJson(res, 400, { error: 'key is required' }); return }
        const aliases = { ...(await loadAliases(cfg.name)) }
        const value = String(body.alias ?? '').trim().slice(0, 40)
        if (value) aliases[key] = value
        else delete aliases[key]
        await saveAliases(cfg.name, aliases)
        sendJson(res, 200, { host: cfg.name, aliases })
        return
      }

      if (route === 'discover' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await discover(cfg))
        return
      }

      if (route === 'app' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const kind = String(body.kind ?? '')
        if (!['service', 'docker', 'java'].includes(kind)) { sendJson(res, 400, { error: 'unsupported app kind' }); return }
        const action = String(body.action ?? 'logs')
        if (action !== 'logs' && body.confirm !== true) { sendJson(res, 400, { error: 'changing an app needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        if (kind === 'java') {
          if (action !== 'logs') { sendJson(res, 400, { error: 'a java process only supports logs' }); return }
          const pid = Number(String(body.name ?? '').replace(/[^0-9]/g, ''))
          sendJson(res, 200, await tailProcessLog(cfg, pid, Number(body.lines) || 200))
          return
        }
        sendJson(res, 200, await hostAction(kind, cfg, String(body.name ?? ''), action))
        return
      }

      if (route === 'cleanup' && method === 'POST') {
        const body = (await readBody(req)) || {}
        if (body.confirm !== true) { sendJson(res, 400, { error: 'cleanup needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        const detail = Array.isArray(body.paths) && body.paths.length
          ? `${body.paths.length} 个选中文件${body.includeJournal === false ? '' : ' + journal'}`
          : 'journal 保留 200MB；删除 7 天前的轮转日志'
        const job = startJob({ kind: 'cleanup', label: '清理旧日志', host: cfg.name }, () =>
          audited(cfg, '清理旧日志', detail, () => cleanupDisk(cfg, body)))
        sendJson(res, 200, { job: jobSnapshot(job) })
        return
      }

      if (route === 'file' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await readRemoteFile(cfg, url.searchParams.get('path') ?? ''))
        return
      }

      if (route === 'file' && method === 'POST') {
        const body = (await readBody(req, 512 * 1024)) || {}
        if (body.confirm !== true) { sendJson(res, 400, { error: 'writing a config needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await writeRemoteFile(cfg, String(body.path ?? ''), String(body.content ?? '')))
        return
      }

      if (route === 'diagnose' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await diagnose(cfg, String(body.question ?? '')))
        return
      }

      if (route === 'du' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await diskUsage(cfg, String(body.path ?? '/')))
        return
      }

      if (route === 'ps' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await processList(cfg, url.searchParams.get('sort') ?? 'cpu'))
        return
      }

      if (route === 'kill' && method === 'POST') {
        const body = (await readBody(req)) || {}
        if (body.confirm !== true) { sendJson(res, 400, { error: 'killing a process needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await killProcess(cfg, body.pid, body.signal))
        return
      }

      if (route === 'tail' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await tailLog(cfg, url.searchParams.get('source') ?? '', url.searchParams.get('lines') ?? 200, {
          sinceMinutes: url.searchParams.get('since'),
          grep: url.searchParams.get('grep'),
          level: url.searchParams.get('level'),
        }))
        return
      }

      if (route === 'ssl' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await sslCheck(cfg, body.domain))
        return
      }

      if (route === 'files' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const listing = await listDir(cfg, url.searchParams.get('path') ?? '/')
        if (url.searchParams.get('dirs') === '1') {
          listing.entries = listing.entries.filter(entry => entry.dir || entry.link)
        }
        sendJson(res, 200, listing)
        return
      }

      if (route === 'download' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await downloadFile(cfg, url.searchParams.get('path') ?? ''))
        return
      }

      if (route === 'upload' && method === 'POST') {
        const body = (await readBody(req, 12 * 1024 * 1024)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await uploadFile(cfg, String(body.path ?? ''), String(body.base64 ?? '')))
        return
      }

      if (route === 'fs' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const fsAct = String(body.action ?? '')
        const fsDetail = Array.isArray(body.paths) && body.paths.length > 1
          ? `${body.paths.length} 项（${String(body.paths[0]).split('/').pop()} 等）`
          : String(body.path || (Array.isArray(body.paths) ? body.paths[0] : '') || '')
        const result = await audited(cfg, `文件 ${fsAct}`, fsDetail, () => fsAction(cfg, fsAct, String(body.path ?? ''), body.confirm, body))
        sendJson(res, 200, result)
        return
      }

      if (route === 'conn' && method === 'GET') {
        sendJson(res, 200, { connections: await loadConnections() })
        return
      }

      if (route === 'test' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await testConnection(cfg))
        return
      }

      if (route === 'install-key' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await installKey(cfg))
        return
      }

      if (route === 'term/open' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await openTerminal(cfg, body.cols, body.rows))
        return
      }

      if (route === 'term/poll' && method === 'GET') {
        sendJson(res, 200, terminalPoll(url.searchParams.get('id') ?? '', url.searchParams.get('since') ?? 0))
        return
      }

      if (route === 'term/input' && method === 'POST') {
        const body = (await readBody(req)) || {}
        sendJson(res, 200, terminalInput(String(body.id ?? ''), String(body.data ?? '')))
        return
      }

      if (route === 'term/resize' && method === 'POST') {
        const body = (await readBody(req)) || {}
        sendJson(res, 200, terminalResize(String(body.id ?? ''), body.cols, body.rows))
        return
      }

      if (route === 'term/close' && method === 'POST') {
        const body = (await readBody(req)) || {}
        sendJson(res, 200, terminalClose(String(body.id ?? '')))
        return
      }

      if (route === 'ai-command' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await aiCommand(cfg, body.intent))
        return
      }

      if (route === 'ask' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await askAboutHost(cfg, String(body.question ?? '')))
        return
      }

      if (route === 'ai-models' && method === 'GET') {
        const ctx = hostCtx
        const llm = ctx ? (typeof ctx.get === 'function' ? (ctx.get('llm') ?? ctx.llm) : ctx.llm) : null
        const defaults = ctx ? (typeof ctx.get === 'function' ? (ctx.get('agentDefaultModel') ?? ctx.agentDefaultModel) : ctx.agentDefaultModel) : null
        const providers = await collectModels(llm)
        const config = await loadConfig()
        sendJson(res, 200, {
          aiEnabled: config.aiEnabled !== false,
          aiProvider: config.aiProvider || '',
          aiModel: config.aiModel || '',
          defaultSelection: defaults?.currentSelection?.() ?? null,
          providers,
        })
        return
      }

      if (route === 'monitors' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const all = await loadMonitors()
        sendJson(res, 200, { host: cfg.name, monitors: all[cfg.name] || [] })
        return
      }

      if (route === 'monitors' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const all = await loadMonitors()
        const list = all[cfg.name] || []
        if (body.action === 'remove') {
          const removed = list.find(item => item.id === body.id)
          all[cfg.name] = list.filter(item => item.id !== body.id)
          await saveMonitors(all)
          await appendAudit({ host: cfg.name, action: '删除监控', detail: removed ? (removed.label || removed.target) : String(body.id ?? '') })
          sendJson(res, 200, { host: cfg.name, monitors: all[cfg.name] })
          return
        }
        if (body.action === 'update' && body.id) {
          const monitor = list.find(item => item.id === body.id)
          if (!monitor) { sendJson(res, 404, { error: 'monitor not found' }); return }
          if (body.type) monitor.type = ['http', 'port', 'process', 'service', 'script'].includes(body.type) ? body.type : monitor.type
          if (body.target !== undefined) monitor.target = String(body.target).trim().slice(0, 200)
          if (body.label !== undefined) monitor.label = String(body.label).trim().slice(0, 40)
          if (body.intervalMinutes !== undefined) monitor.intervalMinutes = Math.max(1, Math.min(Number(body.intervalMinutes) || 5, 1440))
          if (body.maxAttempts !== undefined) monitor.maxAttempts = Math.max(1, Math.min(Number(body.maxAttempts) || 3, 10))
          if (body.language !== undefined) monitor.language = ['shell', 'python', 'js'].includes(body.language) ? body.language : monitor.language
          if (body.script !== undefined) monitor.script = String(body.script).slice(0, 4000)
          await saveMonitors(all)
          const result = await runMonitor(cfg, monitor)
          monitor.last = result
          monitor.lastOk = result.ok
          await saveMonitors(all)
          sendJson(res, 200, { host: cfg.name, monitors: all[cfg.name] })
          return
        }
        if (body.action === 'test' && body.id) {
          const monitor = list.find(item => item.id === body.id)
          if (!monitor) { sendJson(res, 404, { error: 'monitor not found' }); return }
          const result = await runMonitor(cfg, monitor)
          monitor.last = result
          monitor.lastOk = result.ok
          await saveMonitors(all)
          sendJson(res, 200, {
            host: cfg.name, id: monitor.id, label: monitor.label, type: monitor.type, target: monitor.target,
            result, hints: result.ok ? [] : monitorHints(monitor, result),
          })
          return
        }
        if (body.action === 'bulk') {
          sendJson(res, 200, await addMonitorsBulk(cfg, body.items || []))
          return
        }
        if (body.action === 'diagnose' && body.id) {
          const monitor = list.find(item => item.id === body.id)
          if (!monitor) { sendJson(res, 404, { error: 'monitor not found' }); return }
          sendJson(res, 200, await diagnoseMonitor(cfg, monitor))
          return
        }
        const monitor = {
          id: `m${Date.now().toString(36)}`,
          type: ['http', 'port', 'process', 'service', 'script'].includes(body.type) ? body.type : 'http',
          target: String(body.target ?? '').trim().slice(0, 200),
          label: String(body.label ?? '').trim().slice(0, 40),
          intervalMinutes: Math.max(1, Math.min(Number(body.intervalMinutes) || 5, 1440)),
          maxAttempts: Math.max(1, Math.min(Number(body.maxAttempts) || 3, 10)),
          createdAt: new Date().toISOString(),
          ...(['shell', 'python', 'js'].includes(body.language) ? { language: body.language } : {}),
          ...(body.script ? { script: String(body.script).slice(0, 4000) } : {}),
        }
        if (monitor.type === 'script' ? !monitor.script : !monitor.target) {
          sendJson(res, 400, { error: monitor.type === 'script' ? 'script is required' : 'target is required' })
          return
        }
        all[cfg.name] = [...list, monitor]
        await saveMonitors(all)
        const result = await runMonitor(cfg, monitor)
        all[cfg.name] = all[cfg.name].map(item => item.id === monitor.id ? { ...item, last: result, lastOk: result.ok } : item)
        await saveMonitors(all)
        sendJson(res, 200, { host: cfg.name, monitors: all[cfg.name] })
        return
      }

      if (route === 'backups' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const all = await loadJsonFile('backups.json', {})
        sendJson(res, 200, { host: cfg.name, backups: all[cfg.name] || [] })
        return
      }

      if (route === 'backups' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        if (body.action === 'restore') {
          const job = startJob({ kind: 'restore', label: `恢复 ${body.id}`, host: cfg.name }, () =>
            audited(cfg, '恢复备份', String(body.id ?? ''), () => restoreBackup(cfg, body.id, { user: body.user, password: body.password })))
          sendJson(res, 200, { job: jobSnapshot(job) })
          return
        }
        if (body.action === 'remove') {
          await appendAudit({ host: cfg.name, action: '删除备份', detail: String(body.id ?? '') })
          const all = await loadJsonFile('backups.json', {})
          const list = all[cfg.name] || []
          const record = list.find(item => item.id === body.id)
          if (record) await ssh(cfg, `rm -f ${q(record.file)}`, 30_000)
          all[cfg.name] = list.filter(item => item.id !== body.id)
          await saveJsonFile('backups.json', all)
          sendJson(res, 200, { host: cfg.name, backups: all[cfg.name] })
          return
        }
        const job = startJob({ kind: 'backup', label: `备份${body.type === 'mysql' ? '数据库 ' + (body.database || '全部') : '目录 ' + (body.path || '/')}`, host: cfg.name }, () =>
          audited(cfg, '执行备份', `${body.type === 'mysql' ? (body.database || '全部数据库') : body.path || '/'}`, () => runBackup(cfg, body)))
        sendJson(res, 200, { job: jobSnapshot(job) })
        return
      }

      if (route === 'job' && method === 'GET') {
        const job = jobs.get(String(url.searchParams.get('id') || ''))
        if (!job) { sendJson(res, 404, { error: 'job not found' }); return }
        sendJson(res, 200, jobSnapshot(job))
        return
      }

      if (route === 'health' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await computeHealth(cfg))
        return
      }

      if (route === 'certs' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, { host: cfg.name, certs: await scanCerts(cfg) })
        return
      }

      if (route === 'certs' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await renewCerts(cfg, body.dryRun !== false))
        return
      }

      if (route === 'cron' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, { host: cfg.name, jobs: await listCron(cfg) })
        return
      }

      if (route === 'cron' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        if (body.action === 'remove') { sendJson(res, 200, await removeCron(cfg, body.index)); return }
        sendJson(res, 200, await addCron(cfg, body))
        return
      }

      if (route === 'file-history' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, { host: cfg.name, backups: await fileHistory(cfg, url.searchParams.get('path') ?? '') })
        return
      }

      if (route === 'file-history' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        if (body.action === 'restore') { sendJson(res, 200, await fileRestore(cfg, body.path, body.backup)); return }
        sendJson(res, 200, await fileDiff(cfg, body.path, body.backup))
        return
      }

      if (route === 'deploy' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const all = await loadJsonFile('deploys.json', {})
        sendJson(res, 200, { host: cfg.name, jobs: all[cfg.name] || [] })
        return
      }

      if (route === 'deploy' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const all = await loadJsonFile('deploys.json', {})
        const list = all[cfg.name] || []
        if (body.action === 'remove') {
          all[cfg.name] = list.filter(item => item.id !== body.id)
          await saveJsonFile('deploys.json', all)
          sendJson(res, 200, { host: cfg.name, jobs: all[cfg.name] })
          return
        }
        if (body.action === 'save') {
          const job = { id: body.id || `d${Date.now().toString(36)}`, name: String(body.name || '发布').slice(0, 40), dir: body.dir, repo: body.repo || '', branch: body.branch || 'origin/main', build: body.build || '', restart: body.restart || '', health: body.health || '', rollback: body.rollback !== false }
          all[cfg.name] = body.id ? list.map(item => item.id === body.id ? { ...item, ...job } : item) : [...list, job]
          await saveJsonFile('deploys.json', all)
          sendJson(res, 200, { host: cfg.name, jobs: all[cfg.name] })
          return
        }
        const job = list.find(item => item.id === body.id) || body.job
        if (!job) { sendJson(res, 404, { error: '发布任务不存在' }); return }
        const started = startJob({ kind: 'deploy', label: `发布 ${job.name || job.dir}`, host: cfg.name }, () =>
          audited(cfg, '执行发布', job.name || job.dir, () => runDeploy(cfg, job)))
        sendJson(res, 200, { job: jobSnapshot(started) })
        return
      }

      if (route === 'channels' && method === 'GET') {
        const { channels } = await loadChannels()
        sendJson(res, 200, { channels })
        return
      }

      if (route === 'channels' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const all = await loadChannels()
        const list = all.channels
        if (body.action === 'remove') {
          all.channels = list.filter(item => item.id !== body.id)
          await saveChannels(all)
          sendJson(res, 200, { channels: all.channels })
          return
        }
        if (body.action === 'test') {
          const channel = list.find(item => item.id === body.id) || { type: body.type || 'webhook', url: body.url }
          if (!channel?.url) { sendJson(res, 400, { error: 'webhook url is required' }); return }
          sendJson(res, 200, await testChannel(channel))
          return
        }
        const type = CHANNEL_TYPES.includes(body.type) ? body.type : 'webhook'
        const url = String(body.url || '').trim()
        if (!/^https?:\/\//.test(url)) { sendJson(res, 400, { error: 'webhook url must start with http(s)://' }); return }
        const channel = {
          id: body.id || `c${Date.now().toString(36)}`,
          type,
          name: String(body.name || type).slice(0, 40),
          url,
          events: Array.isArray(body.events) && body.events.length ? body.events : ['critical', 'warning'],
          enabled: body.enabled !== false,
        }
        all.channels = body.id ? list.map(item => item.id === body.id ? { ...item, ...channel } : item) : [...list, channel]
        await saveChannels(all)
        sendJson(res, 200, { channels: all.channels })
        return
      }

      if (route === 'file-text' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await readTextFile(cfg, url.searchParams.get('path') ?? ''))
        return
      }

      if (route === 'file-text' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await writeTextFile(cfg, String(body.path ?? ''), body.content))
        return
      }

      if (route === 'upload-status' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await uploadStatus(cfg, url.searchParams.get('path') ?? ''))
        return
      }

      if (route === 'upload-chunk' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await uploadChunk(cfg, String(body.path ?? ''), body.offset, body.base64))
        return
      }

      if (route === 'upload-finish' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await uploadFinish(cfg, String(body.path ?? '')))
        return
      }

      if (route === 'download-chunk' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await downloadChunk(cfg, url.searchParams.get('path') ?? '', url.searchParams.get('offset'), url.searchParams.get('length')))
        return
      }

      if (route === 'templates' && method === 'GET') {
        const all = await loadTemplates()
        sendJson(res, 200, { templates: all.templates })
        return
      }

      if (route === 'templates' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const all = await loadTemplates()
        if (body.action === 'remove') {
          all.templates = all.templates.filter(item => item.id !== body.id)
          await saveTemplates(all)
          sendJson(res, 200, { templates: all.templates })
          return
        }
        if (body.action === 'apply') {
          const template = all.templates.find(item => item.id === body.id)
          if (!template) { sendJson(res, 404, { error: 'template not found' }); return }
          const hostsList = (await loadHosts()).hosts
          const hosts = Array.isArray(body.hosts) && body.hosts.length ? body.hosts : hostsList.map(cfg => cfg.name)
          sendJson(res, 200, await applyTemplate(template, hosts))
          return
        }
        const items = (body.items || []).map(sanitizeMonitorItem).filter(Boolean)
        if (items.length === 0) { sendJson(res, 400, { error: 'template has no monitors' }); return }
        const template = { id: body.id || `t${Date.now().toString(36)}`, name: String(body.name || '模板').slice(0, 40), items, createdAt: new Date().toISOString() }
        all.templates = body.id ? all.templates.map(item => item.id === body.id ? { ...item, ...template } : item) : [...all.templates, template]
        await saveTemplates(all)
        sendJson(res, 200, { templates: all.templates, template })
        return
      }

      if (route === 'services' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, { host: cfg.name, services: await servicesFor(cfg.name) })
        return
      }

      if (route === 'services' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const all = await loadServices()
        if (body.action === 'remove') {
          all.services = all.services.filter(item => item.id !== body.id)
          await saveServices(all)
          sendJson(res, 200, { host: cfg.name, services: await servicesFor(cfg.name) })
          return
        }
        const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : []
        if (ids.length === 0) { sendJson(res, 400, { error: 'select at least one monitor' }); return }
        const service = { id: body.id || `s${Date.now().toString(36)}`, host: cfg.name, name: String(body.name || '业务服务').slice(0, 40), ids }
        all.services = body.id ? all.services.map(item => item.id === body.id ? { ...item, ...service } : item) : [...all.services, service]
        await saveServices(all)
        sendJson(res, 200, { host: cfg.name, services: await servicesFor(cfg.name) })
        return
      }

      if (route === 'maintenance' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        const state = await loadState()
        sendJson(res, 200, { host: cfg.name, until: state.maintenance?.[cfg.name] ?? null })
        return
      }

      if (route === 'maintenance' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const state = await loadState()
        const maintenance = { ...(state.maintenance ?? {}) }
        const minutes = Number(body.minutes) || 0
        if (minutes > 0) maintenance[cfg.name] = new Date(Date.now() + minutes * 60_000).toISOString()
        else delete maintenance[cfg.name]
        await patchState({ maintenance })
        sendJson(res, 200, { host: cfg.name, until: maintenance[cfg.name] ?? null })
        return
      }

      if (route === 'ack' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        const all = await loadMonitors()
        const monitor = (all[cfg.name] || []).find(item => item.id === body.id)
        if (!monitor) { sendJson(res, 404, { error: 'monitor not found' }); return }
        if (body.ack === false) { delete monitor.acked; delete monitor.mutedUntil }
        else if (body.minutes) monitor.mutedUntil = new Date(Date.now() + Number(body.minutes) * 60_000).toISOString()
        else monitor.acked = true
        await saveMonitors(all)
        sendJson(res, 200, { host: cfg.name, id: monitor.id, acked: monitor.acked === true, mutedUntil: monitor.mutedUntil ?? null })
        return
      }

      if (route === 'log-sources' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await logSources(cfg))
        return
      }

      if (route === 'audit' && method === 'GET') {
        const all = await loadAudit()
        const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit')) || 50, 200))
        sendJson(res, 200, { entries: all.entries.slice(0, limit) })
        return
      }

      if (route === 'alerts' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const all = await loadAlerts()
        const target = all.find(entry => entry.at === body.at && entry.message === body.message)
        if (target) {
          target.acked = true
          target.ackedAt = new Date().toISOString()
          await mkdir(kitDir(), { recursive: true })
          await writeFile(alertsFile(), JSON.stringify({ entries: all }, null, 2) + '\n', 'utf8')
          await appendAudit({ host: target.host, action: '告警知悉', detail: target.message })
        }
        sendJson(res, 200, { ok: Boolean(target) })
        return
      }

      if (route === 'info' && method === 'GET') {
        let version = '0.0.0'
        try {
          version = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8')).version
        } catch { /* keep fallback */ }
        sendJson(res, 200, { name: 'dsh-ops-kit', version, hosts: (await loadHosts()).hosts.length })
        return
      }

      if (route === 'log-usage' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await logUsage(cfg))
        return
      }

      if (route === 'cleanup-preview' && method === 'GET') {
        const cfg = pickHost(await loadHosts(), url.searchParams.get('host') ?? undefined)
        sendJson(res, 200, await cleanupPreview(cfg))
        return
      }

      if (route === 'log-backup' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await audited(cfg, '备份日志', `${(body.paths || []).length} 个文件`, () => backupLogs(cfg, body.paths)))
        return
      }

      sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      sendJson(res, 500, { error: error?.message ?? String(error) })
    }
  }
}



const DEFAULT_CONFIG = {
  enabled: true,
  intervalMinutes: 10,
  diskWarnPercent: 90,
  metricsMinutes: 5,
  timeoutSec: 25,
  scanSec: 90,
  actionSec: 45,
  quickCommands: ['df -h', 'free -h', 'uptime', 'systemctl --failed', 'docker ps', 'tail -n 30 /var/log/messages'],
  aiEnabled: true,
  aiProvider: '',
  aiModel: '',
  uiMode: 'pro',
  logKeepDays: 7,
  logJournalMb: 200,
  logAutoEnabled: false,
  logAutoHour: 3,
  logAutoMinute: 0,
  logAutoMinDisk: 80,
  logGrowAlertMb: 200,
}
const ALERT_LIMIT = 200

function configFile() { return join(kitDir(), 'config.json') }
function stateFile() { return join(kitDir(), 'state.json') }
function alertsFile() { return join(kitDir(), 'alerts.json') }

async function loadConfig() {
  try {
    const data = JSON.parse(await readFile(configFile(), 'utf8'))
    return { ...DEFAULT_CONFIG, ...data }
  } catch (error) {
    softFail('loadConfig', error)
    return { ...DEFAULT_CONFIG }
  }
}

async function saveConfig(patch) {
  const next = { ...(await loadConfig()), ...patch }
  await mkdir(kitDir(), { recursive: true })
  await writeFile(configFile(), JSON.stringify(next, null, 2) + '\n', 'utf8')
  return next
}

async function loadState() {
  try {
    const data = JSON.parse(await readFile(stateFile(), 'utf8'))
    // 保留全部字段：monitorAlertAt / monitorSuppressed / monitorLastRun /
    // lastMetricsAt 等都要能读回，否则告警冷却和抑制会失效。
    return { ...data, hosts: data.hosts ?? {}, lastRunAt: data.lastRunAt ?? 0 }
  } catch (error) {
    softFail('loadState', error)
    return { hosts: {}, lastRunAt: 0 }
  }
}

/** Merge-write the state file so concurrent passes do not clobber each other. */
async function patchState(patch) {
  const current = await loadState()
  const next = { ...current, ...patch }
  await mkdir(kitDir(), { recursive: true })
  await writeFile(stateFile(), JSON.stringify(next, null, 2) + '\n', 'utf8')
  return next
}

async function loadAlerts() {
  try {
    const data = JSON.parse(await readFile(alertsFile(), 'utf8'))
    return Array.isArray(data.entries) ? data.entries : []
  } catch (error) {
    softFail('loadAlerts', error)
    return []
  }
}

async function appendAlerts(rows) {
  const list = (rows || []).filter(Boolean)
  const all = [...list, ...(await loadAlerts())].slice(0, ALERT_LIMIT)
  await mkdir(kitDir(), { recursive: true })
  await writeFile(alertsFile(), JSON.stringify({ entries: all }, null, 2) + '\n', 'utf8')
  if (list.length > 0) void dispatchAlerts(list).catch(() => {})
  return all
}

/** Pull the numbers the alert rules care about out of the status text. */
function parseStatus(output) {
  const text = String(output ?? '')
  const sections = sectionsOf(text)
  const section = (title) => String(sections[title] ?? '').trim()
  const disk = section('disk')
  const percent = Number((disk.match(/(\d+)%/) || [])[1] ?? NaN)
  const units = section('failed-units')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !/systemd not available/i.test(line) && !line.startsWith('##'))
  const docker = section('docker')
  return {
    diskPercent: Number.isFinite(percent) ? percent : null,
    failedUnits: units,
    docker: /docker not available/i.test(docker) ? null : docker,
  }
}

/** Compare one run with the previous snapshot and emit alerts for changes. */
async function diffRun(results) {
  const config = await loadConfig()
  const state = await loadState()
  const rows = []
  for (const row of results) {
    const prev = state.hosts[row.host]
    const parsed = row.ok ? parseStatus(row.output) : null
    if (prev?.ok === true && !row.ok) {
      rows.push({ level: 'critical', kind: 'down', host: row.host, message: `${row.host} unreachable (exit ${row.code})` })
    }
    if (prev?.ok === false && row.ok) {
      rows.push({ level: 'info', kind: 'recovered', host: row.host, message: `${row.host} recovered` })
    }
    if (parsed && parsed.diskPercent !== null && parsed.diskPercent >= config.diskWarnPercent) {
      rows.push({
        level: parsed.diskPercent >= 95 ? 'critical' : 'warning',
        kind: 'disk',
        host: row.host,
        message: `disk ${parsed.diskPercent}% on ${row.host} (warn at ${config.diskWarnPercent}%)`,
      })
    }
    if (parsed && parsed.failedUnits.length > 0 && (prev?.failedUnits ?? 0) === 0) {
      rows.push({ level: 'warning', kind: 'units', host: row.host, message: `${parsed.failedUnits.length} failed systemd unit(s) on ${row.host}` })
    }
    state.hosts[row.host] = {
      ok: row.ok,
      at: new Date().toISOString(),
      diskPercent: parsed?.diskPercent ?? null,
      failedUnits: parsed?.failedUnits?.length ?? 0,
    }
  }
  await patchState({ hosts: state.hosts, lastRunAt: Date.now() })
  if (rows.length > 0) {
    const at = new Date().toISOString()
    await appendAlerts(rows.map(row => ({ at, ...row })))
  }
  return rows
}

/** Sample cpu/mem/disk when the metrics interval elapsed. */
async function runMetricsPass(force = false) {
  const config = await loadConfig()
  const state = await loadState()
  const interval = Math.max(1, Number(config.metricsMinutes ?? 5) || 5) * 60_000
  if (!force && Date.now() - (state.lastMetricsAt ?? 0) < interval) return null
  await patchState({ lastMetricsAt: Date.now() })
  return sampleAllMetrics()
}

/** Run one scheduled pass when the interval elapsed; returns null when skipped. */
async function runScheduledPass(force = false) {
  const config = await loadConfig()
  if (!config.enabled && !force) return null
  const state = await loadState()
  const interval = Math.max(1, Number(config.intervalMinutes) || 10) * 60_000
  if (!force && Date.now() - state.lastRunAt < interval) return null
  const out = await statusAll()
  const alerts = await diffRun(out.results)
  return { at: out.at, hosts: out.results.length, alerts }
}


/** Run one command on several hosts in parallel. */
async function batchRun(command, hostNames) {
  const data = await loadHosts()
  const targets = hostNames && hostNames.length > 0
    ? data.hosts.filter(host => hostNames.includes(host.name))
    : data.hosts
  if (targets.length === 0) throw new Error('no matching hosts')
  const started = Date.now()
  const results = await Promise.all(targets.map(async (cfg) => {
    const t0 = Date.now()
    const result = await ssh(cfg, command, 30_000)
    return {
      host: cfg.name,
      ok: result.ok,
      code: result.code,
      elapsedMs: Date.now() - t0,
      stdout: clip(result.stdout, 4_000),
      stderr: cleanStderr(clip(result.stderr, 1_500)),
    }
  }))
  return { at: new Date().toISOString(), command, elapsedMs: Date.now() - started, results }
}

/** Running systemd services on one host (bounded list). */
async function listUnits(cfg) {
  const result = await ssh(cfg, "systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk '{print $1}' | head -40", 15_000)
  return {
    host: cfg.name,
    ok: result.ok,
    units: result.ok
      ? result.stdout.split('\n').map(line => line.trim()).filter(Boolean)
      : [],
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

/** Container names on one host. */
async function listContainers(cfg) {
  const result = await ssh(cfg, "docker ps -a --format '{{.Names}}' 2>/dev/null | head -40", 15_000)
  return {
    host: cfg.name,
    ok: result.ok,
    containers: result.ok ? result.stdout.split('\n').map(line => line.trim()).filter(Boolean) : [],
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

/** systemctl or docker action, with the same guard as the agent tools. */
async function hostAction(kind, cfg, target, action) {
  const changing = ['start', 'stop', 'restart'].includes(action)
  const prefix = cfg.sudo ? 'sudo -n ' : ''
  let command
  if (kind === 'service') {
    const unit = safeUnit(target)
    command = action === 'logs'
      ? `${prefix}journalctl -u ${unit} -n 60 --no-pager`
      : `${prefix}systemctl ${action} ${unit}`
  } else {
    const safe = String(target).replace(/[^A-Za-z0-9_.-]/g, '')
    command = action === 'logs'
      ? `${prefix}docker logs --tail 80 ${safe}`
      : `${prefix}docker ${action} ${safe}`
  }
  const result = await ssh(cfg, command, 30_000)
  return { host: cfg.name, kind, target, action, changing, ...summary(result, cfg) }
}


const METRICS_LIMIT = 20000

function metricsFile() { return join(kitDir(), 'metrics.jsonl') }
function inventoryFile() { return join(kitDir(), 'inventory.json') }

const METRICS_MAX_BYTES = 8 * 1024 * 1024
const METRICS_KEEP_LINES = 15_000

async function appendMetrics(samples) {
  await mkdir(kitDir(), { recursive: true })
  const lines = samples.map(sample => JSON.stringify(sample)).join('\n') + '\n'
  await writeFile(metricsFile(), lines, { flag: 'a' })
  try {
    const info = await stat(metricsFile())
    if (info.size > METRICS_MAX_BYTES) {
      const raw = await readFile(metricsFile(), 'utf8')
      const kept = raw.split('\n').filter(Boolean).slice(-METRICS_KEEP_LINES)
      await writeFile(metricsFile(), kept.join('\n') + '\n', 'utf8')
    }
  } catch { /* 裁剪失败不影响采样 */ }
}

async function loadMetrics(host, sinceMs = 0) {
  try {
    const text = await readFile(metricsFile(), 'utf8')
    const rows = []
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      let row
      try { row = JSON.parse(line) } catch { continue }
      if (row.host !== host) continue
      if (row.ts < sinceMs) continue
      rows.push(row)
    }
    return rows.slice(-METRICS_LIMIT)
  } catch (error) {
    softFail('loadMetrics', error)
    return []
  }
}

const METRICS_COMMAND = `
read -r _ u1 n1 s1 i1 w1 q1 sq1 st1 _ < /proc/stat
sleep 1
read -r _ u2 n2 s2 i2 w2 q2 sq2 st2 _ < /proc/stat
t1=$((u1+n1+s1+i1+w1+q1+sq1+st1)); t2=$((u2+n2+s2+i2+w2+q2+sq2+st2))
id1=$((i1+w1)); id2=$((i2+w2)); dt=$((t2-t1)); di=$((id2-id1))
if [ "$dt" -gt 0 ]; then echo "CPU $((100 - di*100/dt))"; else echo "CPU 0"; fi
awk '{print "LOAD "$1" "$2" "$3}' /proc/loadavg 2>/dev/null
awk '/^MemTotal/{t=$2} /^MemAvailable/{a=$2} /^SwapTotal/{s=$2} /^SwapFree/{f=$2} END{print "MEM "t" "a" "s" "f}' /proc/meminfo 2>/dev/null
df -P / 2>/dev/null | awk 'NR==2{gsub("%","",$5);print "DISK "$5" "$2" "$4}'
awk -F'[: ]+' '/^ *(eth|ens|enp|eno)/{rx+=$3;tx+=$11} END{print "NET "rx" "tx}' /proc/net/dev 2>/dev/null
awk -v d="$(lsblk -dn -o NAME 2>/dev/null | tr '\\n' ' ')" 'BEGIN{n=split(d,a," ")} { if (n>0) { for(i=1;i<=n;i++) if($3==a[i]) {r+=$6; w+=$10} } else if ($3 !~ /^(loop|ram|sr|dm-|fd)/ && $3 !~ /((sd|vd|hd|xvd)[a-z]+[0-9]+|nvme[0-9]+n[0-9]+p[0-9]+|mmcblk[0-9]+p[0-9]+)$/) { r+=$6; w+=$10 } } END{print "IO "r*512" "w*512}' /proc/diskstats 2>/dev/null
echo "PROCS $(ls /proc 2>/dev/null | grep -c '^[0-9][0-9]*$')"
awk '{print "UPTIME "int($1)}' /proc/uptime 2>/dev/null
echo "TCP $(ss -H -tan state established 2>/dev/null | wc -l)"
`

/** One rich metrics sample: cpu %, load, memory, swap, disk, net, io, procs, tcp. */
async function sampleMetrics(cfg) {
  const result = await ssh(cfg, METRICS_COMMAND, 25_000)
  if (!result.ok) return { host: cfg.name, ts: Date.now(), ok: false }
  const read = (key) => {
    const match = result.stdout.match(new RegExp(`^${key} (.*)$`, 'm'))
    return match ? match[1].trim() : ''
  }
  const num = (value) => {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  const load = read('LOAD').split(/\s+/).map(Number)
  const mem = read('MEM').split(/\s+/).map(Number)
  const net = read('NET').split(/\s+/).map(Number)
  const io = read('IO').split(/\s+/).map(Number)
  const memTotal = mem[0] || 0
  const memAvail = mem[1] || 0
  const swapTotal = mem[2] || 0
  const swapFree = mem[3] || 0
  const diskRow = read('DISK').split(/\s+/).map(Number)
  const diskPct = Number.isFinite(diskRow[0]) ? diskRow[0] : null
  const diskTotalMb = Number.isFinite(diskRow[1]) ? Math.round(diskRow[1] / 1024) : null
  const diskFreeMb = Number.isFinite(diskRow[2]) ? Math.round(diskRow[2] / 1024) : null
  return {
    host: cfg.name,
    ts: Date.now(),
    ok: true,
    cpu: num(read('CPU')),
    load1: num(load[0]),
    load5: num(load[1]),
    load15: num(load[2]),
    mem: memTotal > 0 ? Math.round(((memTotal - memAvail) / memTotal) * 100) : null,
    swap: swapTotal > 0 ? Math.round(((swapTotal - swapFree) / swapTotal) * 100) : 0,
    disk: diskPct,
    memTotalMb: memTotal > 0 ? Math.round(memTotal / 1024) : null,
    memAvailMb: memTotal > 0 ? Math.round(memAvail / 1024) : null,
    diskTotalMb,
    diskFreeMb,
    rx: Number.isFinite(net[0]) ? net[0] : null,
    tx: Number.isFinite(net[1]) ? net[1] : null,
    ioRead: Number.isFinite(io[0]) ? io[0] : null,
    ioWrite: Number.isFinite(io[1]) ? io[1] : null,
    procs: num(read('PROCS')),
    uptimeSec: num(read('UPTIME')),
    tcp: num(read('TCP')),
  }
}

async function sampleAllMetrics() {
  const data = await loadHosts()
  const samples = []
  for (const cfg of data.hosts) {
    try { samples.push(await sampleMetrics(cfg)) } catch { /* keep going */ }
  }
  if (samples.length > 0) await appendMetrics(samples)
  return samples
}

const INVENTORY_COMMAND = [
  'echo "## ports"; (ss -lntp 2>/dev/null || netstat -lnt 2>/dev/null) | head -40',
  'echo "## services"; for u in $(systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk \'{print $1}\' | head -40); do echo "$u|$(systemctl show -p Description --value "$u" 2>/dev/null | head -1)"; done',
  'echo "## docker"; docker ps -a --format "{{.Names}}\\t{{.Status}}\\t{{.Ports}}" 2>/dev/null | head -30',
  'echo "## nginx"; (nginx -T 2>/dev/null | grep -E "^\\s*(server_name|listen|root)" | head -40)',
  'echo "## java"; ps -eo pid,etime,cmd 2>/dev/null | grep -E "[j]ava" | head -12',
  'echo "## crontab"; crontab -l 2>/dev/null | head -20',
  'echo "## mounts"; df -h 2>/dev/null | head -12',
  'echo "## configs"; for f in /etc/nginx/nginx.conf /etc/nginx/conf.d/*.conf /etc/my.cnf /etc/redis.conf /etc/redis/redis.conf /etc/systemd/system/nginx.service; do [ -f "$f" ] && echo "$f"; done',
  'echo "## units"; for u in $(systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk "{print \$1}" | head -30); do p=$(systemctl show -p FragmentPath --value "$u" 2>/dev/null); [ -n "$p" ] && [ "$p" != "/dev/null" ] && echo "$u|$p"; done',
].join('; ') + '; true'

function sectionsOf(text) {
  const map = {}
  for (const part of String(text ?? '').split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n')
    const name = (nl === -1 ? part : part.slice(0, nl)).trim()
    map[name] = nl === -1 ? '' : part.slice(nl + 1).trim()
  }
  return map
}

/** Read-only inventory: ports, services, containers, nginx sites, java, cron, mounts. */

const FRIENDLY_UNIT = {
  'nginx.service': '网站服务（Nginx）',
  'mysqld.service': '数据库（MySQL）',
  'mysql.service': '数据库（MySQL）',
  'redis.service': '缓存（Redis）',
  'docker.service': '容器引擎（Docker）',
  'postgresql.service': '数据库（PostgreSQL）',
  'php-fpm.service': 'PHP 服务',
  'sshd.service': '远程登录',
  'crond.service': '定时任务',
  'firewalld.service': '防火墙',
}

/** systemd Description 通常很友好；没有就用 unit 名清洗一下。 */
function friendlyUnit(unit, description) {
  const key = String(unit || '')
  if (FRIENDLY_UNIT[key]) return FRIENDLY_UNIT[key]
  const text = String(description || '').trim()
  if (text && !/^(LSB:|systemd|Systemd|D-Bus|dconf)/i.test(text)) return text
  const base = key.replace(/\.service$/i, '').replace(/@.*$/, '').replace(/[_-]+/g, ' ')
  return base.trim() || key
}

function appKey(kind, name) {
  return `${kind}:${name}`
}

function aliasesFile() {
  return join(kitDir(), 'aliases.json')
}

async function loadAliases(host) {
  try {
    const all = JSON.parse(await readFile(aliasesFile(), 'utf8'))
    return (all && all[host] && typeof all[host] === 'object') ? all[host] : {}
  } catch {
    return {}
  }
}

async function saveAliases(host, aliases) {
  let all = {}
  try { all = JSON.parse(await readFile(aliasesFile(), 'utf8')) || {} } catch { all = {} }
  all[host] = aliases && typeof aliases === 'object' ? aliases : {}
  await mkdir(kitDir(), { recursive: true })
  await writeFile(aliasesFile(), JSON.stringify(all, null, 2) + '\n', 'utf8')
  return all[host]
}

async function discover(cfg) {
  const result = await ssh(cfg, INVENTORY_COMMAND, 30_000)
  const text = result.ok ? result.stdout : ''
  const sections = sectionsOf(text)
  const lines = (title) => String(sections[title] ?? '').split('\n').map(line => line.trim()).filter(Boolean)
  const docker = lines('docker').map(line => {
    const [name, status, ports] = line.split('\t')
    return { name, status: status || '', ports: ports || '' }
  })
  const serviceRows = lines('services').map(line => {
    const [unit, ...rest] = line.split('|')
    return { unit: String(unit || '').trim(), description: rest.join('|').trim() }
  }).filter(row => row.unit)
  const services = serviceRows.map(row => row.unit)
  const serviceDesc = Object.fromEntries(serviceRows.filter(row => row.description).map(row => [row.unit, row.description]))
  const java = lines('java').map(line => {
    const match = line.match(/^(\d+)\s+(\S+)\s+(.*)$/)
    const row = match ? { pid: match[1], uptime: match[2], cmd: match[3].slice(0, 240) } : { pid: '', uptime: '', cmd: line.slice(0, 240) }
    const jarMatch = String(row.cmd).match(/-jar\s+(\S+)/)
    const jar = jarMatch ? jarMatch[1].split('/').pop().replace(/\.jar$/i, '') : ''
    const main = jar ? '' : String(row.cmd).split(/\s+/).filter(Boolean).pop() || ''
    return { ...row, jar, main: main && /\./.test(main) ? main.split('.').pop() : '' }
  })
  const nginx = lines('nginx')
  const unitPaths = Object.fromEntries(lines('units').map(line => {
    const [unit, path] = line.split('|')
    return [unit, path]
  }).filter(([unit, path]) => unit && path))
  const configFor = (unit) => {
    if (unit.startsWith('nginx')) return '/etc/nginx/nginx.conf'
    if (unit.startsWith('mysqld') || unit.startsWith('mysql')) return '/etc/my.cnf'
    if (unit.startsWith('redis')) return '/etc/redis.conf'
    return unitPaths[unit] || null
  }
  const apps = [
    ...docker.map(row => ({ kind: 'docker', name: row.name, display: row.name, key: appKey('docker', row.name), status: row.status, ports: row.ports, config: null })),
    ...services.filter(name => !/^(systemd-|dbus|cron|crond|sshd|rsyslog|polkit|NetworkManager|auditd|tuned|chronyd|irqbalance|atd|rngd|rpcbind|gssproxy|firewalld|BT-FirewallServices|aegis|aliyun|cloudmonitor|getty|serial-getty|user@|postfix)/.test(name))
      .map(name => ({
        kind: 'service', name, key: appKey('service', name), status: 'running', ports: '', config: configFor(name),
        description: serviceDesc[name] || '', display: friendlyUnit(name, serviceDesc[name]),
      })),
    ...java.map(row => {
      const label = row.jar ? row.jar.replace(/\.jar$/i, '') : (row.main || `java ${row.pid}`)
      return {
        kind: 'java', name: `java pid ${row.pid}`, key: appKey('java', row.jar || row.main || `pid${row.pid}`),
        display: label, status: row.uptime, ports: '', config: null, pid: row.pid, jar: row.jar || '', main: row.main || '',
      }
    }),
  ]
  const aliases = await loadAliases(cfg.name)
  for (const app of apps) {
    if (aliases[app.key]) app.alias = aliases[app.key]
  }
  const portRows = lines('ports').filter(line => /^LISTEN/.test(line)).map(line => {
    const portMatch = line.match(/(?:\d{1,3}\.){3}\d{1,3}:(\d+)|\*:(\d+)|:(\d+)\s/)
    const port = portMatch ? Number(portMatch[1] || portMatch[2] || portMatch[3]) : null
    const procMatch = line.match(/users:\(\("([^"]+)"/)
    return { port, process: procMatch ? procMatch[1] : '', raw: line }
  }).filter(row => row.port)

  const inventory = {
    host: cfg.name,
    alias: cfg.alias || null,
    at: new Date().toISOString(),
    ok: result.ok,
    error: result.ok ? '' : cleanStderr(result.stderr),
    ports: lines('ports'),
    services,
    docker,
    nginx,
    java,
    crontab: lines('crontab'),
    mounts: lines('mounts'),
    portsParsed: portRows,
    configs: lines('configs').map(path => ({ path, label: path.split('/').pop() })),
    unitPaths: Object.fromEntries(lines('units').map(line => {
      const [unit, path] = line.split('|')
      return [unit, path]
    }).filter(([unit, path]) => unit && path)),
    apps,
  }
  try {
    const all = JSON.parse(await readFile(inventoryFile(), 'utf8'))
    all[cfg.name] = inventory
    await writeFile(inventoryFile(), JSON.stringify(all, null, 2) + '\n', 'utf8')
  } catch {
    await writeFile(inventoryFile(), JSON.stringify({ [cfg.name]: inventory }, null, 2) + '\n', 'utf8')
  }
  return inventory
}

async function loadInventory(host) {
  try {
    const all = JSON.parse(await readFile(inventoryFile(), 'utf8'))
    return all[host] ?? null
  } catch {
    return null
  }
}


/** Safe disk cleanup: rotate-capped logs, old compressed logs, journal vacuum. */
/** Only allow deleting log-like paths (never /etc, /usr, business data). */
function logSafePath(path) {
  const p = String(path || '').trim()
  if (!p.startsWith('/') || p.includes('..') || /\s/.test(p)) return false
  if (!/^\/(var\/log|www\/wwwlogs|opt|home|usr\/local|data)\/.+\/(logs?|wwwlogs)\//.test(p) && !p.startsWith('/var/log/')) return false
  return /\.(log|out|gz|old|1|txt)$|\/logs?\//.test(p)
}

async function cleanupDisk(cfg, options = {}) {
  const config = await loadConfig()
  const keepDays = Math.max(1, Math.min(Number(config.logKeepDays) || 7, 90))
  const journalMb = Math.max(50, Math.min(Number(config.logJournalMb) || 200, 4096))
  const command = [
    'before=$(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')',
    'used_before=$(df -P / | awk \'NR==2{print $3}\')',
    options.includeJournal === false ? 'true' : `journalctl --vacuum-size=${journalMb}M >/dev/null 2>&1 || true`,
    // Only rotated files older than a week; never truncate a live or recent log.
    Array.isArray(options.paths) && options.paths.length
      ? options.paths.filter(item => logSafePath(item)).map(item => `rm -f ${q(item)}`).join('; ') || true
      : `find /var/log -maxdepth 1 -type f \\( -name "*.gz" -o -name "*.old" -o -name "*.1" -o -name "messages-*" -o -name "secure-*" -o -name "maillog-*" -o -name "cron-*" \\) -mtime +${keepDays} -delete 2>/dev/null || true`,
    'after=$(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')',
    'used_after=$(df -P / | awk \'NR==2{print $3}\')',
    'echo "DISK_BEFORE $before"; echo "DISK_AFTER $after"',
    'echo "USED_BEFORE $used_before"; echo "USED_AFTER $used_after"',
    'df -h / | tail -1',
  ].join('; ')
  const result = await ssh(cfg, command, 60_000)
  const read = (key) => {
    const match = result.stdout.match(new RegExp(`^${key} (\\d+)$`, 'm'))
    return match ? Number(match[1]) : null
  }
  return {
    host: cfg.name,
    ok: result.ok,
    before: read('DISK_BEFORE'),
    after: read('DISK_AFTER'),
    freedMb: Math.max(0, Math.round(((read('USED_BEFORE') || 0) - (read('USED_AFTER') || 0)) / 1024)),
    keepDays,
    journalMb,
    detail: clip(result.stdout, 2_000),
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}


const FILE_PREFIXES = ['/etc/nginx/', '/etc/redis', '/etc/my.cnf', '/etc/systemd/system/', '/etc/supervisord.d/', '/etc/supervisor/conf.d/', '/etc/hosts', '/opt/']
const FILE_DENY = [/shadow/, /passwd/, /sudoers/, /\.pem$/, /\.key$/, /id_rsa/]

function fileAllowed(path) {
  const p = String(path || '').trim()
  if (!p.startsWith('/')) return false
  if (FILE_DENY.some(rx => rx.test(p))) return false
  return FILE_PREFIXES.some(prefix => p.startsWith(prefix))
}

async function readRemoteFile(cfg, path) {
  if (!fileAllowed(path)) throw new Error('path is outside the editable configuration area')
  const sizeResult = await ssh(cfg, `stat -c%s ${q(path)} 2>/dev/null || echo 0`, 10_000)
  const size = Number(String(sizeResult.stdout || '0').trim()) || 0
  if (size > 512 * 1024) throw new Error(`文件太大（${Math.round(size / 1024)} KB），面板只编辑 512 KB 以内的配置`)
  const result = await ssh(cfg, `test -f ${q(path)} && base64 -w0 ${q(path)} 2>/dev/null || base64 ${q(path)} 2>/dev/null`, 25_000)
  if (!result.ok) throw new Error(cleanStderr(result.stderr) || 'cannot read file')
  const content = Buffer.from(result.stdout.replace(/\s+/g, ''), 'base64').toString('utf8')
  return { host: cfg.name, path, content: content.slice(0, 200_000), truncated: content.length > 200_000 }
}

async function writeRemoteFile(cfg, path, content) {
  if (!fileAllowed(path)) throw new Error('path is outside the editable configuration area')
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const backup = `${path}.bak.${stamp}`
  const encoded = Buffer.from(String(content), 'utf8').toString('base64')
  const command = [
    `cp -a ${q(path)} ${q(backup)}`,
    `printf %s ${q(encoded)} | base64 -d > ${q(path)}`,
    `echo "BACKUP ${backup}"`,
    'wc -c < ' + q(path),
  ].join(' && ')
  const result = await ssh(cfg, command, 30_000)
  return { host: cfg.name, path, ok: result.ok, backup, bytes: Number(result.stdout.trim().split('\n').pop()) || null, error: result.ok ? '' : cleanStderr(result.stderr) }
}


/**
 * Rule-based diagnosis for one host, in plain language. `question` only nudges
 * which checks are reported first; every check runs on real command output.
 */
/** Ask the harness LLM (the user's default model) to explain the gathered facts. */
async function aiDiagnose(facts, question) {
  try {
    const prompt = [
      '你是服务器运维助手，面对的是不懂技术的用户。',
      '下面是一台服务器的真实检查数据：',
      '-----',
      facts,
      '-----',
      `用户的问题：${question || '这台服务器现在有什么问题？'}`,
      '请用简体中文回答，要求：',
      '1) 第一句直接给结论（正常 / 需要留意 / 有风险），不要客套；',
      '2) 然后用 2-4 条短句说明依据（引用上面的数字）；',
      '3) 最后给 1-3 条建议，每条说明点哪里或做什么；',
      '4) 不要用 Markdown 标题和表格，不要超过 200 字，不要编造数据里没有的信息。',
    ].join('\n')
    const { text } = await llmText(prompt, 1500)
    const trimmed = text.trim()
    if (trimmed.length < 20) return { error: `回答过短（${trimmed.length} 字），可能是模型输出被截断` }
    return { text: trimmed }
  } catch (error) {
    return { error: String(error?.message || error) }
  }
}

async function diagnose(cfg, question = '') {
  const asked = String(question || '')
  const wantSite = /网站|打不开|访问|80|443|nginx|web/i.test(asked)
  const wantSlow = /慢|卡|cpu|负载|load/i.test(asked)

  const status = await statusOf(cfg)
  if (!status.ok) {
    return {
      host: cfg.name,
      alias: cfg.alias || null,
      level: 'bad',
      headline: '连不上这台服务器',
      summary: 'SSH 连接失败，下面的检查都做不了。先把它连上，其他问题才有意义。',
      sections: [{ title: '连接', status: 'bad', detail: cleanStderr(status.stderr) || `exit ${status.code}`, advice: hintFor(cleanStderr(status.stderr), cfg) }],
      actions: [],
      at: new Date().toISOString(),
    }
  }

  const parsed = parseStatus(status.stdout)
  const text = status.stdout
  const inv = await loadInventory(cfg.name)
  const apps = inv?.apps || []
  const ports = inv?.portsParsed || []
  const nginx = apps.find(a => String(a.name).startsWith('nginx'))
  const mysql = apps.find(a => String(a.name).startsWith('mysql'))
  const redis = apps.find(a => String(a.name).startsWith('redis'))
  const has80 = ports.some(p => p.port === 80)
  const has443 = ports.some(p => p.port === 443)
  const memMatch = text.match(/Mem:\s+(\S+)\s+(\S+)\s+(\S+)/)
  const loadMatch = text.match(/load average:\s*([\d.]+)/)

  const sections = []
  const actions = []

  sections.push({
    title: '磁盘',
    status: parsed.diskPercent === null ? 'unknown' : parsed.diskPercent >= 90 ? 'bad' : parsed.diskPercent >= 75 ? 'warn' : 'ok',
    detail: parsed.diskPercent === null ? '没有读到使用率' : `已用 ${parsed.diskPercent}%（/ 分区）`,
    advice: parsed.diskPercent === null ? '' : parsed.diskPercent >= 90 ? '现在几乎写不进去了：日志会丢、数据库可能起不来，建议立刻清理' : parsed.diskPercent >= 75 ? '还没到危险线，但增长下去一两周内会满' : '余量充足',
  })
  if (parsed.diskPercent >= 75) actions.push({ id: 'cleanup', label: '清理日志' })

  sections.push({
    title: '内存',
    status: !memMatch ? 'unknown' : (parseFloat(memMatch[2]) / Math.max(parseFloat(memMatch[1]), 0.001)) >= 0.9 ? 'bad' : (parseFloat(memMatch[2]) / Math.max(parseFloat(memMatch[1]), 0.001)) >= 0.8 ? 'warn' : 'ok',
    detail: memMatch ? `已用 ${memMatch[2]} / 共 ${memMatch[1]}` : '没有读到内存信息',
    advice: memMatch ? (parseFloat(memMatch[2]) / Math.max(parseFloat(memMatch[1]), 0.001)) >= 0.8 ? '内存偏紧，容易出现"服务莫名重启"，可以去应用页看谁在占' : '内存还有余量' : '',
  })

  sections.push({
    title: '服务',
    status: parsed.failedUnits.length ? 'bad' : 'ok',
    detail: parsed.failedUnits.length ? `${parsed.failedUnits.length} 个服务失败：${parsed.failedUnits.slice(0, 3).join('、')}` : '没有失败的 systemd 服务',
    advice: parsed.failedUnits.length ? '失败的服务不会自己恢复，建议逐个看日志再重启' : '',
  })
  if (parsed.failedUnits.length) actions.push({ id: 'goto-service', label: '去应用页处理' })

  const siteStatus = has80 || has443 ? 'ok' : 'warn'
  sections.push({
    title: '网站',
    status: siteStatus,
    detail: [
      has80 ? '80 端口在监听' : '80 端口没监听',
      has443 ? '443（HTTPS）在监听' : '443 没监听',
      nginx ? 'nginx 在运行' : 'nginx 没找到',
    ].join('，'),
    advice: siteStatus === 'ok' ? '网站入口正常' : '网站入口没起来，先确认 nginx 是否启动',
  })
  if (siteStatus !== 'ok' && nginx) actions.push({ id: 'restart:nginx.service', label: '重启 nginx' })

  sections.push({
    title: '数据库 / 缓存',
    status: (mysql ? 'ok' : 'warn') ,
    detail: [mysql ? 'MySQL 在运行' : '没找到 MySQL', redis ? 'Redis 在运行' : '没找到 Redis'].join('，'),
    advice: mysql ? '' : '如果业务用到数据库，这里没找到就要确认它是装在别处还是停了',
  })

  if (wantSlow && loadMatch) {
    sections.push({
      title: '负载',
      status: parseFloat(loadMatch[1]) > 4 ? 'warn' : 'ok',
      detail: `最近一分钟负载 ${loadMatch[1]}`,
      advice: parseFloat(loadMatch[1]) > 4 ? '负载偏高，可能是某个进程在跑重活，去应用页看 CPU' : '负载不高',
    })
  }

  const worst = sections.reduce((acc, item) => {
    const rank = { bad: 3, warn: 2, unknown: 1, ok: 0 }
    return rank[item.status] > rank[acc] ? item.status : acc
  }, 'ok')

  const level = worst
  const headline = level === 'bad' ? '有需要马上处理的问题' : level === 'warn' ? '基本正常，但有一处要留意' : '一切正常'
  const problems = sections.filter(item => item.status === 'bad' || item.status === 'warn')
  const summary = level === 'ok'
    ? '磁盘、内存、服务、网站、数据库都正常，没有需要处理的。'
    : problems.map(item => `${item.title}：${item.detail}`).join('；') + '。'

  const facts = [
    `主机：${cfg.alias ? cfg.alias + '（' + cfg.name + '）' : cfg.name} ${cfg.user || ''}@${cfg.host}`,
    `磁盘：${parsed.diskPercent === null ? '未知' : parsed.diskPercent + '%'}`,
    `内存：${memMatch ? memMatch[2] + '/' + memMatch[1] : '未知'}`,
    `负载：${loadMatch ? loadMatch[1] : '未知'}`,
    `失败服务：${parsed.failedUnits.length ? parsed.failedUnits.join('、') : '无'}`,
    `网站端口：${has80 ? '80 ' : ''}${has443 ? '443 ' : ''}${has80 || has443 ? '' : '未监听'}`,
    `应用：${apps.slice(0, 8).map(a => a.name).join('、') || '未采集'}`,
  ].join('\n')
  const aiResult = await aiDiagnose(facts, question)
  return {
    host: cfg.name,
    alias: cfg.alias || null,
    level,
    headline,
    summary,
    sections,
    actions,
    ai: aiResult?.text ?? null,
    aiError: aiResult?.error ?? null,
    at: new Date().toISOString(),
  }
}


/** Directory sizes one level below `path`, largest last. */
async function diskUsage(cfg, path = '/') {
  const safe = String(path || '/').replace(/[;&|`$><\n]/g, '')
  const result = await ssh(cfg, `du -xh --max-depth=1 ${q(safe)} 2>/dev/null | sort -h | tail -25`, 45_000)
  const rows = String(result.stdout || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [size, ...rest] = line.split('\t')
      return { size, path: rest.join('\t') }
    })
    .filter(row => row.path)
  return { host: cfg.name, path: safe, ok: result.ok, rows: rows.reverse(), error: result.ok ? '' : cleanStderr(result.stderr) }
}

/** Top processes by CPU. */
async function processList(cfg, sort = 'cpu', limit = 20) {
  const key = sort === 'mem' ? '-%mem' : '-%cpu'
  const command = `ps -eo pid,user,%cpu,%mem,etime,args --sort=${key} 2>/dev/null | head -${Math.min(Math.max(Number(limit) || 20, 5), 50)}`
  const result = await ssh(cfg, command, 20_000)
  const rows = String(result.stdout || '').split('\n').slice(1).map(line => {
    const match = line.trim().match(/^(\d+)\s+(\S+)\s+([\d.]+)\s+([\d.]+)\s+(\S+)\s+(.*)$/)
    if (!match) return null
    return { pid: Number(match[1]), user: match[2], cpu: Number(match[3]), mem: Number(match[4]), uptime: match[5], cmd: match[6].slice(0, 120) }
  }).filter(Boolean)
  return { host: cfg.name, ok: result.ok, rows, error: result.ok ? '' : cleanStderr(result.stderr) }
}

/** Send one signal to a pid (TERM by default). */
async function killProcess(cfg, pid, signal = 'TERM') {
  const safeSignal = ['TERM', 'KILL', 'HUP', 'STOP', 'CONT'].includes(String(signal).toUpperCase()) ? String(signal).toUpperCase() : 'TERM'
  if (!/^\d+$/.test(String(pid))) throw new Error('pid must be a number')
  const result = await ssh(cfg, `kill -${safeSignal} ${Number(pid)} 2>&1; echo EXIT:$?`, 15_000)
  return { host: cfg.name, pid: Number(pid), signal: safeSignal, ...summary(result, cfg) }
}

/** Last N lines from a journal unit or a log file. */
async function tailLog(cfg, source, lines = 200, filters = {}) {
  const n = Math.min(Math.max(Number(lines) || 200, 20), 2000)
  const raw = String(source || '')
  const since = Math.max(0, Math.min(Number(filters.sinceMinutes) || 0, 7 * 24 * 60))
  const grep = String(filters.grep || '').trim().slice(0, 120).replace(/[^\p{L}\p{N} ._@:/=#-]/gu, '')
  const level = ['error', 'warn'].includes(filters.level) ? filters.level : ''
  const filters_chain = []
  if (grep) filters_chain.push(`grep -i -- ${q(grep)}`)
  if (level === 'error') filters_chain.push(`grep -iE 'ERROR|CRITICAL|FATAL|Exception|Traceback'`)
  if (level === 'warn') filters_chain.push(`grep -iE 'WARN|WARNING'`)
  const pipeline = filters_chain.length ? ` | ${filters_chain.join(' | ')}` : ''

  if (raw.startsWith('pid:') || raw.startsWith('jar:')) {
    const result = await tailProcessLog(cfg, raw, n)
    const matcher = new RegExp(grep ? grep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '.', 'i')
    const levelRe = level === 'error' ? /error|critical|fatal|exception|traceback/i
      : level === 'warn' ? /warn/i
        : null
    const kept = String(result.lines || '').split('\n').filter(line => line && matcher.test(line) && (!levelRe || levelRe.test(line)))
    return {
      ...result,
      lines: kept.join('\n').slice(0, 120_000),
      count: kept.length,
      filtered: Boolean(grep || level),
    }
  }

  let command
  if (raw.startsWith('file:')) {
    const path = raw.slice(5)
    if (!/^\/[A-Za-z0-9._\/-]+$/.test(path)) throw new Error('bad log path')
    command = `tail -n ${n} ${q(path)} 2>&1${pipeline} | tail -n ${n}`
  } else {
    const unit = raw.replace(/[^A-Za-z0-9@._:-]/g, '')
    const sinceArg = since > 0 ? ` --since "-${since} min"` : ''
    command = `journalctl -u ${unit} -n ${n}${sinceArg} --no-pager 2>&1${pipeline} | tail -n ${n}`
  }
  const result = await ssh(cfg, command, 30_000)
  const text = String(result.stdout || '')
  return {
    host: cfg.name,
    source: raw,
    ok: result.ok,
    lines: text.slice(0, 120_000),
    count: text ? text.split('\n').filter(Boolean).length : 0,
    filtered: Boolean(grep || level),
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

/** Candidate log sources: units, nginx logs, java apps, common files. */
async function logSources(cfg) {
  const groups = []
  const units = await ssh(cfg, "systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk '{print $1}' | head -80; true", 25_000)
  const unitList = String(units.stdout || '').split('\n').map(line => line.trim()).filter(Boolean)
  if (unitList.length) groups.push({ label: '系统服务（journalctl）', items: unitList.map(unit => ({ value: unit, label: unit })) })

  const files = await ssh(cfg, "ls -1 /var/log/nginx/*.log /var/log/messages /var/log/syslog /var/log/*.log 2>/dev/null | sort -u | head -40; true", 25_000)
  const fileList = String(files.stdout || '').split('\n').map(line => line.trim()).filter(Boolean)
  if (fileList.length) groups.push({ label: '日志文件', items: fileList.map(path => ({ value: `file:${path}`, label: path })) })

  const jars = await ssh(cfg, "pgrep -af java 2>/dev/null | grep -o '[^ ]*\.jar' | sort -u | head -10; true", 20_000)
  const jarList = String(jars.stdout || '').split('\n').map(line => line.trim()).filter(Boolean)
  if (jarList.length) groups.push({ label: 'Java 应用（跨重启跟踪）', items: jarList.map(jar => ({ value: `jar:${jar}`, label: jar })) })

  return { host: cfg.name, groups }
}

/**
 * Log for a bare PID (java processes have no unit name).
 * Uses the owning systemd unit when there is one, otherwise tails the newest
 * .log/.out file the process actually has open.
 */
async function tailProcessLog(cfg, source, lines = 200) {
  const n = Math.min(Math.max(Number(lines) || 200, 20), 1000)
  const raw = String(source || '')

  let pid = 0
  if (raw.startsWith('jar:')) {
    const jar = raw.slice(4).trim()
    if (!/^[A-Za-z0-9._@/-]+$/.test(jar)) throw new Error('bad jar name')
    const found = await ssh(cfg, `for p in $(pgrep -f -- ${q(jar)} 2>/dev/null); do c=$(tr '\\0' ' ' < /proc/$p/cmdline 2>/dev/null); case "$c" in *java*) echo "$p"; break;; esac; done`, 20_000)
    pid = Number(String(found.stdout || '').trim())
    if (!pid) {
      return {
        host: cfg.name, source: raw, resolved: '', via: 'none', missing: true, ok: false, lines: '',
        error: `没有找到正在运行 ${jar} 的进程。应用可能没在跑，或启动方式已变（不再带 -jar）。到「应用」页点「重新扫描」看看当前进程。`,
      }
    }
  } else {
    pid = Number(raw.slice(4))
    if (!Number.isInteger(pid) || pid <= 0) throw new Error('a valid pid is required')
  }

  // One round trip: an existing pid's unit, or a marker when the pid is gone.
  const probe = await ssh(cfg, `if [ -d /proc/${pid} ]; then ps -o unit= -p ${pid} 2>/dev/null | tr -d ' \\n'; else echo '__GONE__'; fi`, 20_000)
  const probed = String(probe.stdout || '').trim()
  if (probed === '__GONE__') {
    return {
      host: cfg.name, source: raw, resolved: '', via: 'none', missing: true, ok: false, lines: '',
      error: `PID ${pid} 已经不存在了（应用可能重启过）。到「应用」页点「重新扫描」取最新的进程；如果这个应用会重启，改用 jar 名定位更稳。`,
    }
  }

  if (probed && probed !== '-' && !probed.startsWith('session-') && !probed.includes(' ')) {
    const res = await ssh(cfg, `journalctl -u ${probed} -n ${n} --no-pager 2>&1`, 25_000)
    const body = String(res.stdout || '')
    const meaningful = body.split('\n').filter(line => line.trim() && !line.startsWith('--')).length > 0
    if (res.ok && meaningful) {
      return { host: cfg.name, source: raw, resolved: probed, via: 'journal', ok: true, lines: body.slice(0, 60_000), error: '' }
    }
  }

  const scan = await ssh(
    cfg,
    `for f in /proc/${pid}/fd/*; do t=$(readlink "$f" 2>/dev/null); case "$t" in *.log|*.out) [ -f "$t" ] && printf '%s\\n' "$t";; esac; done 2>/dev/null | sort -u | head -20`,
    20_000,
  )
  const files = String(scan.stdout || '').split('\n').map(s => s.trim()).filter(f => f.startsWith('/'))
  if (files.length === 0) {
    return {
      host: cfg.name, source: raw, resolved: '', via: 'none', ok: false, lines: '',
      error: `PID ${pid} 不是 systemd 服务，也没有打开 .log / .out 文件。请到「文件」页找到日志路径，再在来源里填 file:/var/log/xxx.log`,
    }
  }

  const quoted = files.map(f => q(f)).join(' ')
  const newest = await ssh(cfg, `ls -1t ${quoted} 2>/dev/null | head -1`, 20_000)
  const picked = String(newest.stdout || '').split('\n')[0].trim() || files[0]
  const res = await ssh(cfg, `tail -n ${n} ${q(picked)} 2>&1`, 25_000)
  return {
    host: cfg.name, source: raw, resolved: picked, via: 'file',
    ok: res.ok, lines: String(res.stdout || '').slice(0, 60_000),
    error: res.ok ? '' : cleanStderr(res.stderr),
  }
}

/** TLS certificate expiry for a domain (checked from the host itself). */
async function sslCheck(cfg, domain) {
  const host = String(domain || '').replace(/[^A-Za-z0-9.-]/g, '')
  if (!host) throw new Error('domain is required')
  const command = `echo | timeout 12 openssl s_client -servername ${host} -connect ${host}:443 2>/dev/null | openssl x509 -noout -subject -issuer -dates 2>/dev/null`
  const result = await ssh(cfg, command, 25_000)
  const text = String(result.stdout || '')
  const notAfter = (text.match(/notAfter=(.+)/) || [])[1] || ''
  const expire = notAfter ? new Date(notAfter) : null
  const days = expire && !Number.isNaN(expire.getTime()) ? Math.round((expire.getTime() - Date.now()) / 86_400_000) : null
  return {
    host: cfg.name,
    domain: host,
    ok: result.ok && Boolean(text.trim()),
    subject: (text.match(/subject=(.+)/) || [])[1] || '',
    issuer: (text.match(/issuer=(.+)/) || [])[1] || '',
    notAfter,
    daysLeft: days,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}


const FS_DENY = [/^\/$/, /^\/etc$/, /^\/boot/, /^\/dev/, /^\/proc/, /^\/sys/, /^\/bin/, /^\/sbin/, /^\/lib/, /^\/usr$/, /shadow/, /passwd$/, /sudoers/]

function fsSafePath(path) {
  const p = String(path || '').trim()
  if (!p.startsWith('/')) throw new Error('path must be absolute')
  if (FS_DENY.some(rx => rx.test(p))) throw new Error(`refusing to touch ${p}`)
  return p
}

/** Directory listing with size and mtime. */
async function listDir(cfg, path) {
  const dir = String(path || '/').trim() || '/'
  const result = await ssh(cfg, `ls -la --time-style=+%Y-%m-%dT%H:%M ${q(dir)} 2>/dev/null`, 20_000)
  if (!result.ok) {
    return { host: cfg.name, path: dir, ok: false, entries: [], error: cleanStderr(result.stderr) || 'cannot list directory' }
  }
  const entries = String(result.stdout).split('\n').slice(1).map(line => {
    const m = line.match(/^([dl-])([rwxsStT-]{9})\.?\s+(\d+)\s+(\S+)\s+(\S+)\s+(\d+)\s+(\S+)\s+(.*)$/)
    if (!m) return null
    const name = m[8]
    if (!name || name === '.' || name === '..') return null
    return {
      name,
      dir: m[1] === 'd',
      link: m[1] === 'l',
      type: m[1] === 'd' ? '文件夹' : m[1] === 'l' ? '链接' : '文件',
      perm: `${m[1]}${m[2]}`,
      size: Number(m[6]),
      owner: m[4],
      group: m[5],
      mtime: m[7].replace('T', ' '),
      path: dir === '/' ? `/${name}` : `${dir}/${name}`,
    }
  }).filter(Boolean).sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name))
  return { host: cfg.name, path: dir, ok: true, entries, error: '' }
}

/** Read a file as base64 (bounded). */
async function downloadFile(cfg, path, limitMb = 8) {
  const target = fsSafePath(path)
  const sizeResult = await ssh(cfg, `stat -c%s ${q(target)} 2>/dev/null || echo 0`, 10_000)
  const size = Number(String(sizeResult.stdout || '0').trim()) || 0
  if (size > limitMb * 1024 * 1024) throw new Error(`file is ${Math.round(size / 1048576)} MB; the panel downloads at most ${limitMb} MB`)
  const result = await ssh(cfg, `base64 -w0 ${q(target)} 2>/dev/null || base64 ${q(target)}`, 60_000)
  if (!result.ok) throw new Error(cleanStderr(result.stderr) || 'cannot read file')
  return { host: cfg.name, path: target, size, base64: String(result.stdout).replace(/\s+/g, '') }
}

/** Write a base64 payload, backing up an existing file. */
async function uploadFile(cfg, path, base64, limitMb = 8) {
  const target = fsSafePath(path)
  const size = Math.floor((String(base64).length * 3) / 4)
  if (size > limitMb * 1024 * 1024) throw new Error(`payload is ${Math.round(size / 1048576)} MB; the panel uploads at most ${limitMb} MB`)
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const command = [
    `if [ -f ${q(target)} ]; then cp -a ${q(target)} ${q(target + '.bak.' + stamp)}; fi`,
    `mkdir -p $(dirname ${q(target)})`,
    `printf %s ${q(String(base64))} | base64 -d > ${q(target)}`,
    `echo "SIZE $(stat -c%s ${q(target)})"`,
  ].join(' && ')
  const result = await ssh(cfg, command, 90_000)
  const sizeLine = String(result.stdout || '').match(/SIZE (\d+)/)
  return { host: cfg.name, path: target, ok: result.ok, bytes: sizeLine ? Number(sizeLine[1]) : null, error: result.ok ? '' : cleanStderr(result.stderr) }
}

/** mkdir / delete inside a safe path. Delete needs confirm. */

/** Read a text file for the editor (bounded, binary-safe). */
async function readTextFile(cfg, path) {
  const target = fsSafePath(path)
  const sizeResult = await ssh(cfg, `stat -c%s ${q(target)} 2>/dev/null || echo 0`, 10_000)
  const size = Number(String(sizeResult.stdout || '0').trim()) || 0
  if (size > 512 * 1024) throw new Error(`文件有 ${Math.round(size / 1024)} KB，超过 512 KB，面板不展开编辑`)
  const result = await ssh(cfg, `base64 -w0 ${q(target)} 2>/dev/null || base64 ${q(target)} 2>/dev/null`, 25_000)
  if (!result.ok) throw new Error(cleanStderr(result.stderr) || '无法读取文件')
  const buffer = Buffer.from(String(result.stdout).replace(/\s+/g, ''), 'base64')
  if (buffer.includes(0)) return { host: cfg.name, path: target, size, binary: true, content: '' }
  return { host: cfg.name, path: target, size, binary: false, content: buffer.toString('utf8').slice(0, 400_000) }
}

/** Write a text file after backing the old one up. */
async function writeTextFile(cfg, path, content) {
  const target = fsSafePath(path)
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const backup = `${target}.bak.${stamp}`
  const encoded = Buffer.from(String(content ?? ''), 'utf8').toString('base64')
  const command = [
    `cp -a ${q(target)} ${q(backup)} 2>/dev/null || true`,
    `printf %s ${q(encoded)} | base64 -d > ${q(target)}`,
    `echo BACKUP ${backup}`,
    `wc -c < ${q(target)}`,
  ].join('\n')
  const result = await ssh(cfg, command, 60_000)
  return {
    host: cfg.name,
    path: target,
    ok: result.ok,
    backup,
    bytes: Number(String(result.stdout || '').trim().split('\n').pop()) || null,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

async function fsAction(cfg, action, path, confirm, extra = {}) {
  const primary = (Array.isArray(extra.paths) && extra.paths.length ? extra.paths[0] : path) || ''
  const target = primary ? fsSafePath(primary) : ''
  if (action === 'mkdir') {
    const result = await ssh(cfg, `mkdir -p ${q(target)} && echo OK`, 20_000)
    return { host: cfg.name, action, path: target, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  if (action === 'chmod') {
    const mode = String(extra.mode || '').trim()
    if (!/^[0-7]{3,4}$/.test(mode) && !/^[ugoa]{1,3}[+-][rwxXst]{1,3}$/.test(mode)) {
      throw new Error('权限格式应为 644 这样的数字，或 u+x 这样的符号')
    }
    const targets = (Array.isArray(extra.paths) && extra.paths.length ? extra.paths : [path]).map(item => fsSafePath(item))
    const result = await ssh(cfg, targets.map(item => `chmod ${mode} ${q(item)}`).join(' && ') + ' && echo OK', 30_000)
    return { host: cfg.name, action, paths: targets, mode, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  if (action === 'compress') {
    const paths = (Array.isArray(extra.paths) ? extra.paths : [path]).map(item => fsSafePath(item))
    if (paths.length === 0) throw new Error('先选中要压缩的文件')
    const format = extra.format === 'zip' ? 'zip' : 'tar.gz'
    const archive = fsSafePath(extra.archive || `${paths[0]}.tar.gz`)
    const base = archive.replace(/\/[^/]+$/, '') || '/'
    const names = paths.map(item => q(item.slice(item.lastIndexOf('/') + 1))).join(' ')
    const command = format === 'zip'
      ? `cd ${q(base)} && zip -qr ${q(archive.slice(archive.lastIndexOf('/') + 1))} ${names} && echo OK`
      : `tar -czf ${q(archive)} -C ${q(paths[0].replace(/\/[^/]+$/, '') || '/')} ${names} && echo OK`
    const result = await ssh(cfg, command, 300_000)
    return { host: cfg.name, action, archive, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  if (action === 'extract') {
    const archive = fsSafePath(path)
    const target = fsSafePath(extra.target || archive.replace(/\/[^/]+$/, '') || '/')
    const isZip = /\.zip$/i.test(archive)
    const command = isZip
      ? `mkdir -p ${q(target)} && unzip -o ${q(archive)} -d ${q(target)} 2>&1 | tail -3`
      : `mkdir -p ${q(target)} && tar -xzf ${q(archive)} -C ${q(target)} 2>&1 | tail -3 && echo OK`
    const result = await ssh(cfg, command, 300_000)
    return { host: cfg.name, action, archive, target, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  if (action === 'rename') {
    const to = fsSafePath(path)
    const result = await ssh(cfg, `mv ${q(target)} ${q(to)} && echo OK`, 20_000)
    return { host: cfg.name, action, path: to, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  if (action === 'delete') {
    if (confirm !== true) throw new Error('deleting needs confirm=true')
    const targets = (Array.isArray(extra.paths) && extra.paths.length ? extra.paths : [path]).map(item => fsSafePath(item))
    const result = await ssh(cfg, targets.map(item => `rm -rf ${q(item)}`).join(' && ') + ' && echo OK', 120_000)
    return { host: cfg.name, action, paths: targets, ok: result.ok, error: result.ok ? '' : cleanStderr(result.stderr) }
  }
  throw new Error(`unknown action ${action}`)
}


/** Per-host connection facts, merged into state.json by patchState. */
async function loadConnections() {
  const state = await loadState()
  return state.connections ?? {}
}

async function recordConnection(host, ok, ms, error) {
  const state = await loadState()
  const previous = state.connections?.[host] ?? {}
  const connections = {
    ...(state.connections ?? {}),
    [host]: {
      ok,
      at: new Date().toISOString(),
      ms,
      error: ok ? '' : String(error || '').slice(0, 300),
      failures: ok ? 0 : (previous.failures ?? 0) + 1,
    },
  }
  await patchState({ connections })
  return connections[host]
}

/** Wrap ssh() so every call updates the per-host connection record. */
async function sshTracked(cfg, command, timeoutMs) {
  const started = Date.now()
  try {
    const result = await ssh(cfg, command, timeoutMs)
    await recordConnection(cfg.name, result.ok, Date.now() - started, result.ok ? '' : cleanStderr(result.stderr))
    return result
  } catch (error) {
    await recordConnection(cfg.name, false, Date.now() - started, String(error?.message || error))
    throw error
  }
}

/** Explicit connection test: one round trip and its latency. */
async function testConnection(cfg) {
  const started = Date.now()
  const result = await ssh(cfg, 'echo ok', 12_000)
  const ms = Date.now() - started
  const record = await recordConnection(cfg.name, result.ok, ms, result.ok ? '' : cleanStderr(result.stderr))
  return { host: cfg.name, alias: cfg.alias || null, ok: result.ok, ms, error: record.error, auth: await authKind(cfg) }
}

async function authKind(cfg) {
  return (await hasPassword(cfg.name)) ? 'password' : 'key'
}

/** Append this machine's public key to the host's authorized_keys. */
async function installKey(cfg) {
  const pubPath = join(homedir(), '.ssh', 'id_ed25519.pub')
  let pub
  try {
    pub = (await readFile(pubPath, 'utf8')).trim()
  } catch {
    throw new Error('no ~/.ssh/id_ed25519.pub on this machine; create one with ssh-keygen first')
  }
  if (!pub.startsWith('ssh-')) throw new Error('public key file does not look like an SSH key')
  const command = [
    'mkdir -p ~/.ssh && chmod 700 ~/.ssh',
    `grep -qxF ${q(pub)} ~/.ssh/authorized_keys 2>/dev/null || echo ${q(pub)} >> ~/.ssh/authorized_keys`,
    'chmod 600 ~/.ssh/authorized_keys',
    'grep -c . ~/.ssh/authorized_keys',
  ].join(' && ')
  const result = await ssh(cfg, command, 20_000)
  return { host: cfg.name, ok: result.ok, keys: Number(String(result.stdout || '').trim().split('\n').pop()) || null, error: result.ok ? '' : cleanStderr(result.stderr) }
}


/* ---------- interactive SSH terminal (PTY) ---------- */

const termSessions = new Map()
let termSeq = 0

function termSsh2() {
  const ssh2 = loadSsh2()
  if (!ssh2) throw new Error('ssh2 is not available in this profile; install it to use the terminal')
  return ssh2
}

async function openTerminal(cfg, cols = 120, rows = 30) {
  const password = await readPassword(cfg.name)
  const id = `t${++termSeq}-${Date.now()}`
  const session = { id, host: cfg.name, buffer: '', seq: 0, closed: false, conn: null, stream: null, child: null, args: [] }
  const size = { cols: Math.max(40, Number(cols) || 120), rows: Math.max(10, Number(rows) || 30) }

  const args = [
    '-tt',
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=8',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ServerAliveInterval=15',
    '-o', 'ServerAliveCountMax=3',
    // A terminal must own its connection: sharing the ControlMaster socket with
    // the panel's short commands means the session dies when that master closes
    // ("Shared connection to ... closed").
    '-o', 'ControlMaster=no',
    '-o', 'ControlPath=none',
    '-o', 'TCPKeepAlive=yes',
  ]
  if (cfg.port) args.push('-p', String(cfg.port))
  if (cfg.key) args.push('-i', cfg.key)
  args.push(`${cfg.user ? cfg.user + '@' : ''}${cfg.host}`)

  if (!password) {
    // Key / agent authentication: a real PTY comes from ssh -tt through pipes.
    const child = spawn('ssh', args, { env: { ...process.env, TERM: 'xterm-256color' } })
    session.child = child
    child.stdout.on('data', (chunk) => {
      session.buffer += chunk.toString('utf8')
      session.seq += 1
      if (session.buffer.length > 200_000) session.buffer = session.buffer.slice(-120_000)
    })
    child.stderr.on('data', (chunk) => { session.buffer += chunk.toString('utf8') })
    child.on('close', () => { session.closed = true })
    child.on('error', () => { session.closed = true })
    termSessions.set(id, session)
    return { id, host: cfg.name, seq: session.seq, transport: 'key' }
  }

  const ssh2 = termSsh2()
  await new Promise((resolve, reject) => {
    const conn = new ssh2.Client()
    session.conn = conn
    const timer = setTimeout(() => reject(new Error('terminal connect timeout')), 15_000)
    conn.on('ready', () => {
      clearTimeout(timer)
      conn.shell({ term: 'xterm-256color', ...size }, (error, stream) => {
        if (error) return reject(error)
        session.stream = stream
        stream.on('data', (chunk) => {
          session.buffer += chunk.toString('utf8')
          session.seq += 1
          if (session.buffer.length > 200_000) session.buffer = session.buffer.slice(-120_000)
        })
        stream.stderr.on('data', (chunk) => { session.buffer += chunk.toString('utf8') })
        stream.on('close', () => { session.closed = true; try { conn.end() } catch {} })
        resolve()
      })
    })
    conn.on('error', (error) => { clearTimeout(timer); reject(error) })
    conn.connect({
      host: cfg.host,
      port: Number(cfg.port || 22),
      username: cfg.user || process.env.USER,
      password,
      readyTimeout: 15_000,
      keepaliveInterval: 15_000,
    })
  })

  termSessions.set(id, session)
  return { id, host: cfg.name, seq: session.seq, transport: 'password' }
}

function terminalPoll(id, since = 0) {
  const session = termSessions.get(id)
  if (!session) return { error: 'session not found', closed: true }
  const offset = Math.max(0, Math.min(Number(since) || 0, session.buffer.length))
  return {
    data: session.buffer.slice(offset),
    offset: session.buffer.length,
    seq: session.seq,
    closed: session.closed,
  }
}

function terminalInput(id, data) {
  const session = termSessions.get(id)
  if (!session) throw new Error('terminal session is not open')
  if (session.child) session.child.stdin.write(String(data))
  else if (session.stream) session.stream.write(String(data))
  else throw new Error('terminal session is not open')
  return { ok: true }
}

function terminalResize(id, cols, rows) {
  const session = termSessions.get(id)
  if (!session) throw new Error('terminal session is not open')
  if (session.stream) session.stream.setWindow(Math.max(20, Number(rows) || 30), Math.max(40, Number(cols) || 120))
  return { ok: true }
}

function terminalClose(id) {
  const session = termSessions.get(id)
  if (session) {
    try { session.stream?.end() } catch {}
    try { session.conn?.end() } catch {}
    try { session.child?.kill() } catch {}
    termSessions.delete(id)
  }
  return { ok: true }
}



/** Run a remote command with a binary stdin payload (large data never goes in argv). */
async function sshStdin(cfg, command, buffer, timeoutMs = 180_000) {
  const password = await readPassword(cfg.name)
  if (password) {
    const ssh2 = loadSsh2()
    if (!ssh2) throw new Error('ssh2 is not available in this profile')
    const conn = new ssh2.Client()
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { try { conn.end() } catch {} ; reject(new Error('command timeout')) }, timeoutMs)
      conn.on('ready', () => {
        conn.exec(command, (error, stream) => {
          if (error) { clearTimeout(timer); reject(error); return }
          let stdout = ''
          let stderr = ''
          stream.on('data', chunk => { stdout += chunk.toString('utf8') })
          stream.stderr.on('data', chunk => { stderr += chunk.toString('utf8') })
          stream.on('close', (code) => {
            clearTimeout(timer)
            try { conn.end() } catch {}
            resolve({ ok: code === 0, code: code ?? 0, stdout, stderr })
          })
          stream.end(buffer)
        })
      })
      conn.on('error', (error) => { clearTimeout(timer); reject(error) })
      conn.connect({
        host: cfg.host,
        port: Number(cfg.port || 22),
        username: cfg.user || process.env.USER,
        password,
        readyTimeout: 15_000,
      })
    })
  }

  const args = [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=8',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ServerAliveInterval=15',
  ]
  if (cfg.port) args.push('-p', String(cfg.port))
  if (cfg.key) args.push('-i', cfg.key)
  args.push(`${cfg.user ? cfg.user + '@' : ''}${cfg.host}`, command)

  return await new Promise((resolve, reject) => {
    const child = spawn('ssh', args, { env: { ...process.env } })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => { try { child.kill() } catch {} ; reject(new Error('command timeout')) }, timeoutMs)
    child.stdout.on('data', chunk => { stdout += chunk.toString('utf8') })
    child.stderr.on('data', chunk => { stderr += chunk.toString('utf8') })
    child.on('error', (error) => { clearTimeout(timer); reject(error) })
    child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, code: code ?? 0, stdout, stderr }) })
    child.stdin.on('error', () => { /* remote may close early */ })
    child.stdin.end(buffer)
  })
}

/* ---------- chunked upload / download for progress and resume ---------- */

const CHUNK_MAX = 8 * 1024 * 1024

/** Bytes already written to <path>.part, for resumable uploads. */
async function uploadStatus(cfg, path) {
  const target = fsSafePath(path)
  const result = await ssh(cfg, `stat -c%s ${q(target + '.part')} 2>/dev/null || echo 0`, 10_000)
  return { host: cfg.name, path: target, bytes: Number(String(result.stdout || '0').trim()) || 0 }
}

/** Append one base64 chunk at the given offset of <path>.part. */
async function uploadChunk(cfg, path, offset, base64) {
  const target = fsSafePath(path)
  const part = `${target}.part`
  const expected = Number(offset) || 0
  const buffer = Buffer.from(String(base64 || ''), 'base64')
  if (buffer.length === 0) return { host: cfg.name, ok: true, bytes: expected }
  if (buffer.length > CHUNK_MAX) throw new Error('chunk too large')
  const command = [
    `size=$(stat -c%s ${q(part)} 2>/dev/null || echo 0)`,
    `if [ "$size" -ne ${expected} ]; then echo "OFFSET_MISMATCH $size"; exit 3; fi`,
    `cat >> ${q(part)}`,
    `stat -c%s ${q(part)}`,
  ].join('\n')
  const result = await sshStdin(cfg, command, buffer, 180_000)
  if (result.code === 3) {
    return { host: cfg.name, ok: false, offsetMismatch: true, error: cleanStderr(result.stderr).trim() || 'offset mismatch' }
  }
  return {
    host: cfg.name,
    ok: result.ok,
    bytes: Number(String(result.stdout || '').trim().split('\n').pop()) || 0,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

/** Move <path>.part into place, backing up the previous file first. */
async function uploadFinish(cfg, path) {
  const target = fsSafePath(path)
  const part = `${target}.part`
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const command = [
    `test -f ${q(part)} || { echo MISSING_PART; exit 4; }`,
    `cp -a ${q(target)} ${q(`${target}.bak.${stamp}`)} 2>/dev/null || true`,
    `mv -f ${q(part)} ${q(target)} && echo OK`,
    `stat -c%s ${q(target)}`,
  ].join('\n')
  const result = await ssh(cfg, command, 60_000)
  return {
    host: cfg.name,
    ok: result.ok && Number(String(result.stdout || '').trim().split('\n').pop()) >= 0,
    bytes: Number(String(result.stdout || '').trim().split('\n').pop()) || 0,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}

/** A byte range of a file as base64, so the browser can show progress. */
async function downloadChunk(cfg, path, offset, length) {
  const target = fsSafePath(path)
  const start = Math.max(0, Number(offset) || 0)
  const count = Math.min(CHUNK_MAX, Math.max(1, Number(length) || CHUNK_MAX))
  const sizeResult = await ssh(cfg, `stat -c%s ${q(target)} 2>/dev/null || echo 0`, 10_000)
  const size = Number(String(sizeResult.stdout || '0').trim()) || 0
  const result = await ssh(cfg, `dd if=${q(target)} bs=1 skip=${start} count=${count} 2>/dev/null | base64 -w0`, 180_000)
  if (!result.ok) throw new Error(cleanStderr(result.stderr) || 'cannot read file')
  return { host: cfg.name, path: target, size, offset: start, base64: String(result.stdout || '').replace(/\s+/g, '') }
}


/* ---------- monitor templates and bulk onboarding ---------- */

function templatesFile() { return join(kitDir(), 'templates.json') }

async function loadTemplates() {
  const data = await loadJsonFile('templates.json', { templates: [] })
  return Array.isArray(data.templates) ? data : { templates: [] }
}

async function saveTemplates(all) {
  await saveJsonFile('templates.json', all)
}

/** Normalise one monitor-ish item, dropping anything unusable. */
function sanitizeMonitorItem(item) {
  if (!item) return null
  const type = ['http', 'port', 'process', 'service', 'script'].includes(item.type) ? item.type : null
  if (!type) return null
  const target = String(item.target ?? '').trim().slice(0, 200)
  const script = item.script ? String(item.script).slice(0, 4000) : ''
  if (type === 'script' ? !script : !target) return null
  return {
    type,
    target,
    label: String(item.label ?? '').trim().slice(0, 40),
    intervalMinutes: Math.max(1, Math.min(Number(item.intervalMinutes) || 5, 1440)),
    maxAttempts: Math.max(1, Math.min(Number(item.maxAttempts) || 3, 10)),
    ...(script ? { script, language: ['shell', 'python', 'js'].includes(item.language) ? item.language : 'shell' } : {}),
  }
}

/**
 * Add several monitors at once, skipping ones that already watch the same
 * type+target, then run each new monitor once so the panel has a result.
 */
async function addMonitorsBulk(cfg, items) {
  const all = await loadMonitors()
  const list = all[cfg.name] || []
  const seen = new Set(list.map(item => `${item.type}|${item.target}`))
  const created = []
  const skipped = []

  for (const raw of items || []) {
    const item = sanitizeMonitorItem(raw)
    if (!item) continue
    const key = `${item.type}|${item.target}`
    if (seen.has(key)) { skipped.push(item); continue }
    seen.add(key)
    const monitor = { id: `m${Date.now().toString(36)}${created.length}`, createdAt: new Date().toISOString(), ...item }
    try {
      const result = await runMonitor(cfg, monitor)
      monitor.last = result
      monitor.lastOk = result.ok
      monitor.attempts = 0
    } catch (error) {
      monitor.last = { at: new Date().toISOString(), ok: false, level: 'unknown', ms: 0, detail: String(error?.message || error) }
      monitor.lastOk = false
    }
    created.push(monitor)
  }

  all[cfg.name] = [...list, ...created]
  await saveMonitors(all)
  return { host: cfg.name, created, skipped, monitors: all[cfg.name] }
}

/** Apply one template to one or more hosts. */
async function applyTemplate(template, hosts) {
  const results = []
  const configs = (await loadHosts()).hosts.filter(cfg => hosts.includes(cfg.name))
  for (const cfg of configs) {
    try {
      results.push(await addMonitorsBulk(cfg, template.items))
    } catch (error) {
      results.push({ host: cfg.name, created: [], skipped: [], error: String(error?.message || error) })
    }
  }
  return { template: template.name, results }
}


/* ---------- business services (a few checks presented as one) ---------- */

async function loadServices() {
  const data = await loadJsonFile('services.json', { services: [] })
  return Array.isArray(data.services) ? data : { services: [] }
}

async function saveServices(all) {
  await saveJsonFile('services.json', all)
}

const LEVEL_RANK = { ok: 0, unknown: 1, warn: 2, crit: 3 }

function monitorLevelFor(monitor) {
  if (!monitor?.last) return 'unknown'
  const interval = Math.max(1, Number(monitor.intervalMinutes) || 5) * 60_000
  if (Date.now() - new Date(monitor.last.at || 0).getTime() > interval * 3) return 'unknown'
  if (monitor.lastOk === true) return 'ok'
  return monitor.last.level || 'crit'
}

/** Services for one host with their worst member state. */
async function servicesFor(host) {
  const all = await loadServices()
  const monitorsAll = await loadMonitors()
  const list = (monitorsAll[host] || [])
  return all.services.filter(service => service.host === host).map(service => {
    const members = list.filter(monitor => service.ids.includes(monitor.id))
    const levels = members.map(monitorLevelFor)
    const worst = levels.reduce((acc, level) => (LEVEL_RANK[level] > LEVEL_RANK[acc] ? level : acc), 'ok')
    return {
      ...service,
      level: members.length ? worst : 'unknown',
      members: members.map(monitor => ({ id: monitor.id, label: monitor.label || monitor.target, level: monitorLevelFor(monitor), detail: monitor.last?.detail || '' })),
    }
  })
}


/* ---------- audit trail: who did what, when, and whether it worked ---------- */

function auditFile() { return join(kitDir(), 'audit.json') }

async function loadAudit() {
  const data = await loadJsonFile('audit.json', { entries: [] })
  return Array.isArray(data.entries) ? data : { entries: [] }
}

/** Record one state-changing action (kept to the newest 500). */
async function appendAudit(entry) {
  const all = await loadAudit()
  all.entries = [{
    at: new Date().toISOString(),
    host: entry.host || '',
    action: entry.action || '',
    detail: String(entry.detail || '').slice(0, 200),
    ok: entry.ok !== false,
    source: entry.source || 'panel',
  }, ...all.entries].slice(0, 500)
  await saveJsonFile('audit.json', all)
  return all.entries[0]
}

/**
 * Wrap an async action so its result lands in the audit trail without
 * touching the caller's error handling.
 */
async function audited(cfg, action, detail, fn, source = 'panel') {
  try {
    const result = await fn()
    await appendAudit({ host: cfg?.name, action, detail, ok: result?.ok !== false, source })
    return result
  } catch (error) {
    await appendAudit({ host: cfg?.name, action, detail, ok: false, source })
    throw error
  }
}


/** What logs take up space on one host, largest first. */
async function logUsage(cfg) {
  const command = [
    'echo "JOURNAL $(journalctl --disk-usage 2>/dev/null | tail -1)"',
    'echo "TOTAL $(du -sm /var/log 2>/dev/null | awk \'{print $1}\')"',
    'echo "DISK $(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')"',
    'find /var/log -maxdepth 2 -type f -size +200k 2>/dev/null -printf "%s %T@ %p\\n" | sort -rn | head -12',
  ].join('; ')
  const result = await ssh(cfg, command, 40_000)
  const read = (key) => {
    const match = result.stdout.match(new RegExp(`^${key} (.*)$`, 'm'))
    return match ? match[1].trim() : ''
  }
  const files = String(result.stdout || '')
    .split('\n')
    .map(line => line.match(/^(\d{4,}) ([\d.]+) (.+)$/))
    .filter(Boolean)
    .map(match => ({ bytes: Number(match[1]), at: new Date(Number(match[2]) * 1000).toISOString(), path: match[3], source: '系统日志' }))
  for (const dir of await discoverLogDirs(cfg).catch(() => [])) {
    try {
      const found = await ssh(cfg, `find ${q(dir.path)} -maxdepth 2 -type f \\( -name "*.log*" -o -name "*.out" \\) -size +200k -printf "%s %T@ %p\\n" 2>/dev/null | head -8`, 20_000)
      for (const line of String(found.stdout || '').split('\n')) {
        const match = line.match(/^(\d{4,}) ([\d.]+) (.+)$/)
        if (!match) continue
        files.push({ bytes: Number(match[1]), at: new Date(Number(match[2]) * 1000).toISOString(), path: match[3], source: `应用日志（${dir.app}）` })
      }
    } catch { /* skip dir */ }
  }
  files.sort((a, b) => b.bytes - a.bytes)
  const journalText = read('JOURNAL')
  const journalMatch = journalText.match(/([\d.]+)\s*([KMGT])/i)
  const journalMb = journalMatch
    ? Math.round(Number(journalMatch[1]) * ({ K: 1 / 1024, M: 1, G: 1024, T: 1024 * 1024 }[journalMatch[2].toUpperCase()] || 1))
    : null
  return {
    host: cfg.name,
    ok: result.ok,
    journal: journalText,
    journalMb,
    totalMb: Number(read('TOTAL')) || 0,
    disk: Number(read('DISK')) || null,
    files,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}


/** Which files the cleanup would delete, who owns them and how old they are. */
async function cleanupPreview(cfg) {
  const config = await loadConfig()
  const keepDays = Math.max(1, Math.min(Number(config.logKeepDays) || 7, 90))
  const journalMb = Math.max(50, Math.min(Number(config.logJournalMb) || 200, 4096))
  const command = [
    'echo "DISK $(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')"',
    'echo "JOURNAL $(journalctl --disk-usage 2>/dev/null | grep -oE \'[0-9.]+[KMG]\' | tail -1)"',
    `find /var/log -maxdepth 1 -type f \\( -name "*.gz" -o -name "*.old" -o -name "*.1" -o -name "messages-*" -o -name "secure-*" -o -name "maillog-*" -o -name "cron-*" \\) -mtime +${keepDays} -printf "%s %T@ %u %p\\n" 2>/dev/null`,
  ].join('; ')
  const result = await ssh(cfg, command, 40_000)
  const read = (key) => {
    const match = result.stdout.match(new RegExp(`^${key} (.*)$`, 'm'))
    return match ? match[1].trim() : ''
  }
  const journalMatch = read('JOURNAL').match(/([0-9.]+)([KMG])/i)
  const journalCurrentMb = journalMatch
    ? Math.round(Number(journalMatch[1]) * ({ K: 1 / 1024, M: 1, G: 1024 }[journalMatch[2].toUpperCase()] || 1))
    : null
  const SOURCES = [
    { test: /opt\/|home\/.*\/logs|\/logs\//i, name: '应用日志' },
    { test: /nginx/i, name: '网站服务（nginx）' },
    { test: /secure|auth/i, name: '登录 / SSH' },
    { test: /mysql|mariadb|mysqld/i, name: '数据库' },
    { test: /redis/i, name: '缓存（Redis）' },
    { test: /cron/i, name: '定时任务' },
    { test: /maillog/i, name: '邮件服务' },
    { test: /messages|syslog/i, name: '系统日志' },
  ]
  for (const dir of await discoverLogDirs(cfg).catch(() => [])) {
    try {
      const found = await ssh(cfg, `find ${q(dir.path)} -maxdepth 2 -type f \\( -name "*.log" -o -name "*.out" -o -name "*.gz" -o -name "*.old" -o -name "*.log.*" \\) -mtime +${keepDays} -printf "%s %T@ %u %p\\n" 2>/dev/null | sort -rn | head -40`, 25_000)
      for (const line of String(found.stdout || '').split('\n')) {
        const match = line.match(/^(\d+) ([\d.]+) (\S+) (.+)$/)
        if (!match) continue
        result.stdout += `\n${line}`
      }
    } catch { /* skip */ }
  }
  const files = String(result.stdout || '')
    .split('\n')
    .map(line => line.match(/^(\d+) ([\d.]+) (\S+) (.+)$/))
    .filter(Boolean)
    .map(match => {
      const path = match[4]
      const source = SOURCES.find(item => item.test.test(path))
      return {
        path,
        bytes: Number(match[1]),
        sizeMb: Math.round((Number(match[1]) / 1048576) * 10) / 10,
        at: new Date(Number(match[2]) * 1000).toISOString(),
        owner: match[3],
        source: source ? source.name : '其他',
      }
    })
    .sort((a, b) => b.bytes - a.bytes)
  const filesMb = Math.round(files.reduce((sum, file) => sum + file.bytes, 0) / 1048576)
  const journalFreedMb = journalCurrentMb === null ? 0 : Math.max(0, journalCurrentMb - journalMb)
  return {
    host: cfg.name,
    ok: result.ok,
    disk: Number(read('DISK')) || null,
    policy: { keepDays, journalMb },
    journal: { currentMb: journalCurrentMb, capMb: journalMb, freedMb: journalFreedMb },
    files,
    filesMb,
    totalFreedMb: filesMb + journalFreedMb,
    oldestAt: files.length ? files[files.length - 1].at : null,
    error: result.ok ? '' : cleanStderr(result.stderr),
  }
}



/** Application log directories: java process cwd (and its ./logs), plus usual app dirs. */
async function discoverLogDirs(cfg) {
  const command = [
    '{',
    '  for p in $(pgrep -f java 2>/dev/null | head -6); do',
    '    cwd=$(readlink /proc/$p/cwd 2>/dev/null)',
    '    [ -n "$cwd" ] && [ "$cwd" != "/" ] && printf "%s\\n%s\\n" "$cwd/logs" "$cwd"',
    '  done',
    '  ls -d /opt/*/logs /home/*/logs /home/*/*/logs /www/wwwlogs /usr/local/*/logs 2>/dev/null',
    '} | sort -u | while read -r d; do [ -d "$d" ] && echo "$d"; done | head -20',
  ].join('\n')
  const result = await ssh(cfg, command, 25_000)
  const seen = new Set()
  const dirs = []
  for (const line of String(result.stdout || '').split('\n')) {
    const dir = line.trim()
    if (!dir || dir === '/' || seen.has(dir)) continue
    seen.add(dir)
    const parts = dir.split('/').filter(Boolean)
    dirs.push({ path: dir, app: parts[parts.length - 1] === 'logs' ? parts[parts.length - 2] : parts[parts.length - 1] })
  }
  return dirs.slice(0, 12)
}

/* ---------- log growth watch and user-scheduled auto cleanup ---------- */

async function logGrowthPass() {
  const config = await loadConfig()
  const hostsList = (await loadHosts()).hosts
  if (hostsList.length === 0) return { sampled: 0 }
  const state = await loadState()
  const history = state.logSizes ?? {}
  const alertAt = state.logGrowAlertAt ?? {}
  const now = Date.now()
  const threshold = Math.max(50, Number(config.logGrowAlertMb) || 200)
  const alerts = []
  let sampled = 0

  for (const cfg of hostsList) {
    const series = history[cfg.name] ?? []
    const last = series[series.length - 1]
    if (last && now - last.at < 25 * 60_000) continue
    let usage
    try { usage = await logUsage(cfg) } catch { continue }
    if (!usage.ok) continue
    sampled += 1
    const next = [...series, { at: now, totalMb: usage.totalMb, journalMb: usage.journalMb ?? null }].slice(-48)
    history[cfg.name] = next

    const hourAgo = next.find(item => now - item.at >= 50 * 60_000 && now - item.at <= 95 * 60_000)
    if (!hourAgo) continue
    const growth = usage.totalMb - hourAgo.totalMb
    if (growth < threshold) continue
    if (now - (alertAt[cfg.name] ?? 0) < 6 * 3600_000) continue
    alertAt[cfg.name] = now
    alerts.push({
      at: new Date().toISOString(),
      level: 'warning',
      kind: 'loggrowth',
      host: cfg.name,
      message: `日志 1 小时内增长 ${growth} MB（现在 ${usage.totalMb} MB），可能有服务在刷错误，建议看看日志`,
    })
  }

  await patchState({ logSizes: history, logGrowAlertAt: alertAt })
  if (alerts.length) await appendAlerts(alerts)
  return { sampled, alerts: alerts.length }
}

async function logAutoCleanPass() {
  const config = await loadConfig()
  if (config.logAutoEnabled !== true) return { skipped: true }
  const now = new Date()
  if (now.getHours() !== Math.max(0, Math.min(Number(config.logAutoHour) ?? 3, 23))) return { skipped: true }
  if (now.getMinutes() !== Math.max(0, Math.min(Number(config.logAutoMinute) ?? 0, 59))) return { skipped: true }
  const today = now.toISOString().slice(0, 10)
  const state = await loadState()
  if (state.logAutoCleanDay === today) return { skipped: true }

  const hostsList = (await loadHosts()).hosts
  const minDisk = Math.max(50, Math.min(Number(config.logAutoMinDisk) || 80, 99))
  const results = []
  for (const cfg of hostsList) {
    try {
      const df = await ssh(cfg, "df -P / | awk 'NR==2{gsub(\"%\",\"\",$5);print $5}'", 15_000)
      const pct = Number(String(df.stdout || '').trim()) || 0
      if (pct < minDisk) { results.push({ host: cfg.name, skipped: `磁盘 ${pct}% 低于 ${minDisk}%` }); continue }
      const result = await cleanupDisk(cfg)
      await appendAudit({ host: cfg.name, action: '自动清理旧日志', detail: `释放 ${result.freedMb ?? 0} MB（${result.before}% → ${result.after}%）`, ok: result.ok, source: 'auto' })
      results.push({ host: cfg.name, ok: result.ok, freedMb: result.freedMb, before: result.before, after: result.after })
    } catch (error) {
      results.push({ host: cfg.name, ok: false, error: String(error?.message || error) })
    }
  }
  await patchState({ logAutoCleanDay: today })
  if (results.some(item => item.ok)) {
    await appendAlerts([{
      at: new Date().toISOString(), level: 'info', kind: 'autoclean', host: results.filter(item => item.ok).map(item => item.host).join(','),
      message: `按计划自动清理旧日志：${results.filter(item => item.ok).map(item => `${item.host} 释放 ${item.freedMb ?? 0} MB`).join('；')}`,
    }])
  }
  return { results }
}


/** Tar the selected log files on the host so they can be downloaded or kept. */
async function backupLogs(cfg, paths) {
  const list = (Array.isArray(paths) ? paths : []).filter(item => logSafePath(item))
  if (list.length === 0) throw new Error('select at least one log file')
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const dest = `/var/backups/dsh-ops-kit/logs-${stamp}.tar.gz`
  const command = [
    `mkdir -p /var/backups/dsh-ops-kit`,
    `tar -czf ${q(dest)} ${list.map(item => q(item)).join(' ')} 2>/dev/null && echo OK`,
    `stat -c%s ${q(dest)}`,
  ].join('\\n')
  const result = await ssh(cfg, command, 300_000)
  const size = Number(String(result.stdout || '').trim().split('\\n').pop()) || 0
  return { host: cfg.name, ok: result.ok && size > 0, path: dest, sizeMb: Math.round((size / 1048576) * 10) / 10, files: list.length, error: result.ok ? '' : cleanStderr(result.stderr) }
}

export const __logs = { logUsage, cleanupDisk, cleanupPreview, backupLogs, discoverLogDirs }

export const __monitors = { runMonitor, runMonitorPass }

export const __files = { readTextFile, writeTextFile, fsAction, listDir, uploadStatus, uploadChunk, uploadFinish, downloadChunk }

export const __terminal = { openTerminal, terminalPoll, terminalInput, terminalResize, terminalClose }


/** Ask the harness model to turn a plain-language intent into one shell command. */
async function aiCommand(cfg, intent) {
  const ask = String(intent || '').trim()
  if (!ask) throw new Error('intent is required')

  const prompt = [
    'You are a Linux operations assistant embedded in a terminal panel.',
    `Host: ${cfg.alias || cfg.name} (${cfg.user || 'root'}@${cfg.host}, port ${cfg.port || 22})`,
    `User said: ${ask}`,
    'Reply with ONE JSON object and nothing else, using this shape:',
    '{"command":"<one shell command>","explanation":"<one short Chinese sentence>","dangerous":true|false}',
    'Rules:',
    '- Always provide a command, even for a question: the command must obtain the answer (e.g. systemctl is-active mysqld).',
    '- The command must be a single line, no markdown, no leading $.',
    '- explanation: what the command does or what to look for, in Chinese, at most 40 characters.',
    '- dangerous: true when the command changes state (restart/stop/delete/write/install).',
    '- Never invent data; if the answer needs the server, the command gets it.',
  ].join('\n')

  const { text, model: usedModel } = await llmText(prompt, 800)

  const cleaned = text.replace(/```[a-z]*\n?/gi, '').trim()
  let parsed = null
  const jsonStart = cleaned.indexOf('{')
  const jsonEnd = cleaned.lastIndexOf('}')
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try { parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1)) } catch { parsed = null }
  }

  const fallbackLine = cleaned.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('{')).sort((a, b) => b.length - a.length)[0] || ''
  const command = String(parsed?.command ?? fallbackLine ?? '').trim().replace(/^\$\s*/, '')
  const explanation = String(parsed?.explanation ?? '').trim()
  if (!command) throw new Error(`模型没有给出命令（finish=${finish || '无'} chunks=${chunks} 文本长度=${cleaned.length} 失败=${failure || '无'}）`)

  const dangerous = parsed?.dangerous === true || looksDangerous(command)
    || /\b(systemctl|service)\s+(restart|stop|start|reload|disable|enable)|\bkill(all)?\b|\breboot\b|\bshutdown\b|rm\s+-rf|DROP\s+DATABASE|>\s*\/etc\/|chmod\s+-R|chown\s+-R/i.test(command)
  return { host: cfg.name, intent: ask, command, explanation, dangerous, model: usedModel }
}



/** Ask the harness model to turn a plain-language intent into one shell command. */

/** Resolve which provider/model the ops AI uses (config override, else DSH default). */
async function aiSelection() {
  const config = await loadConfig()
  if (config.aiEnabled === false) throw new Error('AI 已在「设置 → AI 模型」里关闭')
  const ctx = hostCtx
  if (!ctx) throw new Error('AI is not available in this context')
  const llm = typeof ctx.get === 'function' ? (ctx.get('llm') ?? ctx.llm) : ctx.llm
  if (!llm || typeof llm.stream !== 'function') throw new Error('the harness has no LLM service available')
  if (config.aiProvider && config.aiModel) {
    return { llm, provider: config.aiProvider, model: config.aiModel, source: 'config' }
  }
  const defaults = typeof ctx.get === 'function' ? (ctx.get('agentDefaultModel') ?? ctx.agentDefaultModel) : ctx.agentDefaultModel
  const selection = defaults?.currentSelection?.()
  if (!selection?.provider || !selection?.model) throw new Error('no default model selected')
  return { llm, provider: selection.provider, model: selection.model, source: 'default' }
}

/** One plain text completion through the selected model. */
async function llmText(prompt, maxTokens = 800) {
  const { llm, provider, model } = await aiSelection()
  let text = ''
  for await (const chunk of llm.stream({
    provider,
    model,
    maxTokens,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
  })) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
  }
  return { text: text.trim(), model: `${provider}/${model}` }
}

function parseJsonReply(text) {
  const cleaned = String(text || '').replace(/```[a-z]*\n?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try { return JSON.parse(cleaned.slice(start, end + 1)) } catch { return null }
}

/**
 * Agentic ops question: the model may run read-only commands itself, then
 * answer in plain language. State-changing commands are returned for the user
 * to confirm instead of being executed.
 */
async function askAboutHost(cfg, question, maxRounds = 4) {
  const ask = String(question || '').trim()
  if (!ask) throw new Error('question is required')
  const transcript = []
  let model = ''

  for (let round = 0; round < maxRounds; round += 1) {
    const history = transcript.length === 0
      ? '(no commands run yet)'
      : transcript.map((row, index) => `#${index + 1} $ ${row.command}\nexit=${row.code}\n${row.output}`).join('\n\n')
    const prompt = [
      'You are a Linux ops assistant talking to a non-technical user.',
      `Host: ${cfg.alias || cfg.name} (${cfg.user || 'root'}@${cfg.host}:${cfg.port || 22})`,
      `User question: ${ask}`,
      'You may run read-only commands to find the answer.',
      'Reply with ONE JSON object, nothing else:',
      '{"action":"run","command":"<one read-only shell command>","why":"<short reason>"}',
      'or',
      '{"action":"answer","text":"<answer in Chinese, at most 80 characters, no markdown>"}',
      'Rules:',
      '- Prefer read-only commands (df, free, systemctl status/is-active, ps, ss, tail, grep, docker ps, du).',
      '- Never run commands that change state (restart/stop/delete/write/install); if the fix needs one, answer with what to do instead.',
      '- Keep the command single-line, no sudo, no pipes into files.',
      '- After at most 3 commands you must answer.',
      `Commands run so far:\n${history}`,
    ].join('\n')

    const { text, model: usedModel } = await llmText(prompt, 600)
    model = usedModel || model
    if (!text.trim()) {
      const fallback = await llmText(`用中文简短回答这个问题（不超过 80 字，不要 markdown）：${ask}\n已知信息：\n${history}`, 300)
      return { host: cfg.name, question: ask, answer: fallback.text || '（这次没有查出来，换个问法试试）', transcript, rounds: round + 1, model }
    }
    const reply = parseJsonReply(text)
    if (!reply) return { host: cfg.name, question: ask, answer: text || '（模型没有返回内容）', transcript, rounds: round + 1, model }

    if (reply.action === 'answer') {
      return { host: cfg.name, question: ask, answer: String(reply.text || '').slice(0, 400), transcript, rounds: round + 1, model }
    }

    if (reply.action === 'run') {
      const command = String(reply.command || '').trim()
      if (!command) continue
      const dangerous = looksDangerous(command)
        || /\b(systemctl|service)\s+(restart|stop|start|reload|disable|enable)|\bkill(all)?\b|\breboot\b|\bshutdown\b|rm\s+-rf|>\s*\/etc\//i.test(command)
      if (dangerous) {
        return {
          host: cfg.name,
          question: ask,
          answer: '这一步需要改动服务器，我没有自动执行。确认后可以点下面的按钮，或去终端手动执行。',
          needsConfirm: command,
          transcript,
          rounds: round + 1,
          model,
        }
      }
      const result = await ssh(cfg, command, 25_000)
      transcript.push({
        command,
        code: result.code,
        ok: result.ok,
        output: clip(`${result.stdout || ''}${result.stderr ? '\n' + cleanStderr(result.stderr) : ''}`.trim(), 1_500),
      })
      continue
    }

    return { host: cfg.name, question: ask, answer: '（模型返回了无法识别的动作）', transcript, rounds: round + 1, model }
  }

  return { host: cfg.name, question: ask, answer: '（这次没能得出结论，可以换个问法）', transcript, rounds: maxRounds, model }
}


/** Providers and their models, as the harness LLM service reports them. */
async function collectModels(llm) {
  if (!llm || typeof llm.listProviders !== 'function') return []
  const providers = []
  for (const provider of llm.listProviders()) {
    let models = []
    try {
      const listed = await llm.listModels(provider.id)
      models = (listed || []).map(model => ({ id: model.id, name: model.name ?? model.id }))
    } catch { models = [] }
    providers.push({ id: provider.id, name: provider.name ?? provider.id, models })
  }
  return providers
}


/* ---------- service monitors (heartbeat / port / process / unit) ---------- */

function monitorsFile() { return join(kitDir(), 'monitors.json') }

async function loadMonitors() {
  try {
    const data = JSON.parse(await readFile(monitorsFile(), 'utf8'))
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

async function saveMonitors(all) {
  await mkdir(kitDir(), { recursive: true })
  await writeFile(monitorsFile(), JSON.stringify(all, null, 2) + '\n', 'utf8')
}

/**
 * Run one check. Levels follow the Nagios plugin contract:
 * 0 ok, 1 warning, 2 critical, 3 unknown. Monitors may also emit
 * `message | key=value;warn;crit;min;max` performance data.
 */
async function runMonitor(cfg, monitor) {
  const started = Date.now()
  const type = String(monitor.type || '')
  const target = String(monitor.target || '').trim()
  let command
  if (type === 'http') {
    command = `curl -s -o /dev/null -w '%{http_code} %{time_total}' --max-time 8 ${q(target)} 2>/dev/null || echo "000 0"`
  } else if (type === 'port') {
    const [host, port] = target.split(':')
    if (!host || !port) throw new Error('port monitor needs host:port')
    command = `timeout 4 bash -c '</dev/tcp/${host.replace(/[^A-Za-z0-9.-]/g, '')}/${Number(port)}' 2>/dev/null && echo OPEN || echo CLOSED`
  } else if (type === 'process') {
    command = `pgrep -f ${q(target)} >/dev/null 2>&1 && echo RUNNING || echo STOPPED`
  } else if (type === 'service') {
    command = `systemctl is-active ${target.replace(/[^A-Za-z0-9@._-]/g, '')} 2>/dev/null || true`
  } else if (type === 'script') {
    const language = ['shell', 'python', 'js'].includes(monitor.language) ? monitor.language : 'shell'
    const interpreter = language === 'python' ? 'python3' : language === 'js' ? 'node' : 'bash'
    const encoded = Buffer.from(String(monitor.script || ''), 'utf8').toString('base64')
    command = `f=$(mktemp); printf %s ${q(encoded)} | base64 -d > "$f"; ${interpreter} "$f"; rc=$?; rm -f "$f"; exit $rc`
  } else {
    throw new Error(`unknown monitor type ${type}`)
  }

  const result = await ssh(cfg, command, 15_000)
  const ms = Date.now() - started
  const out = String(result.stdout || '').trim()
  let level = 'ok'
  let detail = out
  let perf = null

  if (type === 'http') {
    const [code, time] = out.split(/\s+/)
    const status = Number(code)
    level = status >= 200 && status < 400 ? 'ok' : status >= 400 && status < 500 ? 'warn' : 'crit'
    detail = `HTTP ${code}${time ? ` · ${Math.round(Number(time) * 1000)}ms` : ''}`
    if (time) perf = { time: { value: Math.round(Number(time) * 1000), unit: 'ms' } }
  } else if (type === 'port') {
    level = /OPEN/.test(out) ? 'ok' : 'crit'
    detail = level === 'ok' ? '端口开放' : '端口不通'
  } else if (type === 'process') {
    level = /RUNNING/.test(out) ? 'ok' : 'crit'
    detail = level === 'ok' ? '进程存在' : '进程不存在'
  } else if (type === 'service') {
    if (out === 'active') { level = 'ok'; detail = 'active' }
    else if (out === 'failed') { level = 'crit'; detail = 'failed' }
    else if (out === 'inactive' || out === 'deactivating') { level = 'warn'; detail = out }
    else { level = 'unknown'; detail = out || 'unknown' }
  } else if (type === 'script') {
    const code = result.code
    level = code === 0 ? 'ok' : code === 1 ? 'warn' : code === 2 ? 'crit' : 'unknown'
    const lines = out.split('\n').filter(Boolean)
    const first = lines[0] || ''
    const pipe = first.indexOf('|')
    const message = (pipe >= 0 ? first.slice(0, pipe) : first).trim()
    const perfText = pipe >= 0 ? first.slice(pipe + 1) : ''
    if (perfText) {
      perf = {}
      for (const chunk of perfText.split(/\s+/)) {
        const match = chunk.match(/^([^=]+)=([0-9.]+)[^;]*(?:;([0-9.]+))?(?:;([0-9.]+))?/)
        if (match) perf[match[1]] = { value: Number(match[2]), warn: Number(match[3]) || null, crit: Number(match[4]) || null }
      }
      if (Object.keys(perf).length === 0) perf = null
    }
    detail = level === 'ok'
      ? (message || '脚本返回 0')
      : `${message || '失败'}（退出码 ${code}）`
  }

  if (perf && typeof perf.time === 'undefined' && ms > 0) {
    perf.duration = { value: ms, unit: 'ms' }
  }

  return {
    at: new Date().toISOString(),
    ok: level === 'ok',
    level,
    ms,
    detail: String(detail).slice(0, 200),
    code: result.code,
    perf,
  }
}

/** Run every monitor of every host that is due, and record alerts on change. */
let monitorPassRunning = false

async function runMonitorPass(force = false) {
  if (monitorPassRunning) return { ran: 0, changed: [] }
  if (!force && !(await acquireLock('.monitor-pass.lock', 4 * 60_000))) return { ran: 0, changed: [] }
  monitorPassRunning = true
  try {
    const all = await loadMonitors()
    const hostsList = (await loadHosts()).hosts
    const state = await loadState()
    const lastRun = state.monitorLastRun ?? {}
    const changed = []
    let ran = 0

    for (const cfg of hostsList) {
      const list = all[cfg.name] || []
      if (list.length === 0) continue

      // A host that cannot be reached suppresses its own checks: one alert
      // instead of one per monitor (Zabbix trigger dependencies, simplified).
      const probe = await ssh(cfg, 'echo ok', 10_000)
      if (!probe.ok) {
        const suppressedAt = state.monitorSuppressed?.[cfg.name] ?? 0
        if (Date.now() - suppressedAt > 30 * 60_000) {
          changed.push({
            at: new Date().toISOString(), level: 'critical', kind: 'host', host: cfg.name,
            message: `主机不可达（${cleanStderr(probe.stderr).slice(0, 80) || 'SSH 失败'}），该主机的 ${list.length} 项检查已抑制`,
          })
          await patchState({ monitorSuppressed: { ...(state.monitorSuppressed ?? {}), [cfg.name]: Date.now() } })
        }
        for (const monitor of list) {
          monitor.last = { at: new Date().toISOString(), ok: false, level: 'unknown', ms: 0, detail: '主机不可达，已抑制' }
          monitor.lastOk = false
          monitor.suppressed = true
        }
        await saveMonitors(all)
        continue
      } else if (state.monitorSuppressed?.[cfg.name]) {
        changed.push({
          at: new Date().toISOString(), level: 'info', kind: 'recovered', host: cfg.name,
          message: '主机恢复可达，监控项恢复检查',
        })
        const nextSuppressed = { ...(state.monitorSuppressed ?? {}) }
        delete nextSuppressed[cfg.name]
        await patchState({ monitorSuppressed: nextSuppressed })
      }

      for (const monitor of list) {
        const interval = Math.max(1, Number(monitor.intervalMinutes) || 5) * 60_000
        const previous = lastRun[monitor.id] ?? 0
        if (!force && Date.now() - previous < interval) continue
        let result
        try {
          result = await runMonitor(cfg, monitor)
        } catch (error) {
          result = { at: new Date().toISOString(), ok: false, level: 'unknown', ms: 0, detail: String(error?.message || error), code: 1 }
        }
        lastRun[monitor.id] = Date.now()
        ran += 1
        monitor.suppressed = false
        monitor.last = result
        monitor.lastOk = result.ok

        // Nagios-style retry: alert only after N consecutive non-ok checks.
        const maxAttempts = Math.max(1, Math.min(Number(monitor.maxAttempts) || 3, 10))
        if (result.ok) {
          monitor.attempts = 0
          if (monitor.alerted) {
            monitor.alerted = false
            changed.push({
              at: result.at, level: 'info', kind: 'recovered', host: cfg.name,
              message: `${monitor.label || monitor.type + ' ' + monitor.target} 恢复正常（${result.detail}）`,
            })
          }
          continue
        }

        monitor.attempts = (monitor.attempts ?? 0) + 1
        if (monitor.attempts < maxAttempts) continue
        if (monitor.alerted) {
          const lastAlert = state.monitorAlertAt?.[monitor.id] ?? 0
          if (Date.now() - lastAlert < 30 * 60_000) continue
          const alertState = { ...(state.monitorAlertAt ?? {}), [monitor.id]: Date.now() }
          await patchState({ monitorAlertAt: alertState })
          changed.push({
            at: result.at, level: result.level === 'warn' ? 'warning' : 'critical', kind: 'monitor', host: cfg.name,
            message: `${monitor.label || monitor.type + ' ' + monitor.target} 仍然异常（${result.detail}）`,
          })
          continue
        }
        monitor.alerted = true
        const alertState = { ...(state.monitorAlertAt ?? {}), [monitor.id]: Date.now() }
        await patchState({ monitorAlertAt: alertState })
        changed.push({
          at: result.at,
          level: result.level === 'warn' ? 'warning' : result.level === 'unknown' ? 'warning' : 'critical',
          kind: 'monitor',
          host: cfg.name,
          message: `${monitor.label || monitor.type + ' ' + monitor.target} 连续 ${maxAttempts} 次异常（${result.detail}）`,
        })
      }
      await saveMonitors(all)
    }

    if (ran > 0 || changed.length) {
      await saveMonitors(all)
      await patchState({ monitorLastRun: lastRun })
      if (changed.length) await appendAlerts(changed)
    }
    return { ran, changed }
  } finally {
    monitorPassRunning = false
    if (!force) await releaseLock('.monitor-pass.lock')
  }
}


/* ---------- backups, health, certificates, cron, file history, deploy ---------- */

/**
 * Shell quote for the remote sh: wrap in single quotes and escape embedded
 * ones. JSON.stringify() is NOT safe here — a double-quoted string still lets
 * the remote shell expand $(...) and backticks.
 */
const q = (value) => "'" + String(value ?? '').replace(/'/g, "'\\''") + "'"

async function loadJsonFile(name, fallback) {
  try {
    const data = JSON.parse(await readFile(join(kitDir(), name), 'utf8'))
    return data && typeof data === 'object' ? data : fallback
  } catch (error) {
    softFail('loadJsonFile', error)
    return fallback
  }
}

async function saveJsonFile(name, value) {
  await mkdir(kitDir(), { recursive: true })
  await writeFile(join(kitDir(), name), JSON.stringify(value, null, 2) + '\n', 'utf8')
}

/* ---- backups ---- */

async function runBackup(cfg, job) {
  const dir = String(job.dir || '/home/backup').replace(/\/+$/, '')
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const keep = Math.max(1, Math.min(Number(job.keep) || 7, 90))
  const started = Date.now()
  let file
  let command
  let stdinScript = null
  let parent = ''
  let target

  if (job.type === 'mysql') {
    const database = String(job.database || '').trim()
    const user = String(job.user || 'root').trim()
    const password = String(job.password || '')
    const scope = database ? `--databases ${q(database)}` : '--all-databases'
    file = `${dir}/mysql-${database || 'all'}-${stamp}.sql.gz`
    target = database || 'all'
    // The password stays out of argv on both ends: the script goes over stdin.
    stdinScript = [
      `mkdir -p ${q(dir)}`,
      `MYSQL_PWD=${q(password)} mysqldump -u${q(user)} ${scope} --single-transaction --quick --routines > /tmp/.ops-bk.sql 2>/tmp/.ops-bk.err`,
      'rc=$?',
      'if [ "$rc" -ne 0 ]; then cat /tmp/.ops-bk.err; exit $rc; fi',
      `gzip -c /tmp/.ops-bk.sql > ${q(file)} && rm -f /tmp/.ops-bk.sql`,
      `stat -c %s ${q(file)} 2>/dev/null || wc -c < ${q(file)}`,
    ].join('\n')
  } else {
    const raw = String(job.path || '').replace(/\/+$/, '')
    if (!raw || raw === '/') {
      file = `${dir}/rootfs-${stamp}.tar.gz`
      target = '/'
      parent = '/'
      command = `mkdir -p ${q(dir)} && tar --exclude=proc --exclude=sys --exclude=dev --exclude=run --exclude=tmp -czf ${q(file)} / 2>/dev/null; stat -c %s ${q(file)}`
    } else {
      const base = raw.split('/').pop()
      parent = raw.split('/').slice(0, -1).join('/') || '/'
      target = raw
      file = `${dir}/dir-${base}-${stamp}.tar.gz`
      command = `mkdir -p ${q(dir)} && tar --exclude='*.log' --exclude='logs' --exclude='*.tmp' -czf ${q(file)} -C ${q(parent)} ${q(base)} 2>/dev/null; stat -c %s ${q(file)}`
    }
  }

  const result = stdinScript
    ? await sshStdin(cfg, 'sh -s', Buffer.from(stdinScript, 'utf8'), 20 * 60_000)
    : await ssh(cfg, command, 20 * 60_000)
  const size = Number(String(result.stdout || '').trim().split('\n').pop()) || 0
  const record = {
    id: `b${Date.now().toString(36)}`,
    host: cfg.name,
    type: job.type === 'mysql' ? 'mysql' : 'dir',
    target,
    parent,
    user: job.type === 'mysql' ? String(job.user || 'root').trim() : '',
    file,
    size,
    keep,
    at: new Date().toISOString(),
    ms: Date.now() - started,
    ok: result.ok && size > 0,
    error: result.ok ? '' : cleanStderr(result.stderr).slice(0, 400),
  }

  const all = await loadJsonFile('backups.json', {})
  const list = [record, ...(all[cfg.name] || [])].slice(0, 200)
  all[cfg.name] = list
  await saveJsonFile('backups.json', all)

  if (record.ok) {
    const expired = list.filter(item => item.ok && !item.removed && item.type === record.type && item.target === record.target).slice(keep)
    if (expired.length) {
      await ssh(cfg, expired.map(item => `rm -f ${q(item.file)}`).join('; '), 60_000)
      for (const item of expired) { item.removed = true; item.error = '已按保留策略清理' }
      await saveJsonFile('backups.json', all)
      record.rotated = expired.length
    }
  }
  return record
}

async function restoreBackup(cfg, id, options = {}) {
  const all = await loadJsonFile('backups.json', {})
  const record = (all[cfg.name] || []).find(item => item.id === id)
  if (!record) throw new Error('备份记录不存在')
  if (!record.ok) throw new Error('这条备份本身失败了，不能恢复')
  const backupDir = String(record.file || '').replace(/\/[^/]+$/, '')
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  let script
  let preRestore = ''

  if (record.type === 'mysql') {
    const user = String(options.user || record.user || 'root').trim()
    const password = String(options.password || '')
    preRestore = `${backupDir}/pre-restore-${record.target || 'all'}-${stamp}.sql.gz`
    script = [
      // 恢复前先给当前库拍一份快照，恢复失败还能退回去
      `command -v mysqldump >/dev/null 2>&1 && MYSQL_PWD=${q(password)} mysqldump -u${q(user)} ${record.target && record.target !== 'all' ? '--databases ' + q(record.target) : '--all-databases'} --single-transaction --quick --routines 2>/dev/null | gzip > ${q(preRestore)} || true`,
      `gunzip -c ${q(record.file)} | MYSQL_PWD=${q(password)} mysql -u${q(user)} 2>&1 | tail -5`,
    ].join('\n')
  } else {
    const parent = String(record.parent || (record.target && record.target !== '/' ? String(record.target).replace(/\/[^/]+$/, '') : '/') || '/')
    const base = String(record.target || '/').split('/').filter(Boolean).pop() || ''
    if (base && parent !== '/') {
      preRestore = `${backupDir}/pre-restore-${stamp}.tar.gz`
      script = [
        `tar -czf ${q(preRestore)} -C ${q(parent)} ${q(base)} 2>/dev/null || true`,
        `tar -tzf ${q(record.file)} >/dev/null 2>&1 || { echo '备份文件损坏'; exit 1; }`,
        `tar -xzf ${q(record.file)} -C ${q(parent)} 2>&1 | tail -3`,
      ].join('\n')
    } else {
      script = [
        `tar -tzf ${q(record.file)} >/dev/null 2>&1 || { echo '备份文件损坏'; exit 1; }`,
        `tar -xzf ${q(record.file)} -C ${q(parent)} 2>&1 | tail -3`,
      ].join('\n')
    }
  }

  const result = await sshStdin(cfg, 'sh -s', Buffer.from(script, 'utf8'), 20 * 60_000)
  record.restoredAt = new Date().toISOString()
  record.restoreOk = result.ok
  if (result.ok && preRestore) record.preRestore = preRestore
  await saveJsonFile('backups.json', all)
  return { id, ok: result.ok, preRestore: result.ok ? preRestore : '', output: clip(`${result.stdout || ''}${cleanStderr(result.stderr)}`, 800) }
}

/* ---- health score ---- */

const HEALTH_CHECKS = [
  { id: 'disk', weight: 22, label: '磁盘空间' },
  { id: 'mem', weight: 16, label: '内存' },
  { id: 'swap', weight: 8, label: '交换区' },
  { id: 'units', weight: 14, label: '系统服务' },
  { id: 'cert', weight: 12, label: '证书' },
  { id: 'backup', weight: 14, label: '备份' },
  { id: 'monitor', weight: 8, label: '服务监控' },
  { id: 'ssh', weight: 6, label: '登录安全' },
]

async function computeHealth(cfg) {
  const sample = await sampleMetrics(cfg)
  const issues = []
  let score = 100
  const detail = {}

  const disk = Number(sample.disk ?? 0)
  detail.disk = disk
  if (disk >= 95) { score -= 22; issues.push({ id: 'disk', level: 'critical', text: `磁盘只剩 ${(100 - disk).toFixed(1)}%，随时会写满`, action: 'cleanup' }) }
  else if (disk >= 85) { score -= 12; issues.push({ id: 'disk', level: 'warning', text: `磁盘已用 ${disk}%，建议清理`, action: 'cleanup' }) }

  const mem = Number(sample.mem ?? 0)
  detail.mem = mem
  if (mem >= 95) { score -= 16; issues.push({ id: 'mem', level: 'critical', text: `内存已用 ${mem}%，进程可能被杀`, action: 'ps' }) }
  else if (mem >= 88) { score -= 8; issues.push({ id: 'mem', level: 'warning', text: `内存已用 ${mem}%`, action: 'ps' }) }

  const swap = Number(sample.swap ?? 0)
  detail.swap = swap
  if (swap >= 70) { score -= 6; issues.push({ id: 'swap', level: 'warning', text: `交换区已用 ${swap}%，说明内存吃紧`, action: 'ps' }) }

  const units = await ssh(cfg, "systemctl list-units --state=failed --no-legend --no-pager 2>/dev/null | awk '{print $2}' | head -20; true", 20_000)
  const failed = String(units.stdout || '').split('\n').map(line => line.trim()).filter(Boolean)
  detail.failedUnits = failed
  if (failed.length) { score -= Math.min(14, failed.length * 6); issues.push({ id: 'units', level: 'critical', text: `${failed.length} 个服务启动失败：${failed.slice(0, 3).join('、')}`, action: 'units' }) }

  const certs = await scanCerts(cfg).catch(() => [])
  detail.certs = certs
  const soonest = certs.filter(item => typeof item.days === 'number').sort((a, b) => a.days - b.days)[0]
  if (soonest) {
    if (soonest.days <= 3) { score -= 12; issues.push({ id: 'cert', level: 'critical', text: `${soonest.domain} 证书 ${soonest.days} 天后过期`, action: 'cert' }) }
    else if (soonest.days <= 14) { score -= 6; issues.push({ id: 'cert', level: 'warning', text: `${soonest.domain} 证书 ${soonest.days} 天后过期`, action: 'cert' }) }
  }

  const backups = (await loadJsonFile('backups.json', {}))[cfg.name] || []
  const okBackups = backups.filter(item => item.ok && !item.removed)
  const newest = okBackups[0]
  detail.lastBackup = newest ? newest.at : null
  if (!newest) { score -= 14; issues.push({ id: 'backup', level: 'critical', text: '还没有任何备份，服务器坏了数据找不回来', action: 'backup' }) }
  else {
    const days = (Date.now() - new Date(newest.at).getTime()) / 86_400_000
    if (days > 3) { score -= 10; issues.push({ id: 'backup', level: 'warning', text: `上次备份是 ${Math.floor(days)} 天前`, action: 'backup' }) }
  }

  const monitors = (await loadMonitors())[cfg.name] || []
  const failing = monitors.filter(item => item.lastOk === false)
  detail.monitors = { total: monitors.length, failing: failing.length }
  if (failing.length) { score -= Math.min(8, failing.length * 4); issues.push({ id: 'monitor', level: 'critical', text: `${failing.length} 个监控项检查失败：${failing.slice(0, 2).map(item => item.label || item.target).join('、')}`, action: 'monitor' }) }

  const sshd = await ssh(cfg, "sshd -T 2>/dev/null | grep -E '^(permitrootlogin|passwordauthentication)' ; true", 15_000)
  const sshText = String(sshd.stdout || '')
  detail.ssh = sshText.trim()
  if (/permitrootlogin yes/i.test(sshText)) issues.push({ id: 'ssh', level: 'info', text: '允许 root 直接登录，建议改密钥登录', action: 'cert-more' })

  score = Math.max(0, Math.min(100, score))
  const level = score >= 90 ? 'ok' : score >= 70 ? 'warn' : 'bad'
  return {
    host: cfg.name,
    score,
    level,
    sample,
    issues: issues.sort((a, b) => (a.level === 'critical' ? 0 : 1) - (b.level === 'critical' ? 0 : 1)),
    detail,
  }
}

/* ---- certificates ---- */

async function scanCerts(cfg) {
  const discovered = await ssh(cfg, "nginx -T 2>/dev/null | grep -oP 'server_name\\s+\\K[^;]+' | tr ' ' '\\n' | grep -v '_' | sort -u | head -20; true", 20_000)
  const domains = String(discovered.stdout || '')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.includes('localhost'))
  const unique = [...new Set(domains)].slice(0, 12)
  if (unique.length === 0) return []
  const command = unique.map(domain => {
    return `echo "==${domain}"; echo | timeout 8 openssl s_client -servername ${q(domain)} -connect ${q(domain)}:443 2>/dev/null | openssl x509 -noout -enddate -subject 2>/dev/null || echo "NO_CERT"`
  }).join('; ')
  const result = await ssh(cfg, command, 60_000)
  const out = String(result.stdout || '')
  const certs = []
  for (const chunk of out.split('==').slice(1)) {
    const [domain, ...rest] = chunk.split('\n')
    const body = rest.join('\n')
    const match = body.match(/notAfter=(.+)/)
    if (!match) { certs.push({ domain: domain.trim(), days: null, error: 'no certificate' }); continue }
    const expiry = new Date(match[1])
    const days = Math.round((expiry.getTime() - Date.now()) / 86_400_000)
    const subject = (body.match(/subject=(.+)/) || [])[1] || ''
    certs.push({ domain: domain.trim(), subject: subject.trim(), expiresAt: expiry.toISOString(), days, ok: days > 14 })
  }
  return certs
}

async function renewCerts(cfg, dryRun = true) {
  const command = dryRun ? 'certbot renew --dry-run 2>&1 | tail -25' : 'certbot renew 2>&1 | tail -25'
  const result = await ssh(cfg, command, 10 * 60_000)
  return { ok: result.ok, dryRun, output: clip(`${result.stdout || ''}${cleanStderr(result.stderr)}`, 1500) }
}

/* ---- cron ---- */

async function listCron(cfg) {
  const result = await ssh(cfg, 'crontab -l 2>/dev/null || true', 20_000)
  const lines = String(result.stdout || '').split('\n')
  const jobs = []
  lines.forEach((line, index) => {
    const text = line.trim()
    if (!text || text.startsWith('#')) return
    const parts = text.split(/\s+/)
    if (parts.length < 6) return
    jobs.push({ index, schedule: parts.slice(0, 5).join(' '), command: parts.slice(5).join(' '), raw: text })
  })
  return jobs
}

async function writeCron(cfg, lines) {
  const encoded = Buffer.from(lines.join('\n') + '\n', 'utf8').toString('base64')
  const result = await ssh(cfg, `printf %s ${q(encoded)} | base64 -d | crontab - && crontab -l | wc -l`, 30_000)
  return { ok: result.ok, count: Number(String(result.stdout || '').trim()) || 0, error: result.ok ? '' : cleanStderr(result.stderr) }
}

const CRON_FIELD = /^[0-9*/,\-]+$/

async function addCron(cfg, job) {
  const current = await ssh(cfg, 'crontab -l 2>/dev/null || true', 20_000)
  const lines = String(current.stdout || '').split('\n').filter(line => line.trim())
  const command = String(job.command || '').trim()
  if (!command) throw new Error('command is required')
  // A newline would append extra crontab lines; % is cron's own newline marker.
  if (/[\r\n]/.test(command)) throw new Error('命令里不能有换行')
  const field = (value, fallback) => {
    const text = String(value ?? fallback).trim()
    if (text !== '*' && !CRON_FIELD.test(text)) throw new Error('计划时间格式不合法：只允许数字、* / , -')
    return text
  }
  const schedule = [field(job.minute, '0'), field(job.hour, '3'), field(job.day, '*'), field(job.month, '*'), field(job.weekday, '*')].join(' ')
  const line = `${schedule} ${command}`
  return writeCron(cfg, [...lines, line])
}

async function removeCron(cfg, index) {
  const current = await ssh(cfg, 'crontab -l 2>/dev/null || true', 20_000)
  const lines = String(current.stdout || '').split('\n')
  lines.splice(Number(index), 1)
  return writeCron(cfg, lines.filter(line => line.trim()))
}

/* ---- config history ---- */

async function fileHistory(cfg, path) {
  const dir = path.replace(/\/[^/]+$/, '') || '/'
  const base = path.split('/').pop()
  const command = `find ${q(dir)} -maxdepth 1 -name ${q(base + '.bak.*')} -printf '%T@ %p\\n' 2>/dev/null | sort -rn | cut -d' ' -f2- | head -20; true`
  const result = await ssh(cfg, command, 20_000)
  return String(result.stdout || '').split('\n').map(line => line.trim()).filter(Boolean)
}

async function fileDiff(cfg, path, backup) {
  const result = await ssh(cfg, `diff -u ${q(backup)} ${q(path)} | head -200; true`, 30_000)
  return { diff: String(result.stdout || '') }
}

async function fileRestore(cfg, path, backup) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const result = await ssh(cfg, `cp -p ${q(path)} ${q(path + '.bak.' + stamp)} 2>/dev/null; cp -p ${q(backup)} ${q(path)} && echo restored`, 30_000)
  return { ok: result.ok && /restored/.test(String(result.stdout || '')), output: clip(`${result.stdout || ''}${cleanStderr(result.stderr)}`, 500) }
}

/* ---- deploy ---- */

async function runDeploy(cfg, job) {
  const dir = String(job.dir || '').trim()
  if (!dir) throw new Error('dir is required')
  const steps = []
  const run = async (label, command, timeoutMs = 10 * 60_000) => {
    const result = await ssh(cfg, `cd ${q(dir)} && ${command}`, timeoutMs)
    steps.push({ label, ok: result.ok, output: clip(`${result.stdout || ''}${cleanStderr(result.stderr)}`, 900) })
    return result.ok
  }
  const previous = await ssh(cfg, `cd ${q(dir)} && git rev-parse --short HEAD 2>/dev/null || true`, 20_000)
  const previousRev = String(previous.stdout || '').trim()

  if (job.repo) {
    if (!(await run('拉取代码', `git fetch --all -q && git reset --hard ${q(job.branch || 'origin/main')} -q && git log -1 --oneline`))) {
      return { ok: false, steps, error: '拉取代码失败' }
    }
  }
  if (job.build) {
    if (!(await run('构建', job.build))) return { ok: false, steps, error: '构建失败，未重启服务' }
  }
  if (job.restart) {
    if (!(await run('重启服务', job.restart, 120_000))) return { ok: false, steps, error: '重启失败' }
  }
  if (job.health) {
    await new Promise(resolve => setTimeout(resolve, 3000))
    const health = await ssh(cfg, `curl -s -o /dev/null -w '%{http_code}' --max-time 10 ${q(job.health)} || echo 000`, 30_000)
    const code = String(health.stdout || '').trim()
    steps.push({ label: '健康检查', ok: Number(code) >= 200 && Number(code) < 400, output: `HTTP ${code}` })
    if (!(Number(code) >= 200 && Number(code) < 400)) {
      if (job.rollback !== false && previousRev) {
        await run('回滚', `git reset --hard ${q(previousRev)} -q && (${job.restart || 'true'})`, 180_000)
      }
      return { ok: false, steps, error: `健康检查失败（HTTP ${code}）`, rolledBack: Boolean(previousRev) }
    }
  }
  return { ok: true, steps, previousRev }
}


/** Emit certificate-expiry alerts at 14/7/3 days, once per threshold per domain. */
async function checkCertAlerts() {
  const state = await loadState()
  if (state.certLastRun && Date.now() - state.certLastRun < 20 * 60 * 60_000) return { skipped: true }
  const hostsList = (await loadHosts()).hosts
  const seen = state.certAlerts ?? {}
  const alerts = []
  for (const cfg of hostsList) {
    let certs = []
    try { certs = await scanCerts(cfg) } catch { continue }
    for (const cert of certs) {
      if (typeof cert.days !== 'number') continue
      const threshold = cert.days <= 3 ? 3 : cert.days <= 7 ? 7 : cert.days <= 14 ? 14 : 0
      if (!threshold) continue
      const key = `${cfg.name}:${cert.domain}:${threshold}`
      if (seen[key]) continue
      seen[key] = Date.now()
      alerts.push({
        at: new Date().toISOString(),
        level: threshold <= 3 ? 'critical' : 'warning',
        kind: 'cert',
        host: cfg.name,
        message: `${cert.domain} 证书还有 ${cert.days} 天过期，请续期（面板：服务器 → 概览 → 证书）`,
      })
    }
  }
  if (alerts.length) await appendAlerts(alerts)
  await patchState({ certLastRun: Date.now(), certAlerts: seen })
  return { alerts: alerts.length }
}


/* ---------- alert delivery (webhooks) ---------- */

function channelsFile() { return join(kitDir(), 'channels.json') }

async function loadChannels() {
  const all = await loadJsonFile('channels.json', { channels: [] })
  return Array.isArray(all.channels) ? all : { channels: [] }
}

async function saveChannels(all) {
  await saveJsonFile('channels.json', all)
}

const CHANNEL_TYPES = ['feishu', 'dingtalk', 'wecom', 'webhook']

function channelPayload(type, text, extra) {
  if (type === 'feishu') return { msg_type: 'text', content: { text } }
  if (type === 'dingtalk') return { msgtype: 'text', text: { content: text } }
  if (type === 'wecom') return { msgtype: 'text', text: { content: text } }
  return { text, ...extra }
}

async function sendChannel(channel, text, extra) {
  if (!channel?.url) throw new Error('webhook url is missing')
  const response = await fetch(channel.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(channelPayload(channel.type, text, extra)),
    signal: AbortSignal.timeout(10_000),
  })
  const body = await response.text().catch(() => '')
  return { ok: response.ok, status: response.status, body: body.slice(0, 300) }
}

function alertLine(alert) {
  const time = new Date(alert.at || Date.now()).toLocaleString('zh-CN', { hour12: false })
  const level = alert.level === 'critical' ? '🔴 严重' : alert.level === 'warning' ? '🟠 警告' : '🔵 提示'
  return `${level}｜${alert.host || ''}｜${alert.message}\n${time}`
}

/** Send new alerts to every enabled channel, deduplicating for 10 minutes. */
async function dispatchAlerts(alerts) {
  const list = (alerts || []).filter(Boolean)
  if (list.length === 0) return { sent: 0 }
  const { channels } = await loadChannels()
  const enabled = channels.filter(channel => channel.enabled !== false)
  if (enabled.length === 0) return { sent: 0 }

  const state = await loadState()
  const delivered = state.delivered ?? {}
  const now = Date.now()
  const maintenance = state.maintenance ?? {}
  const monitorsAll = await loadMonitors()
  const mutedKeys = new Set()
  for (const [hostName, list] of Object.entries(monitorsAll)) {
    for (const monitor of list) {
      if (!monitor) continue
      const muted = monitor.mutedUntil && new Date(monitor.mutedUntil).getTime() > now
      const acked = monitor.acked === true && monitor.lastOk === false
      if (muted || acked) mutedKeys.add(`${hostName}:${monitor.label || monitor.type + ' ' + monitor.target}`)
    }
  }
  const fresh = list.filter(alert => {
    const hostMuted = maintenance[alert.host] && new Date(maintenance[alert.host]).getTime() > now
    if (hostMuted) return false
    if (alert.kind === 'monitor' && [...mutedKeys].some(key => key.split(':')[0] === alert.host && alert.message.startsWith(key.slice(alert.host.length + 1)))) return false
    const key = `${alert.host}:${alert.level}:${alert.message}`.slice(0, 200)
    if (delivered[key] && now - delivered[key] < 10 * 60_000) return false
    delivered[key] = now
    return true
  })
  if (fresh.length === 0) return { sent: 0 }

  const text = fresh.map(alertLine).join('\n\n')
  const results = []
  for (const channel of enabled) {
    const events = Array.isArray(channel.events) && channel.events.length ? channel.events : ['critical', 'warning']
    if (!fresh.some(alert => events.includes(alert.level))) continue
    try {
      const result = await sendChannel(channel, text, { alerts: fresh })
      results.push({ channel: channel.id, ...result })
    } catch (error) {
      results.push({ channel: channel.id, ok: false, error: String(error?.message || error) })
    }
  }
  await patchState({ delivered })
  return { sent: results.filter(item => item.ok).length, results }
}

async function testChannel(channel) {
  const text = `✅ dsh-ops-kit 测试消息\n如果你看到这条，说明告警通道配置正确。\n${new Date().toLocaleString('zh-CN', { hour12: false })}`
  return sendChannel(channel, text, { test: true })
}


/** Coarse cross-instance lock: mkdir is atomic, stale locks expire. */
async function acquireLock(name, ttlMs = 5 * 60_000) {
  const dir = join(kitDir(), name)
  try {
    await mkdir(dir, { recursive: false })
    return true
  } catch {
    try {
      const info = await stat(dir)
      if (Date.now() - info.mtimeMs > ttlMs) {
        await rm(dir, { recursive: true, force: true })
        await mkdir(dir, { recursive: false })
        return true
      }
    } catch { /* ignore */ }
    return false
  }
}

async function releaseLock(name) {
  try { await rm(join(kitDir(), name), { recursive: true, force: true }) } catch { /* ignore */ }
}


/** Plain-language hints for a failing monitor, per type. */
function monitorHints(monitor, result) {
  const type = monitor.type
  if (type === 'http') {
    return [
      '先在浏览器或 curl 打开这个地址，确认返回码',
      '检查证书是否过期（本面板「证书」卡片会显示剩余天数）',
      '确认 nginx/应用本身在跑（「应用」页看服务状态）',
      '如果是 127.0.0.1 地址，说明只有本机能访问，检查端口是否监听',
    ]
  }
  if (type === 'port') {
    return [
      '确认对应服务在运行（systemctl status 服务名）',
      '检查端口是否在监听（ss -ltnp | grep 端口号）',
      '如果服务在跑但端口不通，看是不是只绑定了 127.0.0.1',
      '云服务器还要确认安全组/防火墙放行了该端口',
    ]
  }
  if (type === 'process') {
    return [
      '进程可能已退出或被杀，先看日志和 dmesg 有没有 OOM',
      '确认启动命令和用户是否正确（有的进程只能以特定用户启动）',
      '如果是 Java 进程，检查堆内存是否不足',
    ]
  }
  if (type === 'service') {
    return [
      'systemctl status 看具体报错',
      'journalctl -u 服务名 -n 50 看最近日志',
      '常见原因：配置写错、端口被占用、依赖服务未启动',
    ]
  }
  if (type === 'script') {
    return [
      '看脚本的退出码和输出（面板会显示最后一行输出）',
      '确认解释器存在：python 需要 python3，js 需要 node',
      '脚本里不要依赖交互式命令，非 0 退出即视为异常',
    ]
  }
  return ['检查目标配置是否正确']
}

/** Targeted checks when a monitor fails, so the user has somewhere to look. */
async function diagnoseMonitor(cfg, monitor) {
  const type = monitor.type
  const target = String(monitor.target || '')
  const checks = []
  const run = async (label, command, options = {}) => {
    const result = await ssh(cfg, command, options.timeoutMs || 25_000)
    const output = clip(`${result.stdout || ''}${cleanStderr(result.stderr)}`.trim(), 1200) || '(无输出)'
    const ok = typeof options.judge === 'function' ? options.judge(output, result) : result.ok
    checks.push({ label, ok, output })
  }

  if (type === 'port') {
    const [host, port] = target.split(':')
    await run('端口是否监听', `ss -ltnp 2>/dev/null | grep -E ':${Number(port) || port}\\b' || echo '没有进程监听该端口'`,
      { judge: output => !/没有进程监听/.test(output) })
    await run('本机连通性', `timeout 4 bash -c '</dev/tcp/${String(host).replace(/[^A-Za-z0-9.-]/g, '')}/${Number(port)}' 2>/dev/null && echo 可连接 || echo 连接失败`,
      { judge: output => /可连接/.test(output) })
    await run('防火墙状态', `systemctl is-active firewalld 2>/dev/null; iptables -S 2>/dev/null | head -15 || true`,
      { judge: () => true })
  } else if (type === 'process') {
    await run('匹配的进程', `pgrep -af ${q(target)} || echo '没有匹配的进程'`,
      { judge: output => !/没有匹配的进程/.test(output) })
    await run('最近的核心报错', `dmesg 2>/dev/null | grep -iE 'oom|killed process' | tail -5 || echo '(无)'`,
      { judge: output => /^\(无\)$/.test(output.trim()) })
  } else if (type === 'service') {
    const unit = target.replace(/[^A-Za-z0-9@._-]/g, '')
    await run('服务状态', `systemctl status ${unit} --no-pager 2>&1 | head -20`,
      { judge: output => /Active:\s*active/.test(output) })
    await run('最近日志', `journalctl -u ${unit} -n 30 --no-pager 2>&1 | tail -30`,
      { judge: () => true })
  } else if (type === 'http') {
    await run('HTTP 响应头', `curl -sS -I --max-time 10 ${q(target)} 2>&1 | head -20`,
      { judge: output => /HTTP\/\d\.\d 2\d\d|HTTP\/\d\.\d 3\d\d/.test(output) })
    await run('本机到目标', `curl -sS -o /dev/null -w 'code=%{http_code} time=%{time_total}s\\n' --max-time 10 ${q(target)} 2>&1`,
      { judge: output => /code=(2|3)\d\d/.test(output) })
    await run('监听端口', `nginx -T 2>/dev/null | grep -E 'listen|server_name' | head -10 || echo '(未检测到 nginx 配置)'`,
      { judge: () => true })
  } else {
    await run('脚本解释器', `command -v bash; command -v python3; command -v node; true`)
  }

  return {
    host: cfg.name,
    id: monitor.id,
    target,
    type,
    checks,
    hints: monitorHints(monitor, { ok: false }),
  }
}

export function apply(ctx) {
  hostCtx = ctx
  const tools = [
    asTool({
      name: 'ops_hosts',
      description:
        'List, add or remove SSH hosts in the ops inventory. Authentication uses a stored password '
        + '(0600 file) or your existing ssh key/agent; private keys are never copied.',
      parameters: {
        action: { type: 'string', enum: ['list', 'add', 'update', 'remove'], description: 'what to do; defaults to list' },
        name: { type: 'string', description: 'short host name used by the other ops tools' },
        host: { type: 'string', description: 'hostname or IP for action=add' },
        user: { type: 'string', description: 'ssh user; defaults to your local user name' },
        port: { type: 'number', description: 'ssh port; defaults to 22' },
        key: { type: 'string', description: 'private key path; omit to use ssh agent / default keys' },
        sudo: { type: 'boolean', description: 'run remote service actions through `sudo -n`' },
        defaultHost: { type: 'boolean', description: 'with action=add: make this the default host' },
        alias: { type: 'string', description: 'display name shown in the panel, such as 公司网站' },
        password: { type: 'string', description: 'with action=add: ssh password, stored locally in a 0600 file (prefer keys)' },
      },
      async execute(args = {}) {
        const data = await loadHosts()
        const action = args.action ?? 'list'
        if (action === 'update') {
          if (!args.name) throw new Error('action=update needs name')
          const host = data.hosts.find(h => h.name === args.name)
          if (!host) throw new Error(`unknown host ${args.name}`)
          if (args.host) host.host = String(args.host)
          if (args.user) host.user = String(args.user)
          if (args.port) host.port = Number(args.port)
          if (args.alias !== undefined) host.alias = String(args.alias)
          if (args.key !== undefined) host.key = args.key ? String(args.key) : null
          if (args.sudo !== undefined) host.sudo = args.sudo === true
          await saveHosts(data)
          if (args.password) await saveSecret(host.name, args.password)
          return { updated: host, hosts: data.hosts }
        }
        if (action === 'list') {
          return { hosts: data.hosts, defaultHost: data.defaultHost ?? null, file: hostsFile() }
        }
        if (action === 'add') {
          if (!args.name || !args.host) throw new Error('action=add needs both name and host')
          const row = {
            name: String(args.name),
            alias: args.alias ? String(args.alias) : null,
            host: String(args.host),
            user: args.user ?? process.env.USER ?? null,
            port: Number(args.port ?? 22),
            key: args.key ?? null,
            sudo: args.sudo === true,
          }
          data.hosts = data.hosts.filter(h => h.name !== row.name)
          data.hosts.push(row)
          if (args.defaultHost === true || !data.defaultHost) data.defaultHost = row.name
          await saveHosts(data)
          if (args.password) await saveSecret(row.name, args.password)
          const probe = await ssh(row, 'echo ok', 12_000)
          return { added: row, defaultHost: data.defaultHost ?? null, passwordStored: Boolean(args.password), tested: { ok: probe.ok, code: probe.code, error: probe.ok ? '' : cleanStderr(probe.stderr) }, file: hostsFile() }
        }
        if (action === 'remove') {
          if (!args.name) throw new Error('action=remove needs name')
          const before = data.hosts.length
          data.hosts = data.hosts.filter(h => h.name !== args.name)
          if (data.defaultHost === args.name) data.defaultHost = data.hosts[0]?.name ?? null
          await saveHosts(data)
          await saveSecret(args.name, null)
          return { removed: before - data.hosts.length, hosts: data.hosts, defaultHost: data.defaultHost ?? null }
        }
        throw new Error(`unknown action ${action}`)
      },
    }),

    asTool({
      name: 'ops_status',
      description:
        'One-screen health of a configured host: uptime and load, memory, root disk, failed systemd units, '
        + 'and Docker containers when Docker is present. Read-only.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const result = await statusOf(cfg)
        return { host: cfg.name, address: target(cfg), ...summary(result, cfg) }
      },
    }),

    asTool({
      name: 'ops_check_all',
      description:
        'Check every configured host in parallel and record the run in the local history file. '
        + 'Returns one bounded summary row per host (no full logs).',
      parameters: {},
      async execute() {
        const out = await statusAll()
        return {
          at: out.at,
          elapsedMs: out.elapsedMs,
          results: out.results.map(row => ({
            host: row.host,
            ok: row.ok,
            code: row.code,
            elapsedMs: row.elapsedMs,
            summary: row.ok ? firstLines(row.output) : clip(row.error, 300),
            ...(row.ok || !row.hint ? {} : { hint: row.hint }),
          })),
        }
      },
    }),

    asTool({
      name: 'ops_alerts',
      description: 'Recent alerts produced by scheduled checks: host down, recovered, disk pressure, failed systemd units.',
      parameters: {
        limit: { type: 'number', description: 'how many entries; defaults to 20' },
      },
      async execute(args = {}) {
        const limit = Math.min(Number(args.limit ?? 20) || 20, ALERT_LIMIT)
        return { entries: (await loadAlerts()).slice(0, limit) }
      },
    }),

    asTool({
      name: 'ops_config',
      description:
        'Read or change the scheduled-check settings: enabled, intervalMinutes, diskWarnPercent. '
        + 'Called with no arguments it returns the effective configuration and the last run time.',
      parameters: {
        enabled: { type: 'boolean', description: 'turn scheduled checks on or off' },
        intervalMinutes: { type: 'number', description: 'minutes between automatic checks (1-1440)' },
        diskWarnPercent: { type: 'number', description: 'root-disk warning threshold in percent (50-99)' },
        metricsMinutes: { type: 'number', description: 'minutes between metric samples (1-60)' },
        timeoutSec: { type: 'number', description: 'default request timeout in seconds (5-300)' },
        scanSec: { type: 'number', description: 'inventory scan timeout in seconds (10-600)' },
        actionSec: { type: 'number', description: 'action/log timeout in seconds (10-600)' },
        quickCommands: { type: 'array', items: { type: 'string' }, description: 'custom quick commands shown under the terminal (max 12)' },
        aiEnabled: { type: 'boolean', description: 'turn the AI assistant on or off' },
        aiProvider: { type: 'string', description: 'provider id for the ops AI; empty means the DSH default model' },
        aiModel: { type: 'string', description: 'model id for the ops AI; empty means the DSH default model' },
        uiMode: { type: 'string', enum: ['simple', 'pro'], description: 'panel mode: simple hides technical pages (for non-technical users)' },
        logKeepDays: { type: 'number', description: 'keep rotated logs for N days before cleanup deletes them (default 7)' },
        logJournalMb: { type: 'number', description: 'systemd journal size cap in MB (default 200)' },
        logAutoEnabled: { type: 'boolean', description: 'run the log cleanup automatically once a day' },
        logAutoHour: { type: 'number', description: 'auto cleanup hour 0-23 (default 3)' },
        logAutoMinute: { type: 'number', description: 'auto cleanup minute 0-59 (default 0)' },
        logAutoMinDisk: { type: 'number', description: 'only auto clean when the disk is at least this percent full (default 80)' },
        logGrowAlertMb: { type: 'number', description: 'alert when logs grow more than this many MB in an hour (default 200)' },
      },
      async execute(args = {}) {
        const patch = {}
        if (typeof args.enabled === 'boolean') patch.enabled = args.enabled
        if (typeof args.intervalMinutes === 'number') patch.intervalMinutes = Math.max(1, Math.min(Math.round(args.intervalMinutes), 1440))
        if (typeof args.diskWarnPercent === 'number') patch.diskWarnPercent = Math.max(50, Math.min(Math.round(args.diskWarnPercent), 99))
        if (typeof args.metricsMinutes === 'number') patch.metricsMinutes = Math.max(1, Math.min(Math.round(args.metricsMinutes), 60))
        if (typeof args.timeoutSec === 'number') patch.timeoutSec = Math.max(5, Math.min(Math.round(args.timeoutSec), 300))
        if (typeof args.scanSec === 'number') patch.scanSec = Math.max(10, Math.min(Math.round(args.scanSec), 600))
        if (typeof args.actionSec === 'number') patch.actionSec = Math.max(10, Math.min(Math.round(args.actionSec), 600))
        if (args.uiMode === 'simple' || args.uiMode === 'pro') patch.uiMode = args.uiMode
        if (typeof args.logKeepDays === 'number') patch.logKeepDays = Math.max(1, Math.min(Math.round(args.logKeepDays), 90))
        if (typeof args.logJournalMb === 'number') patch.logJournalMb = Math.max(50, Math.min(Math.round(args.logJournalMb), 4096))
        if (typeof args.logAutoEnabled === 'boolean') patch.logAutoEnabled = args.logAutoEnabled
        if (typeof args.logAutoHour === 'number') patch.logAutoHour = Math.max(0, Math.min(Math.round(args.logAutoHour), 23))
        if (typeof args.logAutoMinute === 'number') patch.logAutoMinute = Math.max(0, Math.min(Math.round(args.logAutoMinute), 59))
        if (typeof args.logAutoMinDisk === 'number') patch.logAutoMinDisk = Math.max(50, Math.min(Math.round(args.logAutoMinDisk), 99))
        if (typeof args.logGrowAlertMb === 'number') patch.logGrowAlertMb = Math.max(50, Math.min(Math.round(args.logGrowAlertMb), 10240))
        if (typeof args.aiEnabled === 'boolean') patch.aiEnabled = args.aiEnabled
        if (typeof args.aiProvider === 'string') patch.aiProvider = args.aiProvider.slice(0, 80)
        if (typeof args.aiModel === 'string') patch.aiModel = args.aiModel.slice(0, 120)
        if (Array.isArray(args.quickCommands)) {
          patch.quickCommands = args.quickCommands.map(item => String(item ?? '').trim()).filter(Boolean).slice(0, 12).map(item => item.slice(0, 160))
        }
        const config = Object.keys(patch).length > 0 ? await saveConfig(patch) : await loadConfig()
        const state = await loadState()
        return {
          config,
          lastRunAt: state.lastRunAt ? new Date(state.lastRunAt).toISOString() : null,
          file: configFile(),
        }
      },
    }),

    asTool({
      name: 'ops_metrics',
      description: 'CPU / memory / disk samples for one host from the local metrics history (sampled by the scheduler).',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        hours: { type: 'number', description: 'window in hours; defaults to 6' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const hours = Math.min(Math.max(Number(args.hours ?? 6) || 6, 1), 24 * 30)
        const rows = await loadMetrics(cfg.name, Date.now() - hours * 3_600_000)
        const last = rows[rows.length - 1] || null
        return { host: cfg.name, hours, samples: rows.length, last, recent: rows.slice(-24).map(r => ({ ts: r.ts, cpu: r.cpu, mem: r.mem, disk: r.disk })) }
      },
    }),

    asTool({
      name: 'ops_inventory',
      description: 'Read-only inventory of a host: listening ports, running services, containers, nginx sites, java processes, crontab and mounts.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        refresh: { type: 'boolean', description: 're-scan the host instead of returning the cached inventory' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const cached = args.refresh === true ? null : await loadInventory(cfg.name)
        const inv = cached ?? await discover(cfg)
        return {
          host: inv.host,
          at: inv.at,
          apps: inv.apps.slice(0, 30),
          ports: inv.ports.slice(0, 20),
          mounts: inv.mounts,
          crontab: inv.crontab.slice(0, 10),
        }
      },
    }),

    asTool({
      name: 'ops_backup',
      description: 'Back up a MySQL database or a directory on a host, list backups, restore or delete one.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'backup', 'restore', 'remove'], description: 'defaults to list' },
        type: { type: 'string', enum: ['mysql', 'dir'], description: 'with action=backup' },
        database: { type: 'string', description: 'database name for mysql (empty = all)' },
        path: { type: 'string', description: 'directory to archive with type=dir' },
        dir: { type: 'string', description: 'where backups are stored on the server, default /home/backup' },
        keep: { type: 'number', description: 'how many backups to keep, default 7' },
        id: { type: 'string', description: 'backup id for restore/remove' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const all = await loadJsonFile('backups.json', {})
        if ((args.action ?? 'list') === 'list') return { host: cfg.name, backups: all[cfg.name] || [] }
        if (args.action === 'restore') return restoreBackup(cfg, String(args.id ?? ''))
        if (args.action === 'remove') {
          const list = all[cfg.name] || []
          const record = list.find(item => item.id === args.id)
          if (record) await ssh(cfg, `rm -f ${q(record.file)}`, 30_000)
          all[cfg.name] = list.filter(item => item.id !== args.id)
          await saveJsonFile('backups.json', all)
          return { host: cfg.name, backups: all[cfg.name] }
        }
        return runBackup(cfg, args)
      },
    }),

    asTool({
      name: 'ops_health',
      description: 'Score one host 0-100 and list the issues worth fixing first (disk, memory, failed units, certificates, backups, monitors).',
      parameters: { host: { type: 'string', description: 'host name from ops_hosts' } },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return computeHealth(cfg)
      },
    }),

    asTool({
      name: 'ops_cert',
      description: 'List TLS certificates of the sites on a host and their remaining days, or renew them with certbot (dry run by default).',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'renew'], description: 'defaults to list' },
        dryRun: { type: 'boolean', description: 'with action=renew, default true' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        if (args.action === 'renew') return renewCerts(cfg, args.dryRun !== false)
        return { host: cfg.name, certs: await scanCerts(cfg) }
      },
    }),

    asTool({
      name: 'ops_cron',
      description: 'List, add or remove crontab entries on a host.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'add', 'remove'], description: 'defaults to list' },
        command: { type: 'string', description: 'shell command for action=add' },
        minute: { type: 'string', description: 'minute field, default 0' },
        hour: { type: 'string', description: 'hour field, default 3' },
        day: { type: 'string', description: 'day of month, default *' },
        month: { type: 'string', description: 'month, default *' },
        weekday: { type: 'string', description: 'day of week, default *' },
        index: { type: 'number', description: 'line index for action=remove' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        if (args.action === 'add') return addCron(cfg, args)
        if (args.action === 'remove') return removeCron(cfg, args.index)
        return { host: cfg.name, jobs: await listCron(cfg) }
      },
    }),

    asTool({
      name: 'ops_file_history',
      description: 'List the .bak.<ts> versions of a config file, show a diff, or restore one of them.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        path: { type: 'string', description: 'file path on the host' },
        action: { type: 'string', enum: ['list', 'diff', 'restore'], description: 'defaults to list' },
        backup: { type: 'string', description: 'backup file path for diff/restore' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const path = String(args.path ?? '')
        if (args.action === 'diff') return fileDiff(cfg, path, String(args.backup ?? ''))
        if (args.action === 'restore') return fileRestore(cfg, path, String(args.backup ?? ''))
        return { host: cfg.name, backups: await fileHistory(cfg, path) }
      },
    }),

    asTool({
      name: 'ops_audit',
      description: 'Recent state-changing actions on the servers (restart, backup, restore, deploy, file delete/chmod, monitor changes), newest first.',
      parameters: { limit: { type: 'number', description: 'how many entries; defaults to 50' } },
      async execute(args = {}) {
        const all = await loadAudit()
        return { entries: all.entries.slice(0, Math.max(1, Math.min(Number(args.limit) || 50, 200))) }
      },
    }),

    asTool({
      name: 'ops_channels',
      description: 'List, add, remove or test alert delivery channels (feishu / dingtalk / wecom / generic webhook).',
      parameters: {
        action: { type: 'string', enum: ['list', 'add', 'remove', 'test'], description: 'defaults to list' },
        type: { type: 'string', enum: ['feishu', 'dingtalk', 'wecom', 'webhook'] },
        url: { type: 'string', description: 'webhook URL' },
        name: { type: 'string', description: 'display name' },
        events: { type: 'array', items: { type: 'string' }, description: 'levels to send: critical / warning / info' },
        id: { type: 'string', description: 'channel id for remove/test' },
      },
      async execute(args = {}) {
        const all = await loadChannels()
        if ((args.action ?? 'list') === 'list') return { channels: all.channels }
        if (args.action === 'remove') {
          all.channels = all.channels.filter(item => item.id !== args.id)
          await saveChannels(all)
          return { channels: all.channels }
        }
        if (args.action === 'test') {
          const channel = all.channels.find(item => item.id === args.id)
          if (!channel) throw new Error('channel not found')
          return testChannel(channel)
        }
        const type = CHANNEL_TYPES.includes(args.type) ? args.type : 'webhook'
        if (!/^https?:\/\//.test(String(args.url || ''))) throw new Error('webhook url must start with http(s)://')
        const channel = {
          id: `c${Date.now().toString(36)}`,
          type,
          name: args.name || type,
          url: String(args.url),
          events: Array.isArray(args.events) && args.events.length ? args.events : ['critical', 'warning'],
          enabled: true,
        }
        all.channels = [...all.channels, channel]
        await saveChannels(all)
        return { channels: all.channels, channel }
      },
    }),

    asTool({
      name: 'ops_deploy',
      description: 'Save and run a deploy job (git pull, build, restart, health check, auto rollback) on a host.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'save', 'remove', 'run'], description: 'defaults to list' },
        id: { type: 'string', description: 'job id for run/remove' },
        name: { type: 'string', description: 'job name' },
        jobDir: { type: 'string', description: 'project directory on the server' },
        repo: { type: 'string', description: 'git remote (optional, empty means no pull)' },
        branch: { type: 'string', description: 'branch, default origin/main' },
        build: { type: 'string', description: 'build command' },
        restart: { type: 'string', description: 'restart command' },
        health: { type: 'string', description: 'health check URL' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const all = await loadJsonFile('deploys.json', {})
        const list = all[cfg.name] || []
        if ((args.action ?? 'list') === 'list') return { host: cfg.name, jobs: list }
        if (args.action === 'remove') {
          all[cfg.name] = list.filter(item => item.id !== args.id)
          await saveJsonFile('deploys.json', all)
          return { host: cfg.name, jobs: all[cfg.name] }
        }
        if (args.action === 'save') {
          const job = { id: args.id || `d${Date.now().toString(36)}`, name: args.name || '发布', dir: args.jobDir, repo: args.repo || '', branch: args.branch || 'origin/main', build: args.build || '', restart: args.restart || '', health: args.health || '', rollback: true }
          all[cfg.name] = args.id ? list.map(item => item.id === args.id ? { ...item, ...job } : item) : [...list, job]
          await saveJsonFile('deploys.json', all)
          return { host: cfg.name, jobs: all[cfg.name], job }
        }
        const job = list.find(item => item.id === args.id)
        if (!job) throw new Error('deploy job not found')
        return runDeploy(cfg, job)
      },
    }),

    asTool({
      name: 'ops_maintenance',
      description: 'Put one host into maintenance for N minutes (0 ends it). Alerts are still recorded but not delivered while maintenance is active.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        minutes: { type: 'number', description: 'duration in minutes; 0 ends maintenance' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const state = await loadState()
        const maintenance = { ...(state.maintenance ?? {}) }
        const minutes = Number(args.minutes) || 0
        if (minutes > 0) maintenance[cfg.name] = new Date(Date.now() + minutes * 60_000).toISOString()
        else delete maintenance[cfg.name]
        await patchState({ maintenance })
        return { host: cfg.name, until: maintenance[cfg.name] ?? null }
      },
    }),

    asTool({
      name: 'ops_ack',
      description: 'Acknowledge a failing monitor (stop repeat notifications until it recovers), or mute it for N minutes, or clear both.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        id: { type: 'string', description: 'monitor id' },
        minutes: { type: 'number', description: 'mute for N minutes instead of acknowledging' },
        clear: { type: 'boolean', description: 'clear the acknowledgement and mute' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const all = await loadMonitors()
        const monitor = (all[cfg.name] || []).find(item => item.id === args.id)
        if (!monitor) throw new Error('monitor not found')
        if (args.clear) { delete monitor.acked; delete monitor.mutedUntil }
        else if (args.minutes) monitor.mutedUntil = new Date(Date.now() + Number(args.minutes) * 60_000).toISOString()
        else monitor.acked = true
        await saveMonitors(all)
        return { host: cfg.name, id: monitor.id, acked: monitor.acked === true, mutedUntil: monitor.mutedUntil ?? null }
      },
    }),

    asTool({
      name: 'ops_services',
      description: 'Business services for a host: a few monitors presented as one state. List, create from monitor ids, or remove.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'create', 'remove'], description: 'defaults to list' },
        id: { type: 'string', description: 'service id for remove' },
        name: { type: 'string', description: 'service name, e.g. 网站' },
        ids: { type: 'array', items: { type: 'string' }, description: 'monitor ids that make up the service' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const all = await loadServices()
        if ((args.action ?? 'list') === 'list') return { host: cfg.name, services: await servicesFor(cfg.name) }
        if (args.action === 'remove') {
          all.services = all.services.filter(item => item.id !== args.id)
          await saveServices(all)
          return { host: cfg.name, services: await servicesFor(cfg.name) }
        }
        const ids = Array.isArray(args.ids) ? args.ids.filter(Boolean) : []
        if (ids.length === 0) throw new Error('ids is required')
        const service = { id: `s${Date.now().toString(36)}`, host: cfg.name, name: String(args.name || '业务服务').slice(0, 40), ids }
        all.services = [...all.services, service]
        await saveServices(all)
        return { host: cfg.name, services: await servicesFor(cfg.name) }
      },
    }),

    asTool({
      name: 'ops_templates',
      description: 'Save, list, remove or apply monitor templates. A template is a named set of monitors that can be applied to one or many hosts at once.',
      parameters: {
        action: { type: 'string', enum: ['list', 'save', 'remove', 'apply'], description: 'defaults to list' },
        id: { type: 'string', description: 'template id for remove/apply' },
        name: { type: 'string', description: 'template name for save' },
        items: { type: 'array', items: { type: 'object' }, description: 'monitors for save: {type,target,label,intervalMinutes,maxAttempts,script,language}' },
        hosts: { type: 'array', items: { type: 'string' }, description: 'hosts for apply; omit for all hosts' },
      },
      async execute(args = {}) {
        const all = await loadTemplates()
        const action = args.action ?? 'list'
        if (action === 'list') return { templates: all.templates }
        if (action === 'remove') {
          all.templates = all.templates.filter(item => item.id !== args.id)
          await saveTemplates(all)
          return { templates: all.templates }
        }
        if (action === 'apply') {
          const template = all.templates.find(item => item.id === args.id)
          if (!template) throw new Error('template not found')
          const hostsList = (await loadHosts()).hosts
          const hosts = Array.isArray(args.hosts) && args.hosts.length ? args.hosts : hostsList.map(cfg => cfg.name)
          return applyTemplate(template, hosts)
        }
        const items = (args.items || []).map(sanitizeMonitorItem).filter(Boolean)
        if (items.length === 0) throw new Error('template has no monitors')
        const template = { id: args.id || `t${Date.now().toString(36)}`, name: String(args.name || '模板').slice(0, 40), items, createdAt: new Date().toISOString() }
        all.templates = args.id ? all.templates.map(item => item.id === args.id ? { ...item, ...template } : item) : [...all.templates, template]
        await saveTemplates(all)
        return { templates: all.templates, template }
      },
    }),

    asTool({
      name: 'ops_monitors',
      description:
        'List, add, remove, test or diagnose service monitors on a host. Types: http (URL), port (host:port), '
        + 'process (command pattern), service (systemd unit), script (shell/python/js, exit 0/1/2/3 = ok/warn/crit/unknown).',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        action: { type: 'string', enum: ['list', 'add', 'remove', 'test', 'diagnose'], description: 'defaults to list' },
        type: { type: 'string', enum: ['http', 'port', 'process', 'service', 'script'], description: 'with action=add' },
        language: { type: 'string', enum: ['shell', 'python', 'js'], description: 'with type=script' },
        script: { type: 'string', description: 'with type=script: the script body' },
        target: { type: 'string', description: 'URL, host:port, process pattern or unit name' },
        label: { type: 'string', description: 'short display name' },
        intervalMinutes: { type: 'number', description: 'check interval; defaults to 5' },
        maxAttempts: { type: 'number', description: 'consecutive failures before alerting; defaults to 3' },
        id: { type: 'string', description: 'with action=remove or test' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        const all = await loadMonitors()
        const list = all[cfg.name] || []
        if ((args.action ?? 'list') === 'list') return { host: cfg.name, monitors: list }
        if (args.action === 'remove') {
          all[cfg.name] = list.filter(item => item.id !== args.id)
          await saveMonitors(all)
          return { host: cfg.name, monitors: all[cfg.name] }
        }
        if (args.action === 'test') {
          const monitor = list.find(item => item.id === args.id)
          if (!monitor) throw new Error('monitor not found')
          const result = await runMonitor(cfg, monitor)
          return { host: cfg.name, id: monitor.id, result, hints: result.ok ? [] : monitorHints(monitor, result) }
        }
        if (args.action === 'diagnose') {
          const monitor = list.find(item => item.id === args.id)
          if (!monitor) throw new Error('monitor not found')
          return diagnoseMonitor(cfg, monitor)
        }
        const monitor = {
          id: `m${Date.now().toString(36)}`,
          type: ['http', 'port', 'process', 'service', 'script'].includes(args.type) ? args.type : 'http',
          target: String(args.target ?? '').trim(),
          label: String(args.label ?? '').trim(),
          intervalMinutes: Math.max(1, Math.min(Number(args.intervalMinutes) || 5, 1440)),
          maxAttempts: Math.max(1, Math.min(Number(args.maxAttempts) || 3, 10)),
          createdAt: new Date().toISOString(),
          ...(['shell', 'python', 'js'].includes(args.language) ? { language: args.language } : {}),
          ...(args.script ? { script: String(args.script).slice(0, 4000) } : {}),
        }
        if (monitor.type === 'script' ? !monitor.script : !monitor.target) {
          throw new Error(monitor.type === 'script' ? 'script is required' : 'target is required')
        }
        const result = await runMonitor(cfg, monitor)
        monitor.last = result
        monitor.lastOk = result.ok
        all[cfg.name] = [...list, monitor]
        await saveMonitors(all)
        return { host: cfg.name, monitor, result }
      },
    }),

    asTool({
      name: 'ops_ai_models',
      description: 'List the providers and models the ops AI can use, plus which one is currently selected.',
      parameters: {},
      async execute() {
        const ctx = hostCtx
        const llm = ctx ? (typeof ctx.get === 'function' ? (ctx.get('llm') ?? ctx.llm) : ctx.llm) : null
        const defaults = ctx ? (typeof ctx.get === 'function' ? (ctx.get('agentDefaultModel') ?? ctx.agentDefaultModel) : ctx.agentDefaultModel) : null
        const config = await loadConfig()
        return {
          providers: await collectModels(llm),
          defaultSelection: defaults?.currentSelection?.() ?? null,
          config: { aiEnabled: config.aiEnabled !== false, aiProvider: config.aiProvider || '', aiModel: config.aiModel || '' },
        }
      },
    }),

    asTool({
      name: 'ops_ask',
      description:
        'Ask a plain-language question about a host. The model runs read-only commands itself and returns a short answer, '
        + 'plus the commands it ran. State-changing commands are returned as needsConfirm instead of executed.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        question: { type: 'string', description: 'what the user asked, e.g. mysql 运行了吗' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return askAboutHost(cfg, String(args.question ?? ''))
      },
    }),

    asTool({
      name: 'ops_ai_command',
      description: 'Turn a plain-language ops intent into ONE shell command for a host (no execution).',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        intent: { type: 'string', description: 'what the user wants, in natural language' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return aiCommand(cfg, String(args.intent ?? ''))
      },
    }),

    asTool({
      name: 'ops_diagnose',
      description:
        'Plain-language diagnosis of one host: disk, memory, failed services, web ports and app state, '
        + 'with suggested next actions. Optionally pass the user question to focus the checks.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        question: { type: 'string', description: 'what the user asked, e.g. 网站为什么打不开' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return diagnose(cfg, String(args.question ?? ''))
      },
    }),

    asTool({
      name: 'ops_files',
      description: 'List one directory on a host with sizes and mtimes.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        path: { type: 'string', description: 'absolute directory path; defaults to /' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return listDir(cfg, String(args.path ?? '/'))
      },
    }),

    asTool({
      name: 'ops_disk',
      description: 'Directory sizes one level below a path, largest first. Use it to find what filled the disk.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        path: { type: 'string', description: 'absolute path; defaults to /' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return diskUsage(cfg, String(args.path ?? '/'))
      },
    }),

    asTool({
      name: 'ops_ps',
      description: 'Top processes on a host by CPU or memory.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        sort: { type: 'string', enum: ['cpu', 'mem'], description: 'sort key; defaults to cpu' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return processList(cfg, args.sort === 'mem' ? 'mem' : 'cpu')
      },
    }),

    asTool({
      name: 'ops_kill',
      description: 'Send a signal (TERM by default, KILL when asked) to one pid. Requires confirm=true.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        pid: { type: 'number', description: 'process id' },
        signal: { type: 'string', enum: ['TERM', 'KILL', 'HUP'], description: 'signal; defaults to TERM' },
        confirm: { type: 'boolean', description: 'must be true' },
      },
      async execute(args = {}) {
        if (args.confirm !== true) throw new Error('killing a process needs confirm=true')
        const cfg = pickHost(await loadHosts(), args.host)
        return killProcess(cfg, args.pid, args.signal ?? 'TERM')
      },
    }),

    asTool({
      name: 'ops_logs',
      description: 'Last N lines from a systemd unit, a log file, a bare pid or a java app. Use source "nginx.service", "file:/var/log/nginx/error.log", "pid:1234" for one process, or "jar:app.jar" to follow a java app across restarts.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        source: { type: 'string', description: 'unit name, file:/absolute/path, pid:<pid>, or jar:<jar name>' },
        lines: { type: 'number', description: 'line count; defaults to 200' },
        sinceMinutes: { type: 'number', description: 'only journal entries from the last N minutes' },
        grep: { type: 'string', description: 'case-insensitive keyword filter' },
        level: { type: 'string', enum: ['error', 'warn'], description: 'only error or warning lines' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return tailLog(cfg, String(args.source ?? ''), args.lines ?? 200, { sinceMinutes: args.sinceMinutes, grep: args.grep, level: args.level })
      },
    }),

    asTool({
      name: 'ops_ssl',
      description: 'Check the TLS certificate a host serves for a domain: subject, issuer, expiry and days left.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        domain: { type: 'string', description: 'domain to check, e.g. example.com' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return sslCheck(cfg, String(args.domain ?? ''))
      },
    }),

    asTool({
      name: 'ops_config_file',
      description: 'Read one configuration file from a host (nginx, redis, my.cnf, systemd units, /opt).',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        path: { type: 'string', description: 'absolute path inside the allowed config area' },
      },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return readRemoteFile(cfg, String(args.path ?? ''))
      },
    }),

    asTool({
      name: 'ops_save_config',
      description: 'Write one configuration file on a host after backing it up. Requires confirm=true.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts' },
        path: { type: 'string', description: 'absolute path inside the allowed config area' },
        content: { type: 'string', description: 'complete new file content' },
        confirm: { type: 'boolean', description: 'must be true' },
      },
      async execute(args = {}) {
        if (args.confirm !== true) throw new Error('writing a config needs confirm=true')
        const cfg = pickHost(await loadHosts(), args.host)
        return writeRemoteFile(cfg, String(args.path ?? ''), String(args.content ?? ''))
      },
    }),

    asTool({
      name: 'ops_ssh_test',
      description: 'Test the SSH connection to one host and return ok, latency in ms, auth kind and the failure reason.',
      parameters: { host: { type: 'string', description: 'host name from ops_hosts' } },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return testConnection(cfg)
      },
    }),

    asTool({
      name: 'ops_ssh_install_key',
      description: 'Install this machine\'s ~/.ssh/id_ed25519.pub on a host (uses the stored password when present), so later connections need no password.',
      parameters: { host: { type: 'string', description: 'host name from ops_hosts' } },
      async execute(args = {}) {
        const cfg = pickHost(await loadHosts(), args.host)
        return installKey(cfg)
      },
    }),

    asTool({
      name: 'ops_cleanup',
      description:
        'Free disk space on one host: vacuum the systemd journal to 200 MB and delete rotated logs '
        + '(*.gz, *.old, messages-/secure-/maillog-/cron-*) older than 7 days. Recent logs and business '
        + 'data are untouched. Returns the disk percentage before and after.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        confirm: { type: 'boolean', description: 'must be true: this deletes log data' },
      },
      async execute(args = {}) {
        if (args.confirm !== true) throw new Error('cleanup deletes log data; rerun with confirm=true')
        const cfg = pickHost(await loadHosts(), args.host)
        return cleanupDisk(cfg)
      },
    }),

    asTool({
      name: 'ops_batch',
      description:
        'Run one command on several configured hosts in parallel and return a bounded result per host. '
        + 'Omit hosts to target every host. Destructive commands need confirm=true.',
      parameters: {
        command: { type: 'string', description: 'shell command to run on each host' },
        hosts: { type: 'array', items: { type: 'string' }, description: 'host names; omit for all hosts' },
        confirm: { type: 'boolean', description: 'required for destructive commands' },
      },
      async execute(args = {}) {
        const command = String(args.command ?? '').trim()
        if (!command) throw new Error('command is required')
        const risk = classifyCommand(command)
        if (risk.dangerous && args.confirm !== true) {
          throw new Error(`这条命令可能造成不可逆的破坏：${risk.reasons.join('；')}。确认要执行就带 confirm=true 重来一次。`)
        }
        return batchRun(command, Array.isArray(args.hosts) ? args.hosts : undefined)
      },
    }),

    asTool({
      name: 'ops_run',
      description:
        'Run one shell command on a configured host over SSH and return stdout/stderr/exit code. '
        + 'Destructive commands (rm -rf /, mkfs, dd to a device, shutdown/reboot) need confirm=true.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        command: { type: 'string', description: 'shell command to run remotely' },
        timeoutMs: { type: 'number', description: 'timeout in milliseconds; defaults to 20000' },
        confirm: { type: 'boolean', description: 'required for destructive commands' },
      },
      async execute(args = {}) {
        const command = String(args.command ?? '').trim()
        if (!command) throw new Error('command is required')
        const risk = classifyCommand(command)
        if (risk.dangerous && args.confirm !== true) {
          throw new Error(`这条命令可能造成不可逆的破坏：${risk.reasons.join('；')}。确认要执行就带 confirm=true 重来一次。`)
        }
        const cfg = pickHost(await loadHosts(), args.host)
        const result = await ssh(cfg, command, Number(args.timeoutMs ?? 20_000))
        return { host: cfg.name, command, ...summary(result) }
      },
    }),

    asTool({
      name: 'ops_service',
      description:
        'systemd service status, logs or lifecycle on a configured host. '
        + 'start/stop/restart need confirm=true.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        service: { type: 'string', description: 'unit name, such as nginx or my-api.service' },
        action: { type: 'string', enum: ['status', 'logs', 'start', 'stop', 'restart'], description: 'defaults to status' },
        lines: { type: 'number', description: 'with action=logs: how many journal lines; defaults to 50' },
        confirm: { type: 'boolean', description: 'required for start/stop/restart' },
      },
      async execute(args = {}) {
        const service = String(args.service ?? '').trim()
        if (!service) throw new Error('service is required')
        const action = args.action ?? 'status'
        if (['start', 'stop', 'restart'].includes(action) && args.confirm !== true) {
          throw new Error(`action=${action} changes state; rerun with confirm=true`)
        }
        const cfg = pickHost(await loadHosts(), args.host)
        const prefix = cfg.sudo ? 'sudo -n ' : ''
        const command = action === 'logs'
          ? `${prefix}journalctl -u ${service} -n ${Number(args.lines ?? 50)} --no-pager`
          : `${prefix}systemctl ${action} ${service}`
        const result = await ssh(cfg, command, 30_000)
        return { host: cfg.name, service, action, ...summary(result) }
      },
    }),

    asTool({
      name: 'ops_docker',
      description:
        'Docker overview on a configured host: containers, logs, inspect, or restart. '
        + 'restart needs confirm=true. Uses the host Docker socket; no Docker SDK.',
      parameters: {
        host: { type: 'string', description: 'host name from ops_hosts; defaults to the default host' },
        action: { type: 'string', enum: ['ps', 'logs', 'inspect', 'restart'], description: 'defaults to ps' },
        container: { type: 'string', description: 'container name or id; required except for ps' },
        lines: { type: 'number', description: 'with action=logs: tail lines; defaults to 80' },
        confirm: { type: 'boolean', description: 'required for restart' },
      },
      async execute(args = {}) {
        const action = args.action ?? 'ps'
        const container = String(args.container ?? '').trim()
        if (action !== 'ps' && !container) throw new Error('container is required')
        if (action === 'restart' && args.confirm !== true) {
          throw new Error('action=restart changes state; rerun with confirm=true')
        }
        const cfg = pickHost(await loadHosts(), args.host)
        const prefix = cfg.sudo ? 'sudo -n ' : ''
        const quoted = container.replace(/[^A-Za-z0-9_.-]/g, '')
        const command = {
          ps: `${prefix}docker ps -a --format "{{.Names}}\\t{{.Status}}\\t{{.Image}}"`,
          logs: `${prefix}docker logs --tail ${Number(args.lines ?? 80)} ${quoted}`,
          inspect: `${prefix}docker inspect --format '{{json .State}}' ${quoted}`,
          restart: `${prefix}docker restart ${quoted}`,
        }[action]
        const result = await ssh(cfg, command, 30_000)
        return { host: cfg.name, action, container: container || null, ...summary(result) }
      },
    }),
  ]

  for (const tool of tools) {
    ctx.effect(() => ctx.tools.register(tool))
  }

  ctx.inject(['webServer'], (inner) => {
    inner.effect(() => inner.webServer.register({
      kind: 'prefix',
      path: '/ops-kit/api',
      handler: createApiHandler({ connection: typeof ctx.get === 'function' ? ctx.get('connection') : undefined }),
    }))
  })

  ctx.effect(() => () => {
    for (const id of [...termSessions.keys()]) terminalClose(id)
  })

  ctx.effect(() => {
    const tick = () => {
      void runScheduledPass().catch(error => softFail('scheduled pass', error))
      void runMetricsPass().catch(error => softFail('metrics pass', error))
      void runMonitorPass().catch(error => softFail('monitor pass', error))
      void checkCertAlerts().catch(error => softFail('cert alerts', error))
      void logGrowthPass().catch(error => softFail('log growth', error))
      void logAutoCleanPass().catch(error => softFail('log auto clean', error))
    }
    const previous = globalThis.__opsKitScheduler
    if (previous) { clearInterval(previous.handle); clearTimeout(previous.first) }
    const handle = setInterval(tick, 60_000)
    handle.unref?.()
    const first = setTimeout(tick, 20_000)
    first.unref?.()
    globalThis.__opsKitScheduler = { handle, first }
    return () => {
      clearInterval(handle)
      clearTimeout(first)
      if (globalThis.__opsKitScheduler?.handle === handle) globalThis.__opsKitScheduler = null
    }
  })
}

/** Internals for the test suite; not part of the plugin API. */
export const __test = {
  q,
  loadState,
  friendlyUnit,
  appKey,
  clip,
  pickHost,
  safeUnit,
  classifyCommand,
  looksDangerous,
  fileAllowed,
  fsSafePath,
  logSafePath,
  jobSnapshot,
}
