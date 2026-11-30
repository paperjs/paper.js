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

import { SegmentSelection, paintItem } from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { DrawParam } from '../item/draw.ts'
import type { Path } from './Path.ts'
import type { Segment } from './Segment.ts'
import type { SegmentPoint } from './SegmentPoint.ts'

export function drawPath(
  path: Path,
  ctx: CanvasRenderingContext2D,
  param: DrawParam,
  viewMatrix: Matrix,
  strokeMatrix: Matrix | null | undefined
) {
  const dontPaint = param.dontFinish || param.clip
  if (!param.dontStart) {
    ctx.beginPath()
  }
  if (path.hasFill() || path.hasStroke() || dontPaint) {
    // Prepare the canvas path if we have any situation that
    // requires it to be defined.
    drawSegments(ctx, path, strokeMatrix)
    if (path._closed) {
      ctx.closePath()
    }
  }
  if (!dontPaint) {
    paintItem(path, ctx, param, viewMatrix, strokeMatrix)
  }
}

export function drawPathSelection(
  path: Path,
  ctx: CanvasRenderingContext2D,
  matrix: Matrix
) {
  ctx.beginPath()
  drawSegments(ctx, path, matrix)
  // Now stroke it and draw its handles:
  ctx.stroke()
  const { handleSize, segmentSize } = path._project!._scope.settings
  // segmentSize is null by default, which falls back on handleSize:
  drawHandles(
    ctx,
    path._segments,
    matrix,
    handleSize,
    segmentSize != null ? segmentSize : handleSize
  )
}

// Note that in the drawing code below we're often accessing _x and _y on
// point objects that were read from segments. This is because the
// SegmentPoint class overrides the plain x / y properties with getter /
// setters and stores the values in these private properties internally. To
// avoid calling of getter functions all the time we directly access these
// private properties here. The distinction between normal Point objects and
// SegmentPoint objects maybe seem a bit tedious but is worth the benefit in
// performance.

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
  const miniSize = segmentSize - 2
  const miniHalf = half - 1
  const coords = new Array(6)
  let pX: number
  let pY: number

  function drawHandle(index: number) {
    const hX = coords[index]
    const hY = coords[index + 1]
    if (handleSize > 0 && (pX !== hX || pY !== hY)) {
      ctx.beginPath()
      ctx.moveTo(pX, pY)
      ctx.lineTo(hX, hY)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(hX, hY, handleHalf, 0, Math.PI * 2, true)
      ctx.fill()
    }
  }

  for (let i = 0, l = segments.length; i < l; i++) {
    const segment = segments[i]
    const selection = segment._selection
    segment._transformCoordinates(matrix, coords)
    pX = coords[0]
    pY = coords[1]
    if (selection & SegmentSelection.HANDLE_IN) {
      drawHandle(2)
    }
    if (selection & SegmentSelection.HANDLE_OUT) {
      drawHandle(4)
    }
    if (segmentSize > 0) {
      // Draw a rectangle at segment.point:
      ctx.fillRect(pX - half, pY - half, segmentSize, segmentSize)
      // If the point is not selected, draw a white square that is 1px
      // smaller on all sides, but only draw it if size is big enough.
      if (miniSize > 0 && !(selection & SegmentSelection.POINT)) {
        const { fillStyle } = ctx
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(pX - miniHalf, pY - miniHalf, miniSize, miniSize)
        ctx.fillStyle = fillStyle
      }
    }
  }
}

function drawSegments(
  ctx: CanvasRenderingContext2D,
  path: Path,
  matrix: Matrix | null | undefined
) {
  const segments = path._segments
  const { length } = segments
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
    let handle: SegmentPoint

    // Optimise code when no matrix is provided by accessing segment
    // points hand handles directly, since this is the default when
    // drawing paths. Matrix is only used for drawing selections and
    // when #strokeScaling is false.
    if (matrix) {
      segment._transformCoordinates(matrix, coords)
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
        handle = segment._handleIn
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
      handle = segment._handleOut
      outX = prevX + handle._x
      outY = prevY + handle._y
    }
  }

  for (let i = 0; i < length; i++) {
    drawSegment(segments[i])
  }
  // Close path by drawing first segment again
  if (path._closed && length > 0) {
    drawSegment(segments[0])
  }
}
