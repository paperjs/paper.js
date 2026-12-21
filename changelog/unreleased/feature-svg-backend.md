### Added

- Add a live SVG renderer, `use(svgRenderer)` from `paper/renderers/svg`,
  selected with `{ renderer: 'svg' }`. It keeps one SVG element per item in an
  `<svg>` over the canvas and updates the elements of changed items in place,
  with selections and `onDraw` handlers on an overlay above it. Blend modes
  outside CSS `mix-blend-mode` draw as `'normal'` with one warning.
