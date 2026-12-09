### Fixed

- Fix `Color#equals()` for numbers, gradients and patterns, which it didn't
  convert to colors.
- Keep the paragraph style of a text item that `unlink()` takes out of its
  story.
- Fix the word positions of justified uppercase text where uppercasing
  changes the length, as with `ß`.
