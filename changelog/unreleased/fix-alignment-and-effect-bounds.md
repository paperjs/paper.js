### Fixed

- Hit-test `CompoundPath` children with `applyMatrix: false` and `strokeAlignment`
  set using the compound path's coordinates.
- Export SVG `strokeAlignment: 'outside'` items with the stroke element before
  the fill when `paintOrder` is `'stroke'`.
- Preserve child matrices and filled paths when applying `outline` effects to
  groups with non-scaling strokes.
