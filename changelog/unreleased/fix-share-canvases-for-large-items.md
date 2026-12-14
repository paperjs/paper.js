### Fixed

- View: Draw large translucent items, items with blend modes and isolated
  groups through the shared canvases also when there are fewer than 32 of them.
  Drawn one after the other through the same few canvases, they made scrolling
  and zooming stutter in Safari when zoomed far in.
- Count items that are too large for a shared canvas once, not twice, when
  deciding whether there are enough of them to share canvases.
