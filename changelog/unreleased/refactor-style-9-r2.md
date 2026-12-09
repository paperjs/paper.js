### Changed

- `GradientStop#offset` returns `null` rather than `undefined` for stops
  without an offset, where the gradient spreads them evenly.
- `Color#alpha` accepts `null` in its type, which removes the alpha, as it
  already did.
