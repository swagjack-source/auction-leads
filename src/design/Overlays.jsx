// Real forms opened from the design: creating/editing leads and contacts.
// These reuse the existing, tested forms so saving works exactly as before.
import { supabase } from '../lib/supabase'
import { enrichLeadForModal } from './leadForm'
import LeadModal from '../components/Pipeline/LeadModal'
import NewLeadModal from '../components/Pipeline/NewLeadModal'
import { ContactModal } from '../pages/Contacts'
import ErrorBoundary from '../components/ErrorBoundary'

async function saveLead(updated, organizationId) {
  const { _scoreDetails, ...raw } = updated
  const toSave = {
    ...raw,
    square_footage: raw.square_footage !== '' ? raw.square_footage : null,
    item_quality_score: raw.item_quality_score !== '' ? raw.item_quality_score : null,
    crew_size: raw.crew_size !== '' ? raw.crew_size : null,
  }
  if (!updated.id) {
    const { data, error } = await supabase.from('leads').insert({ ...toSave, organization_id: organizationId }).select().single()
    if (error) throw new Error(error.message)
    return data
  }
  const { error } = await supabase.from('leads').update(toSave).eq('id', updated.id)
  if (error) throw new Error(error.message)
  return { ...updated, ...toSave }
}

async function saveContact(form, organizationId) {
  const payload = {
    name: form.name.trim(), company: form.company || null, category: form.type || null,
    phone: form.phone || null, email: form.email || null, address: form.address || null, notes: form.notes || null,
    organization_id: organizationId,
  }
  const q = form.id ? supabase.from('contacts').update(payload).eq('id', form.id) : supabase.from('contacts').insert(payload)
  const { error } = await q
  if (error) throw new Error(error.message)
}

export default function Overlays({ overlay, setOverlay, organizationId, onSaved }) {
  if (!overlay) return null
  const close = () => setOverlay(null)
  const done = () => { close(); onSaved?.() }
  return (
    <ErrorBoundary inline>
      {overlay.kind === 'newLead' && (
        <NewLeadModal initialStage="New Lead" onClose={close}
          onSave={async (l) => { const r = await saveLead(l, organizationId); onSaved?.(); return r }}
          onCreated={() => done()} />
      )}
      {overlay.kind === 'editLead' && (
        <LeadModal lead={enrichLeadForModal(overlay.row)} isNew={false} onClose={close}
          onSave={async (l) => { await saveLead(l, organizationId); done() }} />
      )}
      {overlay.kind === 'contact' && (
        <ContactModal contact={overlay.row ? { ...overlay.row, type: overlay.row.category } : null} onClose={close}
          onSave={async (f) => { await saveContact(f, organizationId); done() }}
          onSaveAnother={async (f) => { await saveContact(f, organizationId); onSaved?.() }} />
      )}
    </ErrorBoundary>
  )
}
