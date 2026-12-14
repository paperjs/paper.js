### Fixed

- View: Draw each part of an update on its own, with items that need a canvas
  taking one of the size of that part, not of the view. Scrolling below
  translucent items larger than the view was slow, in Safari most of all.
- Apply blend modes that browsers don't support once where two parts of an
  update overlap, e.g. at the corner that scrolling in both directions
  uncovers.
- Draw the old area of items with strokes that don't scale again when they
  change after a zoom during which the update skipped them.
