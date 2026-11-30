// The types of paper/boolean, paper/offset and paper/smoothing, on plain
// paths:
import { contains, subtract, unite } from 'paper/boolean'
import type { RegionValues } from 'paper/boolean'
import { offset, outline } from 'paper/offset'
import type { ProfileStop } from 'paper/offset'
import { simplify, smooth } from 'paper/smoothing'
import type { PathValues } from 'paper/smoothing'

const square = (x: number): RegionValues => ({
  paths: [
    { segments: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]], closed: true }
  ],
  fillRule: 'nonzero'
})
const union: RegionValues = unite([square(0), square(5)])
const difference = subtract(square(0), [square(5)])
const inside: boolean = contains(union, [1, 1])
const grown = offset(difference, 2, { join: 'round' })
// @ts-expect-error: not a join
offset(difference, 2, { join: 'rounded' })
const stroke = outline([{ segments: [[0, 0], [10, 0]], closed: false }], {
  width: 4,
  cap: 'square'
})
const dashed = outline([{ segments: [[0, 0], [10, 0]], closed: false }], {
  dashArray: [2, 1],
  dashOffset: 1
})
// @ts-expect-error: not a dash array
outline([], { dashArray: 2 })
// Paths can have the stops of a stroke profile:
const stops: ProfileStop[] = [
  { offset: 0, width: 0.5 },
  { offset: 10, width: 2, aspect: 0.5, angle: 45, smooth: false }
]
outline([{ segments: [[0, 0], [10, 0]], closed: false, profile: stops }])
// @ts-expect-error: not a property of stops
outline([{ segments: [], closed: false, profile: [{ offset: 0, size: 2 }] }])
console.log(inside, grown.paths.length, stroke.paths.length, dashed)
const points: PathValues = {
  segments: [[0, 0], [10, 4], [20, 6]],
  closed: false
}
const smoothed: PathValues = smooth(points, {
  type: 'catmull-rom',
  factor: 0.5
})
const fitted: PathValues = simplify(smoothed, { tolerance: 1, from: 0, to: -1 })
console.log(fitted.segments.length)
// @ts-expect-error: not a type of smoothing
smooth(points, { type: 'bezier' })
