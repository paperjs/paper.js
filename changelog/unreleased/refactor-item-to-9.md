### Changed

- Type `Item#addTo()`, `#copyTo()`, `#sendToBack()` and `#bringToFront()`
  as returning the item or `null`, and `Item#globalToLocal()` and
  `#parentToLocal()` as returning `null` for items scaled to nothing, as
  they do.
- Make `Item#insertAbove()`, `#insertBelow()`, `#replaceWith()`,
  `#isChild()` and `#isAncestor()` throw on `null` items, which they
  ignored. `#addChildren()` and `#insertChildren()` still leave them out.
- Type `SymbolDefinition#name` and `PatternDefinition#name` as `null`
  without one, and their `#project` as read-only.

### Removed

- Remove the undocumented `Project#removeOn()`, which only the mouse handling
  of views used.

### Fixed

- Fix `Item#addChildren()` and `#children` on items without children, such
  as paths, which threw.
- Fix `Raster#getAverageColor()` for rectangles and points given as arrays,
  or as objects other than `{ x, y, width, height }` and `{ x, y }`, which
  returned `null`.
