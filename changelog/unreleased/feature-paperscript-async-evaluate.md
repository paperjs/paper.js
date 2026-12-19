### Added

- PaperScript: Accept a Promise of the function from `options.evaluate` in
  `PaperScript.execute()`, for hosts that evaluate code asynchronously, e.g.
  by loading it as a script. `execute()` then returns a Promise of the
  exports.
- PaperScript: List the static imports of the code in the result of
  `PaperScript.compile()`, as `imports`, with their specifiers and import
  attributes in the order of the source.
