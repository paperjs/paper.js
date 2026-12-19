### Fixed

- Read back `view.zoom` exactly as set on views without rotation, which could
  differ in the last digit, e.g. `1.9999999999999998` for `2`, and the
  `scaling` of matrices without rotation exactly too.
