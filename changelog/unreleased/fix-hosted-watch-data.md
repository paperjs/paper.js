### Fixed

- Hosted: Don't serialize the `data` of items that have none with each
  `project.takeChanges()`. The data of every item that a script created was
  serialized there, megabytes per frame in large documents.
