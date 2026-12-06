import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let React = null
let ReactDOMServer = null
try {
  React = require('react')
  ReactDOMServer = require('react-dom/server')
} catch { /* 没有 react 时跳过渲染测试（npm i -D react react-dom 后可跑） */ }

function loadClient(language = 'zh-CN') {
  const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  let definition = null
  const windowStub = {
    __ModuleLoader__: { load(value) { definition = value } },
    addEventListener() {},
    removeEventListener() {},
    prompt() { return null },
    matchMedia() { return { matches: false } },
  }
  const documentStub = {
    documentElement: { getAttribute() { return null } },
    getElementById() { return null },
    createElement() { return { click() {}, style: {}, setAttribute() {}, appendChild() {} } },
    body: { appendChild() {}, removeChild() {} },
  }
  const localStorageStub = { getItem() { return null }, setItem() {}, removeItem() {} }
  const navigatorStub = { language }
  new Function('window', 'document', 'navigator', 'localStorage', 'fetch', source)(
    windowStub, documentStub, navigatorStub, localStorageStub, () => Promise.reject(new Error('offline')),
  )
  assert.ok(definition && typeof definition.factory === 'function', 'client.js 应注册模块')
  return definition
}

test('client.js 首屏可以渲染成 HTML', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  assert.ok(result && result.__test && result.__test.PanelRoot, '应导出 PanelRoot')
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.PanelRoot))
  assert.match(html, /ops-page/)
  assert.match(html, /ops-tabs/)
})

test('英文环境渲染出英文界面', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient('en-US')
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.PanelRoot))
  assert.ok(html.length > 1000)
  assert.match(html, /Add server|No servers|Overview/)
})

test('MonitorTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const hosts = [{ name: 'web-1', host: '10.0.0.1' }, { name: 'web-2', host: '10.0.0.2' }]
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.MonitorTab, {
    hosts,
    detailHost: 'web-1',
    detailTab: 'monitor',
    loadingMap: {},
    markLoading() {},
    setError() {},
  }))
  assert.match(html, /ops-chart|ops-num|ops-chips/)
})

test('Chart 遇到缺失字段仍能画线（不再 NaN）', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const rows = [
    { ts: 1, cpu: 10 }, { ts: 2, cpu: 20 }, { ts: 3, ok: false },
    { ts: 4, cpu: 30 }, { ts: 5, cpu: 25 }, { ts: 6, cpu: 22 },
  ]
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Chart, {
    rows, title: 'CPU', max: 100, series: [{ field: 'cpu', label: 'CPU', color: '#4c8dff' }],
  }))
  assert.ok(!/NaN/.test(html), '不应再出现 NaN 坐标')
  assert.match(html, /<polyline/)
  assert.match(html, /CPU 22\.0%/)
})

test('BackupsTab / CronTab / DeployTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const shared = { host: 'web-1', confirmDialog: async () => true, trackJob() {}, setError() {}, loadingMap: {}, markLoading() {}, refreshTick: 0 }
  for (const name of ['BackupsTab', 'CronTab', 'DeployTab']) {
    const Comp = result.__test[name]
    assert.ok(Comp, name + ' 应导出')
    const html = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, shared))
    assert.match(html, /ops-card/, name + ' 应渲染卡片')
  }
})

test('FilesTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.FilesTab, {
    host: 'web-1', picker: null, setError() {}, setNotice() {}, confirmDialog: async () => true,
  }))
  assert.match(html, /ops-chips/)
})

test('LogsTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.LogsTab, {
    host: 'web-1', picker: null, notice: '', setError() {}, setNotice() {}, timeoutFor: () => 25000,
    onInventoryRefresh() {}, config: {}, logUsageData: null, loadLogUsage() {},
    openCleanPreview() {}, cleanBusyHost: '', cleanRunBusy: false, backupBusy: false,
  }))
  assert.match(html, /ops-logbox/)
})

test('TerminalTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const noop = () => {}
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.TerminalTab, {
    host: 'web-1', picker: null, term: null, setTerm: noop, openTerm: noop, closeTerm: noop,
    busy: '', aiMode: false, aiDraft: '', quickCommands: [], termKey: noop, sendKey: noop,
    focusTerm: noop, generateCommand: noop, runGenerated: noop, aiResult: null, aiIntent: '', setAiIntent: noop,
    askLog: [], error: '', output: '',
    aiBusy: false, setAiMode: noop, setAiDraft: noop, consoleCmd: '', setConsoleCmd: noop,
    consoleOut: '', consoleHistory: [], runConsole: noop,
  }))
  assert.match(html, /ops-chips/)
})

test('SettingsTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const noop = () => {}
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.SettingsTab, {
    adding: false, aiModels: { providers: [], defaultSelection: null }, audit: [], busy: '',
    chBusy: '', channelForm: { type: 'feishu', name: '飞书群', url: '', events: [] }, channels: [],
    config: {}, editName: '', form: { name: '', host: '', user: '', key: '', password: '', alias: '' },
    health: null, hosts: [], info: null, loadingMap: {}, notice: '', tab: 2, uiMode: 'pro',
    addHost: noop, installKeyOn: noop, removeChannelUi: noop, removeHost: noop, saveChannel: noop,
    saveConfig: noop, startEdit: noop, testChannelUi: noop, testHost: noop,
    setAdding: noop, setAiModels: noop, setChannelForm: noop, setConfig: noop, setEditName: noop,
    setForm: noop, quickText: '', setQuickText: noop, setUiMode: noop,
  }))
  assert.match(html, /ops-card/)
})

test('ConfigTab / AppsTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const noop = () => {}
  const shared = { busy: '', cHost: 'web-1', detailHost: 'web-1', hosts: [{ name: 'web-1' }], inv: null, loadInv: noop, setCHost: noop }
  const configHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.ConfigTab, {
    ...shared, histDiff: null, histList: [], histPath: '/etc/nginx/nginx.conf', loadHistory: noop,
    monitorSuggestions: [], monitors: [], opBusy: '', restoreVersion: noop, sectionList: () => null,
    services: [], setHistPath: noop, showDiff: noop,
  }))
  assert.match(configHtml, /ops-card/)
  const appsHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.AppsTab, {
    ...shared, addSuggestions: noop, config: {}, doAction: noop, fileState: null, monBusy: '',
    monitorSuggestions: [], openFile: noop, output: '', saveFile: noop, setDetailTab: noop,
    setFileState: noop, setLogRequest: noop,
  }))
  assert.match(appsHtml, /ops-card/)
})

test('HostDetailTab 用真实 props 可以渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name)
  })
  const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const sig = source.match(/function HostDetailTab\(p\) \{\s*const \{([^}]+)\} = p/)
  assert.ok(sig, '应能读到 HostDetailTab 的 props 列表')
  const names = sig[1].split(',').map(item => item.trim()).filter(Boolean)
  const noop = () => {}
  const listy = new Set(['hosts', 'alerts', 'certs', 'services', 'monitors', 'templates', 'channels', 'monitorSuggestions', 'audit'])
  const obj = {}
  for (const name of names) {
    if (listy.has(name)) obj[name] = []
    else if (name === 'conns' || name === 'config' || name === 'overview' || name === 'simpleCtx' || name === 'simpleMonitors' || name === 'loadingMap' || name === 'form' || name === 'channelForm' || name === 'aiModels') obj[name] = {}
    else if (name === 'health' || name === 'info' || name === 'diag' || name === 'maintenanceUntil') obj[name] = null
    else if (name === 'hosts') obj[name] = []
    else if (typeof name === 'string' && /^set|^load|^save|^remove|^test|^open|^close|^run|^do|^show|^apply|^renew|^restart|^recheck|^ack|^copy|^edit|^add|^create|^install|^switch|^start|^status|^suggestion|^confirm|^exec|^download|^generate|^send|^focus|^diagnose|^restore|^mark|^track|^use|^notify/.test(name)) obj[name] = noop
    else if (name === 'hosts') obj[name] = []
    else obj[name] = ''
  }
  Object.assign(obj, {
    statusOf: () => ({ cls: 'ok', text: '' }),
    countOf: () => 0,
    metricBox: () => null,
    sectionList: () => null,
    simpleHostState: () => 'ok',
    suggestionFor: () => [],
    monitorLevel: () => 'ok',
    levelDot: () => '',
    copyDiagnostics: () => {},
    diagnosticsText: () => '',
    copyReport: () => {},
  })
  obj.hosts = [{ name: 'web-1' }]
  obj.detailHost = 'web-1'
  obj.detailTab = 'summary'
  obj.monitors = [{ id: 'm1', type: 'http', target: 'https://example.com', label: 'site', lastOk: true, last: { ok: true, detail: 'HTTP 200', at: new Date().toISOString() } }]
  obj.services = [{ id: 's1', name: 'web', level: 'ok', members: [], detail: 'running' }]
  obj.certs = [{ domain: 'example.com', daysLeft: 30, notAfter: '2026-12-31' }]
  obj.health = { score: 96, level: 'ok', issues: [] }
  obj.info = { version: '0.4.4', platform: 'linux' }
  obj.templates = [{ id: 't1', name: 'web', items: [] }]
  obj.channels = [{ id: 'c1', type: 'feishu', name: 'ops', url: 'https://example.com/hook' }]
  obj.alerts = [{ at: new Date().toISOString(), level: 'warning', host: 'web-1', message: 'disk 80%' }]
  obj.maintenanceUntil = null
  obj.hosts = [{ name: 'web-1' }]
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.HostDetailTab, obj))
  assert.match(html, /ops-card/)
})

test('Panel 不引用已拆出的 view，HostDetail 调用只用 Panel 作用域内的名字', () => {
  const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('    function Panel(')
  const end = source.indexOf('    function PanelRoot()')
  const panel = source.slice(start, end)
  assert.ok(!/\bhostDetailView\b/.test(panel), 'Panel 不应再引用 hostDetailView')
  assert.ok(!/\boverviewView\b/.test(panel), 'Panel 不应再引用 overviewView')
  const declared = new Set()
  for (const m of panel.matchAll(/const \[(\w+), (set\w+)\]/g)) { declared.add(m[1]); declared.add(m[2]) }
  for (const m of panel.matchAll(/^      const (\w+) = /gm)) declared.add(m[1])
  for (const m of panel.matchAll(/^      function (\w+)/gm)) declared.add(m[1])
  const hook = panel.match(/const \{([^}]+)\} = useAiSession/)
  if (hook) for (const n of hook[1].split(',')) declared.add(n.trim())
  const call = panel.match(/h\(HostDetailTab, \{([\s\S]*?)\}\)\)/)
  assert.ok(call, '应能找到 HostDetailTab 调用')
  const keys = new Set()
  for (const m of call[1].matchAll(/([A-Za-z_$][\w$]*)\s*:/g)) keys.add(m[1])
  const missing = [...keys].filter(k => k !== 'HostDetailTab' && !declared.has(k))
  assert.deepEqual(missing, [], 'HostDetail 调用引用了未声明的名字: ' + missing.join(', '))
})

test('Panel 带主机时每个详情子页都能渲染', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const hosts = [{ name: 'web-1', host: '10.0.0.1', alias: 'demo', user: 'root', port: 22, dir: '/tmp' }]
  const tabs = ['summary', 'monitor', 'config', 'apps', 'logs', 'files', 'terminal', 'backups', 'cron', 'deploy']
  const failures = []
  for (const tab of tabs) {
    try {
      const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
        initialHosts: hosts, initialDetailHost: 'web-1', initialDetailTab: tab,
      }))
      if (!/ops-page/.test(html)) failures.push(tab + ': 没有渲染出页面')
    } catch (error) {
      failures.push(tab + ': ' + (error && error.message ? error.message : String(error)))
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'))
})

test('建议监控只认业务服务', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const isBusiness = result.__test.isBusinessService
  for (const name of ['nginx.service', 'mysqld.service', 'redis.service', 'bookpad.service']) {
    assert.equal(isBusiness(name), true, name + ' 应算业务服务')
  }
  for (const name of ['dbus.service', 'getty@tty1.service', 'gssproxy.service', 'aegis.service', 'chronyd.service', 'BT-FirewallServices.service']) {
    assert.equal(isBusiness(name), false, name + ' 不应算业务服务')
  }
})

test('简单/专业模式切换按钮与页面一致', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const hosts = [{ name: 'web-1', host: '10.0.0.1', alias: 'demo' }]
  const simple = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
    initialHosts: hosts, initialUiMode: 'simple',
  }))
  assert.match(simple, /切到专业模式|Switch to Pro/)
  assert.match(simple, /这里只看状态/)
  const pro = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
    initialHosts: hosts, initialUiMode: 'pro',
  }))
  assert.match(pro, /切到简单模式|Switch to Simple/)
})

test('设置页模式按钮走 switchMode（会落盘）', () => {
  const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('    function SettingsTab({')
  const end = source.indexOf('    function OverviewTab(')
  const seg = source.slice(start, end)
  assert.match(seg, /switchMode\('simple'\)/)
  assert.match(seg, /switchMode\('pro'\)/)
  assert.doesNotMatch(seg, /setUiMode\('simple'\)/)
  assert.doesNotMatch(seg, /setUiMode\('pro'\)/)
})

test('检查失败但机器正常时，简单模式是「需要留意」而不是「出问题了」', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const hosts = [{ name: 'web-1', host: '10.0.0.1' }]
  const monitors = {
    'web-1': [{ id: 'm1', type: 'http', target: 'https://example.com', label: '页面结构检查', lastOk: false, last: { detail: '首页缺少工具容器（退出码 2）' } }],
  }
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
    initialHosts: hosts, initialUiMode: 'simple', initialSimpleMonitors: monitors,
  }))
  assert.match(html, /需要留意/)
  assert.doesNotMatch(html, /出问题了/)
  assert.match(html, /class="ops-dash"/)
  assert.match(html, /ops-chip ops-ok/)
  assert.match(html, /CPU/)
  assert.match(html, /服务器本身正常/)
  assert.doesNotMatch(html, /退出码/)
})

test('专业模式主机卡片的趋势图按行排列', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
    initialHosts: [{ name: 'web-1', host: '10.0.0.1' }], initialUiMode: 'pro',
  }))
  assert.match(html, /ops-trend/)
})

test('简单模式展示剩余内存、磁盘剩余与网络速率', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const now = Date.now()
  const samples = [
    { ts: now - 60_000, cpu: 30, mem: 40, disk: 70, rx: 1_000, tx: 2_000, memAvailMb: 1229, diskFreeMb: 8602 },
    { ts: now, cpu: 35, mem: 41, disk: 71, rx: 1_000 + 11 * 1024 * 60, tx: 2_000 + 70 * 1024 * 60, memAvailMb: 1200, diskFreeMb: 8500 },
  ]
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(result.__test.Panel, {
    initialHosts: [{ name: 'web-1', host: '10.0.0.1' }], initialUiMode: 'simple',
    initialOverview: { 'web-1': samples },
  }))
  assert.match(html, /剩余内存 1\.2 GB/)
  assert.match(html, /磁盘剩余 8\.3 GB/)
  assert.match(html, /网络 ↓ 11\.0 KB\/s ↑ 70\.0 KB\/s/)
})

test('sizeOfMb / rateText 格式化', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  assert.equal(result.__test.sizeOfMb(512), '512 MB')
  assert.equal(result.__test.sizeOfMb(2048), '2.0 GB')
  assert.equal(result.__test.sizeOfMb(null), '')
  assert.equal(result.__test.rateText(11), '11.0 KB/s')
  assert.equal(result.__test.rateText(2048), '2.0 MB/s')
})

test('清理预览支持按路径/来源/日期/大小筛选', { skip: !React && 'react 未安装' }, () => {
  const definition = loadClient()
  const result = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error('unknown module ' + name
    )
  })
  const now = Date.parse('2026-12-06T12:00:00Z')
  const day = 86_400_000
  const files = [
    { path: '/var/log/nginx/access.log.1', source: '网站服务（nginx）', sizeMb: 12, at: new Date(now - 200 * day).toISOString() },
    { path: '/home/app/logs/app.log.2', source: '应用日志', sizeMb: 0.4, at: new Date(now - 10 * day).toISOString() },
    { path: '/var/log/messages-20260101', source: '系统', sizeMb: 200, at: new Date(now - 400 * day).toISOString() },
  ]
  const filter = result.__test.filterCleanFiles
  assert.equal(filter(files, {}, now).length, 3)
  assert.equal(filter(files, { q: 'nginx' }, now).length, 1)
  assert.equal(filter(files, { source: '系统' }, now).length, 1)
  assert.equal(filter(files, { age: '90' }, now).length, 2)
  assert.equal(filter(files, { size: '10' }, now).length, 2)
  assert.equal(filter(files, { age: '90', size: '100' }, now).length, 1)
})
