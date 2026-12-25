// Line drawings for the controls, 32 units wide. Kept from tour 0.13.
const paths = {
  square: 'M3 26h26M5 26V15h22v11M3 15l2-4h22l2 4M9 11V6h14v5M8 8.5h16M8 20h3m10 0h3M13 26v-7h6v7',
  shops: 'M5 14v12h22V14M3 12l3-7h20l3 7a3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0A3.25 3.25 0 0 1 3 12Zm6.5 0L11 5m5 7V5m6.5 7L21 5M10 26v-7h5v7m5-6h3',
  escalator: 'M4 26a2.5 2.5 0 0 1 0-5h4L21 8h6a2.5 2.5 0 0 1 0 5h-4L10 26ZM9 20v-6q0-2 2-2t2 2v2M11 5.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2Z',
  hall: 'M3 26h26M5 26V15a11 11 0 0 1 22 0v11M5 18h22m-17 0v8m12-8v8m-9 0v-5h6v5M16 8a3.6 3.6 0 1 0 0 7.2A3.6 3.6 0 1 0 16 8Zm0 1.8v2l1.2.8',
  train: 'M7 19V9q0-5 9-5t9 5v10q0 4-4 4H11q-4 0-4-4Zm1-5h16M7 9h18m-9 0v5m-5 4h2m6 0h2M11 23l-4 5m14-5 4 5M10 26h12',
  up: 'M3 27h8v-6h6v-6h6V9h6M6 15 17 4M8 4h9v9',
  down: 'M3 9h6v6h6v6h6v6h8M15 4l11 11m0-9v9h-9',
  map: 'M3 8l8-4 10 4 8-4v20l-8 4-10-4-8 4Zm8-4v20M21 8v20M6.5 14v3m8-3 3 1.3m7-2.3v4',
  lift: 'M5 4h22v24H5zM16 5v22m-8-12 2.5-3 2.5 3m-2.5-3v8m8.5-3 2.5 3 2.5-3m-2.5 3v-8',
  enter: 'M14 7V4h13v24H14v-3M3 16h17m-6-6 6 6-6 6',
  leave: 'M18 7V4H5v24h13v-3m-6-9h17m-6-6 6 6-6 6',
  steps: 'M3 26h7v-6h6v-6h6V8h7M4 19 20 3',
  flip: 'M6 22a11 11 0 0 1 17-14l4 4m0-8v8h-8M26 18a11 11 0 0 1-17 7',
  info: 'M16 3a13 13 0 1 0 0 26 13 13 0 1 0 0-26Zm-2 12h2v7m-2 0h5m-3-12h.1',
  close: 'M8 8l16 16M24 8 8 24',
  locate: 'M16 3a10 10 0 0 1 10 10c0 6-10 16-10 16S6 19 6 13A10 10 0 0 1 16 3Zm0 6a4 4 0 1 0 .01 8A4 4 0 0 0 16 9Z',
  tech: 'M4 6h24v16H4zM11 27h10m-5-5v5M8 18h16',
  food: 'M6 4v7q0 5 4 5t4-5V4m-4 0v24m15 0V4q-6 3-6 13h6',
  fashion: 'M6 7l6-3a4 4 0 0 0 8 0l6 3 4 7-6 3-1-2v13H9V15l-1 2-6-3Z',
  seat: 'M7 17V9q0-4 4-4h10q4 0 4 4v8M4 15v5q0 3 3 3h18q3 0 3-3v-5M9 23v4m14-4v4M8 18h16',
  gold: 'M3 12l6-7h14l6 7-13 16ZM3 12h26m-19 0 6-7 6 7-6 16Z',
  layers: 'M3 10l13-6 13 6-13 6Zm0 6 13 6 13-6M3 22l13 6 13-6',
  pointer: 'M7 4l19 13-8 1 4 8-4 2-4-9-6 6Z',
  next: 'M12 8l8 8-8 8',
}
export const mark = (id) => `<svg class="tcGlyph" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[id] || paths.locate}"/></svg>`
export const STOP_ICONS = ['square', 'shops', 'escalator', 'hall', 'train']
// The drawing for a place on the map.
export const iconOf = (n) => (n.run ? (n.up ? 'up' : 'down') : { gate: 'enter', exit: 'leave', rail: 'train', red: 'lift', hotel: 'lift', old: 'layers', service: 'locate' }[n.type] || n.type)
