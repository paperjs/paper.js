### Fixed

- Fix the opacity and blend mode of items with a stroke profile or effects,
  which drew fully opaque, and of such items inside groups with effects.
- Fix fill and stroke sharing one color when the same `Color` is assigned to
  both, so that changing one changed the other.
- Redraw patterns when a swatch that their item uses changes, and reset
  gradient placement when switching a solid swatch to a gradient.
- Fix the gradient placement of colors whose swatch changes from a color to a
  gradient.
