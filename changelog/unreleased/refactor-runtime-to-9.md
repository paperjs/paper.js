### Fixed

- Fix `View#dispatchKeyEvent()` with the `option` and `command` keys, which
  threw.
- Throw for unknown easings when creating a tween, instead of on its first
  frame.
- Report a missing canvas id in `new Project(id)` and `paper.setup(id)`.

### Changed

- List `normal` in `PaperScope#support.nativeBlendModes`.
