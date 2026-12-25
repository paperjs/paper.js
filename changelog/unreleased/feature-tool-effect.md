### Added

- Add `ToolEffect`, a live effect that draws paths with a mouse tool, as if
  by hand along them, slowing down in turns and stopping at corners, so that
  tools written for the mouse become brushes. Its tool's events have the
  `path`, the `effect` instance and `random()`, which returns the same
  numbers each time the effect applies.
- Add the `insert` option to the `Tool` constructor:
  `new Tool({ insert: false })` creates a tool outside its scope's tools,
  which never becomes active.
