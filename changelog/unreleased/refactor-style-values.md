### Changed

- Keep copies of the points, lists and objects that styles are set to. Lists and
  objects such as `dashArray` and `tabStops` are read-only: changing them throws
  an error, instead of having no effect or changing the default of all items.
- Read and set the styles of the paths in a compound path on the compound path,
  also through the paths' own properties: `path.fillColor` is now the same as
  `path.style.fillColor`. This includes `selectedColor`.

### Fixed

- Draw again when `shadowOffset` or a `letterScaling` point is changed in place,
  as in `path.shadowOffset.x = 10`.
- Don't draw again when a style is set to a list, object or point that equals
  its current one.
