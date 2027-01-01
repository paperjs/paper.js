### Fixed

- Keep styles in JSON that the content of symbol and pattern definitions sets to
  their defaults, such as `strokeColor: null` or `strokeWidth: 1`. They were left
  out, so that after `importJson()`, the content took these styles from its symbol
  items.
