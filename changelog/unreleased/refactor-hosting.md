### Changed

- `paper/hosted` no longer replaces methods of the core classes when it loads. Projects that a host backs hold their hosting, which core calls where hosting changes what happens, and projects without a host run no hosted code.
