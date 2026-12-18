### Fixed

- Hosted: Keep the parent of items that the host moved to another parent that
  was reloaded first.
- Hosted: Update the stroke bounds of items that are scaled before their content
  is loaded.
- Hosted: Load `Group#isolated` and `Group#buffered` from the host.
- Fix `children.slice` and other array methods being overwritten when one of
  several items named after them is removed.
