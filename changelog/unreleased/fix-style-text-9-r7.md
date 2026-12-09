### Fixed

- Justify lines without running past their right edge where white space
  spans pieces, as in double spaces with `letterKerning` or across runs.
- SVG Import: Clip `<symbol>` elements with a `viewBox` once, to the right
  size.
