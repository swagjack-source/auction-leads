// Live data → the shapes the Homebase design expects.
//
// The design file ships with sample data. Everything here replaces a
// sample array in HomebaseLogic.js (see tools/patch_logic.py) with the
// same shape built from Supabase. Anything not returned here keeps the
// design's sample content.
import { supabase } from '../lib/supabase'
import { fetchTaskData, mergeTasks, ymd } from '../lib/tasks'
import { enrichLeadForModal } from './leadForm'

const DAY = 86_400_000
const ACTIVE = ['New Lead', 'Contacted', 'In Talks', 'Consult Scheduled', 'Consult Completed', 'Estimate Sent']
const PROJECT = ['Project Accepted', 'Project Scheduled', 'Won']
const STAGE_MAP = { 'Consult Completed': 'Consult Complete', 'Estimate Sent': 'Consult Complete' }

const parseDay = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
const daysSince = (ts) => Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / DAY))
const k = (n) => n ? `$${(n / 1000).toFixed(1)}k` : '—'
const usd = (n) => n ? `$${Math.round(n).toLocaleString('en-US')}` : '—'
const short = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const dow = (d) => d.toLocaleDateString('en-US', { weekday: 'short' })
const initials = (n) => (n || '').replace(/[^A-Za-z\s]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'
const first = (n) => (n || '').trim().split(/\s+/)[0] || ''
const hm = (t) => {
  if (!t) return ''
  const [h, m] = String(t).split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')}`
}
const typeOf = (jt) => {
  const t = String(jt || '')
  if (t === 'Auction' || t.includes('Estate Sale')) return 'Auction'
  if (t === 'Both') return 'Both'
  return 'Clean Out'
}
const PAGE_OF = (link) => (link || '').split('?')[0].replace(/^\//, '') || 'today'
const PAGE_FIX = { partners: 'network', calendar: 'calendar', projects: 'projects', pipeline: 'pipeline', ctbids: 'ctbids', '': 'tasks' }

const ADMIN_EMAILS = ['jacktully200@gmail.com']
export const isAdminUser = (user) => ADMIN_EMAILS.includes(String(user?.email || '').toLowerCase())

async function fetchAdmin() {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/admin-franchises', { headers: { Authorization: `Bearer ${session?.access_token || ''}` } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Admin data failed (${res.status})`)
  return body.rows || []
}

export async function fetchLive({ user }) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  const sunday = new Date(monday.getTime() + 6 * DAY)

  const [tasks, leadsR, projR, evR, peR, ctR, ptR, tmR, orgR] = await Promise.all([
    fetchTaskData(),
    supabase.from('leads').select('*').in('status', ACTIVE).order('created_at', { ascending: false }).limit(500),
    supabase.from('leads').select('*').in('status', PROJECT).order('updated_at', { ascending: false }).limit(300),
    supabase.from('calendar_events').select('*').gte('event_date', ymd(new Date(monday.getTime() - 28 * DAY))).lte('event_date', ymd(new Date(sunday.getTime() + 56 * DAY))),
    supabase.from('project_events').select('*').gte('event_date', new Date(monday.getTime() - 28 * DAY).toISOString()),
    supabase.from('contacts').select('*').order('name').limit(1000),
    supabase.from('partners').select('*').order('contact_name').limit(500),
    supabase.from('team_members').select('*').order('name'),
    supabase.from('organizations').select('id, name').limit(1),
  ])
  const orgName = orgR?.data?.[0]?.name || ''
  if (leadsR.error) throw leadsR.error

  const leads = leadsR.data || []
  const projRows = projR.error ? [] : (projR.data || [])
  const events = evR.error ? [] : (evR.data || [])
  const pEvents = peR.error ? [] : (peR.data || [])
  const contacts = ctR.error ? [] : (ctR.data || [])
  const partners = ptR.error ? [] : (ptR.data || [])
  const team = tmR.error ? [] : (tmR.data || [])
  const memberName = Object.fromEntries(team.map(m => [m.id, m.name]))
  const userName = user?.user_metadata?.full_name || (user?.email ? user.email.split('@')[0] : '')

  // ── Tasks ────────────────────────────────────────────────
  const leadWho = Object.fromEntries([...leads, ...projRows].map(l => [l.id, memberName[l.assigned_to] || null]))
  const merged = mergeTasks(tasks).map(t => ({ ...t, who: t.who || (t.leadId ? leadWho[t.leadId] : null) }))
  const dueText = (t) => {
    if (!t.due) return 'Anytime'
    const d = parseDay(t.due)
    const diff = Math.round((today - d) / DAY)
    if (diff > 0) return diff === 1 ? '1 day late' : `${diff} days late`
    if (diff === 0) return t.time || 'Today'
    return short(d)
  }
  const TK = merged.map(t => {
    const p = PAGE_OF(t.link)
    return {
      id: t.id, title: t.title, why: t.why || '', from: t.auto ? t.from : 'Added by you',
      page: PAGE_FIX[p] ?? p, q: t.kind || '', who: t.who || userName || 'You',
      due: dueText(t), grp: t.grp, manual: !t.auto, _task: t,
    }
  })
  const tkDone = Object.fromEntries(merged.filter(t => t.done).map(t => [t.id, true]))

  // ── Pipeline ─────────────────────────────────────────────
  const nextFor = Object.fromEntries(merged.filter(t => t.leadId && !t.done).map(t => [t.leadId, t]))
  const leadsAll = leads.map(raw => {
    // same live score + suggested bid the lead form shows
    const l = enrichLeadForModal(raw)
    const nt = nextFor[l.id]
    const value = Number(l.bid_amount || l._scoreDetails?.suggestedBid || l._scoreDetails?.recommendedBid || 0)
    return {
      id: l.id, name: l.name || 'Unnamed', addr: l.address || (l.zip_code ? `ZIP ${l.zip_code}` : 'Address not set'),
      value: value ? k(value) : '—', type: typeOf(l.job_type), score: l.deal_score ? Number(l.deal_score).toFixed(1) : '—',
      stage: STAGE_MAP[l.status] || l.status, days: daysSince(l.updated_at || l.created_at),
      hot: Number(l.deal_score) >= 7.5, source: l.lead_source || '',
      next: nt ? nt.title : (l.status === 'Consult Scheduled' && l.consult_at ? `Consult ${dow(new Date(l.consult_at))} ${new Date(l.consult_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : ''),
      due: !!nt && (nt.grp === 'late' || nt.grp === 'today'), _row: raw,
      owner: memberName[l.assigned_to] || userName || 'Unassigned',
      act1: l.notes ? String(l.notes).split('\n')[0].slice(0, 140) : `Moved to ${l.status}`,
      act1When: when(l.updated_at || l.created_at),
      act2: `Added to pipeline${l.lead_source ? ` from ${l.lead_source}` : ''}.`,
      act2When: when(l.created_at),
      sqft: l.square_footage ? `${Number(l.square_footage).toLocaleString('en-US')} sq ft` : 'Not set',
      density: l.density || 'Not set',
    }
  })

  const scored = leadsAll.filter(l => l.score !== '—')
  const avg = (xs) => xs.length ? (xs.reduce((a, x) => a + Number(x), 0) / xs.length).toFixed(1) : '—'
  const pipeVal = leads.reduce((a, l) => a + Number(l.bid_amount || 0), 0) || leadsAll.reduce((a, l) => a + (parseFloat(String(l.value).replace(/[$k]/g, '')) || 0) * 1000, 0)
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const wonMonth = projRows.filter(p => p.status === 'Won' && new Date(p.updated_at || p.created_at) >= monthStart)
  const stuck = leadsAll.filter(l => l.days >= 8).length
  const hot = leadsAll.filter(l => l.hot).length, needReply = leadsAll.filter(l => l.due).length
  const kpis = [
    { label: 'Active leads', value: String(leadsAll.length), note: `${hot} hot, ${needReply} need a reply` },
    { label: 'Won this month', value: String(wonMonth.length), note: `${usd(wonMonth.reduce((a, p) => a + Number(p.bid_amount || 0), 0)).replace('—', '$0')} revenue` },
    { label: 'Avg deal score', value: avg(scored.map(l => l.score)), note: 'Out of 10' },
    { label: 'Pipeline value', value: pipeVal ? `$${Math.round(pipeVal / 1000)}k` : '$0', note: stuck ? `${stuck} lead${stuck === 1 ? '' : 's'} stuck 8+ days` : 'Nothing stuck' },
  ]

  // ── Projects ─────────────────────────────────────────────
  const statusOf = (l) => l.status === 'Project Scheduled' ? 'Scheduled' : l.status === 'Won' ? 'Done' : (l.deal_score ? 'Scored' : 'Imported')
  const projects = projRows.map(l => ({
    id: `P-${String(l.id).replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()}`, name: l.name || 'Unnamed', addr: l.address || 'Address not set', status: statusOf(l),
    score: l.deal_score ? Number(l.deal_score).toFixed(1) : '—', bid: usd(Number(l.bid_amount)),
    size: l.square_footage ? `${Number(l.square_footage).toLocaleString('en-US')} sf` : '—',
    date: short(new Date(l.project_start ? parseDay(l.project_start) : (l.created_at || Date.now()))), _row: l,
  }))
  const projVal = projRows.filter(p => p.status !== 'Won').reduce((a, p) => a + Number(p.bid_amount || 0), 0)
  const projKpis = [
    { value: String(projRows.length), label: 'Total projects' },
    { value: String(projRows.filter(p => p.status === 'Won').length), label: 'Won' },
    { value: avg(projRows.filter(p => p.deal_score).map(p => p.deal_score)), label: 'Avg deal score' },
    { value: projVal ? `$${Math.round(projVal / 1000)}k` : '$0', label: 'Est. pipeline value' },
  ]
  const weekEnd = ymd(sunday), weekStart = ymd(monday)
  const onSite = projRows.filter(p => p.status === 'Project Scheduled' && p.project_start && p.project_end && p.project_start <= weekEnd && p.project_end >= weekStart)
  const running = onSite.map(p => {
    const a = parseDay(p.project_start), b = parseDay(p.project_end)
    const span = Math.round((b - a) / DAY) + 1
    const n = Math.round((today - a) / DAY) + 1
    const when = `${dow(a)} – ${dow(b)} · ${n >= 1 && n <= span ? `day ${n} of ${span}` : n < 1 ? `starts ${a.toLocaleDateString('en-US', { weekday: 'long' })}` : 'finished'}`
    const pct = n < 1 ? 0 : Math.min(100, Math.round((n / span) * 100))
    return { id: p.id, name: p.name, type: typeOf(p.job_type) === 'Clean Out' ? 'Clean out' : typeOf(p.job_type), when, crew: p.crew_names || (p.crew_size ? `${p.crew_size} crew` : 'Crew not set'), pct: `${pct}%`, money: p.bid_amount ? `${usd(Number(p.bid_amount))} bid` : 'No bid yet' }
  })

  // ── Week load + today ────────────────────────────────────
  const days = Array.from({ length: 7 }, (_, i) => ymd(new Date(monday.getTime() + i * DAY)))
  const LOADS = days.map(d => events.filter(e => e.event_date === d).length + onSite.filter(p => p.project_start <= d && p.project_end >= d).length * 2)
  const todayKey = ymd(today)
  const todayRows = []
  events.filter(e => e.event_date === todayKey).forEach(e => todayRows.push([e.event_time || '', hm(e.event_time) || 'All day', e.title, memberName[e.assigned_to] || e.address || '', e.event_type === 'consult' ? 'Leads' : e.event_type === 'networking' ? 'Partners' : 'Money']))
  onSite.filter(p => p.project_start <= todayKey && p.project_end >= todayKey).forEach(p => {
    const a = parseDay(p.project_start), b = parseDay(p.project_end)
    todayRows.push(['07:59', '8:00', `${p.name}, day ${Math.round((today - a) / DAY) + 1} of ${Math.round((b - a) / DAY) + 1}`, p.crew_names ? `Crew: ${p.crew_names}` : 'On site', 'Projects'])
  })
  todayRows.sort((x, y) => x[0].localeCompare(y[0]))

  const open = merged.filter(t => !t.done)
  const order = { late: 0, today: 1, week: 2, later: 3 }
  const urgent = open.filter(t => t.grp === 'late' || t.grp === 'today').length
  const kinds = {}
  open.filter(t => t.grp !== 'later').forEach(t => { if (t.kind) kinds[t.kind] = (kinds[t.kind] || 0) + 1 })
  const BTN = { Leads: 'Call now', Auctions: 'Watch it', Money: 'Review', Schedule: 'Approve', Partners: 'Send note', Projects: 'Open', Team: 'Open' }
  const next = [...open].sort((a, b) => order[a.grp] - order[b.grp] || String(a.due).localeCompare(String(b.due))).slice(0, 5)
    .map(t => ({ title: t.title, sub: t.why || '', btn: t.kind === 'Leads' ? (t.phone && /^Call /.test(t.title) ? 'Call now' : 'Open lead') : (BTN[t.kind] || 'Open'), kind: t.kind || 'Leads', page: PAGE_FIX[PAGE_OF(t.link)] ?? PAGE_OF(t.link), phone: /^Call /.test(t.title) ? t.phone : null, leadId: t.leadId }))

  const booked = projRows.filter(p => ['Project Accepted', 'Project Scheduled'].includes(p.status)).reduce((a, p) => a + (Number(p.bid_amount) || 0), 0)
  const consults = events.filter(e => e.event_type === 'consult' && e.event_date >= weekStart && e.event_date <= weekEnd).length
    + leads.filter(l => l.consult_at && ymd(new Date(l.consult_at)) >= weekStart && ymd(new Date(l.consult_at)) <= weekEnd).length
  const live = (tasks.lots || []).filter(l => !l.status || l.status === 'live').reduce((a, l) => a + (Number(l.current_bid) || 0), 0)

  const h = new Date().getHours()
  const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  const td = {
    greeting: `${hello}${first(userName) ? `, ${first(userName)[0].toUpperCase()}${first(userName).slice(1)}` : ''}. ${urgent ? `${urgent} thing${urgent === 1 ? '' : 's'} need${urgent === 1 ? 's' : ''} you.` : 'Nothing urgent today.'}`,
    dateLabel: new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    todayIndex: (today.getDay() + 6) % 7,
    kinds: Object.entries(kinds),
    next,
    today: todayRows.map(r => r.slice(1)),
    stats: [['Booked work', booked ? k(booked) : '$0'], ['Consults', String(consults)], ['Jobs running', String(onSite.length)], ['Live in auctions', live ? k(live) : '$0']],
  }

  // ── Calendar ─────────────────────────────────────────────
  const dIndex = (dateStr) => Math.round((parseDay(dateStr) - monday) / DAY)
  const KMAP = { consult: 'consult', networking: 'meet', meeting: 'meet', admin: 'meet', pickup: 'pickup' }
  const EV = events.filter(e => e.event_date >= weekStart && e.event_date <= weekEnd).map(e => ({
    id: e.id, d: dIndex(e.event_date), time: e.event_time ? hm(e.event_time) : 'All day', title: e.title, k: KMAP[e.event_type] || 'meet',
    who: [memberName[e.assigned_to] ? first(memberName[e.assigned_to]) : first(userName) || 'You'], addr: e.address || '', note: e.notes || e.description || '',
  }))
  onSite.forEach(p => {
    for (let i = 0; i < 7; i++) {
      if (days[i] >= p.project_start && days[i] <= p.project_end) {
        const a = parseDay(p.project_start), b = parseDay(p.project_end)
        EV.push({ id: `${p.id}-${i}`, d: i, time: '8:00 – 4:00', title: p.name, k: 'job', who: [first(userName) || 'Crew'], addr: p.address || '', note: `Day ${Math.round((parseDay(days[i]) - a) / DAY) + 1} of ${Math.round((b - a) / DAY) + 1}.` })
      }
    }
  })
  const CPROJ = onSite.map(p => {
    const startIdx = Math.max(0, dIndex(p.project_start)), endIdx = Math.min(6, dIndex(p.project_end))
    const names = String(p.crew_names || '').split(/,\s*/).filter(Boolean)
    return { name: p.name, type: typeOf(p.job_type) === 'Clean Out' ? 'Clean out' : typeOf(p.job_type), d: startIdx, span: Math.max(1, endIdx - startIdx + 1), time: '8:00 – 4:00', addr: p.address || '', crew: names.map(n => [n, 'Crew', 'All days']) }
  })
  const COFF = events.filter(e => e.event_date >= weekStart && e.event_date <= weekEnd).map(e => [
    memberName[e.assigned_to] ? first(memberName[e.assigned_to]) : first(userName) || 'You', dIndex(e.event_date), hm(e.event_time) || '9:00', e.title,
    e.event_type === 'consult' ? 'Leads' : e.event_type === 'networking' ? 'Partners' : 'Money',
  ])

  // ── Contacts ─────────────────────────────────────────────
  const CTYPE = (c) => {
    const t = String(c.category || c.type || '')
    if (/client|lead/i.test(t)) return 'Client'
    if (/realtor/i.test(t)) return 'Realtor'
    if (/vendor/i.test(t)) return 'Vendor'
    return 'Partner'
  }
  const CT = contacts.map(c => ({
    id: c.id, initials: initials(c.name), name: c.name || 'Unnamed', company: c.company || '', type: CTYPE(c),
    phone: c.phone || '[Add phone]', email: c.email || '[Add email]', goodFor: c.good_for || '—',
    last: c.updated_at ? relDays(c.updated_at) : '—', jobs: [], note: c.notes || 'No notes yet.', _row: c,
  }))

  // ── Network ──────────────────────────────────────────────
  const NKIND = (p) => {
    const s = (p.specialties || []).join(' ') + ' ' + (p.business_name || '')
    if (/senior|living|assisted/i.test(s)) return 'Senior living'
    if (/attorney|law|estate plan/i.test(s)) return 'Attorneys'
    if (/move|moving/i.test(s)) return 'Move managers'
    return 'Realtors'
  }
  const NKP = partners.filter(p => p.is_active !== false).map(p => ({
    id: p.id, name: p.contact_name || p.business_name || 'Partner', org: p.business_name || '', kind: NKIND(p), stage: p.relationship_stage || 'New contact',
    jobs: Number(p.jobs_referred || 0), sent: Number(p.leads_referred || 0), last: daysSince(p.updated_at || p.created_at), top: !!p.is_preferred,
    met: p.notes ? String(p.notes).slice(0, 60) : '', next: '', due: daysSince(p.updated_at || p.created_at) > 30, _row: p,
  }))

  // ── People ───────────────────────────────────────────────
  const ST_PPL = team.map(m => [initials(m.name), m.name, m.role || 'Team', m.access_level || 'Full', ''])

  // ── Empty states (a brand-new franchise) ────────────────
  const empty = {
    pipeline: !leadsAll.length, projects: !projRows.length, calendar: !events.length && !onSite.length,
    network: !NKP.length, contacts: !CT.length, tasks: !TK.length, inbox: true, ctbids: !(tasks.lots || []).length,
  }

  // ── Search (⌘K) ─────────────────────────────────────────
  const place = (a) => String(a || '').split(',').slice(-2, -1)[0]?.trim() || ''
  const SR = [
    ...leads.map(l => ['Leads', l.name || 'Unnamed', [place(l.address) || l.zip_code, l.status].filter(Boolean).join(' · '), 'Lead', 'lead', l.id]),
    ...projRows.map(p => ['Projects', p.name || 'Unnamed', [place(p.address), p.status].filter(Boolean).join(' · '), 'Job', 'projects']),
    ...partners.map(p => ['Partners', p.contact_name || p.business_name, p.business_name || '', 'Partner', 'network']),
    ...contacts.map(c => ['Team', c.name, [c.company, c.category].filter(Boolean).join(' · '), 'Contact', 'contacts']),
  ].filter(x => x[1])

  // ── Admin (Homebase owner only) ─────────────────────────
  const isAdmin = isAdminUser(user)
  let FR = null, admKpis = null, admError = null
  if (isAdmin) {
    try {
      const rows = await fetchAdmin()
      FR = rows.map(r => [r.id, r.name, r.owners, r.plan, r.steps, r.users, r.seen, r.status, r.mrr, r.joined])
      const by = (st) => rows.filter(r => r.status === st).length
      admKpis = [
        { label: 'Franchises', value: String(rows.length), note: `${rows.filter(r => r.newThisMonth).length} joined this month`, noteCss: '' },
        { label: 'Paying', value: '—', note: 'Billing isn’t set up yet', noteCss: '' },
        { label: 'Monthly revenue', value: '—', note: 'Billing isn’t set up yet', noteCss: '' },
        { label: 'Need you', value: String(by('stuck')), note: by('stuck') ? `${by('stuck')} stuck in setup` : 'Nobody is stuck', noteCss: by('stuck') ? 'color:#ff6961;font-weight:600' : '' },
      ]
    } catch (e) {
      admError = e.message
      FR = []
      admKpis = [{ label: 'Franchises', value: '—', note: admError, noteCss: 'color:#ff6961;font-weight:600' }]
    }
  }
  const FWHY = {
    active: ['All good', 'Signed in this week and has leads in Homebase.', 'Send a check-in'],
    setup: ['Setting up', 'Has started setup but hasn’t finished every step yet.', 'Send a nudge'],
    stuck: ['Stuck in setup', 'Hasn’t been active for over a week and setup isn’t finished.', 'Send a setup reminder'],
    failed: ['Payment failed', 'Billing isn’t set up yet.', 'Email about billing'],
    invited: ['Invite sent', 'Nobody from this franchise has signed in yet.', 'Resend invite'],
  }

  return {
    empty, SR, isAdmin, FR, admKpis, FWHY, orgName, firstName: first(userName) ? first(userName)[0].toUpperCase() + first(userName).slice(1) : '',
    userName: userName || 'You', userInitials: initials(userName),
    kpis, projKpis, monday, TK, tkDone, whos: [...new Set([...team.map(m => m.name), ...TK.map(t => t.who)].filter(Boolean))].slice(0, 5), leadsAll, projects, running, LOADS, td, EV, CPROJ, COFF, CT, NKP,
    ST_PPL: ST_PPL.length ? ST_PPL : null,
    counts: { pipeline: leadsAll.length, contacts: CT.length, network: NKP.length, ctbids: (tasks.lots || []).length },
  }
}

function when(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / DAY)
  if (days === 0) return `Today · ${t}`
  if (days === 1) return `Yesterday · ${t}`
  return `${short(d)} · ${t}`
}

function relDays(ts) {
  const d = daysSince(ts)
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  if (d < 14) return `${d} days ago`
  if (d < 60) return `${Math.round(d / 7)} weeks ago`
  return `${Math.round(d / 30)} months ago`
}
