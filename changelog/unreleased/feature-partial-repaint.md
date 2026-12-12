### Changed

- Views only redraw the area that changed, and skip the items outside of it and
  outside of the view: dragging one of 10,000 paths takes 0.2 ms per update
  instead of 17 ms. Changes far apart are redrawn as separate areas. Projects with `onDraw` handlers and changes of symbol
  definitions or of the view are drawn in full as before. Set
  `view.partialUpdate` to `false` to always redraw the whole view (#2932).
