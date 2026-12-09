### Fixed

- Fix `subtract()`, `intersect()` and `exclude()` of `paper/boolean`
  with empty lists of others, which threw or returned the region unresolved,
  and make `unite([])` throw an error that says so.
