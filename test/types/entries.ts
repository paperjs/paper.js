// The types that paper/paperscript and paper/hosted add to the scope:
import paper, { Size } from 'paper'
import { PaperScript } from 'paper/paperscript'
import { HostItem } from 'paper/hosted'
import type { Host } from 'paper/hosted'

paper.setup(new Size(100, 100))
const compiled = PaperScript.compile('var point = new Point(10, 20) * 2')
const declared: string[] = compiled.declared
console.log(declared)
const result: unknown = PaperScript.execute(compiled, paper, {
  url: 'script.js'
})
// @ts-expect-error: not an option
PaperScript.execute('', paper, { sourceMap: true })
// @ts-expect-error: scripts are executed by PaperScript.execute()
paper.execute('')
const host: Host | null = null
console.log(result, host, HostItem.name)
// The globals of scripts are the scope's objects and what the entries add:
const globals: PaperScript.Globals = paper
console.log(
  globals.view.size,
  globals.settings.handleSize,
  new globals.Path(),
  globals.Key.isDown('a'),
  globals.PaperScript.compile(''),
  globals.HostItem.name
)
// @ts-expect-error: the agent stays on the scope
console.log(globals.agent)
// @ts-expect-error: only for objects of the classes
console.log(globals.className)
// @ts-expect-error: Base is imported
console.log(globals.Base)
// @ts-expect-error: and isn't on the scope either
console.log(paper.Base)
// @ts-expect-error: methods of the scope aren't globals
globals.setup(new Size(100, 100))
// The namespace of types comes with the scope from the other entries too:
import hosted from 'paper/hosted'
const hostedPoint: hosted.Point = new hosted.Point(1, 2)
console.log(hostedPoint)
