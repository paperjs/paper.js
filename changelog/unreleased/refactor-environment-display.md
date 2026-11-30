### Changed

- Views decide whether to update by themselves from the environment, which `paper/node` sets up without a display, instead of from the user agent. With a DOM of your own on Node.js, such as jsdom, set `view.autoUpdate = false`.
- `View#getPixelSize()` measures font sizes with the canvas in Firefox too, as its workaround through the DOM is no longer needed. Sizes in `em` and `%` are relative to the canvas's default there now, as in the other browsers.
