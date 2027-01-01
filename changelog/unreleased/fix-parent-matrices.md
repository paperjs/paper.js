### Changed

- Boolean operations, `getIntersections()`, `getCrossings()` and `intersects()`
  compare items as they appear in the project, also if their parents keep
  different matrices with `applyMatrix: false`. These were ignored before. Items
  without a parent are still taken in the coordinates of the other one.
