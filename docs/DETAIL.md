# Ops kit — server operations from a chat

## What it is

A DeepSeek Harness bundle for running Linux servers without leaving the
conversation. It contributes **34 agent tools and a sidebar panel**, and it
never needs an agent installed on the target host.

Authentication is either your existing SSH key / ssh-agent (through the system
`ssh` client in `BatchMode`, so the plugin never reads your key files) or a
password you store per host (through the plugin's own `ssh2` client, the only
path that keeps a secret on disk).

## What it adds

- **Inventory and connect** — host list, connectivity/latency test, public-key
  installation, a read-only scan of ports, services, containers, nginx sites,
  java processes, crontab and mounts.
- **Look at a host, read-only** — status snapshot, parallel check of every host,
  0–100 health score, CPU/memory/disk samples, top processes, directory sizes,
  log tails, file listings, certificate expiry, and a plain-language diagnosis.
- **Change something, with confirm guards** — one shell command, the same command
  across hosts, systemd start/stop/restart, docker restart, killing a pid,
  journal cleanup, and monitor management. Everything that changes state
  requires `confirm: true` and fails closed instead of asking in a second turn.
- **Config and files** — read a config file, write one after backing it up, and
  diff or roll back any `.bak.<ts>` version.
- **Backups, certificates, schedule, deploy** — MySQL dump or directory archive
  with retention and restore, certificate probing with `certbot renew --dry-run`,
  crontab editing, and git pull → build → restart → health check with automatic
  rollback when the health check fails.
- **Alerts and AI** — delivery to Feishu / DingTalk / WeCom / any webhook with
  per-channel levels and 10-minute dedupe, plus a natural-language `ops_ask` that
  runs read-only commands itself.

## Panel

A sidebar page with ten sub-pages per host: overview, monitor, config, apps,
logs, files, terminal (a real PTY), backups, tasks and deploy. The overview runs
one host or all hosts and records each run in history. Restart, stop, restore and
rollback all ask for confirmation in the panel first.

## Requirements

- macOS or Linux host running DSH with `ssh` on `PATH`.
- Key or ssh-agent authentication already working for each host (`ssh -o
  BatchMode=yes user@host true` must succeed) — or `ssh2` present in the profile
  if you use stored passwords.
- Remote Linux with `systemctl` for the service tools; Docker is optional and
  detected per call. Privileged actions need the host configured with
  `sudo: true` and `sudo -n` allowed on the target.

## Data and safety

State lives in `$DSH_HOME/ops-kit/` (default `~/.dsh/ops-kit/`), deliberately
outside the profile so upgrading or removing the bundle never loses the
inventory: `hosts.json`, `config.json`, `history.json`, `state.json`,
`alerts.json`, `channels.json`, and — only when passwords are used —
`secrets.json`.

`secrets.json` and `channels.json` are mode 0600. Passwords in `secrets.json`
are **base64-encoded, not encrypted**; treat that file as a secret. Webhook URLs
are secrets too, which is why `channels.json` is 0600.

Tool output is clipped at 8 KB with an explicit truncation marker.

## Limitations

- SSH only: no cloud provider APIs, no Docker Compose or k8s orchestration.
- Metric retention is a bounded row cap, not a time-series database.
- Windows targets need an SSH server with a POSIX-like shell.
