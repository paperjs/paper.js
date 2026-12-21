### Changed

- `ChangeFlag` reports exactly what changed, with one meaning per flag:
  `STRUCTURE`, `TRANSFORM`, `GEOMETRY`, `STROKE`, `PAINT`, `COMPOSITE`,
  `METADATA`, `CONTENT`, `PIXELS`, `SELECTION` and `CHILDREN`. `APPEARANCE`,
  `ATTRIBUTE`, `STYLE`, `INSERTION`, `MATRIX`, `SEGMENTS`, `CLIPPING` and
  `VIEW` are removed, and so is `Change` with its combinations. Selection
  changes report `SELECTION` only.
- `Project#takeChanges()` also lists the items that place or use a changed
  symbol, pattern or swatch definition.
- Changes of symbol, pattern and swatch definitions redraw only the items
  that use them, instead of the whole view.
- The WebGPU backend updates its buffers in place for transforms, edited
  segments and solid colors, instead of packing the whole scene again.

### Fixed

- Bounds of hosted groups whose host box was read update with the changes of
  their children.
- Changes of swatches, gradients and patterns redraw the items that use them
  also before their colors are read.
