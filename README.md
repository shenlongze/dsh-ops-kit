# dsh-ops-kit

**English** | [简体中文](README.zh-CN.md)

Server operations from a DeepSeek Harness chat, with no SDK and no credentials
stored by the plugin.

## What it adds

| Tool | What it does | Changes state |
|---|---|---|
| `ops_hosts` | list / add / remove SSH hosts (`~/.dsh/ops-kit/hosts.json`) | only that file |
| `ops_status` | uptime + load, memory, root disk, failed systemd units, Docker containers | no |
| `ops_check_all` | all hosts in parallel, one summary row each, appends to history | no |
| `ops_batch` | one command on several hosts in parallel, bounded row per host | yes (destructive commands need `confirm`) |
| `ops_run` | one shell command over SSH, returns stdout/stderr/exit code | yes (destructive commands need `confirm`) |
| `ops_service` | `systemctl status/logs/start/stop/restart` on a unit | start/stop/restart need `confirm` |
| `ops_docker` | `docker ps/logs/inspect/restart` | restart needs `confirm` |
| `ops_backup` | MySQL dump / directory archive, list, restore, delete (retention N) | yes, `confirm` in the panel |
| `ops_health` | 0–100 score plus the issues worth fixing first | no |
| `ops_channels` | alert delivery to Feishu / DingTalk / WeCom / any webhook | no (test send only) |
| `ops_cert` | certificate days left, certbot dry run or real renewal | renewal changes state |
| `ops_cron` | list / add / remove crontab entries | yes |
| `ops_file_history` | `.bak` versions of a config file, diff, rollback | rollback changes state |
| `ops_deploy` | git pull → build → restart → health check, auto rollback | yes |
| `ops_ask` | natural-language question; the model runs read-only commands itself | read-only |
| `ops_monitors` | http / port / process / service / script heartbeat checks | yes |
| `ops_ssh_test` | connectivity + latency + auth kind | no |
| `ops_ai_models` | providers and models the ops AI can use | no |

## Design

- **Zero dependencies.** It uses the system `ssh` client in `BatchMode`, so key
  or ssh-agent authentication must already work. No passwords, no private keys
  are stored.
- **Password or key.** A host can be added with only IP + user + password; the
  plugin connects through its own `ssh2` client, so no key setup is needed. A
  host without a stored password uses the system `ssh` client and your keys.
  Passwords live in `$DSH_HOME/ops-kit/secrets.json` with mode 0600; they are
  base64-encoded, not encrypted, so treat that file as a secret.
- **Inventory outside the profile.** Hosts live in
  `$DSH_HOME/ops-kit/hosts.json` (default `~/.dsh/ops-kit/hosts.json`), so
  upgrading or removing the plugin does not lose them.
- **Read/write separation.** Health checks are always read-only. Anything that
  changes a service or container requires `confirm: true`, and `ops_run`
  refuses a short list of destructive commands without it.
- **Bounded output.** Tool results are clipped at 8 KB with an explicit
  truncation marker, so a runaway log line cannot flood the model context.

## Install

```bash
dsh plugin --profile desktop add dsh-ops-kit
```

A task-oriented walkthrough (setup checks, the ten panel pages, setting defaults,
data sensitivity, troubleshooting) is in [docs/USAGE.zh-CN.md](docs/USAGE.zh-CN.md)
— written in Chinese.

Local development install (directory):

```
Plugins → Add plugin → select this directory
```

## Panel

The bundle also ships a sidebar page (**Ops**) that lists hosts, adds or removes
them, runs one host's health check, or checks every host at once. Runs are
recorded in `$DSH_HOME/ops-kit/history.json` and shown at the bottom of the page.
The panel talks to the host half through `/ops-kit/api/*`.

It also carries a batch-command box (pick hosts or leave all), and a per-host
**Actions** panel that lists running systemd services and containers with
Logs / Restart / Stop buttons. Restart and stop ask for confirmation first.

## First run

```text
ops_hosts action=add name=web-1 host=10.0.0.11 user=deploy key=~/.ssh/id_ed25519 defaultHost=true
```

Then just ask:

```text
看一下 web-1 的状态
nginx 最近 50 行日志
把 web-1 上的 my-api 重启一下（我确认）
```

## Limits (deliberately not implemented yet)

- No interactive PTY: long interactive sessions need the terminal panel plugins.
- No cloud APIs (Aliyun/Tencent/AWS). This kit only speaks SSH.
- No metric history or alerting: `ops_status` is a point-in-time snapshot.
- No Windows remoting: SSH to Windows works only if the host runs an SSH server
  with a POSIX-like shell.

## License

MIT


## 0.3.0 — backups, health score, certificates, cron, config history, deploy

- **Backups & restore.** `mysqldump` for a database or `tar.gz` for a directory,
  stored under `/home/backup` by default, keep N copies, restore in one click.
- **Health score.** 0–100 per host with the two or three issues that matter,
  shown on the server detail page.
- **Certificates.** Every nginx `server_name` is probed for its expiry date;
  `certbot renew --dry-run` before a real renewal; alerts at 14 / 7 / 3 days.
- **Scheduled tasks.** The server crontab, readable and editable from the panel.
- **Config history.** Every `.bak.<ts>` version of a file can be diffed and
  rolled back.
- **One-click deploy.** git pull → build → restart → health check, with an
  automatic rollback to the previous commit when the health check fails.

Panel navigation: overview → server detail with ten sub-pages
(summary, monitor, config, apps, logs, files, terminal, backups, tasks, deploy).

## Alert delivery

Alerts produced by the scheduler (host down, disk pressure, failed units, monitor
failures, certificate expiry) are pushed to the configured channels:

- `feishu` → `{"msg_type":"text","content":{"text":...}}`
- `dingtalk` / `wecom` → `{"msgtype":"text","text":{"content":...}}`
- `webhook` → `{"text":...,"alerts":[...]}` for anything else

Each channel chooses which levels it receives (critical / warning / info). The
same alert is not resent within 10 minutes. Channels live in
`~/.dsh/ops-kit/channels.json` with mode 0600, because the URL itself is a secret.
