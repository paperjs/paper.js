### Fixed

- Setting `group.clipped` to `false` releases the clipping mask also when it
  isn't the first child, and setting it to `true` keeps such a mask instead of
  adding the first child as a second one.
- Hosted: Reloading a symbol or pattern definition no longer renames the named
  items in it, e.g. from "Mask" to "Mask 1".
