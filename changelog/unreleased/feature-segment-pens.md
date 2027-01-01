### Added

- Add `Segment#pen`, the `Pen` that draws a path's stroke at a segment, with a
  `scale`, `ratio` and `angle` that change along the path to the next segment
  with a pen. `Segment#penIn` and `penOut` set the two sides on their own, for
  strokes that change at once.
- Add `PathItem#pen`, which sets one pen for a whole path or compound path, such
  as a broad nib, and `Path#getPenAt(offset)`.
- SVG export and import keep the pens of segments.

### Changed

- The values of pens ease at a segment only where the path has no corner, unless
  `Pen#smooth` is set. At corners and at the ends of open paths, they change in
  straight lines.
- The stroke profiles passed to `outline()` of `paper/offset` have `scale` and
  `ratio` instead of `width` and `aspect`.
- JSON of 0.17 with stroke profiles loads with pens, and gets segments where
  there were stops between them.

### Removed

- Remove `Path#strokeProfile`, `Path#getStrokeProfileAt()` and
  `StrokeProfileStop`. Use `Segment#pen`, `Path#getPenAt()` and `Pen`, see
  [`MIGRATION.md`](MIGRATION.md).
