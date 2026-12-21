### Added

- Add swappable renderers: `paper/renderers/canvas` with the Canvas 2D
  renderer, and `paper/renderers/webgpu` with a WebGPU renderer. Choose one
  with `new Project(canvas, { renderer: 'webgpu' })`,
  `paper.setup(canvas, { renderer })` or the canvas's `renderer` attribute,
  also as a list to fall back through, e.g. `'webgpu, canvas'`.
  `View#renderer` names the view's renderer (#2933).

### Changed

- `paper/core` draws only with renderers added through `use()`, e.g.
  `use(canvasRenderer)` from `paper/renderers/canvas`, and no longer exports
  `CanvasView`. The `paper` entry adds the canvas renderer as before.
