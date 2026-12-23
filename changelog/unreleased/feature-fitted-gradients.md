### Added

- Add gradients that fit their item: Without `Color#origin` and
  `Color#destination`, linear gradients run across the bounds of the item, and
  radial ones reach from its center to its longer side. Strokes include their
  width. The gradients keep fitting the item when it changes, until one of their
  points is set, or the item is rotated, sheared or flipped. Such gradients had
  both points at `0, 0` before.
- Add `Color#angle`, the direction of a gradient in degrees, also as an option,
  e.g. `fillColor = { gradient: ['red', 'blue'], angle: 90 }`.

### Changed

- Setting `Color#origin` or `Color#destination` to `null` makes the gradient fit
  its item again, instead of moving the point to `0, 0`.
