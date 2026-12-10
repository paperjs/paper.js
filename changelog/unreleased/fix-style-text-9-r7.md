### Fixed

- Justify lines without running past their right edge where white space
  spans pieces, as in double spaces with `letterKerning` or across runs.
- Fix the SVG import of `<symbol>` elements with a `viewBox`, which were
  clipped twice, to the wrong size.
