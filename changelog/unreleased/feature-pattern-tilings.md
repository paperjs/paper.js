### Added

- Add `PatternDefinition#pitch` and `shift`, the distance between the columns and rows of tiles and the shift of each row or column, in tiles, which arrange them as bricks, e.g. with `shift: [0.5, 0]`, or as hexagons, with `pitch: [0.75, 1], shift: [0, 0.5]`.
- Add `PatternDefinition#rightInFront` and `bottomInFront`, which set which tiles lie in front where the item reaches beyond its tile.

### Changed

- Patterns no longer clip their item by their tile: parts that reach beyond it lie over the tiles around it, the left and top ones in front by default.
- `PatternDefinition#tile` is replaced by `size`, as the tile's position had no effect beyond the clipping. By default, tiles take the size of the item's stroke bounds instead of its bounds.
- SVG import clips the content of patterns by their tiles, as SVG draws them, and SVG export writes each tile that reaches into a pattern's repeat.
