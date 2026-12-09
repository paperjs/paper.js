### Fixed

- Fix `Path#segments` setter emptying the path when set to its own
  segments, and leaving the replaced segments linked to the path.
- Fix `Path#flatten()` and `PathFlattener` on empty closed paths.
- Fix `Path#closed` adding a stray curve to empty paths whose curves were
  read already.
