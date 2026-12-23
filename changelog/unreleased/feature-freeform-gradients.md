### Added

- Add freeform gradients, whose colors spread from points placed anywhere in the
  item: `fillColor = { points: [{ point, color, spread }] }`, with an optional
  `spread` for a disc of pure color. `lines` lists points whose colors run along
  the smooth curve through them, e.g. `lines: [[0, 1, 2]]`. Such colors have the
  type `'freeform'`. SVG export writes them as images.
- Hosted: Hosts receive freeform gradients as `['freeform', points, lines]` in
  JSON, and gradients that fit their item without points, with the angle in
  place of the origin if it isn't `0`: `['gradient', gradient, angle]`.
