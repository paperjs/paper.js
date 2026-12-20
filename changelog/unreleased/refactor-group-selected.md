### Changed

- `Group#selected` (and `Layer#selected`) now reads only the group's own
  selection state and sets only the group itself when `true`, matching
  `Project#selectedItems` and `CompoundPath#selected`, while drawing its
  children's selection outlines (#2976). Setting `selected` to `false` on a
  group or compound path also deselects its descendants, matching
  `Path#selected = false`. Use `fullySelected` to select or check a group and
  all its descendants.
