### Fixed

- Count the items that need a canvas for each draw of a project on its own.
  `Item#rasterize()` added to the project's count, which could switch a
  project to shared canvases without it having enough such items.
