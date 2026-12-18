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

import { SegmentSelection, getWindow, paintItem } from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { DrawParam } from '../item/draw.ts'
import type { Path } from './Path.ts'
import type { Segment } from './Segment.ts'

const { PI, abs, max } = Math

export function drawPath(
  path: Path,
  ctx: CanvasRenderingContext2D,
  param: DrawParam,
  viewMatrix: Matrix,
  strokeMatrix: Matrix | null | undefined
) {
  ctx.beginPath()
  let outline: Path2D | null | undefined
  if (path.hasFill() || path.hasStroke()) {
    // Not where it's drawn through the stroke matrix, which changes with the
    // view:
    const Path2D = !strokeMatrix && getPath2D()
    if (Path2D) {
      // Paths drawn again without changing keep their outline. The first draw
      // after a change only marks them, so paths that change on each frame
      // don't build outlines they never reuse:
      outline = path._outline
      if (outline === null) {
        outline = path._outline = new Path2D()
        drawPathGeometry(path, outline, null)
      } else if (!outline) {
        path._outline = null
      }
    }
    if (!outline) {
      drawPathGeometry(path, ctx, strokeMatrix)
    }
  }
  paintItem(path, ctx, param, viewMatrix, strokeMatrix, outline || undefined)
}

// Hosts and workers without a window provide Path2D globally:
function getPath2D(): typeof Path2D | undefined {
  return getWindow()?.Path2D ?? globalThis.Path2D
}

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

export function drawPathSelection(
  path: Path,
  ctx: CanvasRenderingContext2D,
  matrix: Matrix
) {
  const { handleSize, segmentSize } = path._project!._scope.settings
  // segmentSize is null by default, which falls back on handleSize:
  const size = segmentSize ?? handleSize
  // Paths smaller than the square of a point disappear under it, so one
  // square in their middle stands for the outline and all points, which keeps
  // large selections of small paths fast. Those with selected segments are
  // being edited and keep it all, and empty paths draw nothing:
  const { width, height, center } = path.internalBounds
  const { a, b, c, d } = matrix
  const extent =
    path._segmentSelection || path.isEmpty()
      ? Infinity
      : max(abs(a) * width + abs(c) * height, abs(b) * width + abs(d) * height)
  if (extent < size) {
    const { x, y } = matrix._transformPoint(center)
    drawPoint(ctx, x, y, size, false)
  } else {
    ctx.beginPath()
    drawSegments(ctx, path, matrix)
    ctx.stroke()
    drawHandles(ctx, path._segments, matrix, handleSize, size)
  }
}

// Draws the square of a point, with a white square inside that is 1px smaller
// on all sides if the point isn't selected and the size is big enough:
function drawPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  isSelected: boolean
) {
  const half = size / 2
  ctx.fillRect(x - half, y - half, size, size)
  if (!isSelected && size > 2) {
    const { fillStyle } = ctx
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x - half + 1, y - half + 1, size - 2, size - 2)
    ctx.fillStyle = fillStyle
  }
}

function drawHandles(
  ctx: CanvasRenderingContext2D,
  segments: Segment[],
  matrix: Matrix,
  handleSize: number,
  segmentSize: number
) {
  // Only draw the handles and segments whose size is positive.
  const handleHalf = handleSize / 2
  const half = segmentSize / 2
  const coords = new Array(6)
  let pX: number
  let pY: number
  // The last point that was drawn:
  let lastX = NaN
  let lastY = NaN
  let lastSelection = 0

  function drawHandle(index: number) {
    const hX = coords[index]
    const hY = coords[index + 1]
    if (handleSize > 0 && (pX !== hX || pY !== hY)) {
      ctx.beginPath()
      ctx.moveTo(pX, pY)
      ctx.lineTo(hX, hY)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(hX, hY, handleHalf, 0, PI * 2, true)
      ctx.fill()
    }
  }

  for (const segment of segments) {
    const selection = segment._selection
    segment._getCoordinates(matrix, coords)
    pX = coords[0]
    pY = coords[1]
    if (selection & SegmentSelection.HANDLE_IN) {
      drawHandle(2)
    }
    if (selection & SegmentSelection.HANDLE_OUT) {
      drawHandle(4)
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
  const coords = new Array(6)
  let first = true
  let curX: number
  let curY: number
  let prevX: number
  let prevY: number
  let inX: number
  let inY: number
  let outX: number
  let outY: number

  function drawSegment(segment: Segment) {
    // Optimize for drawing paths without a matrix, which is only used for
    // selections and when #strokeScaling is false:
    if (matrix) {
      segment._getCoordinates(matrix, coords)
      curX = coords[0]
      curY = coords[1]
    } else {
      const point = segment._point
      curX = point._x
      curY = point._y
    }
    if (first) {
      ctx.moveTo(curX, curY)
      first = false
    } else {
      if (matrix) {
        inX = coords[2]
        inY = coords[3]
      } else {
        const handle = segment._handleIn
        inX = curX + handle._x
        inY = curY + handle._y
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
      const handle = segment._handleOut
      outX = prevX + handle._x
      outY = prevY + handle._y
    }
  }

  for (const segment of segments) {
    drawSegment(segment)
  }
  // Close path by drawing first segment again
  if (path._closed && segments.length > 0) {
    drawSegment(segments[0])
  }
}
