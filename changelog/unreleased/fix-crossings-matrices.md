### Fixed

- Fix `getCrossings()`, `isCrossing()` and `isTouching()` of paths that keep a
  rotated, scaled or skewed matrix with `applyMatrix: false`, which compared
  the curves without it.
