### Changed

- Create items from their segments, children, path data or other arguments as
  from the same properties, so that `new Path({ x, y, strokeColor })` sets its
  segment before its other properties, as `new Path({ segments, strokeColor })`
  does.
