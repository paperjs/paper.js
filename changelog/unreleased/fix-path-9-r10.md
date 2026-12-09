### Fixed

- Fix `smooth()` from `paper/smoothing` throwing on empty closed paths.
- Fix `PathItem#dash()` and outlined strokes hanging on dash patterns with
  negative lengths, which the canvas ignores.
- Fix rasters releasing canvases passed to them for reuse when their size or
  image changes, so other rasters could draw on them. Rasters no longer
  release their canvases, which are garbage-collected instead.
