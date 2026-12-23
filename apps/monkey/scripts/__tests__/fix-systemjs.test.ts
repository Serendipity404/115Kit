import { describe, expect, it } from 'vitest'
import {
  FIX_MARKER,
  FIX_PRELUDE,
  wrapSystemJS,
} from '../fix-systemjs.mjs'

/** 样例 userscript 源码（头部注释 + bundle） */
const SAMPLE = `// ==UserScript==
// @name 115Kit
// @version 1.0.0
// @include https://115.com/*
// ==/UserScript==

System.addImportMap({ imports: { "vue": "user:vue" } });
System.set("user:vue", (() => { const _ = Vue; return _; })());
System.register("./__entry.js", [], (function () { return { execute: function () {} }; }));
System.import("./__entry.js", "./");
`

describe('fix-systemjs', () => {
  it('wrapSystemJS 在 bundle 前插入加固代码', () => {
    const wrapped = wrapSystemJS(SAMPLE)

    // 保留头部注释
    expect(wrapped).toContain('// @name 115Kit')
    expect(wrapped).toContain('// ==/UserScript==')

    // 加固代码：固定 baseURL，不遮蔽/不删除全局 System
    expect(wrapped).toContain(FIX_PRELUDE.trim())
    expect(wrapped).toContain(FIX_MARKER)
    expect(wrapped).toContain('typeof System !== \'undefined\'')
    expect(wrapped).toContain('System = new System.constructor()')
    expect(wrapped).toContain('__sys.config({ baseURL:')

    // bundle 代码完整保留且在加固代码之后
    expect(wrapped).toContain('System.addImportMap')
    expect(wrapped).toContain('System.import("./__entry.js", "./");')
    const preludeIdx = wrapped.indexOf(FIX_PRELUDE.trim())
    const bundleIdx = wrapped.indexOf('System.addImportMap')
    expect(preludeIdx).toBeGreaterThan(-1)
    expect(bundleIdx).toBeGreaterThan(preludeIdx)
  })

  it('wrapSystemJS 幂等', () => {
    const once = wrapSystemJS(SAMPLE)
    const twice = wrapSystemJS(once)
    expect(twice).toBe(once)
  })

  it('wrapSystemJS 无 bundle 时抛错', () => {
    expect(() => wrapSystemJS('// 只有注释')).toThrow('未找到 bundle 代码起点')
  })
})
