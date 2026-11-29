### Changed

- Take the characters of key events from the DOM's `keydown` events instead of the deprecated `keypress` events.

### Fixed

- Keep the state of the modifier keys in `event.modifiers` as it was when the event happened, rather than the current state.
