### Added

- Add swappable renderers: `paper/renderers/canvas` with the Canvas 2D
  renderer, `paper/renderers/webgpu` with a WebGPU renderer, and
  `paper/renderers/svg` with a live SVG renderer that updates one element per
  item in place. Choose one with `new Project(canvas, { renderer: 'webgpu' })`,
  `paper.setup(canvas, { renderer })` or the canvas's `renderer` attribute,
  also as a list to fall back through, e.g. `'webgpu, canvas'`.
  `View#renderer` names the view's renderer. `paper/core` draws only with
  renderers added through `use()`, e.g. `use(canvasRenderer)`, while the
  `paper` entry adds the canvas renderer itself (#2933).
