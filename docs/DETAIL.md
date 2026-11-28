# Ops kit — server operations from chat

## What it is

A host-only DeepSeek Harness bundle. It contributes five tools and no UI. Every
remote action goes through the system `ssh` client in `BatchMode`, so the plugin
never sees a password or a key file.

## Tools

- `ops_hosts` — the inventory. `action=list|add|remove`, stored in
  `$DSH_HOME/ops-kit/hosts.json` (default `~/.dsh/ops-kit/hosts.json`).
- `ops_status` — one call returns uptime/load, memory, root disk, failed systemd
  units and running containers. Read-only by construction: it runs a fixed
  command string.
- `ops_run` — one free-form command. A short denylist (filesystem formatting,
  `rm -rf /`, `dd` to a block device, shutdown/reboot) requires `confirm=true`.
- `ops_service` — `systemctl` status/logs/start/stop/restart for one unit.
- `ops_docker` — `docker ps/logs/inspect/restart`.

`start`, `stop`, `restart` and `docker restart` all require `confirm=true`; the
tool fails closed when it is missing rather than asking in a second turn.

## Requirements

- macOS or Linux host running DSH.
- `ssh` on `PATH`, and key/agent authentication already working for each host.
- Remote Linux with `systemctl` for the service tools; Docker is optional and
  detected per call.

## Data and safety

Hosts are stored as plain JSON with no secrets: name, host, user, port, key
path, and a `sudo` flag. The plugin does not store passwords and has no network
client of its own. Sudo actions run as `sudo -n`, so they fail instead of
hanging on a password prompt.

## Limitations

- Point-in-time only: no metric retention, no alerting.
- No PTY, no file transfer (use an SSH workspace plugin for that).
- Windows targets need an SSH server with a POSIX shell.
