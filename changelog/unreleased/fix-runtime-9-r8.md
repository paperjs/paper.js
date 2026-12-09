### Fixed

- Fix `importJSON()` of arrays whose first element is `null`, which
  threw.
- Type the `modifiers` option of `View#dispatchMouseEvent()` and
  `View#dispatchKeyEvent()` without `command` and `option`, which threw
  since they are derived from the other modifiers.
