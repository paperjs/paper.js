### Added

- Hosted: Let hosts without a renderer of their own leave drawing to the
  project, with `draw: true` on the host of `Project#host`: the project then
  draws the items and the selection in its view, and
  `Project#invalidate()` asks the view to update.
