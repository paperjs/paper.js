### Fixed

- Keep lists in `item.data`, and in other data that `exportJson()` writes, that
  look like references or types in JSON. `['#ff0000']` came back as `undefined`,
  `['Path', {}]` as a path, and `['@home']` threw in projects whose host has
  definitions. They are marked as lists, e.g. `['Array', '#ff0000']`. Older versions
  that read such JSON keep the `'Array'` in the list.
