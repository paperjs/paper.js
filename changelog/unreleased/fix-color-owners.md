### Fixed

- Reading the color of a group, as in `group.fillColor`, no longer changes the
  colors of its children when the gradient or pattern of that color changes
  later, or its swatch is removed.
- Colors that aren't used anymore and removed items are no longer kept in memory
  by the gradient, swatch or pattern that they used.
- Update `strokeBounds` and the bounds of shadows when a color turns transparent
  or visible in place, as with `path.strokeColor.alpha = 0`.
