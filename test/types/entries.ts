// The types that paper/paperscript and paper/hosted add to the scope:
import paper, { Size } from 'paper'
import { PaperScript } from 'paper/paperscript'
import { HostItem } from 'paper/hosted'
import type { Host } from 'paper/hosted'

paper.setup(new Size(100, 100))
const compiled = PaperScript.compile('var point = new Point(10, 20) * 2')
const result: unknown = paper.execute(compiled.code, { url: 'script.js' })
// @ts-expect-error: not an option
paper.execute('', { sourceMap: true })
const host: Host | null = null
console.log(result, host, HostItem.name)
