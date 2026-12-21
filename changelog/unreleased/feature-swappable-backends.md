### Added

- Add swappable rendering backends: `paper/canvas` with the Canvas 2D
  backend, and `paper/webgpu` with a WebGPU backend. Choose one with
  `new Project(canvas, { backend: 'webgpu' })`,
  `paper.setup(canvas, { backend })` or the canvas's `backend` attribute, also
  as a list to fall back through, e.g. `'webgpu, canvas'`. `View#backend`
  names the view's backend (#2933).

### Changed

- `paper/core` draws only with backends added through `use()`, e.g.
  `use(canvas)` from `paper/canvas`, and no longer exports `CanvasView`. The
  `paper` entry adds the canvas backend as before.
