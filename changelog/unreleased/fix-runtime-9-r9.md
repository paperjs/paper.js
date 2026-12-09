### Fixed

- Fix `ToolEvent#lastPoint` and `#delta` of mouseenter and mouseleave, which
  came from the event before the previous one.
- Fix setting `View#scaling` to values with a component of 0 or not a finite
  number, which left the view without an inverse matrix, as `View#zoom` does.
- Fix `importJSON()` of arrays that start with the name of a member of
  `Object.prototype`, such as `['valueOf']` in `item.data`.

### Changed

- Narrow the type of the rectangle that `Rectangle#contains()` takes to the
  forms it reads: rectangles, `{ x, y, width, height }` and arrays.
