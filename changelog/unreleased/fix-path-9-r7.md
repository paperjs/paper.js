### Fixed

- Fix `split()` in `paper/boolean` to return the handles that paths leave out
  as new arrays: changing one in a result changed those of later results.
- Fix `new Curve(undefined)` to create an empty curve, as the types allow.
