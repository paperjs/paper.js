### Fixed

- Update `Item#strokeBounds` when a stroke color is set or removed, so that
  partial view updates redraw the new stroke.
- Keep `CurveLocation#time` and `#offset` right after the path is transformed,
  as after editing its segments.
