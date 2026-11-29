### Added

- Add `Item#loadSVG()` and `Project#loadSVG()`, which load SVG from a URL or a `File` with `fetch()` and return a promise of the imported item.

### Removed

- Remove the loading of URLs and files from `importSVG()`, and its `onLoad` and `onError` options: use `loadSVG()`.
