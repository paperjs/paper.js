### Changed

- `Tween#then()` returns a promise of what its callback returns, and calls all callbacks passed to it, still in the frame that completes the tween, so that tweens can be awaited and chained.
