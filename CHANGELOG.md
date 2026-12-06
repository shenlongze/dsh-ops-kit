# Changelog

## 0.4.18 — 2026-12-06

- **日志清理预览支持筛选**：按路径搜索、来源（网站服务/应用日志/系统…）、
  日期（30/90/180 天以前）、大小（≥1/10/100 MB）组合过滤；显示「N / 总数」，
  全选只作用于筛选结果。
- 体积显示统一格式化：`8061.899999999999 MB` → `7.9 GB`，小于 1 MB 显示 KB。
- 新增 `filterCleanFiles` 与对应测试（37 项）。

## 0.4.17 — 2026-12-06

- **状态标签真正变绿**：`.ops-chip` 的灰色规则把 `.ops-ok` 覆盖了，所以上次改完
  看不出来。现在用 `.ops-chip.ops-ok/.ops-warn/.ops-bad` 提高优先级，正常为绿色、
  异常为红色，并加同色圆点与淡色底。
- 三个仪表盘列加 `min-width:0` / 图表 `max-width:100%`，防止第三张图被挤出可视区。

## 0.4.16 — 2026-12-06

- **简单模式改为仪表盘**：CPU / 内存 / 磁盘 各一张卡片，大号百分比 + 进度条 +
  6 小时大图（复用专业模式 `Chart`，带阈值线和悬停数值），不再是小曲线。
- **状态标签着色**：存储空间、网站、数据存储、业务服务 正常显示绿色，
  异常显示红色（之前是灰色文字）。
- 剩余内存 / 磁盘剩余 / 网络速率仍以标签形式放在图上方。

## 0.4.15 — 2026-12-06

- **重排简单模式主机卡片**：CPU/内存/磁盘 改成三个紧凑数据格，
  百分比、进度条和迷你曲线放在同一格内（原来是大空盒子 + 下方单独一列小曲线，
  横向拉得很散）。
- 存储/网站/数据存储/业务服务/运行时长 从竖排行改为一行状态标签，减少空白。
- `Spark` 支持自适应宽度（`fluid`），供数据格内使用。
- 测试调整：断言数据格 class。36 项。

## 0.4.14 — 2026-12-06

- 采样补充绝对值：`memTotalMb` / `memAvailMb` / `diskTotalMb` / `diskFreeMb`
  （`df -P /` 同时取总量与可用量）。
- 简单模式新增一行数据：**剩余内存**、**磁盘剩余**、**网络 ↓/↑ 速率**。
- 专业模式主机卡片信息行也补上「剩余内存 / 磁盘剩余」。
- 旧采样没有这些字段，下一次巡检（≤5 分钟）后出现。
- 新增测试：三项数据渲染、格式化函数。36 项。

## 0.4.13 — 2026-12-06

- **简单模式补充可见数据**：主机卡片顶部新增 CPU / 内存 / 磁盘 三个数值卡片
  （百分比 + 进度条，超阈值变色），下方加「最近 6 小时走势」三条迷你曲线。
  之前简单模式只有「充足/正常」这类文字结论，信息太少。
- 状态判定、按钮与文案保持简单模式原有风格。
- 测试补充：简单模式渲染出数值卡片（34 项）。

## 0.4.12 — 2026-12-06

- **简单模式不再把「一项检查失败」说成「出问题了」**：机器本身正常
  （CPU/内存/磁盘 OK、能连上）时，只有监控检查失败 → 显示「需要留意」，
  并补一句「服务器本身正常，只是有 N 项检查没通过」。
- 专业模式主机卡片：状态旁显示「N 项检查未通过」；趋势图改为按行排列
  （之前 CPU/内存/磁盘 标签和曲线会错位换行）。
- 「最近提醒」按内容合并：同样内容显示 `×N` 和最新时间，点「知道了」一次清掉整组。
- 概览页在两种模式下都会加载监控摘要（主机卡片需要它）。
- 新增测试：状态语义（机器正常 + 检查失败 → 需要留意）、趋势图布局。34 项。

## 0.4.11 — 2026-12-06

- **修复重复告警**：`loadState` 只返回 `hosts/lastRunAt`，把 `monitorAlertAt`、
  `monitorSuppressed`、`monitorLastRun`、`lastMetricsAt` 等字段丢了，导致
  监控告警的 30 分钟冷却失效、每分钟重复提醒。现在保留完整状态。
- 简单模式「最近提醒」里的文案也去掉「（退出码 2）」这类技术尾巴。
- 新增测试：`loadState` 保留告警冷却字段（32 项）。

## 0.4.10 — 2026-12-06

- **修复模式切换不一致**：设置页里的「简单/专业模式」按钮原来只改本地状态，
  不落盘、也不退出主机详情页，切完状态会错乱。现在统一走 `switchMode`：
  保存配置、切到简单模式时退回概览并收起详情；保存失败会回滚。
- **简单模式文案去技术尾巴**：检查失败的原因会去掉「（退出码 2）」这类内容。
- 新增测试：简单/专业模式按钮与页面一致、设置页不再绕过 `switchMode`。测试 29 → 31。

## 0.4.9 — 2026-12-06

- **修复磁盘读写采样**：`/proc/diskstats` 列取错了（`$3` 是设备名、`$7` 是读耗时），
  导致 `ioRead` 恒为 0、`ioWrite` 是毫秒数。改为按整块设备累加扇区（`$6`/`$10`）×512，
  并排除分区（`sda1`、`nvme0n1p1`）与 loop/ram 设备。
- 旧采样仍是错误值；新采样从下一次巡检开始正确，6 小时曲线会在新点出现真实读写。

## 0.4.8 — 2026-12-06

- 修复拆分后组件缺失的变量：文件页 `timeoutFor`、终端页 `setAiResult`、
  助手页 `hostPicker`，以及文件页丢失的 `sizeText` / 共享的 `downloadFile`。
- 诊断卡片抽成 `renderDiagCard`，概览页与主机详情页共用，详情页不再报
  `diagView is not defined`。
- 控制台执行命令使用正确的主机名（`cHost || hosts[0]`）。
- 新增静态作用域测试（acorn + eslint-scope）：
  - 全文件不允许存在解析不到的标识符（浏览器全局已白名单）
  - 组件不允许使用 Panel 作用域变量却不作为 props 传入
  测试 27 → 29 项。

## 0.4.7 — 2026-12-06

- **应用名称友好化**：systemd 服务读取 `Description`（`bookpad.service` → 它自己声明的名字），
  常见服务映射成中文（nginx → 网站服务（Nginx）），Java 进程显示 jar 名或主类名，
  不再是一排 `java pid 1350503`。
- **支持别名**：应用行新增「别名」按钮，起个好记的名字（如「订单服务」），
  存在 `$DSH_HOME/ops-kit/aliases.json`，按主机隔离；留空恢复默认。
- 建议监控的标签也使用别名/友好名。
- 新增接口：`GET /ops-kit/api/aliases?host=`、`POST /ops-kit/api/aliases`。
- 测试 25 → 27 项（friendlyUnit / appKey）。

## 0.4.6 — 2026-12-06

- **应用页对小白友好**：建议监控只列业务程序（nginx / mysql / redis / 自建
  `bookpad.service` 这类），操作系统自带服务（dbus / getty / gssproxy / chronyd /
  aegis / BT-FirewallServices…）默认不出现。
- 建议卡片改名为「建议监控（只列业务程序）」，并加一句说明：系统服务不用你管。
- 应用卡片改名「你的业务程序」，并说明「日志看运行记录、重启会中断几秒」。
- 业务判定改为「系统服务黑名单」：不认识的 unit 默认当业务，避免误伤自建服务。
- 新增测试：业务服务判定（25 项）。

## 0.4.5 — 2026-12-06

- 修复拆分后遗漏的两个 Panel 级定义：`quickCommands`（终端快捷命令）与
  `termKey`（终端键盘处理），打开终端/任何详情子页时不再报 ReferenceError。
- 新增集成测试：给 Panel 注入一台主机，逐个渲染 10 个详情子页
  （summary/monitor/config/apps/logs/files/terminal/backups/cron/deploy），
  任何子页抛错都会失败。测试 23 → 24 项。
- `Panel` 支持测试注入初始 hosts / detailHost / detailTab（仅测试用）。

## 0.4.4 — 2026-12-06

- 修复 0.4.3 拆分后的运行时错误：`subBody` 仍引用已搬走的 `hostDetailView`，
  打开主机详情页时面板显示「渲染失败」。改为走 `HostDetailTab` 兜底。
- 主机详情调用的 props 过滤为 Panel 作用域内真实存在的名字
  （移除了误传的 `created / skipped / monitorLevel / levelDot`）。
- 新增守卫测试：静态检查 Panel 不再引用已拆出的 view，且 `HostDetailTab`
  调用的每个 key 都在 Panel 作用域内声明。
- 测试 22 → 23 项。

## 0.4.3 — 2026-12-06

代码结构与文案的一轮整理。

- **组件拆分**：`Panel` 从 3,265 行降到 1,243 行，13 个 tab 拆成独立组件
  （Monitor / Backups / Cron / Deploy / Files / Logs / Terminal / Assistant /
  Settings / Config / Apps / Overview / HostDetail），AI 会话抽成 `useAiSession`。
  后台任务用 `refreshTick` 通知各 tab 自行刷新；控制台与终端共享的状态保留在 Panel。
- **测试**：新增 `test/render.test.mjs`，用真实 React 做 SSR，
  覆盖首屏、英文界面、每个组件用真实 props 渲染，以及图表缺字段不产生 NaN。共 22 项。
- **英文文案**：新增 `L(zh, en)` 兜底，静态文案、按钮、占位符、监控页动态标签
  （负载/进程/已运行/最近采样/运行时长）已双语；后台任务与诊断类动态消息仍为中文。
- **静默异常**：新增 `softFail()`，`loadSecrets/loadHosts/loadConfig/loadState/alerts/
  metrics/json` 以及 6 个定时 pass 的 catch 会输出 `console.warn`，不再完全吞掉。
- 移除死代码 `checkView`（无任何引用）。

## 0.4.2 — 2026-12-06

安全、恢复正确性与交互的一轮修复（来自一次完整审计）。

- **Shell 注入**：所有拼进远端命令的路径/服务名改为单引号转义（`q()`），
  systemd unit 名加白名单校验；`$(...)`、反引号不再能通过文件名或服务名执行。
- **危险命令必须确认**：`rm -r/-rf`、`dd of=/dev/*`、`mkfs`、`fdisk`、`shutdown/reboot`、
  `crontab -r`、`DROP DATABASE`、`docker system prune`、fork 炸弹等 17 类命令，
  面板弹出带「原因 + 完整命令」的确认框，工具侧要求 `confirm=true`。
- **备份恢复修好**：MySQL 恢复使用备份时记录的用户（密码恢复时输入），
  目录备份恢复到备份时的父目录（不再解到 `/`），恢复前自动生成 pre-restore 快照；
  备份表单补上 MySQL 用户/密码。
- **凭据**：密码优先存系统钥匙串（macOS `security` / Linux `secret-tool`），
  不可用时退回 0600 文件并标注为 base64；数据库密码经 stdin 传递，不进命令行。
- **面板 API**：同源校验（Origin / Sec-Fetch-Site）+ 强制 `application/json`，
  阻断跨站 `text/plain` 提交。
- **长任务不锁屏**：备份/恢复/清理/发布改为后台任务 + 右下角进度条（可继续操作），
  新增 `GET /ops-kit/api/job?id=`。
- **交互**：17 处 `window.confirm` 换成统一确认弹窗（含详情），
  错误可关闭、服务端 `hint` 直接展示、弹窗支持 Esc。
- **稳定性**：密码通道输出上限 2MB、`metrics.jsonl` 超 8MB 自动裁剪、
  巡检加锁防重叠、截断提示改按字符计。
- **工程**：新增 `test/`（node:test，11 项）；端口/服务标签补英文。

## 0.4.1 — 2026-12-03

- Display name is now **OPC-运维工作台** (was OPC-运维平台): panel title, sidebar
  entry, render-error screen, `locale/zh.json` and the package description all
  follow. The English name stays `OPC Ops`; the package id stays `dsh-ops-kit`.

## 0.4.0 — 2026-12-02

- Display name is now OPC-运维平台 (English: OPC Ops) in the panel title, sidebar
  entry and market metadata. The package id stays `dsh-ops-kit`.

- Feedback entry: the assistant empty state now offers "遇到问题？[复制诊断信息] 发给我
  （开发者）", which copies a ready-to-send block (plugin version, panel mode,
  platform, time, host list with disk/memory, recent alerts, current error) and
  explicitly states it contains no passwords, keys or log contents.
- Loading for slow actions is a modal now (spinner + "正在读取日志占用和可清理内容…"
  / "正在备份…" / "正在清理…") instead of rewriting one button; the busy state is
  per host, so working on one server no longer disables the buttons of the others.
- Loading feedback throughout: the top bar shows a spinner for any background
  action, cleanup shows 读取中… while the preview loads and 清理中… while it runs,
  backup shows 备份中…, and the health / certificate / monitor / service / cron /
  settings / chart sections show 加载中… instead of looking empty while fetching.
- Application logs are found now: java process cwd (and ./logs), /opt/*/logs,
  /home/*/logs, /home/*/*/logs, /www/wwwlogs, /usr/local/*/logs. On the real host
  this surfaces /home/project/logs (8.2 GB of sys-error.*.log) which the old
  /var/log-only scan never showed; they appear in log usage, log sources and the
  cleanup preview with their producer, size, date and owner.
- Cleanup dialog is selective: check/uncheck the journal trim and each file,
  "预计释放" follows the selection, and 备份选中 tars the chosen files into
  /var/backups/dsh-ops-kit/ before anything is deleted; that archive can be
  downloaded with the chunked transfer (progress, speed, ETA, retry per chunk).
- Cleanup now previews before it deletes: a dialog lists the systemd journal trim
  (current → cap, freed MB) and every rotated file with its producer (website /
  login / database / cron / system), size, last-modified time and owner, plus the
  estimated total and a statement of what is NOT touched. Nothing runs until the
  user confirms.
- Automatic cleanup is opt-in: Settings → 日志自动清理 (enabled, time, disk
  threshold). Off by default; when it runs it writes to the audit trail.
- Log growth watch: /var/log is sampled every ~30 min and an alert is raised when
  it grows more than `logGrowAlertMb` (default 200 MB) within an hour.
- Log management for small disks: the Logs tab reports log usage (systemd journal
  size, /var/log total, largest files, disk %), a configurable retention policy
  (`logKeepDays`, `logJournalMb`) with a "clean by policy" button, and the cleanup
  result reports freed MB and the disk change. Real host: journal 265.8 MB,
  /var/log 308 MB, disk 74%.
- "清理缓存" was mislabelled: it only ever touched logs. The button is now
  "清理旧日志", the confirmation spells out what is removed, and cleanup no longer
  truncates recent messages-/secure- logs — it only deletes rotated files older
  than 7 days (journal is vacuumed to 200 MB). Simple mode shows the disk change
  (e.g. 96% → 55%).
- Simple mode closure: each failing row now carries a plain-language suggestion
  ("网站服务异常，可以先尝试重启网站服务") with the matching button; restart runs
  → re-checks the monitor automatically → shows 已恢复 / 仍然异常; every failing
  card offers "把情况发给开发" which copies a ready-to-paste report (host, symptom,
  time, version, recent alerts). Unreachable hosts are explained as a network
  problem rather than a business outage, and the card shows when it was last checked.
- Simple mode for non-technical users (设置 → 界面模式): one status card per host
  with business-language rows (storage / data / services / uptime), three safe
  actions (re-check, clear caches, restart web service), recent alerts with an
  "知道了" acknowledgement, and no technical pages. Pro mode keeps everything.
- Audit trail: every state-changing action (service start/stop/restart, backup,
  restore, deploy, file delete/chmod/compress, cleanup, monitor changes) is
  recorded in audit.json and shown in Settings; `ops_audit` tool.
- Alerts can be acknowledged from the panel; the ack is written to the audit trail.
- Logs: Java stack frames fold under their exception line ("▸ 3 行堆栈 展开"),
  with expand/collapse per group and expand-all in the header; frame detection
  works for journal-prefixed and logback lines.
- Logs tab: source picker built from the live host (running units, log files,
  java apps), keyword filter, error/warning only, journal time range, ERROR/WARN
  highlighting, line count, copy button, and it loads on open instead of waiting
  for a click. `ops_logs` gained `grep` / `level` / `sinceMinutes`.
- Fix: the monitor tab crashed with `Cannot read properties of undefined
  (reading 'useState')` — the chart reached for `window.React`, which the host
  app does not define. It now uses the module-scoped React, and CI fails if a
  window global for React comes back.
- Monitor tab redesign: charts get a y axis with gridlines, time labels, warning
  and critical threshold lines, area fill and a hover tooltip; the summary keeps
  four numbers with a half-window trend plus one text line for the rest, and the
  header shows the last sample time.
- Maintenance windows per host (30 min / 2 h / end) — alerts are still recorded
  but not delivered while active.
- Acknowledge a failing monitor (no repeat notifications until it recovers) or
  mute it for an hour; recovery always notifies, and a returning host sends one
  "host reachable again" message.
- Business services: group a few monitors into one state ("网站"), shown as a
  card with the worst member level. `ops_services` tool.
- Discovery suggests monitors from the inventory (services, listening ports,
  nginx server_name) and adds them in one click, skipping duplicates.
- Monitor templates: save the current host's monitors as a named template, then
  apply it to one host or every host (duplicates skipped). `ops_templates` tool.
- Monitors follow the Nagios plugin contract: exit 0/1/2/3 maps to OK / WARNING /
  CRITICAL / UNKNOWN, and `message | key=value;warn;crit` performance data is
  parsed and stored with the result.
- Retries: a monitor alerts only after N consecutive failures (default 3,
  per-monitor `maxAttempts`), and a recovery alert is sent when it comes back.
- Unreachable host suppresses all of its monitors (one host-level alert instead
  of one per check).
- Stale results (older than 3 intervals) render as UNKNOWN, not green.
- File transfers: resumable chunked upload with a progress bar (4 MB chunks,
  `.part` kept on the host), chunked download with progress, 100 MB ceiling.
- Favourites and recent paths per host (kept in the browser).
- Double-click an image to preview it inline.
- File manager: multi-select with bulk download / delete, chmod (numeric or
  symbolic), compress (tar.gz/zip) and extract, and a text editor (512 KB cap,
  `.bak.<ts>` before saving).
- File manager rebuilt to match FinalShell: a directory tree on the left and a
  table on the right with name / size / type / modified / mode / owner, toolbar
  with refresh, upload, download, new folder, rename and delete, double-click to
  enter a directory or download a file.
- `/files` accepts `dirs=1` for the tree; `/fs` gained a `rename` action.
- Monitor rows show the target and a short type chip; the result dialog lists type.
- Terminal opens its own SSH connection (no ControlMaster sharing) and offers a
  Reconnect button after a drop.


## 0.3.9 — 2026-12-02

- The terminal no longer multiplexes over `~/.ssh/config` ControlMaster: a shared
  master closing used to kill the session ("Shared connection ... closed").
- A dropped terminal now offers a Reconnect button instead of an empty screen.
- Monitor rows show the target next to the name and a short type chip; the result
  dialog lists the type.

## 0.3.8 — 2026-12-02

- Monitor check now returns troubleshooting hints when it fails.
- New `diagnose` action runs targeted checks (port listening, firewall, service
  status, journal, HTTP headers, process match, OOM) and judges each result.
- The panel opens a result dialog: green "healthy", or the failure detail with
  hints and a one-click diagnosis.

## 0.3.7 — 2026-12-02

- README badges (npm version, downloads, plugin market, license).
- Install / upgrade sections for both languages, with the DSH and Node floors.

## 0.3.6 — 2026-12-02

- Declare `engines.dsh` (`>=0.2.1-rc.4`) and `engines.node`, so the plugin
  catalog can show a host-compatibility verdict instead of "undeclared".

## 0.3.5 — 2026-11-30

- `jar:` 反查只认真正的 java 进程：`pgrep -f` 会同时匹到 ssh 包装 shell（`session-*.scope`），
  现在逐个读 `/proc/<pid>/cmdline` 跳过非 java 命中，避免定位到错误的 pid。
- journalctl 返回「No entries」时不再直接当成结果，而是回落到扫描进程打开的 `.log` / `.out` 文件。

## 0.3.4 — 2026-11-30

修复「日志」页把过期 pid 误报成「没有日志」的问题：

- 进程已不存在时明确告知（原来会说成"不是 systemd 服务、也没打开日志文件"），
  并自动重新扫描清单，让「应用」页的 pid 更新到最新。
- 新增 `jar:` 来源：`jar:scorepocket-admin.jar` 会按命令行反查**当前** pid，
  应用重启后依然可用；「应用」页对 java 进程点「日志」已默认用它。
- 新增 `pid:<pid>` 来源（`ops_logs` 工具同步支持），并补上工具说明。

## 0.3.3 — 2026-11-30

修复面板里两处日志相关的可用性问题：

- 「应用」页点 java 进程的「日志」报 `unsupported app kind`：Host 侧现在支持 `java`，
  自动定位日志——进程属于某个 systemd 服务时用 `journalctl -u <unit>`，
  否则扫描 `/proc/<pid>/fd`，取它打开的最新的 `.log` / `.out` 文件。
- 「日志」页原来是裸输入框，新手不知道填什么：现在点输入框有下拉列表
  （服务名 / `pid:<pid>` / `file:/var/log/...`），并加了填写提示；
  读取结果顶部标出实际命中的来源。
- 「应用」页对 java 行的「日志」按钮改为直接跳到「日志」页并加载。

## 0.3.2 — 2026-11-29

市场展示与文档，无代码变更：

- 新增市场详情首图 `docs/preview.svg`（640×300，纯图形无文字，浅色/深色都能读）；
  详情页文档按规范改为「一行图片」：英文 `docs/DETAIL.md`、中文 `docs/DETAIL.zh.md`
- 新增英文使用说明 `docs/USAGE.md`（与 `USAGE.zh-CN.md` 对应）
- `ssh2` 声明为**可选** peer 依赖（`peerDependenciesMeta.optional`），
  用密钥认证的安装不会再收到缺依赖的警告

## 0.3.1 — 2026-11-29

文档与元数据修正，无代码变更（功能与 0.3.0 相同）：

- README / `docs/DETAIL.md` 修正到 0.3.0 的事实：工具表由 18 个补全为 **34 个**，
  补上侧栏面板与 `ssh2` 密码认证路径
- 移除「限制」里三条已不成立的描述（指标历史、文件传输、交互式 PTY 均已实现）
- 新增中文 README（`README.zh-CN.md`）与任务导向的使用说明（`docs/USAGE.zh-CN.md`）
- 市场描述（`locale/*.json`）补齐备份、证书、计划任务、发布与告警
- 新增 CI 与 OIDC 发布 workflow；`docs/ROADMAP.md` 不再打进 npm 包

## 0.3.0 — 2026-11-29

新增六项能力（P0 + P1）：

- 备份与恢复：MySQL 逻辑备份、目录打包、保留策略、一键恢复（`ops_backup`）
- 健康分：0–100 评分 + 待办清单，首页展示（`ops_health`）
- 证书：站点证书剩余天数、certbot 预演/正式续期、14/7/3 天告警（`ops_cert`）
- 计划任务：crontab 可视化增删（`ops_cron`）
- 配置历史：`.bak` 版本、diff、回滚（`ops_file_history`）
- 一键发布：git → 构建 → 重启 → 健康检查 → 自动回滚（`ops_deploy`）

告警推送：

- 飞书 / 钉钉 / 企业微信群机器人，以及任意通用 webhook（`ops_channels`），
  每个渠道可单独选级别，10 分钟内去重，支持测试发送。
- 证书到期在 14 / 7 / 3 天各告警一次。

面板：新增备份 / 计划任务 / 一键发布三个子页；概览页新增健康分与证书卡片；
配置页新增历史版本。

## 0.2.0 — 2026-11-28

- SSH 终端（PTY）、命令控制台、连接测试与公钥安装
- 服务监控（http/port/process/service/script）、AI 助手对话、模型可选
- 导航重构：多机概览 → 单机详情
