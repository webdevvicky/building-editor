// Company standard bar designs (erp-saas D-601), driven through the real session load, store actions and ERP payload:
// - every connected open fills each default that resolves to no spec with the company design (copies + project
//   defaults, D-604), also while the settings review is pending; drawn or edited bars and set defaults are kept;
// - replacing a default the drawing has is the BBS panel's explicit apply;
// - the element payload names the spec its bars came from and whether it is a standard design, and an engineer's
//   type spec or an edited spec clears that;
// - the ERP's editor-config must carry the designs; a drawing saved before them records none.
//
// `ERP_BAR_DESIGN_FIXTURE=<path>` writes the presets (id, element type, label) and the editor's design slots (key,
// element type) as JSON: the erp-saas spec `modules/quantity/bar-designs.spec.ts` checks `@jrm/shared-types`
// `BAR_DESIGN_IDS` / `BAR_DESIGN_LABELS` / `BAR_DESIGN_SLOTS` and the designs schema against it, both ways.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { useStore } from '../src/store.js'
import { loadBbsSettings } from '../src/projects/bbsSettingsSession.js'
import { validateEditorConfig } from '../src/specs/effectiveBbsSettings.js'
import { REINFORCEMENT_SPEC_PRESETS } from '../src/specs/reinforcementSpecs.js'
import {
  BAR_DESIGN_SLOTS, CHOSEN_NONE, validateBarDesigns, companyDesignChanges, withCompanyDesigns, withMissingCompanyDesigns, editedSpec,
} from '../src/specs/companyBarDesigns.js'
import { ELEMENT_REGISTRY } from '../src/projects/elementRegistry.js'
import { buildSnapshot } from '../src/projects/_snapshot.js'

const STARTER = {
  COLUMN: 'COLUMN_C1_STD', FOOTING: 'FOOTING_STD', BEAM_TIE: 'TIE_BEAM_STD', BEAM_PLINTH: 'BEAM_PLINTH_STD',
  BEAM_LINTEL: 'LINTEL_BAND_STD', BEAM_ROOF: 'BEAM_PLINTH_STD', SLAB: 'SLAB_MAIN_STD', SUNSHADE: 'SUNSHADE_STD', LOFT: 'LOFT_STD',
  STAIRCASE: 'STAIRCASE_STD', STRAP: 'STRAP_STD',
}
const SETTINGS = { coverColumnMm: 40, coverFootingMm: 50, coverBeamMm: 25, coverSlabMm: 20, stockBarLengthM: 12, lapLengthFactor: 50, steelWastagePct: 3, concreteWastagePct: 2 }
const state = useStore.getState
const conn = { erpUrl: 'https://erp.test', buildingId: 'building-a', getToken: async () => 'editor-token' }
let latest = { settingsVersion: 'company-v1', settings: SETTINGS, barDesigns: STARTER }
const originalFetch = globalThis.fetch
globalThis.fetch = async () => ({ ok: true, json: async () => ({ data: latest }) })

function emptyDrawing() {
  state().loadProject({ nodes: {}, walls: {}, rooms: {}, columns: {}, beams: {}, slabs: {}, staircases: {}, foundations: {}, projectSettings: undefined })
  state().setProjectSettings({ columnTypes: [{ id: 'C1', label: 'C1', shape: 'rect', widthIn: 9, depthIn: 18 }] })
}
function drawColumn() {
  state().addRectangleRoom(0, 0, 144, 120)
  const id = state().addColumn(0, 0, 'C1')
  return ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[id], state())
}

try {
  // ── The list: every slot takes presets of one element type; the starter designs are valid. ──
  for (const slot of BAR_DESIGN_SLOTS) {
    assert.ok(Object.values(REINFORCEMENT_SPEC_PRESETS).some(p => p.elementType === slot.elementType), slot.key)
  }
  // Every slot names a default the resolver reads, and every default has its slot: a beam slot is one beam class of
  // `bbsDefaults.BEAM` (tie, plinth, lintel, roof), every other slot one element type key.
  emptyDrawing()
  const fresh = state().projectSettings.bbsDefaults
  assert.deepEqual(
    BAR_DESIGN_SLOTS.filter(s => s.elementType === 'BEAM').map(s => s.path[1]).sort(),
    Object.keys(fresh.BEAM).sort(),
  )
  for (const slot of BAR_DESIGN_SLOTS) {
    if (slot.elementType !== 'BEAM') assert.ok(slot.path[0] in fresh, `${slot.key} has no project default in the editor`)
  }
  assert.deepEqual({ ...validateBarDesigns(STARTER) }, STARTER)
  assert.throws(() => validateBarDesigns({ ...STARTER, COLUMN: 'SLAB_MAIN_STD' }), /Invalid company bar design for COLUMN/)
  assert.throws(() => validateBarDesigns({ ...STARTER, ROOF: null }), /Unknown company bar design slot/)
  const { STRAP: _strap, ...missing } = STARTER
  assert.throws(() => validateBarDesigns(missing), /Missing company bar design: STRAP/)
  assert.throws(() => validateEditorConfig({ settingsVersion: 'v', settings: SETTINGS }, { requireDesigns: true }), /Missing company bar designs/)
  assert.equal(validateEditorConfig({ settingsVersion: 'v', settings: SETTINGS }).barDesigns, null, 'a drawing saved before D-601 recorded no designs')

  // ── A fresh connected drawing adopts the company designs. ──
  emptyDrawing()
  assert.deepEqual(await loadBbsSettings(useStore, conn, { initial: true }), { ok: true, designsFilled: true },
    'the pipeline projects the elements once')
  const ps = state().projectSettings
  assert.equal(ps.bbsDefaults.COLUMN, 'COLUMN_C1_STD')
  assert.equal(ps.bbsDefaults.FOOTING, 'FOOTING_STD')
  assert.equal(ps.bbsDefaults.SLAB, 'SLAB_MAIN_STD')
  assert.deepEqual(
    { tie: ps.bbsDefaults.BEAM.tie, plinth: ps.bbsDefaults.BEAM.plinth, lintel: ps.bbsDefaults.BEAM.lintel, roof: ps.bbsDefaults.BEAM.roof ?? null },
    { tie: 'TIE_BEAM_STD', plinth: 'BEAM_PLINTH_STD', lintel: 'LINTEL_BAND_STD', roof: 'BEAM_PLINTH_STD' },
  )
  assert.equal(ps.reinforcementSpecs.COLUMN_C1_STD.companyStandard, true)
  assert.equal(ps.reinforcementSpecs.COLUMN_C1_STD.longitudinalBarCount, REINFORCEMENT_SPEC_PRESETS.COLUMN_C1_STD.longitudinalBarCount)
  assert.equal(ps.reinforcementSpecs.COLUMN_C2_HEAVY, undefined, 'only the named designs are copied')
  assert.deepEqual(ps.bbsSettings.barDesigns, STARTER, 'the applied snapshot records the designs')
  assert.deepEqual(buildSnapshot(state()).projectSettings.bbsSettings.barDesigns, STARTER)
  assert.deepEqual(companyDesignChanges(ps, STARTER), [], 'nothing left to apply')

  let payload = drawColumn()
  assert.ok(payload.bars.length > 0, 'the standard design gives the column bars')
  assert.equal(payload.reinforcementSpec, 'COLUMN_C1_STD')
  assert.equal(payload.standardBarDesign, true)

  // An engineer's type spec replaces the standard design: the flag clears and the spec is named.
  state().setProjectSettings({ reinforcementSpecs: { ...state().projectSettings.reinforcementSpecs,
    ENG_C: { id: 'ENG_C', label: 'Engineer C', elementType: 'COLUMN', longitudinalBarCount: 6, longitudinalBarDiaMm: 16, stirrupBarDiaMm: 8, stirrupSpacingIn: 6 } } })
  state().setColumnTypeEntry('C1', { reinforcementSpecId: 'ENG_C' })
  const columnId = Object.keys(state().columns)[0]
  payload = ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[columnId], state())
  assert.equal(payload.reinforcementSpec, 'ENG_C')
  assert.equal(payload.standardBarDesign, false)
  state().setColumnTypeEntry('C1', { reinforcementSpecId: null })
  assert.equal(ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[columnId], state()).standardBarDesign, true)

  // Editing the company copy (the BBS panel's updateSelected) makes it the engineer's.
  const edited = editedSpec({ ...state().projectSettings.reinforcementSpecs.COLUMN_C1_STD, stirrupSpacingIn: 5 })
  assert.equal('companyStandard' in edited, false)
  state().setProjectSettings({ reinforcementSpecs: { ...state().projectSettings.reinforcementSpecs, COLUMN_C1_STD: edited } })
  payload = ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[columnId], state())
  assert.equal(payload.reinforcementSpec, 'COLUMN_C1_STD')
  assert.equal(payload.standardBarDesign, false)

  // ── A reopen keeps every default the drawing has, even when the company changed its designs. ──
  const saved = buildSnapshot(state())
  latest = { settingsVersion: 'company-v2', settings: SETTINGS, barDesigns: { ...STARTER, COLUMN: 'COLUMN_C2_HEAVY' } }
  state().loadProject(saved)
  assert.deepEqual(await loadBbsSettings(useStore, conn), { ok: true, designsFilled: false }, 'nothing was missing, so nothing is re-projected')
  assert.equal(state().projectSettings.bbsDefaults.COLUMN, 'COLUMN_C1_STD')
  assert.equal(state().projectSettings.reinforcementSpecs.COLUMN_C2_HEAVY, undefined)
  assert.equal(state().bbsSettingsPending.settingsVersion, 'company-v2', 'the new designs wait for review')

  // ── An existing drawing with no designs gets them by itself on its next open; drawn bars are kept (D-604). ──
  // Saved before D-601 under older company settings: the reopen shows the one-time "settings changed: review" banner,
  // and the designs are given anyway.
  latest = { settingsVersion: 'company-v1', settings: SETTINGS, barDesigns: STARTER }
  emptyDrawing()
  state().setProjectSettings({ columnTypes: [...state().projectSettings.columnTypes, { id: 'C2', label: 'C2', shape: 'rect', widthIn: 9, depthIn: 18 }] })
  state().setProjectSettings({ bbsSettings: validateEditorConfig({ settingsVersion: 'company-v0', settings: SETTINGS }) })
  state().addRectangleRoom(0, 0, 144, 120)
  const bare = state().addColumn(0, 0, 'C1')
  const drawn = state().addColumn(144, 0, 'C2')
  state().setProjectSettings({ reinforcementSpecs: {
    ENG_C: { id: 'ENG_C', label: 'Engineer C', elementType: 'COLUMN', longitudinalBarCount: 6, longitudinalBarDiaMm: 16, stirrupBarDiaMm: 8, stirrupSpacingIn: 6 },
    MINE: { id: 'MINE', label: 'Mine', elementType: 'SLAB', mainBarDiaMm: 10, mainBarSpacingIn: 6, distBarDiaMm: 8, distBarSpacingIn: 8, twoWay: false },
  }, bbsDefaults: { ...state().projectSettings.bbsDefaults, SLAB: 'MINE', FOOTING: 'GONE', SUNSHADE: CHOSEN_NONE,
    BEAM: { ...state().projectSettings.bbsDefaults.BEAM, roof: CHOSEN_NONE } } })
  delete state().projectSettings.bbsDefaults.LOFT // a default the panel removed with its deleted spec
  state().setColumnTypeEntry('C2', { reinforcementSpecId: 'ENG_C' })
  assert.equal(ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[bare], state()).bars.length, 0, 'before: the bare column has no bars')
  const reopened = buildSnapshot(state())
  state().loadProject(reopened)
  assert.deepEqual(await loadBbsSettings(useStore, conn), { ok: true, designsFilled: true }, 'the elements already drawn are projected once')
  assert.equal(state().bbsSettingsPending?.settingsVersion, 'company-v1', 'the settings-changed banner is shown…')
  const ps2 = state().projectSettings
  assert.equal(ps2.bbsDefaults.COLUMN, 'COLUMN_C1_STD', '…and the bar designs are given already')
  assert.equal(ps2.bbsDefaults.SLAB, 'MINE', 'a default the drawing set is kept')
  assert.equal(ps2.bbsDefaults.FOOTING, 'FOOTING_STD', 'a default naming a spec the drawing no longer has is filled')
  assert.equal(ps2.bbsDefaults.LOFT, 'LOFT_STD', 'a default removed with its deleted spec is filled')
  assert.equal(ps2.bbsDefaults.STAIRCASE, 'STAIRCASE_STD', 'a never-set slot (null, as a new drawing starts) is filled')
  assert.equal(ps2.bbsDefaults.BEAM.roof, CHOSEN_NONE, 'a beam class the person set to none stays none')
  assert.equal(ps2.bbsDefaults.SUNSHADE, CHOSEN_NONE, 'a slot the person set to none stays none')
  assert.equal(ps2.reinforcementSpecs.SUNSHADE_STD, undefined)
  assert.equal(ps2.reinforcementSpecs.SLAB_MAIN_STD, undefined, 'the slab design is not copied when the slot is set')
  assert.equal(ps2.reinforcementSpecs.ENG_C.label, 'Engineer C')
  const bareNow = ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[bare], state())
  assert.ok(bareNow.bars.length > 0, 'after: the bare column has the standard bars')
  assert.deepEqual([bareNow.reinforcementSpec, bareNow.standardBarDesign], ['COLUMN_C1_STD', true])
  const drawnNow = ELEMENT_REGISTRY.COLUMN.toErpPayload(state().columns[drawn], state())
  assert.deepEqual([drawnNow.reinforcementSpec, drawnNow.standardBarDesign], ['ENG_C', false], 'drawn bars are kept')
  state().loadProject(buildSnapshot(state()))
  assert.deepEqual(await loadBbsSettings(useStore, conn), { ok: true, designsFilled: false }, 'the next open has nothing left to fill')
  assert.equal(state().projectSettings.bbsDefaults.BEAM.roof, CHOSEN_NONE, 'none stays none on every reopen')
  assert.equal(withMissingCompanyDesigns(state().projectSettings, STARTER), null)
  assert.equal(withMissingCompanyDesigns({ bbsDefaults: { BEAM: {} }, reinforcementSpecs: {} }, { ...STARTER, BEAM_ROOF: null }).bbsDefaults.BEAM.roof, undefined,
    'an empty company slot fills nothing')

  // A drawing saved with no company settings at all waits for the first review, and still has its designs.
  const unsettled = buildSnapshot(state())
  unsettled.projectSettings = { ...unsettled.projectSettings, bbsSettings: null, bbsDefaults: { ...unsettled.projectSettings.bbsDefaults, COLUMN: null } }
  state().loadProject(unsettled)
  assert.deepEqual(await loadBbsSettings(useStore, conn), { ok: true, designsFilled: true })
  assert.equal(state().bbsSettingsStatus, 'review')
  assert.equal(state().projectSettings.bbsDefaults.COLUMN, 'COLUMN_C1_STD')

  // The explicit apply: lists what changes, keeps the drawing's own spec ids, leaves empty company slots alone.
  const changes = companyDesignChanges(state().projectSettings, STARTER)
  assert.deepEqual(changes.map(c => c.slot), ['BEAM_ROOF', 'SLAB', 'SUNSHADE'], 'a chosen none is offered as None → design, only here')
  assert.deepEqual(changes.find(c => c.slot === 'SLAB'), { slot: 'SLAB', label: 'Slabs', from: { id: 'MINE', label: 'Mine' }, to: { id: 'SLAB_MAIN_STD', label: REINFORCEMENT_SPEC_PRESETS.SLAB_MAIN_STD.label } })
  assert.equal(changes.find(c => c.slot === 'BEAM_ROOF').from, null)
  assert.equal(companyDesignChanges({ bbsDefaults: { BEAM: { roof: 'X' } } }, { ...STARTER, BEAM_ROOF: null }).some(c => c.slot === 'BEAM_ROOF'), false,
    'an empty company slot changes nothing')
  state().setProjectSettings(withCompanyDesigns(state().projectSettings, STARTER))
  assert.equal(state().projectSettings.bbsDefaults.SLAB, 'SLAB_MAIN_STD')
  assert.ok(state().projectSettings.reinforcementSpecs.MINE, 'the drawing keeps its own spec')
  assert.deepEqual(companyDesignChanges(state().projectSettings, STARTER), [])
  const kept = withCompanyDesigns({ reinforcementSpecs: { SLAB_MAIN_STD: { id: 'SLAB_MAIN_STD', label: 'Edited', elementType: 'SLAB' } }, bbsDefaults: {} }, STARTER)
  assert.equal(kept.reinforcementSpecs.SLAB_MAIN_STD.label, 'Edited', 'an existing spec of the same id is never overwritten')

  // ── A local (unconnected) drawing never loads designs. ──
  useStore.setState({ bbsSettingsRequired: false, bbsSettingsStatus: 'ready', bbsSettingsPending: null })
  emptyDrawing()
  assert.equal(state().projectSettings.bbsDefaults.COLUMN ?? null, null)
  assert.equal(drawColumn().standardBarDesign, false)

  if (process.env.ERP_BAR_DESIGN_FIXTURE) {
    const fixture = {
      presets: Object.values(REINFORCEMENT_SPEC_PRESETS)
        .map(p => ({ id: p.id, elementType: p.elementType, label: p.label }))
        .sort((a, b) => a.id.localeCompare(b.id)),
      // The editor's own slot list (companyBarDesigns.BAR_DESIGN_SLOTS): the ERP checks it against its contract.
      slots: BAR_DESIGN_SLOTS.map(slot => ({ key: slot.key, elementType: slot.elementType })),
    }
    fs.writeFileSync(process.env.ERP_BAR_DESIGN_FIXTURE, JSON.stringify(fixture, null, 2) + '\n')
    console.log(`  (fixture written to ${process.env.ERP_BAR_DESIGN_FIXTURE})`)
  }
  console.log('verify-company-bar-designs: PASS')
} finally {
  globalThis.fetch = originalFetch
}
