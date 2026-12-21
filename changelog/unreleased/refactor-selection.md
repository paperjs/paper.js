### Changed

- Select paths by their own state or while any of their segments is selected,
  so deselecting the last selected segment deselects the path again.
  `Path#fullySelected` says whether all segments are selected, and setting it
  selects them without selecting the path itself.
- Select groups, layers and compound paths by their own state only: setting
  their `selected` to `false` leaves their descendants selected, which
  `fullySelected = false` and `Project#deselectAll()` deselect. The paths of
  compound paths are selected and listed in `Project#selectedItems` on their
  own.
- Export only the item's own selection with `exportJson()`, and keep the
  selection of segments in `clone()` and `bounds.selected`.
