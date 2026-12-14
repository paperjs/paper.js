### Fixed

- Hosted: Only check the `data` of items for changes once a script has
  reached it. The data of every item that a script created was serialized
  with each `project.takeChanges()`, megabytes per frame in large documents.
