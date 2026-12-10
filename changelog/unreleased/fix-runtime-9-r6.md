### Fixed

- Fix `exportFrames()` on Node.js, which didn't activate the view's scope
  before each frame, so `onFrame` handlers drew into the active project
  instead of the view's.
- Type the `Rectangle` constructor's `to` as a point and its `size` without
  `{ x, y }`, as it reads them: an array as the second argument is a size.
