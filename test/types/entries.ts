// The types that paper/paperscript and paper/hosted add to the scope:
import paper, { Size } from 'paper'
import { PaperScript } from 'paper/paperscript'
import { HostItem } from 'paper/hosted'
import type { Host } from 'paper/hosted'

paper.setup(new Size(100, 100))
const compiled = PaperScript.compile('var point = new Point(10, 20) * 2')
const result: unknown = PaperScript.execute(compiled, paper, {
  url: 'script.js'
})
// @ts-expect-error: not an option
PaperScript.execute('', paper, { sourceMap: true })
// @ts-expect-error: scripts are executed by PaperScript.execute()
paper.execute('')
const host: Host | null = null
console.log(result, host, HostItem.name)
// The namespace of types comes with the scope from the other entries too:
import hosted from 'paper/hosted'
const hostedPoint: hosted.Point = new hosted.Point(1, 2)
console.log(hostedPoint)
