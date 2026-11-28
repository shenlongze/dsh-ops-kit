/**
 * dsh-ops-kit — client half (v3: cards, charts, config browser, app manager).
 *
 * One page, five tabs:
 *   概览 Overview  — one card per server, status dot and the three key numbers
 *   监控 Monitor   — CPU / memory / disk line charts from the local sample history
 *   配置 Config    — read-only inventory: ports, services, containers, nginx, java, cron, mounts
 *   应用 Apps      — containers and services with Logs / Restart, confirmation first
 *   设置 Settings  — scheduled checks, host inventory
 *
 * Everything is plain React from the browser module table; styles are one
 * <style> element using DSH theme tokens only.
 */
window.__ModuleLoader__.load({
  id: 'dsh-ops-kit',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const PANEL = 'ops-kit'

    const LABEL = { zh: '运维', en: 'Ops' }
    const zh = (typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('zh'))
    const T = zh ? {
      title: '运维', sub: '看状态、看图表、看配置、管应用 —— 不用敲命令。',
      tabs: ['概览', '监控', '配置', '应用', '设置'],
      refresh: '刷新', add: '添加服务器', save: '保存', cancel: '取消',
      name: '名称', host: '地址', user: '用户', key: '私钥（可空）', password: '密码（可空）',
      normal: '正常', warn: '注意', down: '连不上', unknown: '还没数据',
      cleanup: '清理日志', cleaning: '清理中…', freed: '磁盘已从',
      cpu: 'CPU', mem: '内存', disk: '磁盘', load: '负载',
      check: '体检', remove: '移除', noHosts: '还没有服务器，先点「添加服务器」。',
      hours: '范围', h1: '1 小时', h6: '6 小时', h24: '24 小时', d3: '3 天',
      noData: '还没有采样数据，等下一次巡检（每 5 分钟一次）。',
      ports: '端口', services: '服务', containers: '容器', nginx: '网站', java: 'Java 进程', cron: '定时任务', mounts: '磁盘挂载',
      rescan: '重新扫描', rescanning: '扫描中…', empty: '暂无',
      logs: '日志', restart: '重启', stop: '停止', close: '关闭', changed: '已保存',
      patrol: '定时巡检', enabled: '启用', interval: '体检间隔（分）', metricsEvery: '采样间隔（分）', diskWarn: '磁盘告警（%）',
      lastCheck: '最近检查', lastSample: '最近采样', loading: '加载中…',
      summary: '台服务器', allOk: '全部正常', needLook: '需要看一眼', offline: '连不上',
      alias: '显示名（好记的名字）', edit: '编辑', saveHost: '保存修改', configFile: '配置文件',
      saveFile: '保存到服务器', saved2: '已保存，原文件已备份', close2: '关闭', raw: '原始信息',
      purpose: '用途', noConfig: '这个应用没有可编辑的配置文件', editHint: '修改会先备份原文件，再写入。',
      diskFull: '磁盘快满', suggestClean: '建议清理日志', reading: '读取中…', loadingFile: '正在读取配置文件…', savingFile: '正在保存…',
      ask: '问一下', diagnose: '智能诊断', diagnosing: '诊断中…', askPh: '例如：网站为什么打不开？',
      askPreset: ['网站为什么打不开？', '磁盘为什么满了？', '最近是不是有点慢？'], findings: '看到的情况', next: '建议动作', timeoutSec: '默认超时（秒）', scanSec: '扫描超时（秒）', actionSec: '操作超时（秒）'
    } : {
      title: 'Ops', sub: 'Status, charts, configuration and apps — no commands.',
      tabs: ['Overview', 'Monitor', 'Config', 'Apps', 'Settings'],
      refresh: 'Refresh', add: 'Add server', save: 'Save', cancel: 'Cancel',
      name: 'Name', host: 'Address', user: 'User', key: 'Key (optional)', password: 'Password (optional)',
      normal: 'Healthy', warn: 'Attention', down: 'Unreachable', unknown: 'No data',
      cleanup: 'Clean logs', cleaning: 'Cleaning…', freed: 'Disk',
      cpu: 'CPU', mem: 'Memory', disk: 'Disk', load: 'Load',
      check: 'Check', remove: 'Remove', noHosts: 'No servers yet. Use "Add server".',
      hours: 'Range', h1: '1 h', h6: '6 h', h24: '24 h', d3: '3 d',
      noData: 'No samples yet; the scheduler samples every 5 minutes.',
      ports: 'Ports', services: 'Services', containers: 'Containers', nginx: 'Sites', java: 'Java', cron: 'Cron', mounts: 'Mounts',
      rescan: 'Rescan', rescanning: 'Scanning…', empty: 'none',
      logs: 'Logs', restart: 'Restart', stop: 'Stop', close: 'Close', changed: 'Saved',
      patrol: 'Scheduled checks', enabled: 'Enabled', interval: 'Check every (min)', metricsEvery: 'Sample every (min)', diskWarn: 'Disk warn (%)',
      lastCheck: 'Last check', lastSample: 'Last sample', loading: 'Loading…',
      summary: 'servers', allOk: 'all healthy', needLook: 'needs attention', offline: 'unreachable',
      alias: 'Display name (easy to remember)', edit: 'Edit', saveHost: 'Save changes', configFile: 'Config file',
      saveFile: 'Save to server', saved2: 'Saved; the original was backed up', close2: 'Close', raw: 'Raw',
      purpose: 'Purpose', noConfig: 'No editable config file for this app', editHint: 'Saving backs up the original first.',
      diskFull: 'Disk almost full', suggestClean: 'Clean logs', reading: 'Reading…', loadingFile: 'Reading the config file…', savingFile: 'Saving…',
      ask: 'Ask', diagnose: 'Diagnose', diagnosing: 'Diagnosing…', askPh: 'e.g. why is the site down?',
      askPreset: ['Why is the site down?', 'Why is the disk full?', 'Is it slow lately?'], findings: 'What I see', next: 'Suggested actions', timeoutSec: 'Default timeout (s)', scanSec: 'Scan timeout (s)', actionSec: 'Action timeout (s)'
    }

    const CSS = `
.ops-page{height:100%;overflow:auto;padding:18px 22px 40px;display:flex;flex-direction:column;gap:14px;color:var(--dsw-alias-text-primary,#e6e6e6)}
.ops-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ops-title{margin:0;font-size:18px;font-weight:600}
.ops-sub{margin:3px 0 0;font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-tabs{display:flex;gap:6px;flex-wrap:wrap}
.ops-tab{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-text-secondary,#9aa0a6);border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer}
.ops-tab.on{background:var(--dsw-alias-surface,#22262b);border-color:var(--dsw-alias-border,#3a3f45);color:var(--dsw-alias-text-primary,#e6e6e6);font-weight:600}
.ops-btn{appearance:none;border:1px solid var(--dsw-alias-border,#3a3f45);background:var(--dsw-alias-surface,#22262b);color:inherit;border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer;white-space:nowrap}
.ops-btn:hover{border-color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-btn[disabled]{opacity:.55;cursor:default}
.ops-btn-primary{background:var(--dsw-alias-accent,#4c8dff);border-color:var(--dsw-alias-accent,#4c8dff);color:#fff}
.ops-btn-sm{padding:3px 9px;font-size:12px}
.ops-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.ops-card{border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:12px;background:var(--dsw-alias-surface,#1d2126);overflow:hidden}
.ops-card-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border,#3a3f45);font-size:13px;font-weight:600}
.ops-card-b{padding:12px 14px;display:flex;flex-direction:column;gap:10px}
.ops-dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;background:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-dot.ok{background:var(--dsw-alias-success,#4ac97e)}
.ops-dot.warn{background:var(--dsw-alias-warning,#e5b650)}
.ops-dot.bad{background:var(--dsw-alias-danger,#ff6b6b)}
.ops-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.ops-num{background:var(--dsw-alias-bg,#15181c);border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:8px;padding:8px 10px}
.ops-num b{display:block;font-size:16px;font-weight:600}
.ops-num span{font-size:11px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-bar{height:4px;border-radius:2px;background:var(--dsw-alias-border,#3a3f45);overflow:hidden;margin-top:6px}
.ops-bar i{display:block;height:100%;background:var(--dsw-alias-accent,#4c8dff)}
.ops-bar i.warn{background:var(--dsw-alias-warning,#e5b650)}
.ops-bar i.bad{background:var(--dsw-alias-danger,#ff6b6b)}
.ops-row{display:grid;grid-template-columns:1.1fr 1.4fr .8fr auto;gap:10px;align-items:center;padding:8px 14px;border-top:1px solid var(--dsw-alias-border,#3a3f45);min-width:0}
.ops-row:first-child{border-top:0}
.ops-row-h{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ops-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ops-dim{font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ops-ok{color:var(--dsw-alias-success,#4ac97e)}
.ops-bad{color:var(--dsw-alias-danger,#ff6b6b)}
.ops-warn{color:var(--dsw-alias-warning,#e5b650)}
.ops-pre{margin:0;padding:12px 14px;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;background:var(--dsw-alias-bg,#15181c);border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:8px;max-height:40vh;overflow:auto}
.ops-input{appearance:none;width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border,#3a3f45);background:var(--dsw-alias-bg,#15181c);color:inherit;border-radius:8px;padding:7px 10px;font-size:13px}
.ops-form{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px}
.ops-wide{grid-column:1/-1}
.ops-err{color:var(--dsw-alias-danger,#ff6b6b);font-size:12px;margin:0}
.ops-chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ops-chip{font-size:11px;padding:1px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border,#3a3f45);color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-chart{width:100%;height:120px;display:block}
.ops-chart-wrap{border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px;background:var(--dsw-alias-bg,#15181c);padding:10px 12px}
.ops-chart-h{display:flex;justify-content:space-between;font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6);margin-bottom:4px}
.ops-empty{padding:14px;margin:0;font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
@media(max-width:1000px){.ops-grid2{grid-template-columns:1fr}}
.ops-list{max-height:320px;overflow:auto}
`

    /**
     * One API call with a hard client-side timeout, so a slow remote command
     * shows "timed out" instead of leaving the button spinning forever.
     */
    async function api(path, init = {}, timeoutMs = 25_000) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const response = await fetch(`/ops-kit/api/${path}`, {
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          ...init,
          signal: controller.signal,
        })
        const text = await response.text()
        let body
        try { body = JSON.parse(text) } catch { body = { error: text.slice(0, 300) } }
        if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
        return body
      } catch (e) {
        if (e && e.name === 'AbortError') throw new Error(`请求超时（${Math.round(timeoutMs / 1000)}s）：服务器响应太慢，稍后重试`)
        throw e
      } finally {
        clearTimeout(timer)
      }
    }

    const fmt = (iso) => { try { return new Date(iso).toLocaleString() } catch { return iso || '' } }
    const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)
    const level = (v) => (v === null || v === undefined ? 'unknown' : v >= 90 ? 'bad' : v >= 75 ? 'warn' : 'ok')

    function Icon() {
      return h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, style: { display: 'block' } },
        h('rect', { x: 3, y: 4, width: 18, height: 6, rx: 1.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('rect', { x: 3, y: 14, width: 18, height: 6, rx: 1.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('circle', { cx: 6.5, cy: 7, r: 0.9, fill: 'currentColor' }),
        h('circle', { cx: 6.5, cy: 17, r: 0.9, fill: 'currentColor' }))
    }

    function Chart({ rows, field, title }) {
      const points = rows.map(r => r[field]).filter(v => typeof v === 'number')
      const W = 520, H = 110, P = 6
      if (points.length === 0) {
        return h('div', { className: 'ops-chart-wrap' },
          h('div', { className: 'ops-chart-h' }, h('span', null, title), h('span', null, '—')),
          h('p', { className: 'ops-empty' }, T.noData))
      }
      const min = 0
      const max = 100
      const step = points.length > 1 ? (W - P * 2) / (points.length - 1) : 0
      const xy = points.map((v, i) => {
        const x = P + i * step
        const y = P + (H - P * 2) * (1 - (v - min) / (max - min))
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      const current = points[points.length - 1]
      const color = current >= 90 ? 'var(--dsw-alias-danger,#ff6b6b)' : current >= 75 ? 'var(--dsw-alias-warning,#e5b650)' : 'var(--dsw-alias-accent,#4c8dff)'
      return h('div', { className: 'ops-chart-wrap' },
        h('div', { className: 'ops-chart-h' }, h('span', null, title), h('span', null, pct(current))),
        h('svg', { className: 'ops-chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' },
          h('line', { x1: P, y1: H - P, x2: W - P, y2: H - P, stroke: 'var(--dsw-alias-border,#3a3f45)', strokeWidth: 1 }),
          h('line', { x1: P, y1: P, x2: W - P, y2: P, stroke: 'var(--dsw-alias-border,#3a3f45)', strokeWidth: 1, strokeDasharray: '3 4' }),
          h('polyline', { points: xy.join(' '), fill: 'none', stroke: color, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' })))
    }


    const PORT_PURPOSE = {
      22: '远程管理', 80: '网站', 443: '网站（加密）', 3306: '数据库 MySQL', 33060: '数据库 MySQL',
      6379: '缓存 Redis', 8888: '宝塔面板', 8080: 'Java 服务', 25: '邮件', 111: '系统服务',
      27017: '数据库 MongoDB', 5432: '数据库 PostgreSQL', 9200: '搜索 Elasticsearch',
    }
    const SERVICE_NAME = {
      'nginx.service': '网站服务（Nginx）',
      'mysqld.service': '数据库（MySQL）',
      'redis.service': '缓存（Redis）',
      'sshd.service': '远程登录',
      'crond.service': '定时任务',
      'firewalld.service': '防火墙',
      'docker.service': '容器引擎',
      'scorepocket.service': '业务应用',
      'site_total.service': '业务应用',
    }
    const purposeOf = (row) => PORT_PURPOSE[row.port] || (row.process ? row.process : '未知')
    const serviceLabel = (name) => SERVICE_NAME[name] || String(name).replace(/\.service$/, '')

    function Spark({ rows, field }) {
      const pts = rows.map(r => r[field]).filter(v => typeof v === 'number')
      if (pts.length < 2) return h('span', { className: 'ops-dim' }, '—')
      const W = 120, H = 26, P = 2
      const step = (W - P * 2) / (pts.length - 1)
      const d = pts.map((v, i) => `${(P + i * step).toFixed(1)},${(H - P - (H - P * 2) * (v / 100)).toFixed(1)}`).join(' ')
      const last = pts[pts.length - 1]
      const color = last >= 90 ? 'var(--dsw-alias-danger,#ff6b6b)' : last >= 75 ? 'var(--dsw-alias-warning,#e5b650)' : 'var(--dsw-alias-accent,#4c8dff)'
      return h('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': true },
        h('polyline', { points: d, fill: 'none', stroke: color, strokeWidth: 1.6 }))
    }

    function Panel() {
      const [tab, setTab] = React.useState(0)
      const [hosts, setHosts] = React.useState([])
      const [config, setConfig] = React.useState({ enabled: true, intervalMinutes: 10, diskWarnPercent: 90, metricsMinutes: 5 })
      const [overview, setOverview] = React.useState({})
      const [mHost, setMHost] = React.useState('')
      const [mHours, setMHours] = React.useState(6)
      const [samples, setSamples] = React.useState([])
      const [cHost, setCHost] = React.useState('')
      const [inv, setInv] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [output, setOutput] = React.useState('')
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [form, setForm] = React.useState({ name: '', host: '', user: '', key: '', password: '', alias: '' })
      const [editName, setEditName] = React.useState('')
      const [fileState, setFileState] = React.useState(null)
      const [diag, setDiag] = React.useState(null)
      const [adding, setAdding] = React.useState(false)

      const loadBase = React.useCallback(async () => {
        try {
          const data = await api('hosts')
          setHosts(data.hosts || [])
          const conf = await api('config')
          if (conf.config) setConfig(conf.config)
          setError('')
          return data.hosts || []
        } catch (e) { setError(String(e.message || e)); return [] }
      }, [])

      React.useEffect(() => { void loadBase() }, [loadBase])

      const timeoutFor = (kind) => {
        const sec = kind === 'scan'
          ? (config.scanSec ?? 90)
          : kind === 'action'
            ? (config.actionSec ?? 45)
            : (config.timeoutSec ?? 25)
        return Math.max(5, Number(sec) || 25) * 1000
      }

      const askAi = async (host, question) => {
        setDiag({ host, loading: true, question: question ?? diag?.question ?? '', result: null })
        setBusy('diag')
        try {
          const data = await api('diagnose', {
            method: 'POST',
            body: JSON.stringify({ host, question: question ?? diag?.question ?? '' }),
          }, timeoutFor('action'))
          setDiag({ host, loading: false, question: question ?? diag?.question ?? '', result: data })
        } catch (e) {
          setDiag({ host, loading: false, question: '', result: { level: 'bad', headline: String(e.message || e), reasons: [], actions: [] } })
        } finally { setBusy('') }
      }

      // Overview: latest sample per host.
      React.useEffect(() => {
        if (tab !== 0 || hosts.length === 0) return
        let alive = true
        void (async () => {
          const next = {}
          await Promise.all(hosts.map(async (host) => {
            try {
              const data = await api(`metrics?host=${encodeURIComponent(host.name)}&hours=2`)
              const list = data.samples || []
              next[host.name] = list.slice(-40)
            } catch { next[host.name] = null }
          }))
          if (alive) setOverview(next)
        })()
        return () => { alive = false }
      }, [tab, hosts])

      // Monitor samples.
      React.useEffect(() => {
        if (tab !== 1) return
        const host = mHost || hosts[0]?.name
        if (!host) return
        void (async () => {
          try {
            const data = await api(`metrics?host=${encodeURIComponent(host)}&hours=${mHours}`)
            setSamples(data.samples || [])
          } catch (e) { setError(String(e.message || e)) }
        })()
      }, [tab, mHost, mHours, hosts])

      // Inventory (config + apps tabs).
      const loadInv = React.useCallback(async (host, refresh) => {
        if (!host) return
        setBusy(refresh ? 'scan' : '')
        try {
          const data = refresh
            ? await api('discover', { method: 'POST', body: JSON.stringify({ host }) }, timeoutFor('scan'))
            : await api(`inventory?host=${encodeURIComponent(host)}`, {}, 30_000)
          setInv(data)
          setError('')
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }, [])

      React.useEffect(() => {
        if (tab !== 2 && tab !== 3) return
        const host = cHost || hosts[0]?.name
        if (!host) return
        void loadInv(host, false)
      }, [tab, cHost, hosts, loadInv])

      const doAction = async (kind, name, action, hostOverride) => {
        if (action !== 'logs' && !window.confirm(`${action} ${name}?`)) return
        const key = `act:${kind}:${name}:${action}`
        setBusy(key)
        setOutput(action === 'logs' ? T.reading : '…')
        try {
          const data = await api('app', { method: 'POST', body: JSON.stringify({ host: hostOverride || cHost || hosts[0]?.name, kind, name, action, confirm: true }) }, timeoutFor('action'))
          setOutput(data.ok ? (data.stdout || data.stderr || 'ok') : (data.stderr || 'failed'))
        } catch (e) { setOutput(String(e.message || e)) } finally { setBusy('') }
      }

      const cleanupHost = async (name) => {
        if (!window.confirm(`${T.cleanup}: ${name}?`)) return
        setBusy('clean:' + name)
        try {
          const data = await api('cleanup', { method: 'POST', body: JSON.stringify({ host: name, confirm: true }) }, timeoutFor('action') * 2)
          setNotice(data.ok ? `${T.freed} ${data.before}% → ${data.after}%` : (data.error || 'failed'))
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const openFile = async (path, appName) => {
        setFileState({ path, appName, content: '', busy: false, loading: true, msg: '' })
        try {
          const data = await api(`file?host=${encodeURIComponent(cHost || hosts[0]?.name)}&path=${encodeURIComponent(path)}`, {}, timeoutFor('action'))
          setFileState({ path, appName, content: data.content || '', busy: false, loading: false, msg: '' })
        } catch (e) { setFileState(null); setError(String(e.message || e)) }
      }

      const saveFile = async () => {
        if (!fileState) return
        if (!window.confirm(`${T.saveFile}: ${fileState.path}?`)) return
        setFileState({ ...fileState, busy: true })
        try {
          const data = await api('file', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, path: fileState.path, content: fileState.content, confirm: true }) }, timeoutFor('action') * 2)
          setFileState({ ...fileState, busy: false, msg: data.ok ? `${T.saved2}（${data.backup}）` : (data.error || 'failed') })
        } catch (e) { setFileState({ ...fileState, busy: false, msg: String(e.message || e) }) }
      }

      const saveConfig = async () => {
        try {
          const data = await api('config', { method: 'POST', body: JSON.stringify(config) })
          if (data.config) setConfig(data.config)
          setNotice(T.changed); setTimeout(() => setNotice(''), 2000)
        } catch (e) { setError(String(e.message || e)) }
      }

      const addHost = async () => {
        if (!form.name || !form.host) { setError(`${T.name} / ${T.host}`); return }
        try {
          const payload = editName
            ? { action: 'update', name: editName, host: form.host, user: form.user, port: form.port, alias: form.alias, key: form.key, password: form.password || undefined }
            : { ...form, defaultHost: hosts.length === 0 }
          const data = await api('hosts', { method: 'POST', body: JSON.stringify(payload) })
          if (data.tested && !data.tested.ok) setError(`${T.check}: ${data.tested.error || data.tested.code}`)
          setForm({ name: '', host: '', user: '', key: '', password: '', alias: '' })
          setEditName('')
          setAdding(false)
          await loadBase()
        } catch (e) { setError(String(e.message || e)) }
      }

      const startEdit = (host) => {
        setEditName(host.name)
        setForm({ name: host.name, host: host.host, user: host.user || '', key: host.key || '', password: '', alias: host.alias || '', port: host.port || 22 })
        setAdding(true)
      }

      const removeHost = async (name) => {
        if (!window.confirm(`remove ${name}?`)) return
        try { await api('hosts', { method: 'POST', body: JSON.stringify({ action: 'remove', name }) }); await loadBase() }
        catch (e) { setError(String(e.message || e)) }
      }

      const hostPicker = (value, onChange) => h('div', { className: 'ops-chips' },
        hosts.map(host => h('button', {
          key: host.name,
          className: `ops-tab${(value || hosts[0]?.name) === host.name ? ' on' : ''}`,
          onClick: () => onChange(host.name),
        }, host.name)))

      const statusOf = (sample) => {
        if (!sample) return { cls: 'unknown', text: T.unknown }
        if (sample.ok === false) return { cls: 'bad', text: T.down }
        if ((sample.disk ?? 0) >= 90 || (sample.mem ?? 0) >= 90) return { cls: 'bad', text: T.disk + ' ' + pct(sample.disk) }
        if ((sample.disk ?? 0) >= 75 || (sample.mem ?? 0) >= 80) return { cls: 'warn', text: T.warn }
        return { cls: 'ok', text: T.normal }
      }


      const countOf = (cls) => hosts.filter(host => {
        const list = overview[host.name] || []
        return statusOf(list[list.length - 1] || null).cls === cls
      }).length

      const metricBox = (label, value, tone) => h('div', { className: 'ops-num' },
        h('b', null, pct(value)),
        h('span', null, label),
        h('div', { className: 'ops-bar' },
          h('i', { className: tone, style: { width: Math.min(100, value ?? 0) + '%' } })))

      const hostCard = (host) => {
        const list = overview[host.name] || []
        const sample = list[list.length - 1] || null
        const st = statusOf(sample)
        const diskTone = (sample?.disk ?? 0) >= 90 ? 'bad' : (sample?.disk ?? 0) >= 75 ? 'warn' : ''
        const memTone = (sample?.mem ?? 0) >= 85 ? 'warn' : ''
        const title = host.alias || host.name
        const toneClass = st.cls === 'ok' ? 'ops-ok' : st.cls === 'warn' ? 'ops-warn' : st.cls === 'bad' ? 'ops-bad' : 'ops-dim'

        const head = h('div', { className: 'ops-card-h' },
          h('span', null,
            h('i', { className: 'ops-dot ' + st.cls }),
            title,
            host.alias ? h('span', { className: 'ops-dim', style: { marginLeft: '8px', fontWeight: 400 } }, host.name) : null),
          h('span', { className: toneClass, style: { fontSize: '12px' } }, st.text))

        const nums = h('div', { className: 'ops-nums' },
          metricBox(T.cpu, sample?.cpu, ''),
          metricBox(T.mem, sample?.mem, memTone),
          metricBox(T.disk, sample?.disk, diskTone))

        const trends = h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { className: 'ops-dim' }, T.cpu), h(Spark, { rows: list, field: 'cpu' }),
          h('span', { className: 'ops-dim' }, T.mem), h(Spark, { rows: list, field: 'mem' }),
          h('span', { className: 'ops-dim' }, T.disk), h(Spark, { rows: list, field: 'disk' }))

        const meta = h('div', { className: 'ops-dim' },
          (host.user ? host.user + '@' : '') + host.host + ':' + (host.port || 22),
          sample?.ts ? ' · ' + T.lastSample + ' ' + fmt(new Date(sample.ts).toISOString()) : '')

        const buttons = [
          h('button', { key: 'm', className: 'ops-btn ops-btn-sm', onClick: () => { setTab(1); setMHost(host.name) } }, T.tabs[1]),
          h('button', { key: 'c', className: 'ops-btn ops-btn-sm', onClick: () => { setTab(2); setCHost(host.name) } }, T.tabs[2]),
          h('button', { key: 'a', className: 'ops-btn ops-btn-sm', onClick: () => { setTab(3); setCHost(host.name) } }, T.tabs[3]),
        ]
        buttons.push(h('button', {
          key: 'ask',
          className: 'ops-btn ops-btn-sm',
          disabled: busy === 'diag',
          onClick: () => { void askAi(host.name, '') },
        }, busy === 'diag' ? T.diagnosing : T.ask))
        if ((sample?.disk ?? 0) >= 85) {
          buttons.push(h('button', {
            key: 'clean',
            className: 'ops-btn ops-btn-sm',
            disabled: busy === 'clean:' + host.name,
            onClick: () => { void cleanupHost(host.name) },
          }, busy === 'clean:' + host.name ? T.cleaning : T.cleanup))
        }

        return h('div', { key: host.name, className: 'ops-card' },
          head,
          h('div', { className: 'ops-card-b' }, nums, trends, meta, h('div', { className: 'ops-chips' }, buttons)))
      }

      const summaryStrip = h('div', { className: 'ops-cards' },
        h('div', { className: 'ops-num' }, h('b', null, String(hosts.length)), h('span', null, T.summary)),
        h('div', { className: 'ops-num' }, h('b', { className: 'ops-ok' }, String(countOf('ok'))), h('span', null, T.allOk)),
        h('div', { className: 'ops-num' }, h('b', { className: 'ops-warn' }, String(countOf('warn'))), h('span', null, T.needLook)),
        h('div', { className: 'ops-num' }, h('b', { className: 'ops-bad' }, String(countOf('bad'))), h('span', null, T.offline)))

      const diagView = diag ? h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, `${T.diagnose}: ${diag.host}`),
          h('span', { className: diag.result?.level === 'ok' ? 'ops-ok' : diag.result?.level === 'warn' ? 'ops-warn' : 'ops-bad', style: { fontSize: '12px' } },
            diag.loading ? T.diagnosing : (diag.result?.headline || ''))),
        h('div', { className: 'ops-card-b' },
          h('div', { className: 'ops-chips' },
            h('input', {
              className: 'ops-input',
              style: { flex: '1 1 260px' },
              placeholder: T.askPh,
              value: diag.question,
              onChange: e => setDiag({ ...diag, question: e.target.value }),
              onKeyDown: e => { if (e.key === 'Enter') void askAi(diag.host, diag.question) },
            }),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: diag.loading, onClick: () => { void askAi(diag.host, diag.question) } }, diag.loading ? T.diagnosing : T.ask),
            h('button', {
              className: 'ops-btn ops-btn-sm',
              onClick: () => {
                const text = `用运维工具排查一下 ${diag.host}：${diag.question || '有什么问题？'}`
                void navigator.clipboard?.writeText(text).then(() => {
                  setNotice('已复制，粘贴到对话框让 AI 深入分析')
                  setTimeout(() => setNotice(''), 3000)
                }).catch(() => {})
              },
            }, '复制到对话'),
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDiag(null) }, T.close2)),
          h('div', { className: 'ops-chips' },
            ...T.askPreset.map(text => h('button', { key: text, className: 'ops-btn ops-btn-sm', onClick: () => { void askAi(diag.host, text) } }, text))),
          diag.loading ? h('p', { className: 'ops-empty' }, T.loading) : null,
          !diag.loading && diag.result ? h('div', null,
            diag.result.ai
              ? h('div', {
                  style: {
                    padding: '12px 14px',
                    margin: '0 0 10px',
                    borderRadius: '10px',
                    background: 'var(--dsw-alias-bg,#15181c)',
                    border: '1px solid var(--dsw-alias-border,#3a3f45)',
                    fontSize: '13px',
                    lineHeight: 1.75,
                    whiteSpace: 'pre-wrap',
                  },
                }, diag.result.ai)
              : (diag.result.summary ? h('p', { className: 'ops-sub', style: { margin: '0 0 10px', lineHeight: 1.7 } }, diag.result.summary) : null),
            ...((diag.result.sections || []).map((item, index) => h('div', {
              key: index,
              style: { display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 0', borderTop: index === 0 ? 'none' : '1px solid var(--dsw-alias-border,#3a3f45)' },
            },
              h('i', { className: 'ops-dot ' + (item.status === 'ok' ? 'ok' : item.status === 'warn' ? 'warn' : item.status === 'bad' ? 'bad' : 'unknown'), style: { marginTop: '5px' } }),
              h('div', { style: { minWidth: 0 } },
                h('div', { style: { fontSize: '13px', fontWeight: 600 } }, item.title),
                h('div', { className: 'ops-sub', style: { lineHeight: 1.6 } }, item.detail),
                item.advice ? h('div', { className: 'ops-dim', style: { lineHeight: 1.6 } }, item.advice) : null)))),
            (diag.result.reasons || []).length && !(diag.result.sections || []).length
              ? h('div', null, ...diag.result.reasons.map((reason, index) => h('div', { key: 'r' + index, className: 'ops-sub' }, '· ' + reason)))
              : null,
            (diag.result.actions || []).length ? h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              h('span', { className: 'ops-sub' }, T.next),
              ...(diag.result.actions || []).map(action => h('button', {
                key: action.id,
                className: 'ops-btn ops-btn-sm',
                onClick: () => {
                  if (action.id === 'cleanup') void cleanupHost(diag.host)
                  else if (action.id === 'goto-service') { setTab(3); setCHost(diag.host) }
                  else if (action.id.startsWith('restart:')) void doAction('service', action.id.slice(8), 'restart', diag.host)
                },
              }, action.label))) : null,
            diag.result.hint ? h('p', { className: 'ops-warn', style: { fontSize: '12px', margin: '8px 0 0' } }, diag.result.hint) : null) : null))
        : null

      const overviewView = hosts.length === 0
        ? h('p', { className: 'ops-empty' }, T.noHosts)
        : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
            diagView,
            summaryStrip,
            h('div', { className: 'ops-cards' }, ...hosts.map(hostCard)))

      const monitorView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { className: 'ops-chips' },
          hostPicker(mHost, setMHost),
          h('span', { className: 'ops-chip' }, T.hours),
          [[1, T.h1], [6, T.h6], [24, T.h24], [72, T.d3]].map(([hours, label]) =>
            h('button', { key: hours, className: `ops-tab${mHours === hours ? ' on' : ''}`, onClick: () => setMHours(hours) }, label))),
        h('div', { className: 'ops-grid2' },
          h(Chart, { rows: samples, field: 'cpu', title: `${T.cpu} (%)` }),
          h(Chart, { rows: samples, field: 'mem', title: `${T.mem} (%)` }),
          h(Chart, { rows: samples, field: 'disk', title: `${T.disk} (%)` }),
          h('div', { className: 'ops-chart-wrap' },
            h('div', { className: 'ops-chart-h' }, h('span', null, T.lastCheck), h('span', null, samples.length ? fmt(new Date(samples[samples.length - 1].ts).toISOString()) : '—')),
            h('p', { className: 'ops-empty' }, `${samples.length} samples`))))

      const sectionList = (title, rows, render) => h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' }, h('span', null, title), h('span', { className: 'ops-chip' }, String(rows.length))),
        rows.length === 0 ? h('p', { className: 'ops-empty' }, T.empty)
          : h('div', { className: 'ops-list' }, ...rows.map((row, i) => h('div', { key: i, className: 'ops-row', style: { gridTemplateColumns: '1fr' } },
              h('span', { className: 'ops-mono', title: String(row) }, render ? render(row) : String(row))))))

      const configView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { className: 'ops-chips' }, hostPicker(cHost, setCHost),
          h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === 'scan', onClick: () => { void loadInv(cHost || hosts[0]?.name, true) } }, busy === 'scan' ? T.rescanning : T.rescan)),
        inv ? h('div', { className: 'ops-grid2' },
          sectionList(T.ports, (inv.portsParsed && inv.portsParsed.length ? inv.portsParsed : inv.ports || []),
            row => (typeof row === 'object' && row.port) ? `${row.port} · ${purposeOf(row)}${row.process ? '（' + row.process + '）' : ''}` : String(row).replace(/\s+/g, ' ')),
          sectionList(T.services, inv.services || [], row => `${serviceLabel(row)}  ${row}`),
          sectionList(T.containers, (inv.docker || []).map(d => `${d.name} — ${d.status}`)),
          sectionList(T.nginx, inv.nginx || [], row => String(row).trim()),
          sectionList(T.java, (inv.java || []).map(j => `进程 ${j.pid} · 已运行 ${j.uptime} · ${String(j.cmd).slice(0, 90)}`)),
          sectionList(T.cron, inv.crontab || []),
          sectionList(T.mounts, inv.mounts || [], row => String(row).replace(/\s+/g, ' ')))
          : h('p', { className: 'ops-empty' }, busy ? T.loading : T.noData))

      const appsView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { className: 'ops-chips' }, hostPicker(cHost, setCHost),
          h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void loadInv(cHost || hosts[0]?.name, true) } }, busy === 'scan' ? T.rescanning : T.rescan)),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.tabs[3]), h('span', { className: 'ops-chip' }, String((inv?.apps || []).length))),
          (inv?.apps || []).length === 0 ? h('p', { className: 'ops-empty' }, T.empty)
            : h('div', { className: 'ops-list' }, ...(inv.apps || []).map(app => h('div', { key: app.kind + app.name, className: 'ops-row' },
                h('span', null, h('span', { className: 'ops-chip', style: { marginRight: '6px' } }, app.kind), h('span', { className: 'ops-name' }, app.name)),
                h('span', { className: 'ops-dim' }, app.ports || app.status || ''),
                h('span', { className: app.status ? 'ops-ok' : 'ops-dim', style: { fontSize: '12px' } }, app.status || ''),
                h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                  app.config ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void openFile(app.config, app.name) } }, T.configFile) : null,
                  h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === `act:${app.kind}:${app.name}:logs`, onClick: () => { void doAction(app.kind, app.name, 'logs') } }, busy === `act:${app.kind}:${app.name}:logs` ? T.reading : T.logs),
                  app.kind === 'service' ? h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === `act:${app.kind}:${app.name}:stop`, onClick: () => { void doAction(app.kind, app.name, 'stop') } }, T.stop) : null,
                  app.kind !== 'java' ? h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === `act:${app.kind}:${app.name}:restart`, onClick: () => { void doAction(app.kind, app.name, 'restart') } }, busy === `act:${app.kind}:${app.name}:restart` ? '…' : T.restart) : null))))),
        output ? h('pre', { className: 'ops-pre' }, output) : null,
        fileState ? h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' },
            h('span', null, `${T.configFile}: ${fileState.path}`),
            h('span', { style: { display: 'flex', gap: '6px' } },
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setFileState(null) }, T.close2),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: fileState.busy, onClick: () => { void saveFile() } }, fileState.busy ? '…' : T.saveFile))),
          fileState.loading ? h('p', { className: 'ops-empty' }, T.loadingFile) : null,
          h('div', { style: { padding: '10px 14px 0' } }, h('p', { className: 'ops-sub' }, T.editHint)),
          h('textarea', {
            className: 'ops-input',
            style: { minHeight: '260px', margin: '0 14px 12px', width: 'calc(100% - 28px)', fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: '12px', lineHeight: 1.5 },
            value: fileState.content,
            onChange: e => setFileState({ ...fileState, content: e.target.value }),
            spellCheck: false,
          }),
          fileState.msg ? h('p', { className: 'ops-ok', style: { padding: '0 14px 12px', margin: 0, fontSize: '12px' } }, fileState.msg) : null) : null)

      const settingsView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.patrol), notice ? h('span', { className: 'ops-ok' }, notice) : null),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                h('input', { type: 'checkbox', checked: config.enabled !== false, onChange: e => setConfig({ ...config, enabled: e.target.checked }) }), T.enabled),
              h('label', { className: 'ops-sub' }, T.interval,
                h('input', { className: 'ops-input', type: 'number', min: 1, max: 1440, value: config.intervalMinutes ?? 10, style: { width: '80px' }, onChange: e => setConfig({ ...config, intervalMinutes: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.metricsEvery,
                h('input', { className: 'ops-input', type: 'number', min: 1, max: 60, value: config.metricsMinutes ?? 5, style: { width: '80px' }, onChange: e => setConfig({ ...config, metricsMinutes: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.diskWarn,
                h('input', { className: 'ops-input', type: 'number', min: 50, max: 99, value: config.diskWarnPercent ?? 90, style: { width: '80px' }, onChange: e => setConfig({ ...config, diskWarnPercent: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.timeoutSec,
                h('input', { className: 'ops-input', type: 'number', min: 5, max: 300, value: config.timeoutSec ?? 25, style: { width: '80px' }, onChange: e => setConfig({ ...config, timeoutSec: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.scanSec,
                h('input', { className: 'ops-input', type: 'number', min: 10, max: 600, value: config.scanSec ?? 90, style: { width: '80px' }, onChange: e => setConfig({ ...config, scanSec: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.actionSec,
                h('input', { className: 'ops-input', type: 'number', min: 10, max: 600, value: config.actionSec ?? 45, style: { width: '80px' }, onChange: e => setConfig({ ...config, actionSec: Number(e.target.value) }) })),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.save)))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.tabs[0]), h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setAdding(v => !v) }, T.add)),
          adding ? h('div', { className: 'ops-form' },
            h('label', { className: 'ops-sub' }, T.name, h('input', { className: 'ops-input', value: form.name, disabled: Boolean(editName), onChange: e => setForm({ ...form, name: e.target.value }) })),
            h('label', { className: 'ops-sub' }, T.alias, h('input', { className: 'ops-input', value: form.alias || '', onChange: e => setForm({ ...form, alias: e.target.value }), placeholder: '公司网站' })),
            h('label', { className: 'ops-sub' }, T.host, h('input', { className: 'ops-input', value: form.host, onChange: e => setForm({ ...form, host: e.target.value }), placeholder: '47.113.187.93' })),
            h('label', { className: 'ops-sub' }, T.user, h('input', { className: 'ops-input', value: form.user, onChange: e => setForm({ ...form, user: e.target.value }), placeholder: 'root' })),
            h('label', { className: 'ops-sub' }, T.key, h('input', { className: 'ops-input', value: form.key, onChange: e => setForm({ ...form, key: e.target.value }), placeholder: '~/.ssh/id_ed25519' })),
            h('label', { className: 'ops-sub' }, T.password, h('input', { className: 'ops-input', type: 'password', value: form.password, onChange: e => setForm({ ...form, password: e.target.value }), placeholder: '••••••', autoComplete: 'new-password' })),
            h('div', { className: 'ops-wide', style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } },
              h('button', { className: 'ops-btn', onClick: () => { setAdding(false); setEditName(''); setForm({ name: '', host: '', user: '', key: '', password: '', alias: '' }) } }, T.cancel),
              h('button', { className: 'ops-btn ops-btn-primary', onClick: () => { void addHost() } }, T.save))) : null,
          ...hosts.map(host => h('div', { key: host.name, className: 'ops-row' },
            h('span', { className: 'ops-name' }, host.alias || host.name),
            h('span', { className: 'ops-mono' }, `${host.user ? host.user + '@' : ''}${host.host}:${host.port || 22}`),
            h('span', { className: 'ops-dim' }, `${host.name} · ${host.key || 'ssh agent'}`),
            h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => startEdit(host) }, T.edit),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeHost(host.name) } }, T.remove))))))

      const body = [overviewView, monitorView, configView, appsView, settingsView][tab]

      return h('div', { className: 'ops-page' },
        h('style', null, CSS),
        h('div', { className: 'ops-top' },
          h('div', null,
            h('h1', { className: 'ops-title' }, T.title),
            h('p', { className: 'ops-sub' }, T.sub)),
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } },
            busy ? h('span', { className: 'ops-dim' }, '⏳ ' + (busy === 'scan' ? T.rescanning : T.loading)) : null,
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void loadBase(); if (tab === 2 || tab === 3) void loadInv(cHost || hosts[0]?.name, true) } }, T.refresh))),
        h('div', { className: 'ops-tabs' }, T.tabs.map((label, index) =>
          h('button', { key: label, className: `ops-tab${tab === index ? ' on' : ''}`, onClick: () => setTab(index) }, label))),
        error ? h('p', { className: 'ops-err' }, error) : null,
        body)
    }

    function apply(ctx) {
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: PANEL, order: 7, label: () => LABEL[zh ? 'zh' : 'en'],
      }, Icon))
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL }, Panel))
    }

    return { isPlugin: true, inject: ['slots'], apply }
  },
})
