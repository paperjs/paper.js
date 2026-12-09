### Added

- Add the `activate` option to the `Project` constructor:
  `new Project(element, { activate: false })` makes a project without
  activating it or emitting events, unless the scope has no active project.
