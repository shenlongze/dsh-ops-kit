# dsh-ops-kit

[English](README.md) | **简体中文**

在 DeepSeek Harness 的对话里做服务器运维，无需安装 SDK，插件本身也不保存任何凭据。

> **完整使用说明见 [docs/USAGE.zh-CN.md](docs/USAGE.zh-CN.md)** —— 前置条件怎么验、面板十个子页各干什么、
> 设置项默认值、数据放在哪有多敏感、以及连不上时怎么排障。

## 它提供什么

| 工具 | 作用 | 是否改变服务器状态 |
|---|---|---|
| `ops_hosts` | 列出 / 添加 / 删除 SSH 主机（`~/.dsh/ops-kit/hosts.json`） | 只改这个文件 |
| `ops_status` | 运行时长与负载、内存、根目录磁盘、失败的 systemd 单元、Docker 容器 | 否 |
| `ops_check_all` | 并行检查所有主机，每台一行摘要，并追加到历史记录 | 否 |
| `ops_batch` | 在多台主机上并行执行同一条命令，每台返回限长的结果 | 是（破坏性命令需要 `confirm`） |
| `ops_run` | 通过 SSH 执行一条 shell 命令，返回 stdout / stderr / 退出码 | 是（破坏性命令需要 `confirm`） |
| `ops_service` | 对某个单元执行 `systemctl status/logs/start/stop/restart` | 启停与重启需要 `confirm` |
| `ops_docker` | `docker ps/logs/inspect/restart` | 重启需要 `confirm` |
| `ops_backup` | MySQL 导出 / 目录打包、列出、恢复、删除（保留 N 份） | 是，面板内需 `confirm` |
| `ops_health` | 0–100 健康分，外加最该先修的几条问题 | 否 |
| `ops_channels` | 把告警推送到飞书 / 钉钉 / 企业微信 / 任意 webhook | 否（只做测试发送） |
| `ops_cert` | 证书剩余天数、certbot 预演或正式续期 | 续期会改变状态 |
| `ops_cron` | 列出 / 新增 / 删除 crontab 条目 | 是 |
| `ops_file_history` | 配置文件的 `.bak` 历史版本、差异对比、回滚 | 回滚会改变状态 |
| `ops_deploy` | git pull → 构建 → 重启 → 健康检查，失败自动回滚 | 是 |
| `ops_ask` | 用自然语言提问，由模型自己执行只读命令 | 只读 |
| `ops_monitors` | http / 端口 / 进程 / 服务 / 脚本 心跳检查 | 是 |
| `ops_ssh_test` | 连通性、延迟、认证方式 | 否 |
| `ops_ai_models` | 运维 AI 可用的 provider 与模型列表 | 否 |

## 设计取向

- **零依赖。** 使用系统自带 `ssh` 客户端并以 `BatchMode` 运行，因此密钥或
  ssh-agent 认证必须事先可用。插件不保存密码，也不保存私钥。
- **密码或密钥皆可。** 只填 IP + 用户名 + 密码就能添加主机；这条路径走插件
  自带的 `ssh2` 客户端，不需要先配密钥。没有存密码的主机则走系统 `ssh` 和你的密钥。
  密码保存在 `$DSH_HOME/ops-kit/secrets.json`，权限 0600；内容是 **base64 编码，
  不是加密**，请把这个文件当成密钥对待。
- **清单放在 profile 之外。** 主机信息存在 `$DSH_HOME/ops-kit/hosts.json`
  （默认 `~/.dsh/ops-kit/hosts.json`），所以升级或卸载插件都不会丢。
- **读写分离。** 健康检查永远是只读的。任何会改变服务或容器状态的操作都需要
  `confirm: true`；`ops_run` 对一小撮破坏性命令在不带确认时直接拒绝。
- **输出有上限。** 工具结果超过 8 KB 会被截断并显式标注，避免一行失控的日志
  冲爆模型上下文。

## 安装

```bash
dsh plugin --profile desktop add dsh-ops-kit
```

本地开发安装（目录方式）：

```
Plugins → Add plugin → 选中该目录
```

## 面板

bundle 同时提供一个侧栏页面（**Ops**）：列出主机、增删主机、单机健康检查，
或一次性检查全部主机。每次运行记录到 `$DSH_HOME/ops-kit/history.json`，
并显示在页面底部。面板通过 `/ops-kit/api/*` 与 Host 侧通信。

页面里还有一个批量命令框（可多选主机，也可留空表示全部），以及单机的
**Actions** 面板：列出正在运行的 systemd 服务和容器，并提供日志 / 重启 / 停止按钮。
重启与停止会先要求确认。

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

- **不做交互式 PTY**：长交互会话请用专门的终端类插件。
- **不接云厂商 API**（阿里云 / 腾讯云 / AWS）：这套工具只说 SSH。
- **不做指标历史与告警升级**：`ops_status` 是某一时刻的快照。
- **不做 Windows 远程**：只有当 Windows 主机自己跑了 SSH 服务且提供类 POSIX
  shell 时，才会落进「SSH 可用」的情况。

## 许可证

MIT

## 0.3.0 —— 备份、健康分、证书、计划任务、配置历史、一键发布

- **备份与恢复。** 数据库用 `mysqldump`，目录用 `tar.gz`，默认存在 `/home/backup`，
  保留 N 份，一键恢复。
- **健康分。** 每台主机 0–100，附最要紧的两三条问题，显示在服务器详情页。
- **证书。** 探测每个 nginx `server_name` 的到期日；正式续期前先
  `certbot renew --dry-run`；在 14 / 7 / 3 天时告警。
- **计划任务。** 服务器 crontab 可在面板里查看和编辑。
- **配置历史。** 每个 `.bak.<ts>` 版本都能做差异对比并回滚。
- **一键发布。** git pull → 构建 → 重启 → 健康检查；健康检查失败时自动回滚到上一个提交。

面板导航：多机概览 → 单机详情，共十个子页
（概览、监控、配置、应用、日志、文件、终端、备份、任务、发布）。

## 告警推送

调度器产生的告警（主机失联、磁盘压力、单元失败、监控失败、证书到期）会推送到
已配置的渠道：

- `feishu` → `{"msg_type":"text","content":{"text":...}}`
- `dingtalk` / `wecom` → `{"msgtype":"text","text":{"content":...}}`
- `webhook` → `{"text":...,"alerts":[...]}`，给其余任意接收方

每个渠道可单独选择接收哪些级别（critical / warning / info）。同一条告警 10 分钟内
不会重复发送。渠道配置在 `~/.dsh/ops-kit/channels.json`，权限 0600 —— 因为 webhook
URL 本身就是密钥。
