### Fixed

- Fix `Item#getPreviewBounds(matrix)`, which applied the item's matrix twice,
  so items with matrices and effects lost their content when drawn through a
  temporary canvas.
- Fix hit-testing the `position` of items with matrices, such as shapes and
  rasters.
- Fix drawing the selected `position` of items in transformed views.
