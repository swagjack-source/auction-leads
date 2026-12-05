import { useMemo, useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSupabaseQuery } from '../lib/useSupabaseQuery'
import { fetchTaskData, mergeTasks, setTaskDone, addTask, dueLabel, notifyTasksChanged } from '../lib/tasks'
import { useTeam } from '../lib/TeamContext'
import { useAuth } from '../lib/AuthContext'
import logger from '../lib/logger'
import Shape from '../components/ui/Shape'
import { Page, Card, Segmented, Toast, Stat, Empty, ErrorNote } from '../components/ui/kit'

const GROUPS = [
  { id: 'late', label: 'Overdue', dot: 'var(--danger)' },
  { id: 'today', label: 'Today', dot: 'var(--text-1)' },
  { id: 'week', label: 'This week', dot: 'var(--text-2)' },
  { id: 'later', label: 'Later', dot: 'var(--border-strong)' },
]

const initials = (n) => (n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('')

export default function Tasks() {
  const navigate = useNavigate()
  const { members } = useTeam()
  const { user, organizationId } = useAuth()
  const { data, loading, error, refetch, mutate } = useSupabaseQuery(fetchTaskData, [], { errorMessage: 'Could not load tasks.' })
  const [who, setWho] = useState('Everyone')
  const [src, setSrc] = useState('All')
  const [draft, setDraft] = useState('')
  const [draftWho, setDraftWho] = useState('')
  const [toast, setToast] = useState(null)
  const [saveErr, setSaveErr] = useState(null)
  const inputRef = useRef(null)
  const dataRef = useRef(null)
  dataRef.current = data

  const myName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || ''

  useEffect(() => {
    const h = () => inputRef.current?.focus()
    window.addEventListener('hb:new-task', h)
    return () => window.removeEventListener('hb:new-task', h)
  }, [])

  const memberById = useMemo(() => Object.fromEntries((members || []).map(m => [m.id, m.name])), [members])

  const all = useMemo(() => {
    if (!data) return []
    const leadWho = Object.fromEntries((data.leads || []).map(l => [l.id, memberById[l.assigned_to] || null]))
    return mergeTasks(data).map(t => ({ ...t, who: t.who || (t.leadId ? leadWho[t.leadId] : null) }))
  }, [data, memberById])

  const people = useMemo(() => {
    const names = new Set((members || []).map(m => m.name))
    all.forEach(t => t.who && names.add(t.who))
    return ['Everyone', ...[...names].slice(0, 5)]
  }, [members, all])

  const visible = all.filter(t =>
    (who === 'Everyone' || t.who === who) &&
    (src === 'All' || (src === 'Homebase' ? t.auto : !t.auto)))

  const open = visible.filter(t => !t.done)
  const todayIso = new Date().toISOString().slice(0, 10)
  const doneToday = visible.filter(t => t.done && t.doneAt?.slice(0, 10) === todayIso).length
  const count = (g) => open.filter(t => t.grp === g).length

  async function toggleDone(t) {
    const next = !t.done
    // optimistic
    mutate(prev => ({
      ...prev,
      saved: t.rowId
        ? prev.saved.map(r => r.id === t.rowId ? { ...r, done: next, done_at: next ? new Date().toISOString() : null } : r)
        : [...prev.saved, { id: `tmp-${t.key}`, source_key: t.key, done: next, done_at: new Date().toISOString() }],
    }))
    try {
      setSaveErr(null)
      await setTaskDone(t, next, organizationId)
      notifyTasksChanged()
      if (next) setToast({ text: `Checked off “${t.title}”`, undo: () => {
        const row = (dataRef.current?.saved || []).find(r => t.key ? r.source_key === t.key : r.id === t.rowId)
        toggleDone({ ...t, done: true, rowId: row && !String(row.id).startsWith('tmp-') ? row.id : t.rowId })
      } })
      refetch()
    } catch (e) {
      logger.error('task toggle failed', e)
      setSaveErr(data?.tasksTableMissing ? 'Tasks can’t be saved yet — the tasks table hasn’t been added to the database.' : 'Couldn’t save that. Try again.')
      refetch()
    }
  }

  async function submit(e) {
    e.preventDefault()
    const title = draft.trim()
    if (!title) return
    try {
      setSaveErr(null)
      const row = await addTask({ title, assignee: draftWho || myName, due_date: todayIso, organizationId, createdByName: myName })
      mutate(prev => ({ ...prev, saved: [...prev.saved, row] }))
      setDraft('')
      notifyTasksChanged()
    } catch (err) {
      logger.error('add task failed', err)
      setSaveErr(data?.tasksTableMissing ? 'Tasks can’t be saved yet — the tasks table hasn’t been added to the database.' : 'Couldn’t add that task. Try again.')
    }
  }

  return (
    <Page>
      {error && <ErrorNote onRetry={refetch}>{error}</ErrorNote>}
      {saveErr && <ErrorNote>{saveErr}</ErrorNote>}

      <div className="hb-kpis" style={{ paddingBottom: 24, borderBottom: '1px solid var(--border)' }}>
        <Stat label="Overdue" value={loading ? '–' : count('late')} note="Do these first" tone={count('late') ? 'var(--danger)' : undefined} />
        <Stat label="Due today" value={loading ? '–' : count('today')} note="Across the whole team" />
        <Stat label="This week" value={loading ? '–' : count('week')} note="Through Sunday" />
        <Stat label="Done" value={loading ? '–' : doneToday} note="Checked off today" />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <Segmented options={people} value={who} onChange={setWho} label="Who" />
        <Segmented options={[['All', 'All tasks'], ['Homebase', 'From Homebase'], ['Mine', 'Added by you']]} value={src} onChange={setSrc} label="Source" />
      </div>

      <form onSubmit={submit} style={{ display: 'flex', alignItems: 'center', gap: 12, height: 56, padding: '0 8px 0 24px', borderRadius: 16,
        border: '1px solid var(--border-strong)', background: 'transparent' }}>
        <span aria-hidden="true" style={{ color: 'var(--text-2)', fontSize: 20 }}>+</span>
        <input ref={inputRef} id="task-add-input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add a task, like “Order more boxes”"
          aria-label="New task" style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent', color: 'var(--text-1)', fontSize: 16, font: 'inherit' }} />
        <select className="hb-hide-sm" value={draftWho} onChange={e => setDraftWho(e.target.value)} aria-label="Assign to"
          style={{ border: 'none', background: 'transparent', color: 'var(--text-2)', fontSize: 14, font: 'inherit', cursor: 'pointer' }}>
          <option value="">For {myName ? myName.split(' ')[0] : 'me'} · Today</option>
          {(members || []).map(m => <option key={m.id} value={m.name}>For {m.name} · Today</option>)}
        </select>
        <button type="submit" disabled={!draft.trim()} style={{ height: 40, padding: '0 16px', borderRadius: 9999, border: 'none', fontWeight: 600, fontSize: 14,
          background: 'var(--primary)', color: 'var(--on-primary)', opacity: draft.trim() ? 1 : 0.5, cursor: draft.trim() ? 'pointer' : 'default' }}>Add</button>
      </form>

      {loading && <Card><div style={{ padding: 24, color: 'var(--text-2)' }}>Loading tasks…</div></Card>}

      {!loading && !open.length && <Empty title="All clear" sub="Nothing needs you right now. New tasks show up here as leads, jobs and auctions move." />}

      {!loading && GROUPS.map(g => {
        const rows = open.filter(t => t.grp === g.id)
        if (!rows.length) return null
        return (
          <Card key={g.id} pad={0}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 24px' }}>
              <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 9999, background: g.dot }} />
              <h2 style={{ margin: 0, fontSize: 17, lineHeight: '22px', fontWeight: 600, letterSpacing: '-0.02em' }}>{g.label}</h2>
              <span style={{ fontSize: 12, padding: '0 6px', borderRadius: 6, background: 'var(--s3)', color: 'var(--text-2)' }}>{rows.length}</span>
            </div>
            {rows.map(t => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 16, minHeight: 64, padding: '8px 24px', borderTop: '1px solid var(--border)' }}>
                <button onClick={() => toggleDone(t)} aria-label={`Mark “${t.title}” done`}
                  style={{ width: 28, height: 28, flex: 'none', borderRadius: 9999, border: '1.5px solid var(--border-strong)', background: 'transparent', cursor: 'pointer' }} />
                {t.kind ? <Shape kind={t.kind} size={24} />
                  : <span aria-hidden="true" style={{ width: 24, display: 'flex', justifyContent: 'center' }}><span style={{ width: 6, height: 6, borderRadius: 9999, background: 'var(--text-2)' }} /></span>}
                <button onClick={() => t.link && navigate(t.link)} disabled={!t.link}
                  style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', border: 'none', background: 'transparent', color: 'inherit', textAlign: 'left', padding: 0, cursor: t.link ? 'pointer' : 'default', font: 'inherit' }}>
                  <span style={{ fontSize: 16, lineHeight: '22px', fontWeight: 600 }}>{t.title}</span>
                  {t.why && <span style={{ fontSize: 14, lineHeight: '20px', color: 'var(--text-2)' }}>{t.why}</span>}
                </button>
                <span className="hb-hide-sm" style={{ height: 32, padding: '0 12px', display: 'inline-flex', alignItems: 'center', borderRadius: 9999, border: '1px solid var(--border)', color: 'var(--text-2)', fontSize: 14, whiteSpace: 'nowrap' }}>
                  {t.auto ? `From ${t.from}` : 'Added by you'}
                </span>
                <span className="hb-hide-sm" title={t.who || 'Unassigned'} style={{ width: 28, height: 28, flex: 'none', borderRadius: 9999, background: 'var(--s3)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, color: t.who ? 'var(--text-1)' : 'var(--text-2)' }}>
                  {t.who ? initials(t.who) : '–'}
                </span>
                <span style={{ width: 96, textAlign: 'right', fontSize: 14, fontWeight: g.id === 'week' || g.id === 'later' ? 400 : 600,
                  color: g.id === 'late' ? 'var(--danger)' : g.id === 'today' ? 'var(--text-1)' : 'var(--text-2)' }}>
                  {dueLabel(t.due, t.time)}
                </span>
              </div>
            ))}
          </Card>
        )
      })}

      {toast && <Toast text={toast.text} onUndo={toast.undo} onClose={() => setToast(null)} />}
    </Page>
  )
}
