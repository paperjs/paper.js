### Added

- Add `SwatchDefinition`, a named color or gradient that colors refer to
  with `{ swatch, tint }` or `{ swatch, origin, destination }`, see
  `Color#swatch` and `Color#tint`: changing the swatch changes all of them,
  and `Project#swatchDefinitions` lists the swatches in use. In hosted
  projects, swatches load from the host, with `global` and `spot`.
