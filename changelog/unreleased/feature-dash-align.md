### Added

- Add `Style#dashAlignment`: `'corners'` fits the dashes to the corners and
  ends of each path, centring a dash on each, as Illustrator aligns them, in
  drawing, `dash()`, `outline()`, `expand()` and SVG export (#2907).

### Fixed

- Fix `dash()` and `outline()` cutting the dash that runs through the
  start of a closed path in two, where the canvas joins it.
