### Changed

- Make `Matrix#apply()` apply the matrix through all children and set
  `Item#applyMatrix` on the items it applies it to, and remove its parameter.
  Before, it only applied the matrices of items that already applied them. To
  apply the matrix to one item alone, set its `Item#applyMatrix`.
