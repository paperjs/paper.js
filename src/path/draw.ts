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

import { SegmentSelection } from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Size } from '../basic/Size.ts'
import type { Path } from './Path.ts'

const { PI, abs, max } = Math
const coords = new Array<number>(6)

// NOTE: See Item#_drawGeometry()
export function drawPathGeometry(
  path: Path,
  ctx: CanvasRenderingContext2D | Path2D,
  matrix: Matrix | null | undefined
) {
  drawSegments(ctx, path, matrix)
  if (path._closed) {
    ctx.closePath()
  }
}

// Leaves out paths outside of the view when its size is passed:
export function drawPathSelection(
  path: Path,
  ctx: CanvasRenderingContext2D,
  matrix: Matrix,
  viewSize?: Size
) {
  const { handleSize, segmentSize } = path._project!._scope.settings
  // segmentSize is null by default, which falls back on handleSize:
  const size = segmentSize ?? handleSize
  // Paths smaller than the square of a point disappear under it, so one
  // square in their middle stands for the outline and all points, which keeps
  // large selections of small paths fast. Those with selected segments are
  // being edited and keep it all, and empty paths draw nothing:
  const { x: left, y: top, width, height } = path.internalBounds
  const [a, b, c, d, tx, ty] = matrix._values
  const centerX = left + width / 2
  const centerY = top + height / 2
  const x = centerX * a + centerY * c + tx
  const y = centerX * b + centerY * d + ty
  const extentX = abs(a) * width + abs(c) * height
  const extentY = abs(b) * width + abs(d) * height
  // The handles of selected segments can reach into the view from outside:
  if (
    viewSize &&
    !path._segmentSelection && (
      abs(x - viewSize.width / 2) > (viewSize.width + extentX) / 2 + size ||
      abs(y - viewSize.height / 2) > (viewSize.height + extentY) / 2 + size
    )
  ) {
    return
  }
  const extent =
    path._segmentSelection || path.isEmpty() ? Infinity : max(extentX, extentY)
  // Reading the fill style back from the context is slow, so the points get it
  // once per path, to set it again after their white squares:
  const { fillStyle } = ctx
  if (extent < size) {
    drawPoint(ctx, x, y, size, fillStyle, false)
  } else {
    ctx.beginPath()
    drawSegments(ctx, path, matrix)
    ctx.stroke()
    drawHandles(ctx, path, matrix, handleSize, size, fillStyle)
  }
}

// Draws the square of a point, with a white square inside that is 1px smaller
// on all sides if the point isn't selected and the size is big enough:
function drawPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fillStyle: CanvasRenderingContext2D['fillStyle'],
  isSelected: boolean
) {
  const half = size / 2
  ctx.fillRect(x - half, y - half, size, size)
  if (!isSelected && size > 2) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x - half + 1, y - half + 1, size - 2, size - 2)
    ctx.fillStyle = fillStyle
  }
}

function drawHandle(
  ctx: CanvasRenderingContext2D,
  pX: number,
  pY: number,
  hX: number,
  hY: number,
  half: number
) {
  if (pX !== hX || pY !== hY) {
    ctx.beginPath()
    ctx.moveTo(pX, pY)
    ctx.lineTo(hX, hY)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(hX, hY, half, 0, PI * 2, true)
    ctx.fill()
  }
}

function drawHandles(
  ctx: CanvasRenderingContext2D,
  path: Path,
  matrix: Matrix,
  handleSize: number,
  segmentSize: number,
  fillStyle: CanvasRenderingContext2D['fillStyle']
) {
  const handleHalf = handleSize / 2
  const half = segmentSize / 2
  const hasSelection = path._segmentSelection > 0
  const [a, b, c, d, tx, ty] = matrix._values
  // The last point that was drawn:
  let lastX = NaN
  let lastY = NaN
  let lastSelection = 0

  for (const segment of path._segments) {
    let selection = 0
    let pX: number
    let pY: number
    if (hasSelection) {
      selection = segment._selection
      segment._getCoordinates(matrix, coords)
      pX = coords[0]
      pY = coords[1]
      if (handleSize > 0) {
        if (selection & SegmentSelection.HANDLE_IN) {
          drawHandle(ctx, pX, pY, coords[2], coords[3], handleHalf)
        }
        if (selection & SegmentSelection.HANDLE_OUT) {
          drawHandle(ctx, pX, pY, coords[4], coords[5], handleHalf)
        }
      }
    } else {
      const { _x: x, _y: y } = segment._point
      pX = x * a + y * c + tx
      pY = x * b + y * d + ty
    }
    // Points of the same kind inside the square of the one before them
    // would only cover it, so paths with many points close to each other
    // draw few of them:
    if (
      segmentSize > 0 &&
      !(
        selection === lastSelection &&
        abs(pX - lastX) < half &&
        abs(pY - lastY) < half
      )
    ) {
      drawPoint(
        ctx,
        pX,
        pY,
        segmentSize,
        fillStyle,
        !!(selection & SegmentSelection.POINT)
      )
      lastX = pX
      lastY = pY
      lastSelection = selection
    }
  }
}

// Reads _x / _y of segment points directly, avoiding their getters:
function drawSegments(
  ctx: CanvasRenderingContext2D | Path2D,
  path: Path,
  matrix: Matrix | null | undefined
) {
  const segments = path._segments
  const { length } = segments
  if (!length) return
  const end = path._closed ? length + 1 : length
  let curX: number
  let curY: number
  let prevX = 0
  let prevY = 0
  let inX: number
  let inY: number
  let outX = 0
  let outY = 0

  for (let i = 0; i < end; i++) {
    const segment = segments[i === length ? 0 : i]
    if (matrix) {
      segment._getCoordinates(matrix, coords)
      curX = coords[0]
      curY = coords[1]
    } else {
      const point = segment._point
      curX = point._x
      curY = point._y
    }
    if (i === 0) {
      ctx.moveTo(curX, curY)
    } else {
      if (matrix) {
        inX = coords[2]
        inY = coords[3]
      } else {
        const handleIn = segment._handleIn
        inX = curX + handleIn._x
        inY = curY + handleIn._y
      }
      if (inX === curX && inY === curY && outX === prevX && outY === prevY) {
        ctx.lineTo(curX, curY)
      } else {
        ctx.bezierCurveTo(outX, outY, inX, inY, curX, curY)
      }
    }
    prevX = curX
    prevY = curY
    if (matrix) {
      outX = coords[4]
      outY = coords[5]
    } else {
      const handleOut = segment._handleOut
      outX = prevX + handleOut._x
      outY = prevY + handleOut._y
    }
  }
}
