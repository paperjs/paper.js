### Changed

- Draw the items that need a canvas of their own, such as translucent paths
  with a fill and a stroke or translucent groups, into shared canvases before
  drawing the project, where a project has many of them. In Chrome, this
  draws such projects about twice as fast.
