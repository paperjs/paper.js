### Added

- Hosted: Hosts without `getChildren()` have no document of their own: the
  items of the project are the document, without keys or shells, while the
  host can still share definitions and `project.takeChanges()` lists data
  changed in place. `getDefinition()` and `getDefinitionKeys()` are optional.
- Hosted: Add `project.exportContent(item)` and
  `project.importContent(item, json)`, which export and restore an item's own
  content without the children of groups and layers, e.g. for a host's undo.
