### Changed

- Keep the cached bounds of items when their siblings change, and of groups
  without reading the styles of all their children, so reading bounds after
  changes is faster, most of all on groups and layers with many items.
