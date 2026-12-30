### Added

- Add `PathItem#getFirstIntersection(line)`, which casts a ray against a path:
  it returns the intersection nearest to the point of the `Line`, about three
  times faster than `getIntersections()` with a path along the line.

### Changed

- Find the nearest point on curves almost twice as fast, in
  `Curve#getNearestLocation()`, `Path#getNearestLocation()` and the methods
  using them. On paths with many curves, it is up to ten times faster.
- Check more than twice as fast whether a path contains a point, in
  `contains()` and hit-tests of fills.
- Speed up `getIntersections()` where one of the paths has few curves, such as a
  line, by about a quarter.
