/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */

import { describe, onTestFinished, vi } from 'vitest'
import paper, {
  Color,
  PaperScope,
  Path,
  Point,
  Size,
  Tool
} from 'paper'
import { PaperScript } from 'paper/paperscript'
import { equals, isNodeContext, ok, test } from '../helpers.js'

const { document, window } = paper

describe('PaperScript', () => {
  function executeCode(code, expected) {
    try {
      equals(PaperScript.execute(code, paper), expected, code)
    } catch (err) {
      ok(false, err + '')
    }
  }

  test('PaperScript with prefix decrement operators', () => {
    executeCode(
      'var j = 0; for (var i = 10; i > 0; i--) { j++ }; module.exports = j',
      10
    )
    executeCode(
      'var x = 1; var y = 4 * --x; y; module.exports = x + " " + y',
      '0 0'
    )
  })

  test('PaperScript with suffix increment operators', () => {
    executeCode(
      'var j = 0; for (var i = 0; i < 10; ++i) { j++ }; module.exports = j',
      10
    )
    // #691
    executeCode(
      'var x = 1; x = x++; module.exports = x',
      1
    )
    executeCode(
      'var x = 1; var y = 4 * x++; y; module.exports = x + " " + y',
      '2 4'
    )
  })

  // Each case: code that exports its results, and the expected exports:
  function executeUpdates(cases) {
    cases.forEach(([code, expected]) => executeCode(code, expected))
  }

  const updateCases = [
    // Statements and sequences:
    ['var x = 1; x++; ++x; x--, ++x; module.exports = x', 3],
    // Operands of logical, conditional and binary operators:
    ['var x = 1, y = true && x++; module.exports = [x, y]', [2, 1]],
    ['var x = 1, y = true && ++x; module.exports = [x, y]', [2, 2]],
    ['var x = 0, y = false || x--; module.exports = [x, y]', [-1, 0]],
    ['var x = 1, y = x ? x++ : 0; module.exports = [x, y]', [2, 1]],
    ['var x = 1, y = 10 * x++ + ++x; module.exports = [x, y]', [3, 13]],
    // Sequences, arguments and literals:
    ['var x = 1, y = (x++, x++); module.exports = [x, y]', [3, 2]],
    [
      'function f(a, b) { return [a, b]; }\n' +
      'var x = 1; module.exports = f(x++, ++x).concat(x)',
      [1, 3, 3]
    ],
    [
      'var x = 1, a = [x++, x], o = { v: x-- }; module.exports = [a, o.v, x]',
      [[1, 2], 2, 1]
    ],
    // Assignments of properties, returns and loops:
    [
      'var x = 1, o = {}; o.v = x++; o.w = --x; module.exports = [o.v, o.w, x]',
      [1, 1, 1]
    ],
    [
      'var x = 1; function f() { return x++; } module.exports = [f(), x]',
      [1, 2]
    ],
    [
      'for (var i = 0, j = 0; i < 3; i++, j++) {} module.exports = [i, j]',
      [3, 3]
    ],
    ['var i = 3, n = 0; while (i--) n++; module.exports = [i, n]', [-1, 3]],
    // Properties evaluate their object and key once:
    [
      'var calls = 0, o = { v: 1 }, a = [1];\n' +
      'function obj() { calls++; return o; }\n' +
      'function key() { calls++; return 0; }\n' +
      'var r = [obj().v++, ++obj().v, a[key()]++, ++a[key()],\n' +
      '  obj()["v"]--];\n' +
      'obj().v++;\n' +
      'module.exports = [r, o.v, a[0], calls]',
      [[1, 3, 1, 3, 3], 3, 3, 6]
    ],
    // Points are updated through operator overloading:
    [
      'var p = new Point(1, 2), q = p++, r = ++p; module.exports = [p, q, r]',
      [new Point(3, 4), new Point(1, 2), new Point(3, 4)]
    ],
    [
      'var o = { p: new Point(1, 2) }, q = o.p--; module.exports = [o.p, q]',
      [new Point(0, 1), new Point(1, 2)]
    ]
  ]

  test('PaperScript update expressions', () => {
    executeUpdates(updateCases)
    executeUpdates([
      [
        'var x = 1, f = () => x++, g = () => ++x;\n' +
        'module.exports = [f(), g(), x]',
        [1, 3, 3]
      ]
    ])
  })

  test('PaperScript update expressions in minified code', () => {
    // Minimized from socket.io's client:
    executeUpdates([
      [
        'var o = 2, t = "a=="; "=" === t[t.length - 2] && o--;\n' +
        'module.exports = o',
        1
      ],
      [
        'var S = { requestsCount: 0 };\n' +
        'function F() {\n' +
        '  "undefined" != typeof S &&\n' +
        '    (this.B = S.requestsCount++, this.C = 1)\n' +
        '}\n' +
        'var f = new F(); module.exports = [f.B, f.C, S.requestsCount]',
        [0, 1, 1]
      ]
    ])
  })

  test('PaperScript keeps keywords apart from replaced expressions', () => {
    // Minified code puts operators right after keywords:
    executeCode(
      'function f(i) { return-1!=i } module.exports = f(1) + " " + f(-1)',
      'true false'
    )
    executeCode(
      'var a = [1]; module.exports = typeof-a[0] + " " + (void-a[0])',
      'number undefined'
    )
  })

  if (isNodeContext) {
    test('PaperScript in the first line of the page', () => {
      // Inline code that no line break precedes in the page, as in minified
      // pages. The browser's test page has line breaks before its body:
      const source = 'var a = 1;'
      document.body.innerHTML = `<script type="text/paperscript">${
        source
      }</script>`
      try {
        const { code } = PaperScript.compile(source, {
          url: window.location.href,
          sourceMaps: 'inline'
        })
        equals(/sourceMappingURL=/.test(code), true)
      } finally {
        document.body.innerHTML = ''
      }
    })
  }

  test('PaperScript with inline source maps', () => {
    const source = 'var a = 1;\nvar b = 2;',
      { code } = PaperScript.compile(source, {
        url: 'test.js',
        sourceMaps: 'inline'
      }),
      match = code.match(
        /\n\/\/# sourceMappingURL=data:application\/json;charset=utf-8,(\S+)\n/
      ),
      map = JSON.parse(decodeURIComponent(match[1]))
    equals(map.version, 3)
    equals(map.sources, ['test.js'])
    equals(map.sourcesContent, [source])
    // One group of mappings per line of generated code:
    equals(map.mappings.split(';').length, 2)
  })

  if (!isNodeContext) {
    test('PaperScript.load() with source urls (#1753)', async () => {
      const current = paper,
        canvas = document.createElement('canvas')
      canvas.id = 'paperscript-canvas'
      document.body.appendChild(canvas)

      async function load(code, src, detached) {
        const script = document.createElement('script')
        script.type = 'text/paperscript'
        script.setAttribute('canvas', canvas.id)
        if (src) {
          script.setAttribute('data-src', src)
        } else {
          script.text = code
        }
        if (detached) {
          PaperScript.load(script)
        } else {
          document.body.appendChild(script)
          PaperScript.load(script)
          document.body.removeChild(script)
        }
        // Scripts with a source run once fetched, and so do the ones after:
        const scope = getScope()
        const stack = await vi.waitUntil(() => scope.stack)
        scope.stack = null
        return stack
      }

      // With the built library, PaperScript doesn't set the global `paper`,
      // so get the canvas' scope:
      function getScope() {
        return PaperScope.get(canvas.getAttribute('data-paper-scope'))
      }

      // Stack traces name the sourceURL that devtools list the code under:
      const src = 'data:text/plain,paper.stack=new%20Error().stack;'

      let stack = await load(null, src)
      ok(stack.indexOf(src) !== -1, stack)
      stack = await load('paper.stack = new Error("inline").stack;')
      ok(stack.indexOf(document.baseURI) !== -1, stack)
      // Inline code that isn't part of the html:
      stack = await load(
        'paper.stack = new Error("detached").stack;',
        null,
        true
      )
      ok(stack.indexOf(document.baseURI) !== -1, stack)
      getScope().remove()
      document.body.removeChild(canvas)
      current.activate()
    })
  }

  if (!isNodeContext) {
    test('PaperScript.load() with scripts of a canvas', () => {
      const current = paper,
        canvas = document.createElement('canvas'),
        scripts = []
      canvas.id = 'paperscript-load-canvas'
      document.body.appendChild(canvas)

      function createScript(code, type, attributes) {
        const script = document.createElement('script')
        script.type = type
        script.text = code
        script.setAttribute('canvas', canvas.id)
        for (const name in attributes) {
          script.setAttribute(name, attributes[name])
        }
        document.body.appendChild(script)
        scripts.push(script)
        return script
      }

      const first = createScript(
        'paper.loaded = ["first"];',
        'text/paperscript'
      )
      const scope = PaperScript.load(first)
      equals(scope.view.element === canvas, true)
      // Further scripts of the canvas share its scope, also as
      // text/x-paperscript:
      const second = createScript(
        'paper.loaded.push("second");',
        'text/x-paperscript'
      )
      equals(PaperScript.load(second) === scope, true)
      // Loaded scripts and ignored ones don't load (again):
      const ignored = createScript(
        'paper.loaded.push("ignored");',
        'text/paperscript',
        { ignore: 'true' }
      )
      equals(PaperScript.load(first), undefined)
      equals(PaperScript.load(ignored), undefined)
      // Without a script, all scripts of the document that aren't loaded
      // load:
      createScript('paper.loaded.push("third");', 'text/paperscript')
      PaperScript.load()
      equals(scope.loaded, ['first', 'second', 'third'])
      // Scripts of a missing canvas throw:
      const missing = createScript('', 'text/paperscript')
      missing.setAttribute('canvas', 'missing-canvas')
      let message
      try {
        PaperScript.load(missing)
      } catch (e) {
        message = e.message
      }
      equals(message, `Unable to find canvas with id 'missing-canvas'.`)
      scripts.forEach(script => document.body.removeChild(script))
      scope.remove()
      document.body.removeChild(canvas)
      current.activate()
    })
  }

  test('PaperScript keeps the native globals (#1832)', () => {
    const exports = PaperScript.execute(
      'module.exports.symbol = Symbol;\n' +
      'module.exports.event = Event;\n' +
      'module.exports.path = Path;',
      paper
    )
    // Paper.js's classes of the same names don't shadow the native ones:
    equals(
      () => exports.symbol === Symbol && exports.symbol !== paper.Symbol,
      true,
      'Symbol'
    )
    // In the browser, the tests load the sources directly, which declares
    // Paper.js's classes as globals, so only Node.js has the native Event:
    if (isNodeContext) {
      equals(() => exports.event !== paper.Event, true, 'Event')
    }
    equals(() => exports.path === Path, true, 'Path')
  })

  test('PaperScript passes fields set on the scope over globals', () => {
    // Hosts such as sketch.paperjs.org provide their own console this way:
    const logged = []
    paper.console = {
      log(value) {
        logged.push(value)
      }
    }
    try {
      PaperScript.execute('console.log("logged");', paper)
    } finally {
      delete paper.console
    }
    equals(logged, ['logged'])
  })

  test('PaperScript.execute(code, scope, { handlerNames })', () => {
    const exports = PaperScript.execute(
      `function onStop() { return 'stopped'; }\n` +
      'function onStart() {}',
      paper,
      { handlerNames: ['onStop'] }
    )
    equals(() => exports.onStop(), 'stopped')
    equals(() => exports.onStart, undefined)
  })

  test('PaperScript.execute(code, scope, { globals })', () => {
    // Hosts that run several scripts in one scope give each its own values,
    // ahead of the scope's:
    const run = globals =>
      PaperScript.execute('module.exports = [script, settings];', paper, {
        globals
      })
    equals(run({ script: 'one' }), ['one', paper.settings])
    equals(run({ script: 'two', settings: 'own' }), ['two', 'own'])
  })

  test('PaperScript.execute(code, scope, { globals: { tool } })', () => {
    const tool = new Tool()
    const count = paper.tools.length
    const exports = PaperScript.execute(
      'function onMouseDown() {}\n' +
      'module.exports.tool = tool;',
      paper,
      { globals: { tool } }
    )
    equals(() => exports.tool === tool, true, 'the tool of the code')
    equals(() => tool.onMouseDown === exports.onMouseDown, true, 'handlers')
    equals(paper.tools.length, count, 'no further tool')
    tool.remove()
  })

  test('PaperScript.execute(code, scope, { install: false })', () => {
    // Hosts install the exported handlers themselves, and remove them:
    const { view } = paper
    const active = new Tool()
    const tool = new Tool()
    active.activate()
    const exports = PaperScript.execute(
      'function onFrame() {}\n' +
      'function onResize() {}\n' +
      'function onMouseDown() {}',
      paper,
      { globals: { tool }, install: false }
    )
    equals(
      () =>
        [exports.onFrame, exports.onResize, exports.onMouseDown].map(
          handler => typeof handler
        ),
      ['function', 'function', 'function'],
      'exports'
    )
    equals(() => paper.tool === active, true, 'the active tool stays')
    equals(tool.onMouseDown, null, 'tool.onMouseDown')
    equals(view.onFrame, null, 'view.onFrame')
    equals(view.onResize, null, 'view.onResize')
    tool.remove()
    active.remove()
  })

  test('PaperScript creates a tool for onActivate()', () => {
    const exports = PaperScript.execute('function onActivate() {}', paper),
      tool = paper.tools[paper.tools.length - 1]
    equals(() => tool && tool.onActivate === exports.onActivate, true)
    if (tool) {
      tool.remove()
    }
  })

  test('PaperScript passes the globals that the code refers to', () => {
    // In nested functions, template literals, shorthand properties,
    // default values and computed keys:
    const exports = PaperScript.execute(
      'function getSize() { return `${view.size.width}`; }\n' +
      'var object = { project };\n' +
      'function getPoint(point = new Point(1, 2)) { return point; }\n' +
      'var keys = { [Color.name]: 1 };\n' +
      'export { getSize, object, getPoint, keys };',
      paper
    )
    equals(exports.getSize(), `${paper.view.size.width}`)
    equals(exports.object.project === paper.project, true)
    equals(exports.getPoint(), new Point(1, 2))
    equals(Object.keys(exports.keys), ['Color'])
  })

  test('PaperScript exports the handlers that the code defines', () => {
    const count = paper.tools.length
    // Declared, and assigned:
    const exports = PaperScript.execute(
      'function onMouseDown() {}\nonFrame = function() {};',
      paper
    )
    equals(typeof exports.onMouseDown, 'function')
    equals(typeof exports.onFrame, 'function')
    equals(paper.tools.length, count + 1)
    paper.tools.at(-1).remove()
  })

  test('PaperScript only creates a tool for code that refers to it', () => {
    const count = paper.tools.length
    // Names in comments, strings and as property names aren't the handlers:
    PaperScript.execute(
      '// onMouseDown\n' +
      'var name = "onMouseDrag";\n' +
      'var handlers = { onMouseUp: 1 };\n' +
      'var tools = handlers.tool;',
      paper
    )
    equals(paper.tools.length, count)
    PaperScript.execute('tool.minDistance = 10;', paper)
    equals(paper.tools.length, count + 1)
    paper.tools.at(-1).remove()
  })

  test('PaperScript with ES2015+ syntax', () => {
    const exports = PaperScript.execute(
      'const offset = (point) => point + [1, 1];\n' +
      'let { x, y } = offset(new Point(1, 2));\n' +
      'module.exports.result = `${x},${y}`;',
      paper
    )
    equals(exports.result, '2,3')
  })

  test('PaperScript exports', () => {
    let exports = PaperScript.execute(
      'export function multiply(a, b) { return a * b; }\n' +
      'var a = 1, b = 2;\n' +
      'export { a, b as c };\n' +
      'export var point = new Point(1, 2) + 1;',
      paper
    )
    equals(() => exports.multiply(2, 3), 6, 'export function')
    equals(() => [exports.a, exports.c], [1, 2], 'export { a, b as c }')
    equals(() => exports.point, new Point(2, 3), 'export var')
    // Exported variables are local variables too, also several in a row
    // and from destructuring:
    exports = PaperScript.execute(
      'export var a = 1, b = new Point(1, 2) + a;\n' +
      'export const { x, y: [z] } = { x: -b, y: [a * 2] };',
      paper
    )
    equals(
      () => [exports.a, exports.b, exports.x, exports.z],
      [1, new Point(2, 3), new Point(-2, -3), 2],
      'export var a, b'
    )
    // Without semicolons:
    exports = PaperScript.execute(
      'export const big = new Point(1, 2) * 2\n' +
      'export function twice(a) { return a * 2 }',
      paper
    )
    equals(
      () => [exports.big, exports.twice(2)],
      [new Point(2, 4), 4],
      'without semicolons'
    )
    // The default export sits next to the named ones:
    exports = PaperScript.execute(
      'export default function(a) { return a + 1; }\n' +
      'export const name = "add";',
      paper
    )
    equals(
      () => [exports.default(1), exports.name, exports.__esModule],
      [2, 'add', true],
      'export default'
    )
    // Named functions and classes stay declared in the script:
    exports = PaperScript.execute(
      'export default function add(a) { return a + 1 }\n' +
      'export const two = add(1)',
      paper
    )
    equals(
      () => [exports.default(2), exports.two],
      [3, 2],
      'export default function add()'
    )
    exports = PaperScript.execute(
      'export default class A {}\n' +
      'export const a = new A()',
      paper
    )
    equals(
      () => exports.a instanceof exports.default,
      true,
      'export default class A'
    )
  })

  test('PaperScript imports', () => {
    const modules = {
        'default.js': 'export default new Point(1, 2) * 2;',
        'named.js': (
          'export const x = 1;\n' +
          'export function f() { return 2; }'
        ),
        'all.js': (
          'export * from "named.js";\n' +
          'export * from "default.js";\n' +
          'export { x as y } from "named.js";'
        ),
        // A CommonJS-style module:
        'common.js': 'module.exports = { a: 1 };'
      },
      calls = [],
      cache = {}
    // Like a host's loader, run each module once:
    function importModule(specifier, url) {
      calls.push(specifier + ' from ' + url)
      return (
        cache[specifier] ||
        (cache[specifier] = PaperScript.execute(
          modules[specifier],
          paper,
          { url: specifier, importModule }
        ))
      )
    }
    const exports = PaperScript.execute(
      'import point from "default.js";\n' +
      'import { x, f as g } from "named.js";\n' +
      'import * as all from "all.js";\n' +
      'import common from "common.js";\n' +
      'import * as commonAll from "common.js";\n' +
      'export const result = [point, x, g(), all.x, all.y,\n' +
      '    "default" in all, common.a, commonAll.a,\n' +
      '    commonAll.default === common];',
      paper,
      { url: 'main.js', importModule }
    )
    equals(
      () => exports.result,
      [new Point(2, 4), 1, 2, 1, 1, false, 1, 1, true]
    )
    equals(
      calls,
      [
        'default.js from main.js',
        'named.js from main.js',
        'all.js from main.js',
        'named.js from all.js',
        'default.js from all.js',
        'named.js from all.js',
        'common.js from main.js',
        'common.js from main.js'
      ],
      'specifiers as written, with the importing url'
    )
    let message
    try {
      PaperScript.execute('import "named.js";', paper)
    } catch (e) {
      message = e.message
    }
    equals(
      message,
      `Unable to import 'named.js': no loader was passed ` +
      'to PaperScript.execute().'
    )
    // Compiled code imports with the url it was compiled with, as it is
    // evaluated with it:
    const urls = []
    PaperScript.execute(
      PaperScript.compile('import "named.js";', { url: 'compiled.js' }),
      paper,
      {
        importModule: (specifier, url) => urls.push(url),
        evaluate: (source, url) => urls.push(url) && (0, eval)(source)
      }
    )
    equals(urls, ['compiled.js', 'compiled.js'], 'compiled code')
  })

  test('PaperScript import attributes', () => {
    const calls = []
    function importModule(specifier, url, attributes) {
      calls.push([specifier, attributes])
      return { x: 1 }
    }
    PaperScript.execute(
      'import { x } from "a.js" with { type: "paperscript" };\n' +
      'import b from "b.js" with { "type": "javascript" };\n' +
      'import "c.js";\n' +
      'export { x as y } from "d.js" with { type: "paperscript" };\n' +
      'export * from "e.js" with { type: "paperscript" };\n' +
      'export * as f from "f.js" with { type: "paperscript" };',
      paper,
      { importModule }
    )
    equals(calls, [
      ['a.js', { type: 'paperscript' }],
      ['b.js', { type: 'javascript' }],
      ['c.js', undefined],
      ['d.js', { type: 'paperscript' }],
      ['e.js', { type: 'paperscript' }],
      ['f.js', { type: 'paperscript' }]
    ])
  })

  test('PaperScript dynamic import attributes', assert => {
    const done = assert.async()
    const calls = [],
      order = []
    function importModule(specifier, url, attributes) {
      calls.push([specifier, attributes])
      return { x: 1 }
    }
    // Log the order in which specifier and options are evaluated:
    paper.log = value => {
      order.push(value)
      return value
    }
    let exports
    try {
      exports = PaperScript.execute(
        'module.exports.results = [\n' +
        '    import(log("a.js"), log({ with: { type: "paperscript" } })),\n' +
        '    import("b.js", {}),\n' +
        '    import("c.js")\n' +
        '];',
        paper,
        { importModule }
      )
    } finally {
      delete paper.log
    }
    Promise.all(exports.results)
      .then(() => {
        equals(calls, [
          ['a.js', { type: 'paperscript' }],
          ['b.js', undefined],
          ['c.js', undefined]
        ])
        equals(
          order,
          ['a.js', { with: { type: 'paperscript' } }],
          'the options are evaluated once, after the specifier'
        )
      })
      .then(done, error => {
        ok(false, error + '')
        done()
      })
  })

  test('PaperScript compound assignments evaluate their targets once', () => {
    executeCode(
      'var calls = 0;\n' +
      'function index() { calls++; return 0; }\n' +
      'function object() { calls++; return o; }\n' +
      'var points = [new Point(1, 1)], o = { p: new Point(1, 1) };\n' +
      'points[index()] += [1, 2];\n' +
      'object().p *= 2;\n' +
      'module.exports = [calls, points[0], o.p, (o.p -= 1)];',
      [2, new Point(2, 3), new Point(2, 2), new Point(1, 1)]
    )
  })

  test('PaperScript exports from destructuring with defaults and rests', () => {
    const exports = PaperScript.execute(
      'export const { a = 1, ...rest } = { b: 2 };\n' +
      'export const [x = new Point(1, 2) * 2, ...ys] = [undefined, 4, 5];',
      paper
    )
    equals(
      () => [exports.a, exports.rest, exports.x, exports.ys],
      [1, { b: 2 }, new Point(2, 4), [4, 5]]
    )
  })

  test('PaperScript binary operators', () => {
    // Each case: the code of an expression, and its expected result:
    ;[
      ['new Point(1, 2) + new Point(3, 4)', new Point(4, 6)],
      ['new Point(1, 2) + 1', new Point(2, 3)],
      ['new Point(1, 2) + [3, 4]', new Point(4, 6)],
      ['new Point(5, 5) - new Point(1, 2)', new Point(4, 3)],
      ['new Point(1, 2) * 2', new Point(2, 4)],
      ['new Point(1, 2) * new Point(3, 4)', new Point(3, 8)],
      ['new Point(4, 6) / 2', new Point(2, 3)],
      ['new Point(5, 7) % 3', new Point(2, 1)],
      ['new Size(10, 20) * 2', new Size(20, 40)],
      ['new Size(10, 20) + new Size(1, 2)', new Size(11, 22)],
      ['new Color(0.2, 0.4, 0.6) * 2', new Color(0.4, 0.8, 1.2)],
      [
        'new Color(0.2, 0.2, 0.2) + new Color(0.1, 0.2, 0.3)',
        new Color(0.3, 0.4, 0.5)
      ],
      // Precedence and parentheses are kept:
      ['new Point(1, 1) + new Point(1, 2) * 2', new Point(3, 5)],
      ['(new Point(1, 1) + new Point(1, 2)) * 2', new Point(4, 6)],
      // Operands that aren't Paper.js objects behave as in JavaScript, also
      // on the left of one, as only the left operand is overloaded:
      ['1 + 2 * 3', 7],
      ['1 + new Point(1, 2)', '1{ x: 1, y: 2 }'],
      ['"a" + 1', 'a1'],
      ['"x" + new Point(1, 2)', 'x{ x: 1, y: 2 }'],
      ['7 % 4', 3]
    ].forEach(entry => {
      executeCode('module.exports = ' + entry[0], entry[1])
    })
  })

  test('PaperScript operators on numbers in variables', () => {
    // Operations on literals alone are left as they are, so the numbers
    // come from variables:
    executeCode(
      'var a = 6, b = 4, s = "5";\n' +
      'module.exports = [a + b, a - b, a * b, a / b, a % b, a == "6", ' +
      'a != b, -a, +s]',
      [10, 2, 24, 1.5, 2, true, true, -6, 5]
    )
  })

  test('PaperScript equality operators', () => {
    ;[
      ['new Point(1, 2) == new Point(1, 2)', true],
      ['new Point(1, 2) == [1, 2]', true],
      ['new Point(1, 2) != new Point(1, 2)', false],
      ['new Point(1, 2) != new Point(2, 1)', true],
      ['new Size(1, 2) == new Size(1, 2)', true],
      ['new Color(1, 0, 0) == new Color(1, 0, 0)', true],
      ['1 == "1"', true],
      ['null == undefined', true],
      ['"a" != "b"', true]
    ].forEach(entry => {
      executeCode('module.exports = ' + entry[0], entry[1])
    })
  })

  test('PaperScript unary operators', () => {
    ;[
      ['-new Point(1, -2)', new Point(-1, 2)],
      ['+new Point(1, 2)', new Point(1, 2)],
      ['-new Size(1, 2)', new Size(-1, -2)],
      ['-5', -5],
      ['+"5"', 5],
      [
        'var p = new Point(1, 2); module.exports = -p * 2',
        new Point(-2, -4)
      ]
    ].forEach(entry => {
      executeCode(
        /module\.exports/.test(entry[0])
          ? entry[0]
          : 'module.exports = ' + entry[0],
        entry[1]
      )
    })
  })

  test('PaperScript compound assignments', () => {
    executeCode(
      'var p = new Point(1, 2); p += [10, 0]; module.exports = p',
      new Point(11, 2)
    )
    executeCode(
      'var p = new Point(1, 2); p *= 2; p -= 1; p /= 2; ' +
      'module.exports = p',
      new Point(0.5, 1.5)
    )
    // On properties and elements, the most common use in scripts:
    executeCode(
      'var path = Path.circle({ center: [50, 50], radius: 10 });' +
      ' path.position += [10, 0]; module.exports = path.position',
      new Point(60, 50)
    )
    executeCode(
      'var points = [new Point(1, 2)]; points[0] *= 3; ' +
      'module.exports = points[0]',
      new Point(3, 6)
    )
    executeCode(
      'var o = { s: new Size(1, 2) }; o["s"] += 1; ' +
      'module.exports = o.s',
      new Size(2, 3)
    )
    // Numbers and strings behave as in JavaScript:
    executeCode('var n = 1; n += 2; n *= 3; module.exports = n', 9)
    executeCode('var s = "a"; s += 1; module.exports = s', 'a1')
    // Bitwise compound assignments stay native, Points have no such methods:
    executeCode('var n = 6; n |= 1; n &= 5; n ^= 1; module.exports = n', 4)
    executeCode('var o = { n: 6 }; o["n"] |= 1; module.exports = o.n', 7)
  })

  test('PaperScript.compile() with empty code', () => {
    equals(PaperScript.compile('').code, '')
  })

  test('PaperScript with operator overloading turned off', () => {
    const code = 'var p = new Point(1, 2); module.exports = p + 1;'
    equals(
      PaperScript.compile(code, {
        paperFeatures: { operatorOverloading: false }
      }).code,
      code
    )
    equals(
      PaperScript.execute(code, paper, {
        paperFeatures: { operatorOverloading: false }
      }),
      '{ x: 1, y: 2 }1'
    )
  })

  test('PaperScript with null options', () => {
    const code = 'module.exports = new Point(1, 2) + 1;'
    equals(
      PaperScript.compile(code, null).code,
      PaperScript.compile(code).code
    )
    equals(
      PaperScript.compile(code, { paperFeatures: null }).code,
      PaperScript.compile(code).code
    )
    equals(PaperScript.execute(code, paper, null), new Point(2, 3))
  })

  test('PaperScript.execute() globals', () => {
    const exports = PaperScript.execute(
      'module.exports = {\n' +
      '    project: project === paper.project,\n' +
      '    view: view === paper.view,\n' +
      '    point: new Point(1, 2) instanceof paper.Point\n' +
      '};',
      paper
    )
    equals(exports, { project: true, view: true, point: true })
  })

  test('PaperScript.execute() only passes what scripts use as globals', () => {
    const countDefined = names =>
      PaperScript.execute(
        `module.exports = [${names.map(name => `typeof ${name}`)}]`,
        paper
      ).filter(type => type !== 'undefined').length
    // The scope's objects, and the namespaces and functions next to the
    // classes:
    const globals = [
      'paper',
      'project',
      'view',
      'projects',
      'tools',
      'settings',
      'version',
      'ChangeFlag',
      'Key',
      'Numerical',
      'PaperScope',
      'PaperScript',
      'exportJson',
      'importJson'
    ]
    equals(countDefined(globals), globals.length)
    // What describes the environment stays on the scope, and the base class
    // in the module:
    equals(countDefined(['agent', 'support', 'className', 'Base']), 0)
    equals(
      PaperScript.execute('module.exports = paper.agent', paper),
      paper.agent
    )
  })

  // Scripts only see the globals of paper's `self` in browsers, not in Node:
  if (!isNodeContext) {
    test('PaperScript.execute() with a scope installed globally', () => {
      const current = paper,
        scope = new PaperScope().setup(new Size(10, 10)),
        keys = new Set(Object.keys(self))
      scope.install(self)
      onTestFinished(() => {
        for (const key of Object.keys(self)) {
          if (!keys.has(key)) {
            delete self[key]
          }
        }
        scope.remove()
        current.activate()
      })
      // The installed project and view follow the active project:
      const exports = PaperScript.execute(
        'var first = project,\n' +
        '    second = new Project(new Size(10, 10)),\n' +
        '    isSecond = project === second && view === second.view;\n' +
        'first.activate();\n' +
        'module.exports = {\n' +
        '    second: isSecond && second !== first,\n' +
        '    first: project === first && project === paper.project,\n' +
        '    view: view === first.view\n' +
        '};',
        scope
      )
      equals(exports, { second: true, first: true, view: true })
    })
  }

  test('PaperScript.execute() handlers', () => {
    const { view } = paper,
      exports = PaperScript.execute(
        'var calls = [];\n' +
        'function onFrame(event) { calls.push("frame"); }\n' +
        'function onResize(event) { calls.push("resize"); }\n' +
        'function onMouseDown(event) {}\n' +
        'module.exports.calls = calls;\n' +
        'module.exports.tool = tool;',
        paper
      )
    equals(
      () => (
        view.onFrame === exports.onFrame &&
        view.onResize === exports.onResize
      ),
      true,
      'view handlers'
    )
    // onResize is called once right away, so scripts can lay out:
    equals(exports.calls, ['resize'], 'onResize called once')
    equals(
      () => (
        exports.tool && (
          exports.tool.onMouseDown ===
          exports.onMouseDown
        )
      ),
      true,
      'tool handlers on the created tool'
    )
    view.onFrame = view.onResize = null
    exports.tool.remove()
  })

  test('PaperScript.execute() emits the view size to onResize', () => {
    const { view } = paper
    view.zoom = 2
    const exports = PaperScript.execute(
      'function onResize(event) { module.exports.event = event; }',
      paper
    )
    const { size, delta } = exports.event
    view.zoom = 1
    view.onResize = null
    equals(size, new Size(view.viewSize))
    equals(delta, new Size())
  })

  if (!isNodeContext) {
    test('PaperScript.load() with several scripts per canvas', () => {
      const current = paper,
        canvas = document.createElement('canvas')
      canvas.id = 'paperscript-scopes'
      document.body.appendChild(canvas)
      function load(code, ignore) {
        const script = document.createElement('script')
        script.type = 'text/paperscript'
        script.setAttribute('canvas', canvas.id)
        if (ignore) {
          script.setAttribute('data-paper-ignore', 'true')
        }
        script.text = code
        document.body.appendChild(script)
        PaperScript.load(script)
        document.body.removeChild(script)
      }
      // Scripts for the same canvas share its scope:
      load('paper.first = view;')
      load('paper.second = paper.first === view;')
      load('paper.ignored = true;', true)
      const scope = PaperScope.get(
        canvas.getAttribute('data-paper-scope')
      )
      equals(() => scope.second, true, 'shared scope')
      equals(() => scope.ignored, undefined, 'data-paper-ignore')
      scope.remove()
      document.body.removeChild(canvas)
      current.activate()
    })
  }

  test('PaperScript syntax errors', () => {
    let message
    try {
      PaperScript.compile('var a = ;')
    } catch (e) {
      message = e.message
    }
    equals(() => /Unexpected token/.test(message), true, message)
  })

  test('PaperScript syntax errors name the url', () => {
    let message
    try {
      PaperScript.compile('var a = 1;\nvar b = ;', { url: 'test.js' })
    } catch (e) {
      message = e.message
    }
    equals(message, 'Unexpected token (at test.js:2:9)')
  })

  test('PaperScript names the url in stack traces', () => {
    const stack = PaperScript.execute(
      'module.exports = new Error().stack',
      paper,
      { url: 'file:///scripts/test.js' }
    )
    equals(() => stack.indexOf('file:///scripts/test.js:') !== -1, true, stack)
  })

  test('PaperScript stack traces have the lines of the code', () => {
    const stack = PaperScript.execute(
      '// One\n// Two\nmodule.exports = new Error().stack',
      paper,
      { url: 'file:///scripts/lines.js' }
    )
    equals(() => /lines\.js:3:\d+/.test(stack), true, stack)
  })

  test('PaperScript stack traces have the lines of code that awaits', assert => {
    const done = assert.async()
    PaperScript.execute(
      'await null;\n// Two\nthrow new Error("failed");',
      paper,
      { url: 'file:///scripts/awaits.js' }
    ).then(
      () => {
        ok(false, 'the code should reject')
        done()
      },
      error => {
        equals(
          () => /awaits\.js:3:\d+/.test(error.stack),
          true,
          error.stack
        )
        done()
      }
    )
  })

  test('PaperScript activates the tool that it creates', () => {
    // Hosts that run several scripts in one scope send events to its tool:
    PaperScript.execute('function onMouseDown() {}', paper)
    const first = paper.tools.at(-1),
      second = PaperScript.execute(
        'var calls = 0;\n' +
        'function onActivate() { calls++; }\n' +
        'module.exports.tool = tool;\n' +
        'module.exports.calls = () => calls;',
        paper
      )
    equals(() => paper.tool === second.tool, true)
    // The run doesn't activate it through its own handler:
    equals(() => second.calls(), 0)
    second.tool.remove()
    first.remove()
  })

  test('PaperScript passes the tool that it creates, once', () => {
    // With another tool active, `tool` is still the one the code creates:
    const other = new Tool()
    other.activate()
    // Strict code throws on parameters that appear twice:
    PaperScript.execute('tool.minDistance = 10;', paper, {
      evaluate: source => (0, eval)(`'use strict'; ${source}`)
    })
    const tool = paper.tools.at(-1)
    equals(() => tool !== other && tool.minDistance, 10)
    equals(other.minDistance, null)
    tool.remove()
    other.remove()
  })

  test('PaperScript.compile() lists the static imports', () => {
    const { imports } = PaperScript.compile(
      'import { x } from "a.js" with { type: "paperscript" };\n' +
      'import b, * as c from "b.js";\n' +
      'import "c.js";\n' +
      'const later = import("dynamic.js");\n' +
      'export { x as y } from "d.js";\n' +
      'export * from "e.js" with { "type": "javascript" };\n' +
      'export * as f from "a.js";'
    )
    equals(imports, [
      { specifier: 'a.js', attributes: { type: 'paperscript' } },
      { specifier: 'b.js', attributes: undefined },
      { specifier: 'c.js', attributes: undefined },
      { specifier: 'd.js', attributes: undefined },
      { specifier: 'e.js', attributes: { type: 'javascript' } },
      { specifier: 'a.js', attributes: undefined }
    ])
    equals(PaperScript.compile('var a = 1').imports, [])
    equals(PaperScript.compile('var a = 1').declared, [])
    equals(
      PaperScript.compile('var a = /x/g').imports,
      [],
      'regular expressions'
    )
  })

  test('PaperScript.execute() with an asynchronous evaluator', async () => {
    const scope = paper
    const other = new PaperScope()
    const evaluate = source => Promise.resolve((0, eval)(source))
    const promise = PaperScript.execute(
      'function onFrame() {}\nmodule.exports = { scope: paper }',
      scope,
      { evaluate }
    )
    equals(promise instanceof Promise, true, 'returns a Promise')
    // The code runs in its scope, also if another one is active by then:
    other.activate()
    const exports = await promise
    equals(exports.scope === scope, true)
    equals(paper === scope, true, 'the scope is active again')
    equals(typeof scope.view.onFrame, 'function', 'handlers are installed')
    scope.view.onFrame = null
    // With top-level await, the exports are not a Promise of a Promise:
    const awaited = await PaperScript.execute(
      'module.exports = await Promise.resolve(42)',
      scope,
      { evaluate }
    )
    equals(awaited, 42)
    // Errors reject, also those of the evaluator:
    const getError = promise =>
      promise.then(
        () => null,
        error => error.message
      )
    equals(
      await getError(
        PaperScript.execute('throw new Error("code")', scope, {
          evaluate
        })
      ),
      'code'
    )
    equals(
      await getError(
        PaperScript.execute('var a', scope, {
          evaluate: () => Promise.reject(new Error('evaluate'))
        })
      ),
      'evaluate'
    )
    // Synchronous evaluators keep throwing and returning directly:
    equals(
      PaperScript.execute('module.exports = 1', scope, {
        evaluate: source => (0, eval)(source)
      }),
      1
    )
    let thrown
    try {
      PaperScript.execute('throw new Error("sync")', scope, {
        evaluate: source => (0, eval)(source)
      })
    } catch (error) {
      thrown = error.message
    }
    equals(thrown, 'sync')
    other.remove()
  })

  test('PaperScript.execute() with an evaluator', () => {
    let evaluated
    const stack = PaperScript.execute(
      'module.exports = new Error().stack',
      paper,
      {
        url: 'file:///scripts/test.js',
        evaluate(source, url) {
          evaluated = url
          return (0, eval)(source)
        }
      }
    )
    equals(evaluated, 'file:///scripts/test.js')
    // The code keeps its line numbers:
    equals(
      () => stack.indexOf('file:///scripts/test.js:1:') !== -1,
      true,
      stack
    )
  })

  test('PaperScript dynamic imports', assert => {
    const done = assert.async()
    const modules = {
      'shapes.js': PaperScript.execute(
        'export default "shapes";\n' +
        'export const size = new Size(2, 3) * 2;',
        paper
      ),
      'common.js': PaperScript.execute(
        'module.exports = { a: 1 };',
        paper
      )
    }
    // The loader may also return a Promise for dynamic imports:
    function importModule(specifier) {
      return Promise.resolve(modules[specifier])
    }
    const exports = PaperScript.execute(
        'var name = "shapes";\n' +
        'module.exports.shapes = import(name + ".js");\n' +
        'module.exports.common = import("common.js");',
        paper,
        { importModule }
      ),
      failed = PaperScript.execute(
        'module.exports.result = import("shapes.js");',
        paper
      )
    Promise.all([exports.shapes, exports.common])
      .then(results => {
        equals(
          () => [results[0].default, results[0].size],
          ['shapes', new Size(4, 6)],
          'the namespace of an ES module'
        )
        equals(
          () => [results[1].a, results[1].default.a],
          [1, 1],
          'the namespace of CommonJS-style exports'
        )
        return failed.result
      })
      .then(
        () => {
          ok(false, 'import() without a loader should reject')
        },
        error => {
          equals(
            error.message,
            `Unable to import 'shapes.js': no loader ` +
            'was passed to PaperScript.execute().',
            'import() without a loader rejects'
          )
        }
      )
      .then(done, error => {
        ok(false, error + '')
        done()
      })
  })

  test('PaperScript with top-level await', assert => {
    const done = assert.async()
    // The handlers are installed once the code has run:
    const exports = PaperScript.execute(
        'var size = await Promise.resolve(new Size(2, 3));\n' +
        'for await (var factor of [Promise.resolve(2)])\n' +
        '    size *= factor;\n' +
        'function onMouseDown() {}\n' +
        'module.exports.size = size;',
        paper
      ),
      failed = PaperScript.execute(
        'await Promise.reject(new Error("failed"));',
        paper
      ),
      nested = PaperScript.execute(
        'async function twice(value) { return await value * 2; }\n' +
        'module.exports.twice = twice;',
        paper
      )
    equals(
      () => typeof nested.twice,
      'function',
      'await in functions keeps the exports synchronous'
    )
    exports
      .then(exports => {
        equals(exports.size, new Size(4, 6), 'the exports')
        equals(
          () => paper.tool.onMouseDown === exports.onMouseDown,
          true,
          'the installed handlers'
        )
        paper.tool.remove()
        return failed
      })
      .then(
        () => {
          ok(false, 'a rejected await should reject')
        },
        error => {
          equals(
            error.message,
            'failed',
            'a rejected await rejects'
          )
        }
      )
      .then(done, error => {
        ok(false, error + '')
        done()
      })
  })

  test('PaperScript.execute() runs PaperScript in the scope', () => {
    const exports = PaperScript.execute(
      'module.exports.sum = new Point(1, 2) + 3',
      paper
    )
    equals(exports.sum, new paper.Point(4, 5))
  })

  test('PaperScript binary operators skip matching tokens in comments', () => {
    executeCode(
      'var p = new Point(4, 2) /* 1 / 2 */ / 2;\nmodule.exports = p',
      new Point(2, 1)
    )
    executeCode(
      'var p = new Point(1, 2) // 3 + 4\n + 3;\nmodule.exports = p',
      new Point(4, 5)
    )
  })

  test('PaperScript supports top-level let and const for handlers and globals', () => {
    const onFrame = () => {}
    const onMouseDown = () => {}
    const exports = PaperScript.execute(
      `const onFrame = (${onFrame.toString()});\n` +
      `let onMouseDown = (${onMouseDown.toString()});\n` +
      'const Point = 42;\n' +
      'module.exports.pointValue = Point;',
      paper,
      { install: false }
    )
    equals(typeof exports.onFrame, 'function')
    equals(typeof exports.onMouseDown, 'function')
    equals(exports.pointValue, 42)
    paper.tool?.remove()
  })
})
