### Changed

- Return `null` rather than `undefined` from `GradientStop#offset` for stops
  without an offset, where the gradient spreads them evenly.
- Accept `null` in the type of `Color#alpha`, which removes the alpha, as it
  already did.
