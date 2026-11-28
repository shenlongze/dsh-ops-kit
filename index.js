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

import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { chmod } from 'node:fs/promises'

const run = promisify(execFile)

export const name = 'dsh-ops-kit'
export const inject = ['tools', 'webServer']

const MAX_OUTPUT = 8_000

/** Host context, set in apply; used for the optional AI diagnosis. */
let hostCtx = null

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

/** Passwords live in a 0600 file next to the inventory; keys are still preferred. */
async function loadSecrets() {
  try {
    const data = JSON.parse(await readFile(secretsFile(), 'utf8'))
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

async function saveSecret(name, password) {
  const all = await loadSecrets()
  if (password) all[name] = { password: Buffer.from(String(password), 'utf8').toString('base64'), at: new Date().toISOString() }
  else delete all[name]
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
  } catch {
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
  } catch {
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
        stream.on('data', (chunk) => { stdout += chunk.toString('utf8') })
        stream.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })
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
        tryKeyboard: false,
      })
    } catch (error) {
      done({ ok: false, code: 255, stdout, stderr: String(error.message || error) })
    }
  })
}

async function ssh(cfg, command, timeoutMs = 20_000) {
  const secrets = await loadSecrets()
  const secret = secrets[cfg.name]
  if (secret && secret.password) {
    const password = Buffer.from(secret.password, 'base64').toString('utf8')
    return sshPassword(cfg, password, command, timeoutMs)
  }
  const args = [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=8',
    '-o', 'StrictHostKeyChecking=accept-new',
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
  return value.length > limit ? `${value.slice(0, limit)}\n… (${value.length - limit} bytes truncated)` : value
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

function statusOf(cfg) {
  return ssh(cfg, STATUS_COMMAND, 25_000)
}

function firstLines(text, count = 2) {
  return String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean).slice(0, count).join(' · ')
}

/** Check every configured host in parallel and record one history entry per host. */
async function statusAll() {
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
}

const DANGEROUS = [
  /(^|[\s;|&])rm\s+(-[a-z]*\s+)*\/(\s|$)/i,
  /(^|[\s;|&])mkfs(\.|\s)/i,
  /(^|[\s;|&])dd\s+[^;|&]*of=\/dev\//i,
  /(^|[\s;|&])(shutdown|reboot|halt|poweroff)(\s|$)/i,
  /(^|[\s;|&])init\s+0(\s|$)/i,
]

function looksDangerous(command) {
  return DANGEROUS.some(rx => rx.test(command))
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
        if (looksDangerous(command) && body.confirm !== true) {
          sendJson(res, 400, { error: 'command looks destructive; pass confirm=true' })
          return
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
        sendJson(res, 200, await hostAction('service', cfg, String(body.service ?? ''), action))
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

      if (route === 'discover' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await discover(cfg))
        return
      }

      if (route === 'app' && method === 'POST') {
        const body = (await readBody(req)) || {}
        const kind = String(body.kind ?? '')
        if (!['service', 'docker'].includes(kind)) { sendJson(res, 400, { error: 'unsupported app kind' }); return }
        const action = String(body.action ?? 'logs')
        if (action !== 'logs' && body.confirm !== true) { sendJson(res, 400, { error: 'changing an app needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await hostAction(kind, cfg, String(body.name ?? ''), action))
        return
      }

      if (route === 'cleanup' && method === 'POST') {
        const body = (await readBody(req)) || {}
        if (body.confirm !== true) { sendJson(res, 400, { error: 'cleanup needs confirm=true' }); return }
        const cfg = pickHost(await loadHosts(), body.host)
        sendJson(res, 200, await cleanupDisk(cfg))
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

      sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      sendJson(res, 500, { error: error?.message ?? String(error) })
    }
  }
}



const DEFAULT_CONFIG = { enabled: true, intervalMinutes: 10, diskWarnPercent: 90, metricsMinutes: 5, timeoutSec: 25, scanSec: 90, actionSec: 45 }
const ALERT_LIMIT = 200

function configFile() { return join(kitDir(), 'config.json') }
function stateFile() { return join(kitDir(), 'state.json') }
function alertsFile() { return join(kitDir(), 'alerts.json') }

async function loadConfig() {
  try {
    const data = JSON.parse(await readFile(configFile(), 'utf8'))
    return { ...DEFAULT_CONFIG, ...data }
  } catch {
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
    return { hosts: data.hosts ?? {}, lastRunAt: data.lastRunAt ?? 0 }
  } catch {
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
  } catch {
    return []
  }
}

async function appendAlerts(rows) {
  const all = [...rows, ...(await loadAlerts())].slice(0, ALERT_LIMIT)
  await mkdir(kitDir(), { recursive: true })
  await writeFile(alertsFile(), JSON.stringify({ entries: all }, null, 2) + '\n', 'utf8')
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
    command = action === 'logs'
      ? `${prefix}journalctl -u ${target} -n 60 --no-pager`
      : `${prefix}systemctl ${action} ${target}`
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

async function appendMetrics(samples) {
  await mkdir(kitDir(), { recursive: true })
  const lines = samples.map(sample => JSON.stringify(sample)).join('\n') + '\n'
  await writeFile(metricsFile(), lines, { flag: 'a' })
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
  } catch {
    return []
  }
}

const METRICS_COMMAND = [
  'echo "LOAD $(cat /proc/loadavg 2>/dev/null | cut -d" " -f1)"',
  'echo "CORES $(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 1)"',
  'echo "MEM $(free -m 2>/dev/null | awk \'/Mem:/{print $3"/"$2}\')"',
  'echo "DISK $(df -P / 2>/dev/null | awk \'NR==2{gsub("%","",$5);print $5}\')"',
].join('; ')

/** One metrics sample for a host: cpu (load/cores), memory %, disk %. */
async function sampleMetrics(cfg) {
  const result = await ssh(cfg, METRICS_COMMAND, 15_000)
  if (!result.ok) return { host: cfg.name, ts: Date.now(), ok: false }
  const read = (key) => {
    const match = result.stdout.match(new RegExp(`^${key} (.*)$`, 'm'))
    return match ? match[1].trim() : ''
  }
  const load = Number(read('LOAD'))
  const cores = Number(read('CORES')) || 1
  const mem = read('MEM').split('/').map(Number)
  const disk = Number(read('DISK'))
  const cpu = Number.isFinite(load) ? Math.min(100, Math.round((load / cores) * 100)) : null
  const memPct = mem.length === 2 && mem[1] > 0 ? Math.round((mem[0] / mem[1]) * 100) : null
  return {
    host: cfg.name,
    ts: Date.now(),
    ok: true,
    cpu,
    mem: memPct,
    disk: Number.isFinite(disk) ? disk : null,
    load: Number.isFinite(load) ? load : null,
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
  'echo "## services"; systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk \'{print $1}\' | head -40',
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
async function discover(cfg) {
  const result = await ssh(cfg, INVENTORY_COMMAND, 30_000)
  const text = result.ok ? result.stdout : ''
  const sections = sectionsOf(text)
  const lines = (title) => String(sections[title] ?? '').split('\n').map(line => line.trim()).filter(Boolean)
  const docker = lines('docker').map(line => {
    const [name, status, ports] = line.split('\t')
    return { name, status: status || '', ports: ports || '' }
  })
  const services = lines('services')
  const java = lines('java').map(line => {
    const match = line.match(/^(\d+)\s+(\S+)\s+(.*)$/)
    return match ? { pid: match[1], uptime: match[2], cmd: match[3].slice(0, 160) } : { pid: '', uptime: '', cmd: line.slice(0, 160) }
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
    ...docker.map(row => ({ kind: 'docker', name: row.name, status: row.status, ports: row.ports, config: null })),
    ...services.filter(name => !/^(systemd-|dbus|cron|crond|sshd|rsyslog|polkit|NetworkManager|auditd|tuned|chronyd|irqbalance|atd|rngd|rpcbind|gssproxy|firewalld|BT-FirewallServices|aegis|aliyun|cloudmonitor|getty|serial-getty|user@|postfix)/.test(name))
      .map(name => ({ kind: 'service', name, status: 'running', ports: '', config: configFor(name) })),
    ...java.map(row => ({ kind: 'java', name: `java pid ${row.pid}`, status: row.uptime, ports: '', config: null })),
  ]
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
async function cleanupDisk(cfg) {
  const command = [
    'before=$(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')',
    'journalctl --vacuum-size=200M >/dev/null 2>&1 || true',
    'find /var/log -maxdepth 1 -type f \\( -name "*.gz" -o -name "*.old" -o -name "*.1" \\) -mtime +7 -delete 2>/dev/null || true',
    'for f in /var/log/messages-* /var/log/secure-* /var/log/maillog-* /var/log/cron-*; do [ -f "$f" ] && truncate -s 0 "$f"; done 2>/dev/null || true',
    'after=$(df -P / | awk \'NR==2{gsub("%","",$5);print $5}\')',
    'echo "DISK_BEFORE $before"; echo "DISK_AFTER $after"; df -h / | tail -1',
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
  const sizeResult = await ssh(cfg, `stat -c%s ${JSON.stringify(path)} 2>/dev/null || echo 0`, 10_000)
  const size = Number(String(sizeResult.stdout || '0').trim()) || 0
  if (size > 512 * 1024) throw new Error(`文件太大（${Math.round(size / 1024)} KB），面板只编辑 512 KB 以内的配置`)
  const result = await ssh(cfg, `test -f ${JSON.stringify(path)} && base64 -w0 ${JSON.stringify(path)} 2>/dev/null || base64 ${JSON.stringify(path)} 2>/dev/null`, 25_000)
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
    `cp -a ${JSON.stringify(path)} ${JSON.stringify(backup)}`,
    `printf %s ${JSON.stringify(encoded)} | base64 -d > ${JSON.stringify(path)}`,
    `echo "BACKUP ${backup}"`,
    'wc -c < ' + JSON.stringify(path),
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
  const ctx = hostCtx
  if (!ctx) return null
  const llm = typeof ctx.get === 'function' ? (ctx.get('llm') ?? ctx.llm) : ctx.llm
  const defaults = typeof ctx.get === 'function' ? (ctx.get('agentDefaultModel') ?? ctx.agentDefaultModel) : ctx.agentDefaultModel
  if (!llm || typeof llm.stream !== 'function') return null
  try {
    const selection = defaults?.currentSelection?.()
    if (!selection?.provider || !selection?.model) return null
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
    let text = ''
    for await (const chunk of llm.stream({
      provider: selection.provider,
      model: selection.model,
      maxTokens: 1500,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      if (chunk?.type === 'finish' && chunk.reason?.kind === 'error') return null
    }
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
        timeoutSec: { type: 'number', description: 'default request timeout in seconds (5-300)' },
        scanSec: { type: 'number', description: 'inventory scan timeout in seconds (10-600)' },
        actionSec: { type: 'number', description: 'action/log timeout in seconds (10-600)' },
      },
      async execute(args = {}) {
        const patch = {}
        if (typeof args.enabled === 'boolean') patch.enabled = args.enabled
        if (typeof args.intervalMinutes === 'number') patch.intervalMinutes = Math.max(1, Math.min(Math.round(args.intervalMinutes), 1440))
        if (typeof args.diskWarnPercent === 'number') patch.diskWarnPercent = Math.max(50, Math.min(Math.round(args.diskWarnPercent), 99))
        if (typeof args.timeoutSec === 'number') patch.timeoutSec = Math.max(5, Math.min(Math.round(args.timeoutSec), 300))
        if (typeof args.scanSec === 'number') patch.scanSec = Math.max(10, Math.min(Math.round(args.scanSec), 600))
        if (typeof args.actionSec === 'number') patch.actionSec = Math.max(10, Math.min(Math.round(args.actionSec), 600))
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
      name: 'ops_cleanup',
      description:
        'Safe disk cleanup on one host: vacuum the systemd journal, truncate rotated messages/secure logs, '
        + 'delete compressed logs older than 7 days. Returns the disk percentage before and after.',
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
        if (looksDangerous(command) && args.confirm !== true) {
          throw new Error('command looks destructive; rerun with confirm=true')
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
        if (looksDangerous(command) && args.confirm !== true) {
          throw new Error('command looks destructive; rerun with confirm=true to execute it')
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

  ctx.effect(() => {
    const tick = () => {
      void runScheduledPass().catch(() => {})
      void runMetricsPass().catch(() => {})
    }
    const handle = setInterval(tick, 60_000)
    handle.unref?.()
    const first = setTimeout(tick, 20_000)
    first.unref?.()
    return () => { clearInterval(handle); clearTimeout(first) }
  })
}
