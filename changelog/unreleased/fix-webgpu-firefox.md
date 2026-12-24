### Fixed

- Speed up the WebGPU renderer when many items change at once, above all in
  Firefox, where recoloring 3,000 paths now runs at 60 instead of 30 frames per
  second.
- Stop the WebGPU renderer from pausing for up to 100 ms after a slow frame in
  Firefox.
