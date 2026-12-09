### Fixed

- Fix `Path#copyContent()` from a path that is closed differently, which
  left the curves of the path out of sync.
- Fix `PathItem.create()` with `children`, which created an empty path
  instead of a compound path.
- Fix `Curve#splitAt()` with an offset, which split the path at that offset
  on the path instead of on the curve. Locations on other curves no longer
  split the path, as with `Curve#divideAt()`.
- Fix `subtract()`, `intersect()` and `divide()` with `trace: false` and an
  empty list of paths, which threw an error.
