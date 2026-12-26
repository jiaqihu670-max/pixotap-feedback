const paths = {
  spark:
    '<path d="M10 3c.9 6.5 2.5 8.1 9 9-6.5.9-8.1 2.5-9 9-.9-6.5-2.5-8.1-9-9 6.5-.9 8.1-2.5 9-9Z"/><path d="M19 2v6m-3-3h6"/>',
  play: '<path d="M6 4.7A1.7 1.7 0 0 1 8.6 3.3l12 7.3a1.7 1.7 0 0 1 0 2.8l-12 7.3A1.7 1.7 0 0 1 6 19.3Z" fill="currentColor" stroke="none"/>',
  pause: '<path stroke-width="4.5" d="M8 5v14M16 5v14"/>',
  next: '<path d="M5 5v14l11-7Z" fill="currentColor"/><path stroke-width="3" d="M19 5v14"/>',
  prev: '<path d="M19 5v14L8 12Z" fill="currentColor"/><path stroke-width="3" d="M5 5v14"/>',
  repeat: '<path d="m16 2 3 3-3 3M4 11v-1q0-5 5-5h10m-11 17-3-3 3-3m12-3v1q0 5-5 5H5"/>',
  shuffle: '<path d="m17 2 4 4-4 4M3 6h2q3 0 5 4m-7 8h2c6 0 8-12 13-12h3m-8 9q2 3 5 3h3m-4-4 4 4-4 4"/>',
  heart:
    '<path d="M20.5 5.5a5.4 5.4 0 0 0-7.7 0L12 6.4l-.8-.9a5.45 5.45 0 0 0-7.7 7.7L12 21l8.5-7.8a5.45 5.45 0 0 0 0-7.7Z"/>',
  select: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m4-9 9 3-4 2-2 4Z"/>',
  code: '<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  box: '<path d="M3 13 6 4h12l3 9v6H3ZM3 13h5l2 3h4l2-3h5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m15 5 4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
  bolt: '<path d="M13 2 3 14h8l-1 8 11-13h-9Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4"/>',
  undo: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
}
export const icon = (id, size = 18) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[id]}</svg>`
