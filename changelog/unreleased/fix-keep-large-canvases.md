### Fixed

- View: Keep the canvases that large translucent items, items with blend modes
  and isolated groups draw through from one update to the next, until a view
  draws all without them, and draw what is larger than these canvases in
  pieces. Zoomed far into such items, each update allocated a canvas of up to
  the size of the view for each of them, which made scrolling and zooming
  stutter in Safari.
