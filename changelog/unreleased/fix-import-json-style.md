### Fixed

- Fix items without a fill or stroke taking those of `Project#currentStyle` in
  `importJson()`. Imported items now always have the style that they were
  exported with.
