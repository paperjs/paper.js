### Added

- Add `PatternDefinition#pitch` and `shift`, which arrange the tiles as
  bricks, e.g. with `shift: [0.5, 0]`, or as hexagons, with
  `pitch: [0.75, 1], shift: [0, 0.5]`.
- Add `PatternDefinition#rightInFront` and `bottomInFront`, which choose the
  tiles in front where the item reaches beyond its tile.

### Changed

- Stop clipping the item of a pattern by its tile: parts beyond it lie over the
  tiles around it, the left and top ones in front by default.
- Replace `PatternDefinition#tile` by `size`, which defaults to the item's
  stroke bounds instead of its bounds.
- Clip the content of patterns by their tiles in SVG import, as SVG draws them,
  and write each tile that reaches into a pattern's repeat in SVG export.
