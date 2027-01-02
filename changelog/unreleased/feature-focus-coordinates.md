### Changed

- While a group with a matrix of its own is focused, mouse and tool events,
  `tool.onDraw` and `project.hitTest()` use the coordinates of that group, as new
  items do. Tools can draw and move items in it with `event.point` and
  `event.delta`, without converting them.
- Mouse events of items don't bubble up to the items around the focused group.
- Throw an error when focusing a group with a matrix that isn't invertible.

### Fixed

- Fix an error when a mouse handler removes the project and more events of the
  same move or click follow.
