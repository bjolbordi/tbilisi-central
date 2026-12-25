// The whole station, built once at the start: the same call serves the browser and the light baker.
import { Kit } from './kit.js'
import { PRINTS } from './prints.js'
import { FLOORS } from './plan.js'
import { lower } from './lower.js'
import { upper } from './upper.js'
import { outside } from './outside.js'

export function build() {
  for (const f of FLOORS) f.walls.length = 0
  const k = new Kit(PRINTS); lower(k); upper(k); outside(k); return k.finish()
}
