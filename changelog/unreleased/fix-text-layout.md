### Fixed

- Re-measure `AreaText` row ascent, descent, and line height when a row
  contains taller styled runs after its first character.
- Strip unsplit soft hyphens (`\u00ad`) when measuring and placing text pieces so
  they add no width and do not appear in rendered output.
- Exclude trailing whitespace when justifying `PointText` lines so trailing
  spaces do not compress word spacing.
