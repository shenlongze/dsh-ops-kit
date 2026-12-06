import test from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { __test } from '../index.js'

const { q, clip, pickHost, safeUnit, classifyCommand, fileAllowed, fsSafePath, logSafePath, jobSnapshot, friendlyUnit, appKey, loadState } = __test

test('q() 用单引号包裹，内嵌单引号被转义', () => {
  assert.equal(q("a'b"), "'a'\\''b'")
  assert.equal(q('/etc/nginx/$(id).conf'), "'/etc/nginx/$(id).conf'")
  assert.equal(q('a; rm -rf /'), "'a; rm -rf /'")
  assert.ok(q('x"y').startsWith("'"), '不能再用双引号包裹')
})

test('q() 阻止 $(...) 与反引号展开（单引号内不展开）', () => {
  const quoted = q('/etc/nginx/$(touch /tmp/pwned).conf')
  assert.ok(quoted.startsWith("'") && quoted.endsWith("'"))
  assert.ok(quoted.includes('$(touch'), '内容保留，但被单引号保护')
  const backtick = q('`id`')
  assert.equal(backtick, "'`id`'")
})

test('危险命令会被识别', () => {
  const dangerous = [
    'rm -rf /var/www',
    'rm -r ~/data',
    'sudo rm -rf /*',
    'dd if=/dev/zero of=/dev/sda bs=1M',
    'mkfs.ext4 /dev/sda1',
    'shutdown -h now',
    'systemctl reboot',
    'crontab -r',
    'chmod -R 000 /',
    ':(){ :|:& };:',
    'mysql -e "drop database shop"',
    'docker system prune -af',
    'truncate -s 0 /var/log/nginx/access.log',
  ]
  for (const command of dangerous) {
    const result = classifyCommand(command)
    assert.equal(result.dangerous, true, `应判定危险: ${command}`)
    assert.ok(result.reasons.length > 0)
  }
})

test('普通命令不应误报', () => {
  const safe = ['ls -la /var/log', 'systemctl restart nginx', 'rm file.txt', 'docker ps', 'cat /etc/nginx/nginx.conf']
  for (const command of safe) {
    assert.equal(classifyCommand(command).dangerous, false, `不应判定危险: ${command}`)
  }
})

test('safeUnit 只接受合法 unit 名', () => {
  assert.equal(safeUnit('nginx.service'), 'nginx.service')
  assert.equal(safeUnit('my-api@blue.service'), 'my-api@blue.service')
  assert.throws(() => safeUnit('nginx; rm -rf /'), /不合法/)
  assert.throws(() => safeUnit(''), /required/)
})

test('pickHost 选择主机与默认主机', () => {
  const hosts = [{ name: 'a', host: '10.0.0.1' }, { name: 'b', host: '10.0.0.2' }]
  assert.equal(pickHost({ hosts: [hosts[0]] }, undefined).name, 'a')
  assert.throws(() => pickHost({ hosts }, undefined), /host is required/)
  assert.equal(pickHost({ hosts, defaultHost: 'b' }, undefined).name, 'b')
  assert.equal(pickHost({ hosts }, '10.0.0.2').name, 'b')
  assert.throws(() => pickHost({ hosts: [] }, undefined), /no hosts/)
  assert.throws(() => pickHost({ hosts }, 'nope'), /unknown host/)
})

test('fileAllowed 只放行可编辑配置区', () => {
  assert.equal(fileAllowed('/etc/nginx/nginx.conf'), true)
  assert.equal(fileAllowed('/etc/nginx/$(id).conf'), true) // 内容由 q() 负责转义
  assert.equal(fileAllowed('/etc/passwd'), false)
  assert.equal(fileAllowed('/root/.ssh/id_rsa'), false)
  assert.equal(fileAllowed('etc/nginx/nginx.conf'), false)
  assert.equal(fileAllowed('/tmp/x.conf'), false)
})

test('fsSafePath 拒绝根目录与系统目录', () => {
  assert.throws(() => fsSafePath('/'))
  assert.throws(() => fsSafePath('/etc'))
  assert.throws(() => fsSafePath('relative/path'))
  assert.equal(fsSafePath('/var/www/site'), '/var/www/site')
  assert.equal(fsSafePath('/etc/nginx/conf.d/site.conf'), '/etc/nginx/conf.d/site.conf')
})

test('logSafePath 只认日志路径，且拒绝 ..', () => {
  assert.equal(logSafePath('/var/log/nginx/access.log'), true)
  assert.equal(logSafePath('/var/log/nginx/../shadow.log'), false)
  assert.equal(logSafePath('/etc/nginx/access.log'), false)
  assert.equal(logSafePath('relative/access.log'), false)
})

test('clip 按字符截断并说明', () => {
  assert.equal(clip('abcd', 10), 'abcd')
  const out = clip('a'.repeat(30), 10)
  assert.ok(out.startsWith('a'.repeat(10)))
  assert.ok(out.includes('20 字符已省略'))
})

test('jobSnapshot 输出结构稳定且裁剪输出', () => {
  const job = { id: 'j1', kind: 'backup', label: '备份', host: 'web', status: 'done', startedAt: '2026-12-06T00:00:00.000Z', output: 'x'.repeat(5000), error: '', result: { ok: true } }
  const snap = jobSnapshot(job)
  assert.equal(snap.id, 'j1')
  assert.equal(snap.status, 'done')
  assert.ok(snap.output.includes('字符已省略'))
  assert.deepEqual(snap.result, { ok: true })
})

test('friendlyUnit 用 Description，缺省回退到清洗后的 unit 名', () => {
  assert.equal(friendlyUnit('nginx.service', ''), '网站服务（Nginx）')
  assert.equal(friendlyUnit('mysqld.service', 'MySQL Server'), '数据库（MySQL）')
  assert.equal(friendlyUnit('bookpad.service', 'Bookpad API'), 'Bookpad API')
  assert.equal(friendlyUnit('scorepocket.service', ''), 'scorepocket')
  assert.equal(friendlyUnit('site_total.service', ''), 'site total')
})

test('appKey 稳定且带类型前缀', () => {
  assert.equal(appKey('service', 'nginx.service'), 'service:nginx.service')
  assert.equal(appKey('java', 'score-pocket'), 'java:score-pocket')
})

test('loadState 保留告警冷却等字段', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-state-'))
  fs.mkdirSync(path.join(dir, 'ops-kit'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'ops-kit', 'state.json'), JSON.stringify({
    hosts: { a: 1 }, lastRunAt: 123, monitorAlertAt: { m1: 456 }, monitorSuppressed: { h: 789 },
  }))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  try {
    const state = await loadState()
    assert.equal(state.lastRunAt, 123)
    assert.deepEqual(state.monitorAlertAt, { m1: 456 })
    assert.deepEqual(state.monitorSuppressed, { h: 789 })
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
