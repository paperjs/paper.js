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
import type { Path } from './Path.ts'

const { PI } = Math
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

// Draws the selection of a path without the squares of its points that are
// marked as hidden, where the path's own points start at the given index, and
// without its outline if that is hidden too:
export function drawPathSelection(
  path: Path,
  ctx: CanvasRenderingContext2D,
  matrix: Matrix,
  handleSize: number,
  segmentSize: number,
  hidden: Uint8Array,
  start: number,
  isOutlineHidden: boolean
) {
  if (!isOutlineHidden) {
    ctx.beginPath()
    drawSegments(ctx, path, matrix)
    ctx.stroke()
  }
  drawHandles(ctx, path, matrix, handleSize, segmentSize, hidden, start)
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
  hidden: Uint8Array,
  index: number
) {
  // Reading the fill style back from the context is slow, so the points get it
  // once per path, to set it again after their white squares:
  const { fillStyle } = ctx
  const handleHalf = handleSize / 2
  const hasSelection = path._segmentSelection > 0
  const [a, b, c, d, tx, ty] = matrix._values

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
    if (segmentSize > 0 && !hidden[index++]) {
      drawPoint(
        ctx,
        pX,
        pY,
        segmentSize,
        fillStyle,
        !!(selection & SegmentSelection.POINT)
      )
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
