import { effectiveStockBarLength } from '../specs/effectiveBbsSettings.js'
// Phase 1.7 — Reinforcement Spec editor.
//
// Mounted when activeTool === 'bbs'. Reads + writes
// projectSettings.reinforcementSpecs (map of spec id → spec) and
// projectSettings.bbsDefaults (map of elementType → spec id) via the
// generic setProjectSettings action. Both keys are defensively defaulted
// to {} when absent — no store-schema change required for this UI to ship.

import { useState } from 'react'
import { useStore } from '../store'
import { REINFORCEMENT_SPEC_PRESETS } from '../specs/reinforcementSpecs'
import { BEAM_LEVEL_REGISTRY } from '../constants/structural'
import { CHOSEN_NONE, companyDesignChanges, editedSpec, withCompanyDesigns } from '../specs/companyBarDesigns.js'
import { dialog } from './ui/Dialog'
import { toast } from './ui/Toast'
import { Modal } from './ui/Modal.jsx'
import { Button } from './ui/Button.jsx'

const sectionHead = {
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-bold)',
  textTransform: 'uppercase',
  color: 'var(--color-text-muted)',
  letterSpacing: 0.5,
  marginBottom: 'var(--space-2)',
  marginTop: 'var(--space-4)',
}
const fieldRow = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  marginBottom: 'var(--space-2)',
}
const lbl = {
  color: 'var(--color-text-secondary)',
  minWidth: 140,
  fontSize: 'var(--text-sm)',
}
const numInput = {
  width: 72,
  fontSize: 'var(--text-base)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)',
  padding: '2px var(--space-2)',
  color: 'var(--color-text)',
  background: 'var(--color-surface)',
}
const divider = {
  borderTop: '1px solid var(--color-border)',
  margin: 'var(--space-2) 0',
}
const card = {
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)',
  padding: 'var(--space-2) var(--space-3)',
  marginBottom: 'var(--space-2)',
  background: 'var(--color-surface)',
}
const defaultPill = {
  fontSize: 'var(--text-xs)',
  background: 'var(--color-success-bg)',
  color: 'var(--color-success)',
  border: '1px solid var(--color-success-border)',
  borderRadius: 'var(--radius-sm)',
  padding: '1px var(--space-2)',
  marginLeft: 'var(--space-2)',
  fontWeight: 'var(--weight-medium)',
}

const textInput = {
  flex: 1,
  fontSize: 'var(--text-sm)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)',
  padding: '2px var(--space-2)',
  color: 'var(--color-text)',
  background: 'var(--color-surface)',
}

const selectStyle = {
  flex: 1,
  fontSize: 'var(--text-base)',
  padding: '3px var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-text)',
  background: 'var(--color-surface)',
}

const ELEMENT_TYPES = ['COLUMN', 'BEAM', 'FOOTING', 'SLAB']

function NumField({ label, value, onChange, step = 1, min = 0, inherited = false }) {
  return (
    <div style={fieldRow}>
      <span style={lbl}>{label}</span>
      <input
        type="number" min={min} step={step}
        style={numInput} value={value ?? (inherited ? '' : 0)} placeholder={inherited ? 'Inherited' : undefined}
        onKeyDown={e => e.stopPropagation()}
        onChange={e => onChange(inherited && e.target.value === '' ? null : parseFloat(e.target.value))}
      />
    </div>
  )
}

function SelectField({ label, value, onChange, options }) {
  return (
    <div style={fieldRow}>
      <span style={lbl}>{label}</span>
      <select
        style={selectStyle}
        value={value ?? ''}
        onKeyDown={e => e.stopPropagation()}
        onChange={e => onChange(e.target.value)}
      >
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

function SpecEditor({ spec, onChange }) {
  if (!spec) return null
  const setField = (k, v) => onChange({ ...spec, [k]: v })
  const setNested = (k, sub, v) => onChange({ ...spec, [k]: { ...spec[k], [sub]: v } })

  return (
    <div>
      <div style={fieldRow}>
        <span style={lbl}>Label</span>
        <input
          style={textInput}
          value={spec.label ?? ''}
          onKeyDown={e => e.stopPropagation()}
          onChange={e => setField('label', e.target.value)}
        />
      </div>

      {spec.elementType === 'COLUMN' && (
        <>
          <NumField label="Long. bar count"      value={spec.longitudinalBarCount} step={1}
            onChange={v => setField('longitudinalBarCount', v)} />
          <NumField label="Long. bar dia (mm)"   value={spec.longitudinalBarDiaMm} step={2}
            onChange={v => setField('longitudinalBarDiaMm', v)} />
          <NumField label="Stirrup dia (mm)"     value={spec.stirrupBarDiaMm} step={2}
            onChange={v => setField('stirrupBarDiaMm', v)} />
          <NumField label="Stirrup spacing (in)" value={spec.stirrupSpacingIn} step={0.5}
            onChange={v => setField('stirrupSpacingIn', v)} />
          <NumField inherited label="Cover (mm)"           value={spec.coverMm} step={5}
            onChange={v => setField('coverMm', v)} />
          <NumField inherited label="Lap × dia"            value={spec.lapLengthMultiplier} step={5}
            onChange={v => setField('lapLengthMultiplier', v)} />
        </>
      )}

      {spec.elementType === 'BEAM' && (
        <>
          <NumField label="Top bars count"        value={spec.topBars?.count}    step={1}
            onChange={v => setNested('topBars', 'count', v)} />
          <NumField label="Top bar dia (mm)"      value={spec.topBars?.diaMm}    step={2}
            onChange={v => setNested('topBars', 'diaMm', v)} />
          <NumField label="Bottom bars count"     value={spec.bottomBars?.count} step={1}
            onChange={v => setNested('bottomBars', 'count', v)} />
          <NumField label="Bottom bar dia (mm)"   value={spec.bottomBars?.diaMm} step={2}
            onChange={v => setNested('bottomBars', 'diaMm', v)} />
          <NumField label="Stirrup dia (mm)"      value={spec.stirrupBarDiaMm}   step={2}
            onChange={v => setField('stirrupBarDiaMm', v)} />
          <NumField label="Stirrup spacing (in)"  value={spec.stirrupSpacingIn}  step={0.5}
            onChange={v => setField('stirrupSpacingIn', v)} />
          <NumField inherited label="Cover (mm)"            value={spec.coverMm}           step={5}
            onChange={v => setField('coverMm', v)} />
        </>
      )}

      {spec.elementType === 'FOOTING' && (
        <>
          <NumField label="X bars count"     value={spec.xBars?.count} step={1}
            onChange={v => setNested('xBars', 'count', v)} />
          <NumField label="X bar dia (mm)"   value={spec.xBars?.diaMm} step={2}
            onChange={v => setNested('xBars', 'diaMm', v)} />
          <NumField label="Y bars count"     value={spec.yBars?.count} step={1}
            onChange={v => setNested('yBars', 'count', v)} />
          <NumField label="Y bar dia (mm)"   value={spec.yBars?.diaMm} step={2}
            onChange={v => setNested('yBars', 'diaMm', v)} />
          <NumField inherited label="Dev. length × dia" value={spec.developmentLengthMultiplier} step={5}
            onChange={v => setField('developmentLengthMultiplier', v)} />
          <NumField inherited label="Cover (mm)"       value={spec.coverMm} step={5}
            onChange={v => setField('coverMm', v)} />
        </>
      )}

      {spec.elementType === 'SLAB' && (
        <>
          <NumField label="Main bar dia (mm)"     value={spec.mainBarDiaMm}    step={2}
            onChange={v => setField('mainBarDiaMm', v)} />
          <NumField label="Main spacing (in)"     value={spec.mainBarSpacingIn} step={0.5}
            onChange={v => setField('mainBarSpacingIn', v)} />
          <NumField label="Dist. bar dia (mm)"    value={spec.distBarDiaMm}    step={2}
            onChange={v => setField('distBarDiaMm', v)} />
          <NumField label="Dist. spacing (in)"    value={spec.distBarSpacingIn} step={0.5}
            onChange={v => setField('distBarSpacingIn', v)} />
          <NumField inherited label="Cover (mm)"            value={spec.coverMm}         step={5}
            onChange={v => setField('coverMm', v)} />
          <div style={{ ...fieldRow, cursor: 'pointer' }}
               onClick={() => setField('twoWay', !spec.twoWay)}>
            <span style={lbl}>Two-way</span>
            <input type="checkbox" checked={!!spec.twoWay} readOnly />
          </div>
        </>
      )}
    </div>
  )
}

export default function BBSSpecPanel() {
  const activeTool         = useStore(s => s.activeTool)
  const setTool            = useStore(s => s.setTool)
  const projectSettings    = useStore(s => s.projectSettings)
  const setProjectSettings = useStore(s => s.setProjectSettings)
  const setBbsAllowanceMode = useStore(s => s.setBbsAllowanceMode)
  const undo               = useStore(s => s.undo)

  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating]     = useState(false)
  const [newType, setNewType]       = useState('COLUMN')

  const open = activeTool === 'bbs'
  const onClose = () => setTool('select')

  const specMap  = projectSettings?.reinforcementSpecs ?? {}
  const defaults = projectSettings?.bbsDefaults ?? {}
  const allowanceMode = projectSettings?.bbsAllowanceMode ?? 'IS_STRICT'
  const specs = Object.values(specMap)

  const updateSpecMap = (next) =>
    setProjectSettings({ reinforcementSpecs: next })

  const applyPreset = (preset) => {
    if (specMap[preset.id]) return
    updateSpecMap({ ...specMap, [preset.id]: { ...preset } })
  }
  const applyAllPresets = () => {
    const next = { ...specMap }
    for (const p of Object.values(REINFORCEMENT_SPEC_PRESETS)) {
      if (!next[p.id]) next[p.id] = { ...p }
    }
    updateSpecMap(next)
  }
  // An edited spec is the engineer's, no longer the company's standard design (D-601).
  const updateSelected = (next) => {
    updateSpecMap({ ...specMap, [next.id]: editedSpec(next) })
  }
  // The company's standard bar designs as this drawing last applied them (erp-saas D-601); null offline or when the
  // drawing's saved settings carry none.
  const companyDesigns = projectSettings?.bbsSettings?.barDesigns ?? null
  const designChanges = companyDesignChanges(projectSettings, companyDesigns)
  const applyCompanyDesigns = async () => {
    const ok = await dialog.confirm(
      `Change ${designChanges.length} project default${designChanges.length === 1 ? '' : 's'} to the company standard designs listed? Elements with their own spec keep it.`,
      { title: 'Apply company standard designs', confirmLabel: 'Apply' },
    )
    if (!ok) return
    setProjectSettings(withCompanyDesigns(useStore.getState().projectSettings, companyDesigns))
    toast.success(`Applied ${designChanges.length} company standard design${designChanges.length === 1 ? '' : 's'}.`)
  }
  const removeSpec = (id) => {
    const specLabel = specMap[id]?.label || id
    const next = { ...specMap }
    delete next[id]
    updateSpecMap(next)
    // also clear from defaults if referenced. BEAM defaults are per-class
    // (nested object); other element-type defaults are flat specIds.
    const nextDefaults = { ...defaults }
    for (const k of Object.keys(nextDefaults)) {
      if (k === 'BEAM' && nextDefaults.BEAM && typeof nextDefaults.BEAM === 'object') {
        const nextBeam = { ...nextDefaults.BEAM }
        for (const cls of Object.keys(nextBeam)) {
          if (nextBeam[cls] === id) delete nextBeam[cls]
        }
        nextDefaults.BEAM = nextBeam
      } else if (nextDefaults[k] === id) {
        delete nextDefaults[k]
      }
    }
    setProjectSettings({ bbsDefaults: nextDefaults })
    if (selectedId === id) setSelectedId(null)
    toast.action(`Deleted reinforcement spec "${specLabel}".`, {
      label: 'Undo', onClick: () => undo(), duration: 5000,
    })
  }
  const setAsDefault = async (spec) => {
    // BEAM defaults are per-class { plinth, lintel, roof }. Other element
    // types use a flat specId. When prompted, pick a single class to set —
    // user can refine via the Project defaults panel rows below.
    if (spec.elementType === 'BEAM') {
      const classChoice = await dialog.prompt(
        `Apply as default for which beam class? (${BEAM_LEVEL_REGISTRY.map(l => l.id).join(' | ')})`,
        { title: 'Set beam class default', defaultValue: 'plinth' }
      )
      if (!classChoice || !BEAM_LEVEL_REGISTRY.some(l => l.id === classChoice)) return
      const beamDefaults = { ...(defaults.BEAM ?? {}) }
      beamDefaults[classChoice] = spec.id
      setProjectSettings({ bbsDefaults: { ...defaults, BEAM: beamDefaults } })
      return
    }
    setProjectSettings({ bbsDefaults: { ...defaults, [spec.elementType]: spec.id } })
  }
  const setBeamClassDefault = (classId, specId) => {
    const beamDefaults = { ...(defaults.BEAM ?? {}) }
    // "None" is the person's choice and stays (D-604): never-set slots alone take the company design on open.
    beamDefaults[classId] = specId || CHOSEN_NONE
    setProjectSettings({ bbsDefaults: { ...defaults, BEAM: beamDefaults } })
  }

  const createSpec = () => {
    const id = `${newType}_${Date.now().toString(36)}`
    const base = { id, label: `New ${newType.toLowerCase()} spec`, elementType: newType }
    let spec
    if (newType === 'COLUMN') {
      spec = { ...base, longitudinalBarCount: 4, longitudinalBarDiaMm: 12,
        stirrupBarDiaMm: 8, stirrupSpacingIn: 6 }
    } else if (newType === 'BEAM') {
      spec = { ...base, topBars: { count: 2, diaMm: 12 }, bottomBars: { count: 2, diaMm: 12 },
        stirrupBarDiaMm: 8, stirrupSpacingIn: 6 }
    } else if (newType === 'FOOTING') {
      spec = { ...base, xBars: { count: 6, diaMm: 12 }, yBars: { count: 6, diaMm: 12 } }
    } else {
      spec = { ...base, mainBarDiaMm: 10, mainBarSpacingIn: 6,
        distBarDiaMm: 8, distBarSpacingIn: 8, twoWay: false }
    }
    updateSpecMap({ ...specMap, [id]: spec })
    setSelectedId(id)
    setCreating(false)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bar Bending Schedule — Reinforcement Specs"
      width={520}
      footer={<Button variant="ghost" onClick={onClose}>Close</Button>}
    >
      <div style={sectionHead}>Presets</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
        {Object.values(REINFORCEMENT_SPEC_PRESETS).map(p => (
          <Button
            key={p.id}
            variant="secondary"
            size="sm"
            disabled={!!specMap[p.id]}
            onClick={() => applyPreset(p)}
          >
            + {p.id}
          </Button>
        ))}
        <Button variant="primary" size="sm" onClick={applyAllPresets}>Apply all</Button>
      </div>

      <div style={divider} />

      <div style={sectionHead}>Specs ({specs.length})</div>
      {specs.length === 0 && (
        <div
          style={{
            fontSize: 'var(--text-xs)',
            color: 'var(--color-text-muted)',
            marginBottom: 'var(--space-2)',
          }}
        >
          No specs yet. Apply a preset above or create a new one below.
        </div>
      )}
      {specs.map(s => {
        const isDefault = s.elementType === 'BEAM'
          ? Object.values(defaults.BEAM ?? {}).includes(s.id)
          : defaults[s.elementType] === s.id
        const isSelected = selectedId === s.id
        const cardStyle = isSelected
          ? { ...card, borderColor: 'var(--color-primary)' }
          : card
        return (
          <div key={s.id} style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div
                style={{ cursor: 'pointer', flex: 1 }}
                onClick={() => setSelectedId(isSelected ? null : s.id)}
              >
                <span style={{ fontWeight: 'var(--weight-semibold)', fontSize: 'var(--text-sm)', color: 'var(--color-text)' }}>
                  {s.label}
                </span>
                <span
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-text-muted)',
                    marginLeft: 'var(--space-2)',
                  }}
                >
                  {s.elementType}
                </span>
                {isDefault && <span style={defaultPill}>DEFAULT</span>}
              </div>
              <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
                {!isDefault && (
                  <Button variant="secondary" size="sm" onClick={() => setAsDefault(s)}>
                    Set default
                  </Button>
                )}
                <Button variant="danger" size="sm" onClick={() => removeSpec(s.id)}>
                  ✕
                </Button>
              </div>
            </div>
            {isSelected && (
              <div style={{ marginTop: 'var(--space-2)' }}>
                <SpecEditor spec={s} onChange={updateSelected} />
              </div>
            )}
          </div>
        )
      })}

      <div style={divider} />

      <div style={sectionHead}>Add new spec</div>
      {!creating ? (
        <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
          + Add new spec
        </Button>
      ) : (
        <div style={card}>
          <SelectField label="Element type" value={newType}
            onChange={setNewType} options={ELEMENT_TYPES} />
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <Button variant="primary" size="sm" onClick={createSpec}>Create</Button>
            <Button variant="ghost" size="sm" onClick={() => setCreating(false)}>Cancel</Button>
          </div>
        </div>
      )}

      <div style={divider} />

      {/* Procurement stock length inherits the applied settings unless explicitly overridden. */}
      <p>Blank cover, lap and development fields inherit the drawing’s saved defaults or IS-code parameters. Clear a field to remove its override.</p>
      <div style={sectionHead}>Procurement</div>
      <div style={fieldRow}>
        <span style={lbl} title="Standard bar length used for byDiameter procurement piece counts in the BOQ.">
          Standard bar length
        </span>
        <select
          style={selectStyle}
          value={defaults.standardBarLengthM ?? ''}
          onKeyDown={e => e.stopPropagation()}
          onChange={e => setProjectSettings({
            bbsDefaults: { ...defaults, standardBarLengthM: e.target.value === '' ? null : Number(e.target.value) },
          })}
        >
          <option value="">Inherited ({effectiveStockBarLength({ projectSettings: { ...projectSettings, bbsDefaults: {} } })} m)</option>
          <option value={12}>12 m</option>
          <option value={9}>9 m</option>
          <option value={6}>6 m</option>
        </select>
      </div>

      {/* Allowance convention — IS 2502 strict vs site-practice flat
          allowances. Drives cutting-length bend/hook/lap/anchorage math. */}
      <div style={fieldRow}>
        <span style={lbl} title="Bend deductions, hook allowances, lap and anchorage convention used in cutting-length math.">
          Allowance convention
        </span>
        <select
          style={selectStyle}
          value={allowanceMode}
          onKeyDown={e => e.stopPropagation()}
          onChange={e => setBbsAllowanceMode(e.target.value)}
        >
          <option value="IS_STRICT">IS 2502 strict (diameter-based hooks and anchorage)</option>
          <option value="SITE_PRACTICE">Site practice (flat hook and anchorage allowances)</option>
        </select>
      </div>
      <div
        style={{
          fontSize: 'var(--text-xs)',
          color: 'var(--color-text-muted)',
          marginBottom: 'var(--space-2)',
        }}
      >
        Company lap settings apply in either mode. Explicit spec overrides take precedence.
      </div>

      {companyDesigns && (
        <>
          <div style={sectionHead}>Company standard designs</div>
          <div
            style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--space-2)',
            }}
          >
            {designChanges.length === 0
              ? 'The project defaults already use the company standard designs.'
              : 'These project defaults differ from the company standard designs. The bar schedule replaces them later.'}
          </div>
          {designChanges.map(c => (
            <div key={c.slot} style={{ ...fieldRow, fontSize: 'var(--text-xs)' }}>
              <span style={{ ...lbl, minWidth: 120, fontSize: 'var(--text-xs)' }}>{c.label}</span>
              <span>{c.from ? c.from.label : 'None'} → {c.to.label}</span>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            disabled={designChanges.length === 0}
            onClick={applyCompanyDesigns}
          >
            Apply company standard designs
          </Button>
          <div style={divider} />
        </>
      )}

      <div style={sectionHead}>Project defaults</div>
      <div
        style={{
          fontSize: 'var(--text-xs)',
          color: 'var(--color-text-muted)',
          marginBottom: 'var(--space-2)',
        }}
      >
        Entities without a specific reinforcementSpecId fall back to these
        defaults. Entities without spec AND without default fall back to the
        kg/m³ estimate.
      </div>
      {ELEMENT_TYPES.map(et => {
        if (et === 'BEAM') {
          // Per-class defaults — one row per beam class (plinth / lintel / roof).
          // No global beam fallback: unset class → ESTIMATE for beams of that class.
          const beamDefaults = defaults.BEAM ?? {}
          const beamSpecs = Object.values(specMap).filter(sp => sp.elementType === 'BEAM')
          return (
            <div key={et}>
              <div style={{ ...fieldRow, marginBottom: 2 }}>
                <span style={lbl}>BEAM (per class)</span>
              </div>
              {BEAM_LEVEL_REGISTRY.map(lvl => (
                <div key={lvl.id} style={{ ...fieldRow, paddingLeft: 'var(--space-3)' }}>
                  <span style={{ ...lbl, minWidth: 120, fontSize: 'var(--text-xs)' }}>
                    {lvl.label}
                  </span>
                  <select
                    style={{ ...selectStyle, fontSize: 'var(--text-sm)' }}
                    value={beamDefaults[lvl.id] || ''}
                    onKeyDown={e => e.stopPropagation()}
                    onChange={e => setBeamClassDefault(lvl.id, e.target.value || null)}
                  >
                    <option value="">— (use kg/m³ estimate) —</option>
                    {beamSpecs.map(sp => <option key={sp.id} value={sp.id}>{sp.label}</option>)}
                  </select>
                </div>
              ))}
            </div>
          )
        }
        return (
          <div key={et} style={fieldRow}>
            <span style={lbl}>{et}</span>
            <span
              style={{
                fontSize: 'var(--text-sm)',
                color: defaults[et] ? 'var(--color-success)' : 'var(--color-text-muted)',
              }}
            >
              {defaults[et] ? specMap[defaults[et]]?.label ?? defaults[et] : '— (use kg/m³ estimate)'}
            </span>
          </div>
        )
      })}
    </Modal>
  )
}
