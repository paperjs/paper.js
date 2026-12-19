### Fixed

- Stop hit-testing `Shape.circle()` strokes and fills when `radius` is `0` or
  negative.
- Match `Group#hitTestAll()` group entries to `Group#hitTest()` when multiple
  segments or child hits lie within tolerance.

### Changed

- Keep intermediate bounds option updates immutable and give `PathFlattener`
  evaluation helpers explicit nullable return types.
