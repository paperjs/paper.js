### Fixed

- Fix `Path.ellipse()` and `Shape.ellipse()` with a number as `radius`.
- Fix `Path#smooth()` and `#simplify()` with a range that ends at the
  closing curve of a closed path, which left out its end segment.
- Fix `split()` in `paper/boolean` to return the paths that it doesn't
  split as copies, with their segments as `[point, handleIn, handleOut]`.

### Changed

- Require `point` in `SegmentProps`, as objects without it are read as
  points.
