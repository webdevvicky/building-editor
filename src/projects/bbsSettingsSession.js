import { validateEditorConfig } from '../specs/effectiveBbsSettings.js'
import { withMissingCompanyDesigns } from '../specs/companyBarDesigns.js'

/**
 * Fetch after canonical reopen; a network response never replaces saved design inputs. Returns whether it loaded and
 * whether it gave the drawing company designs (then the write pipeline projects every element once).
 */
export async function loadBbsSettings(store, conn, { initial = false } = {}) {
  store.setState({ bbsSettingsRequired: true, bbsSettingsStatus: 'loading', bbsSettingsError: null, bbsSettingsPending: null })
  if (initial) store.getState().setProjectSettings({ bbsSettings: null })
  try {
    const response = await fetch(`${conn.erpUrl.replace(/\/$/, '')}/api/v1/building-structure/buildings/${conn.buildingId}/editor-config`, {
      headers: { Authorization: `Bearer ${await conn.getToken()}` },
    })
    if (!response.ok) throw new Error(`Could not load company bar settings (${response.status}).`)
    const envelope = await response.json()
    const latest = validateEditorConfig(envelope.data ?? envelope, { requireDesigns: true })
    const saved = store.getState().projectSettings.bbsSettings
    if (saved?.source === 'ERP') validateEditorConfig(saved)
    if (initial) store.getState().setProjectSettings({ bbsSettings: latest })
    // Company standard bar designs apply by themselves on every open (D-604): each slot whose default resolves to no
    // spec takes the company's current design, before and whatever the settings review below decides. A default the
    // drawing has is never replaced (only the BBS panel's explicit apply does). The elements whose bars changed are
    // projected once the write pipeline starts (`designsFilled`, passed to `beginWritePipeline`).
    const filled = withMissingCompanyDesigns(store.getState().projectSettings, latest.barDesigns)
    if (filled) store.getState().setProjectSettings(filled)
    // A reopened drawing with no saved ERP snapshot adopts only by explicit review; until
    // then no bar calculation (so no sync start) may run.
    const adopting = !initial && saved?.source !== 'ERP'
    store.setState({
      bbsSettingsStatus: adopting ? 'review' : 'ready',
      bbsSettingsPending: !initial && (adopting || saved?.settingsVersion !== latest.settingsVersion) ? latest : null,
    })
    return { ok: true, designsFilled: filled !== null }
  } catch (error) {
    store.setState({ bbsSettingsStatus: 'error', bbsSettingsError: error instanceof Error ? error.message : 'Could not load company bar settings.' })
    return { ok: false, designsFilled: false }
  }
}

let _deferredStart = null

/** Park the write-pipeline start until the initial settings review is applied. */
export function deferWritePipeline(start) { _deferredStart = start }
export function resetDeferredWritePipeline() { _deferredStart = null }

/**
 * The explicit review/apply action is the only writer of new settings on an existing drawing.
 * When the review gated startup, applying also starts the write pipeline and re-projects
 * the bars; the workspace opens only once that succeeded.
 */
export async function applyPendingBbsSettings(store) {
  const pending = store.getState().bbsSettingsPending
  if (!pending) return true
  const start = _deferredStart
  store.getState().setProjectSettings({ bbsSettings: pending })
  store.setState({ bbsSettingsPending: null })
  if (!start) {
    store.setState({ bbsSettingsStatus: 'ready' })
    return true
  }
  store.setState({ bbsSettingsStatus: 'loading' })
  try {
    await start(true)
    _deferredStart = null
    store.setState({ bbsSettingsStatus: 'ready' })
    return true
  } catch (error) {
    store.setState({ bbsSettingsStatus: 'error', bbsSettingsError: error instanceof Error ? error.message : 'Could not start sync.' })
    return false
  }
}
