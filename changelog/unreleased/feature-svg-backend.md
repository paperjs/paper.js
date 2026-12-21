### Added

- Add a live SVG rendering backend (`SvgBackend`), registered through `use(svg)`
  from `paper/svg` and selected with `{ backend: 'svg' }` or `backend="svg"`. It
  keeps one SVG element per item in a sibling `<svg>` over the canvas, updates
  changed items in place, manages live `<defs>` entries, and draws selection,
  `onDraw` handlers, and tool overlays on a 2D overlay canvas above it. Blend
  modes outside CSS `mix-blend-mode` draw as `'normal'` with one warning.
