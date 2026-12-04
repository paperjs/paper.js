### Changed

- Leave the `id` of canvases alone: views find themselves from their
  canvases, and no longer write ids such as `paper-view-0` into them.

### Fixed

- Send the events of canvases that share an `id`, as in different shadow
  roots, to their own views.
