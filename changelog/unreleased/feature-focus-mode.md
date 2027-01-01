### Added

- Add `Project#focusedGroup`, a focus mode to edit inside one group or layer.
  Views draw all else dimmed, `project.hitTest()`, mouse events and `event.item`
  of tools stay inside of the group, and new items are added to it. It isn't
  part of saved or exported projects.
- Add `settings.unfocusedOpacity`, the opacity of all around the focused group,
  `0.5` by default.

### Fixed

- Fix items that the SVG renderer also kept drawing on their own after they were
  moved into groups with effects.
