# OPC-运维工作台（dsh-ops-kit）

[![npm 版本](https://img.shields.io/npm/v/dsh-ops-kit)](https://www.npmjs.com/package/dsh-ops-kit)
[![npm 下载量](https://img.shields.io/npm/dm/dsh-ops-kit)](https://www.npmjs.com/package/dsh-ops-kit)
[![插件市场](https://img.shields.io/badge/市场-awesome--dsh--plugin-4c8dff)](https://awesome-dsh-plugin.com/p/shenlongze/dsh-ops-kit/)
[![许可证](https://img.shields.io/npm/l/dsh-ops-kit)](LICENSE)

[English](README.md) | **简体中文**

在 DeepSeek Harness 的对话里做服务器运维：**34 个工具 + 一个侧栏面板**，无需安装 SDK，
插件默认不保存任何凭据。

## 安装

```bash
dsh plugin --profile <你的 profile> add dsh-ops-kit
```

`<profile>` 填你正在跑的 profile（`desktop`、`web`、`tui` 等）。装好后侧栏出现
**运维** 面板，同时该 profile 里的所有 agent 都能调用这些工具。

要求：DSH `>=0.2.1-rc.4`、Node `^22.19.0 || >=24.0.0`。**被管理的服务器上不用装任何东西**——插件走 SSH。

升级：`dsh plugin --profile <你的 profile> add dsh-ops-kit@latest`，或在插件市场里点更新。

> **完整使用说明见 [docs/USAGE.zh-CN.md](docs/USAGE.zh-CN.md)** —— 前置条件怎么验、面板十个子页各干什么、
> 设置项默认值、数据放在哪有多敏感、以及连不上时怎么排障。（英文版：[docs/USAGE.md](docs/USAGE.md)）

🔒 表示该操作需要 `confirm: true`，缺了会直接拒绝执行，而不是在下一轮再问你。

## 连接与清单

| 工具 | 作用 |
|---|---|
| `ops_hosts` | 列出 / 添加 / 修改 / 删除 SSH 主机（`~/.dsh/ops-kit/hosts.json`） |
| `ops_ssh_test` | 连通性、延迟，以及实际使用的认证方式 |
| `ops_ssh_install_key` | 用已存的密码把本机公钥装到目标机 |
| `ops_inventory` | 只读盘点：监听端口、服务、容器、nginx 站点、java 进程、crontab、挂载 |

## 只看不改（只读）

| 工具 | 作用 |
|---|---|
| `ops_status` | 运行时长与负载、内存、根分区磁盘、失败的 systemd 单元、容器 |
| `ops_check_all` | 并行检查所有主机，每台一行摘要，并写入历史 |
| `ops_health` | 0–100 健康分，附最该先修的几条问题 |
| `ops_metrics` | 某个时间窗内的 CPU / 内存 / 磁盘采样（上限 2 万行） |
| `ops_ps` | 按 CPU 或内存排序的进程 |
| `ops_disk` | 某个目录下一层的空间占用 |
| `ops_logs` | systemd 单元或日志文件的尾部 |
| `ops_files` | 目录列表，带大小与修改时间 |
| `ops_ssl` | 某域名的证书主体、签发者、到期时间 |
| `ops_diagnose` | 用大白话给出诊断和建议的下一步 |

## 会改状态的

| 工具 | 作用 |
|---|---|
| `ops_run` | 执行一条 shell 命令；破坏性命令 🔒 |
| `ops_batch` | 在多台主机上并行执行同一条命令 |
| `ops_service` | `systemctl status/logs/start/stop/restart`（启停与重启 🔒） |
| `ops_docker` | `docker ps/logs/inspect/restart`（重启 🔒） |
| `ops_kill` | 对单个 pid 发 TERM / KILL / HUP 🔒 |
| `ops_cleanup` | 整理 journal、截断已轮转日志 🔒 |
| `ops_monitors` | http / 端口 / 进程 / 服务 / 脚本 心跳检查 |

## 配置与文件

| 工具 | 作用 |
|---|---|
| `ops_config` | 调度设置：检查间隔、磁盘阈值、各类超时、常用命令、AI 模型 |
| `ops_config_file` | 读取一个配置文件 |
| `ops_save_config` | 写入配置文件，写前自动备份 🔒 |
| `ops_file_history` | 文件的 `.bak.<ts>` 历史版本、差异、回滚 🔒 |

## 备份、证书、计划任务、发布

| 工具 | 作用 |
|---|---|
| `ops_backup` | MySQL 导出或目录打包、列出、恢复、删除、保留 N 份 |
| `ops_cert` | 证书剩余天数、`certbot renew --dry-run`、正式续期 |
| `ops_cron` | 列出 / 新增 / 删除 crontab 条目 |
| `ops_deploy` | git pull → 构建 → 重启 → 健康检查，失败自动回滚 |

## 告警与 AI

| 工具 | 作用 |
|---|---|
| `ops_channels` | 告警推送到飞书 / 钉钉 / 企业微信 / 任意 webhook，可测试发送 |
| `ops_alerts` | 定时检查产生的近期告警 |
| `ops_ask` | 自然语言提问，由模型自己执行只读命令 |
| `ops_ai_command` | 把意图转成一条命令，但不执行 |
| `ops_ai_models` | 运维 AI 可用的 provider 与模型 |

## 设计取向

- **无 SDK，默认不存凭据。** 密钥认证走系统 `ssh` 客户端（`BatchMode`），插件完全
  不读你的密钥文件。若用密码认证，密码优先存进**系统钥匙串**（macOS `security`、
  Linux `secret-tool`）；两者都没有时才退回 0600 文件，且文件里是 base64 编码，
  只是混淆不是加密。数据库备份/恢复的密码经 stdin 传入，不出现在命令行。
- **密码或密钥皆可。** 只填 IP + 用户名 + 密码就能添加主机；这条路径要求该 profile
  里已有 `ssh2`。没有存密码的主机则走系统 `ssh` 和你的密钥 / agent。
- **清单放在 profile 之外。** 主机信息存在 `$DSH_HOME/ops-kit/hosts.json`
  （默认 `~/.dsh/ops-kit/hosts.json`），升级或卸载插件都不会丢。
- **读写分离。** 健康检查永远只读；任何改变服务或容器状态的操作都需要 `confirm: true`。
- **输出有上限。** 结果超过 8 KB 会被截断并显式标注，避免一行失控日志冲爆上下文。

## 安装

```bash
dsh plugin --profile desktop add dsh-ops-kit
```

本地开发安装（目录方式）：

```
Plugins → Add plugin → 选中该目录
```

## 面板

bundle 提供一个侧栏页面（**Ops**），每台主机十个子页：概览、监控、配置、应用、
日志、文件、终端（真 PTY）、备份、计划任务、发布。概览页可跑单机或全部主机的检查，
每次运行记录到 `$DSH_HOME/ops-kit/history.json`。面板通过 `/ops-kit/api/*` 与 Host 侧通信。

重启、停止、恢复、回滚在面板里都会先要求确认。

## 首次使用

```text
ops_hosts action=add name=web-1 host=10.0.0.11 user=deploy key=~/.ssh/id_ed25519 defaultHost=true
```

然后直接问就行：

```text
看一下 web-1 的状态
nginx 最近 50 行日志
把 web-1 上的 my-api 重启一下（我确认）
```

## 刻意未做的部分

- **不接云厂商 API**（阿里云 / 腾讯云 / AWS）：这套工具只说 SSH。
- **不做超出 `ops_deploy` 的应用级发布**：不碰 Docker Compose，也不碰 k8s。
- **不做 Windows 远程**：只有当 Windows 主机自己跑了 SSH 服务且提供类 POSIX shell 时才行。
- **指标保留是行数上限，不是时序数据库。**

## 0.3.0 —— 备份、健康分、证书、计划任务、配置历史、一键发布

- **备份与恢复。** 数据库用 `mysqldump`，目录用 `tar.gz`，默认存在 `/home/backup`，
  保留 N 份，一键恢复。
- **健康分。** 每台主机 0–100，附最要紧的两三条问题，显示在服务器详情页。
- **证书。** 探测每个 nginx `server_name` 的到期日；正式续期前先
  `certbot renew --dry-run`；在 14 / 7 / 3 天时告警。
- **计划任务。** 服务器 crontab 可在面板里查看和编辑。
- **配置历史。** 每个 `.bak.<ts>` 版本都能做差异对比并回滚。
- **一键发布。** git pull → 构建 → 重启 → 健康检查；健康检查失败时自动回滚到上一个提交。

## 告警推送

调度器产生的告警（主机失联、磁盘压力、单元失败、监控失败、证书到期）会推送到已配置的渠道：

- `feishu` → `{"msg_type":"text","content":{"text":...}}`
- `dingtalk` / `wecom` → `{"msgtype":"text","text":{"content":...}}`
- `webhook` → `{"text":...,"alerts":[...]}`，给其余任意接收方

每个渠道可单独选择接收哪些级别（critical / warning / info）。同一条告警 10 分钟内
不会重复发送。渠道配置在 `~/.dsh/ops-kit/channels.json`，权限 0600 —— 因为 webhook
URL 本身就是密钥。

## 许可证

MIT
