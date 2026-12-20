### Fixed

- Return `null` from `Path#getLocationAt()` for negative offsets, instead of
  evaluating backwards from the end of the first curve.
- Compute the end cap of `Curve#strokeBounds` using the curve itself rather than
  the next curve of a multi-curve path.
- Keep a single-point closed `Path` intact in `Path#simplify()` instead of
  dropping its segment.
