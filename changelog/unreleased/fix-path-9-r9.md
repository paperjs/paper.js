### Fixed

- Fix hit-testing paths with stroke profiles that don't scale their stroke,
  when the view is zoomed.
- Fix `dash()` returning dashes that start with a curve of zero length,
  where a dash starts at the end of a curve.

### Changed

- Type `PathItem#reduce()` and `CompoundPath#reduce()` to return a
  `PathItem`.
