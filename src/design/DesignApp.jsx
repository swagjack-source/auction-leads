import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import HomebaseLogic from './HomebaseLogic'
import { renderDesign } from './HomebaseView'
import { fetchLive } from './liveData'
import { setTaskDone, addTask, notifyTasksChanged } from '../lib/tasks'
import logger from '../lib/logger'
import Overlays from './Overlays'
import './design.css'

// ── helpers the generated markup uses ─────────────────────────────
// "a: b; c-d: e" → { a: 'b', cD: 'e' } (cached)
const cache = new Map()
function css(str) {
  if (!str) return undefined
  let o = cache.get(str)
  if (o) return o
  o = {}
  for (const decl of String(str).split(';')) {
    const i = decl.indexOf(':')
    if (i < 0) continue
    const k = decl.slice(0, i).trim()
    const val = decl.slice(i + 1).trim()
    if (!k || val === '' || val === 'undefined' || val === 'null') continue
    o[k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = val
  }
  if (cache.size > 5000) cache.clear()
  cache.set(str, o)
  return o
}
const attr = (x) => (x === false || x == null ? undefined : x === true ? 'true' : x)
const n = (x) => (x == null || x === false ? '' : x)

// ── URL ⇄ design page ─────────────────────────────────────────────
const PAGES = ['admin', 'today', 'tasks', 'inbox', 'pipeline', 'network', 'contacts', 'scorer', 'projects', 'calendar', 'schedule',
  'ctbids', 'supplies', 'employees', 'training', 'library', 'templates', 'reviews', 'report', 'saved', 'settings']
const pageFromPath = (p) => {
  const seg = (p || '/').split('/')[1] || 'today'
  return PAGES.includes(seg) ? seg : 'today'
}
const pathFor = (page) => (page === 'today' ? '/' : `/${page}`)

export default function DesignApp({ user, organizationId, sample = false, initialState }) {
  const [, force] = useReducer(x => x + 1, 0)
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [overlay, setOverlay] = useState(null)
  const ref = useRef(null)
  const dataRef = useRef(null)
  dataRef.current = data

  const load = useCallback(async () => {
    if (sample) return
    try {
      const d = await fetchLive({ user })
      setData(d)
      setLoadError(null)
      const inst = ref.current
      if (inst) {
        const extra = {}
        // brand-new franchise: open first-login setup once
        let seen = true
        try { seen = !organizationId || localStorage.getItem(`hb-setup-done:${organizationId}`) === '1' } catch { /* ignore */ }
        if (!seen && d.empty.pipeline && d.empty.projects && !inst._obShown) { extra.obOn = true; extra.obStep = 0; inst._obShown = true }
        if (inst.state.page === 'admin' && !d.isAdmin) extra.page = 'today'
        // the Today setup card is only for franchises still setting up
        if (!(d.empty.pipeline && d.empty.projects) || seen) extra.suHide = true
        inst.state = { ...inst.state, tkDone: d.tkDone, ...extra }; force()
      }
    } catch (e) {
      logger.error('Homebase live data failed to load', e)
      setLoadError(e?.message || 'Could not load your data.')
    }
  }, [sample, user, organizationId])

  // Persist side effects of design state changes (tasks checked off, etc.)
  const onChange = useCallback((prev, next) => {
    if (next.page === 'admin' && dataRef.current && !dataRef.current.isAdmin) { ref.current.state = { ...ref.current.state, page: 'today' }; return }
    // first-login setup: remember when it's finished or closed
    if (prev.obOn && !next.obOn && organizationId) {
      try { localStorage.setItem(`hb-setup-done:${organizationId}`, '1') } catch { /* ignore */ }
    }
    if (prev.easy !== next.easy || prev.theme !== next.theme || prev.sbCollapsed !== next.sbCollapsed || prev.navClosed !== next.navClosed) {
      try { localStorage.setItem('hb-view', JSON.stringify({ easy: next.easy, theme: next.theme, sbCollapsed: next.sbCollapsed, navClosed: next.navClosed })) } catch { /* ignore */ }
    }
    if (next.page !== prev.page && pageFromPath(location.pathname) !== next.page) {
      history.pushState({}, '', pathFor(next.page))
    }
    const d = dataRef.current
    if (!d || prev.tkDone === next.tkDone) return
    const before = prev.tkDone || {}, after = next.tkDone || {}
    const ids = new Set([...Object.keys(before), ...Object.keys(after)])
    ids.forEach(id => {
      if (!!before[id] === !!after[id]) return
      const item = d.TK.find(t => t.id === id)
      if (!item?._task) return
      setTaskDone(item._task, !!after[id], organizationId)
        .then(() => { notifyTasksChanged(); load() })
        .catch(e => logger.error('Saving task failed', e))
    })
  }, [organizationId, load])

  const addTaskFromInput = useCallback(async () => {
      const input = document.querySelector('input[aria-label="New task"]')
      const title = (input?.value || '').trim()
      if (!title) { input?.focus(); return }
      try {
        await addTask({ title, due_date: new Date().toISOString().slice(0, 10), organizationId, assignee: dataRef.current?.userName, createdByName: dataRef.current?.userName })
        if (input) input.value = ''
        notifyTasksChanged()
        load()
      } catch (e) { logger.error('Adding task failed', e) }
  }, [organizationId, load])

  const onAction = useCallback((name, arg) => {
    if (name === 'primary') {
      if (arg === 'pipeline') { setOverlay({ kind: 'newLead' }); return true }
      if (arg === 'contacts') { setOverlay({ kind: 'contact', row: null }); return true }
      if (arg === 'tasks') { document.querySelector('input[aria-label="New task"]')?.focus(); return true }
      return false
    }
    if (name === 'editLead') {
      const l = dataRef.current?.leadsAll.find(x => x.id === arg)
      if (l) setOverlay({ kind: 'editLead', row: l._row })
      return true
    }
    if (name === 'addTask') { addTaskFromInput(); return true }
    if (name === 'emptyPrimary' || name === 'emptySecondary') {
      const inst = ref.current
      const primary = name === 'emptyPrimary'
      if (arg === 'pipeline') { if (primary) setOverlay({ kind: 'newLead' }); else window.location.href = '/classic/pipeline'; return true }
      if (arg === 'contacts') { setOverlay({ kind: 'contact', row: null }); return true }
      if (arg === 'tasks') { document.querySelector('input[aria-label="New task"]')?.focus(); return true }
      if (arg === 'projects' && primary) { inst.setState({ page: 'scorer' }); return true }
      if (arg === 'network') { inst.setState(primary ? { nkAdd: true } : { page: 'calendar', calAdd: true }); return true }
      if (arg === 'calendar' && primary) { inst.setState({ calAdd: true }); return true }
      return true
    }
    return false
  }, [addTaskFromInput])


  if (!ref.current) {
    const inst = new HomebaseLogic({})
    let saved = {}
    try { saved = JSON.parse(localStorage.getItem('hb-view') || '{}') } catch { /* ignore */ }
    Object.assign(inst.state, { page: pageFromPath(location.pathname) },
      saved.easy != null ? { easy: !!saved.easy } : {}, saved.theme ? { theme: saved.theme } : {},
      saved.sbCollapsed != null ? { sbCollapsed: !!saved.sbCollapsed } : {}, saved.navClosed ? { navClosed: saved.navClosed } : {},
      initialState || {})
    const base = inst.setState.bind(inst)
    inst.setState = (patch) => {
      const prev = inst.state
      base(patch)
      inst._afterChange?.(prev, inst.state)
    }
    inst._onChange = force
    ref.current = inst
  }
  const inst = ref.current
  inst._afterChange = onChange
  inst.props = { data: sample ? null : data, onAction: sample ? null : onAction }

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const h = () => load()
    window.addEventListener('hb:tasks-changed', h)
    const pop = () => { inst.state = { ...inst.state, page: pageFromPath(location.pathname) }; force() }
    window.addEventListener('popstate', pop)
    return () => { window.removeEventListener('hb:tasks-changed', h); window.removeEventListener('popstate', pop) }
  }, [load, inst])

  // ⌘K / Ctrl+K opens search anywhere; Esc closes; Enter opens the top result
  useEffect(() => {
    const h = (e) => {
      const st = inst.state
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inst.setState({ srch: true }); return }
      if (!st.srch) return
      if (e.key === 'Escape') { e.preventDefault(); inst.setState({ srch: false, srchQ: '' }) }
      if (e.key === 'Enter') { e.preventDefault(); inst.renderVals().sr.groups?.[0]?.items?.[0]?.go() }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [inst])
  // focus the search box when it opens
  useEffect(() => { if (inst.state.srch) document.querySelector('input[aria-label="Search Homebase"]')?.focus() })

  // Enter in the "New task" box adds it
  useEffect(() => {
    const h = (e) => { if (e.key === 'Enter' && e.target?.matches?.('input[aria-label="New task"]')) { e.preventDefault(); addTaskFromInput() } }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [addTaskFromInput])

  // Theme attribute for anything outside the design (modals, toasts)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', inst.state.theme || (inst.state.easy ? 'light' : 'dark'))
  })

  let v
  try {
    v = inst.renderVals()
  } catch (e) {
    // A data shape the design didn't expect: show the design with its own
    // sample content rather than a blank screen, and report it.
    logger.error('Design render failed with live data', e)
    inst.props = { data: null, onAction: null }
    v = inst.renderVals()
  }
  return (
    <>
      {renderDesign(v, css, attr, n)}
      <Overlays overlay={overlay} setOverlay={setOverlay} organizationId={organizationId} onSaved={load} />
      {loadError && (
        <div role="alert" style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 400, padding: '12px 16px', borderRadius: 12,
          background: '#3a1d1a', color: '#F7F3EC', fontSize: 14, display: 'flex', gap: 12, alignItems: 'center' }}>
          {loadError}
          <button onClick={load} style={{ height: 32, padding: '0 14px', borderRadius: 9999, border: 'none', background: '#F7F3EC', color: '#0F0D0A', fontWeight: 600, cursor: 'pointer' }}>Try again</button>
        </div>
      )}
    </>
  )
}
