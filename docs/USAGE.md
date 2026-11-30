# dsh-ops-kit — usage guide

Written for someone who has just installed the plugin and wants one server under
control. Tool parameters are deliberately not listed here: that is the schema the
model reads, and it drifts. This covers **prerequisites, the everyday flows, the
settings and troubleshooting**.

---

## 1. Prerequisites (read this first — it prevents half the support questions)

The plugin reaches a host one of two ways. Decide which one applies:

| Path | Needs | Use when |
|---|---|---|
| **Key / ssh-agent** (default) | the system `ssh` can log in without a password (`ssh user@ip` just works) | most cases, preferred |
| **Password** | the `ssh2` package present in this profile | temporary hosts, no key set up yet |

Verify it in **your own terminal** before blaming the plugin:

```bash
ssh -o BatchMode=yes user@ip 'echo ok'   # prints ok only when it truly works
```

`BatchMode=yes` matters — the plugin runs that way. Anything that would prompt
interactively (an unknown host key, a password request) fails the plugin outright
instead of asking.

### Also required

- **A POSIX shell on the target.** A Windows host only works if it runs an SSH
  server with a POSIX-like shell.
- **Passwordless sudo for privileged actions.** Set `sudo: true` on the host and
  allow `sudo -n` on the target (NOPASSWD). Otherwise restart/stop actions fail
  with a permission error; read-only tools are unaffected.

---

## 2. Five minutes to first result

### Add a host

```text
ops_hosts action=add name=web-1 host=10.0.0.11 user=deploy key=~/.ssh/id_ed25519 defaultHost=true
```

IP + user + password also works (stored in `secrets.json`), but key auth is
preferred.

### Prove the connection

```text
ops_ssh_test host=web-1
```

Returns `ok`, latency and the auth kind actually used. **Do not continue until
this is `ok`** — go back to section 1.

> If you added a password and got `ssh2 is not installed in this profile`, that
> profile lacks `ssh2`. Install it, or switch to keys — `ops_ssh_install_key
> host=web-1` pushes this machine's public key using the stored password, after
> which the password is no longer needed.

### Look at it

```text
ops_status host=web-1
```

One call: uptime and load, memory, root disk, failed systemd units, containers.

Every host at once:

```text
ops_check_all
```

### Open the panel

The **Ops** page in the sidebar. It lists hosts, runs one host or all of them,
and is described in section 3.

---

## 3. The ten panel pages

Click a host from the overview; the left side has ten sub-pages:

| Page | What it does |
|---|---|
| **Overview** | health score, key metrics, certificate expiry, backup state |
| **Monitor** | this host's checks (http / port / process / service / script), add, remove, test |
| **Config** | browse common config files; writing backs the old one up as `.bak.<ts>`; history and rollback |
| **Apps** | running services and containers with Logs / Restart / Stop |
| **Logs** | tail of a systemd unit or any log file |
| **Files** | directory listing with sizes and mtimes |
| **Terminal** | a real SSH PTY in the page (needs `ssh2`) |
| **Backups** | list, restore in one click, delete |
| **Tasks** | visual crontab editing |
| **Deploy** | one-click job: git pull → build → restart → health check |

**You do not have to remember log sources**: clicking the source field opens a list — a systemd unit (`nginx.service`), a java process (`pid:3154754`), or a log file (`file:/var/log/x.log`). For a java process the plugin finds the log itself: `journalctl -u` when the process belongs to a unit, otherwise the newest `.log` / `.out` file it has open. The resolved source is shown above the output.

**A java app restarts, so its pid changes**: clicking Logs on a java row uses `jar:<jar file>` instead — it looks up the current pid from the command line, so it keeps working after a restart. If you type a `pid:12345` that no longer exists, the page says so explicitly and rescans the inventory for you.

**Restart, stop, restore and rollback all ask for confirmation first.**

---

## 4. Saying it in plain language

You never need the tool names:

```text
看一下 web-1 的状态
web-1 上 nginx 最近 50 行日志
磁盘满了，看看 / 下面谁占的空间
把 web-1 上的 my-api 重启一下（我确认）
所有机器上跑一下 uptime
web-1 的证书还有几天
```

### Question-style diagnosis

```text
ops_ask host=web-1 question="mysql 还活着吗，为什么连不上"
```

The model picks **read-only** commands itself and answers. A command that would
change state comes back as "needs confirmation" instead of being executed.

### Batch

```text
ops_batch command="df -h" hosts=[web-1,web-2]
```

Omit `hosts` to target every host. Destructive commands need `confirm`.

### Backups

```text
ops_backup host=web-1 action=backup type=mysql database=app
ops_backup host=web-1 action=list
```

Defaults to `/home/backup`, keeps 7 copies; restore and delete both require
confirmation.

---

## 5. Settings (`ops_config`)

Called with no arguments it returns the effective values. Defaults:

| Key | Default | Range | Meaning |
|---|---|---|---|
| `enabled` | `true` | — | run the scheduled background checks |
| `intervalMinutes` | `10` | 1–1440 | background check interval (minutes) |
| `diskWarnPercent` | `90` | 50–99 | alert when root disk exceeds this |
| `metricsMinutes` | `5` | 1–60 | metric sampling interval (minutes) |
| `timeoutSec` | `25` | 5–300 | general request timeout |
| `scanSec` | `90` | 10–600 | inventory scan timeout (raise for many or slow hosts) |
| `actionSec` | `45` | 10–600 | action and log-read timeout |
| `quickCommands` | 6 common commands | up to 12 | shortcuts under the terminal |
| `aiEnabled` | `true` | — | enable the `ops_ask` AI diagnosis |
| `aiProvider` / `aiModel` | empty = DSH default model | — | which model the ops AI uses |

---

## 6. Where the data lives, and how sensitive it is

Everything is under `$DSH_HOME/ops-kit/` (default `~/.dsh/ops-kit/`),
**deliberately outside the profile**, so upgrading or removing the plugin never
loses it.

| File | Contents | Sensitivity |
|---|---|---|
| `hosts.json` | host inventory | low |
| `secrets.json` | passwords, **base64-encoded, not encrypted**, mode 0600 | **high — treat as a key** |
| `channels.json` | alert webhook URLs, mode 0600 | **high — the URL is a secret** |
| `history.json` | history of every check run | low |
| `config.json` | the settings above | low |
| `state.json`, `alerts.json` | scheduler state and alert log | low |

`secrets.json` is **not encrypted**: anyone who can read that file has your
server passwords. Prefer key authentication, or make sure the account on this
machine is trustworthy.

---

## 7. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `ops_ssh_test` fails but typing `ssh` works | the plugin runs in `BatchMode` and never answers prompts. Add the host key to `known_hosts`, or switch to keys |
| `ssh2 is not installed in this profile` | password path without `ssh2`. Install it, or use keys (`ops_ssh_install_key`) |
| restart reports a permission error | host not configured with `sudo: true`, or the target does not allow `sudo -n` |
| a truncation marker at the end of output | output over 8 KB was clipped. Narrow the request (`lines=`, a tighter command) rather than raising the cap |
| scheduled checks never run | `enabled` in `ops_config`; also check whether `scanSec` is too low and everything times out |
| alerts never arrive | expired webhook URL (group bots reset theirs), level mismatch, or the same alert was sent within 10 minutes |
| the panel opens but is empty | confirm the plugin is loaded in that session and that `/ops-kit/api` is not blocked by a reverse proxy |

---

## 8. What happens with state-changing actions

| Action | Requires |
|---|---|
| start / stop / restart a service, restart a container | `confirm: true` |
| `ops_run` with a destructive command (`rm -rf /`, `mkfs`, `dd` to a device, `shutdown`/`reboot`) | `confirm: true`, otherwise refused outright |
| backup restore and delete, config rollback, one-click deploy | `confirm: true` |
| health checks, `ops_status`, `ops_check_all`, `ops_ssh_test`, `ops_ask` | read-only, no confirmation |

The principle: **reading is always free, writing needs a human nod.**
