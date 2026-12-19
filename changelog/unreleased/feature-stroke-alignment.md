### Added

- Add `Style#strokeAlignment`, to draw the strokes of closed paths, compound
  paths and shapes inside or outside them, as Illustrator and Figma do. Their
  bounds, hit-tests and outlines follow it, and SVG export writes such strokes
  clipped to their side of the path (#494).
