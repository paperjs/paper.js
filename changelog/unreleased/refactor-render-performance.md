### Changed

- Speed up rendering across `Path`, `Shape`, `CompoundPath`, isolated items,
  bounds calculations, and path selection handles: cache `Path2D` outlines for
  `Shape` and `CompoundPath` too, preserve cached path outlines across pure
  matrix transforms (`applyMatrix = false`), avoid per-item matrix and array
  allocations in the draw loop, and streamline path selection drawing.
