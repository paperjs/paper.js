### Added

- `view.fastZoom`: while it is `true`, updates that follow a change of the
  zoom show the last picture of the view scaled, and draw the next one behind
  it over as many frames as it takes, a few milliseconds in each. While
  zooming out, pictures are drawn for a zoom further out, so that they cover
  the view when they arrive, and a picture of all items shows around them
  until then. Turning it off draws the view in full again.

### Changed

- Views that are shifted by whole pixels move their picture and only draw
  the areas that this uncovers, instead of all of the view.
