### Fixed

- Fix SVG import of patterns in `objectBoundingBox` units, SVG's default,
  which now scale to the bounds of their item when their content scales with
  the tiles, through a `viewBox` or `patternContentUnits`.
- Fix the type of the `AreaText` constructor, which accepted rectangles as
  `{ point, size }` and other objects that it read as properties.
