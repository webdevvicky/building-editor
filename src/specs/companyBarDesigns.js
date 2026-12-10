// Company standard bar designs (erp-saas D-601).
//
// On day 1 a connected building's steel comes from the company's standard bar designs: per element type (and beam
// class) the ERP names one of this editor's presets (`REINFORCEMENT_SPEC_PRESETS`). The bars are still worked out only
// by the IS-2502 engine (`computeRebarGroups`, D-271): a design is copied into the drawing's own
// `projectSettings.reinforcementSpecs` and named in `bbsDefaults`, exactly as the BBS panel's "add preset" and
// "Set default" do. The engineer's bar schedule replaces them later.
//
// - They apply by themselves (D-604): every time a connected drawing opens (`bbsSettingsSession.loadBbsSettings`), each
//   slot whose drawing default was never set (`null` or absent, as every new drawing starts) or names a spec the drawing
//   no longer has takes the company design, so an element whose bars would otherwise come from nothing gets the
//   standard. A default the drawing has, a slot the person set to none (`CHOSEN_NONE`), and every element with its own
//   (instance, type, wall or segment) spec are never touched. The company settings review does not hold this back.
// - Replacing a default the drawing already has stays explicit: the BBS panel lists the defaults that would change and
//   applies only on confirm (D-278).
// - A copy made from a company design carries `companyStandard: true`; any edit of the spec drops it. Provenance sent
//   to the ERP (`structuralFacts`) is "standard design" only while an element's own bars resolve through a default
//   (PROJECT_DEFAULT or CLASS) to such an unedited copy; an engineer's instance or type spec clears it.
//
// Pure: no store, no React. The ERP's list of the same ids is `@jrm/shared-types` `BAR_DESIGN_IDS`, pinned to the
// presets by `scripts/verify-company-bar-designs.mjs` (it writes the ERP fixture).

import { REINFORCEMENT_SPEC_PRESETS } from './reinforcementSpecs.js'

/**
 * Each ERP design slot: the preset element type it takes and where it sits in `bbsDefaults`. The ERP's list is
 * `@jrm/shared-types` `BAR_DESIGN_SLOTS`; this copy (the editor builds without the ERP monorepo) is pinned to it by the
 * fixture `scripts/verify-company-bar-designs.mjs` writes and erp-saas `quantity/bar-designs.spec.ts` checks.
 */
export const BAR_DESIGN_SLOTS = Object.freeze([
  { key: 'COLUMN', elementType: 'COLUMN', path: ['COLUMN'], label: 'Columns' },
  { key: 'FOOTING', elementType: 'FOOTING', path: ['FOOTING'], label: 'Footings' },
  { key: 'BEAM_TIE', elementType: 'BEAM', path: ['BEAM', 'tie'], label: 'Tie beams' },
  { key: 'BEAM_PLINTH', elementType: 'BEAM', path: ['BEAM', 'plinth'], label: 'Plinth beams' },
  { key: 'BEAM_LINTEL', elementType: 'BEAM', path: ['BEAM', 'lintel'], label: 'Lintel bands' },
  { key: 'BEAM_ROOF', elementType: 'BEAM', path: ['BEAM', 'roof'], label: 'Roof beams' },
  { key: 'SLAB', elementType: 'SLAB', path: ['SLAB'], label: 'Slabs' },
  { key: 'SUNSHADE', elementType: 'SUNSHADE', path: ['SUNSHADE'], label: 'Sunshades' },
  { key: 'LOFT', elementType: 'LOFT', path: ['LOFT'], label: 'Lofts' },
  { key: 'STAIRCASE', elementType: 'STAIRCASE', path: ['STAIRCASE'], label: 'Staircases' },
  { key: 'STRAP', elementType: 'STRAP', path: ['STRAP'], label: 'Strap footings' },
])

/**
 * A project default the person set to "none" (use the estimate). It differs from `null`, which every new drawing holds
 * for a slot nobody has set yet: only a never-set slot takes the company design by itself. The resolver reads it as no
 * spec, like null.
 */
export const CHOSEN_NONE = false

/** The resolution tiers that mean "nobody chose a spec for this element": the drawing's defaults. */
const DEFAULT_SOURCES = new Set(['PROJECT_DEFAULT', 'CLASS'])

/**
 * Validate the ERP's designs: an object with exactly the slots, each null or a preset of that slot's element type.
 * Throws on anything else (a connected drawing never calculates from a design it does not know).
 */
export function validateBarDesigns(designs) {
  if (!designs || typeof designs !== 'object' || Array.isArray(designs)) throw new Error('Invalid company bar designs')
  const keys = new Set(BAR_DESIGN_SLOTS.map((slot) => slot.key))
  for (const key of Object.keys(designs)) if (!keys.has(key)) throw new Error(`Unknown company bar design slot: ${key}`)
  const valid = {}
  for (const slot of BAR_DESIGN_SLOTS) {
    if (!(slot.key in designs)) throw new Error(`Missing company bar design: ${slot.key}`)
    const id = designs[slot.key]
    if (id !== null && REINFORCEMENT_SPEC_PRESETS[id]?.elementType !== slot.elementType) {
      throw new Error(`Invalid company bar design for ${slot.key}: ${id}`)
    }
    valid[slot.key] = id
  }
  return Object.freeze(valid)
}

function defaultAt(bbsDefaults, path) {
  return path.length === 1 ? bbsDefaults?.[path[0]] ?? null : bbsDefaults?.[path[0]]?.[path[1]] ?? null
}


/**
 * The defaults applying the company designs would change: one row per slot whose company design is set and differs
 * from the drawing's default (a slot the company leaves empty never clears the drawing's own choice).
 */
export function companyDesignChanges(projectSettings, designs) {
  if (!designs) return []
  const specs = projectSettings?.reinforcementSpecs ?? {}
  const rows = []
  for (const slot of BAR_DESIGN_SLOTS) {
    const to = designs[slot.key]
    if (!to) continue
    const from = defaultAt(projectSettings?.bbsDefaults, slot.path)
    if (from === to) continue
    rows.push({
      slot: slot.key,
      label: slot.label,
      from: from ? { id: from, label: specs[from]?.label ?? from } : null,
      to: { id: to, label: specs[to]?.label ?? REINFORCEMENT_SPEC_PRESETS[to].label },
    })
  }
  return rows
}

/** The patch naming the company design as the default of each given slot (see `withCompanyDesigns`). */
function designsPatch(projectSettings, designs, slots) {
  const reinforcementSpecs = { ...(projectSettings?.reinforcementSpecs ?? {}) }
  const current = projectSettings?.bbsDefaults ?? {}
  const bbsDefaults = { ...current, BEAM: { ...(current.BEAM ?? {}) } }
  for (const slot of slots) {
    const id = designs[slot.key]
    if (!reinforcementSpecs[id]) reinforcementSpecs[id] = { ...REINFORCEMENT_SPEC_PRESETS[id], companyStandard: true }
    if (slot.path.length === 1) bbsDefaults[slot.path[0]] = id
    else bbsDefaults.BEAM[slot.path[1]] = id
  }
  return { reinforcementSpecs, bbsDefaults }
}

/**
 * The project-settings patch that applies the company designs: each named preset copied into the drawing's specs when
 * the drawing has no spec of that id yet (an existing one is kept, as "add preset" keeps it), marked as a company
 * copy, and named as the default of its slot. Only slots with a company design change.
 */
export function withCompanyDesigns(projectSettings, designs) {
  return designsPatch(projectSettings, designs ?? {}, BAR_DESIGN_SLOTS.filter((slot) => designs?.[slot.key]))
}

/**
 * The patch that gives the company design to every slot whose drawing default was never set or names a spec the
 * drawing no longer has, or null when there is none: what a drawing takes by itself on open (D-604). A default that
 * resolves, and a slot the person set to none (`CHOSEN_NONE`), are the drawing's own choice and are kept.
 */
export function withMissingCompanyDesigns(projectSettings, designs) {
  const specs = projectSettings?.reinforcementSpecs ?? {}
  const missing = BAR_DESIGN_SLOTS.filter((slot) => {
    if (!designs?.[slot.key]) return false
    const current = defaultAt(projectSettings?.bbsDefaults, slot.path)
    if (current === CHOSEN_NONE) return false
    return current === null || !specs[current]
  })
  return missing.length ? designsPatch(projectSettings, designs, missing) : null
}

/** A spec after a person edits it: no longer the company's copy. */
export function editedSpec(spec) {
  return Object.fromEntries(Object.entries(spec).filter(([key]) => key !== 'companyStandard'))
}

/** Whether bars resolved to `specId` through `source` are a company standard design (see the file header). */
export function isCompanyStandardDesign(state, specId, source) {
  if (!specId || !DEFAULT_SOURCES.has(source)) return false
  return state.projectSettings?.reinforcementSpecs?.[specId]?.companyStandard === true
}
