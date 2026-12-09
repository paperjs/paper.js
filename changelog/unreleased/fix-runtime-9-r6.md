### Fixed

- Node.js: Activate the view's scope in `exportFrames()` before each frame,
  so `onFrame` handlers draw into the view's project.
- Type the `Rectangle` constructor's `to` as a point and its `size` without
  `{ x, y }`, as it reads them: an array as the second argument is a size.
