// What a door's `orient` (0–3, schema/entities/opening.js) means — the ONE table. The canvas draws a door's leaf
// and swing from it (`doorLeafScreen`), the ERP sync names it (`swingOfOrient`, erp-saas `DoorSwing`, D-579) and
// "Load from ERP" turns the ERP's name back into the orient (`orientOfSwing`).
//
// Geometry, on the plan (world coordinates, Y up), looking along the wall from n1 to n2:
//   hingeAtStart — the hinge is at the opening's start (the end nearer n1, where `offset` is measured from), else at
//                  its end;
//   planRight    — the leaf swings to the RIGHT of n1→n2, else to the left.
// The canvas works in screen space (Y down, `sy = -y`): there the leaf normal (-uy, ux) is the plan's RIGHT. The
// panels' arrows and tips ("opens left") predate this table and name the screen-space normal; the drawing, and so
// the ERP's name, follow the geometry.

export const DOOR_ORIENTS = Object.freeze([
  Object.freeze({ orient: 0, hingeAtStart: true,  planRight: true,  swing: 'HINGE_START_RIGHT' }),
  Object.freeze({ orient: 1, hingeAtStart: true,  planRight: false, swing: 'HINGE_START_LEFT' }),
  Object.freeze({ orient: 2, hingeAtStart: false, planRight: true,  swing: 'HINGE_END_RIGHT' }),
  Object.freeze({ orient: 3, hingeAtStart: false, planRight: false, swing: 'HINGE_END_LEFT' }),
])

/** The table row of an orient; an unknown orient is 0 (the store's default for a door). */
export function doorOrient(orient) {
  return DOOR_ORIENTS[orient] ?? DOOR_ORIENTS[0]
}

/** The ERP `DoorSwing` of a door's orient. */
export function swingOfOrient(orient) {
  return doorOrient(orient).swing
}

/** The orient of an ERP `DoorSwing`; null or unknown (a door the ERP holds no swing for) is 0. */
export function orientOfSwing(swing) {
  return DOOR_ORIENTS.find(d => d.swing === swing)?.orient ?? 0
}

/**
 * A door's leaf and swing in screen space. The wall starts at (ax, ay) with unit direction (ux, uy) in screen
 * coordinates; the opening spans gStart..gEnd along it (px). Returns the hinge (hx, hy), the open leaf's tip
 * (dx, dy), the closed leaf's tip on the far jamb (jx, jy) and the SVG arc sweep flag from the jamb to the tip.
 */
export function doorLeafScreen({ ax, ay, ux, uy, gStart, gEnd, orient }) {
  const { hingeAtStart, planRight } = doorOrient(orient)
  const doorW = gEnd - gStart
  const hx = ax + (hingeAtStart ? gStart : gEnd) * ux
  const hy = ay + (hingeAtStart ? gStart : gEnd) * uy
  const nx = planRight ? -uy : uy
  const ny = planRight ?  ux : -ux
  return {
    hx, hy,
    dx: hx + doorW * nx,
    dy: hy + doorW * ny,
    jx: ax + (hingeAtStart ? gEnd : gStart) * ux,
    jy: ay + (hingeAtStart ? gEnd : gStart) * uy,
    sweep: hingeAtStart === planRight ? 1 : 0,
  }
}
