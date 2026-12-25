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

// SVG path data, read into the commands that build paths, and written from
// their segments, for the path items and for plain descriptions of paths.
import { EPSILON } from '../util/numerical.ts'
import { Formatter } from '../util/Formatter.ts'
import { Point } from '../basic/Point.ts'
import { Size } from '../basic/Size.ts'
import { createEllipticArc } from './arcs.ts'
import { getPathSegments } from './path.ts'
import type { PathValues, SegmentValues } from './path.ts'

// The commands that path data is read into, as the path items have them:
export type PathBuilder = {
  moveTo(point: Point): void
  lineTo(point: Point): void
  cubicCurveTo(handle1: Point, handle2: Point, to: Point): void
  quadraticCurveTo(handle: Point, to: Point): void
  arcTo(
    to: Point,
    radius: Size,
    rotation: number,
    clockwise: boolean,
    large: boolean
  ): void
  closePath(tolerance: number): void
}

/**
 * Reads the SVG path data into the commands of the builder.
 *
 * @param data the path data
 * @param builder receives the commands, a path item or the builder of
 *     parseSvgPath()
 */
export function readSvgPath(data: string, builder: PathBuilder) {
  // First split the path data into parts of command-coordinates pairs
  // Commands are any of these characters: mzlhvcsqta
  const parts = data.match(/[mlhvcsqtaz][^mlhvcsqtaz]*/gi)
  let coordinates: string[] = []
  let relative = false
  let previous = ''
  let current = new Point()
  let start = new Point()
  let control = current
  const number = '([+-]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][+-]?\\d+)?)'
  const numbers = new RegExp(number, 'g')
  // The arc flags are single characters that don't need to be
  // separated from what follows, e.g. 'a1 1 0 011 1', see #1808:
  const flag = '([01])'
  // Only read whole numbers, and arcs that directly follow each other, as
  // there are too many ways to split long runs of digits otherwise:
  const whole = `${number}(?!\\d)`
  const arcs = new RegExp(
    ['', whole, whole, whole, flag, flag, whole, whole].join('[\\s,]*'),
    'gy'
  )

  const getCoordinate = (value: string, coordinate: 'x' | 'y') =>
    relative ? +value + current[coordinate] : +value

  const getPoint = (index: number) =>
    new Point(
      getCoordinate(coordinates[index], 'x'),
      getCoordinate(coordinates[index + 1], 'y')
    )

  for (const part of parts ?? []) {
    const command = part[0]
    const lower = command.toLowerCase()
    coordinates = part.match(numbers) ?? []
    const { length } = coordinates
    relative = command === lower
    // Fix issues with z in the middle of SVG path data, not followed by
    // a m command, see #413:
    if (previous === 'z' && !/[mz]/.test(lower)) {
      builder.moveTo(current)
    }
    switch (lower) {
      case 'm':
      case 'l': {
        let move = lower === 'm'
        for (let i = 0; i < length; i += 2) {
          builder[move ? 'moveTo' : 'lineTo']((current = getPoint(i)))
          if (move) {
            start = current
            move = false
          }
        }
        control = current
        break
      }
      case 'h':
      case 'v': {
        const coordinate = lower === 'h' ? 'x' : 'y'
        current = current.clone()
        for (let i = 0; i < length; i++) {
          current[coordinate] = getCoordinate(coordinates[i], coordinate)
          builder.lineTo(current)
        }
        control = current
        break
      }
      case 'c':
        for (let i = 0; i < length; i += 6) {
          builder.cubicCurveTo(
            getPoint(i),
            (control = getPoint(i + 2)),
            (current = getPoint(i + 4))
          )
        }
        break
      case 's':
        // Smooth cubicCurveTo
        for (let i = 0; i < length; i += 4) {
          builder.cubicCurveTo(
            /[cs]/.test(previous)
              ? current.multiply(2).subtract(control)
              : current,
            (control = getPoint(i)),
            (current = getPoint(i + 2))
          )
          previous = lower
        }
        break
      case 'q':
        for (let i = 0; i < length; i += 4) {
          builder.quadraticCurveTo(
            (control = getPoint(i)),
            (current = getPoint(i + 2))
          )
        }
        break
      case 't':
        // Smooth quadraticCurveTo
        for (let i = 0; i < length; i += 2) {
          builder.quadraticCurveTo(
            (control = /[qt]/.test(previous)
              ? current.multiply(2).subtract(control)
              : current),
            (current = getPoint(i))
          )
          previous = lower
        }
        break
      case 'a':
        for (const match of part.slice(1).matchAll(arcs)) {
          const [, width, height, rotation, large, clockwise, x, y] = match
          builder.arcTo(
            (current = new Point(
              getCoordinate(x, 'x'),
              getCoordinate(y, 'y')
            )),
            new Size(+width, +height),
            +rotation,
            clockwise === '1',
            large === '1'
          )
        }
        break
      case 'z':
        // Merge the ends within EPSILON, for imprecisions in relative data:
        builder.closePath(EPSILON)
        // Correctly handle relative m commands, see #1101:
        current = start
        break
    }
    previous = lower
  }
}

// A path that createPathBuilder() adds, with its segments in full:
export type BuiltPath = { segments: SegmentValues[]; closed: boolean }

/**
 * Returns the SVG path data as plain descriptions of its paths, one for each
 * move command, as the children of a compound path with this data.
 *
 * @param data the path data
 * @return the paths, with their segments as [point, handleIn, handleOut]
 */
export function parseSvgPath(data: string): BuiltPath[] {
  const paths: BuiltPath[] = []
  readSvgPath(data, createPathBuilder(paths))
  return paths
}

/**
 * Returns the handles of the cubic curve that is exactly the quadratic curve,
 * two thirds of the way from its ends to its handle.
 *
 * @param from the start of the quadratic curve
 * @param handle its handle
 * @param to its end
 * @return the cubic curve's two handles, in absolute coordinates
 */
export function getCubicHandles(
  from: Point,
  handle: Point,
  to: Point
): [Point, Point] {
  return [
    handle.add(from.subtract(handle).multiply(1 / 3)),
    handle.add(to.subtract(handle).multiply(1 / 3))
  ]
}

/**
 * Returns a builder that adds the paths that its commands draw to the plain
 * descriptions of paths, one for each move command.
 *
 * @param paths receives the paths, with their segments as
 *     [point, handleIn, handleOut]
 * @return the builder
 */
export function createPathBuilder(paths: BuiltPath[]): PathBuilder {
  // Returns the path that the commands continue, which needs a move command
  // first:
  const getPath = () => {
    const path = paths.at(-1)
    if (!path) {
      throw new Error('Unable to draw without a moveTo() command first.')
    }
    return path
  }

  // Returns the last segment, which the commands continue from:
  const getCurrent = () => getPath().segments.at(-1)!

  const add = (segments: SegmentValues[]) => {
    getPath().segments.push(...segments)
  }

  const builder: PathBuilder = {
    moveTo({ x, y }) {
      paths.push({ segments: [[[x, y], [0, 0], [0, 0]]], closed: false })
    },

    lineTo({ x, y }) {
      add([[[x, y], [0, 0], [0, 0]]])
    },

    cubicCurveTo(handle1, handle2, to) {
      const current = getCurrent()
      const [[x, y]] = current
      current[2] = [handle1.x - x, handle1.y - y]
      add([[[to.x, to.y], [handle2.x - to.x, handle2.y - to.y], [0, 0]]])
    },

    quadraticCurveTo(handle, to) {
      builder.cubicCurveTo(
        ...getCubicHandles(new Point(getCurrent()[0]), handle, to),
        to
      )
    },

    arcTo(to, radius, rotation, clockwise, large) {
      const current = getCurrent()
      const [first, ...segments] = createEllipticArc(
        new Point(current[0]),
        to,
        radius,
        rotation,
        clockwise,
        large
      )
      if (first) {
        current[2] = first[2]
        add(segments)
      }
    },

    closePath(tolerance) {
      // Merge the ends where they meet, as Path#join() does:
      const path = getPath()
      const { segments } = path
      const first = segments[0]
      const last = segments.at(-1)!
      path.closed = true
      if (
        first !== last &&
        new Point(first[0]).isClose(new Point(last[0]), tolerance)
      ) {
        first[1] = last[1]
        segments.pop()
      }
    }
  }
  return builder
}

/**
 * Returns the plain descriptions of paths as SVG path data.
 *
 * @param paths the paths
 * @param precision the amount of fractional digits
 * @return the path data
 */
export function formatSvgPath(paths: PathValues[], precision?: number): string {
  const formatter = new Formatter(precision)
  return paths
    .map(path => {
      const segments = getPathSegments(path)
      return writeSvgPath(
        segments.length,
        path.closed,
        (index, coords) => {
          const [[x, y], [inX, inY], [outX, outY]] = segments[index]
          coords[0] = x
          coords[1] = y
          coords[2] = x + inX
          coords[3] = y + inY
          coords[4] = x + outX
          coords[5] = y + outY
        },
        formatter
      )
    })
    .join('')
}

/**
 * Writes a path as SVG path data, from the absolute coordinates of its
 * segments, which the path items transform first.
 *
 * @param count the amount of segments
 * @param closed whether the path is closed
 * @param getCoordinates fills the array with the coordinates of the segment at
 *     the index: its point, its incoming and its outgoing handle
 * @param formatter formats the numbers
 * @return the path data
 */
export function writeSvgPath(
  count: number,
  closed: boolean,
  getCoordinates: (index: number, coordinates: number[]) => void,
  formatter: Formatter
): string {
  const coordinates = new Array(6)
  let previousX: number
  let previousY: number
  let outX: number
  let outY: number
  const parts: string[] = []

  // Returns the command that draws the segment at the index, relative to the
  // previous one, or moves to it if it is the first:
  const getCommand = (index: number) => {
    getCoordinates(index, coordinates)
    const x = coordinates[0]
    const y = coordinates[1]
    const inX = coordinates[2]
    const inY = coordinates[3]
    const dx = x - previousX
    const dy = y - previousY
    const command = !parts.length
      ? 'M' + formatter.pair(x, y)
      : inX === x && inY === y && outX === previousX && outY === previousY
        ? dx === 0
          ? 'v' + formatter.number(dy)
          : dy === 0
            ? 'h' + formatter.number(dx)
            : 'l' + formatter.pair(dx, dy)
        : 'c' +
          formatter.pair(outX - previousX, outY - previousY) +
          ' ' +
          formatter.pair(inX - previousX, inY - previousY) +
          ' ' +
          formatter.pair(dx, dy)
    previousX = x
    previousY = y
    outX = coordinates[4]
    outY = coordinates[5]
    return command
  }

  for (let i = 0; i < count; i++) {
    parts.push(getCommand(i))
  }
  // z draws the closing line, but a closing curve needs its command first:
  if (closed && count > 0) {
    const command = getCommand(0)
    if (command[0] === 'c') {
      parts.push(command)
    }
    parts.push('z')
  }
  return parts.join('')
}
