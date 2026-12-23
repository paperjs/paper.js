### Fixed

- Fix items without a fill or stroke taking those of `Project#currentStyle` in
  `importJson()`. Imported items now always have the style that they were
  exported with.
- Fix an error when rasterizing translucent items with a fill and a stroke, or
  items with blend modes, at a size of less than a pixel.
