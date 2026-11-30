# dsh-ops-kit 使用说明

面向「第一次装上、想把一台服务器管起来」的人。
工具参数不在这里罗列 —— 那是模型读的 schema，会随版本变；这里只写**前置条件、典型流程、设置项和排障**。

---

## 1. 前置条件（先看这条，能省掉一半排障）

插件连服务器有两条路径，先确定你走哪条：

| 路径 | 需要什么 | 适合 |
|---|---|---|
| **密钥 / ssh-agent**（默认） | 本机系统 `ssh` 能免密登录目标机（`ssh 用户@IP` 直接进去） | 大多数情况，推荐 |
| **密码** | 该 profile 里已装有 `ssh2` 包 | 临时机器、还没配密钥 |

先在**自己终端**里验一下，这一步过了插件才可能通：

```bash
ssh -o BatchMode=yes 用户@IP 'echo ok'   # 输出 ok 才算通
```

`BatchMode=yes` 很关键 —— 插件就是用这个模式跑的，凡是会弹交互提示（比如首次连接确认主机指纹、或要求输密码）的情况，插件会**直接失败**。

### 还要满足

- **目标机有 POSIX shell**：Windows 机器只有当它自己跑了 SSH 服务且带类 POSIX shell 时才行。
- **需要 root 的操作要免密 sudo**：在主机配置里打开 `sudo: true`，且目标机允许 `sudo -n`（NOPASSWD）。否则「重启服务」这类动作会以权限错误失败，读操作不受影响。

---

## 2. 五分钟跑通

### 第一步：加主机

```text
ops_hosts action=add name=web-1 host=10.0.0.11 user=deploy key=~/.ssh/id_ed25519 defaultHost=true
```

只填 IP + 用户 + 密码也能加（会存进 `secrets.json`），但建议走密钥。

### 第二步：验连通

```text
ops_ssh_test host=web-1
```

返回 `ok`、延迟、以及实际用的认证方式。**这一步不通就别往下走**，先回到第 1 节。

> 如果加了密码、但连不上并提示 `ssh2 is not installed in this profile`，说明这个 profile 缺 `ssh2`。要么装上它，要么改用密钥（此时可先跑 `ops_ssh_install_key host=web-1`，用已存的密码把本机公钥装上去，之后就不需要密码了）。

### 第三步：看一眼

```text
ops_status host=web-1
```

一次给出：运行时长与负载、内存、根分区磁盘、失败的 systemd 单元、Docker 容器。

想一次看全部主机：

```text
ops_check_all
```

### 第四步：打开面板

侧边栏 **Ops** 页。这里能增删主机、跑单机检查、批量下命令；后面第 3 节细说。

---

## 3. 面板十个子页

从「多机概览」点进某台机器，左侧是十个子页：

| 子页 | 干什么 |
|---|---|
| **概览** | 健康分、关键指标、证书到期、备份状态 |
| **监控** | 该机的监控项（http / 端口 / 进程 / 服务 / 脚本），可增删测 |
| **配置** | 浏览常见配置文件，改之前自动备份 `.bak.<时间戳>`，可看历史并回滚 |
| **应用** | 正在跑的服务与容器，带 日志 / 重启 / 停止 |
| **日志** | systemd 单元或任意日志文件的尾部 |
| **文件** | 目录列表、大小、修改时间 |
| **终端** | 网页里的 SSH 终端（需要 `ssh2`） |
| **备份** | 备份列表、一键恢复、删除 |
| **计划任务** | crontab 可视化增删 |
| **发布** | 一键发布任务：git pull → 构建 → 重启 → 健康检查 |

**日志来源不用记**：点来源输入框会弹出列表 —— systemd 服务名（`nginx.service`）、java 进程（`pid:3154754`）、或日志文件（`file:/var/log/xxx.log`）。选 java 进程时插件自己找日志：该进程属于某个服务就用 `journalctl -u`，否则取它打开的最新的 `.log` / `.out` 文件。读取结果顶部会标出实际用的来源。

**java 应用会重启，pid 会变**：所以在「应用」页点 java 进程的「日志」时，插件优先用 `jar:<jar 文件名>` 定位（按命令行反查当前 pid，重启后仍然有效）。如果你手动填了 `pid:12345` 而那个进程已经没了，页面会明确告诉你，并自动重新扫描清单。

**重启 / 停止 / 回滚 / 恢复都会先弹确认**，不会点了就执行。

---

## 4. 常用任务怎么说

不需要记工具名，直接说人话：

```text
看一下 web-1 的状态
web-1 上 nginx 最近 50 行日志
磁盘满了，看看 / 下面谁占的空间
把 web-1 上的 my-api 重启一下（我确认）
所有机器上跑一下 uptime
web-1 的证书还有几天
```

### 提问式诊断

```text
ops_ask host=web-1 question="mysql 还活着吗，为什么连不上"
```

模型会自己挑**只读**命令去查并给结论；遇到要改状态的命令，它只返回「需要确认」，不会擅自执行。

### 批量

```text
ops_batch command="df -h" hosts=[web-1,web-2]
```

不给 `hosts` 就是全部主机。破坏性命令必须带 `confirm`。

### 备份

```text
ops_backup host=web-1 action=backup type=mysql database=app
ops_backup host=web-1 action=list
```

默认存在 `/home/backup`，默认保留 7 份，恢复和删除都要确认。

---

## 5. 设置项（`ops_config`）

留空调用就是读当前值。默认值如下：

| 键 | 默认 | 范围 | 说明 |
|---|---|---|---|
| `enabled` | `true` | — | 是否开启后台定时检查 |
| `intervalMinutes` | `10` | 1–1440 | 后台检查间隔（分钟） |
| `diskWarnPercent` | `90` | 50–99 | 根分区超过此比例告警 |
| `metricsMinutes` | `5` | 1–60 | 指标采样间隔（分钟） |
| `timeoutSec` | `25` | 5–300 | 通用请求超时 |
| `scanSec` | `90` | 10–600 | 清单扫描超时（主机多或慢时调大） |
| `actionSec` | `45` | 10–600 | 动作与取日志超时 |
| `quickCommands` | 6 条常用命令 | 最多 12 条 | 终端下方的快捷键 |
| `aiEnabled` | `true` | — | 是否启用 `ops_ask` 的 AI 诊断 |
| `aiProvider` / `aiModel` | 空 = 用 DSH 默认模型 | — | 指定运维 AI 用哪个模型 |

---

## 6. 数据存在哪、有多敏感

全部在 `$DSH_HOME/ops-kit/`（默认 `~/.dsh/ops-kit/`），**刻意放在 profile 之外**，所以升级或卸载插件都不会丢。

| 文件 | 内容 | 敏感度 |
|---|---|---|
| `hosts.json` | 主机清单 | 低 |
| `secrets.json` | 密码，**base64 编码而非加密**，权限 0600 | **高，等同密钥** |
| `channels.json` | 告警渠道 URL，权限 0600 | **高，URL 本身就是密钥** |
| `history.json` | 每次检查的历史 | 低 |
| `config.json` | 上面那张设置表 | 低 |
| `state.json` / `alerts.json` | 调度状态与告警记录 | 低 |

请注意 `secrets.json` 里**不是加密的**：任何能读这个文件的人都能拿到服务器密码。要么改用密钥认证，要么确保这台机器的账户权限是干净的。

---

## 7. 排障

| 现象 | 原因与处理 |
|---|---|
| `ops_ssh_test` 不通，但手敲 `ssh` 能进 | 插件用 `BatchMode`，不处理交互。把主机指纹先加进 `known_hosts`，或改用密钥 |
| 提示 `ssh2 is not installed in this profile` | 用的是密码路径但 profile 里没 `ssh2`。装 `ssh2`，或改用密钥（`ops_ssh_install_key`） |
| 重启服务报权限错误 | 主机没开 `sudo: true`，或目标机不允 `sudo -n` |
| 结果末尾有截断标记 | 输出超 8 KB 被裁掉了。缩小范围（`lines=`、更精确的命令）而不是调大上限 |
| 定时检查没动静 | `ops_config` 里 `enabled` 是否为 true；`scanSec` 是否太小导致大面积超时 |
| 告警没到 | 渠道 URL 是否过期（群机器人会重置）；级别是否匹配；相同告警 10 分钟内不重发 |
| 面板打不开有数据但空 | 检查该会话是否加载了本插件，以及 `/ops-kit/api` 是否被反代拦截 |

---

## 8. 会改变状态的操作用了会怎样

| 操作 | 需要 |
|---|---|
| 启停 / 重启服务、重启容器 | `confirm: true` |
| `ops_run` 执行破坏性命令（`rm -rf /`、`mkfs`、`dd` 写设备、`shutdown`/`reboot`） | `confirm: true`，否则直接拒绝 |
| 备份恢复与删除、配置回滚、一键发布 | `confirm: true` |
| 健康检查、`ops_status`、`ops_check_all`、`ops_ssh_test`、`ops_ask` | 只读，不需要确认 |

设计原则是**读操作永远可以随便跑，写操作必须有人点头**。
