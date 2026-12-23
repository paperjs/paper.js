### Changed

- WebGPU: Compute freeform gradients on the graphics card instead of drawing
  them as images. Changing their points and colors is much faster, and they are
  sharp at every zoom level.
