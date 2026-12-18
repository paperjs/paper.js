### Fixed

- SVG Import: Preserve element styles, opacities and shadows when wrapping an
  element in a `clip-path` or `mask` group.
- SVG Import: Guard against self-referential `<symbol>` and gradient references
  instead of overflowing the stack, and paint single-stop gradients as solid fills
  and zero-stop gradients as transparent.
- SVG Import: Clear inherited italic/oblique styles on `font-style="normal"`,
  and resolve `<image>` percentage sizes against the root SVG size.
- SVG Export: Preserve opacity, blend modes and text styles on symbol
  definitions.
