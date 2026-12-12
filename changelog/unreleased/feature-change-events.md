### Added

- Project: Add `project.onChange` and `project.emitChange()`, to tell when
  the selection or the content changed, through `event.selection` and
  `event.content`. Views emit it before each update, hosts after each unit of
  work.
- Add `ChangeFlag.SELECTION` to the flags of selection changes, which still
  carry `ChangeFlag.ATTRIBUTE` too.
