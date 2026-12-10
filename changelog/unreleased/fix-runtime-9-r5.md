### Fixed

- Keep named `export default function` and `class` declarations bound in
  PaperScript.
- Measure double-clicks in the events' times, so `View#dispatchMouseEvent()`
  uses its `time` option for them.
- Give canvases asked for with settings, e.g. `willReadFrequently`, their own
  context instead of a reused one without them.
- Type `exportJSON()` as returning a string, unless called with
  `{ asString: false }`.
