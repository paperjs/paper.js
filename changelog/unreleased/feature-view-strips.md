### Added

- `view.fastZoom`: while it is `true`, updates that follow a change of the
  zoom scale the last picture of the view instead of drawing it anew, and
  only draw the areas around it when zooming out. Turning it off draws the
  view in full again.

### Changed

- Views that are shifted by whole pixels move their picture and only draw
  the areas that this uncovers, instead of all of the view.
