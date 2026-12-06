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

    const LABEL = { zh: 'OPC-运维工作台', en: 'OPC Ops Workbench' }
    const zh = (typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('zh'))
    /** 中英双语兜底：T 表之外的零散文案用它。 */
    const L = (zhText, enText) => (zh ? zhText : enText)
    const T = zh ? {
      title: 'OPC-运维工作台', sub: '看状态、看图表、看配置、管应用 —— 不用敲命令。',
      tabs: ['概览', '监控', '配置', '应用', '排查', '日志', '文件', '终端', '助手', '设置'],
      refresh: '刷新', add: '添加服务器', save: '保存', cancel: '取消',
      name: '名称', host: '地址', user: '用户', key: '私钥（可空）', password: '密码（可空）',
      normal: '正常', warn: '注意', down: '连不上', unknown: '还没数据',
      cleanup: '清理日志', cleaning: '清理中…', freed: '磁盘已从',
      cpu: 'CPU', mem: '内存', disk: '磁盘', load: '负载',
      check: '体检', remove: '移除', noHosts: '还没有服务器，先点「添加服务器」。',
      onboardTitle: '接入第一台服务器', onboardAdd: '添加服务器',
      uiMode: '界面模式', modeSimple: '简单模式（给非技术同事）', modePro: '专业模式（全部功能）',
      switchToSimple: '切到简单模式', switchToPro: '切到专业模式',
      modeHint: '简单模式只看状态和三个自救按钮，隐藏监控图表、日志、终端、文件等技术页面。',
      simpleSub: '这里只看状态；出问题会提示你，需要技术细节再切到专业模式。',
      simpleReport: '把情况发给开发', reportCopied: '已复制，粘贴发给开发即可',
      restarting: '正在重启网站服务…', checking: '已重启，正在检查…', recovered: '已恢复 ✅', stillBad: '仍然异常，建议联系开发',
      checkingNow: '正在检查…',
      unreachable: '暂时联系不上这台服务器（可能是网络问题），业务状态未知',
      lastChecked: '最近检查', minutesAgo: '分钟前', justNow: '刚刚',
      suggestion: '建议', contactDev: '联系开发', recheckOne: '重新检查这一项', cleanNow: '先清理缓存',
      simpleOk: '运行正常', simpleWarn: '需要留意', simpleBad: '出问题了',
      simpleStorage: '存储空间', storageFull: '已满', storageLow: '即将满', storageOk: '充足',
      simpleService: '业务服务', serviceOkText: '正常', serviceBadText: '有异常', serviceNone: '未配置监控',
      simpleUptime: '稳定运行', simpleChecked: '最近检查',
      simpleActions: '我能做的', actionRecheck: '重新检查', actionClean: '清理旧日志', actionRestartWeb: '重启网站服务',
      cleanDetail: '会做三件事：把 systemd 日志压到最近 200MB、删除 /var/log 下 7 天前的压缩和轮转日志。不会动业务数据、数据库和配置。',
      actionRestartHint: '会短暂中断网站访问约 5 秒',
      recentAlerts: '最近提醒', alertAck: '知道了', acked: '已知悉', noAlerts: '没有新的提醒', simpleWeb: '网站', simpleData: '数据存储',
      fbHint: '遇到问题？', fbCopy: '复制诊断信息', fbCopied: '诊断信息已复制，粘贴发给开发者即可', fdTitle: '【dsh-ops-kit 反馈】',
      fbIssue: '在 GitHub 提 Issue', fbProblem: '问题描述（先写一句你遇到的：点什么、看到什么）',
      auditTitle: '操作记录', auditEmpty: '还没有操作记录',
      onboardSteps: [
        '① 在「设置」里填服务器 IP、SSH 用户（一般是 root）',
        '② 用密码或密钥登录——本机已有密钥的话通常自动可用',
        '③ 点「测试连接」，能通就会出现在概览里',
      ],
      onboardNote: '被管理的服务器上不需要安装任何东西。',
      hintMonitor: '看 CPU、内存、磁盘、网络随时间的变化。悬停图表能看具体数值。',
      hintConfig: '只读查看这台机器开着哪些端口、跑着哪些服务。',
      hintApps: '这里列出跑着的服务，可以重启、看日志、看配置文件。',
      hintLogs: '选一个日志来源，只看错误或某个关键字。',
      hintFiles: '像文件管理器一样浏览服务器：上传下载、编辑、改权限、压缩解压。',
      hintTerminal: '直接连上服务器敲命令，和用 SSH 客户端一样。',
      hintBackups: '把数据库或目录打包存在服务器上，需要时一键恢复。',
      hintCron: '让服务器定时执行一条命令，比如每天凌晨备份。',
      hintDeploy: '拉代码 → 构建 → 重启 → 检查，失败自动回滚上一个版本。',
      deployExample: '示例：目录 /opt/app；构建 mvn -q -DskipTests package；重启 systemctl restart app；健康检查 https://你的域名/',
      tipLoad: '过去 1/5/15 分钟的平均任务数，超过 CPU 核数说明在排队',
      tipSwap: '内存不够时借用的磁盘空间，长期偏高说明内存紧张',
      tipTcp: '当前建立的 TCP 连接数',
      tipHealth: '综合磁盘、内存、服务、证书、备份算出的 0-100 分',
      tipKeep: '最多保留几份备份，旧的会自动删除',
      tipPort: '地址:端口，例如 127.0.0.1:3306',
      tipService: '系统服务名，例如 nginx.service',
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
      diskScan: '磁盘分析', path: '路径', scan: '分析', up: '上一级',
      test: '测试连接', testing: '测试中…', installKey: '安装公钥', installing: '安装中…',
      connected: '已连接', disconnected: '连不上', latency: '延迟', failures: '连续失败',
      console: '命令控制台', runCmd: '执行', cmdPh: '输入命令，例如 df -h 或 systemctl status nginx',
      terminal: '终端', openTerm: '打开终端', closeTerm: '断开', reconnect: '重新连接',
      termClosed: '会话已断开（服务器或网络关闭了这次连接）。点「重新连接」恢复。', termHint: '步骤：① 点「打开终端」 ② 点一下黑框 ③ 敲命令，回车执行。支持 Tab 补全、Ctrl+C、方向键。', termNeedPwd: '这个主机没有保存密码，终端需要密码登录；请到设置里编辑主机并填入密码。',
      connecting: '正在连接…', clickConnect: '点这里连接', quickCmds: '常用命令', tip: '连上后黑框里会出现服务器提示符，像用 FinalShell 一样敲命令。',
      aiBar: '用一句话说你想做什么', aiPh: '例如：看看磁盘还剩多少 / 重启 nginx / 查最近 50 行错误日志',
      aiMode: 'AI 模式', aiModeHint: '输入意图后回车：命令会填进终端但不会自动执行；Esc 取消',
      assistant: '助手', askPh: '直接问，例如：mysql 运行了吗？磁盘还剩多少？谁在占 CPU？',
      copy: '复制', copied: '已复制', you: '你', aiName: 'AI 运维助手',
      send: '发送', thinking: '正在查…', askedCmds: '它执行过的命令', noCmds: '没有执行命令，直接回答',
      needConfirm: '这一步会改动服务器，需要你确认后执行', runIt: '执行这条命令', answerOnly: '只回答，不改动',
      aiFilled: '已填入命令，确认后按回车执行', quickEdit: '自定义常用命令（一行一条）', quickSave: '保存命令列表',
      quickHint: '在终端里输入 ? 开头即可用 AI 生成命令',
      aiSettings: 'AI 模型', aiOn: '启用 AI（助手 / 诊断 / 生成命令）',
      channels: '告警外发', channelAdd: '添加通道', channelTest: '发送测试', channelRemove: '删除',
      channelEmpty: '还没有配置通知通道。配上之后，监控失败、证书到期、磁盘告急会主动发给你。',
      channelName: '名称', channelUrl: 'Webhook 地址', channelEvents: '推送级别',
      channelHint: '飞书/钉钉/企业微信：群机器人 Webhook；自定义：任意接收 JSON 的地址。地址保存在本机 channels.json（0600）。',
      channelLevels: ['严重', '警告', '提示'], channelSent: '已发送，请查看群消息', aiFollow: '跟随 DSH 默认模型',
      aiPrivacy: '选择本机 Ollama 模型时，服务器信息不会离开这台电脑；选云端模型会把服务器摘要发给对应服务商。',
      aiCurrent: '当前使用', aiSave: '保存 AI 设置',
      health: '健康分', healthNow: '重新体检', scoreGood: '状态良好', scoreWarn: '需要留意', scoreBad: '有风险',
      noIssues: '没有发现问题', fixFirst: '先做这件事', todos: '待办',
      certs: '证书', certDays: '天后过期', certRenew: '续期（预演）', certRenewReal: '正式续期', certNone: '没有发现证书',
      backups: '备份', backupNow: '立即备份', backupType: '备份内容', backupDb: '数据库', backupDirKind: '目录',
      backupKeep: '保留份数', backupList: '已有备份', backupRestore: '恢复', backupRemove: '删除',
      backupEmpty: '还没有备份。建议先备份数据库或网站目录。', backupSize: '大小', backupAt: '时间',
      restoreWarn: '恢复会覆盖当前数据，确认继续？',
      cron: '计划任务', cronAdd: '添加任务', cronEmpty: '服务器上还没有定时任务', cronRemove: '删除',
      cronEvery: '频率', cronDaily: '每天', cronHourly: '每小时', cronWeekly: '每周', cronAt: '时间', cronCmd: '要执行的命令',
      deploy: '一键发布', deployNew: '新建发布', deployRun: '发布', deployRemove: '删除', deployEmpty: '还没有发布任务',
      deployDir: '项目目录', deployRepo: 'Git 仓库（可空）', deployBranch: '分支', deployBuild: '构建命令',
      deployRestart: '重启命令', deployHealth: '健康检查地址', deploySave: '保存', deployRolledBack: '已回滚',
      fileHistory: '历史版本', fileDiff: '差异', fileRestore: '回滚到此版本', fileNoHistory: '这个文件还没有历史版本',
      pathPh: '文件路径，例如 /etc/nginx/nginx.conf',
      monitors: '服务监控', addMonitor: '添加监控', monType: '类型', monTarget: '目标', monLabel: '名称（可空）',
      monInterval: '间隔（分钟）', monAdd: '添加并检查', monCheck: '检查', monRemove: '删除', monEmpty: '还没有监控项，可以加一个心跳检查',
      monHttpHint: 'http：填 URL，如 https://example.com；port：填 host:port；process：填进程关键字；service：填 systemd 单元名',
      monLast: '最近', monNever: '未检查', monEdit: '编辑', monSave: '保存修改', monCancel: '取消',
      monWarn: '警告', monCrit: '严重', monUnknown: '未知（数据过期或未检查）', monStale: '数据过期',
      suggest: '自动发现 → 建议监控', suggestAll: '全部加入', suggestAdd: '加入监控', suggestNone: '没有新的建议（都已经在监控里）',
      maintenance: '维护', maintenanceOn: '维护中，不发送通知', maintenance30: '维护 30 分钟', maintenance120: '维护 2 小时', maintenanceOff: '结束维护',
      ack: '确认', ackHint: '已确认，不再重复通知', mute1h: '静音 1 小时', mutedUntil: '静音到',
      services: '业务服务', serviceNew: '新建业务服务', serviceName: '业务服务名称', serviceEmpty: '还没有业务服务。可以把几个监控合成一个"网站"看。',
      serviceRemove: '删除服务', serviceMembers: '包含监控',
      templates: '监控模板', templateApplyHere: '应用到本机', templateApplyAll: '应用到全部主机', templateSave: '保存当前为模板',
      templateName: '模板名称', templateDelete: '删除模板', templateNone: '还没有模板', templateApplied: '已应用',
      templateCreated: '已创建', templateSkipped: '已存在，跳过',
      monAttempts: '连续失败次数后才告警', monStatus: '状态',
      monOk: '服务正常', monBad: '检查失败', monHint: '排查方向', monDiag: '一键排查', monDiaging: '排查中…',
      monResult: '这次检查结果', monClose: '关闭', monDiagTitle: '排查结果', monChecked: '检查于',
      monPreset: '一键模板', monScript: '脚本（退出码 0 = 正常）', monLanguage: '语言',
      monScriptHint: '脚本在服务器上用对应解释器执行，退出码 0 视为正常；python 需要 python3，js 需要 node。',
      monTypes: [['http', '网站能不能打开'], ['port', '端口通不通'], ['process', '程序还在不在'], ['service', '系统服务在不在'], ['script', '自己写检查脚本']],
      monTypeShort: { http: '网站', port: '端口', process: '进程', service: '服务', script: '脚本' },
      monTypeHint: {
        http: '填网址，例如 https://example.com 或 http://127.0.0.1:8080/health',
        port: '填 地址:端口，例如 127.0.0.1:3306（数据库）、127.0.0.1:6379（缓存）',
        process: '填进程关键字，例如 mysqld 或 java',
        service: '填系统服务名，例如 nginx.service、mysqld.service',
        script: '用 shell / python / js 写一段检查，退出码 0 表示正常',
      },
      monPresets: [['网站首页', { type: 'http', target: 'https://', label: '网站首页' }], ['MySQL 端口', { type: 'port', target: '127.0.0.1:3306', label: 'MySQL' }], ['Redis 端口', { type: 'port', target: '127.0.0.1:6379', label: 'Redis' }], ['SSH 端口', { type: 'port', target: '127.0.0.1:22', label: 'SSH' }], ['nginx 服务', { type: 'service', target: 'nginx.service', label: 'nginx' }]],
      gen: '生成命令', regenerating: '生成中…', exec: '执行到终端', discard: '不要', risk: '这条命令会改动系统，确认再执行',
      aiNeedTerm: '先连上终端，生成的命令才会发到服务器', aiModel: '模型',
      process: '进程', byCpu: '按 CPU', byMem: '按内存', pid: 'PID', cpuUse: 'CPU', memUse: '内存', cmd: '命令',
      end: '结束', ending: '结束中…', confirmKill: '结束这个进程？',
      logs: '日志', logGrep: '关键字过滤', logLevel: '级别', logAll: '全部', logErrors: '只看错误', logWarnings: '只看警告',
      logRange: '时间范围', logRangeAll: '全部', logRange5: '最近 5 分钟', logRange60: '最近 1 小时', logRangeDay: '今天',
      logCopy: '复制', logCopied: '已复制', logFiltered: '已按条件过滤', logEmpty: '没有匹配的日志',
      logFrames: '行堆栈', logExpand: '展开', logCollapse: '折叠', logExpandAll: '展开全部', logCollapseAll: '折叠全部',
      logUsage: '日志占用', logJournal: 'systemd 日志', logTotal: '/var/log 合计', logTop: '最大的日志文件',
      cleanPreviewTitle: '选择要清理的日志', cleanJournalRow: 'systemd 日志裁剪', cleanFilesRow: '轮转日志文件',
      cleanSelectAll: '全选', cleanClear: '清空', cleanBackup: '备份选中', cleanBackupDone: '已备份到服务器', cleanDownloadBackup: '下载备份',
      cleanDownloading: '下载中', cleanEta: '剩余约', cleanNothingSelected: '没有选中任何内容',
      loadingPreview: '读取中…', backingUp: '备份中…', loadingList: '加载中…', saved: '已保存',
      ovPreview: '正在读取日志占用和可清理内容…', ovBackup: '正在把选中的日志打包备份…', ovClean: '正在清理选中的日志…',
      cleanColSource: '谁产生的', cleanColFile: '文件', cleanColSize: '大小', cleanColAge: '最后修改', cleanColOwner: '属主',
      cleanWillFree: '预计释放', cleanConfirm: '确认清理', cleanCancel: '取消', cleanImpact: '只删除超过保留期的历史日志；正在写的日志、业务数据、数据库、配置都不动。',
      cleanNothing: '没有需要清理的日志（都在保留期内）', cleanSource: '来源', cleanTimeRange: '时间范围',
      cleanFrom: '最早', cleanAuto: '日志自动清理', cleanAutoOn: '启用（每天定时清理）', cleanAutoAt: '时间',
      cleanAutoMinDisk: '磁盘超过此百分比才清理', cleanGrow: '日志暴涨告警阈值（MB/小时）',
      logPolicy: '清理策略：删除 {0} 天前的轮转日志，systemd 日志压到 {1}MB', logCleanNow: '按策略清理', logCleanResult: '已释放 {0} MB，磁盘 {1}% → {2}%',
      logNoUsage: '正在读取日志占用…', logNoBig: '没有超过 200KB 的普通日志文件，占用主要来自 systemd 日志。', logUsageHint: '小服务器磁盘容易被日志占满；这里能看到是谁占的，按策略清理只删旧日志。',
      logKeepDays: '保留天数', logJournalMb: 'systemd 上限（MB）', logPolicySaved: '已保存',
      logPick: '选择日志来源', logManual: '或手动输入',
      logSource: '日志来源（可下拉选：服务名 / pid:12345 / file:/var/log/x.log）', lines: '行数', load: '读取', auto: '自动刷新（5s）',
      logHint: '不知道填什么？点输入框会弹出下拉列表：systemd 服务（如 nginx.service）、java 进程（pid:12345）、或日志文件（file:/var/log/xxx.log）。选 java 进程时插件自己找日志——属于某个服务就用 journalctl，否则取它打开的最新 .log / .out 文件。',
      logPick: '先选一个来源（点输入框有下拉列表），再点「读取」。',
      ssl: '证书', domain: '域名', checkSsl: '检查证书', daysLeft: '剩余天数', expireAt: '到期', noExpire: '没读到证书',
      fsRefresh: '刷新', fsDownload: '下载', fsNewFolder: '新建文件夹', fsRename: '重命名', fsDelete: '删除',
      fsName: '文件名', fsSize: '大小', fsType: '类型', fsMtime: '修改时间', fsPerm: '权限', fsOwner: '用户/用户组',
      fsEmpty: '这个目录是空的', fsRenamePrompt: '新名称', fsTree: '目录树',
      fsChmod: '权限', fsCompress: '压缩', fsExtract: '解压', fsEdit: '编辑', fsSave: '保存', fsCancel: '取消',
      fsFav: '收藏', fsFavRemove: '取消收藏', fsFavorites: '收藏', fsRecent: '最近访问', fsPreview: '预览',
      fsUploading: '上传中', fsDownloading: '下载中', fsResume: '断点续传', fsTooBig: '文件超过 100 MB，面板不传输',
      fsPreviewClose: '关闭预览', fsImage: '图片预览',
      fsChmodPrompt: '权限（例如 644，或 u+x）', fsArchivePrompt: '压缩包文件名', fsExtractTo: '解压到', fsBinary: '这是二进制文件，不能在面板里编辑',
      fsSelectedCount: '已选', fsEditTitle: '编辑文件', fsBackupNote: '保存前会自动生成 .bak 备份',
      files: '文件', upload: '上传', newFolder: '新建文件夹', size: '大小', modified: '修改时间', open: '进入', download: '下载', del: '删除', folderName: '文件夹名', confirmDel: '删除这个路径？',
      ask: '问一下', diagnose: '智能诊断', diagnosing: '诊断中…', askPh: '例如：网站为什么打不开？',
      askPreset: ['网站为什么打不开？', '磁盘为什么满了？', '最近是不是有点慢？'], findings: '看到的情况', next: '建议动作', timeoutSec: '默认超时（秒）', scanSec: '扫描超时（秒）', actionSec: '操作超时（秒）'
    } : {
      title: 'OPC Ops', sub: 'Status, charts, configuration and apps — no commands.',
      tabs: ['Overview', 'Monitor', 'Config', 'Apps', 'Triage', 'Logs', 'Files', 'Terminal', 'Assistant', 'Settings'],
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
      diskScan: 'Disk usage', path: 'Path', scan: 'Scan', up: 'Up',
      test: 'Test', testing: 'Testing…', installKey: 'Install key', installing: 'Installing…',
      connected: 'Connected', disconnected: 'Unreachable', latency: 'latency', failures: 'failures',
      console: 'Command console', runCmd: 'Run', cmdPh: 'Type a command, e.g. df -h',
      terminal: 'Terminal', openTerm: 'Open terminal', closeTerm: 'Disconnect', reconnect: 'Reconnect',
      termClosed: 'The session closed (server or network dropped it). Use Reconnect.', termHint: 'Steps: 1) Open terminal 2) click the dark box 3) type a command and press Enter. Tab, Ctrl+C and arrows work.', termNeedPwd: 'This host has no stored password; the terminal needs password auth. Edit the host and add one.',
      connecting: 'Connecting…', clickConnect: 'Click to connect', quickCmds: 'Quick commands', tip: 'Once connected the prompt appears; type commands like in a normal SSH client.',
      aiBar: 'Describe what you want to do', aiPh: 'e.g. how much disk is left / restart nginx / last 50 error lines',
      aiMode: 'AI mode', aiModeHint: 'Type the intent and press Enter: the command is filled but not run; Esc cancels',
      assistant: 'Assistant', askPh: 'Just ask, e.g. is mysql running? how much disk is left?',
      copy: 'Copy', copied: 'Copied', you: 'You', aiName: 'Ops assistant',
      send: 'Send', thinking: 'Looking…', askedCmds: 'Commands it ran', noCmds: 'Answered without running commands',
      needConfirm: 'This step changes the server; confirm to run it', runIt: 'Run this command', answerOnly: 'Answer only',
      aiFilled: 'Command filled in; press Enter to run', quickEdit: 'Custom quick commands (one per line)', quickSave: 'Save quick commands',
      quickHint: 'Type ? in the terminal to generate a command with AI',
      aiSettings: 'AI model', aiOn: 'Enable AI (assistant / diagnosis / command generation)',
      channels: 'Alert delivery', channelAdd: 'Add channel', channelTest: 'Send test', channelRemove: 'Remove',
      channelEmpty: 'No delivery channels yet. Once configured, monitor failures, expiring certificates and disk pressure reach you.',
      channelName: 'Name', channelUrl: 'Webhook URL', channelEvents: 'Levels',
      channelHint: 'Feishu / DingTalk / WeCom group bots, or any endpoint that accepts JSON. Stored locally in channels.json (0600).',
      channelLevels: ['critical', 'warning', 'info'], channelSent: 'Sent — check the chat', aiFollow: 'Follow the DSH default model',
      aiPrivacy: 'A local Ollama model keeps server data on this machine; a cloud model sends a server summary to that provider.',
      aiCurrent: 'Currently using', aiSave: 'Save AI settings',
      health: 'Health', healthNow: 'Re-check', scoreGood: 'Healthy', scoreWarn: 'Needs attention', scoreBad: 'At risk',
      noIssues: 'No issues found', fixFirst: 'Do this first', todos: 'To do',
      certs: 'Certificates', certDays: 'days left', certRenew: 'Renew (dry run)', certRenewReal: 'Renew now', certNone: 'No certificates found',
      backups: 'Backups', backupNow: 'Back up now', backupType: 'What', backupDb: 'Database', backupDirKind: 'Directory',
      backupKeep: 'Keep', backupList: 'Backups', backupRestore: 'Restore', backupRemove: 'Delete',
      backupEmpty: 'No backups yet. Start with the database or the site directory.', backupSize: 'size', backupAt: 'time',
      restoreWarn: 'Restoring overwrites current data. Continue?',
      cron: 'Scheduled tasks', cronAdd: 'Add task', cronEmpty: 'No crontab entries yet', cronRemove: 'Delete',
      cronEvery: 'Frequency', cronDaily: 'Daily', cronHourly: 'Hourly', cronWeekly: 'Weekly', cronAt: 'Time', cronCmd: 'Command',
      deploy: 'Deploy', deployNew: 'New job', deployRun: 'Deploy', deployRemove: 'Delete', deployEmpty: 'No deploy jobs yet',
      deployDir: 'Project dir', deployRepo: 'Git remote (optional)', deployBranch: 'Branch', deployBuild: 'Build command',
      deployRestart: 'Restart command', deployHealth: 'Health URL', deploySave: 'Save', deployRolledBack: 'rolled back',
      fileHistory: 'History', fileDiff: 'Diff', fileRestore: 'Restore this version', fileNoHistory: 'No history for this file yet',
      pathPh: 'File path, e.g. /etc/nginx/nginx.conf',
      monitors: 'Service monitors', addMonitor: 'Add monitor', monType: 'Type', monTarget: 'Target', monLabel: 'Label (optional)',
      monInterval: 'Interval (min)', monAdd: 'Add and check', monCheck: 'Check', monRemove: 'Remove', monEmpty: 'No monitors yet — add a heartbeat check',
      monHttpHint: 'http: URL like https://example.com; port: host:port; process: pattern; service: systemd unit',
      monLast: 'last', monNever: 'never', monEdit: 'Edit', monSave: 'Save', monCancel: 'Cancel',
      monWarn: 'Warning', monCrit: 'Critical', monUnknown: 'Unknown (stale or never checked)', monStale: 'stale',
      suggest: 'Discovered → suggested monitors', suggestAll: 'Add all', suggestAdd: 'Add', suggestNone: 'Nothing new to add',
      maintenance: 'Maintenance', maintenanceOn: 'In maintenance — no notifications', maintenance30: 'Mute 30 min', maintenance120: 'Mute 2 h', maintenanceOff: 'End maintenance',
      ack: 'Acknowledge', ackHint: 'Acknowledged, no repeat', mute1h: 'Mute 1 h', mutedUntil: 'muted until',
      services: 'Business services', serviceNew: 'New service', serviceName: 'Service name', serviceEmpty: 'No business services yet. Group a few monitors into one "website" state.',
      serviceRemove: 'Remove service', serviceMembers: 'Monitors',
      templates: 'Templates', templateApplyHere: 'Apply here', templateApplyAll: 'Apply to all hosts', templateSave: 'Save as template',
      templateName: 'Template name', templateDelete: 'Delete template', templateNone: 'No templates yet', templateApplied: 'applied',
      templateCreated: 'created', templateSkipped: 'already watched',
      monAttempts: 'Failures before alerting', monStatus: 'Status',
      monOk: 'Healthy', monBad: 'Check failed', monHint: 'Where to look', monDiag: 'Diagnose', monDiaging: 'Diagnosing…',
      monResult: 'Result', monClose: 'Close', monDiagTitle: 'Diagnosis', monChecked: 'checked at',
      monPreset: 'Presets', monScript: 'Script (exit 0 = healthy)', monLanguage: 'Language',
      monScriptHint: 'Runs on the host with the chosen interpreter; exit code 0 means healthy. python needs python3, js needs node.',
      monTypes: [['http', 'Website reachable'], ['port', 'Port open'], ['process', 'Process alive'], ['service', 'System service active'], ['script', 'Custom script']],
      monTypeShort: { http: 'HTTP', port: 'Port', process: 'Process', service: 'Service', script: 'Script' },
      monTypeHint: {
        http: 'URL, e.g. https://example.com',
        port: 'host:port, e.g. 127.0.0.1:3306',
        process: 'process keyword, e.g. mysqld',
        service: 'unit name, e.g. nginx.service',
        script: 'shell / python / js; exit 0 means healthy',
      },
      monPresets: [['Homepage', { type: 'http', target: 'https://', label: 'Homepage' }], ['MySQL port', { type: 'port', target: '127.0.0.1:3306', label: 'MySQL' }], ['Redis port', { type: 'port', target: '127.0.0.1:6379', label: 'Redis' }], ['SSH port', { type: 'port', target: '127.0.0.1:22', label: 'SSH' }], ['nginx unit', { type: 'service', target: 'nginx.service', label: 'nginx' }]],
      gen: 'Generate command', regenerating: 'Generating…', exec: 'Run in terminal', discard: 'Discard', risk: 'This command changes the system; confirm before running',
      aiNeedTerm: 'Connect the terminal first so the command can be sent', aiModel: 'model',
      process: 'Processes', byCpu: 'By CPU', byMem: 'By memory', pid: 'PID', cpuUse: 'CPU', memUse: 'MEM', cmd: 'Command',
      end: 'End', ending: 'Ending…', confirmKill: 'Kill this process?',
      logs: 'Logs', logGrep: 'Keyword', logLevel: 'Level', logAll: 'All', logErrors: 'Errors only', logWarnings: 'Warnings only',
      logRange: 'Range', logRangeAll: 'All', logRange5: 'Last 5 min', logRange60: 'Last hour', logRangeDay: 'Today',
      logCopy: 'Copy', logCopied: 'Copied', logFiltered: 'filtered', logEmpty: 'No matching lines',
      logFrames: 'stack lines', logExpand: 'Show', logCollapse: 'Hide', logExpandAll: 'Expand all', logCollapseAll: 'Collapse all',
      logUsage: 'Log usage', logJournal: 'systemd journal', logTotal: '/var/log total', logTop: 'Largest log files',
      cleanPreviewTitle: 'Pick the logs to remove', cleanJournalRow: 'systemd journal trim', cleanFilesRow: 'Rotated log files',
      cleanSelectAll: 'Select all', cleanClear: 'Clear', cleanBackup: 'Back up selected', cleanBackupDone: 'Backed up on the server', cleanDownloadBackup: 'Download backup',
      cleanDownloading: 'Downloading', cleanEta: 'about', cleanNothingSelected: 'Nothing selected',
      loadingPreview: 'Loading…', backingUp: 'Backing up…', loadingList: 'Loading…', saved: 'Saved',
      ovPreview: 'Reading log usage and what can be cleaned…', ovBackup: 'Packing the selected logs…', ovClean: 'Cleaning the selected logs…',
      cleanColSource: 'Produced by', cleanColFile: 'File', cleanColSize: 'Size', cleanColAge: 'Modified', cleanColOwner: 'Owner',
      cleanWillFree: 'Frees about', cleanConfirm: 'Clean now', cleanCancel: 'Cancel', cleanImpact: 'Only logs older than the retention window are removed. Live logs, business data, databases and config are untouched.',
      cleanNothing: 'Nothing to clean — everything is inside the retention window', cleanSource: 'Source', cleanTimeRange: 'Range',
      cleanFrom: 'oldest', cleanAuto: 'Automatic log cleanup', cleanAutoOn: 'Enabled (runs daily)', cleanAutoAt: 'At',
      cleanAutoMinDisk: 'Only when disk is above', cleanGrow: 'Growth alert threshold (MB/hour)',
      logPolicy: 'Cleanup: delete rotated logs older than {0} days, vacuum the journal to {1}MB', logCleanNow: 'Clean by policy', logCleanResult: 'Freed {0} MB, disk {1}% → {2}%',
      logNoUsage: 'Reading log usage…', logNoBig: 'No single log file over 200 KB — the space is mostly the systemd journal.', logUsageHint: 'Small servers fill up with logs; this shows what takes the space, and the cleanup only removes old files.',
      logKeepDays: 'Keep days', logJournalMb: 'Journal cap (MB)', logPolicySaved: 'Saved',
      logPick: 'Pick a source', logManual: 'or type one',
      logSource: 'Log source (pick from the list: unit / pid:12345 / file:/var/log/x.log)', lines: 'Lines', load: 'Load', auto: 'Auto refresh (5s)',
      logHint: 'Not sure what to type? Click the field for a list: a systemd unit (nginx.service), a java process (pid:12345), or a log file (file:/var/log/x.log). For a java process the plugin finds the log itself — journalctl when it belongs to a unit, otherwise the newest .log / .out file it has open.',
      logPick: 'Pick a source first (click the field for the list), then press Load.',
      ssl: 'Certificate', domain: 'Domain', checkSsl: 'Check certificate', daysLeft: 'days left', expireAt: 'expires', noExpire: 'no certificate read',
      fsRefresh: 'Refresh', fsDownload: 'Download', fsNewFolder: 'New folder', fsRename: 'Rename', fsDelete: 'Delete',
      fsName: 'Name', fsSize: 'Size', fsType: 'Type', fsMtime: 'Modified', fsPerm: 'Mode', fsOwner: 'Owner',
      fsEmpty: 'This directory is empty', fsRenamePrompt: 'New name', fsTree: 'Tree',
      fsChmod: 'Mode', fsCompress: 'Compress', fsExtract: 'Extract', fsEdit: 'Edit', fsSave: 'Save', fsCancel: 'Cancel',
      fsFav: 'Favourite', fsFavRemove: 'Unfavourite', fsFavorites: 'Favourites', fsRecent: 'Recent', fsPreview: 'Preview',
      fsUploading: 'Uploading', fsDownloading: 'Downloading', fsResume: 'resumed', fsTooBig: 'File is over 100 MB',
      fsPreviewClose: 'Close preview', fsImage: 'Image preview',
      fsChmodPrompt: 'Mode (644, or u+x)', fsArchivePrompt: 'Archive name', fsExtractTo: 'Extract to', fsBinary: 'Binary file — not editable here',
      fsSelectedCount: 'selected', fsEditTitle: 'Edit file', fsBackupNote: 'A .bak backup is written before saving',
      files: 'Files', upload: 'Upload', newFolder: 'New folder', size: 'Size', modified: 'Modified', open: 'Open', download: 'Download', del: 'Delete', folderName: 'Folder name', confirmDel: 'Delete this path?',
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
.ops-logbox{width:100%;box-sizing:border-box;min-height:220px;max-height:58vh;overflow-y:auto;overflow-x:hidden;background:#0b0e11;border-radius:8px;padding:10px 12px;font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}
.ops-busy{text-align:center;padding:26px 18px}
.ops-spinner{width:26px;height:26px;margin:0 auto;border-radius:50%;border:3px solid var(--dsw-alias-border,#3a3f45);border-top-color:var(--dsw-alias-accent,#4c8dff);animation:ops-spin .8s linear infinite}
@keyframes ops-spin{to{transform:rotate(360deg)}}
.ops-log-fold{margin:2px 0 4px 10px;border:0;background:transparent;color:var(--dsw-alias-text-secondary,#9aa0a6);font-size:11px;cursor:pointer;padding:0}
.ops-log-fold:hover{color:var(--dsw-alias-accent,#4c8dff)}
.ops-log-frames{border-left:2px solid var(--dsw-alias-border,#3a3f45);margin:2px 0 6px 12px;padding-left:10px;opacity:.8}
.ops-log-err{color:#ff6b6b}
.ops-log-warn{color:#e5b650}
.ops-chart-tip{position:absolute;top:4px;background:var(--dsw-alias-surface,#1d2126);border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:8px;padding:6px 8px;pointer-events:none;z-index:5;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.35)}
.ops-dot.warn{background:var(--dsw-alias-warning,#e5b650)}
.ops-dot.bad{background:var(--dsw-alias-danger,#ff6b6b)}
.ops-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.ops-dash{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;max-width:100%}
.ops-dash-card{min-width:0;background:var(--dsw-alias-bg,#15181c);border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px;padding:10px 12px 6px}
.ops-stat-head{display:flex;align-items:baseline;gap:8px}
.ops-stat-head b{font-size:22px;font-weight:600;line-height:1.1}
.ops-stat-head span{font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-dash-card .ops-bar{margin-top:6px}
.ops-dash-chart{margin-top:6px;overflow:hidden}
.ops-dash-chart .ops-chart{height:92px;max-width:100%;display:block}
.ops-dash-chart .ops-chart-h{display:none}
.ops-dash-chart .ops-chart-wrap{border:0;background:transparent;padding:0}
.ops-dash-chart .ops-empty{display:none}
.ops-trends{display:flex;flex-direction:column;gap:2px;margin:8px 0 4px}
.ops-trend{display:flex;align-items:center;gap:8px;min-height:26px}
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
.ops-chip.ops-ok{color:var(--dsw-alias-success,#4ac97e);border-color:rgba(74,201,126,.45);background:rgba(74,201,126,.12);font-weight:600}
.ops-chip.ops-warn{color:var(--dsw-alias-warning,#e5b650);border-color:rgba(229,182,80,.45);background:rgba(229,182,80,.12);font-weight:600}
.ops-chip.ops-bad{color:var(--dsw-alias-danger,#ff6b6b);border-color:rgba(255,107,107,.45);background:rgba(255,107,107,.12);font-weight:600}
.ops-chart{width:100%;height:120px;display:block}
.ops-chart-wrap{border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px;background:var(--dsw-alias-bg,#15181c);padding:10px 12px}
.ops-chart-h{display:flex;justify-content:space-between;font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6);margin-bottom:4px}
.ops-empty{padding:14px;margin:0;font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
@media(max-width:1000px){.ops-grid2{grid-template-columns:1fr}}
.ops-list{max-height:320px;overflow:auto}
.ops-chat{display:flex;flex-direction:column;gap:10px;height:56vh;overflow:auto;padding:14px;border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px;background:var(--dsw-alias-bg,#15181c)}
.ops-msg{display:flex;flex-direction:column;gap:4px;max-width:82%}
.ops-msg.user{align-self:flex-end;align-items:flex-end}
.ops-msg.ai{align-self:flex-start;align-items:flex-start}
.ops-bubble{padding:9px 12px;border-radius:10px;font-size:13px;line-height:1.7;white-space:pre-wrap;word-break:break-word}
.ops-msg.user .ops-bubble{background:var(--dsw-alias-accent,#4c8dff);color:#fff}
.ops-msg.ai .ops-bubble{background:var(--dsw-alias-surface,#1d2126);border:1px solid var(--dsw-alias-border,#3a3f45)}
.ops-meta{display:flex;gap:8px;align-items:center;font-size:11px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-copy{border:0;background:transparent;color:var(--dsw-alias-text-secondary,#9aa0a6);font-size:11px;cursor:pointer;padding:0}
.ops-copy:hover{color:var(--dsw-alias-text-primary,#e6e6e6)}
.ops-progress{height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:6px}
.ops-progress i{display:block;height:100%;background:var(--dsw-alias-accent,#4c8dff);transition:width .2s}
.ops-dot.warn{background:#f0b232}
.ops-dot.unknown{background:#6b7280}
.ops-fm{display:flex;gap:12px;align-items:flex-start}
.ops-fm-tree{width:230px;flex:0 0 230px;border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px;max-height:64vh;overflow:auto;background:var(--dsw-alias-bg,#16191d)}
.ops-fm-tree-h{padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border,#3a3f45);font-size:12px;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-fm-tree-body{padding:6px 0}
.ops-fm-node{display:flex;align-items:center;gap:4px;padding:3px 8px;font-size:12.5px;cursor:pointer;white-space:nowrap}
.ops-fm-node:hover{background:rgba(255,255,255,.05)}
.ops-fm-node.on{background:rgba(76,141,255,.14);color:var(--dsw-alias-accent,#4c8dff)}
.ops-fm-caret{width:12px;display:inline-block;text-align:center;color:var(--dsw-alias-text-secondary,#9aa0a6)}
.ops-fm-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}
.ops-fm-tablewrap{max-height:62vh;overflow:auto;border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:10px}
.ops-fm-table{width:100%;border-collapse:collapse;font-size:12.5px}
.ops-fm-table th{position:sticky;top:0;background:var(--dsw-alias-surface,#1d2126);text-align:left;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border,#3a3f45);font-weight:500;color:var(--dsw-alias-text-secondary,#9aa0a6);white-space:nowrap}
.ops-fm-table td{padding:6px 10px;border-bottom:1px solid rgba(255,255,255,.05);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:320px}
.ops-fm-table tbody tr{cursor:default}
.ops-fm-table tbody tr:hover{background:rgba(255,255,255,.04)}
.ops-fm-table tbody tr.on{background:rgba(76,141,255,.14)}
.ops-modal-mask{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px}
.ops-modal{width:min(720px,100%);max-height:82vh;overflow:auto;background:var(--dsw-alias-bg,#16191d);border:1px solid var(--dsw-alias-border,#3a3f45);border-radius:12px;padding:18px 20px}
.ops-modal-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ops-modal-title{font-size:15px;font-weight:600}
.ops-modal-x{border:0;background:transparent;color:var(--dsw-alias-text-secondary,#9aa0a6);font-size:18px;cursor:pointer;line-height:1}
.ops-modal-row{display:flex;gap:10px;font-size:13px;line-height:1.7;padding:3px 0}
.ops-modal-row b{min-width:64px;color:var(--dsw-alias-text-secondary,#9aa0a6);font-weight:500}
.ops-details{display:grid;gap:4px;margin:0 0 10px;font-size:12px}
.ops-details>div{display:flex;gap:10px}
.ops-details dt{min-width:64px;color:var(--dsw-alias-text-secondary,#9aa0a6);margin:0}
.ops-details dd{margin:0;word-break:break-all}
.ops-btn-danger{background:var(--dsw-alias-danger,#ff6b6b);border-color:var(--dsw-alias-danger,#ff6b6b);color:#fff}
.ops-errbar{display:flex;align-items:flex-start;gap:10px;border:1px solid var(--dsw-alias-danger,#ff6b6b);background:rgba(255,107,107,.08);border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.6}
.ops-jobs{position:fixed;right:18px;bottom:18px;z-index:50;display:flex;flex-direction:column;gap:8px;width:min(360px,calc(100vw - 36px))}
.ops-jobs-item{border:1px solid var(--dsw-alias-border,#3a3f45);background:var(--dsw-alias-surface,#1d2126);border-radius:10px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.ops-jobs-item.failed{border-color:var(--dsw-alias-danger,#ff6b6b)}
.ops-spinner-sm{width:14px;height:14px;border-width:2px;margin:0;flex:none}
.ops-result-ok{color:#3fbf7f;font-weight:600}
.ops-result-bad{color:#ff6b6b;font-weight:600}
.ops-composer{display:flex;gap:8px;align-items:flex-end;padding:10px 14px;border-top:1px solid var(--dsw-alias-border,#3a3f45)}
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
        if (!response.ok) {
          const hint = body?.hint ? `（${body.hint}）` : ''
          throw new Error((body?.error || `HTTP ${response.status}`) + hint)
        }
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

    const PORT_PURPOSE = zh
      ? {
          22: '远程管理', 80: '网站', 443: '网站（加密）', 3306: '数据库 MySQL', 33060: '数据库 MySQL',
          6379: '缓存 Redis', 8888: '宝塔面板', 8080: 'Java 服务', 25: '邮件', 111: '系统服务',
          27017: '数据库 MongoDB', 5432: '数据库 PostgreSQL', 9200: '搜索 Elasticsearch',
        }
      : {
          22: 'Remote admin', 80: 'Web', 443: 'Web (TLS)', 3306: 'MySQL', 33060: 'MySQL',
          6379: 'Redis', 8888: 'BT panel', 8080: 'Java service', 25: 'Mail', 111: 'rpcbind',
          27017: 'MongoDB', 5432: 'PostgreSQL', 9200: 'Elasticsearch',
        }
    const SERVICE_NAME = zh
      ? {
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
      : {
          'nginx.service': 'Web (Nginx)',
          'mysqld.service': 'Database (MySQL)',
          'redis.service': 'Cache (Redis)',
          'sshd.service': 'SSH',
          'crond.service': 'Cron',
          'firewalld.service': 'Firewall',
          'docker.service': 'Docker',
          'scorepocket.service': 'App',
          'site_total.service': 'App',
        }
    const purposeOf = (row) => PORT_PURPOSE[row.port] || (row.process ? row.process : (zh ? L('未知', 'unknown') : 'unknown'))
    const serviceLabel = (name) => SERVICE_NAME[name] || String(name).replace(/\.service$/, '')

    /** Strip ANSI escapes so a PTY stream reads as plain text in a <pre>. */
    function stripAnsi(text) {
      return String(text ?? '')
        .replace(/\x1b\][^\x07]*\x07/g, '')
        .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
        .replace(/\x1b[()][A-Za-z0-9]/g, '')
        .replace(/\r(?!\n)/g, '')
    }

    function downsample(values, limit = 180) {
      if (values.length <= limit) return values
      const step = Math.ceil(values.length / limit)
      const out = []
      for (let i = 0; i < values.length; i += step) out.push(values[i])
      return out
    }

    function Chart({ rows, series, title, unit = '%', max = 100, thresholds = [], showTime = true }) {
      const [hover, setHover] = React.useState(null)
      const W = 560, H = 170
      const LEFT = 34, RIGHT = 8, TOP = 8, BOTTOM = 22
      const innerW = W - LEFT - RIGHT
      const innerH = H - TOP - BOTTOM

      // A sample can legitimately miss a field (probe failed); treating it as a
      // number turns Math.max() into NaN and the whole line disappears.
      const asNumber = (value) => {
        const number = Number(value)
        return Number.isFinite(number) ? number : null
      }
      const prepared = (series || []).map(item => ({
        ...item,
        points: downsample(rows.map(row => asNumber(row[item.field]))).map((value, index) => ({ value, index })),
      })).filter(item => item.points.some(point => point.value !== null))

      if (prepared.length === 0) {
        return h('div', { className: 'ops-chart-wrap' },
          h('div', { className: 'ops-chart-h' }, h('span', null, title), h('span', null, '—')),
          h('p', { className: 'ops-empty' }, T.noData))
      }

      const flat = prepared.flatMap(item => item.points.map(point => point.value)).filter(value => typeof value === 'number')
      const peak = flat.length ? Math.max(...flat, 1) : 1
      const niceCeil = (value) => {
        if (value <= 1) return 1
        const magnitude = Math.pow(10, Math.floor(Math.log10(value)))
        const normalised = value / magnitude
        const step = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10
        return step * magnitude
      }
      const top = Math.max(1, max ? Math.max(max, peak) : niceCeil(peak))
      const n = Math.max(...prepared.map(item => item.points.length))
      const xOf = (index) => LEFT + (n > 1 ? (innerW * index) / (n - 1) : innerW / 2)
      const yOf = (value) => (typeof value === 'number' && Number.isFinite(value))
        ? TOP + innerH * (1 - Math.min(1, Math.max(0, value / top)))
        : null

      const legend = prepared.map(item => {
        const last = [...item.points].reverse().find(point => typeof point.value === 'number')
        return `${item.label || item.field} ${last ? last.value.toFixed(1) : '—'}${unit}`
      }).join(' · ')

      const gridValues = [0, 0.25, 0.5, 0.75, 1].map(ratio => Math.round(top * ratio * 10) / 10)
      const firstTs = rows[0]?.ts
      const lastTs = rows[rows.length - 1]?.ts
      const timeLabel = (ts) => {
        if (!ts) return ''
        const date = new Date(ts)
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
      }

      const onMove = (event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
        const width = W - LEFT - RIGHT
        const x = ratio * W - LEFT
        const index = n > 1 ? Math.round((x / width) * (n - 1)) : 0
        setHover(Math.min(n - 1, Math.max(0, index)))
      }

      const hoverValues = hover === null ? [] : prepared.map(item => ({
        label: item.label || item.field,
        color: item.color,
        value: item.points[Math.min(hover, item.points.length - 1)]?.value,
      }))
      const hoverTs = rows[Math.min(rows.length - 1, hover ?? 0)]?.ts

      return h('div', { className: 'ops-chart-wrap' },
        h('div', { className: 'ops-chart-h' }, h('span', null, title), h('span', null, legend)),
        h('div', { style: { position: 'relative' } },
          h('svg', {
            className: 'ops-chart',
            viewBox: `0 0 ${W} ${H}`,
            preserveAspectRatio: 'none',
            onMouseMove: onMove,
            onMouseLeave: () => setHover(null),
          },
            ...gridValues.map((value) => h('g', { key: 'g' + value },
              h('line', {
                x1: LEFT, y1: yOf(value), x2: W - RIGHT, y2: yOf(value),
                stroke: 'var(--dsw-alias-border,#3a3f45)', strokeWidth: 1, strokeOpacity: value === 0 ? 1 : 0.35,
                vectorEffect: 'non-scaling-stroke',
              }),
              h('text', { x: 2, y: yOf(value) + 3, fill: 'var(--dsw-alias-text-secondary,#9aa0a6)', fontSize: 9 }, String(value)))),
            ...(thresholds || []).map((line, i) => h('line', {
              key: 't' + i,
              x1: LEFT, y1: yOf(line.value), x2: W - RIGHT, y2: yOf(line.value),
              stroke: line.color || 'var(--dsw-alias-warning,#e5b650)',
              strokeWidth: 1, strokeDasharray: '4 4', strokeOpacity: 0.7, vectorEffect: 'non-scaling-stroke',
            })),
            showTime && firstTs ? h('text', { x: LEFT, y: H - 6, fill: 'var(--dsw-alias-text-secondary,#9aa0a6)', fontSize: 9 }, timeLabel(firstTs)) : null,
            showTime && lastTs ? h('text', { x: W - RIGHT, y: H - 6, textAnchor: 'end', fill: 'var(--dsw-alias-text-secondary,#9aa0a6)', fontSize: 9 }, timeLabel(lastTs)) : null,
            ...prepared.flatMap(item => {
              // 缺失点把线断开，而不是让整条 polyline 失效
              const segments = []
              let current = []
              for (const point of item.points) {
                if (typeof point.value === 'number') current.push(point)
                else if (current.length) { segments.push(current); current = [] }
              }
              if (current.length) segments.push(current)
              return segments.map((segment, index) => {
                const coords = segment.map(point => `${xOf(point.index).toFixed(1)},${yOf(point.value).toFixed(1)}`).join(' ')
                const area = `M ${xOf(segment[0].index).toFixed(1)},${TOP + innerH} L ${segment.map(point => `${xOf(point.index).toFixed(1)},${yOf(point.value).toFixed(1)}`).join(' L ')} L ${xOf(segment[segment.length - 1].index).toFixed(1)},${TOP + innerH} Z`
                return h('g', { key: item.field + ':' + index },
                  h('path', { d: area, fill: item.color, fillOpacity: 0.12, stroke: 'none' }),
                  h('polyline', { points: coords, fill: 'none', stroke: item.color, strokeWidth: 1.8, strokeLinejoin: 'round', strokeLinecap: 'round' }))
              })
            }),
            hover === null ? null : h('line', {
              x1: xOf(hover), y1: TOP, x2: xOf(hover), y2: TOP + innerH,
              stroke: 'var(--dsw-alias-text-secondary,#9aa0a6)', strokeWidth: 1, strokeDasharray: '3 3',
            }),
            hover === null ? null : prepared.map(item => {
              const point = item.points[Math.min(hover, item.points.length - 1)]
              if (!point || typeof point.value !== 'number') return null
              return h('circle', { key: 'c' + item.field, cx: xOf(Math.min(hover, item.points.length - 1)), cy: yOf(point.value), r: 2.5, fill: item.color })
            }).filter(Boolean)),
          hover === null ? null : h('div', {
            className: 'ops-chart-tip',
            style: {
              left: `${(xOf(hover) / W) * 100}%`,
              transform: (xOf(hover) / W) > 0.6 ? 'translateX(-100%)' : 'none',
            },
          },
            h('div', { className: 'ops-dim', style: { fontSize: '11px', marginBottom: '2px' } }, timeLabel(hoverTs)),
            ...hoverValues.map(item => h('div', { key: item.label, style: { fontSize: '12px' } },
              h('span', { style: { color: item.color } }, '● '),
              `${item.label} ${typeof item.value === 'number' ? item.value.toFixed(1) : '—'}${unit}`)))))
    }

    /** Byte-rate per second between consecutive samples, in KB/s. */
    function rates(rows, field) {
      return rows.map((row, index) => {
        if (index === 0) return null
        const prev = rows[index - 1]
        if (typeof row[field] !== 'number' || typeof prev[field] !== 'number') return null
        const dt = (row.ts - prev.ts) / 1000
        if (!(dt > 0)) return null
        return Math.max(0, Math.round(((row[field] - prev[field]) / dt / 1024) * 10) / 10)
      }).map((value, index) => ({ ts: rows[index].ts, value })).map(item => item.value)
    }

    function Spark({ rows, field, fluid = false }) {
      const pts = rows.map(r => r[field]).filter(v => typeof v === 'number')
      if (pts.length < 2) return h('span', { className: 'ops-dim' }, '—')
      const W = 120, H = 26, P = 2
      const step = (W - P * 2) / (pts.length - 1)
      const d = pts.map((v, i) => `${(P + i * step).toFixed(1)},${(H - P - (H - P * 2) * (v / 100)).toFixed(1)}`).join(' ')
      const last = pts[pts.length - 1]
      const color = last >= 90 ? 'var(--dsw-alias-danger,#ff6b6b)' : last >= 75 ? 'var(--dsw-alias-warning,#e5b650)' : 'var(--dsw-alias-accent,#4c8dff)'
      return h('svg', {
        viewBox: `0 0 ${W} ${H}`,
        width: fluid ? '100%' : W,
        height: H,
        preserveAspectRatio: fluid ? 'none' : 'xMidYMid meet',
        'aria-hidden': true,
      },
        h('polyline', { points: d, fill: 'none', stroke: color, strokeWidth: 1.6 }))
    }

    /** 简单模式里把「（退出码 2）」这类技术尾巴去掉。 */
    const plainCheckDetail = (detail) => {
      const text = String(detail || '')
        .replace(/[（(]\s*退出码\s*\d+\s*[）)]/g, '')
        .replace(/[（(]\s*exit(?:\s+code)?\s*\d+\s*[）)]/gi, '')
        .trim()
      return text || L('检查不通过', 'Check failed')
    }

    const sizeOfMb = (mb) => {
      const n = Number(mb)
      if (!Number.isFinite(n) || n <= 0) return ''
      if (n < 1) return `${Math.max(1, Math.round(n * 1024))} KB`
      return n >= 1024 ? `${(n / 1024).toFixed(1)} GB` : `${Math.round(n)} MB`
    }

    const rateText = (kbps) => {
      const n = Number(kbps)
      if (!Number.isFinite(n)) return ''
      return n >= 1024 ? `${(n / 1024).toFixed(1)} MB/s` : `${n.toFixed(1)} KB/s`
    }

    const sizeText = (bytes, dir) => {
      if (dir) return '—'
      const n = Number(bytes) || 0
      if (n < 1024) return `${n} B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
      if (n < 1024 * 1024 * 1024) return `${(n / 1048576).toFixed(1)} MB`
      return `${(n / 1073741824).toFixed(1)} GB`
    }

    /** 清理预览的筛选：关键词、来源、早于 N 天、最小体积（MB）。 */
    const filterCleanFiles = (files, filter = {}, now = Date.now()) => {
      const q = String(filter.q || '').trim().toLowerCase()
      const source = String(filter.source || '')
      const minDays = Number(filter.age) || 0
      const minMb = Number(filter.size) || 0
      return (files || []).filter(file => {
        if (q && !String(file.path || '').toLowerCase().includes(q)) return false
        if (source && String(file.source || '') !== source) return false
        if (minDays) {
          const at = Date.parse(file.at || '')
          if (Number.isFinite(at) && now - at < minDays * 86_400_000) return false
        }
        if (minMb && (Number(file.sizeMb) || 0) < minMb) return false
        return true
      })
    }

    const statusChip = (tone, text) => h('span', { className: `ops-chip ops-${tone}`, style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } },
      h('i', { className: `ops-dot ${tone}` }),
      h('span', null, text))

    const viewHint = (text) => h('p', { className: 'ops-sub', style: { margin: 0, fontSize: '12.5px' } }, text)

    const hostPicker = (hosts, value, onChange) => h('div', { className: 'ops-chips' },
      hosts.map(host => h('button', {
        key: host.name,
        className: `ops-tab${(value || hosts[0]?.name) === host.name ? ' on' : ''}`,
        onClick: () => onChange(host.name),
      }, host.name)))

    /** 监控：CPU/内存/磁盘/网络/IO 曲线；自己加载采样，不牵动其它 tab。 */
    /** 诊断卡片：概览页和主机详情页共用。 */
    function renderDiagCard({ diag, askAi, setDiag, setNotice, cleanupHost, doAction, setTab, setCHost }) {
      return diag ? h('div', { className: 'ops-card' },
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
                const text = `用运维工具排查一下 ${diag.host}：${diag.question || L('有什么问题？', 'What is the issue?')}`
                void navigator.clipboard?.writeText(text).then(() => {
                  setNotice(L('已复制，粘贴到对话框让 AI 深入分析', 'Copied — paste it into the chat for the AI to dig in'))
                  setTimeout(() => setNotice(''), 3000)
                }).catch(() => {})
              },
            }, L('复制到对话', 'Copy to chat')),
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
    }

    /** 只有这类 unit 值得推荐给普通用户；dbus/getty/gssproxy 等系统服务不提示。 */
    const BUSINESS_SERVICE = /(nginx|apache|httpd|mysql|mariadb|postgres|redis|mongo|elasticsearch|php|java|tomcat|node|pm2|gunicorn|uwsgi|docker|containerd|supervisor|frp|traefik|caddy|haproxy|kafka|rabbit|memcached|minio|baota)/i
    const BUSINESS_PORTS = new Set([80, 443, 3000, 3306, 5432, 6379, 8000, 8080, 8443, 9000, 9200, 27017])
    /** 操作系统自带的服务：默认不推荐、不打扰用户。其余 unit 视为业务程序。 */
    const SYSTEM_UNIT = /^(dbus|dbus-|getty|gssproxy|chronyd|cloudmonitor|aegis|aliyun|atd|crond|cron|firewalld|sshd|systemd|polkit|udisks|accounts-daemon|networkmanager|wpa_supplicant|rpc|rpcbind|irqbalance|rsyslog|auditd|tuned|kdump|kmod|bluetooth|avahi|cups|modemmanager|thermald|upower|multipathd|lvm2|dracut|nscd|sssd|oddjob|certmonger|abrt|packagekit|serial-getty|console-getty|user@|postfix|nfs|iscsid|iscsi|target|kubelet|bt-|baota|bt_tool)/i

    function isBusinessService(name) {
      const unit = String(name || '').toLowerCase().replace(/\.service$/, '')
      if (!unit) return false
      if (BUSINESS_SERVICE.test(unit)) return true
      return !SYSTEM_UNIT.test(unit)
    }

    function MonitorTab({ hosts, detailHost, detailTab, loadingMap, markLoading, setError }) {
      const [mHost, setMHost] = React.useState('')
      const [mHours, setMHours] = React.useState(6)
      const [samples, setSamples] = React.useState([])

      // Monitor samples.
      React.useEffect(() => {
        if (!detailHost || detailTab !== 'monitor') return
        const host = detailHost || mHost || hosts[0]?.name
        if (!host) return
        void (async () => {
          markLoading('samples', true)
          try {
            const data = await api(`metrics?host=${encodeURIComponent(host)}&hours=${mHours}`)
            setSamples(data.samples || [])
          } catch (e) { setError(String(e.message || e)) }
          finally { markLoading('samples', false) }
        })()
      }, [detailHost, detailTab, mHost, mHours, hosts])

      const lastSample = samples[samples.length - 1] || null
      const rx = rates(samples, 'rx')
      const tx = rates(samples, 'tx')
      const ioR = rates(samples, 'ioRead')
      const ioW = rates(samples, 'ioWrite')
      const enriched = samples.map((row, index) => ({
        ...row,
        rxRate: rx[index], txRate: tx[index], ioReadRate: ioR[index], ioWriteRate: ioW[index],
      }))
      const uptimeText = lastSample?.uptimeSec
        ? (zh ? `${Math.floor(lastSample.uptimeSec / 86400)} 天 ${Math.floor((lastSample.uptimeSec % 86400) / 3600)} 小时` : `${Math.floor(lastSample.uptimeSec / 86400)}d ${Math.floor((lastSample.uptimeSec % 86400) / 3600)}h`)
        : '—'

      const trend = (field) => {
        const values = enriched.map(row => row[field]).filter(value => typeof value === 'number')
        if (values.length < 4) return null
        const half = Math.floor(values.length / 2)
        const before = values.slice(0, half).reduce((sum, value) => sum + value, 0) / Math.max(1, half)
        const after = values.slice(half).reduce((sum, value) => sum + value, 0) / Math.max(1, values.length - half)
        const delta = after - before
        if (Math.abs(delta) < 1) return { text: L('持平', 'flat'), className: 'ops-dim' }
        return { text: `${delta > 0 ? '↑' : '↓'}${Math.abs(delta).toFixed(1)}`, className: delta > 0 ? 'ops-warn' : 'ops-ok' }
      }

      const trendValue = (field, unitText = '%') => {
        const info = trend(field)
        return info ? h('em', { className: info.className, style: { fontSize: '11px', fontStyle: 'normal', marginLeft: '6px' } }, info.text) : null
      }

      const lastAt = lastSample?.ts ? fmt(new Date(lastSample.ts).toISOString()) : '—'

      const monitorSummary = h('div', null,
        h('div', { className: 'ops-cards' },
          h('div', { className: 'ops-num' }, h('b', null, `${pct(lastSample?.cpu)}${''}`), h('span', { title: T.tipLoad }, T.cpu, trendValue('cpu'))),
          h('div', { className: 'ops-num' }, h('b', null, pct(lastSample?.mem)), h('span', null, T.mem, trendValue('mem'))),
          h('div', { className: 'ops-num' }, h('b', null, pct(lastSample?.disk)), h('span', null, T.disk, trendValue('disk'))),
          h('div', { className: 'ops-num' }, h('b', null, lastSample?.load1 !== null && lastSample?.load1 !== undefined ? String(lastSample.load1) : '—'), h('span', { title: T.tipLoad }, L('负载（1 分钟）', 'Load (1 min)'), trendValue('load1', '')))),
        h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
          h('span', { className: 'ops-dim' }, (zh ? `负载 ${lastSample?.load1 ?? '—'} / ${lastSample?.load5 ?? '—'} / ${lastSample?.load15 ?? '—'}` : `load ${lastSample?.load1 ?? '—'} / ${lastSample?.load5 ?? '—'} / ${lastSample?.load15 ?? '—'}`)),
          h('span', { className: 'ops-dim' }, (zh ? `进程 ${lastSample?.procs ?? '—'}` : `procs ${lastSample?.procs ?? '—'}`)),
          h('span', { className: 'ops-dim', title: T.tipTcp }, `TCP ${lastSample?.tcp ?? '—'}`),
          h('span', { className: 'ops-dim', title: T.tipSwap }, `Swap ${lastSample?.swap ?? '—'}%`),
          h('span', { className: 'ops-dim' }, (zh ? `已运行 ${uptimeText}` : `up ${uptimeText}`)),
          h('span', { className: 'ops-chip' }, (zh ? `最近采样 ${lastAt}` : `last sample ${lastAt}`))))


      const monitorView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintMonitor),
        loadingMap.samples && samples.length === 0 ? h('p', { className: 'ops-empty' }, T.loadingList) : null,
        h('div', { className: 'ops-chips' },
          detailHost ? null : hostPicker(hosts, mHost, setMHost),
          h('span', { className: 'ops-chip' }, T.hours),
          [[1, T.h1], [6, T.h6], [24, T.h24], [72, T.d3]].map(([hours, label]) =>
            h('button', { key: hours, className: `ops-tab${mHours === hours ? ' on' : ''}`, onClick: () => setMHours(hours) }, label))),
        monitorSummary,
        h('div', { className: 'ops-grid2' },
          h(Chart, { rows: enriched, title: T.cpu + ' %', max: 100, thresholds: [{ value: 80 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }],
            series: [{ field: 'cpu', label: T.cpu, color: 'var(--dsw-alias-accent,#4c8dff)' }] }),
          h(Chart, { rows: enriched, title: L('内存 / Swap %', 'Memory / Swap %'), max: 100, thresholds: [{ value: 80 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }],
            series: [
              { field: 'mem', label: T.mem, color: 'var(--dsw-alias-accent,#4c8dff)' },
              { field: 'swap', label: 'Swap', color: 'var(--dsw-alias-warning,#e5b650)' },
            ] }),
          h(Chart, { rows: enriched, title: T.disk + ' %', max: 100, thresholds: [{ value: 75 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }],
            series: [{ field: 'disk', label: T.disk, color: 'var(--dsw-alias-accent,#4c8dff)' }] }),
          h(Chart, { rows: enriched, title: L('网络 KB/s', 'Network KB/s'), unit: ' KB/s', series: [
            { field: 'rxRate', label: L('入', 'in'), color: 'var(--dsw-alias-success,#4ac97e)' },
            { field: 'txRate', label: L('出', 'out'), color: 'var(--dsw-alias-warning,#e5b650)' },
          ] })),
        h('div', { className: 'ops-grid2' },
          h(Chart, { rows: enriched, title: L('磁盘读写 KB/s', 'Disk I/O KB/s'), unit: ' KB/s', series: [
            { field: 'ioReadRate', label: L('读', 'read'), color: 'var(--dsw-alias-accent,#4c8dff)' },
            { field: 'ioWriteRate', label: L('写', 'write'), color: 'var(--dsw-alias-danger,#ff6b6b)' },
          ] }),
          h(Chart, { rows: enriched, title: L('进程数', 'Processes'), unit: '', series: [{ field: 'procs', label: L('进程', 'process'), color: 'var(--dsw-alias-accent,#4c8dff)' }] })))

      return monitorView
    }

    /** 备份：自己的状态和后台任务刷新，不再占 Panel 的 state。 */
    function BackupsTab({ host, confirmDialog, trackJob, setError, refreshTick }) {
      const [backups, setBackups] = React.useState([])
      const [backupForm, setBackupForm] = React.useState({ type: 'mysql', database: '', user: 'root', password: '', path: '/etc/nginx', dir: '/home/backup', keep: 7 })
      const [opBusy, setOpBusy] = React.useState('')
      const [opOut, setOpOut] = React.useState('')

      React.useEffect(() => {
        if (host) void loadBackups(host)
      }, [host, refreshTick])

      const loadBackups = async (host) => {
        if (!host) return
        try { const data = await api(`backups?host=${encodeURIComponent(host)}`, {}, 30_000); setBackups(data.backups || []) }
        catch { setBackups([]) }
      }

      const doBackup = async () => {
        setOpBusy('backup')
        setOpOut('')
        try {
          const payload = { host: host, ...backupForm, keep: Number(backupForm.keep) || 7 }
          const data = await api('backups', { method: 'POST', body: JSON.stringify(payload) }, 30_000)
          if (data?.job) {
            trackJob(data.job)
            setOpOut(L('备份已在后台开始，可继续操作；完成后右下角会提示。', 'Backup started in the background; you will be notified when it finishes.'))
          } else {
            setOpOut(data.ok ? `备份完成：${data.file}（${(data.size / 1024).toFixed(0)} KB）` : `备份失败：${data.error}`)
            await loadBackups(host)
          }
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const restoreBackupNow = async (id) => {
        const record = (backups || []).find(item => item.id === id)
        const details = record ? [
          { k: L('目标', 'Target'), v: record.type === 'mysql' ? `数据库 ${record.target}` : record.target },
          { k: L('备份时间', 'Backed up at'), v: fmt(record.at) },
          { k: L('大小', 'Size'), v: record.size ? `${(record.size / 1048576).toFixed(1)} MB` : L('未知', 'unknown') },
          { k: L('文件', 'File'), v: record.file },
        ] : [{ k: L('备份', 'Backups'), v: id }]
        const answer = await confirmDialog({
          title: T.backupRestore,
          message: `${T.restoreWarn} 恢复前会自动保存一份 pre-restore 快照。`,
          details,
          okText: T.backupRestore,
          danger: true,
          ...(record && record.type === 'mysql' ? { prompt: L('MySQL 密码（没密码留空）', 'MySQL password (leave blank if none)'), secret: true } : {}),
        })
        if (!answer && answer !== '') return
        setOpBusy('restore:' + id)
        try {
          const body = { host: host, action: 'restore', id }
          if (record && record.type === 'mysql') { body.password = String(answer); body.user = record.user || '' }
          const data = await api('backups', { method: 'POST', body: JSON.stringify(body) }, 30_000)
          if (data?.job) { trackJob(data.job); setOpOut(L('恢复已在后台开始，可继续操作', 'Restore started in the background; you can keep working.')) }
          else setOpOut(data.ok ? L('恢复完成', 'Restore finished') : `恢复失败：${data.output}`)
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const removeBackupNow = async (id) => {
        const ok = await confirmDialog({ title: T.backupRemove, message: L('删除这条备份？备份文件会从服务器上移除。', 'Delete this backup? The file is removed from the server.'), details: [{ k: L('备份', 'Backups'), v: id }], danger: true })
        if (!ok) return
        try {
          const data = await api('backups', { method: 'POST', body: JSON.stringify({ host: host, action: 'remove', id }) }, 60_000)
          setBackups(data.backups || [])
        } catch (e) { setError(String(e.message || e)) }
      }

      const backupView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintBackups),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.backups), h('span', { className: 'ops-dim' }, host)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              ...(T.monTypes ? [] : []),
              h('button', { className: `ops-tab${backupForm.type === 'mysql' ? ' on' : ''}`, onClick: () => setBackupForm({ ...backupForm, type: 'mysql' }) }, T.backupDb),
              h('button', { className: `ops-tab${backupForm.type === 'dir' ? ' on' : ''}`, onClick: () => setBackupForm({ ...backupForm, type: 'dir' }) }, T.backupDirKind)),
            h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              backupForm.type === 'mysql'
                ? [
                    h('input', { key: 'db', className: 'ops-input', style: { flex: '1 1 150px' }, value: backupForm.database, placeholder: L('数据库名（留空=全部）', 'Database (blank = all)'), onChange: e => setBackupForm({ ...backupForm, database: e.target.value }) }),
                    h('input', { key: 'user', className: 'ops-input', style: { width: '110px' }, value: backupForm.user, placeholder: L('MySQL 用户', 'MySQL user'), onChange: e => setBackupForm({ ...backupForm, user: e.target.value }) }),
                    h('input', { key: 'pwd', className: 'ops-input', type: 'password', style: { width: '140px' }, value: backupForm.password, placeholder: L('密码（可空）', 'Password (optional)'), onChange: e => setBackupForm({ ...backupForm, password: e.target.value }) }),
                  ]
                : h('input', { className: 'ops-input', style: { flex: '1 1 260px' }, value: backupForm.path, placeholder: L('/www/wwwroot 或 /etc/nginx', '/www/wwwroot or /etc/nginx'), onChange: e => setBackupForm({ ...backupForm, path: e.target.value }) }),
              h('input', { className: 'ops-input', style: { width: '160px' }, value: backupForm.dir, placeholder: '/home/backup', onChange: e => setBackupForm({ ...backupForm, dir: e.target.value }) }),
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' }, title: T.tipKeep }, T.backupKeep,
                h('input', { className: 'ops-input', type: 'number', min: 1, max: 90, style: { width: '70px' }, value: backupForm.keep, onChange: e => setBackupForm({ ...backupForm, keep: Number(e.target.value) }) })),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: opBusy === 'backup', onClick: () => { void doBackup() } }, opBusy === 'backup' ? T.reading : T.backupNow)),
            opOut ? h('pre', { className: 'ops-pre', style: { maxHeight: '160px', marginTop: '8px' } }, opOut) : null)),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.backupList)),
          h('div', { className: 'ops-card-b' },
            backups.length === 0
              ? h('p', { className: 'ops-empty' }, T.backupEmpty)
              : h('div', null, ...backups.map(item => h('div', { key: item.id, className: 'ops-row', style: { gridTemplateColumns: '1fr 1fr auto' } },
                  h('span', { className: 'ops-mono', style: { fontSize: '12px' } }, item.file),
                  h('span', { className: 'ops-dim' }, `${(item.size / 1024).toFixed(0)} KB · ${fmt(item.at)}${item.ok ? '' : L(' · 失败', ' · failed')}${item.removed ? L(' · 已清理', ' · cleaned') : ''}`),
                  h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-sm', disabled: !item.ok || opBusy === 'restore:' + item.id, onClick: () => { void restoreBackupNow(item.id) } }, T.backupRestore),
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeBackupNow(item.id) } }, T.backupRemove))))))))


      return backupView
    }

    /** 计划任务：自己加载 crontab，自己的输入状态。 */
    function CronTab({ host, setError, loadingMap, markLoading, refreshTick }) {
      const [cronJobs, setCronJobs] = React.useState([])
      const [cronForm, setCronForm] = React.useState({ frequency: 'daily', hour: '3', minute: '0', command: '' })
      const [opBusy, setOpBusy] = React.useState('')

      React.useEffect(() => {
        if (host) void loadCron(host)
      }, [host, refreshTick])

      const loadCron = async (host) => {
        if (!host) return
        markLoading('cron', true)
        try { const data = await api(`cron?host=${encodeURIComponent(host)}`, {}, 30_000); setCronJobs(data.jobs || []) }
        catch { setCronJobs([]) }
        finally { markLoading('cron', false) }
      }

      const addCronJob = async () => {
        if (!cronForm.command.trim()) return
        setOpBusy('cron')
        try {
          const schedule = cronForm.frequency === 'hourly'
            ? { minute: cronForm.minute, hour: '*' }
            : cronForm.frequency === 'weekly'
              ? { minute: cronForm.minute, hour: cronForm.hour, weekday: '1' }
              : { minute: cronForm.minute, hour: cronForm.hour }
          await api('cron', { method: 'POST', body: JSON.stringify({ host: host, command: cronForm.command, ...schedule }) }, 60_000)
          setCronForm({ ...cronForm, command: '' })
          await loadCron(host)
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const removeCronJob = async (index) => {
        setOpBusy('cron')
        try {
          await api('cron', { method: 'POST', body: JSON.stringify({ host: host, action: 'remove', index }) }, 60_000)
          await loadCron(host)
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const cronView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintCron),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.cron), h('span', { className: 'ops-dim' }, host)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('select', { className: 'ops-input', style: { width: '110px' }, value: cronForm.frequency, onChange: e => setCronForm({ ...cronForm, frequency: e.target.value }) },
                h('option', { value: 'daily' }, T.cronDaily),
                h('option', { value: 'hourly' }, T.cronHourly),
                h('option', { value: 'weekly' }, T.cronWeekly)),
              cronForm.frequency === 'hourly' ? null : h('label', { className: 'ops-sub', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, T.cronAt,
                h('input', { className: 'ops-input', style: { width: '60px' }, value: cronForm.hour, onChange: e => setCronForm({ ...cronForm, hour: e.target.value }) })),
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, ':',
                h('input', { className: 'ops-input', style: { width: '60px' }, value: cronForm.minute, onChange: e => setCronForm({ ...cronForm, minute: e.target.value }) })),
              h('input', { className: 'ops-input', style: { flex: '1 1 260px' }, value: cronForm.command, placeholder: T.cronCmd, onChange: e => setCronForm({ ...cronForm, command: e.target.value }) }),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: opBusy === 'cron', onClick: () => { void addCronJob() } }, T.cronAdd))),
          h('div', { className: 'ops-card-b' },
            loadingMap.cron && cronJobs.length === 0
              ? h('p', { className: 'ops-empty' }, T.loadingList)
              : cronJobs.length === 0
              ? h('p', { className: 'ops-empty' }, T.cronEmpty)
              : h('div', null, ...cronJobs.map(job => h('div', { key: `${job.index}-${job.raw}`, className: 'ops-row', style: { gridTemplateColumns: '140px 1fr auto' } },
                  h('span', { className: 'ops-mono', style: { fontSize: '12px' } }, job.schedule),
                  h('span', { className: 'ops-mono', style: { fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis' } }, job.command),
                  h('span', { style: { display: 'flex', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeCronJob(job.index) } }, T.cronRemove))))))))


      return cronView
    }

    /** 一键发布：自己的任务列表与输出，发布在后台跑。 */
    function DeployTab({ host, trackJob, setError, loadingMap, refreshTick }) {
      const [deployJobs, setDeployJobs] = React.useState([])
      const [deployForm, setDeployForm] = React.useState({ name: L('发布', 'Deploy'), dir: '', repo: '', branch: 'origin/main', build: '', restart: '', health: '' })
      const [opBusy, setOpBusy] = React.useState('')
      const [opOut, setOpOut] = React.useState('')

      React.useEffect(() => {
        if (host) void loadDeploys(host)
      }, [host, refreshTick])

      const loadDeploys = async (host) => {
        if (!host) return
        try { const data = await api(`deploy?host=${encodeURIComponent(host)}`, {}, 30_000); setDeployJobs(data.jobs || []) }
        catch { setDeployJobs([]) }
      }

      const saveDeployJob = async () => {
        setOpBusy('deploy-save')
        try {
          const data = await api('deploy', { method: 'POST', body: JSON.stringify({ host: host, action: 'save', ...deployForm }) }, 60_000)
          setDeployJobs(data.jobs || [])
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const runDeployJob = async (id) => {
        setOpBusy('deploy:' + id)
        setOpOut('')
        try {
          const data = await api('deploy', { method: 'POST', body: JSON.stringify({ host: host, action: 'run', id }) }, 30_000)
          if (data?.job) {
            trackJob(data.job)
            setOpOut(L('发布已在后台开始，可继续操作；完成后右下角会提示。', 'Deploy started in the background; you will be notified when it finishes.'))
          } else {
            setOpOut((data.ok ? '发布成功' : `发布失败：${data.error || ''}${data.rolledBack ? L('（已回滚）', ' (rolled back)') : ''}`)
              + '\n' + (data.steps || []).map(step => `[${step.ok ? '✓' : '✗'}] ${step.label}\n${step.output}`).join('\n\n'))
          }
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const deployView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintDeploy),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.deployNew)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('input', { className: 'ops-input', style: { width: '140px' }, value: deployForm.name, placeholder: L('名称', 'Name'), onChange: e => setDeployForm({ ...deployForm, name: e.target.value }) }),
              h('input', { className: 'ops-input', style: { flex: '1 1 220px' }, value: deployForm.dir, placeholder: T.deployDir, onChange: e => setDeployForm({ ...deployForm, dir: e.target.value }) })),
            h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              h('input', { className: 'ops-input', style: { flex: '1 1 220px' }, value: deployForm.repo, placeholder: T.deployRepo, onChange: e => setDeployForm({ ...deployForm, repo: e.target.value }) }),
              h('input', { className: 'ops-input', style: { width: '140px' }, value: deployForm.branch, placeholder: T.deployBranch, onChange: e => setDeployForm({ ...deployForm, branch: e.target.value }) })),
            h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              h('input', { className: 'ops-input', style: { flex: '1 1 200px' }, value: deployForm.build, placeholder: T.deployBuild, onChange: e => setDeployForm({ ...deployForm, build: e.target.value }) }),
              h('input', { className: 'ops-input', style: { flex: '1 1 200px' }, value: deployForm.restart, placeholder: T.deployRestart, onChange: e => setDeployForm({ ...deployForm, restart: e.target.value }) })),
            h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              h('input', { className: 'ops-input', style: { flex: '1 1 260px' }, value: deployForm.health, placeholder: T.deployHealth, onChange: e => setDeployForm({ ...deployForm, health: e.target.value }) }),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: opBusy === 'deploy-save', onClick: () => { void saveDeployJob() } }, T.deploySave)))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.deploy)),
          h('div', { className: 'ops-card-b' },
            deployJobs.length === 0
              ? h('div', null,
                  h('p', { className: 'ops-empty' }, T.deployEmpty),
                  h('p', { className: 'ops-sub', style: { margin: 0, fontSize: '12px' } }, T.deployExample))
              : h('div', null, ...deployJobs.map(job => h('div', { key: job.id, className: 'ops-row', style: { gridTemplateColumns: '1fr 1.2fr auto' } },
                  h('span', { className: 'ops-name' }, job.name || job.dir),
                  h('span', { className: 'ops-dim' }, `${job.dir}${job.health ? ' · ' + job.health : ''}`),
                  h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: opBusy === 'deploy:' + job.id, onClick: () => { void runDeployJob(job.id) } }, opBusy === 'deploy:' + job.id ? T.reading : T.deployRun),
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void api('deploy', { method: 'POST', body: JSON.stringify({ host: host, action: 'remove', id: job.id }) }).then(d => setDeployJobs(d.jobs || [])) } }, T.deployRemove))))),
            opOut ? h('pre', { className: 'ops-pre', style: { maxHeight: '260px', marginTop: '8px' } }, opOut) : null)))


      return deployView
    }

    /** 文件管理：浏览/上传/下载/编辑/压缩，状态全部自带。 */
    const CHUNK_BYTES = 4 * 1024 * 1024

    /** 分片下载到本地（文件页与备份下载共用）。 */
    async function downloadFileTo({ host, path, name, setBusy, setProgress, setError }) {
        setBusy('dl:' + path)
        try {
          const first = await api(`download-chunk?host=${encodeURIComponent(host)}&path=${encodeURIComponent(path)}&offset=0&length=1`, {}, 60_000)
          const size = Number(first.size) || 0
          if (size > 100 * 1024 * 1024) { setError(T.fsTooBig); return }
          const parts = []
          let offset = 0
          const started = Date.now()
          setProgress({ label: T.fsDownloading, name, done: 0, total: size, eta: null, speed: 0 })
          while (offset < size) {
            let chunk = null
            for (let attempt = 0; attempt < 3 && !chunk; attempt += 1) {
              try {
                chunk = await api(`download-chunk?host=${encodeURIComponent(host)}&path=${encodeURIComponent(path)}&offset=${offset}&length=${CHUNK_BYTES}`, {}, 300_000)
              } catch (error) {
                if (attempt === 2) throw error
                await new Promise(resolve => setTimeout(resolve, 800))
              }
            }
            const bytes = Uint8Array.from(atob(chunk.base64 || ''), ch => ch.charCodeAt(0))
            if (bytes.length === 0) break
            parts.push(bytes)
            offset += bytes.length
            const seconds = Math.max(0.5, (Date.now() - started) / 1000)
            const speed = offset / seconds
            setProgress({
              label: T.fsDownloading,
              name,
              done: offset,
              total: size,
              speed: Math.round((speed / 1048576) * 10) / 10,
              eta: speed > 0 ? Math.max(0, Math.round((size - offset) / speed)) : null,
            })
          }
          const url = URL.createObjectURL(new Blob(parts))
          const a = document.createElement('a')
          a.href = url
          a.download = name || 'download'
          a.click()
          setTimeout(() => URL.revokeObjectURL(url), 3000)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy(''); setProgress(null) }
      }


    function FilesTab({ host, picker, setError, setNotice, confirmDialog, timeoutFor }) {
      const [fsPath, setFsPath] = React.useState('/')
      const [fsEntries, setFsEntries] = React.useState(null)
      const [fsTree, setFsTree] = React.useState({})
      const [fsOpen, setFsOpen] = React.useState({})
      const [fsSel, setFsSel] = React.useState(null)
      const [fsSelSet, setFsSelSet] = React.useState({})
      const [fsEdit, setFsEdit] = React.useState(null)
      const [fsProgress, setFsProgress] = React.useState(null)
      const [fsPreview, setFsPreview] = React.useState(null)
      const [fsFavs, setFsFavs] = React.useState({ favs: [], recents: [] })
      const [fsBusy, setFsBusy] = React.useState('')

      React.useEffect(() => {
        if (!host) return
        setFsPath('/')
        setFsTree({})
        setFsSel(null)
        setFsSelSet({})
        void loadTree('/')
        void loadFiles('/')
      }, [host])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          if (fsEdit) { setFsEdit(null); return }
          if (fsPreview) { setFsPreview(null); return }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [fsEdit, fsPreview])

      const loadFiles = async (path) => {
        const target = path ?? fsPath
        setFsBusy('list')
        try {
          const data = await api(`files?host=${encodeURIComponent(host)}&path=${encodeURIComponent(target)}`, {}, timeoutFor('action'))
          setFsEntries(data.entries || []); setFsPath(data.path || target); setError('')
          try { addRecent(data.path || target) } catch { /* ignore */ }
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i

      const hostFsKey = () => `ops-kit:fs:${host || 'default'}`

      const blobToBase64 = (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
        reader.onerror = () => reject(new Error('read failed'))
        reader.readAsDataURL(blob)
      })

      const loadFavs = () => {
        try {
          const raw = localStorage.getItem(hostFsKey())
          setFsFavs(raw ? JSON.parse(raw) : { favs: [], recents: [] })
        } catch { setFsFavs({ favs: [], recents: [] }) }
      }

      const saveFavs = (next) => {
        setFsFavs(next)
        try { localStorage.setItem(hostFsKey(), JSON.stringify(next)) } catch { /* private mode */ }
      }

      const addRecent = (path) => {
        const next = { ...fsFavs, recents: [path, ...fsFavs.recents.filter(item => item !== path)].slice(0, 8) }
        saveFavs(next)
      }

      const toggleFav = (path) => {
        const has = fsFavs.favs.includes(path)
        saveFavs({ ...fsFavs, favs: has ? fsFavs.favs.filter(item => item !== path) : [path, ...fsFavs.favs].slice(0, 12) })
      }

      const downloadFile = (path, name) => downloadFileTo({ host, path, name, setBusy: setFsBusy, setProgress: setFsProgress, setError })

      const uploadFile = async (file) => {
        if (!file) return
        if (file.size > 100 * 1024 * 1024) { setError(T.fsTooBig); return }
        const target = (fsPath === '/' ? '' : fsPath) + '/' + file.name
        setFsBusy('upload')
        try {
          const status = await api(`upload-status?host=${encodeURIComponent(host)}&path=${encodeURIComponent(target)}`, {}, 30_000)
          let offset = Math.min(Number(status.bytes) || 0, file.size)
          if (offset > 0) setNotice(`${T.fsResume} ${offset} B`)
          setFsProgress({ label: T.fsUploading, name: file.name, done: offset, total: file.size })
          while (offset < file.size) {
            const slice = file.slice(offset, Math.min(offset + CHUNK_BYTES, file.size))
            const base64 = await blobToBase64(slice)
            const res = await api('upload-chunk', { method: 'POST', body: JSON.stringify({ host: host, path: target, offset, base64 }) }, 300_000)
            if (!res.ok) throw new Error(res.error || 'chunk failed')
            offset = Number(res.bytes) || offset + slice.size
            setFsProgress({ label: T.fsUploading, name: file.name, done: offset, total: file.size })
          }
          const done = await api('upload-finish', { method: 'POST', body: JSON.stringify({ host: host, path: target }) }, 120_000)
          if (!done.ok) throw new Error(done.error || 'finish failed')
          setNotice(`${file.name} ✓`)
          setTimeout(() => setNotice(''), 3000)
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy(''); setFsProgress(null) }
      }

      const previewImage = async (entry) => {
        setFsPreview({ name: entry.name, loading: true })
        try {
          const data = await api(`download?host=${encodeURIComponent(host)}&path=${encodeURIComponent(entry.path)}`, {}, 120_000)
          const lower = entry.name.toLowerCase()
          const mime = lower.endsWith('.svg') ? 'image/svg+xml'
            : lower.endsWith('.png') ? 'image/png'
            : lower.endsWith('.gif') ? 'image/gif'
            : lower.endsWith('.webp') ? 'image/webp'
            : lower.endsWith('.bmp') ? 'image/bmp'
            : 'image/jpeg'
          setFsPreview({ name: entry.name, dataUrl: `data:${mime};base64,${data.base64 || ''}`, size: data.size })
        } catch (e) { setFsPreview(null); setError(String(e.message || e)) }
      }

      const fsDelete = async (path) => {
        const ok = await confirmDialog({ title: T.fsDelete, message: `${T.confirmDel} ${path}？`, details: [{ k: L('路径', 'Path'), v: path }], danger: true })
        if (!ok) return
        setFsBusy('del:' + path)
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'delete', path, confirm: true }) }, timeoutFor('action'))
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const fsDeleteSelected = async () => {
        const paths = selectedPaths()
        if (!paths.length) return
        const ok = await confirmDialog({ title: T.fsDelete, message: `${T.confirmDel} ${paths.length} 项？`, details: paths.slice(0, 8).map(item => ({ k: L('路径', 'Path'), v: item })), danger: true })
        if (!ok) return
        setFsBusy('del')
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'delete', paths, confirm: true }) }, timeoutFor('action'))
          setFsSelSet({}); setFsSel(null); await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const loadTree = async (path) => {
        try {
          const data = await api(`files?host=${encodeURIComponent(host)}&dirs=1&path=${encodeURIComponent(path)}`, {}, timeoutFor('action'))
          setFsTree(current => ({ ...current, [path]: data.entries || [] }))
        } catch { /* keep the tree as is */ }
      }

      const toggleDir = (path) => {
        setFsOpen(current => ({ ...current, [path]: !current[path] }))
        if (!fsTree[path]) void loadTree(path)
      }

      const goPath = (path) => {
        const parts = path.split('/').filter(Boolean)
        const chain = ['/']
        let acc = ''
        for (const part of parts) { acc += '/' + part; chain.push(acc) }
        setFsOpen(current => {
          const next = { ...current }
          for (const item of chain) next[item] = true
          return next
        })
        for (const item of chain) if (!fsTree[item]) void loadTree(item)
        void loadFiles(path)
      }

      const selectedPaths = () => Object.keys(fsSelSet)

      const toggleSelect = (entry) => {
        setFsSel(entry)
        setFsSelSet(current => {
          const next = { ...current }
          if (next[entry.path]) delete next[entry.path]
          else next[entry.path] = true
          return next
        })
      }

      const toggleSelectAll = () => {
        const entries = fsEntries || []
        const all = entries.length > 0 && entries.every(entry => fsSelSet[entry.path])
        if (all) { setFsSelSet({}); return }
        const next = {}
        for (const entry of entries) next[entry.path] = true
        setFsSelSet(next)
      }

      const fsChmod = async () => {
        const paths = selectedPaths()
        if (paths.length === 0) return
        const mode = window.prompt(T.fsChmodPrompt, '644')
        if (!mode) return
        setFsBusy('chmod')
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'chmod', paths, mode }) }, timeoutFor('action'))
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const fsCompress = async () => {
        const paths = selectedPaths()
        if (paths.length === 0) return
        const first = paths[0].split('/').filter(Boolean).pop() || 'archive'
        const archive = window.prompt(T.fsArchivePrompt, `${fsPath === '/' ? '' : fsPath}/${first}.tar.gz`)
        if (!archive) return
        setFsBusy('compress')
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'compress', paths, archive, format: /\.zip$/i.test(archive) ? 'zip' : 'tar.gz' }) }, 300_000)
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const fsExtract = async () => {
        const paths = selectedPaths()
        if (paths.length !== 1) { setError(T.fsExtract); return }
        setFsBusy('extract')
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'extract', path: paths[0], target: fsPath }) }, 300_000)
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const openEditor = async (entry) => {
        setFsEdit({ path: entry.path, loading: true, content: '', binary: false })
        try {
          const data = await api(`file-text?host=${encodeURIComponent(host)}&path=${encodeURIComponent(entry.path)}`, {}, timeoutFor('action'))
          setFsEdit({ path: entry.path, loading: false, content: data.content || '', binary: Boolean(data.binary), size: data.size })
        } catch (e) { setFsEdit(null); setError(String(e.message || e)) }
      }

      const saveEditor = async () => {
        if (!fsEdit) return
        setFsBusy('save')
        try {
          await api('file-text', { method: 'POST', body: JSON.stringify({ host: host, path: fsEdit.path, content: fsEdit.content }) }, timeoutFor('action'))
          setNotice(L('已保存（原文件已备份）', 'Saved (original backed up)'))
          setTimeout(() => setNotice(''), 3000)
          setFsEdit(null)
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) } finally { setFsBusy('') }
      }

      const fsRename = async () => {
        if (!fsSel) return
        const name = window.prompt(T.fsRenamePrompt, fsSel.name)
        if (!name || name === fsSel.name) return
        const parent = fsPath === '/' ? '' : fsPath
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'rename', path: fsSel.path, toPath: parent + '/' + name }) }, timeoutFor('action'))
          setFsSel(null)
          await loadFiles(fsPath)
          if (fsTree[fsPath]) await loadTree(fsPath)
        } catch (e) { setError(String(e.message || e)) }
      }

      const fsMkdir = async () => {
        const name = window.prompt(T.folderName)
        if (!name) return
        try {
          await api('fs', { method: 'POST', body: JSON.stringify({ host: host, action: 'mkdir', path: (fsPath === '/' ? '' : fsPath) + '/' + name }) }, timeoutFor('action'))
          await loadFiles(fsPath)
        } catch (e) { setError(String(e.message || e)) }
      }

      const renderTreeNode = (path, depth) => {
        const children = (fsTree[path] || []).filter(entry => entry.dir)
        const open = Boolean(fsOpen[path])
        return h('div', { key: path },
          h('div', {
            className: 'ops-fm-node' + (fsPath === path ? ' on' : ''),
            style: { paddingLeft: `${6 + depth * 12}px` },
            onClick: () => goPath(path),
          },
            children.length
              ? h('span', {
                  className: 'ops-fm-caret',
                  onClick: event => { event.stopPropagation(); toggleDir(path) },
                }, open ? '▾' : '▸')
              : h('span', { className: 'ops-fm-caret' }, ' '),
            h('span', { className: 'ops-fm-name' }, path === '/' ? '/' : path.split('/').filter(Boolean).pop())),
          open ? children.map(child => renderTreeNode(child.path, depth + 1)) : null)
      }
      const filesView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        viewHint(T.hintFiles),
        h('div', { className: 'ops-chips' }, picker),
        h('div', { className: 'ops-fm' },
          h('div', { className: 'ops-fm-tree' },
            h('div', { className: 'ops-fm-tree-h' }, T.fsTree),
            h('div', { className: 'ops-fm-tree-body' }, renderTreeNode('/', 0))),
          h('div', { className: 'ops-fm-main' },
            h('div', { className: 'ops-chips', style: { flexWrap: 'wrap' } },
              h('input', {
                className: 'ops-input',
                style: { flex: '1 1 240px' },
                value: fsPath,
                onChange: event => setFsPath(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') goPath(fsPath) },
              }),
              h('button', {
                className: 'ops-btn ops-btn-sm',
                title: fsFavs.favs.includes(fsPath) ? T.fsFavRemove : T.fsFav,
                onClick: () => toggleFav(fsPath),
              }, fsFavs.favs.includes(fsPath) ? '★' : '☆'),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: fsBusy === 'list', onClick: () => { void loadFiles(fsPath) } }, T.fsRefresh),
              h('label', { className: 'ops-btn ops-btn-sm', style: { cursor: 'pointer' } }, T.upload,
                h('input', { type: 'file', style: { display: 'none' }, onChange: event => { void uploadFile(event.target.files?.[0]); event.target.value = '' } })),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: !fsSel || fsSel.dir, onClick: () => { if (fsSel) void downloadFile(fsSel.path, fsSel.name) } }, T.fsDownload),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void fsMkdir() } }, T.fsNewFolder),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: selectedPaths().length === 0, onClick: () => { void fsChmod() } }, T.fsChmod),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: selectedPaths().length === 0 || fsBusy === 'compress', onClick: () => { void fsCompress() } }, T.fsCompress),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: selectedPaths().length !== 1 || fsBusy === 'extract', onClick: () => { void fsExtract() } }, T.fsExtract),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: !fsSel, onClick: () => { void fsRename() } }, T.fsRename),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: selectedPaths().length === 0, onClick: () => { void fsDeleteSelected() } }, T.fsDelete),
              selectedPaths().length ? h('span', { className: 'ops-dim', style: { fontSize: '12px' } }, `${T.fsSelectedCount} ${selectedPaths().length}`) : null),
            fsProgress
              ? h('div', null,
                  h('div', { className: 'ops-dim', style: { fontSize: '12px' } },
                    `${fsProgress.label} ${fsProgress.name} · ${(fsProgress.done / 1024 / 1024).toFixed(1)} / ${(fsProgress.total / 1024 / 1024).toFixed(1)} MB`,
                    fsProgress.speed ? ` · ${fsProgress.speed} MB/s` : '',
                    fsProgress.eta !== null && fsProgress.eta !== undefined ? ` · ${T.cleanEta} ${fsProgress.eta}s` : ''),
                  h('div', { className: 'ops-progress' }, h('i', { style: { width: `${fsProgress.total ? Math.round((fsProgress.done / fsProgress.total) * 100) : 0}%` } })))
              : null,
            (fsFavs.favs.length || fsFavs.recents.length)
              ? h('div', { className: 'ops-chips', style: { flexWrap: 'wrap' } },
                  fsFavs.favs.length ? h('span', { className: 'ops-chip' }, `★ ${T.fsFavorites}`) : null,
                  ...fsFavs.favs.map(path => h('button', {
                    key: 'fav' + path,
                    className: 'ops-btn ops-btn-sm',
                    title: path,
                    onClick: () => goPath(path),
                  }, path.length > 28 ? '…' + path.slice(-26) : path)),
                  fsFavs.recents.length ? h('span', { className: 'ops-chip' }, T.fsRecent) : null,
                  ...fsFavs.recents.filter(path => !fsFavs.favs.includes(path)).slice(0, 5).map(path => h('button', {
                    key: 'rec' + path,
                    className: 'ops-btn ops-btn-sm',
                    title: path,
                    onClick: () => goPath(path),
                  }, path.length > 28 ? '…' + path.slice(-26) : path)))
              : null,
            h('div', { className: 'ops-fm-tablewrap' },
              !fsEntries || fsEntries.length === 0
                ? h('p', { className: 'ops-empty' }, fsBusy === 'list' ? T.reading : T.fsEmpty)
                : h('table', { className: 'ops-fm-table' },
                    h('thead', null, h('tr', null,
                      h('th', { style: { width: '28px' } },
                        h('input', { type: 'checkbox', checked: (fsEntries || []).length > 0 && (fsEntries || []).every(entry => fsSelSet[entry.path]), onChange: toggleSelectAll })),
                      h('th', null, T.fsName),
                      h('th', null, T.fsSize),
                      h('th', null, T.fsType),
                      h('th', null, T.fsMtime),
                      h('th', null, T.fsPerm),
                      h('th', null, T.fsOwner))),
                    h('tbody', null, ...fsEntries.map(entry => h('tr', {
                      key: entry.path,
                      className: fsSel && fsSel.path === entry.path ? 'on' : '',
                      onClick: () => setFsSel(entry),
                      onDoubleClick: () => { if (entry.dir) goPath(entry.path); else if (IMAGE_EXT.test(entry.name)) void previewImage(entry); else void openEditor(entry) },
                    },
                      h('td', null, h('input', { type: 'checkbox', checked: Boolean(fsSelSet[entry.path]), onChange: () => toggleSelect(entry), onClick: event => event.stopPropagation() })),
                      h('td', { className: 'ops-fm-name-cell' }, `${entry.dir ? '📁' : entry.link ? '🔗' : '📄'} ${entry.name}`),
                      h('td', null, sizeText(entry.size, entry.dir)),
                      h('td', null, entry.type || (entry.dir ? L('文件夹', 'Folder') : L('文件', 'File'))),
                      h('td', null, entry.mtime || '—'),
                      h('td', { className: 'ops-mono' }, entry.perm || '—'),
                      h('td', null, `${entry.owner || '—'}:${entry.group || '—'}`)))))))))

      const fsEditView = fsEdit ? h('div', { className: 'ops-modal-mask', onClick: () => setFsEdit(null) },
        h('div', { className: 'ops-modal', style: { width: 'min(900px, 100%)' }, onClick: event => event.stopPropagation() },
          h('div', { className: 'ops-modal-h' },
            h('span', { className: 'ops-modal-title' }, `${T.fsEditTitle} · ${fsEdit.path.split('/').pop()}`),
            h('button', { className: 'ops-modal-x', onClick: () => setFsEdit(null) }, '✕')),
          h('div', { className: 'ops-dim', style: { fontSize: '12px', marginBottom: '8px' } }, `${fsEdit.path}${fsEdit.size ? ` · ${(fsEdit.size / 1024).toFixed(1)} KB` : ''} · ${T.fsBackupNote}`),
          fsEdit.binary
            ? h('p', { className: 'ops-warn' }, T.fsBinary)
            : h('textarea', {
                className: 'ops-input',
                style: { minHeight: '55vh', width: '100%', fontFamily: 'ui-monospace,Menlo,monospace', fontSize: '12.5px', lineHeight: 1.5 },
                value: fsEdit.loading ? T.loading : fsEdit.content,
                onChange: event => setFsEdit(current => (current ? { ...current, content: event.target.value } : current)),
                spellCheck: false,
              }),
          h('div', { className: 'ops-chips', style: { marginTop: '12px', justifyContent: 'flex-end' } },
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setFsEdit(null) }, T.fsCancel),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: fsEdit.binary || fsEdit.loading || fsBusy === 'save', onClick: () => { void saveEditor() } }, fsBusy === 'save' ? T.reading : T.fsSave)))) : null

      const fsPreviewView = fsPreview ? h('div', { className: 'ops-modal-mask', onClick: () => setFsPreview(null) },
        h('div', { className: 'ops-modal', style: { width: 'min(1000px, 100%)' }, onClick: event => event.stopPropagation() },
          h('div', { className: 'ops-modal-h' },
            h('span', { className: 'ops-modal-title' }, `${T.fsImage} · ${fsPreview.name}`),
            h('button', { className: 'ops-modal-x', onClick: () => setFsPreview(null) }, '✕')),
          fsPreview.loading
            ? h('p', { className: 'ops-sub' }, T.loading)
            : h('img', {
                src: fsPreview.dataUrl,
                alt: fsPreview.name,
                style: { maxWidth: '100%', maxHeight: '70vh', minHeight: '120px', display: 'block', margin: '0 auto', background: '#0b0e11', borderRadius: '8px', objectFit: 'contain' },
              }),
          h('div', { className: 'ops-chips', style: { marginTop: '12px', justifyContent: 'flex-end' } },
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setFsPreview(null) }, T.fsPreviewClose)))) : null


      return h('div', null, filesView, fsEditView, fsPreviewView)
    }

    /** 日志：读取/筛选/折叠/清理都在这里，主机变了自动重载。 */
    function LogsTab({ host, picker, notice, logRequest, setError, setNotice, timeoutFor, onInventoryRefresh, config, logUsageData, loadLogUsage, openCleanPreview, cleanBusyHost, cleanRunBusy, backupBusy }) {
      const [logSource, setLogSource] = React.useState('nginx.service')
      const [logLines, setLogLines] = React.useState(200)
      const [logText, setLogText] = React.useState('')
      const [logGrep, setLogGrep] = React.useState('')
      const [logLevel, setLogLevel] = React.useState('')
      const [logSince, setLogSince] = React.useState(0)
      const [logGroups, setLogGroups] = React.useState([])
      const [logExpanded, setLogExpanded] = React.useState({})
      const [logAllOpen, setLogAllOpen] = React.useState(false)
      const [logCount, setLogCount] = React.useState(0)
      const [logPolicyBusy, setLogPolicyBusy] = React.useState(false)
      const [logAuto, setLogAuto] = React.useState(false)
      const [busy, setBusy] = React.useState('')

      React.useEffect(() => {
        if (!host) return
        void (async () => {
          try { const data = await api(`log-sources?host=${encodeURIComponent(host)}`, {}, 60_000); setLogGroups(data.groups || []) } catch { setLogGroups([]) }
        })()
        loadLogUsage()
        void loadLogs()
      }, [host])

      React.useEffect(() => {
        if (!logRequest || !logRequest.source) return
        setLogSource(logRequest.source)
        void loadLogs(logRequest.source)
      }, [logRequest])

      React.useEffect(() => {
        if (!logAuto) return
        void loadLogs()
        const timer = setInterval(() => { void loadLogs() }, 5000)
        return () => clearInterval(timer)
      }, [logAuto, logSource, logLines, host, logGrep, logLevel, logSince])

      const loadLogs = async (src) => {
        const source = String(src ?? logSource).trim()
        if (!source) { setLogText(T.logPick); return }
        setBusy('logs')
        try {
          const params = new URLSearchParams({ host: host, source, lines: String(logLines) })
          if (logGrep.trim()) params.set('grep', logGrep.trim())
          if (logLevel) params.set('level', logLevel)
          if (logSince > 0) params.set('since', String(logSince))
          const data = await api(`tail?${params.toString()}`, {}, timeoutFor('action'))
          if (data.missing) {
            setLogText(data.error || '')
            onInventoryRefresh(host)
            return
          }
          const head = data.resolved ? `# ${data.via === 'journal' ? 'journalctl -u ' + data.resolved : data.resolved}\n\n` : ''
          setLogText(head + (data.lines || data.error || ''))
        } catch (e) { setLogText(String(e.message || e)) } finally { setBusy('') }
      }

      React.useEffect(() => {
        const el = document.getElementById('ops-logbox')
        if (!el) return
        el.scrollTop = logAuto ? el.scrollHeight : 0
      }, [logText, logAuto])

      const logLineCount = logText ? logText.split('\n').length : 0

      /** Collapse Java-style stack frames under the exception line they belong to. */
      const logEntries = (() => {
        const lines = (logText || '').split('\n').slice(0, 3000)
        const entries = []
        let current = null
        for (const line of lines) {
          const isFrame = /(^|[\s:])\s*at\s+[A-Za-z0-9_$./<>]+\(/.test(line)
            || /\.\.\.\s+\d+\s+more\s*$/.test(line)
            || /\bSuppressed:\s/.test(line)
          if (isFrame) {
            if (!current) {
              current = { type: 'event', text: '', frames: [] }
              entries.push(current)
            }
            current.frames.push(line)
            continue
          }
          if (/Exception|Error|ERROR|Caused by:|FATAL/i.test(line)) {
            current = { type: 'event', text: line, frames: [] }
            entries.push(current)
            continue
          }
          current = null
          entries.push({ type: 'line', text: line })
        }
        return entries
      })()

      const toggleFrame = (index) => {
        setLogExpanded(current => ({ ...current, [index]: !current[index] }))
      }

      const logLineView = logEntries.map((entry, index) => {
        if (entry.type === 'line') {
          const className = /error|critical|fatal|exception|traceback/i.test(entry.text) ? 'ops-log-err'
            : /warn/i.test(entry.text) ? 'ops-log-warn' : undefined
          return h('div', { key: index, className }, entry.text || ' ')
        }
        const open = logAllOpen || Boolean(logExpanded[index])
        const headClass = /error|critical|fatal|exception/i.test(entry.text) ? 'ops-log-err'
          : /warn/i.test(entry.text) ? 'ops-log-warn' : undefined
        return h('div', { key: index },
          h('div', { className: headClass }, entry.text),
          entry.frames.length
            ? h('div', null,
                h('button', {
                  className: 'ops-log-fold',
                  onClick: () => toggleFrame(index),
                }, `${open ? '▾' : '▸'} ${entry.frames.length} ${T.logFrames} ${open ? T.logCollapse : T.logExpand}`),
                open ? h('div', { className: 'ops-log-frames' }, ...entry.frames.map((frame, i) => h('div', { key: i }, frame))) : null)
            : null)
      })

      const copyLogs = async () => {
        try {
          await navigator.clipboard.writeText(logText || '')
          setNotice(T.logCopied)
          setTimeout(() => setNotice(''), 1500)
        } catch { /* clipboard unavailable */ }
      }

      const logUsageCard = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, T.logUsage,
            logUsageData?.disk !== null && logUsageData?.disk !== undefined ? h('span', { className: 'ops-chip', style: { marginLeft: '6px' } }, `磁盘 ${logUsageData.disk}%`) : null),
          h('span', { className: 'ops-chips' },
            h('button', { className: 'ops-btn ops-btn-sm', disabled: logPolicyBusy, onClick: () => { void loadLogUsage() } }, T.fsRefresh),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: Boolean(cleanBusyHost) || backupBusy || cleanRunBusy, onClick: () => { void openCleanPreview(host) } }, T.logCleanNow))),
        h('div', { className: 'ops-card-b' },
          logUsageData
            ? h('div', null,
                h('div', { className: 'ops-modal-row' }, h('b', null, T.logJournal), h('span', null, logUsageData.journalMb !== null && logUsageData.journalMb !== undefined ? `${logUsageData.journalMb} MB` : (logUsageData.journal || '—'))),
                h('div', { className: 'ops-modal-row' }, h('b', null, T.logTotal), h('span', null, `${logUsageData.totalMb || 0} MB`)),
                h('p', { className: 'ops-sub', style: { margin: '6px 0' } }, T.logPolicy.replace('{0}', Number(config.logKeepDays) || 7).replace('{1}', Number(config.logJournalMb) || 200)),
                logUsageData.files.length
                  ? h('div', null,
                      h('div', { className: 'ops-sub', style: { fontSize: '11px' } }, T.logTop),
                      ...logUsageData.files.map(file => h('div', { key: file.path, className: 'ops-row', style: { gridTemplateColumns: '1fr auto auto' } },
                        h('span', { className: 'ops-mono', style: { fontSize: '11.5px' } }, file.path),
                        h('span', { className: 'ops-dim' }, `${(file.bytes / 1048576).toFixed(1)} MB`),
                        h('span', { className: 'ops-dim', style: { fontSize: '11px' } }, fmt(file.at)))))
                  : h('p', { className: 'ops-empty' }, T.logNoBig),
                h('p', { className: 'ops-sub', style: { margin: '6px 0 0', fontSize: '11.5px' } }, T.logUsageHint))
            : h('p', { className: 'ops-empty' }, T.logNoUsage)))

      const logsView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintLogs),
        logUsageCard,
        h('div', { className: 'ops-chips' }, picker),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.logs),
            h('span', { className: 'ops-chips' },
              notice ? h('span', { className: 'ops-ok', style: { fontSize: '12px' } }, notice) : null,
              h('span', { className: 'ops-dim', style: { fontSize: '12px' } }, `${logLineCount}${logCount && logCount !== logLineCount ? ` / ${logCount}` : ''}`),
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                h('input', { type: 'checkbox', checked: logAuto, onChange: e => setLogAuto(e.target.checked) }), T.auto),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setLogAllOpen(value => !value) }, logAllOpen ? T.logCollapseAll : T.logExpandAll),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void copyLogs() } }, T.logCopy),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: busy === 'logs', onClick: () => { void loadLogs() } }, busy === 'logs' ? T.reading : T.load))),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('select', {
                className: 'ops-input',
                style: { flex: '1 1 280px' },
                value: logGroups.some(group => group.items.some(item => item.value === logSource)) ? logSource : '',
                onChange: event => {
                  const value = event.target.value
                  if (!value) return
                  setLogSource(value)
                  setTimeout(() => { void loadLogs(value) }, 0)
                },
              },
                h('option', { value: '' }, logGroups.length ? T.logPick : '…'),
                ...logGroups.map(group => h('optgroup', { key: group.label, label: group.label },
                  ...group.items.map(item => h('option', { key: item.value, value: item.value }, item.label)))),
              h('input', {
                className: 'ops-input', style: { flex: '1 1 220px' }, value: logSource,
                placeholder: T.logManual, onChange: e => setLogSource(e.target.value),
                onKeyDown: e => { if (e.key === 'Enter') void loadLogs() },
              }),
              h('label', { className: 'ops-sub' }, T.lines,
                h('input', { className: 'ops-input', type: 'number', min: 20, max: 2000, value: logLines, style: { width: '90px' }, onChange: e => setLogLines(Number(e.target.value)) }))),
            h('div', { className: 'ops-chips', style: { marginTop: '8px', flexWrap: 'wrap' } },
              h('input', {
                className: 'ops-input', style: { flex: '1 1 240px' }, value: logGrep,
                placeholder: T.logGrep, onChange: e => setLogGrep(e.target.value),
                onKeyDown: e => { if (e.key === 'Enter') void loadLogs() },
              }),
              h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
                h('span', { className: 'ops-chip' }, T.logLevel),
                h('select', {
                  className: 'ops-input', style: { width: '120px' }, value: logLevel,
                  onChange: e => { setLogLevel(e.target.value); setTimeout(() => { void loadLogs() }, 0) },
                },
                  h('option', { value: '' }, T.logAll),
                  h('option', { value: 'error' }, T.logErrors),
                  h('option', { value: 'warn' }, T.logWarnings))),
              h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
                h('span', { className: 'ops-chip' }, T.logRange),
                h('select', {
                  className: 'ops-input', style: { width: '130px' }, value: String(logSince),
                  onChange: e => { setLogSince(Number(e.target.value)); setTimeout(() => { void loadLogs() }, 0) },
                },
                  h('option', { value: '0' }, T.logRangeAll),
                  h('option', { value: '5' }, T.logRange5),
                  h('option', { value: '60' }, T.logRange60),
                  h('option', { value: '1440' }, T.logRangeDay)))),
            h('p', { className: 'ops-sub', style: { margin: '6px 0 8px', fontSize: '12px' } }, T.logHint),
            h('div', { className: 'ops-logbox', id: 'ops-logbox' },
              logText
                ? logLineView
                : h('p', { className: 'ops-empty' }, busy === 'logs' ? T.reading : T.logEmpty))))))


      return logsView
    }

    /** AI 会话（对话、命令生成、危险确认）独立成 hook，Panel 只解构使用。 */
    function useAiSession({ api, term, sendKey, focusTerm, setBusy, setError, setNotice, confirmDialog, timeoutFor, host }) {
      const [aiIntent, setAiIntent] = React.useState('')
      const [aiResult, setAiResult] = React.useState(null)
      const [aiBusy, setAiBusy] = React.useState(false)
      const [aiMode, setAiMode] = React.useState(false)
      const [aiDraft, setAiDraft] = React.useState('')
      const [quickText, setQuickText] = React.useState('')
      const [askQuestion, setAskQuestion] = React.useState('')
      const [askBusy, setAskBusy] = React.useState(false)
      const [askLog, setAskLog] = React.useState([])
      const [chatNotice, setChatNotice] = React.useState('')

      const askHost = async () => {
        const question = askQuestion.trim()
        if (!question || askBusy) return
        const stamp = Date.now()
        const replyId = 'a' + stamp
        setAskLog(current => [...current, { id: 'u' + stamp, role: 'user', text: question, at: stamp },
          { id: replyId, role: 'assistant', text: '', at: stamp, thinking: true }])
        setAskQuestion('')
        setAskBusy(true)
        try {
          const data = await api('ask', { method: 'POST', body: JSON.stringify({ host: host, question }) }, timeoutFor('action') * 3)
          setAskLog(current => current.map(message => message.id === replyId
            ? { id: replyId, role: 'assistant', text: data.answer || L('（没有回答）', '(no answer)'), at: Date.now(), transcript: data.transcript || [], needsConfirm: data.needsConfirm }
            : message))
        } catch (e) {
          setAskLog(current => current.map(message => message.id === replyId
            ? { id: replyId, role: 'assistant', text: String(e.message || e), at: Date.now(), transcript: [] }
            : message))
        } finally { setAskBusy(false) }
      }

      const copyText = async (text) => {
        try {
          await navigator.clipboard.writeText(text)
          setChatNotice(T.copied)
          setTimeout(() => setChatNotice(''), 1500)
        } catch { /* clipboard unavailable */ }
      }

      const runNeedsConfirm = async (command) => {
        if (!term?.id || term.closed) { setError(T.aiNeedTerm); return }
        await sendKey(command + '\r')
        focusTerm()
      }

      const generateCommand = async () => {
        const intent = aiIntent.trim()
        if (!intent) return
        setAiBusy(true)
        try {
          const data = await api('ai-command', { method: 'POST', body: JSON.stringify({ host: host, intent }) }, 60_000)
          setAiResult(data)
          setError('')
        } catch (e) { setAiResult({ error: String(e.message || e) }) } finally { setAiBusy(false) }
      }

      const aiFill = async (intent) => {
        const text = String(intent || '').trim()
        if (!text) { setAiMode(false); return }
        setBusy('aiFill')
        try {
          const data = await api('ai-command', { method: 'POST', body: JSON.stringify({ host: host, intent: text }) }, 60_000)
          await sendKey(data.command)
          setNotice(`${T.aiFilled}：${data.command}`)
          setTimeout(() => setNotice(''), 5000)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy(''); setAiMode(false); setAiDraft(''); focusTerm() }
      }

      const runGenerated = async () => {
        if (!aiResult?.command) return
        if (!term?.id || term.closed) { setError(T.aiNeedTerm); return }
        if (aiResult.dangerous) {
          const ok = await confirmDialog({ title: T.risk, message: L('这条命令可能造成不可逆的破坏，确认后才会发送到终端。', 'This can be irreversible. It is sent to the terminal only after you confirm.'), details: [{ k: L('命令', 'Command'), v: aiResult.command }], danger: true })
          if (!ok) return
        }
        await sendKey(aiResult.command + '\r')
        setAiResult(null)
        setAiIntent('')
        focusTerm()
      }

      return {
        aiIntent, setAiIntent, aiResult, setAiResult, aiBusy, setAiBusy, aiMode, setAiMode, aiDraft, setAiDraft,
        quickText, setQuickText, askQuestion, setAskQuestion, askBusy, setAskBusy, askLog, setAskLog, chatNotice, setChatNotice,
        askHost, copyText, runNeedsConfirm, generateCommand, aiFill, runGenerated,
      }
    }

    /** AI 对话：消息气泡与输入框，状态来自 useAiSession。 */
    function AssistantTab({ picker, askLog, askQuestion, setAskQuestion, askBusy, askHost, chatNotice, copyText, runNeedsConfirm, copyDiagnostics }) {
      const messageView = (message) => {
        const time = new Date(message.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        const bubble = h('div', { className: 'ops-bubble' },
          message.thinking ? (message.text || T.thinking) : message.text,
          message.needsConfirm
            ? h('div', { style: { marginTop: '8px' } },
                h('div', { className: 'ops-warn', style: { fontSize: '12px', marginBottom: '4px' } }, T.needConfirm),
                h('code', { className: 'ops-mono' }, message.needsConfirm),
                h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '8px' }, onClick: () => { void runNeedsConfirm(message.needsConfirm) } }, T.runIt))
            : null,
          (message.transcript || []).length > 0
            ? h('details', { style: { marginTop: '8px' } },
                h('summary', { className: 'ops-dim', style: { cursor: 'pointer', fontSize: '12px' } }, `${T.askedCmds} (${message.transcript.length})`),
                ...message.transcript.map((row, index) => h('div', { key: index, style: { marginTop: '6px' } },
                  h('div', { className: 'ops-mono', style: { fontSize: '12px' } }, `$ ${row.command}`),
                  h('pre', { className: 'ops-pre', style: { maxHeight: '160px', marginTop: '4px' } }, row.output || ''))))
            : null)

        const meta = h('div', { className: 'ops-meta' },
          h('span', null, time),
          message.role === 'assistant' && !message.thinking
            ? h('button', { className: 'ops-copy', onClick: () => { void copyText(message.text) } }, T.copy)
            : null)

        return h('div', { key: message.id, className: `ops-msg ${message.role === 'user' ? 'user' : 'ai'}` },
          bubble,
          meta)
      }

      const assistantView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        h('div', { className: 'ops-chips' },
          picker,
          h('span', { className: 'ops-chip' }, T.aiName),
          chatNotice ? h('span', { className: 'ops-ok', style: { fontSize: '12px' } }, chatNotice) : null),
        h('div', { className: 'ops-chat', id: 'ops-chat' },
          askLog.length === 0
            ? h('div', { style: { margin: 'auto', textAlign: 'center' } },
                h('p', { className: 'ops-sub', style: { margin: 0 } }, T.askPh),
                h('p', { className: 'ops-dim', style: { marginTop: '6px', fontSize: '12px' } }, L('例如：mysql 运行了吗 / 磁盘还剩多少 / 谁在占 CPU', 'e.g. is mysql running / how much disk is left / who is on CPU')),
                h('p', { className: 'ops-dim', style: { marginTop: '18px', fontSize: '12px' } },
                  T.fbHint,
                  h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '6px' }, onClick: () => { void copyDiagnostics() } }, T.fbCopy),
                  h('span', null, L(' 发给我（开发者）', ' send it to the developer'))))
            : askLog.map(messageView)),
        h('div', { className: 'ops-composer' },
          h('input', {
            className: 'ops-input',
            style: { flex: '1 1 320px' },
            value: askQuestion,
            placeholder: T.askPh,
            onChange: e => setAskQuestion(e.target.value),
            onKeyDown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void askHost() } },
          }),
          h('button', { className: 'ops-btn ops-btn-primary', disabled: askBusy, onClick: () => { void askHost() } },
            askBusy ? T.thinking : T.send)))


      return assistantView
    }

    /** 终端与控制台：控制台输入/历史自带，SSH 会话由 Panel 持有。 */
    function TerminalTab({ host, picker, term, setTerm, openTerm, closeTerm, busy, aiMode, aiDraft, quickCommands, termKey, sendKey, focusTerm, generateCommand, runGenerated, aiResult, setAiResult, aiIntent, setAiIntent, aiBusy, setAiMode, setAiDraft, askLog, error, output, consoleCmd, setConsoleCmd, consoleOut, consoleHistory, runConsole }) {

      const terminalView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        viewHint(T.hintTerminal),
        h('div', { className: 'ops-chips' },
          picker,
          term?.id
            ? h('span', { className: term.closed ? 'ops-chip' : 'ops-chip ops-ok' }, term.closed ? L('已断开', 'Disconnected') : L('已连接', 'Connected'))
            : (busy === 'term' ? h('span', { className: 'ops-chip' }, T.connecting) : null),
          term?.id && term.closed
            ? h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: busy === 'term', onClick: () => { setTerm(null); setTimeout(() => { void openTerm() }, 50) } }, busy === 'term' ? T.connecting : T.reconnect)
            : term?.id
              ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void closeTerm() } }, T.closeTerm)
              : h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: busy === 'term', onClick: () => { void openTerm() } }, busy === 'term' ? T.connecting : T.openTerm)),
        term?.id && term.closed ? h('p', { className: 'ops-sub', style: { margin: 0 } }, T.termClosed) : null,
        h('p', { className: 'ops-sub', style: { margin: 0 } }, T.termHint),
        aiMode
          ? h('div', { className: 'ops-card', style: { borderColor: 'var(--dsw-alias-accent,#4c8dff)' } },
              h('div', { className: 'ops-card-b' },
                h('div', { className: 'ops-chips' },
                  h('span', { className: 'ops-chip ops-ok' }, T.aiMode),
                  h('span', { className: 'ops-mono' }, aiDraft || '…'),
                  h('span', { className: 'ops-dim' }, T.aiModeHint))))
          : null,
        h('div', {
          style: {
            height: '58vh',
            background: '#0b0e11',
            border: '1px solid var(--dsw-alias-border,#3a3f45)',
            borderRadius: '10px',
            overflow: 'auto',
            cursor: 'text',
            position: 'relative',
          },
          onClick: focusTerm,
        },
          term?.id
            ? h('pre', {
                id: 'ops-term',
                tabIndex: 0,
                onKeyDown: termKey,
                style: {
                  margin: 0,
                  padding: '12px 14px',
                  color: '#d7e2ea',
                  outline: 'none',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace',
                  fontSize: '12.5px',
                  lineHeight: 1.5,
                  minHeight: '100%',
                  boxSizing: 'border-box',
                },
              }, stripAnsi(term.output || '') + (term.closed ? '' : '█'))
            : h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' } },
                h('button', { className: 'ops-btn ops-btn-primary', disabled: busy === 'term', onClick: () => { void openTerm() } },
                  busy === 'term' ? T.connecting : `${T.clickConnect} ${host || ''}`),
                h('p', { className: 'ops-sub', style: { margin: 0, maxWidth: '420px', textAlign: 'center' } }, T.tip))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.aiBar),
            aiResult?.model ? h('span', { className: 'ops-chip' }, `${T.aiModel} ${aiResult.model}`) : null),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('input', {
                className: 'ops-input',
                style: { flex: '1 1 320px' },
                value: aiIntent,
                placeholder: T.aiPh,
                onChange: e => setAiIntent(e.target.value),
                onKeyDown: e => { if (e.key === 'Enter') void generateCommand() },
              }),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: aiBusy, onClick: () => { void generateCommand() } },
                aiBusy ? T.regenerating : T.gen)),
            aiResult?.error ? h('p', { className: 'ops-err', style: { margin: 0 } }, aiResult.error) : null,
            aiResult?.command ? h('div', null,
              aiResult.explanation ? h('p', { className: 'ops-sub', style: { margin: '0 0 6px' } }, aiResult.explanation) : null,
              h('pre', { className: 'ops-pre', style: { margin: '0 0 8px' } }, aiResult.command),
              aiResult.dangerous ? h('p', { className: 'ops-warn', style: { margin: '0 0 8px', fontSize: '12px' } }, T.risk) : null,
              h('div', { className: 'ops-chips' },
                h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void runGenerated() } }, T.exec),
                h('button', { className: 'ops-btn ops-btn-sm', disabled: aiBusy, onClick: () => { void generateCommand() } }, T.gen),
                h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setAiResult(null) }, T.discard))) : null)),

        term?.id && !term.closed
          ? h('div', { className: 'ops-chips' },
              h('span', { className: 'ops-chip' }, T.quickCmds),
              ...quickCommands.map(cmd => h('button', { key: cmd, className: 'ops-btn ops-btn-sm', onClick: () => { void sendKey(cmd + '\r'); focusTerm() } }, cmd)))
          : null)

      React.useEffect(() => {
        const el = document.getElementById('ops-chat')
        if (el) el.scrollTop = el.scrollHeight
      }, [askLog])


      return terminalView
    }

    /** 设置：主机、通道、模型、巡检配置；状态仍由 Panel 持有，视图独立。 */
    function SettingsTab({ adding, aiModels, audit, busy, chBusy, channelForm, channels, config, editName, form, health, hosts, info, loadingMap, notice, tab, uiMode, addHost, installKeyOn, removeChannelUi, removeHost, saveChannel, saveConfig, startEdit, testChannelUi, testHost, setAdding, setAiModels, setChannelForm, setConfig, setEditName, setForm, quickText, setQuickText, switchMode }) {
      const settingsView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.uiMode),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.save)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('button', { className: `ops-tab${uiMode === 'simple' ? ' on' : ''}`, onClick: () => { void switchMode('simple') } }, T.modeSimple),
              h('button', { className: `ops-tab${uiMode === 'pro' ? ' on' : ''}`, onClick: () => { void switchMode('pro') } }, T.modePro)),
            h('p', { className: 'ops-sub', style: { margin: 0 } }, T.modeHint))),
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
          h('div', { className: 'ops-card-h' }, h('span', null, T.aiSettings),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.aiSave)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                h('input', { type: 'checkbox', checked: aiModels.aiEnabled !== false, onChange: e => setAiModels({ ...aiModels, aiEnabled: e.target.checked }) }),
                T.aiOn)),
            h('select', {
              className: 'ops-input',
              value: aiModels.aiProvider && aiModels.aiModel ? `${aiModels.aiProvider}|${aiModels.aiModel}` : '',
              onChange: e => {
                const value = e.target.value
                const [provider, model] = value.split('|')
                setAiModels({ ...aiModels, aiProvider: provider || '', aiModel: model || '' })
              },
            },
              h('option', { value: '' }, `${T.aiFollow}${aiModels.defaultSelection ? ` (${aiModels.defaultSelection.provider}/${aiModels.defaultSelection.model})` : ''}`),
              ...(aiModels.providers || []).map(provider => h('optgroup', { key: provider.id, label: provider.name || provider.id },
                ...(provider.models || []).map(model => h('option', { key: `${provider.id}|${model.id}`, value: `${provider.id}|${model.id}` }, model.name || model.id))))),
            h('p', { className: 'ops-sub', style: { margin: 0 } }, T.aiPrivacy),
            aiModels.defaultSelection
              ? h('p', { className: 'ops-dim', style: { margin: 0, fontSize: '12px' } }, `${T.aiCurrent}: ${(aiModels.aiProvider && aiModels.aiModel) ? `${aiModels.aiProvider}/${aiModels.aiModel}` : `${aiModels.defaultSelection.provider}/${aiModels.defaultSelection.model}`}`)
              : null)),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.channels)),
          h('div', { className: 'ops-card-b' },
            channels.length === 0
              ? h('p', { className: 'ops-empty' }, T.channelEmpty)
              : h('div', null, ...channels.map(channel => h('div', { key: channel.id, className: 'ops-row', style: { gridTemplateColumns: '1fr 1.4fr auto' } },
                  h('span', { className: 'ops-name' }, channel.name || channel.type),
                  h('span', { className: 'ops-mono', style: { fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis' } },
                    `${channel.type} · ${String(channel.url).replace(/^(https?:\/\/[^/]+).*/, '$1')}/… · ${(channel.events || []).join('/')}`),
                  h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-sm', disabled: chBusy === 'test:' + channel.id, onClick: () => { void testChannelUi(channel.id) } }, chBusy === 'test:' + channel.id ? T.reading : T.channelTest),
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeChannelUi(channel.id) } }, T.channelRemove))))),
            h('div', { className: 'ops-chips', style: { marginTop: '10px' } },
              h('select', { className: 'ops-input', style: { width: '110px' }, value: channelForm.type, onChange: e => setChannelForm({ ...channelForm, type: e.target.value }) },
                h('option', { value: 'feishu' }, L('飞书', 'Feishu')),
                h('option', { value: 'dingtalk' }, L('钉钉', 'DingTalk')),
                h('option', { value: 'wecom' }, L('企业微信', 'WeCom')),
                h('option', { value: 'webhook' }, L('自定义', 'Custom'))),
              h('input', { className: 'ops-input', style: { width: '120px' }, value: channelForm.name, placeholder: T.channelName, onChange: e => setChannelForm({ ...channelForm, name: e.target.value }) }),
              h('input', { className: 'ops-input', style: { flex: '1 1 280px' }, value: channelForm.url, placeholder: 'https://open.feishu.cn/open-apis/bot/v2/hook/…', onChange: e => setChannelForm({ ...channelForm, url: e.target.value }) })),
            h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
              h('span', { className: 'ops-chip' }, T.channelEvents),
              ...['critical', 'warning', 'info'].map((level, index) => h('button', {
                key: level,
                className: `ops-tab${channelForm.events.includes(level) ? ' on' : ''}`,
                onClick: () => setChannelForm({
                  ...channelForm,
                  events: channelForm.events.includes(level)
                    ? channelForm.events.filter(item => item !== level)
                    : [...channelForm.events, level],
                }),
              }, (T.channelLevels || [])[index])),
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: chBusy === 'add', onClick: () => { void saveChannel() } }, chBusy === 'add' ? T.reading : T.channelAdd)),
            h('p', { className: 'ops-sub', style: { margin: '8px 0 0' } }, T.channelHint))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.cleanAuto),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.save)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips', style: { flexWrap: 'wrap' } },
              h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                h('input', { type: 'checkbox', checked: config.logAutoEnabled === true, onChange: e => setConfig({ ...config, logAutoEnabled: e.target.checked }) }),
                T.cleanAutoOn),
              h('label', { className: 'ops-sub' }, T.cleanAutoAt,
                h('input', { className: 'ops-input', type: 'number', min: 0, max: 23, value: config.logAutoHour ?? 3, style: { width: '64px' }, onChange: e => setConfig({ ...config, logAutoHour: Number(e.target.value) }) }),
                h('span', null, ' : '),
                h('input', { className: 'ops-input', type: 'number', min: 0, max: 59, value: config.logAutoMinute ?? 0, style: { width: '64px' }, onChange: e => setConfig({ ...config, logAutoMinute: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.cleanAutoMinDisk,
                h('input', { className: 'ops-input', type: 'number', min: 50, max: 99, value: config.logAutoMinDisk ?? 80, style: { width: '64px' }, onChange: e => setConfig({ ...config, logAutoMinDisk: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.cleanGrow,
                h('input', { className: 'ops-input', type: 'number', min: 50, max: 10240, value: config.logGrowAlertMb ?? 200, style: { width: '80px' }, onChange: e => setConfig({ ...config, logGrowAlertMb: Number(e.target.value) }) }))))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.logUsage),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.save)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('label', { className: 'ops-sub' }, T.logKeepDays,
                h('input', { className: 'ops-input', type: 'number', min: 1, max: 90, value: config.logKeepDays ?? 7, style: { width: '80px' }, onChange: e => setConfig({ ...config, logKeepDays: Number(e.target.value) }) })),
              h('label', { className: 'ops-sub' }, T.logJournalMb,
                h('input', { className: 'ops-input', type: 'number', min: 50, max: 4096, value: config.logJournalMb ?? 200, style: { width: '90px' }, onChange: e => setConfig({ ...config, logJournalMb: Number(e.target.value) }) }))),
            h('p', { className: 'ops-sub', style: { margin: 0 } }, T.logPolicy.replace('{0}', Number(config.logKeepDays) || 7).replace('{1}', Number(config.logJournalMb) || 200)))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.auditTitle)),
          h('div', { className: 'ops-card-b' },
            loadingMap.audit && audit.length === 0
              ? h('p', { className: 'ops-empty' }, T.loadingList)
              : audit.length === 0
              ? h('p', { className: 'ops-empty' }, T.auditEmpty)
              : h('div', null, ...audit.map((entry, index) => h('div', { key: index, className: 'ops-row', style: { gridTemplateColumns: 'auto 1fr auto' } },
                  h('span', { className: 'ops-dim', style: { fontSize: '11px' } }, fmt(entry.at)),
                  h('span', null, `${entry.host ? entry.host + ' · ' : ''}${entry.action}${entry.detail ? '：' + entry.detail : ''}`),
                  h('span', { className: entry.ok ? 'ops-ok' : 'ops-bad', style: { fontSize: '11px' } }, entry.ok ? L('成功', 'Success') : L('失败', 'Failure'))))))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.quickEdit),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void saveConfig() } }, T.quickSave)),
          h('div', { className: 'ops-card-b' },
            h('textarea', {
              className: 'ops-input',
              style: { minHeight: '110px', fontFamily: 'ui-monospace,Menlo,monospace', fontSize: '12px' },
              value: quickText,
              placeholder: 'df -h\nfree -h',
              onChange: e => setQuickText(e.target.value),
              spellCheck: false,
            }),
            h('p', { className: 'ops-sub', style: { margin: 0 } }, T.quickHint))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.tabs[0]), h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setAdding(v => !v) }, T.add)),
          adding ? h('div', { className: 'ops-form' },
            h('label', { className: 'ops-sub' }, T.name, h('input', { className: 'ops-input', value: form.name, disabled: Boolean(editName), onChange: e => setForm({ ...form, name: e.target.value }) })),
            h('label', { className: 'ops-sub' }, T.alias, h('input', { className: 'ops-input', value: form.alias || '', onChange: e => setForm({ ...form, alias: e.target.value }), placeholder: L('公司网站', 'Company site') })),
            h('label', { className: 'ops-sub' }, T.host, h('input', { className: 'ops-input', value: form.host, onChange: e => setForm({ ...form, host: e.target.value }), placeholder: '203.0.113.10' })),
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
              h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === 'test:' + host.name, onClick: () => { void testHost(host.name) } }, busy === 'test:' + host.name ? T.testing : T.test),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: busy === 'key:' + host.name, onClick: () => { void installKeyOn(host.name) } }, busy === 'key:' + host.name ? T.installing : T.installKey),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => startEdit(host) }, T.edit),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeHost(host.name) } }, T.remove))))))


      return settingsView
    }

    /** 配置：端口/服务/容器/站点清单 + 可编辑配置文件。 */
    function ConfigTab({ busy, cHost, detailHost, histDiff, histList, histPath, hosts, inv, loadHistory, loadInv, monitorSuggestions, monitors, opBusy, restoreVersion, sectionList, services, setCHost, setHistPath, showDiff }) {
      const configView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintConfig),
        h('div', { className: 'ops-chips' }, (detailHost ? null : hostPicker(hosts, cHost, setCHost)),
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
          : h('p', { className: 'ops-empty' }, busy ? T.loading : T.noData),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, T.fileHistory),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: opBusy === 'history', onClick: () => { void loadHistory() } }, opBusy === 'history' ? T.reading : T.fileHistory)),
          h('div', { className: 'ops-card-b' },
            h('div', { className: 'ops-chips' },
              h('input', { className: 'ops-input', style: { flex: '1 1 320px' }, value: histPath, placeholder: T.pathPh, onChange: e => setHistPath(e.target.value) })),
            histList.length === 0
              ? h('p', { className: 'ops-empty' }, T.fileNoHistory)
              : h('div', null, ...histList.map(backup => h('div', { key: backup, className: 'ops-row', style: { gridTemplateColumns: '1fr auto' } },
                  h('span', { className: 'ops-mono', style: { fontSize: '12px' } }, backup.split('/').pop()),
                  h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void showDiff(backup) } }, T.fileDiff),
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void restoreVersion(backup) } }, T.fileRestore))))),
            histDiff ? h('pre', { className: 'ops-pre', style: { maxHeight: '240px', marginTop: '8px' } }, histDiff.diff) : null)))



      return configView
    }

    /** 应用：服务/容器/Java 进程的日志与操作，配置编辑。 */
    function AppsTab({ addSuggestions, busy, cHost, config, confirmDialog, detailHost, doAction, fileState, hosts, inv, loadInv, monBusy, monitorSuggestions, openFile, output, saveFile, setError, setCHost, setDetailTab, setFileState, setLogRequest }) {
      const renameApp = async (app) => {
        const answer = await confirmDialog({
          title: L('设置别名', 'Set alias'),
          message: L('起个好记的名字，列表里优先显示；留空恢复默认。', 'A friendly name shown first; leave it blank to reset.'),
          details: [{ k: L('程序', 'App'), v: app.name }],
          prompt: L('别名', 'Alias'),
        })
        if (answer === false) return
        try {
          await api('aliases', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, key: app.key, alias: String(answer || '') }) }, 20_000)
          await loadInv(cHost || hosts[0]?.name, true)
        } catch (e) { setError(String(e.message || e)) }
      }

      const appsView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        viewHint(T.hintApps),
        h('div', { className: 'ops-chips' }, (detailHost ? null : hostPicker(hosts, cHost, setCHost)),
          h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void loadInv(cHost || hosts[0]?.name, true) } }, busy === 'scan' ? T.rescanning : T.rescan)),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' },
            h('span', null, L('建议监控（只列业务程序）', 'Suggested monitors (business apps only)'),
              h('span', { className: 'ops-chip', style: { marginLeft: '6px' } }, String(monitorSuggestions.length))),
            h('button', {
              className: 'ops-btn ops-btn-primary ops-btn-sm',
              disabled: monitorSuggestions.length === 0 || monBusy === 'suggest',
              onClick: () => { void addSuggestions(monitorSuggestions) },
            }, monBusy === 'suggest' ? T.reading : T.suggestAll)),
          h('div', { className: 'ops-card-b' },
            h('p', { className: 'ops-sub', style: { margin: '0 0 8px' } },
              L('只会列出 nginx、mysql、redis 这类业务程序；dbus、getty 等系统服务默认不出现，也不需要你管。',
                'Only business apps such as nginx, mysql and redis are listed. System units (dbus, getty…) are left alone.')),
            monitorSuggestions.length === 0
              ? h('p', { className: 'ops-empty' }, T.suggestNone)
              : h('div', null, ...monitorSuggestions.slice(0, 12).map(item => h('div', {
                  key: `${item.type}|${item.target}`,
                  className: 'ops-row',
                  style: { gridTemplateColumns: '1fr 1.4fr auto' },
                },
                  h('span', null,
                    h('span', { className: 'ops-chip' }, (T.monTypeShort || {})[item.type] || item.type), ' ',
                    h('span', { className: 'ops-mono', style: { fontSize: '12px' } }, item.target)),
                  h('span', { className: 'ops-dim' }, item.label || ''),
                  h('span', { style: { display: 'flex', justifyContent: 'flex-end' } },
                    h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void addSuggestions([item]) } }, T.suggestAdd))))))),
        h('div', { className: 'ops-card' },
          h('div', { className: 'ops-card-h' }, h('span', null, L('你的业务程序', 'Your apps')), h('span', { className: 'ops-chip' }, String((inv?.apps || []).length))),
          h('p', { className: 'ops-sub', style: { margin: '8px 14px 0' } },
            L('「日志」看运行记录；「重启」会中断服务几秒。系统自带的程序不在这里。',
              'Logs shows recent output; Restart briefly interrupts the service. System units are not listed.')),
          (inv?.apps || []).length === 0 ? h('p', { className: 'ops-empty' }, T.empty)
            : h('div', { className: 'ops-list' }, ...(inv.apps || []).map(app => h('div', { key: app.kind + app.name, className: 'ops-row' },
                h('span', null,
                  h('span', { className: 'ops-chip', style: { marginRight: '6px' } }, app.kind),
                  h('span', { className: 'ops-name' }, app.alias || app.display || app.name),
                  (app.alias || app.display) && (app.alias || app.display) !== app.name
                    ? h('span', { className: 'ops-dim', style: { marginLeft: '8px', fontSize: '11px' } }, app.name)
                    : null),
                h('span', { className: 'ops-dim' }, app.ports || app.status || ''),
                h('span', { className: app.status ? 'ops-ok' : 'ops-dim', style: { fontSize: '12px' } }, app.status || ''),
                h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
                  h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void renameApp(app) } }, L('别名', 'Alias')),
                  app.config ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void openFile(app.config, app.name) } }, T.configFile) : null,
                  h('button', {
                    className: 'ops-btn ops-btn-sm',
                    disabled: busy === `act:${app.kind}:${app.name}:logs`,
                    onClick: () => {
                      if (app.kind === 'java') {
                        const src = app.jar ? `jar:${app.jar}` : `pid:${String(app.pid || app.name).replace(/[^0-9]/g, '')}`
                        setLogRequest({ source: src, at: Date.now() })
                        setDetailTab('logs')
                        return
                      }
                      void doAction(app.kind, app.name, 'logs')
                    },
                  }, busy === `act:${app.kind}:${app.name}:logs` ? T.reading : T.logs),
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


      return appsView
    }

    /** 概览：主机卡片、诊断卡、简单模式；状态由 Panel 通过 props 注入。 */
    function OverviewTab({ ackAlert, alerts, askAi, backupBusy, busy, cleanBusyHost, cleanRunBusy, cleanupHost, config, confirmDialog, conns, copyDiagnostics, copyReport, countOf, diag, diagnosticsText, doAction, error, hosts, info, loadBase, metricBox, monitors, openCleanPreview, openHost, overview, recheckHost, recheckOne, restartWebFor, sectionList, setAdding, setAlerts, setCHost, setChatNotice, setDetailHost, setDiag, setError, setHostCtx, setNotice, setSimpleCtx, setSimpleMonitors, setSimpleNotice, setTab, setUiMode, simpleCtx, simpleHostState, simpleMonitors, simpleNotice, statusOf, suggestionFor, switchMode, timeoutFor, uiMode }) {
      const hostCard = (host) => {
        const list = overview[host.name] || []
        const sample = list[list.length - 1] || null
        const st = statusOf(sample)
        const diskTone = (sample?.disk ?? 0) >= 90 ? 'bad' : (sample?.disk ?? 0) >= 75 ? 'warn' : ''
        const memTone = (sample?.mem ?? 0) >= 85 ? 'warn' : ''
        const title = host.alias || host.name
        const toneClass = st.cls === 'ok' ? 'ops-ok' : st.cls === 'warn' ? 'ops-warn' : st.cls === 'bad' ? 'ops-bad' : 'ops-dim'

        const checkFailing = (simpleMonitors[host.name] || []).filter(item => item.lastOk === false)
        const head = h('div', { className: 'ops-card-h' },
          h('span', null,
            h('i', { className: 'ops-dot ' + st.cls }),
            title,
            host.alias ? h('span', { className: 'ops-dim', style: { marginLeft: '8px', fontWeight: 400 } }, host.name) : null),
          h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            checkFailing.length
              ? h('span', { className: 'ops-warn', style: { fontSize: '12px' } }, L(`${checkFailing.length} 项检查未通过`, `${checkFailing.length} check(s) failed`))
              : null,
            h('span', { className: toneClass, style: { fontSize: '12px' } }, st.text)))

        const nums = h('div', { className: 'ops-nums' },
          metricBox(T.cpu, sample?.cpu, ''),
          metricBox(T.mem, sample?.mem, memTone),
          metricBox(T.disk, sample?.disk, diskTone))

        const trends = h('div', { className: 'ops-trends' },
          h('div', { className: 'ops-trend' }, h('span', { className: 'ops-dim' }, T.cpu), h(Spark, { rows: list, field: 'cpu' })),
          h('div', { className: 'ops-trend' }, h('span', { className: 'ops-dim' }, T.mem), h(Spark, { rows: list, field: 'mem' })),
          h('div', { className: 'ops-trend' }, h('span', { className: 'ops-dim' }, T.disk), h(Spark, { rows: list, field: 'disk' })))

        const conn = conns[host.name]
        const meta = h('div', { className: 'ops-dim' },
          (host.user ? host.user + '@' : '') + host.host + ':' + (host.port || 22),
          conn
            ? ' · ' + (conn.ok ? `${T.connected} ${conn.ms}ms` : `${T.disconnected}（${T.failures} ${conn.failures ?? 1}）`)
            : '',
          sample?.memAvailMb ? ' · ' + L('剩余内存 ', 'free mem ') + sizeOfMb(sample.memAvailMb) : '',
          sample?.diskFreeMb ? ' · ' + L('磁盘剩余 ', 'disk free ') + sizeOfMb(sample.diskFreeMb) : '',
          sample?.ts ? ' · ' + T.lastSample + ' ' + fmt(new Date(sample.ts).toISOString()) : '')

        const buttons = [
          h('button', { key: 'open', className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => openHost(host.name) }, L('进入详情', 'Open details')),
          h('button', { key: 'ask', className: 'ops-btn ops-btn-sm', disabled: busy === 'diag', onClick: () => { void askAi(host.name, '') } }, busy === 'diag' ? T.diagnosing : T.ask),
        ]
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

      const diagView = renderDiagCard({ diag, askAi, setDiag, setNotice, cleanupHost, doAction, setTab, setCHost })

      const onboardingView = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, T.onboardTitle),
          h('button', {
            className: 'ops-btn ops-btn-primary ops-btn-sm',
            onClick: () => { setTab(2); setAdding(true) },
          }, T.onboardAdd)),
        h('div', { className: 'ops-card-b' },
          ...(T.onboardSteps || []).map((step, index) => h('div', { key: index, style: { fontSize: '13px', lineHeight: 1.9 } }, step)),
          h('p', { className: 'ops-sub', style: { margin: '8px 0 0' } }, T.onboardNote)))

      const simpleCards = hosts.map(host => {
        const state = simpleHostState(host)
        const ctx = simpleCtx[host.name]
        const storage = state.disk >= 95 ? T.storageFull : state.disk >= 85 ? T.storageLow : T.storageOk
        const uptime = state.sample?.uptimeSec ? (zh ? `${Math.floor(state.sample.uptimeSec / 86400)} 天 ${Math.floor((state.sample.uptimeSec % 86400) / 3600)} 小时` : `${Math.floor(state.sample.uptimeSec / 86400)}d ${Math.floor((state.sample.uptimeSec % 86400) / 3600)}h`) : '—'
        const running = state.list.filter(item => item.type === 'service')
        const webMonitor = running.find(item => /nginx|httpd|apache/i.test(`${item.label} ${item.target}`)) || state.list.find(item => item.type === 'http')
        const webChecks = state.list.filter(item => item.type === 'http')
        const dataChecks = state.list.filter(item => item.type === 'port' && /mysql|redis|3306|6379|数据库/i.test(`${item.label} ${item.target}`))
        const otherChecks = state.list.filter(item => !webChecks.includes(item) && !dataChecks.includes(item))
        const otherFailing = otherChecks.filter(item => item.lastOk === false)
        const serviceText = otherChecks.length === 0 ? (state.list.length ? '—' : T.serviceNone)
          : otherFailing.length ? `${otherFailing.length} 项${T.serviceBadText}` : T.serviceOkText
        const webFailing = webChecks.filter(item => item.lastOk === false)
        const dataFailing = dataChecks.filter(item => item.lastOk === false)
        const checkedText = state.lastAt
          ? `${T.lastChecked} ${(() => {
              const minutes = Math.round((Date.now() - state.lastAt) / 60_000)
              return minutes <= 1 ? T.justNow : `${minutes} ${T.minutesAgo}`
            })()}`
          : ''

        const samples = overview[host.name] || []
        const memWarn = (state.sample?.mem ?? 0) >= 85 ? 'warn' : ''
        const diskWarn = (state.sample?.disk ?? 0) >= 90 ? 'bad' : (state.sample?.disk ?? 0) >= 75 ? 'warn' : ''
        const dashCard = (label, value, tone, field, thresholds) => h('div', { key: field, className: 'ops-dash-card' },
          h('div', { className: 'ops-stat-head' }, h('b', null, pct(value)), h('span', null, label)),
          h('div', { className: 'ops-bar' }, h('i', { className: tone, style: { width: Math.min(100, Number(value) || 0) + '%' } })),
          h('div', { className: 'ops-dash-chart' },
            h(Chart, {
              rows: samples,
              title: label,
              max: 100,
              thresholds,
              series: [{ field, label, color: 'var(--dsw-alias-accent,#4c8dff)' }],
            })))
        const metrics = h('div', { className: 'ops-dash' },
          dashCard(T.cpu, state.sample?.cpu, '', 'cpu', [{ value: 80 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }]),
          dashCard(T.mem, state.sample?.mem, memWarn, 'mem', [{ value: 80 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }]),
          dashCard(T.disk, state.sample?.disk, diskWarn, 'disk', [{ value: 75 }, { value: 90, color: 'var(--dsw-alias-danger,#ff6b6b)' }]))
        const rxRate = rates(samples, 'rx').slice(-1)[0]
        const txRate = rates(samples, 'tx').slice(-1)[0]
        const memFree = sizeOfMb(state.sample?.memAvailMb)
        const diskFree = sizeOfMb(state.sample?.diskFreeMb)
        const extraChips = h('div', { className: 'ops-chips', style: { margin: '6px 0 2px' } },
          memFree ? h('span', { className: 'ops-chip', key: 'mem' }, L(`剩余内存 ${memFree}`, `Free memory ${memFree}`)) : null,
          diskFree ? h('span', { className: 'ops-chip', key: 'disk' }, L(`磁盘剩余 ${diskFree}`, `Disk free ${diskFree}`)) : null,
          rxRate != null
            ? h('span', { className: 'ops-chip', key: 'net' }, L(`网络 ↓ ${rateText(rxRate)} ↑ ${rateText(txRate)}`, `Net ↓ ${rateText(rxRate)} ↑ ${rateText(txRate)}`))
            : null)
        return h('div', { key: host.name, className: 'ops-card' },
          h('div', { className: 'ops-card-h' },
            h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              h('i', { className: 'ops-dot ' + (state.level === 'ok' ? 'ok' : state.level === 'warn' ? 'warn' : 'bad') }),
              h('span', { style: { fontSize: '15px', fontWeight: 600 } }, host.alias || host.name)),
            h('span', {
              className: state.level === 'ok' ? 'ops-ok' : state.level === 'warn' ? 'ops-warn' : 'ops-bad',
              style: { fontSize: '13px', fontWeight: 600 },
            }, state.level === 'ok' ? T.simpleOk : state.level === 'warn' ? T.simpleWarn : T.simpleBad)),
          h('div', { className: 'ops-card-b' },
            state.unreachable
              ? h('div', { className: 'ops-warn', style: { fontSize: '13px', marginBottom: '6px' } }, T.unreachable)
              : null,
            metrics,
            extraChips,
            h('div', { className: 'ops-chips', style: { marginTop: '10px' } },
              statusChip(state.disk >= 95 ? 'bad' : state.disk >= 85 ? 'warn' : 'ok', `${T.simpleStorage} ${storage}`),
              webChecks.length
                ? statusChip(webFailing.length ? 'bad' : 'ok', `${T.simpleWeb} ${webFailing.length ? `${webFailing.length} 项${T.serviceBadText}` : T.serviceOkText}`)
                : null,
              dataChecks.length
                ? statusChip(dataFailing.length ? 'bad' : 'ok', `${T.simpleData} ${dataFailing.length ? `${dataFailing.length} 项${T.serviceBadText}` : T.serviceOkText}`)
                : null,
              statusChip(otherFailing.length ? 'bad' : 'ok', `${T.simpleService} ${serviceText}`),
              h('span', { className: 'ops-chip' }, `${T.simpleUptime} ${uptime}`)),
            state.failing.length && state.machineOk
              ? h('p', { className: 'ops-sub', style: { margin: '6px 0 0', fontSize: '12.5px' } },
                  L(`服务器本身正常（CPU、内存、磁盘都没问题），只是有 ${state.failing.length} 项检查没通过。`,
                    `The server itself is fine (CPU, memory and disk are healthy); ${state.failing.length} check(s) failed.`))
              : null,
            state.failing.length
              ? h('div', { style: { marginTop: '6px' } }, ...state.failing.slice(0, 3).map(item => {
                  const tip = suggestionFor(item)
                  return h('div', { key: item.id, style: { fontSize: '12.5px', color: '#ff8a8a', lineHeight: 1.9 } },
                    `· ${item.label || item.target}：${plainCheckDetail(item.last?.detail)}`,
                    h('div', { style: { color: 'var(--dsw-alias-text-secondary,#9aa0a6)', paddingLeft: '10px' } },
                      `${T.suggestion}：${tip.text}`,
                      tip.action === 'restart'
                        ? h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '8px' }, onClick: () => { void restartWebFor(host, tip.monitor || webMonitor) } }, T.actionRestartWeb)
                        : tip.action === 'recheck'
                          ? h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '8px' }, onClick: () => { void recheckOne(host, item) } }, T.recheckOne)
                          : h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '8px' }, onClick: () => { void copyReport(host, state) } }, T.simpleReport)))
                }))
              : null,
            ctx ? h('div', {
              className: ctx.phase === 'ok' ? 'ops-ok' : ctx.phase === 'fail' ? 'ops-bad' : 'ops-warn',
              style: { fontSize: '12.5px', marginTop: '6px' },
            }, ctx.message,
              ctx.phase === 'fail'
                ? h('button', { className: 'ops-btn ops-btn-sm', style: { marginLeft: '8px' }, onClick: () => { void copyReport(host, state) } }, T.simpleReport)
                : null)
              : null,
            h('div', { className: 'ops-chips', style: { marginTop: '10px' } },
              h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: simpleCtx[host.name]?.phase === 'checking', onClick: () => { void recheckHost(host) } }, simpleCtx[host.name]?.phase === 'checking' ? T.checkingNow : T.actionRecheck),
              h('button', { className: 'ops-btn ops-btn-sm', disabled: cleanBusyHost === host.name || backupBusy || cleanRunBusy, onClick: () => { void openCleanPreview(host.name) } }, T.actionClean),
              webMonitor
                ? h('button', { className: 'ops-btn ops-btn-sm', title: T.actionRestartHint, onClick: () => { void restartWebFor(host, webMonitor) } }, T.actionRestartWeb)
                : null,
              state.level !== 'ok'
                ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void copyReport(host, state) } }, T.simpleReport)
                : null),
            checkedText ? h('div', { className: 'ops-dim', style: { fontSize: '11px', marginTop: '6px' } }, checkedText) : null))
      })

      const alertGroups = []
      for (const alert of alerts) {
        const text = plainCheckDetail(alert.message)
        const last = alertGroups[alertGroups.length - 1]
        if (last && last.text === text) {
          last.count += 1
          last.acked = last.acked && alert.acked
          last.items.push(alert)
        } else {
          alertGroups.push({ text, at: alert.at, level: alert.level, acked: alert.acked, count: 1, items: [alert] })
        }
      }

      const simpleAlerts = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' }, h('span', null, T.recentAlerts)),
        h('div', { className: 'ops-card-b' },
          alerts.length === 0
            ? h('p', { className: 'ops-empty' }, T.noAlerts)
            : h('div', null, ...alertGroups.map((group, index) => h('div', { key: index, className: 'ops-row', style: { gridTemplateColumns: '1fr auto' } },
                h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px', opacity: group.acked ? 0.5 : 1 } },
                  h('i', { className: 'ops-dot ' + (group.level === 'critical' ? 'bad' : group.level === 'warning' ? 'warn' : '') }),
                  h('span', null, group.text),
                  group.count > 1 ? h('span', { className: 'ops-chip' }, `×${group.count}`) : null,
                  h('span', { className: 'ops-dim', style: { fontSize: '11px' } }, fmt(group.at))),
                group.acked
                  ? h('span', { className: 'ops-chip' }, T.acked)
                  : h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void Promise.all(group.items.map(item => ackAlert(item))) } }, T.alertAck))))))

      const simpleView = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
        simpleNotice ? h('div', { className: 'ops-ok', style: { fontSize: '12.5px' } }, simpleNotice) : null,
        info ? h('div', { className: 'ops-chips' },
          h('span', { className: 'ops-chip' }, `v${info.version}`),
          h('span', { className: 'ops-dim' }, `${hosts.length} 台服务器`)) : null,
        ...simpleCards,
        simpleAlerts)

      const overviewView = hosts.length === 0
        ? onboardingView
        : uiMode === 'simple' ? simpleView : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
            diagView,
            summaryStrip,
            h('div', { className: 'ops-cards' }, ...hosts.map(hostCard)))


      return overviewView
    }

    /** 主机详情：健康分、服务、监控、证书、维护；由 Panel 注入上下文。 */
    function HostDetailTab(p) {
      const { adding, aiBusy, aiDraft, aiIntent, aiMode, aiModels, aiResult, alerts, askAi, askBusy, askHost, askLog, askQuestion, audit, backupBusy, busy, cHost, certs, chBusy, channelForm, channels, chatNotice, cleanBackupFile, cleanBusyHost, cleanPreview, cleanRunBusy, cleanSel, cleanupHost, closeTerm, config, confirmDialog, conns, consoleCmd, consoleHistory, consoleOut, copyText, countOf, detailHost, detailTab, diag, doAction, editName, error, fileState, focusTerm, form, generateCommand, health, histDiff, histList, histPath, info, installKeyOn, inv, loadBase, loadInv, loadingMap, logRequest, logUsageData, maintenanceUntil, markLoading, metricBox, monBusy, monEditId, monForm, monitors, notice, opBusy, opOut, openFile, openTerm, output, overview, p2Busy, quickText, refreshTick, removeHost, runConsole, runGenerated, runNeedsConfirm, saveConfig, saveFile, sendKey, services, setAdding, setAiDraft, setAiIntent, setAiMode, setAiModels, setAlerts, setAskQuestion, setBackupBusy, setCHost, setCerts, setChBusy, setChannelForm, setChannels, setChatNotice, setCleanBackupFile, setCleanBusyHost, setCleanPreview, setCleanRunBusy, setCleanSel, setConfig, setConsoleCmd, setDetailHost, setDetailTab, setDiag, setEditName, setError, setFileState, setForm, setHealth, setHistDiff, setHistList, setHistPath, setLogRequest, setLogUsageData, setMaintenanceUntil, setMonBusy, setMonDialog, setMonEditId, setMonForm, setMonitors, setNotice, setOpBusy, setOpOut, setP2Busy, setQuickText, setServices, setSimpleCtx, setSimpleMonitors, setSimpleNotice, setTab, setTemplateId, setTemplates, setTerm, setUiMode, simpleCtx, simpleMonitors, simpleNotice, startEdit, statusOf, tab, templateId, templates, term, testHost, timeoutFor, trackJob, uiMode, ackMonitorUi, applyTemplateUi, createServiceUi, dhost, editMonitor, hosts, loadHealth, removeMonitor, removeServiceUi, removeTemplateUi, renewCertsNow, saveAsTemplate, saveMonitor, setMaintenanceUi, testMonitor } = p
      const healthIssues = Array.isArray(health?.issues) ? health.issues : []
      const healthScore = typeof health?.score === 'number' ? health.score : null
      const healthLevel = health?.level || (healthScore === null ? '' : healthScore >= 90 ? 'ok' : healthScore >= 70 ? 'warn' : 'bad')

      const healthCard = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', { title: T.tipHealth }, T.health,
            healthScore !== null ? h('span', { className: healthLevel === 'ok' ? 'ops-ok' : healthLevel === 'warn' ? 'ops-warn' : 'ops-bad', style: { marginLeft: '8px' } },
              `${healthScore} 分 · ${healthLevel === 'ok' ? T.scoreGood : healthLevel === 'warn' ? T.scoreWarn : T.scoreBad}`) : null),
          h('button', { className: 'ops-btn ops-btn-sm', disabled: opBusy === 'health', onClick: () => { void loadHealth(dhost()) } }, opBusy === 'health' ? T.reading : T.healthNow)),
        h('div', { className: 'ops-card-b' },
          healthScore !== null && healthIssues.length === 0 ? h('p', { className: 'ops-ok', style: { margin: 0 } }, '✓ ' + T.noIssues) : null,
          healthIssues.length > 0
            ? h('div', null, ...healthIssues.slice(0, 4).map((issue, index) => h('div', { key: issue.id + index, className: 'ops-chips', style: { marginTop: index ? '6px' : 0 } },
                h('span', { className: issue.level === 'critical' ? 'ops-bad' : issue.level === 'warning' ? 'ops-warn' : 'ops-dim', style: { fontSize: '13px' } },
                  `${index === 0 ? '▸ ' : ''}${issue.text}`),
                index === 0 ? h('span', { className: 'ops-chip' }, T.fixFirst) : null,
                issue.action === 'cleanup' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void cleanupHost(dhost()) } }, T.cleanup) : null,
                issue.action === 'ps' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('monitor') }, T.tabs[1]) : null,
                issue.action === 'units' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('apps') }, T.tabs[3]) : null,
                issue.action === 'backup' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('backups') }, T.backups) : null,
                issue.action === 'monitor' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('backups') }, T.monitors) : null,
                issue.action === 'cert' ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void renewCertsNow(true) } }, T.certRenew) : null)))
            : (healthScore !== null ? null : h('p', { className: 'ops-sub', style: { margin: 0 } }, T.loading))))

      const certsCard = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, T.certs),
          h('span', { className: 'ops-chips' },
            h('button', { className: 'ops-btn ops-btn-sm', disabled: opBusy === 'renew', onClick: () => { void renewCertsNow(true) } }, T.certRenew),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: opBusy === 'renew', onClick: () => { void renewCertsNow(false) } }, T.certRenewReal))),
        h('div', { className: 'ops-card-b' },
          loadingMap.certs
            ? h('p', { className: 'ops-empty' }, T.loadingList)
            : certs.length === 0
            ? h('p', { className: 'ops-empty' }, T.certNone)
            : h('div', null, ...certs.map(cert => h('div', { key: cert.domain, className: 'ops-row', style: { gridTemplateColumns: '1.2fr 1fr auto' } },
                h('span', { className: 'ops-mono', style: { fontSize: '12px' } }, cert.domain),
                h('span', { className: cert.days === null ? 'ops-dim' : cert.days <= 14 ? 'ops-warn' : 'ops-dim' },
                  cert.days === null ? (cert.error || L('无法读取', 'Unreadable')) : `${cert.days} ${T.certDays} · ${fmt(cert.expiresAt)}`),
                h('span', null)))),
          opOut ? h('pre', { className: 'ops-pre', style: { maxHeight: '200px', marginTop: '8px' } }, opOut) : null))

      const monitorLevel = (monitor) => {
        if (!monitor.last) return 'unknown'
        const interval = Math.max(1, Number(monitor.intervalMinutes) || 5) * 60_000
        const age = Date.now() - new Date(monitor.last.at || 0).getTime()
        if (age > interval * 3) return 'unknown'
        if (monitor.lastOk === true) return 'ok'
        return monitor.last.level || 'crit'
      }

      const levelDot = (level) => `ops-dot ${level === 'ok' ? 'ok' : level === 'crit' ? 'bad' : level === 'warn' ? 'warn' : ''}`

      const servicesCard = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, T.services, services.length ? h('span', { className: 'ops-chip', style: { marginLeft: '6px' } }, String(services.length)) : null),
          h('button', {
            className: 'ops-btn ops-btn-primary ops-btn-sm',
            disabled: monitors.length === 0 || p2Busy === 'svc',
            onClick: () => { void createServiceUi() },
          }, T.serviceNew)),
        h('div', { className: 'ops-card-b' },
          loadingMap.services && services.length === 0
            ? h('p', { className: 'ops-empty' }, T.loadingList)
            : services.length === 0
            ? h('p', { className: 'ops-empty' }, T.serviceEmpty)
            : h('div', null, ...services.map(service => h('div', { key: service.id, className: 'ops-row', style: { gridTemplateColumns: '1fr 1.6fr auto' } },
                h('span', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                  h('i', { className: levelDot(service.level) }),
                  h('span', { className: 'ops-name' }, service.name)),
                h('span', { className: 'ops-dim' }, `${T.serviceMembers}: ${service.members.map(member => member.label).join('、') || '—'}`),
                h('span', { style: { display: 'flex', justifyContent: 'flex-end' } },
                  h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeServiceUi(service.id) } }, T.serviceRemove)))))))

      const monitorsCard = h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' },
          h('span', null, T.monitors, monitors.length ? h('span', { className: 'ops-chip', style: { marginLeft: '6px' } }, String(monitors.length)) : null),
          h('span', { className: 'ops-sub' }, T.monHttpHint)),
        h('div', { className: 'ops-card-b' },
          loadingMap.monitors && monitors.length === 0
            ? h('p', { className: 'ops-empty' }, T.loadingList)
            : monitors.length === 0
            ? h('p', { className: 'ops-empty' }, T.monEmpty)
            : h('div', null, ...monitors.map(monitor => h('div', { key: monitor.id, className: 'ops-row', style: { gridTemplateColumns: '1fr 1.1fr auto' } },
                h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
                  h('i', { className: levelDot(monitorLevel(monitor)) }),
                  h('span', { className: 'ops-name' }, monitor.label || monitor.target || monitor.type),
                  monitor.target && monitor.label ? h('span', { className: 'ops-mono ops-dim', style: { fontSize: '11.5px' } }, monitor.target) : null,
                  h('span', { className: 'ops-chip' }, (T.monTypeShort || {})[monitor.type] || monitor.type)
                    , monitor.type === 'script' ? h('span', { className: 'ops-chip' }, monitor.language || 'shell') : null),
                h('span', { className: 'ops-dim' },
                  monitor.last
                    ? `${monitor.last.detail} · ${fmt(monitor.last.at)}${monitorLevel(monitor) === 'unknown' ? ' · ' + T.monStale : ''}`
                    : T.monNever),
                h('span', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' } },
                  monitor.acked ? h('span', { className: 'ops-chip' }, T.ack) : null,
                  monitor.mutedUntil && new Date(monitor.mutedUntil).getTime() > Date.now()
                    ? h('span', { className: 'ops-chip' }, `${T.mutedUntil} ${fmt(monitor.mutedUntil)}`)
                    : null,
                  monitorLevel(monitor) !== 'ok' && !monitor.acked
                    ? h('button', { className: 'ops-btn ops-btn-sm', disabled: p2Busy === 'ack:' + monitor.id, onClick: () => { void ackMonitorUi(monitor.id) } }, T.ack)
                    : null,
                  monitorLevel(monitor) !== 'ok' && !(monitor.mutedUntil && new Date(monitor.mutedUntil).getTime() > Date.now())
                    ? h('button', { className: 'ops-btn ops-btn-sm', disabled: p2Busy === 'ack:' + monitor.id, onClick: () => { void ackMonitorUi(monitor.id, 60) } }, T.mute1h)
                    : null,
                  h('button', { className: 'ops-btn ops-btn-sm', disabled: monBusy === 'test:' + monitor.id, onClick: () => { void testMonitor(monitor.id) } }, T.monCheck),
                  h('button', { className: 'ops-btn ops-btn-sm', onClick: () => editMonitor(monitor) }, T.monEdit),
                  h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void removeMonitor(monitor.id) } }, T.monRemove))))),

          h('div', { className: 'ops-chips', style: { marginTop: '10px' } },
            h('span', { className: 'ops-chip' }, T.monPreset),
            ...(T.monPresets || []).map(([name, preset]) => h('button', {
              key: name,
              className: 'ops-btn ops-btn-sm',
              onClick: () => { setMonEditId(''); setMonForm({ ...monForm, ...preset }) },
            }, name))),

          h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
            ...(T.monTypes || []).map(([value, label]) => h('button', {
              key: value,
              className: `ops-tab${monForm.type === value ? ' on' : ''}`,
              onClick: () => setMonForm({ ...monForm, type: value }),
            }, label))),
          h('p', { className: 'ops-sub', style: { margin: '6px 0 0' } }, (T.monTypeHint || {})[monForm.type] || ''),
          h('div', { className: 'ops-chips', style: { marginTop: '8px' } },
            monForm.type === 'script'
              ? h('select', { className: 'ops-input', style: { width: '110px' }, value: monForm.language || 'shell', onChange: e => setMonForm({ ...monForm, language: e.target.value }) },
                  h('option', { value: 'shell' }, 'shell'),
                  h('option', { value: 'python' }, 'python'),
                  h('option', { value: 'js' }, 'js'))
              : null,
            monForm.type === 'script'
              ? null
              : h('input', { className: 'ops-input', style: { flex: '1 1 220px' }, value: monForm.target, placeholder: L('https://example.com 或 127.0.0.1:3306', 'https://example.com or 127.0.0.1:3306'), onChange: e => setMonForm({ ...monForm, target: e.target.value }) }),
            h('input', { className: 'ops-input', style: { width: '130px' }, value: monForm.label, placeholder: T.monLabel, onChange: e => setMonForm({ ...monForm, label: e.target.value }) }),
            h('label', { className: 'ops-sub', style: { display: 'flex', gap: '6px', alignItems: 'center' } }, T.monInterval,
              h('input', { className: 'ops-input', type: 'number', min: 1, max: 1440, style: { width: '70px' }, value: monForm.intervalMinutes, onChange: e => setMonForm({ ...monForm, intervalMinutes: Number(e.target.value) }) })),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: monBusy === 'add', onClick: () => { void saveMonitor() } },
              monBusy === 'add' ? T.reading : (monEditId ? T.monSave : T.monAdd)),
            monEditId ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { setMonEditId(''); setMonForm({ type: 'http', target: '', label: '', intervalMinutes: 5, language: 'shell', script: '' }) } }, T.monCancel) : null),

          h('div', { className: 'ops-chips', style: { marginTop: '8px', flexWrap: 'wrap' } },
            h('span', { className: 'ops-chip' }, T.templates),
            h('select', { className: 'ops-input', style: { width: '180px' }, value: templateId, onChange: event => setTemplateId(event.target.value) },
              h('option', { value: '' }, T.templateNone),
              ...templates.map(template => h('option', { key: template.id, value: template.id }, `${template.name} (${template.items.length})`))),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: !templateId || monBusy === 'template', onClick: () => { void applyTemplateUi(false) } }, T.templateApplyHere),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: !templateId || monBusy === 'template', onClick: () => { void applyTemplateUi(true) } }, T.templateApplyAll),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: !templateId, onClick: () => { void removeTemplateUi() } }, T.templateDelete),
            h('button', { className: 'ops-btn ops-btn-sm', disabled: monitors.length === 0 || monBusy === 'template', onClick: () => { void saveAsTemplate() } }, T.templateSave)),

          monForm.type === 'script'
            ? h('div', { style: { marginTop: '8px' } },
                h('textarea', {
                  className: 'ops-input',
                  style: { minHeight: '120px', fontFamily: 'ui-monospace,Menlo,monospace', fontSize: '12px' },
                  value: monForm.script,
                  placeholder: '#!/bin/bash\ncurl -sf http://127.0.0.1/ >/dev/null || exit 1',
                  onChange: e => setMonForm({ ...monForm, script: e.target.value }),
                  spellCheck: false,
                }),
                h('p', { className: 'ops-sub', style: { margin: '4px 0 0' } }, T.monScriptHint))
            : null))

      const hostDetailView = (() => {
        const host = hosts.find(item => item.name === detailHost)
        if (!host) return h('p', { className: 'ops-empty' }, T.noHosts)
        const list = overview[host.name] || []
        const sample = list[list.length - 1] || null
        const st = statusOf(sample)
        const conn = conns[host.name]
        const uptimeText = sample?.uptimeSec
          ? (zh ? `${Math.floor(sample.uptimeSec / 86400)} 天 ${Math.floor((sample.uptimeSec % 86400) / 3600)} 小时` : `${Math.floor(sample.uptimeSec / 86400)}d ${Math.floor((sample.uptimeSec % 86400) / 3600)}h`)
          : '—'
        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
          h('div', { className: 'ops-card' },
            h('div', { className: 'ops-card-h' },
              h('span', null, h('i', { className: 'ops-dot ' + st.cls }), host.alias || host.name,
                host.alias ? h('span', { className: 'ops-dim', style: { marginLeft: '8px', fontWeight: 400 } }, host.name) : null),
              h('span', { className: st.cls === 'ok' ? 'ops-ok' : st.cls === 'warn' ? 'ops-warn' : 'ops-bad', style: { fontSize: '12px' } }, st.text)),
            h('div', { className: 'ops-card-b' },
              h('div', { className: 'ops-dim' },
                `${host.user ? host.user + '@' : ''}${host.host}:${host.port || 22}`,
                conn ? ` · ${conn.ok ? `${T.connected} ${conn.ms}ms` : T.disconnected}` : '',
                sample?.ts ? ` · ${T.lastSample} ${fmt(new Date(sample.ts).toISOString())}` : ''),
              h('div', { className: 'ops-nums' },
                h('div', { className: 'ops-num' }, h('b', null, pct(sample?.cpu)), h('span', null, T.cpu),
                  h('div', { className: 'ops-bar' }, h('i', { style: { width: Math.min(100, sample?.cpu ?? 0) + '%' } }))),
                h('div', { className: 'ops-num' }, h('b', null, pct(sample?.mem)), h('span', null, T.mem),
                  h('div', { className: 'ops-bar' }, h('i', { className: (sample?.mem ?? 0) >= 80 ? 'warn' : '', style: { width: Math.min(100, sample?.mem ?? 0) + '%' } }))),
                h('div', { className: 'ops-num' }, h('b', null, pct(sample?.disk)), h('span', null, T.disk),
                  h('div', { className: 'ops-bar' }, h('i', { className: (sample?.disk ?? 0) >= 90 ? 'bad' : (sample?.disk ?? 0) >= 75 ? 'warn' : '', style: { width: Math.min(100, sample?.disk ?? 0) + '%' } })))),
              h('div', { className: 'ops-chips' },
                h('span', { className: 'ops-dim' }, L('负载 ', 'load ') + (sample?.load1 ?? '—') + ' / ' + (sample?.load5 ?? '—') + ' / ' + (sample?.load15 ?? '—')),
                h('span', { className: 'ops-dim' }, L('进程 ', 'procs ') + (sample?.procs ?? '—')),
                h('span', { className: 'ops-dim' }, 'TCP ' + (sample?.tcp ?? '—')),
                h('span', { className: 'ops-dim' }, 'Swap ' + (sample?.swap ?? '—') + '%'),
                h('span', { className: 'ops-dim' }, L('已运行 ', 'up ') + uptimeText)),
              h('div', { className: 'ops-chips' },
                h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', onClick: () => { void askAi(host.name, '') } }, T.diagnose),
                h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('logs') }, T.tabs[5]),
                h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setDetailTab('terminal') }, T.tabs[7]),
                maintenanceUntil && new Date(maintenanceUntil).getTime() > Date.now()
                  ? h('span', { className: 'ops-chip ops-warn' }, `${T.maintenanceOn} · ${fmt(maintenanceUntil)}`)
                  : null,
                maintenanceUntil && new Date(maintenanceUntil).getTime() > Date.now()
                  ? h('button', { className: 'ops-btn ops-btn-sm', disabled: p2Busy === 'maint', onClick: () => { void setMaintenanceUi(0) } }, T.maintenanceOff)
                  : h('button', { className: 'ops-btn ops-btn-sm', disabled: p2Busy === 'maint', onClick: () => { void setMaintenanceUi(30) } }, T.maintenance30),
                maintenanceUntil && new Date(maintenanceUntil).getTime() > Date.now()
                  ? null
                  : h('button', { className: 'ops-btn ops-btn-sm', disabled: p2Busy === 'maint', onClick: () => { void setMaintenanceUi(120) } }, T.maintenance120),
                h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void loadBase(); void testHost(host.name) } }, T.test),
                (sample?.disk ?? 0) >= 85
                  ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void cleanupHost(host.name) } }, T.cleanup)
                  : null))),
          h('div', { style: { display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' } },
            h('span', { className: 'ops-dim' }, T.cpu), h(Spark, { rows: list, field: 'cpu' }),
            h('span', { className: 'ops-dim' }, T.mem), h(Spark, { rows: list, field: 'mem' }),
            h('span', { className: 'ops-dim' }, T.disk), h(Spark, { rows: list, field: 'disk' })),
          healthCard,
          certsCard,
          monitorsCard,
          servicesCard,
          diag && diag.host === host.name ? renderDiagCard({ diag, askAi, setDiag, setNotice, cleanupHost, doAction, setTab, setCHost }) : null)
      })()

      return hostDetailView
    }

    function Panel({ initialHosts = [], initialDetailHost = null, initialDetailTab = 'summary', initialUiMode = 'pro', initialSimpleMonitors = {}, initialOverview = {} } = {}) {
      const [tab, setTab] = React.useState(0)
      const [detailHost, setDetailHost] = React.useState(initialDetailHost)
      const [detailTab, setDetailTab] = React.useState(initialDetailTab)
      const [hosts, setHosts] = React.useState(initialHosts)
      const [config, setConfig] = React.useState({ enabled: true, intervalMinutes: 10, diskWarnPercent: 90, metricsMinutes: 5 })
      const [overview, setOverview] = React.useState(initialOverview)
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
      const [duPath, setDuPath] = React.useState('/')
      const [duRows, setDuRows] = React.useState(null)
      const [psSort, setPsSort] = React.useState('cpu')
      const [psRows, setPsRows] = React.useState(null)
      const [cleanPreview, setCleanPreview] = React.useState(null)
      const [loadingMap, setLoadingMap] = React.useState({})
      const markLoading = (key, value) => setLoadingMap(current => ({ ...current, [key]: value }))
      const [cleanBusyHost, setCleanBusyHost] = React.useState('')
      const [cleanSel, setCleanSel] = React.useState({ journal: true, paths: {} })
      const [cleanFilter, setCleanFilter] = React.useState({ q: '', source: '', age: '', size: '' })
      const [cleanBackupFile, setCleanBackupFile] = React.useState(null)
      const [backupBusy, setBackupBusy] = React.useState(false)
      const [cleanRunBusy, setCleanRunBusy] = React.useState(false)
      const [sslDomain, setSslDomain] = React.useState('')
      const [sslResult, setSslResult] = React.useState(null)
      const [conns, setConns] = React.useState({})
      const [term, setTerm] = React.useState(null)
      const [consoleCmd, setConsoleCmd] = React.useState('')
      const [consoleOut, setConsoleOut] = React.useState('')
      const [consoleHistory, setConsoleHistory] = React.useState([])
      const [aiModels, setAiModels] = React.useState({ providers: [], defaultSelection: null, aiEnabled: true, aiProvider: '', aiModel: '' })
      const [monitors, setMonitors] = React.useState([])
      const [monForm, setMonForm] = React.useState({ type: 'http', target: '', label: '', intervalMinutes: 5, language: 'shell', script: '' })
      const [monEditId, setMonEditId] = React.useState('')
      const [monDialog, setMonDialog] = React.useState(null)
      const [templates, setTemplates] = React.useState([])
      const [services, setServices] = React.useState([])
      const [uiMode, setUiMode] = React.useState(initialUiMode)
      const [alerts, setAlerts] = React.useState([])
      const [audit, setAudit] = React.useState([])
      const [info, setInfo] = React.useState(null)
      const [simpleMonitors, setSimpleMonitors] = React.useState(initialSimpleMonitors)
      const [simpleCtx, setSimpleCtx] = React.useState({})
      const [simpleNotice, setSimpleNotice] = React.useState('')
      const [maintenanceUntil, setMaintenanceUntil] = React.useState(null)
      const [p2Busy, setP2Busy] = React.useState('')
      const [templateId, setTemplateId] = React.useState('')
      const [monBusy, setMonBusy] = React.useState('')
      const [health, setHealth] = React.useState(null)
      const [certs, setCerts] = React.useState([])
      const [opBusy, setOpBusy] = React.useState('')
      const [opOut, setOpOut] = React.useState('')
      const [histPath, setHistPath] = React.useState('/etc/nginx/nginx.conf')
      const [histList, setHistList] = React.useState([])
      const [histDiff, setHistDiff] = React.useState(null)
      const [channels, setChannels] = React.useState([])
      const [channelForm, setChannelForm] = React.useState({ type: 'feishu', name: L('飞书群', 'Feishu group'), url: '', events: ['critical', 'warning'] })
      const [chBusy, setChBusy] = React.useState('')
      const [adding, setAdding] = React.useState(false)
      const [confirmState, setConfirmState] = React.useState(null)
      const [taskJobs, setTaskJobs] = React.useState([])
      const [refreshTick, setRefreshTick] = React.useState(0)
      const [logRequest, setLogRequest] = React.useState(null)
      const taskJobsRef = React.useRef(taskJobs)
      React.useEffect(() => { taskJobsRef.current = taskJobs }, [taskJobs])
      const anyJobRunning = taskJobs.some(job => job.status === 'running')

      /** Promise 版确认框，替代会阻塞渲染的 window.confirm。 */
      const confirmDialog = React.useCallback((options = {}) => new Promise((resolve) => {
        setConfirmState({ ...options, value: '', resolve })
      }), [])

      const trackJob = React.useCallback((snapshot) => {
        if (!snapshot || !snapshot.id) return null
        setTaskJobs(list => [...list.filter(job => job.id !== snapshot.id), { ...snapshot, title: snapshot.label || L('任务', 'task') }])
        return snapshot
      }, [])

      const loadBase = React.useCallback(async () => {
        try {
          const data = await api('hosts')
          setHosts(data.hosts || [])
          try { const c = await api('conn'); setConns(c.connections || {}) } catch { /* optional */ }
          const conf = await api('config')
          if (conf.config) {
            setConfig(conf.config)
            setUiMode(conf.config.uiMode === 'simple' ? 'simple' : 'pro')
            setQuickText((conf.config.quickCommands || []).join('\n'))
          }
          setError('')
          return data.hosts || []
        } catch (e) { setError(String(e.message || e)); return [] }
      }, [])

      React.useEffect(() => { void loadBase() }, [loadBase])

      // 后台任务（备份/恢复/清理/发布）每 2 秒问一次进度，不阻塞界面。
      React.useEffect(() => {
        if (!anyJobRunning) return
        let alive = true
        const tick = async () => {
          const running = taskJobsRef.current.filter(job => job.status === 'running')
          for (const job of running) {
            try {
              const data = await api(`job?id=${encodeURIComponent(job.id)}`, {}, 15_000)
              if (!alive) return
              setTaskJobs(list => list.map(item => item.id === job.id ? { ...item, ...data } : item))
              if (data.status === 'done') {
                setNotice(`${job.label || L('任务', 'task')} 已完成`)
                if (job.kind === 'backup' || job.kind === 'restore') setRefreshTick(tick => tick + 1)
                if (job.kind === 'deploy') setRefreshTick(tick => tick + 1)
              } else if (data.status === 'failed') {
                setError(`${job.label || L('任务', 'task')} 失败：${data.error || L('未知错误', 'unknown error')}`)
              }
            } catch { /* 下一轮再试 */ }
          }
        }
        const timer = setInterval(() => { void tick() }, 2000)
        return () => { alive = false; clearInterval(timer) }
      }, [anyJobRunning])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          if (confirmState) { confirmState.resolve(false); setConfirmState(null); return }
          if (cleanPreview) { setCleanPreview(null); return }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [confirmState, cleanPreview])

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

      const loadDu = async (path) => {
        const target = path ?? duPath
        setBusy('du')
        try {
          const data = await api('du', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, path: target }) }, timeoutFor('action'))
          setDuRows(data.rows || []); setDuPath(data.path || target); setError('')
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const loadPs = async (sort) => {
        const key = sort ?? psSort
        setBusy('ps')
        try {
          const data = await api(`ps?host=${encodeURIComponent(cHost || hosts[0]?.name)}&sort=${key}`, {}, timeoutFor('action'))
          setPsRows(data.rows || []); setPsSort(key); setError('')
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const killPid = async (pid) => {
        const ok = await confirmDialog({ title: T.end, message: `${T.confirmKill} PID ${pid}？`, danger: true })
        if (!ok) return
        setBusy('kill:' + pid)
        try {
          const data = await api('kill', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, pid, signal: 'TERM', confirm: true }) }, timeoutFor('action'))
          setNotice(data.ok ? `PID ${pid} 已发送 TERM` : (data.stderr || 'failed'))
          setTimeout(() => setNotice(''), 3000)
          await loadPs()
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const checkSsl = async () => {
        if (!sslDomain.trim()) { setError(T.domain); return }
        setBusy('ssl')
        try {
          const data = await api('ssl', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, domain: sslDomain.trim() }) }, timeoutFor('action'))
          setSslResult(data)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const testHost = async (name) => {
        setBusy('test:' + name)
        try {
          const data = await api('test', { method: 'POST', body: JSON.stringify({ host: name }) }, timeoutFor('action'))
          setConns({ ...conns, [name]: { ok: data.ok, ms: data.ms, at: new Date().toISOString(), error: data.error } })
          if (!data.ok) setError(`${name}: ${data.error || 'connection failed'}`)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const installKeyOn = async (name) => {
        setBusy('key:' + name)
        try {
          const data = await api('install-key', { method: 'POST', body: JSON.stringify({ host: name }) }, timeoutFor('action'))
          setNotice(data.ok ? `公钥已安装（authorized_keys 共 ${data.keys ?? '?'} 条）` : (data.error || 'failed'))
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const runConsole = async (options = {}) => {
        const command = consoleCmd.trim()
        if (!command) return
        setBusy('console')
        try {
          const payload = { command, hosts: [cHost || hosts[0]?.name] }
          if (options.confirm) payload.confirm = true
          const data = await api('exec', { method: 'POST', body: JSON.stringify(payload) }, timeoutFor('action'))
          if (data?.needsConfirm) {
            const ok = await confirmDialog({
              title: L('这条命令会改动服务器', 'This command changes the server'),
              message: (data.reasons || []).join('；') || L('命令可能造成不可逆的破坏，确认后才会执行。', 'This can be irreversible. It runs only after you confirm.'),
              details: [{ k: L('命令', 'Command'), v: command }],
              okText: L('仍然执行', 'Run anyway'),
              danger: true,
            })
            if (ok) await runConsole({ confirm: true })
            return
          }
          const row = (data.results || [])[0]
          setConsoleOut(row ? (row.ok ? row.stdout || '(no output)' : `exit ${row.code}\n${row.stderr || ''}${row.hint ? '\n\n建议：' + row.hint : ''}`) : 'no result')
          setConsoleHistory([command, ...consoleHistory.filter(item => item !== command)].slice(0, 20))
        } catch (e) { setConsoleOut(String(e.message || e)) } finally { setBusy('') }
      }

      const openTerm = async () => {
        if (busy === 'term' || term?.id) return
        setBusy('term')
        try {
          const data = await api('term/open', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, cols: 120, rows: 30 }) }, 30_000)
          setTerm({ id: data.id, output: '', offset: 0, closed: false })
          setTimeout(() => { const el = document.getElementById('ops-term'); if (el) el.focus() }, 400)
          setError('')
        } catch (e) { setError(String(e.message || e)) } finally { setBusy('') }
      }

      const closeTerm = async () => {
        if (term?.id) { try { await api('term/close', { method: 'POST', body: JSON.stringify({ id: term.id }) }) } catch {} }
        setTerm(null)
      }

      const sendKey = async (data) => {
        if (!term?.id) return
        try { await api('term/input', { method: 'POST', body: JSON.stringify({ id: term.id, data }) }, 15_000) } catch (e) { setError(String(e.message || e)) }
      }

      React.useEffect(() => {
        if (!term?.id) return
        let offset = 0
        let alive = true
        let closed = false
        const timer = setInterval(async () => {
          if (!alive || closed) return
          try {
            const data = await api(`term/poll?id=${encodeURIComponent(term.id)}&since=${offset}`, {}, 15_000)
            if (!alive) return
            if (data.error) { closed = true; setTerm(current => (current ? { ...current, closed: true } : null)); return }
            if (typeof data.offset === 'number') offset = data.offset
            if (data.data) {
              setTerm(current => (current
                ? { ...current, output: (current.output + data.data).slice(-60_000), closed: Boolean(data.closed) }
                : null))
            }
            if (data.closed) closed = true
          } catch { /* retry next tick */ }
        }, 400)
        return () => { alive = false; clearInterval(timer) }
      }, [term?.id])

      // Overview: latest sample per host.
      React.useEffect(() => {
        if (hosts.length === 0) return
        if (!detailHost && tab !== 0) return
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
      }, [tab, hosts, detailHost])


      React.useEffect(() => {
        if (tab !== 1) return
        void (async () => {
          try {
            const [alertData, infoData] = await Promise.all([
              api('alerts?limit=5', {}, 20_000).catch(() => ({ entries: [] })),
              api('info', {}, 15_000).catch(() => null),
            ])
            setAlerts(alertData.entries || [])
            if (infoData) setInfo(infoData)
          } catch { /* keep empty */ }
        })()
      }, [tab])

      React.useEffect(() => {
        if (tab !== 0 || hosts.length === 0) return
        void (async () => {
          try {
            const [alertData, auditData, infoData] = await Promise.all([
              api('alerts?limit=6', {}, 20_000).catch(() => ({ entries: [] })),
              api('audit?limit=6', {}, 20_000).catch(() => ({ entries: [] })),
              api('info', {}, 15_000).catch(() => null),
            ])
            setAlerts(alertData.entries || [])
            setAudit(auditData.entries || [])
            if (infoData) setInfo(infoData)
            const pairs = await Promise.all(hosts.map(async host => {
              try { const data = await api(`monitors?host=${encodeURIComponent(host.name)}`, {}, 25_000); return [host.name, data.monitors || []] } catch { return [host.name, []] }
            }))
            setSimpleMonitors(Object.fromEntries(pairs))
          } catch { /* keep empty */ }
        })()
      }, [uiMode, tab, hosts])

      React.useEffect(() => {
        if (tab !== 2 || detailHost) return
        void (async () => {
          try { setAiModels(await api('ai-models', {}, 15_000)) } catch { /* optional */ }
          void loadChannels()
          markLoading('audit', true)
          void api('audit?limit=20', {}, 20_000).then(data => setAudit(data.entries || [])).catch(() => {}).finally(() => markLoading('audit', false))
        })()
      }, [tab, detailHost])

      // Inventory (config + apps tabs).
      const focusTerm = () => { const el = document.getElementById('ops-term'); if (el) el.focus() }

      const {
        aiIntent, setAiIntent, aiResult, setAiResult, aiBusy, setAiBusy, aiMode, setAiMode, aiDraft, setAiDraft,
        quickText, setQuickText, askQuestion, setAskQuestion, askBusy, setAskBusy, askLog, setAskLog, chatNotice, setChatNotice,
        askHost, copyText, runNeedsConfirm, generateCommand, aiFill, runGenerated,
      } = useAiSession({
        api, term, sendKey, focusTerm, setBusy, setError, setNotice, confirmDialog, timeoutFor,
        host: cHost || hosts[0]?.name,
      })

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
        if (!detailHost || (detailTab !== 'config' && detailTab !== 'apps')) return
        const host = cHost || hosts[0]?.name
        if (!host) return
        void loadInv(host, false)
      }, [detailHost, detailTab, cHost, hosts, loadInv])

      const doAction = async (kind, name, action, hostOverride) => {
        if (action !== 'logs') {
          const ok = await confirmDialog({ title: action === 'restart' ? T.restart : action, message: `${T.end} ${name}？`, details: [{ k: T.name, v: name }, { k: L('动作', 'Action'), v: action }], danger: true })
          if (!ok) return
        }
        const key = `act:${kind}:${name}:${action}`
        setBusy(key)
        setOutput(action === 'logs' ? T.reading : '…')
        try {
          const data = await api('app', { method: 'POST', body: JSON.stringify({ host: hostOverride || cHost || hosts[0]?.name, kind, name, action, confirm: true }) }, timeoutFor('action'))
          setOutput(data.ok ? (data.stdout || data.stderr || 'ok') : `${data.stderr || 'failed'}${data.hint ? '\n\n建议：' + data.hint : ''}`)
        } catch (e) { setOutput(String(e.message || e)) } finally { setBusy('') }
      }

      const cleanupHost = async (name) => {
        const ok = await confirmDialog({ title: T.cleanup, message: T.cleanDetail || `${T.cleanup}：${name}`, details: [{ k: T.name, v: name }], danger: true })
        if (!ok) return
        try {
          const data = await api('cleanup', { method: 'POST', body: JSON.stringify({ host: name, confirm: true }) }, 30_000)
          if (data?.job) {
            trackJob(data.job)
            setNotice(L('清理已在后台开始，完成后会提示', 'Cleanup started in the background; you will be notified.'))
          } else {
            setNotice(data.ok ? `${T.freed} ${data.before}% → ${data.after}%` : (data.error || 'failed'))
            if (uiMode === 'simple') setHostCtx(name, { phase: data.ok ? 'ok' : 'fail', message: data.ok ? `磁盘已从 ${data.before}% 降到 ${data.after}%` : (data.error || T.stillBad) })
          }
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) }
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
        const ok = await confirmDialog({ title: T.saveFile, message: T.editHint, details: [{ k: L('文件', 'File'), v: fileState.path }] })
        if (!ok) return
        setFileState({ ...fileState, busy: true })
        try {
          const data = await api('file', { method: 'POST', body: JSON.stringify({ host: cHost || hosts[0]?.name, path: fileState.path, content: fileState.content, confirm: true }) }, timeoutFor('action') * 2)
          setFileState({ ...fileState, busy: false, msg: data.ok ? `${T.saved2}（${data.backup}）` : (data.error || 'failed') })
        } catch (e) { setFileState({ ...fileState, busy: false, msg: String(e.message || e) }) }
      }

      const saveConfig = async () => {
        setOpBusy('save')
        try {
          const payload = {
            ...config,
            quickCommands: quickText.split('\n').map(line => line.trim()).filter(Boolean),
            aiEnabled: aiModels.aiEnabled !== false,
            aiProvider: aiModels.aiProvider || '',
            aiModel: aiModels.aiModel || '',
            uiMode,
          }
          const data = await api('config', { method: 'POST', body: JSON.stringify(payload) })
          if (data.config) setConfig(data.config)
          setNotice(T.saved)
          setTimeout(() => setNotice(''), 1500)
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
        const ok = await confirmDialog({ title: T.remove, message: `${T.remove} ${name}？`, details: [{ k: T.name, v: name }], danger: true })
        if (!ok) return
        try { await api('hosts', { method: 'POST', body: JSON.stringify({ action: 'remove', name }) }); await loadBase() }
        catch (e) { setError(String(e.message || e)) }
      }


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

      const subTabs = [
        ['summary', T.tabs[0]],
        ['monitor', T.tabs[1]],
        ['config', T.tabs[2]],
        ['apps', T.tabs[3]],
        ['logs', T.tabs[5]],
        ['files', T.tabs[6]],
        ['terminal', T.tabs[7]],
        ['backups', T.backups],
        ['cron', T.cron],
        ['deploy', T.deploy],
      ]

      const monitorSuggestions = (() => {
        if (!inv) return []
        const existing = new Set((monitors || []).map(item => `${item.type}|${item.target}`))
        const items = []
        for (const row of inv.services || []) {
          const unit = String(row).trim().split(/\s+/)[0]
          if (!unit || !isBusinessService(unit)) continue
          const known = (inv.apps || []).find(app => app.kind === 'service' && app.name === unit)
          items.push({ type: 'service', target: unit, label: known?.alias || known?.display || serviceLabel(row) || unit })
        }
        for (const port of inv.portsParsed || []) {
          if (!port?.port) continue
          if (!BUSINESS_PORTS.has(Number(port.port)) && !isBusinessService(port.process)) continue
          items.push({ type: 'port', target: `127.0.0.1:${port.port}`, label: `${port.process || L('端口', 'Port')} :${port.port}` })
        }
        for (const line of inv.nginx || []) {
          const match = String(line).match(/server_name\s+([^;]+);/)
          if (!match) continue
          for (const domain of match[1].split(/\s+/).filter(value => value && value !== '_' && !value.includes('localhost'))) {
            items.push({ type: 'http', target: `https://${domain}`, label: domain })
          }
        }
        const seen = new Set()
        return items.filter(item => {
          const key = `${item.type}|${item.target}`
          if (existing.has(key) || seen.has(key)) return false
          seen.add(key)
          return true
        })
      })()

      const termKey = (event) => {
        if (!term?.id) return
        if (aiMode) {
          if (event.key === 'Escape') { event.preventDefault(); setAiMode(false); setAiDraft(''); return }
          if (event.key === 'Enter') { event.preventDefault(); void aiFill(aiDraft); return }
          if (event.key === 'Backspace') { event.preventDefault(); setAiDraft(current => current.slice(0, -1)); return }
          if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
            event.preventDefault(); setAiDraft(current => current + event.key); return
          }
          return
        }
        if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault(); setAiMode(true); setAiDraft(''); return
        }
        const map = {
          Enter: '\r', Backspace: '\x7f', Tab: '\t', Escape: '\x1b',
          ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D',
          Home: '\x1b[H', End: '\x1b[F', Delete: '\x1b[3~', PageUp: '\x1b[5~', PageDown: '\x1b[6~',
        }
        let data
        if (map[event.key]) data = map[event.key]
        else if (event.ctrlKey && event.key.length === 1) data = String.fromCharCode(event.key.toUpperCase().charCodeAt(0) - 64)
        else if (!event.metaKey && !event.altKey && event.key.length === 1) data = event.key
        if (data === undefined) return
        event.preventDefault()
        void sendKey(data)
      }

      const loadChannels = async () => {
        markLoading('channels', true)
        try { const data = await api('channels', {}, 20_000); setChannels(data.channels || []) } catch { setChannels([]) }
        finally { markLoading('channels', false) }
      }

      const saveChannel = async () => {
        if (!/^https?:\/\//.test(channelForm.url.trim())) { setError(T.channelUrl); return }
        setChBusy('add')
        try {
          const data = await api('channels', { method: 'POST', body: JSON.stringify(channelForm) }, 20_000)
          setChannels(data.channels || [])
          setChannelForm({ type: 'feishu', name: L('飞书群', 'Feishu group'), url: '', events: ['critical', 'warning'] })
        } catch (e) { setError(String(e.message || e)) } finally { setChBusy('') }
      }

      const testChannelUi = async (id) => {
        setChBusy('test:' + id)
        try {
          const result = await api('channels', { method: 'POST', body: JSON.stringify({ action: 'test', id }) }, 20_000)
          setNotice(result.ok ? T.channelSent : `发送失败：HTTP ${result.status || '?'}`)
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) } finally { setChBusy('') }
      }

      const removeChannelUi = async (id) => {
        const ok = await confirmDialog({ title: T.channelRemove, message: T.channelRemove + '？', danger: true })
        if (!ok) return
        try {
          const data = await api('channels', { method: 'POST', body: JSON.stringify({ action: 'remove', id }) })
          setChannels(data.channels || [])
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const loadHealth = async (host) => {
        if (!host) return
        setOpBusy('health')
        try { setHealth(await api(`health?host=${encodeURIComponent(host)}`, {}, 60_000)) }
        catch (e) { setError(String(e.message || e)) }
        finally { setOpBusy('') }
      }

      const loadCerts = async (host) => {
        if (!host) return
        markLoading('certs', true)
        try { const data = await api(`certs?host=${encodeURIComponent(host)}`, {}, 60_000); setCerts(data.certs || []) }
        catch { setCerts([]) }
        finally { markLoading('certs', false) }
      }

      const renewCertsNow = async (dryRun) => {
        setOpBusy('renew')
        try {
          const data = await api('certs', { method: 'POST', body: JSON.stringify({ host: dhost(), dryRun }) }, 10 * 60_000)
          setOpOut(data.output || '')
          setNotice(dryRun ? L('预演完成', 'Dry run finished') : L('续期命令已执行', 'Renewal command executed'))
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const loadHistory = async () => {
        if (!histPath.trim()) return
        setOpBusy('history')
        try {
          const data = await api(`file-history?path=${encodeURIComponent(histPath.trim())}&host=${encodeURIComponent(dhost())}`, {}, 30_000)
          setHistList(data.backups || [])
          setHistDiff(null)
        } catch (e) { setError(String(e.message || e)) } finally { setOpBusy('') }
      }

      const showDiff = async (backup) => {
        try {
          const data = await api('file-history', { method: 'POST', body: JSON.stringify({ host: dhost(), path: histPath.trim(), backup }) }, 30_000)
          setHistDiff({ backup, diff: data.diff || L('(无差异)', '(no diff)') })
        } catch (e) { setError(String(e.message || e)) }
      }

      const restoreVersion = async (backup) => {
        const ok = await confirmDialog({ title: T.fileRestore, message: `${T.fileRestore}？`, details: [{ k: L('文件', 'File'), v: histPath.trim() }, { k: L('版本', 'Version'), v: backup }], danger: true })
        if (!ok) return
        try {
          const data = await api('file-history', { method: 'POST', body: JSON.stringify({ host: dhost(), path: histPath.trim(), action: 'restore', backup }) }, 60_000)
          setNotice(data.ok ? L('已回滚', 'Rolled back') : L('回滚失败', 'Rollback failed'))
          setTimeout(() => setNotice(''), 3000)
          await loadHistory()
        } catch (e) { setError(String(e.message || e)) }
      }

      const loadServicesUi = async (host) => {
        markLoading('services', true)
        try { const data = await api(`services?host=${encodeURIComponent(host)}`, {}, 30_000); setServices(data.services || []) } catch { setServices([]) }
        finally { markLoading('services', false) }
      }

      const loadMaintenance = async (host) => {
        try { const data = await api(`maintenance?host=${encodeURIComponent(host)}`, {}, 20_000); setMaintenanceUntil(data.until || null) } catch { setMaintenanceUntil(null) }
      }

      const setMaintenanceUi = async (minutes) => {
        setP2Busy('maint')
        try {
          const data = await api('maintenance', { method: 'POST', body: JSON.stringify({ host: dhost(), minutes }) }, 20_000)
          setMaintenanceUntil(data.until || null)
          setNotice(minutes ? `${T.maintenanceOn}（${minutes} 分钟）` : T.maintenanceOff)
          setTimeout(() => setNotice(''), 3000)
        } catch (e) { setError(String(e.message || e)) } finally { setP2Busy('') }
      }

      const createServiceUi = async () => {
        if (monitors.length === 0) return
        const name = window.prompt(T.serviceName, '网站')
        if (!name) return
        setP2Busy('svc')
        try {
          const data = await api('services', { method: 'POST', body: JSON.stringify({ host: dhost(), name, ids: monitors.map(item => item.id) }) }, 30_000)
          setServices(data.services || [])
        } catch (e) { setError(String(e.message || e)) } finally { setP2Busy('') }
      }

      const removeServiceUi = async (id) => {
        const ok = await confirmDialog({ title: T.serviceRemove, message: T.serviceRemove + '？', danger: true })
        if (!ok) return
        try {
          const data = await api('services', { method: 'POST', body: JSON.stringify({ host: dhost(), action: 'remove', id }) }, 20_000)
          setServices(data.services || [])
        } catch (e) { setError(String(e.message || e)) }
      }

      const ackMonitorUi = async (id, minutes) => {
        setP2Busy('ack:' + id)
        try {
          await api('ack', { method: 'POST', body: JSON.stringify({ host: dhost(), id, minutes }) }, 20_000)
          await loadMonitors(dhost())
          setNotice(minutes ? T.mute1h : T.ackHint)
          setTimeout(() => setNotice(''), 3000)
        } catch (e) { setError(String(e.message || e)) } finally { setP2Busy('') }
      }

      const loadTemplatesUi = async () => {
        try { const data = await api('templates', {}, 20_000); setTemplates(data.templates || []) } catch { setTemplates([]) }
      }

      const addSuggestions = async (items) => {
        if (!items.length) return
        setMonBusy('suggest')
        try {
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: dhost(), action: 'bulk', items }) }, 120_000)
          setMonitors(data.monitors || [])
          const skipped = (data.skipped || []).length
          setNotice(`新增 ${(data.created || []).length} 项${skipped ? `，${skipped} 项已存在` : ''}`)
          setTimeout(() => setNotice(''), 4000)
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const saveAsTemplate = async () => {
        if (monitors.length === 0) return
        const name = window.prompt(T.templateName, `${dhost()} 监控`)
        if (!name) return
        setMonBusy('template')
        try {
          const items = monitors.map(item => ({ type: item.type, target: item.target, label: item.label, intervalMinutes: item.intervalMinutes, maxAttempts: item.maxAttempts, script: item.script, language: item.language }))
          const data = await api('templates', { method: 'POST', body: JSON.stringify({ action: 'save', name, items }) }, 30_000)
          setTemplates(data.templates || [])
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const applyTemplateUi = async (all) => {
        if (!templateId) return
        setMonBusy('template')
        try {
          const hosts = all ? hosts.map(item => item.name) : [dhost()]
          const data = await api('templates', { method: 'POST', body: JSON.stringify({ action: 'apply', id: templateId, hosts }) }, 300_000)
          const created = (data.results || []).reduce((sum, row) => sum + (row.created || []).length, 0)
          setNotice(`${T.templateApplied}：新增 ${created} 项`)
          setTimeout(() => setNotice(''), 4000)
          await loadMonitors(dhost())
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const removeTemplateUi = async () => {
        if (!templateId) return
        const ok = await confirmDialog({ title: T.templateDelete, message: T.templateDelete + '？', danger: true })
        if (!ok) return
        try {
          const data = await api('templates', { method: 'POST', body: JSON.stringify({ action: 'remove', id: templateId }) }, 20_000)
          setTemplates(data.templates || [])
          setTemplateId('')
        } catch (e) { setError(String(e.message || e)) }
      }

      const loadMonitors = async (host) => {
        markLoading('monitors', true)
        if (!host) return
        try {
          const data = await api(`monitors?host=${encodeURIComponent(host)}`, {}, 20_000)
          setMonitors(data.monitors || [])
        } catch { setMonitors([]) }
        finally { markLoading('monitors', false) }
      }

      const saveMonitor = async () => {
        const needsScript = monForm.type === 'script'
        if (needsScript ? !monForm.script.trim() : !monForm.target.trim()) {
          setError(needsScript ? T.monScript : T.monTarget)
          return
        }
        setMonBusy('add')
        try {
          const payload = monEditId
            ? { host: detailHost || cHost, action: 'update', id: monEditId, ...monForm }
            : { host: detailHost || cHost, ...monForm }
          const data = await api('monitors', { method: 'POST', body: JSON.stringify(payload) }, 45_000)
          setMonitors(data.monitors || [])
          setMonForm({ type: 'http', target: '', label: '', intervalMinutes: 5, language: 'shell', script: '' })
          setMonEditId('')
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const editMonitor = (monitor) => {
        setMonEditId(monitor.id)
        setMonForm({
          type: monitor.type,
          target: monitor.target || '',
          label: monitor.label || '',
          intervalMinutes: monitor.intervalMinutes || 5,
          language: monitor.language || 'shell',
          script: monitor.script || '',
        })
      }

      const testMonitor = async (id) => {
        const monitor = monitors.find(item => item.id === id) || { id }
        setMonBusy('test:' + id)
        try {
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: detailHost || cHost, action: 'test', id }) }, 45_000)
          setMonDialog({ monitor, result: data.result, hints: data.hints || [], diag: null })
          await loadMonitors(detailHost || cHost)
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const diagnoseMonitorUi = async (id) => {
        setMonBusy('diag:' + id)
        try {
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: detailHost || cHost, action: 'diagnose', id }) }, 60_000)
          setMonDialog(current => (current ? { ...current, diag: data } : current))
        } catch (e) { setError(String(e.message || e)) } finally { setMonBusy('') }
      }

      const removeMonitor = async (id) => {
        const ok = await confirmDialog({ title: T.monRemove, message: T.monRemove + '？', danger: true })
        if (!ok) return
        try {
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: detailHost || cHost, action: 'remove', id }) })
          setMonitors(data.monitors || [])
        } catch (e) { setError(String(e.message || e)) }
      }

      const loadLogUsage = async () => {
        try { const data = await api(`log-usage?host=${encodeURIComponent(cHost || hosts[0]?.name)}`, {}, 90_000); setLogUsageData(data) }
        catch { setLogUsageData(null) }
      }

      const openCleanPreview = async (host) => {
        const target = host || cHost || hosts[0]?.name || ''
        setCleanBusyHost(target)
        try {
          const data = await api(`cleanup-preview?host=${encodeURIComponent(host || cHost || hosts[0]?.name)}`, {}, 90_000)
          const paths = {}
          for (const file of data.files || []) paths[file.path] = true
          setCleanSel({ journal: (data.journal?.freedMb ?? 0) > 0, paths })
          setCleanBackupFile(null)
          setCleanFilter({ q: '', source: '', age: '', size: '' })
          setCleanPreview(data)
        } catch (e) { setError(String(e.message || e)) } finally { setCleanBusyHost('') }
      }

      const selectedLogPaths = () => Object.keys(cleanSel.paths).filter(path => cleanSel.paths[path])

      const backupSelected = async () => {
        const paths = selectedLogPaths()
        if (!paths.length) { setError(T.cleanNothingSelected); return }
        setBackupBusy(true)
        try {
          const data = await api('log-backup', { method: 'POST', body: JSON.stringify({ host: cleanPreview.host, paths }) }, 300_000)
          if (!data.ok) throw new Error(data.error || 'backup failed')
          setCleanBackupFile(data)
          setNotice(`${T.cleanBackupDone}：${data.path}（${data.sizeMb} MB）`)
          setTimeout(() => setNotice(''), 6000)
        } catch (e) { setError(String(e.message || e)) } finally { setBackupBusy(false) }
      }

      const downloadBackup = async () => {
        if (!cleanBackupFile) return
        await downloadFileTo({
          host: cHost || hosts[0]?.name,
          path: cleanBackupFile.path,
          name: cleanBackupFile.path.split('/').pop(),
          setBusy: setBackupBusy,
          setProgress: () => {},
          setError,
        })
      }

      const confirmClean = async () => {
        if (!cleanPreview) return
        setCleanRunBusy(true)
        try {
          const paths = selectedLogPaths()
          if (!paths.length && !cleanSel.journal) { setError(T.cleanNothingSelected); return }
          const data = await api('cleanup', { method: 'POST', body: JSON.stringify({ host: cleanPreview.host, confirm: true, paths, includeJournal: cleanSel.journal }) }, 30_000)
          if (data?.job) {
            trackJob(data.job)
            setNotice(L('清理已在后台开始，完成后会提示', 'Cleanup started in the background; you will be notified.'))
          } else {
            setNotice(T.logCleanResult.replace('{0}', data.freedMb ?? 0).replace('{1}', data.before ?? '?').replace('{2}', data.after ?? '?'))
          }
          setTimeout(() => setNotice(''), 5000)
          setCleanPreview(null)
        } catch (e) { setError(String(e.message || e)) } finally { setCleanRunBusy(false) }
      }

      const [logUsageData, setLogUsageData] = React.useState(null)

      const dhost = () => detailHost || cHost

      const openHost = (name) => {
        setDetailHost(name)
        setCHost(name)
        setDetailTab('summary')
        void loadMonitors(name)
        void loadTemplatesUi()
        void loadServicesUi(name)
        void loadMaintenance(name)
        void loadHealth(name)
        void loadCerts(name)
      }

      const ackAlert = async (alert) => {
        try {
          await api('alerts', { method: 'POST', body: JSON.stringify({ at: alert.at, message: alert.message }) }, 15_000)
          setAlerts(current => current.map(item => (item.at === alert.at && item.message === alert.message ? { ...item, acked: true } : item)))
        } catch (e) { setError(String(e.message || e)) }
      }

      const copyDiagnostics = async () => {
        try {
          await navigator.clipboard.writeText(diagnosticsText())
          setChatNotice(T.fbCopied)
          setTimeout(() => setChatNotice(''), 3000)
        } catch { setError(diagnosticsText()) }
      }

      const copyReport = async (host, state) => {
        const failing = state.failing.map(item => `- ${item.label || item.target}：${item.last?.detail || L('异常', 'error')}`).join('\n')
        const recent = alerts.slice(0, 3).map(alert => `- ${alert.message}（${fmt(alert.at)}）`).join('\n')
        const text = [
          `【运维异常】${host.alias || host.name}（${host.name}）`,
          state.unreachable ? '现象：暂时联系不上服务器（网络或 SSH 不通），业务状态未知' : '现象：',
          state.unreachable ? '' : failing,
          `时间：${fmt(new Date().toISOString())}`,
          info ? `版本：v${info.version}` : '',
          recent ? `最近提醒：\n${recent}` : '',
          L('（由 dsh-ops-kit 生成）', '(generated by dsh-ops-kit)'),
        ].filter(Boolean).join('\n')
        try {
          await navigator.clipboard.writeText(text)
          setSimpleNotice(T.reportCopied)
          setTimeout(() => setSimpleNotice(''), 3000)
        } catch { setError(text) }
      }

      const diagnosticsText = () => {
        const failing = hosts.map(host => {
          const samples = overview[host.name] || []
          const sample = samples[samples.length - 1]
          return `${host.name}${sample ? `（磁盘 ${sample.disk ?? '—'}% · 内存 ${sample.mem ?? '—'}%）` : ''}`
        })
        const recent = alerts.slice(0, 3).map(alert => `- ${alert.message}（${fmt(alert.at)}）`).join('\n')
        return [
          T.fdTitle,
          `${T.fbProblem}:`,
          '',
          `版本: v${info?.version || '?'} · 界面: ${uiMode === 'simple' ? L('简单模式', 'Simple mode') : L('专业模式', 'Pro mode')} · 平台: ${navigator.platform || '?'}`,
          `时间: ${fmt(new Date().toISOString())}`,
          `主机(${hosts.length}): ${failing.join('；') || L('无', 'none')}`,
          recent ? `最近提醒:\n${recent}` : '',
          error ? `当前错误: ${error}` : '',
          L('（由 dsh-ops-kit 生成，不含密码、密钥和日志内容）', '(generated by dsh-ops-kit; no passwords, keys or logs)'),
        ].filter(Boolean).join('\n')
      }

      const recheckHost = async (host) => {
        setHostCtx(host.name, { phase: 'checking', message: T.checkingNow })
        try {
          await loadBase()
          try {
            const fresh = await api(`monitors?host=${encodeURIComponent(host.name)}`, {}, 30_000)
            setSimpleMonitors(current => ({ ...current, [host.name]: fresh.monitors || [] }))
          } catch { /* keep old list */ }
          setHostCtx(host.name, { phase: 'ok', message: T.recovered })
          setTimeout(() => setSimpleCtx(current => {
            const next = { ...current }
            delete next[host.name]
            return next
          }), 4000)
        } catch (e) {
          setHostCtx(host.name, { phase: 'fail', message: `${T.stillBad}（${String(e.message || e)}）` })
        }
      }

      const recheckOne = async (host, item) => {
        setHostCtx(host.name, { phase: 'checking', message: T.checkingNow })
        try {
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: host.name, action: 'test', id: item.id }) }, 60_000)
          const ok = data.result?.ok !== false
          setHostCtx(host.name, { phase: ok ? 'ok' : 'fail', message: ok ? T.recovered : T.stillBad })
          await (async () => {
            try { const fresh = await api(`monitors?host=${encodeURIComponent(host.name)}`, {}, 25_000); setSimpleMonitors(current => ({ ...current, [host.name]: fresh.monitors || [] })) } catch { /* ignore */ }
          })()
        } catch (e) { setHostCtx(host.name, { phase: 'fail', message: `${T.stillBad}（${String(e.message || e)}）` }) }
      }

      const restartWebFor = async (host, monitor) => {
        if (!monitor) {
          setNotice(T.contactDev)
          return
        }
        const ok = await confirmDialog({ title: T.actionRestartWeb, message: T.actionRestartHint, danger: true })
        if (!ok) return
        setHostCtx(host.name, { phase: 'restarting', message: T.restarting })
        try {
          await api('service', { method: 'POST', body: JSON.stringify({ host: host.name, service: monitor.target, action: 'restart', confirm: true }) }, timeoutFor('action'))
          setHostCtx(host.name, { phase: 'checking', message: T.checking })
          await new Promise(resolve => setTimeout(resolve, 4000))
          const data = await api('monitors', { method: 'POST', body: JSON.stringify({ host: host.name, action: 'test', id: monitor.id }) }, 60_000)
          const ok = data.result?.ok !== false
          setHostCtx(host.name, { phase: ok ? 'ok' : 'fail', message: ok ? T.recovered : T.stillBad })
          try { const fresh = await api(`monitors?host=${encodeURIComponent(host.name)}`, {}, 25_000); setSimpleMonitors(current => ({ ...current, [host.name]: fresh.monitors || [] })) } catch { /* ignore */ }
        } catch (e) {
          setHostCtx(host.name, { phase: 'fail', message: `${T.stillBad}（${String(e.message || e)}）` })
        }
      }

      const sectionList = (title, rows, render) => h('div', { className: 'ops-card' },
        h('div', { className: 'ops-card-h' }, h('span', null, title), h('span', { className: 'ops-chip' }, String(rows.length))),
        rows.length === 0 ? h('p', { className: 'ops-empty' }, T.empty)
          : h('div', { className: 'ops-list' }, ...rows.map((row, i) => h('div', { key: i, className: 'ops-row', style: { gridTemplateColumns: '1fr' } },
              h('span', { className: 'ops-mono', title: String(row) }, render ? render(row) : String(row))))))


      const setHostCtx = (name, value) => setSimpleCtx(current => ({ ...current, [name]: value }))

      const simpleHostState = (host) => {
        const list = simpleMonitors[host.name] || []
        const failing = list.filter(item => item.lastOk === false)
        const samples = overview[host.name] || []
        const sample = samples[samples.length - 1] || null
        const disk = Number(sample?.disk ?? 0)
        const unreachable = list.some(item => item.suppressed === true || /主机不可达/.test(item.last?.detail || ''))
        const lastAt = list.reduce((latest, item) => {
          const at = new Date(item.last?.at || 0).getTime()
          return at > latest ? at : latest
        }, 0)
        const machineOk = !unreachable && disk < 95
        let level = 'ok'
        if (unreachable || disk >= 95) level = 'bad'
        else if (failing.length > 0 || disk >= 85) level = 'warn'
        return { list, failing, sample, disk, level, unreachable, machineOk, lastAt }
      }

      const suggestionFor = (item) => {
        const text = `${item.label || ''} ${item.target || ''}`
        if (/mysql|redis|3306|6379|数据库/i.test(text)) return { text: L('数据存储异常，建议联系开发', 'Storage looks unhealthy; contact your developer.'), action: 'contact' }
        if (item.type === 'http' || /nginx|httpd|apache/i.test(text)) return { text: L('网站服务异常，可以先尝试重启网站服务', 'The web service looks unhealthy; try restarting it.'), action: 'restart', monitor: item }
        if (item.type === 'service') return { text: L('服务已停止，可以先尝试重启服务', 'The service is stopped; try restarting it.'), action: 'restart', monitor: item }
        return { text: L('可以先重新检查一次；仍然异常请联系开发', 'Try checking again; if it still fails, contact your developer.'), action: 'recheck', monitor: item }
      }

      const switchMode = async (next) => {
        const previous = uiMode
        setUiMode(next)
        if (next === 'simple') { setDetailHost(null); setTab(0) }
        try {
          await api('config', { method: 'POST', body: JSON.stringify({ uiMode: next }) }, 15_000)
        } catch (e) {
          setUiMode(previous)
          setError(String(e.message || e))
        }
      }

      const quickCommands = (Array.isArray(config.quickCommands) && config.quickCommands.length > 0)
        ? config.quickCommands
        : ['df -h', 'free -h', 'uptime', 'systemctl --failed', 'docker ps', 'tail -n 30 /var/log/messages']

      const subBody = detailHost
        ? ({ monitor: h(MonitorTab, { hosts, detailHost, detailTab, loadingMap, markLoading, setError }), config: h(ConfigTab, { busy, cHost, detailHost, histDiff, histList, histPath, hosts, inv, loadHistory, loadInv, monitorSuggestions, monitors, opBusy, restoreVersion, sectionList, services, setCHost, setHistPath, showDiff }), apps: h(AppsTab, { addSuggestions, busy, cHost, config, confirmDialog, detailHost, doAction, fileState, hosts, inv, loadInv, monBusy, monitorSuggestions, openFile, output, saveFile, setError, setCHost, setDetailTab, setFileState, setLogRequest }), logs: h(LogsTab, { host: cHost || hosts[0]?.name, notice, logRequest, picker: detailHost ? null : hostPicker(hosts, cHost, setCHost), setError, setNotice, timeoutFor, onInventoryRefresh: loadInv, config, logUsageData, loadLogUsage, openCleanPreview, cleanBusyHost, cleanRunBusy, backupBusy }), files: h(FilesTab, { host: cHost || hosts[0]?.name, picker: detailHost ? null : hostPicker(hosts, cHost, setCHost), setError, setNotice, confirmDialog, timeoutFor }), terminal: h(TerminalTab, { host: cHost || hosts[0]?.name, picker: detailHost ? null : hostPicker(hosts, cHost, setCHost), term, setTerm, openTerm, closeTerm, busy, aiMode, aiDraft, quickCommands, termKey, sendKey, focusTerm, generateCommand, runGenerated, aiResult, setAiResult, aiIntent, setAiIntent, aiBusy, setAiMode, setAiDraft, askLog, error, output, consoleCmd, setConsoleCmd, consoleOut, consoleHistory, runConsole }), backups: h(BackupsTab, { host: dhost(), confirmDialog, trackJob, setError, refreshTick }), cron: h(CronTab, { host: dhost(), setError, loadingMap, markLoading, refreshTick }), deploy: h(DeployTab, { host: dhost(), trackJob, setError, loadingMap, refreshTick }) }[detailTab] || h(HostDetailTab, { ackAlert: ackAlert, ackMonitorUi: ackMonitorUi, addHost: addHost, addSuggestions: addSuggestions, adding: adding, aiBusy: aiBusy, aiDraft: aiDraft, aiIntent: aiIntent, aiMode: aiMode, aiModels: aiModels, aiResult: aiResult, alerts: alerts, applyTemplateUi: applyTemplateUi, askAi: askAi, askBusy: askBusy, askHost: askHost, askLog: askLog, askQuestion: askQuestion, audit: audit, backupBusy: backupBusy, backupSelected: backupSelected, busy: busy, cHost: cHost, certs: certs, chBusy: chBusy, channelForm: channelForm, channels: channels, chatNotice: chatNotice, cleanBackupFile: cleanBackupFile, cleanBusyHost: cleanBusyHost, cleanPreview: cleanPreview, cleanRunBusy: cleanRunBusy, cleanSel: cleanSel, cleanupHost: cleanupHost, closeTerm: closeTerm, config: config, confirmClean: confirmClean, confirmDialog: confirmDialog, conns: conns, consoleCmd: consoleCmd, consoleHistory: consoleHistory, consoleOut: consoleOut, copyDiagnostics: copyDiagnostics, copyReport: copyReport, copyText: copyText, countOf: countOf, createServiceUi: createServiceUi, detailHost: detailHost, detailTab: detailTab, dhost: dhost, diag: diag, diagnoseMonitorUi: diagnoseMonitorUi, diagnosticsText: diagnosticsText, doAction: doAction, downloadBackup: downloadBackup, editMonitor: editMonitor, editName: editName, error: error, fileState: fileState, focusTerm: focusTerm, form: form, generateCommand: generateCommand, health: health, histDiff: histDiff, histList: histList, histPath: histPath, hosts: hosts, info: info, installKeyOn: installKeyOn, inv: inv, loadBase: loadBase, loadCerts: loadCerts, loadChannels: loadChannels, loadHealth: loadHealth, loadHistory: loadHistory, loadInv: loadInv, loadLogUsage: loadLogUsage, loadMaintenance: loadMaintenance, loadMonitors: loadMonitors, loadServicesUi: loadServicesUi, loadTemplatesUi: loadTemplatesUi, loadingMap: loadingMap, logRequest: logRequest, logUsageData: logUsageData, maintenanceUntil: maintenanceUntil, markLoading: markLoading, metricBox: metricBox, monBusy: monBusy, monEditId: monEditId, monForm: monForm, monitorSuggestions: monitorSuggestions, monitors: monitors, notice: notice, opBusy: opBusy, opOut: opOut, openCleanPreview: openCleanPreview, openFile: openFile, openHost: openHost, openTerm: openTerm, output: output, overview: overview, p2Busy: p2Busy, quickText: quickText, recheckHost: recheckHost, recheckOne: recheckOne, refreshTick: refreshTick, removeChannelUi: removeChannelUi, removeHost: removeHost, removeMonitor: removeMonitor, removeServiceUi: removeServiceUi, removeTemplateUi: removeTemplateUi, renewCertsNow: renewCertsNow, restartWebFor: restartWebFor, restoreVersion: restoreVersion, runConsole: runConsole, runGenerated: runGenerated, runNeedsConfirm: runNeedsConfirm, saveAsTemplate: saveAsTemplate, saveChannel: saveChannel, saveConfig: saveConfig, saveFile: saveFile, saveMonitor: saveMonitor, sectionList: sectionList, selectedLogPaths: selectedLogPaths, sendKey: sendKey, services: services, setAdding: setAdding, setAiDraft: setAiDraft, setAiIntent: setAiIntent, setAiMode: setAiMode, setAiModels: setAiModels, setAlerts: setAlerts, setAskQuestion: setAskQuestion, setBackupBusy: setBackupBusy, setCHost: setCHost, setCerts: setCerts, setChBusy: setChBusy, setChannelForm: setChannelForm, setChannels: setChannels, setChatNotice: setChatNotice, setCleanBackupFile: setCleanBackupFile, setCleanBusyHost: setCleanBusyHost, setCleanPreview: setCleanPreview, setCleanRunBusy: setCleanRunBusy, setCleanSel: setCleanSel, setConfig: setConfig, setConsoleCmd: setConsoleCmd, setDetailHost: setDetailHost, setDetailTab: setDetailTab, setDiag: setDiag, setEditName: setEditName, setError: setError, setFileState: setFileState, setForm: setForm, setHealth: setHealth, setHistDiff: setHistDiff, setHistList: setHistList, setHistPath: setHistPath, setHostCtx: setHostCtx, setLogRequest: setLogRequest, setLogUsageData: setLogUsageData, setMaintenanceUi: setMaintenanceUi, setMaintenanceUntil: setMaintenanceUntil, setMonBusy: setMonBusy, setMonDialog: setMonDialog, setMonEditId: setMonEditId, setMonForm: setMonForm, setMonitors: setMonitors, setNotice: setNotice, setOpBusy: setOpBusy, setOpOut: setOpOut, setP2Busy: setP2Busy, setQuickText: setQuickText, setServices: setServices, setSimpleCtx: setSimpleCtx, setSimpleMonitors: setSimpleMonitors, setSimpleNotice: setSimpleNotice, setTab: setTab, setTemplateId: setTemplateId, setTemplates: setTemplates, setTerm: setTerm, setUiMode: setUiMode, showDiff: showDiff, simpleCtx: simpleCtx, simpleHostState: simpleHostState, simpleMonitors: simpleMonitors, simpleNotice: simpleNotice, startEdit: startEdit, statusOf: statusOf, suggestionFor: suggestionFor, switchMode: switchMode, tab: tab, templateId: templateId, templates: templates, term: term, testChannelUi: testChannelUi, testHost: testHost, testMonitor: testMonitor, timeoutFor: timeoutFor, trackJob: trackJob, uiMode: uiMode }))
        : null

      const topTabs = [[0, T.tabs[0]], [1, T.tabs[8]], [2, T.tabs[9]]]

      const body = detailHost ? subBody : [h(OverviewTab, { ackAlert, alerts, askAi, backupBusy, busy, cleanBusyHost, cleanRunBusy, cleanupHost, config, confirmDialog, conns, copyDiagnostics, copyReport, countOf, diag, diagnosticsText, doAction, error, hosts, info, loadBase, metricBox, monitors, openCleanPreview, openHost, overview, recheckHost, recheckOne, restartWebFor, sectionList, setAdding, setAlerts, setCHost, setChatNotice, setDetailHost, setDiag, setError, setHostCtx, setNotice, setSimpleCtx, setSimpleMonitors, setSimpleNotice, setTab, setUiMode, simpleCtx, simpleHostState, simpleMonitors, simpleNotice, statusOf, suggestionFor, switchMode, timeoutFor, uiMode }), h(AssistantTab, { picker: hostPicker(hosts, cHost, setCHost), askLog, askQuestion, setAskQuestion, askBusy, askHost, chatNotice, copyText, runNeedsConfirm, copyDiagnostics }), h(SettingsTab, { adding, aiModels, audit, busy, chBusy, channelForm, channels, config, editName, form, health, hosts, info, loadingMap, notice, tab, uiMode, addHost, installKeyOn, removeChannelUi, removeHost, saveChannel, saveConfig, startEdit, testChannelUi, testHost, setAdding, setAiModels, setChannelForm, setConfig, setEditName, setForm, quickText, setQuickText, switchMode })][tab]

      const header = h('div', { className: 'ops-top' },
        h('div', null,
          h('h1', { className: 'ops-title' }, detailHost ? (hosts.find(item => item.name === detailHost)?.alias || detailHost) : T.title),
          h('p', { className: 'ops-sub' }, detailHost ? L('这台服务器的全部信息', 'Everything about this server') : (uiMode === 'simple' ? T.simpleSub : T.sub))),
        h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } },
          busy || opBusy ? h('span', { className: 'ops-dim' }, '⏳ ' + (busy === 'scan' ? T.rescanning : busy === 'logs' ? T.reading : T.loading)) : null,
          h('button', {
            className: 'ops-btn ops-btn-sm',
            title: T.modeHint,
            onClick: () => { void switchMode(uiMode === 'simple' ? 'pro' : 'simple') },
          }, uiMode === 'simple' ? T.switchToPro : T.switchToSimple),
          detailHost
            ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { setDetailHost(null); void loadBase() } }, L('← 返回所有服务器', '← All servers'))
            : h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void loadBase(); if (detailHost) void loadInv(cHost || detailHost, true) } }, T.refresh)))

      const nav = detailHost
        ? h('div', { className: 'ops-tabs' }, ...subTabs.map(([key, label]) =>
            h('button', { key, className: `ops-tab${detailTab === key ? ' on' : ''}`, onClick: () => setDetailTab(key) }, label)))
        : h('div', { className: 'ops-tabs' }, ...topTabs.map(([index, label]) =>
            h('button', { key: label, className: `ops-tab${tab === index ? ' on' : ''}`, onClick: () => setTab(index) }, label)))


      const monitorDialogView = monDialog ? h('div', {
        className: 'ops-modal-mask',
        onClick: () => setMonDialog(null),
      },
        h('div', { className: 'ops-modal', onClick: event => event.stopPropagation() },
          h('div', { className: 'ops-modal-h' },
            h('span', { className: 'ops-modal-title' }, `${monDialog.monitor.label || monDialog.monitor.target || monDialog.monitor.type}`),
            h('button', { className: 'ops-modal-x', onClick: () => setMonDialog(null) }, '✕')),
          h('div', {
            className: monDialog.result?.ok ? 'ops-result-ok' : monDialog.result?.level === 'warn' ? 'ops-warn' : 'ops-result-bad',
            style: { fontSize: '15px', marginBottom: '10px' },
          }, monDialog.result?.ok ? `✓ ${T.monOk}`
            : monDialog.result?.level === 'warn' ? `△ ${T.monWarn}`
              : monDialog.result?.level === 'unknown' ? `? ${T.monUnknown}`
                : `✕ ${T.monCrit}`),
          h('div', { className: 'ops-modal-row' }, h('b', null, L('类型', 'Type')), h('span', null,
            `${(T.monTypeShort || {})[monDialog.monitor.type] || monDialog.monitor.type}${monDialog.monitor.language ? ' · ' + monDialog.monitor.language : ''}`)),
          h('div', { className: 'ops-modal-row' }, h('b', null, L('目标', 'Target')), h('span', { className: 'ops-mono' }, monDialog.monitor.target || (monDialog.monitor.script ? L('（脚本）', '(script)') : '—'))),
          h('div', { className: 'ops-modal-row' }, h('b', null, L('详情', 'Details')), h('span', null, monDialog.result?.detail || '—')),
          h('div', { className: 'ops-modal-row' }, h('b', null, T.monResult), h('span', null,
            `${monDialog.result?.ms ?? '—'}ms · ${T.monChecked} ${monDialog.result?.at ? fmt(monDialog.result.at) : '—'}`)),
          !monDialog.result?.ok && monDialog.hints.length
            ? h('div', { style: { marginTop: '12px' } },
                h('div', { className: 'ops-sub', style: { marginBottom: '6px' } }, T.monHint),
                ...monDialog.hints.map((hint, index) => h('div', { key: index, style: { fontSize: '13px', lineHeight: 1.8 } }, `· ${hint}`)))
            : null,
          !monDialog.result?.ok
            ? h('div', { className: 'ops-chips', style: { marginTop: '12px' } },
                h('button', {
                  className: 'ops-btn ops-btn-primary ops-btn-sm',
                  disabled: monBusy === 'diag:' + monDialog.monitor.id,
                  onClick: () => { void diagnoseMonitorUi(monDialog.monitor.id) },
                }, monBusy === 'diag:' + monDialog.monitor.id ? T.monDiaging : T.monDiag))
            : null,
          monDialog.diag
            ? h('div', { style: { marginTop: '14px' } },
                h('div', { className: 'ops-sub', style: { marginBottom: '6px' } }, T.monDiagTitle),
                ...monDialog.diag.checks.map((check, index) => h('div', { key: index, style: { marginBottom: '10px' } },
                  h('div', { className: check.ok ? 'ops-ok' : 'ops-warn', style: { fontSize: '12.5px' } }, `${check.ok ? '✓' : '·'} ${check.label}`),
                  h('pre', { className: 'ops-pre', style: { maxHeight: '180px', marginTop: '4px' } }, check.output))))
            : null,
          h('div', { className: 'ops-chips', style: { marginTop: '14px', justifyContent: 'flex-end' } },
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setMonDialog(null) }, T.monClose)))) : null

      const cleanFiles = cleanPreview ? filterCleanFiles(cleanPreview.files, cleanFilter) : []
      const cleanFilteredMb = cleanFiles.reduce((sum, file) => sum + (Number(file.sizeMb) || 0), 0)
      const cleanSources = [...new Set((cleanPreview?.files || []).map(file => file.source).filter(Boolean))]
      const cleanSelectedFreed = cleanPreview
        ? (cleanSel.journal ? (cleanPreview.journal?.freedMb || 0) : 0)
          + (cleanPreview.files || []).filter(file => cleanSel.paths[file.path]).reduce((sum, file) => sum + (file.sizeMb || 0), 0)
        : 0

      const busyMessage = cleanBusyHost ? T.ovPreview : backupBusy ? T.ovBackup : cleanRunBusy ? T.ovClean : ''
      const busyOverlay = busyMessage
        ? h('div', { className: 'ops-modal-mask' },
            h('div', { className: 'ops-modal ops-busy', style: { width: 'min(340px, 100%)' } },
              h('div', { className: 'ops-spinner' }),
              h('div', { style: { marginTop: '12px', fontSize: '13px' } }, busyMessage)))
        : null

      const cleanPreviewView = cleanPreview ? h('div', { className: 'ops-modal-mask', onClick: () => setCleanPreview(null) },
        h('div', { className: 'ops-modal', style: { width: 'min(900px, 100%)' }, onClick: event => event.stopPropagation() },
          h('div', { className: 'ops-modal-h' },
            h('span', { className: 'ops-modal-title' }, `${T.cleanPreviewTitle} · ${cleanPreview.host}`),
            h('button', { className: 'ops-modal-x', onClick: () => setCleanPreview(null) }, '✕')),
          h('div', { className: 'ops-modal-row' }, h('b', null, T.cleanWillFree), h('span', { className: 'ops-ok' }, sizeOfMb(cleanSelectedFreed) || '0 MB')),
          h('div', { className: 'ops-chips', style: { margin: '4px 0 8px' } },
            h('button', {
              className: 'ops-btn ops-btn-sm',
              onClick: () => {
                const paths = {}
                for (const file of cleanFiles) paths[file.path] = true
                setCleanSel({ journal: (cleanPreview.journal?.freedMb ?? 0) > 0, paths })
              },
            }, T.cleanSelectAll),
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setCleanSel({ journal: false, paths: {} }) }, T.cleanClear)),
          cleanPreview.journal?.freedMb
            ? h('label', { className: 'ops-modal-row', style: { cursor: 'pointer' } },
                h('input', {
                  type: 'checkbox', checked: cleanSel.journal,
                  onChange: e => setCleanSel(current => ({ ...current, journal: e.target.checked })),
                }),
                h('b', { style: { marginLeft: '6px' } }, T.cleanJournalRow),
                h('span', null, `${cleanPreview.journal.currentMb} MB → ${cleanPreview.journal.capMb} MB（释放 ${cleanPreview.journal.freedMb} MB）`))
            : null,
          cleanPreview.files?.length
            ? h('div', { style: { marginTop: '8px' } },
                h('div', { className: 'ops-chips', style: { margin: '2px 0 8px' } },
                  h('input', {
                    className: 'ops-input',
                    style: { width: '220px' },
                    placeholder: L('按路径搜索', 'Search path'),
                    value: cleanFilter.q,
                    onChange: e => setCleanFilter({ ...cleanFilter, q: e.target.value }),
                  }),
                  h('select', {
                    className: 'ops-input', style: { width: '150px' }, value: cleanFilter.source,
                    onChange: e => setCleanFilter({ ...cleanFilter, source: e.target.value }),
                  },
                    h('option', { value: '' }, L('全部来源', 'All sources')),
                    ...cleanSources.map(source => h('option', { key: source, value: source }, source))),
                  h('select', {
                    className: 'ops-input', style: { width: '140px' }, value: cleanFilter.age,
                    onChange: e => setCleanFilter({ ...cleanFilter, age: e.target.value }),
                  },
                    h('option', { value: '' }, L('全部日期', 'Any date')),
                    h('option', { value: '30' }, L('30 天以前', 'Older than 30d')),
                    h('option', { value: '90' }, L('90 天以前', 'Older than 90d')),
                    h('option', { value: '180' }, L('180 天以前', 'Older than 180d'))),
                  h('select', {
                    className: 'ops-input', style: { width: '130px' }, value: cleanFilter.size,
                    onChange: e => setCleanFilter({ ...cleanFilter, size: e.target.value }),
                  },
                    h('option', { value: '' }, L('全部大小', 'Any size')),
                    h('option', { value: '1' }, '≥ 1 MB'),
                    h('option', { value: '10' }, '≥ 10 MB'),
                    h('option', { value: '100' }, '≥ 100 MB')),
                  h('span', { className: 'ops-dim', style: { fontSize: '12px' } },
                    L(`显示 ${cleanFiles.length} / ${(cleanPreview.files || []).length} 个，共 ${sizeOfMb(cleanFilteredMb) || '0 MB'}`,
                      `Showing ${cleanFiles.length} / ${(cleanPreview.files || []).length}, ${sizeOfMb(cleanFilteredMb) || '0 MB'}`))),
                h('div', { className: 'ops-sub', style: { marginBottom: '4px' } }, `${T.cleanFilesRow}（${cleanFiles.length} 个，共 ${sizeOfMb(cleanFilteredMb) || '0 MB'}）`),
                h('div', { className: 'ops-fm-tablewrap', style: { maxHeight: '38vh' } },
                  h('table', { className: 'ops-fm-table' },
                    h('thead', null, h('tr', null,
                      h('th', { style: { width: '28px' } }), h('th', null, T.cleanColFile), h('th', null, T.cleanColSource),
                      h('th', null, T.cleanColSize), h('th', null, T.cleanColAge), h('th', null, T.cleanColOwner))),
                    h('tbody', null, ...cleanFiles.map(file => h('tr', { key: file.path },
                      h('td', null, h('input', {
                        type: 'checkbox', checked: Boolean(cleanSel.paths[file.path]),
                        onChange: () => setCleanSel(current => {
                          const next = { ...current.paths }
                          if (next[file.path]) delete next[file.path]
                          else next[file.path] = true
                          return { ...current, paths: next }
                        }),
                      })),
                      h('td', { className: 'ops-mono', style: { fontSize: '11.5px' } }, file.path),
                      h('td', null, file.source),
                      h('td', null, sizeOfMb(file.sizeMb) || '0 MB'),
                      h('td', null, fmt(file.at)),
                      h('td', null, file.owner)))))))
            : h('p', { className: 'ops-empty' }, T.cleanNothing),
          h('p', { className: 'ops-sub', style: { margin: '10px 0 0', fontSize: '12px' } }, T.cleanImpact),
          cleanBackupFile
            ? h('p', { className: 'ops-ok', style: { margin: '8px 0 0', fontSize: '12px' } }, `${T.cleanBackupDone}：${cleanBackupFile.path}（${cleanBackupFile.sizeMb} MB）`)
            : null,
          h('div', { className: 'ops-chips', style: { marginTop: '14px', justifyContent: 'flex-end' } },
            h('button', { className: 'ops-btn ops-btn-sm', disabled: backupBusy || cleanRunBusy, onClick: () => { void backupSelected() } }, backupBusy ? T.backingUp : T.cleanBackup),
            cleanBackupFile
              ? h('button', { className: 'ops-btn ops-btn-sm', onClick: () => { void downloadBackup() } }, T.cleanDownloadBackup)
              : null,
            h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setCleanPreview(null) }, T.cleanCancel),
            h('button', { className: 'ops-btn ops-btn-primary ops-btn-sm', disabled: backupBusy || cleanRunBusy, onClick: () => { void confirmClean() } }, cleanRunBusy ? T.cleaning : T.cleanConfirm)))) : null

      const taskTray = taskJobs.length
        ? h('div', { className: 'ops-jobs', role: 'status', 'aria-live': 'polite' },
            taskJobs.slice(-3).map(job => h('div', { key: job.id, className: `ops-jobs-item ${job.status}` },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                job.status === 'running' ? h('span', { className: 'ops-spinner ops-spinner-sm' }) : h('span', null, job.status === 'done' ? '✅' : '⚠️'),
                h('span', { style: { flex: 1, fontSize: 12 } }, `${job.title}${job.status === 'running' ? L(' · 进行中', ' · running') : job.status === 'done' ? L(' · 完成', ' · done') : L(' · 失败', ' · failed')}`),
                h('button', { className: 'ops-copy', 'aria-label': L('关闭任务', 'Dismiss'), onClick: () => setTaskJobs(list => list.filter(item => item.id !== job.id)) }, '✕')),
              job.status === 'failed' ? h('div', { className: 'ops-err', style: { fontSize: 11, marginTop: 4 } }, job.error) : null)))
        : null

      const confirmView = confirmState ? (() => {
        const close = (value) => {
          const resolve = confirmState.resolve
          setConfirmState(null)
          resolve(value)
        }
        return h('div', { className: 'ops-modal-mask', onClick: () => close(false) },
          h('div', { className: 'ops-modal', role: 'dialog', 'aria-modal': 'true', style: { width: 'min(520px, 100%)' }, onClick: event => event.stopPropagation() },
            h('div', { className: 'ops-modal-h' },
              h('span', { className: 'ops-modal-title' }, confirmState.title || L('请确认', 'Please confirm')),
              h('button', { className: 'ops-modal-x', 'aria-label': L('关闭', 'Close'), onClick: () => close(false) }, '✕')),
            h('div', { style: { padding: '4px 14px 0' } },
              confirmState.message ? h('p', { style: { margin: '0 0 10px', fontSize: 13, lineHeight: 1.7 } }, confirmState.message) : null,
              Array.isArray(confirmState.details) && confirmState.details.length
                ? h('dl', { className: 'ops-details' },
                    confirmState.details.map((row, index) => h('div', { key: index }, h('dt', null, row.k), h('dd', null, String(row.v ?? '')))))
                : null,
              confirmState.prompt
                ? h('input', {
                    className: 'ops-input',
                    type: confirmState.secret ? 'password' : 'text',
                    placeholder: confirmState.prompt,
                    value: confirmState.value || '',
                    onChange: event => setConfirmState(current => (current ? { ...current, value: event.target.value } : current)),
                  })
                : null),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 14px 14px' } },
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => close(false) }, T.cancel),
              h('button', { className: `ops-btn ops-btn-sm ${confirmState.danger ? 'ops-btn-danger' : 'ops-btn-primary'}`, onClick: () => close(confirmState.prompt ? (confirmState.value || '') : true) },
                confirmState.okText || L('确定', 'OK')))))
      })() : null

      return h('div', { className: 'ops-page' },
        h('style', null, CSS),
        header,
        nav,
        error
          ? h('div', { className: 'ops-errbar', role: 'alert' },
              h('span', { style: { flex: 1 } }, error),
              h('button', { className: 'ops-btn ops-btn-sm', onClick: () => setError('') }, T.close))
          : null,
        body,
        monitorDialogView,
        cleanPreviewView,
        confirmView,
        taskTray,
        busyOverlay)
    }

    /** Keeps a render error visible instead of leaving an empty page. */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      render() {
        if (this.state.error) {
          return h('div', { style: { padding: '20px', color: 'var(--dsw-alias-danger,#ff6b6b)', fontSize: '13px', lineHeight: 1.7 } },
            h('div', { style: { fontWeight: 600, marginBottom: '6px' } }, L('OPC-运维工作台 渲染失败', 'OPC Ops Workbench failed to render')),
            h('pre', { style: { whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace,Menlo,monospace', fontSize: '12px' } },
              String(this.state.error?.stack || this.state.error?.message || this.state.error)))
        }
        return this.props.children
      }
    }

    function PanelRoot() {
      return h(Boundary, null, h(Panel))
    }

    function apply(ctx) {
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: PANEL, order: 7, label: () => LABEL[zh ? 'zh' : 'en'],
      }, Icon))
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL }, PanelRoot))
    }

    return { isPlugin: true, inject: ['slots'], apply, __test: { PanelRoot, Panel, isBusinessService, sizeOfMb, rateText, filterCleanFiles, MonitorTab, BackupsTab, CronTab, DeployTab, FilesTab, LogsTab, AssistantTab, TerminalTab, SettingsTab, ConfigTab, AppsTab, OverviewTab, HostDetailTab, Chart } }
  },
})
