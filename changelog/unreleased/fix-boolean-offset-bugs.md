### Fixed

- `PathItem#outline()` no longer drops wide sections of holes and
  counter-clockwise contours as hairlines.
- Boolean operations no longer drop parts of the result where merged vertices
  trigger hot-pixel cuts along moved straight edges.
