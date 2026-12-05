// Tasks — gathered from across Homebase, plus tasks people add themselves.
//
// Auto tasks are worked out from live data every time (a lead waiting for a
// call back, an auction ending today, an invoice to send). Checking one off
// saves a row in `tasks` with its `source_key`, so it stays checked.
// Manual tasks live in the same `tasks` table.
import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import logger from './logger'

const DAY = 86_400_000
const ACTIVE = ['New Lead', 'Contacted', 'In Talks', 'Consult Scheduled', 'Consult Completed', 'Estimate Sent', 'Project Accepted', 'Project Scheduled']

export function ymd(d) {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
function startOfDay(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
function parseDay(s) { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
const daysAgo = (ts) => Math.floor((Date.now() - new Date(ts).getTime()) / DAY)
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || n
const fmtTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(':00', '')
const money = (n) => n >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`

// Which bucket a due date falls in.
export function groupFor(due) {
  if (!due) return 'later'
  const today = startOfDay()
  const d = startOfDay(parseDay(due))
  const endOfWeek = new Date(today); endOfWeek.setDate(today.getDate() + (7 - today.getDay()) % 7)
  if (d < today) return 'late'
  if (+d === +today) return 'today'
  if (d <= endOfWeek) return 'week'
  return 'later'
}

export function dueLabel(due, time) {
  if (!due) return 'Anytime'
  const today = startOfDay()
  const d = startOfDay(parseDay(due))
  const diff = Math.round((today - d) / DAY)
  if (diff > 0) return diff === 1 ? '1 day late' : `${diff} days late`
  if (diff === 0) return time || 'Today'
  if (diff === -1) return 'Tomorrow'
  if (diff > -7) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

// ── Work out auto tasks from live data ─────────────────────────
export function buildAutoTasks({ leads = [], events = [], lots = [] }) {
  const out = []
  const today = ymd(new Date())

  for (const l of leads) {
    if (!ACTIVE.includes(l.status)) continue
    const touched = l.updated_at || l.created_at
    const quiet = touched ? daysAgo(touched) : 0

    if (l.status === 'New Lead') {
      const age = daysAgo(l.created_at || Date.now())
      out.push({
        key: `lead-call:${l.id}`, title: `Call ${l.name} back`,
        why: `New lead${l.lead_source ? ` from ${l.lead_source}` : ''}${age >= 1 ? `, ${age} day${age === 1 ? '' : 's'} waiting` : ''}`,
        from: 'Pipeline', kind: 'Leads', link: `/pipeline?lead=${l.id}`,
        due: ymd(new Date(new Date(l.created_at || Date.now()).getTime() + DAY)), leadId: l.id, phone: l.phone,
      })
    } else if (l.status === 'Consult Completed' && quiet >= 2) {
      out.push({
        key: `lead-bid:${l.id}:${ymd(touched)}`, title: `Send the ${l.name} bid`,
        why: `Consult was ${quiet} days ago`, from: 'Pipeline', kind: 'Leads', link: `/pipeline?lead=${l.id}`,
        due: ymd(new Date(new Date(touched).getTime() + 2 * DAY)), leadId: l.id,
      })
    } else if (['Contacted', 'In Talks', 'Estimate Sent'].includes(l.status) && quiet >= 7) {
      out.push({
        key: `lead-follow:${l.id}:${ymd(touched)}`, title: `Follow up with ${l.name}`,
        why: l.status === 'Estimate Sent' ? `Estimate sent ${quiet} days ago, no answer yet` : `No reply in ${quiet} days`,
        from: 'Pipeline', kind: 'Leads', link: `/pipeline?lead=${l.id}`,
        due: ymd(new Date(new Date(touched).getTime() + 7 * DAY)), leadId: l.id,
      })
    }

    if (l.status === 'Project Scheduled' && l.project_end) {
      out.push({
        key: `proj-invoice:${l.id}:${l.project_end}`, title: `Send the ${l.name} invoice`,
        why: `Job finishes ${parseDay(l.project_end).toLocaleDateString([], { weekday: 'long' })}`,
        from: 'Projects', kind: 'Money', link: `/projects?project=${l.id}`, due: l.project_end, leadId: l.id,
      })
    }
  }

  for (const lot of lots) {
    if (!lot.ends_at || (lot.status && lot.status !== 'live')) continue
    const ends = new Date(lot.ends_at)
    if (ends < new Date()) continue
    const pct = lot.estimate ? Math.round((lot.current_bid / lot.estimate) * 100) : null
    out.push({
      key: `ctbids-watch:${lot.lot_number || lot.title}:${ymd(ends)}`, title: `Watch the ${lot.title} auction`,
      why: `Ends at ${fmtTime(ends)}${lot.current_bid ? `, ${money(lot.current_bid)} so far` : ''}${pct ? ` (${pct}% of estimate)` : ''}`,
      from: 'CTBids', kind: 'Auctions', link: '/ctbids', due: ymd(ends), time: fmtTime(ends),
    })
  }

  for (const e of events) {
    if (!e.event_date || e.event_date < today) continue
    if (e.event_type === 'networking') {
      out.push({
        key: `event:${e.id}`, title: `Go to the ${e.title}`,
        why: [e.address, e.event_time && fmtTime(new Date(`2000-01-01T${e.event_time}`))].filter(Boolean).join(', '),
        from: 'Network', kind: 'Partners', link: '/calendar', due: e.event_date,
      })
    }
  }
  return out
}

// ── Data loading ─────────────────────────────────────────────
export async function fetchTaskData() {
  const today = startOfDay()
  const from = ymd(new Date(today.getTime() - 1 * DAY))
  const to = ymd(new Date(today.getTime() + 21 * DAY))
  const [leadsRes, eventsRes, lotsRes, tasksRes] = await Promise.all([
    supabase.from('leads')
      .select('id, name, phone, status, lead_source, created_at, updated_at, project_start, project_end, assigned_to')
      .in('status', ACTIVE).limit(500),
    supabase.from('calendar_events').select('id, title, event_date, event_time, event_type, address')
      .gte('event_date', from).lte('event_date', to),
    supabase.from('ctbids_live').select('*').order('ends_at', { ascending: true }).limit(20),
    supabase.from('tasks').select('*').order('created_at', { ascending: true }).limit(500),
  ])
  if (leadsRes.error) throw leadsRes.error
  return {
    leads: leadsRes.data || [],
    events: eventsRes.error ? [] : (eventsRes.data || []),
    lots: lotsRes.error ? [] : (lotsRes.data || []),
    saved: tasksRes.error ? [] : (tasksRes.data || []),
    tasksTableMissing: !!tasksRes.error,
  }
}

// Merge auto + saved rows into one list.
export function mergeTasks({ leads, events, lots, saved }) {
  const doneKeys = new Map()
  const manual = []
  for (const r of saved || []) {
    if (r.source_key) doneKeys.set(r.source_key, r)
    else manual.push(r)
  }
  const auto = buildAutoTasks({ leads, events, lots }).map(t => {
    const row = doneKeys.get(t.key)
    return { ...t, id: t.key, auto: true, done: !!row?.done, doneAt: row?.done_at, rowId: row?.id, who: row?.assignee || null }
  })
  const own = manual.map(r => ({
    id: r.id, rowId: r.id, key: null, title: r.title, why: r.notes || (r.created_by_name ? `Added by ${r.created_by_name}` : 'Added by you'),
    from: 'Added by you', kind: null, link: null, due: r.due_date, who: r.assignee || null,
    done: !!r.done, doneAt: r.done_at, auto: false,
  }))
  return [...auto, ...own].map(t => ({ ...t, grp: groupFor(t.due) }))
}

// Save a check-off (or un-check).
export async function setTaskDone(task, done, organizationId) {
  const patch = { done, done_at: done ? new Date().toISOString() : null }
  if (task.rowId) {
    const { error } = await supabase.from('tasks').update(patch).eq('id', task.rowId)
    if (error) throw error
    return task.rowId
  }
  const { data, error } = await supabase.from('tasks').insert({
    ...patch, title: task.title, source_key: task.key, due_date: task.due || null, organization_id: organizationId,
  }).select().single()
  if (error) throw error
  return data?.id
}

export async function addTask({ title, assignee, due_date, organizationId, createdByName }) {
  const { data, error } = await supabase.from('tasks').insert({
    title, assignee: assignee || null, due_date: due_date || null, done: false,
    organization_id: organizationId, created_by_name: createdByName || null,
  }).select().single()
  if (error) throw error
  return data
}

// Sidebar badge: overdue + due today, not done.
let cache = { at: 0, n: null }
export function useTaskCount() {
  const [n, setN] = useState(cache.n)
  const load = useCallback(async () => {
    if (Date.now() - cache.at < 30_000 && cache.n != null) { setN(cache.n); return }
    try {
      const d = await fetchTaskData()
      const all = mergeTasks(d)
      cache = { at: Date.now(), n: all.filter(t => !t.done && (t.grp === 'late' || t.grp === 'today')).length || null }
      setN(cache.n)
    } catch (e) { logger.warn('task count failed', e) }
  }, [])
  useEffect(() => {
    load()
    const h = () => { cache.at = 0; load() }
    window.addEventListener('hb:tasks-changed', h)
    return () => window.removeEventListener('hb:tasks-changed', h)
  }, [load])
  return n
}

export function notifyTasksChanged() { window.dispatchEvent(new Event('hb:tasks-changed')) }
