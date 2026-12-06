import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let acorn = null
let eslintScope = null
try {
  acorn = require('acorn')
  eslintScope = require('eslint-scope')
} catch { /* 没装 acorn/eslint-scope 时跳过（npm i -D acorn eslint-scope） */ }

const GLOBALS = new Set([
  'window', 'document', 'navigator', 'localStorage', 'fetch', 'setTimeout', 'setInterval',
  'clearInterval', 'clearTimeout', 'requestAnimationFrame', 'encodeURIComponent', 'encodeURI',
  'JSON', 'Math', 'Date', 'Number', 'String', 'Boolean', 'Array', 'Object', 'Promise', 'Error',
  'RegExp', 'parseInt', 'parseFloat', 'isNaN', 'console', 'Intl', 'URL', 'URLSearchParams',
  'AbortController', 'Buffer', 'structuredClone', 'alert', 'confirm', 'prompt', 'undefined',
  'Set', 'Map', 'Blob', 'FileReader', 'Uint8Array', 'atob', 'btoa',
  'NaN', 'Infinity', 'globalThis', 'process', 'require', 'module', 'exports',
])

function analyze() {
  const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const ast = acorn.parse(source, { ecmaVersion: 2022, sourceType: 'script', locations: true, ranges: true })
  const manager = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'script' })

  // 真正解析不到任何作用域的引用 = 运行时 ReferenceError
  const unresolved = new Map()
  for (const scope of manager.scopes) {
    for (const ref of scope.references) {
      if (ref.resolved) continue
      const name = ref.identifier.name
      if (GLOBALS.has(name)) continue
      if (!unresolved.has(name)) unresolved.set(name, ref.identifier.loc.start.line)
    }
  }

  // 组件里用了 Panel 作用域的变量却没通过 props 传入
  const targets = []
  ;(function walk(node) {
    if (!node || typeof node.type !== 'string') return
    if (node.type === 'FunctionDeclaration' && node.id && /Tab$/.test(node.id.name)) targets.push(node)
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range') continue
      const value = node[key]
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value.type === 'string') walk(value)
    }
  })(ast)

  let panelNames = new Set()
  for (const scope of manager.scopes) {
    const block = scope.block
    if (block && block.type === 'FunctionDeclaration' && block.id && block.id.name === 'Panel') {
      for (const v of scope.variables) panelNames.add(v.name)
    }
  }

  const missingProps = []
  for (const fn of targets) {
    const scope = manager.acquire(fn)
    if (!scope) continue
    const local = new Set(scope.variables.map(v => v.name))
    for (const ref of scope.through) {
      const name = ref.identifier.name
      if (!panelNames.has(name) || local.has(name)) continue
      missingProps.push(`${fn.id.name} 使用了 Panel 的 ${name}，但没有作为 props 传入（第 ${ref.identifier.loc.start.line} 行）`)
    }
  }
  return { unresolved: [...unresolved], missingProps }
}

test('client.js 没有解析不到的标识符', { skip: !acorn && 'acorn 未安装' }, () => {
  const { unresolved } = analyze()
  assert.deepEqual(unresolved, [], '未定义的标识符:\n' + unresolved.map(([n, l]) => `  ${n} (line ${l})`).join('\n'))
})

test('组件没有漏传 Panel 作用域的 props', { skip: !acorn && 'acorn 未安装' }, () => {
  const { missingProps } = analyze()
  assert.deepEqual(missingProps, [], missingProps.join('\n'))
})
