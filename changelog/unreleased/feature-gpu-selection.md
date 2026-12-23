### Changed

- WebGPU: Draw selections on the graphics card, so that zooming and panning with
  many selected items is as fast as without a selection. Selections with an
  `onDrawSelection` handler or a gradient as `selectedColor`, and those in
  projects with `onDraw` handlers, are still drawn on a canvas over the view.
