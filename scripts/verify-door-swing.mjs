// scripts/verify-door-swing.mjs
//
// What a door's `orient` means is ONE table (src/constants/doorOrient.js), and the ERP's name for it (erp-saas
// `DoorSwing`, D-579) says what the canvas draws. Proves:
//   - every orient names a distinct swing and comes back from it (sync emit ↔ Load from ERP);
//   - the leaf the canvas draws (doorLeafScreen, screen Y down) lies, on the plan (Y up), at the named hinge end and
//     on the named side of the wall's n1 → n2 direction — for a wall drawn either way;
//   - a window sends no swing; an unknown or absent swing loads as orient 0.

import assert from 'node:assert/strict'
import { DOOR_ORIENTS, doorLeafScreen, orientOfSwing, swingOfOrient } from '../src/constants/doorOrient.js'
import { doorSwing } from '../src/projects/syncMappers.js'

let pass = 0
function ok(label, fn) { fn(); pass++; console.log(`  ✓ ${label}`) }

const sx = (x) => x
const sy = (y) => -y // the canvas's screen mapping (Canvas.jsx: sy = y => -y * PX_PER_INCH)

ok('four distinct swings, each round-trips to its orient', () => {
  assert.equal(new Set(DOOR_ORIENTS.map((d) => d.swing)).size, 4)
  for (const d of DOOR_ORIENTS) assert.equal(orientOfSwing(swingOfOrient(d.orient)), d.orient)
})

ok('a window has no swing; a door always has one', () => {
  assert.equal(doorSwing('window', 0), null)
  assert.equal(doorSwing('door', undefined), 'HINGE_START_RIGHT')
  assert.equal(orientOfSwing(null), 0)
  assert.equal(orientOfSwing('SIDEWAYS'), 0)
})

// Walls in plan coordinates (Y up); the opening spans 20..56 along each.
const walls = [
  { n1: { x: 0, y: 0 }, n2: { x: 120, y: 0 } },
  { n1: { x: 120, y: 0 }, n2: { x: 0, y: 0 } },
  { n1: { x: 0, y: 0 }, n2: { x: 0, y: 120 } },
  { n1: { x: 50, y: 50 }, n2: { x: 130, y: 110 } },
]
for (const w of walls) {
  ok(`the drawn leaf matches its swing name on a wall ${JSON.stringify(w.n1)} → ${JSON.stringify(w.n2)}`, () => {
    const ax = sx(w.n1.x), ay = sy(w.n1.y)
    const len = Math.hypot(sx(w.n2.x) - ax, sy(w.n2.y) - ay)
    const ux = (sx(w.n2.x) - ax) / len, uy = (sy(w.n2.y) - ay) / len
    const dirX = (w.n2.x - w.n1.x) / len, dirY = (w.n2.y - w.n1.y) / len // plan direction n1 → n2
    for (const d of DOOR_ORIENTS) {
      const g = doorLeafScreen({ ax, ay, ux, uy, gStart: 20, gEnd: 56, orient: d.orient })
      const hinge = { x: g.hx, y: -g.hy }, tip = { x: g.dx, y: -g.dy }
      const along = (hinge.x - w.n1.x) * dirX + (hinge.y - w.n1.y) * dirY
      assert.ok(Math.abs(along - (d.swing.includes('_START_') ? 20 : 56)) < 1e-9, `${d.swing}: hinge at ${along}`)
      // Cross product of the wall direction and hinge → tip: positive = left of n1 → n2 (plan, Y up).
      const cross = dirX * (tip.y - hinge.y) - dirY * (tip.x - hinge.x)
      assert.ok(d.swing.endsWith('_LEFT') ? cross > 0 : cross < 0, `${d.swing}: leaf on the wrong side (${cross})`)
      assert.ok(Math.abs(Math.hypot(tip.x - hinge.x, tip.y - hinge.y) - 36) < 1e-9, 'the leaf is as long as the opening')
    }
  })
}

console.log(`\n${pass} passed`)
