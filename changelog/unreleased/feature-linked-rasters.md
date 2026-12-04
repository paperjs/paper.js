### Added

- Add `Raster#linked`, the URL of the file that a host links an image to,
  and `Raster#embed()`: changing the pixels of linked images throws until
  `embed()` embeds them, and copies and JSON keep the link.
