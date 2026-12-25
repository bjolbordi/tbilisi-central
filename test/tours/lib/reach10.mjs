// Every quarter of a metre that a visitor of tour 1.0 can get to, for the checks without a browser.
import { build } from '../../../web/tours/1.0/build.js'
import { FLOORS, nodes } from '../../../web/tours/1.0/plan.js'
import { free, planSpot, heightOf } from '../../../web/tours/1.0/walk.js'

export const CELL = 0.25, near = (v) => Math.floor(v / CELL), id = (i, j) => i * 10000 + j
export const kit = build()
// height -> cells (key -> [x, z]), spread from the places of the map as far as one can walk.
export function reach() {
  const open = new Map([...new Set(FLOORS.map((f) => +f.y.toFixed(2)))].map((y) => [y, new Map()]))
  for (const n of nodes) {
    const [x, z] = planSpot(n), y = n.y ?? heightOf(n.level, x, z), seen = open.get(+y.toFixed(2)), todo = [[near(x), near(z)]]
    while (todo.length) { const [i, j] = todo.pop(), key = id(i, j); if (seen.has(key)) continue; const X = (i + 0.5) * CELL, Z = (j + 0.5) * CELL; if (!free(y, X, Z)) continue; seen.set(key, [X, Z]); todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]) }
  }
  return open
}
