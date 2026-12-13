### Fixed

- `view.fastZoom`: Draw the view anew once its picture is scaled up by more
  than a quarter, so that long zooms don't show its pixels.
- `view.fastZoom`: Keep the picture when zooming out far, as long as it
  covers half of what the view shows of the items, instead of half of the
  view.
