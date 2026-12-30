### Fixed

- Keep the effects of an item when setting `Item#effects` to its own list, for
  example after reversing or sorting it, which removed them all.
- Update the order of an item's children when setting `Item#children` to its
  own reversed or sorted list, which kept their old indices and siblings.
