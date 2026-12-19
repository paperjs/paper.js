### Fixed

- Ensure `SymbolDefinition#equals()` returns `false` when compared against
  non-symbol definitions such as `PatternDefinition`.
- Return `null` instead of throwing when hit-testing an empty `Path` with
  `{ ends: true, segments: false }`, or when calling `CurveLocation#split()`
  after a path's segments are removed.
- Ignore empty `filter="url()"` references when importing SVG elements.
