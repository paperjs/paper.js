### Changed

- WebGPU: Cut dashes on the graphics card, so that dashed paths are as fast to
  draw as others while zooming, moving and animating `dashOffset`.

### Fixed

- WebGPU: Draw dashes without length as dots for round and square stroke caps,
  e.g. `dashArray = [0, 10]`, as on Canvas.
