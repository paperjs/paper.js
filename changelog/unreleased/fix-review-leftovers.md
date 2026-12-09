### Fixed

- Fix area text wrapping around items that keep their matrix where they were
  before it moved them (#2915).
- Fix `once()` handlers that return `false` not stopping the event.
- Fix `Item#equals()` ignoring the items' effects.
- Fix `Curve#isLast()` throwing on curves of a path that was reversed.
- Fix SVG import keeping the line breaks and indentation between the elements
  of pretty-printed `<text>`, which SVG renders as one space.
- Fix `PaperScript.execute()` passing compiled code's url to `evaluate`, but
  not to `importModule`.
