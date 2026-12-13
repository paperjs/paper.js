### Fixed

- Fix translucent items with strokes that don't scale being cut off in zoomed
  views.

### Changed

- Draw items that need a canvas of their own faster in zoomed views, by
  taking their cached bounds.
