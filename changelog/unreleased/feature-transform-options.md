### Added

- Add the options `strokes`, `gradients` and `patterns` to `Item#transform()`, to scale stroke widths and dashes along with the item, and to leave gradients and pattern tiles where they are.

### Changed

- Applying a matrix that an item kept, with `applyMatrix = true` or `matrix.apply()`, scales its strokes and dashes along, so the item looks the same as before.

### Removed

- Remove `settings.scaleStrokes`: use `transform(matrix, { strokes: true })`.

### Fixed

- Import SVG strokes inside transformed groups at the widths that the file draws them, rather than too thin.
