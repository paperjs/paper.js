### Fixed

- Keep the names of the children when cloning groups, layers and symbol
  definitions. A child named `'Leaf'` came back as `'Leaf 1'`, and wasn't found
  through `copy.children['Leaf']`.
