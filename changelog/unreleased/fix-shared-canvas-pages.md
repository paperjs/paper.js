### Fixed

- Draw translucent items through shared canvases of at most 2048 pixels a
  side, as many as needed: in Chrome, drawing from one of the size of a large
  view waited for the GPU with each item, and items that didn't fit in were
  drawn through a canvas each.
- Keep drawing translucent items through shared canvases when a view scrolls
  away from them and back, instead of through a canvas each in the first
  update that shows them again.
