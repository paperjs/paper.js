### Added

- Add `Segment#pen`, the stop of the path's `penProfile` at the segment, e.g.
  `path.segments[1].pen = { scale: 2, angle: 30 }`.
- Add `Path#pen`, one pen for the whole path, e.g.
  `path.pen = { ratio: 0.3, angle: -35 }`.

### Changed

- Rename `Path#strokeProfile` to `penProfile`, `StrokeProfileStop` to `PenStop`,
  and its `width` and `aspect` to `scale` and `ratio`, also in `paper/offset`.
  JSON of older versions still loads, once converted.
- Rename `Path#getStrokeProfileAt()` to `getPenAt()`, which also takes a
  `CurveLocation`.
- Ease the pen only where the path runs through its stop without a corner, and
  change it in straight lines at corners and at the ends of open paths. It eased
  everywhere before, as it still does with `smooth: true`, and in JSON of older
  versions.

### Fixed

- Keep the stops of a path's profile at the segments that the results of boolean
  operations start at. Some were lost through rounding.
- Fix gaps in strokes at steps of their profile, where the pen grows or shrinks
  up to the step.
