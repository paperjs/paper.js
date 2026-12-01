### Added

- Add `Point.coerce()` and `Size.coerce()`, which read a single number as both
  coordinates, as `point.multiply(2)` and `item.translate(10)` do.
- Take the coordinates of `cubicCurveTo()`, `quadraticCurveTo()`,
  `cubicCurveBy()` and `quadraticCurveBy()` as numbers, as canvas takes them.

### Changed

- Throw an error for a single number where a point or size is expected,
  instead of reading it as both coordinates, so calls such as
  `new Segment(10, 20)` fail rather than draw in the wrong place.
