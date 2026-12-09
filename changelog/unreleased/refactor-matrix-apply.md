### Changed

- Make `Matrix#apply()` set `Item#applyMatrix` on the items it applies the
  matrix to, as `apply(true, true)` did, and remove its second parameter.
  Before, it only applied the matrices of items that already applied them.
