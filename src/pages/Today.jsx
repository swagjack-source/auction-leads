import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useSupabaseQuery } from '../lib/useSupabaseQuery'
import { useAuth } from '../lib/AuthContext'
import { fetchTaskData, mergeTasks, ymd } from '../lib/tasks'
import Shape from '../components/ui/Shape'
import { Page, Card, H2, Stat, Pill, ErrorNote, display } from '../components/ui/kit'

const DAY = 86_400_000
const KIND_ORDER = ['Leads', 'Partners', 'Projects', 'Schedule', 'Auctions', 'Money']
const parseDay = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
const money = (n) => n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : `$${Math.round(n || 0)}`
const hm = (t) => {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const h12 = ((h + 11) % 12) + 1
  return m ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}:00`
}

async function fetchToday() {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  const sunday = new Date(monday.getTime() + 6 * DAY)
  const [tasks, weekEvents, projects, pEvents] = await Promise.all([
    fetchTaskData(),
    supabase.from('calendar_events').select('id, title, event_date, event_time, event_type, address, lead_id, assigned_to')
      .gte('event_date', ymd(monday)).lte('event_date', ymd(sunday)).order('event_date').order('event_time'),
    supabase.from('leads').select('id, name, status, bid_amount, project_start, project_end, consult_at')
      .in('status', ['Project Accepted', 'Project Scheduled', 'Won']).limit(500),
    supabase.from('project_events').select('id, lead_id, event_type, event_date, notes')
      .gte('event_date', monday.toISOString()).lte('event_date', new Date(sunday.getTime() + DAY).toISOString()),
  ])
  return {
    ...tasks,
    monday, today,
    weekEvents: weekEvents.error ? [] : (weekEvents.data || []),
    projects: projects.error ? [] : (projects.data || []),
    pEvents: pEvents.error ? [] : (pEvents.data || []),
  }
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Today() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data, loading, error, refetch } = useSupabaseQuery(fetchToday, [], { errorMessage: 'Could not load today.' })
  const first = (user?.user_metadata?.full_name || user?.email?.split('@')[0] || '').split(/[\s._-]/)[0]
  const name = first ? first[0].toUpperCase() + first.slice(1) : ''

  const v = useMemo(() => {
    if (!data) return null
    const tasks = mergeTasks(data).filter(t => !t.done)
    const order = { late: 0, today: 1, week: 2, later: 3 }
    const urgent = tasks.filter(t => t.grp === 'late' || t.grp === 'today')
    const next = [...tasks].sort((a, b) => order[a.grp] - order[b.grp] || String(a.due).localeCompare(String(b.due))).slice(0, 5)

    const kinds = {}
    tasks.filter(t => t.grp !== 'later').forEach(t => { if (t.kind) kinds[t.kind] = (kinds[t.kind] || 0) + 1 })

    // Days of this week, how full each one is
    const leadName = Object.fromEntries([...data.leads, ...data.projects].map(l => [l.id, l.name]))
    const days = Array.from({ length: 7 }, (_, i) => new Date(data.monday.getTime() + i * DAY))
    const load = days.map(d => {
      const k = ymd(d)
      const ev = data.weekEvents.filter(e => e.event_date === k).length
      const jobs = data.projects.filter(p => p.status === 'Project Scheduled' && p.project_start && p.project_end && p.project_start <= k && p.project_end >= k).length
      return ev + jobs * 2
    })
    const max = Math.max(4, ...load)
    const todayKey = ymd(data.today)
    const week = days.map((d, i) => ({
      day: d.toLocaleDateString([], { weekday: 'short' }),
      isToday: ymd(d) === todayKey,
      h: load[i] ? Math.max(16, Math.round((load[i] / max) * 96)) : 6,
      empty: !load[i],
      title: `${d.toLocaleDateString([], { weekday: 'long' })}: ${load[i] ? `${load[i]} booked` : 'nothing booked'}`,
    }))

    // Today's timeline
    const rows = []
    data.weekEvents.filter(e => e.event_date === todayKey).forEach(e => rows.push({
      t: e.event_time || '', time: hm(e.event_time) || 'All day', what: e.title,
      who: e.address || '', kind: e.event_type === 'consult' ? 'Leads' : e.event_type === 'networking' ? 'Partners' : 'Money',
    }))
    data.projects.filter(p => p.status === 'Project Scheduled' && p.project_start && p.project_end && p.project_start <= todayKey && p.project_end >= todayKey)
      .forEach(p => {
        const total = Math.round((parseDay(p.project_end) - parseDay(p.project_start)) / DAY) + 1
        const n = Math.round((data.today - parseDay(p.project_start)) / DAY) + 1
        const pe = data.pEvents.find(e => e.lead_id === p.id && e.event_date.slice(0, 10) === todayKey)
        rows.push({ t: '07:59', time: pe ? hm(new Date(pe.event_date).toTimeString().slice(0, 5)) : '—', what: `${p.name}, day ${n} of ${total}`, who: pe?.event_type || 'Job on site', kind: 'Projects' })
      })
    data.pEvents.filter(e => e.event_date.slice(0, 10) === todayKey && !rows.some(r => r.what.startsWith(leadName[e.lead_id] || '~')))
      .forEach(e => rows.push({ t: new Date(e.event_date).toTimeString().slice(0, 5), time: hm(new Date(e.event_date).toTimeString().slice(0, 5)), what: `${e.event_type}${leadName[e.lead_id] ? ` · ${leadName[e.lead_id]}` : ''}`, who: e.notes || '', kind: 'Projects' }))
    rows.sort((a, b) => a.t.localeCompare(b.t))

    // This week
    const weekEnd = ymd(new Date(data.monday.getTime() + 6 * DAY))
    const booked = data.projects.filter(p => ['Project Accepted', 'Project Scheduled'].includes(p.status)).reduce((a, p) => a + (Number(p.bid_amount) || 0), 0)
    const consults = data.weekEvents.filter(e => e.event_type === 'consult').length
    const running = data.projects.filter(p => p.status === 'Project Scheduled' && p.project_start && p.project_end && p.project_start <= weekEnd && p.project_end >= ymd(data.monday)).length
    const live = data.lots.filter(l => !l.status || l.status === 'live').reduce((a, l) => a + (Number(l.current_bid) || 0), 0)

    return { urgent: urgent.length, next, kinds, week, rows, stats: { booked, consults, running, live } }
  }, [data])

  const btnFor = (t, i) => {
    if (t.kind === 'Leads' && t.phone) return { label: 'Call now', href: `tel:${t.phone}` }
    const label = { Leads: 'Open lead', Auctions: 'Watch it', Money: 'Review', Partners: 'Open', Projects: 'Open job', Schedule: 'Approve' }[t.kind] || 'Open'
    return { label, go: () => t.link ? navigate(t.link) : navigate('/tasks'), primary: i === 0 }
  }

  return (
    <Page>
      {error && <ErrorNote onRetry={refetch}>{error}</ErrorNote>}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12, lineHeight: '16px', fontWeight: 500, color: 'var(--text-2)' }}>
            {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          </span>
          <span style={{ ...display, fontSize: 32, lineHeight: 1.1 }}>
            {greeting()}{name ? `, ${name}` : ''}.{' '}
            {v ? (v.urgent ? `${v.urgent} thing${v.urgent === 1 ? '' : 's'} need${v.urgent === 1 ? 's' : ''} you.` : 'Nothing urgent today.') : ''}
          </span>
        </div>
        <span style={{ flex: 1 }} />
        {v && (
          <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
            <figcaption style={{ fontSize: 12, lineHeight: '16px', fontWeight: 500, color: 'var(--text-2)' }}>How full each day is</figcaption>
            <div role="img" aria-label="How full each day is this week" style={{ display: 'flex', gap: 8 }}>
              {v.week.map(d => (
                <span key={d.day} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: 32 }}>
                  <span style={{ height: 96, width: 32, display: 'flex', alignItems: 'flex-end' }}>
                    <span title={d.title} style={{ display: 'block', width: 32, borderRadius: '9999px 9999px 0 0', height: d.h,
                      background: d.empty ? 'var(--s3)' : d.isToday ? 'var(--q-leads-f)' : 'var(--q-money-f)' }} />
                  </span>
                  <span style={{ fontSize: 12, lineHeight: '16px', color: d.isToday ? 'var(--text-1)' : 'var(--text-2)', fontWeight: d.isToday ? 600 : 400 }}>{d.day}</span>
                </span>
              ))}
            </div>
          </figure>
        )}
      </div>

      {v && Object.keys(v.kinds).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {KIND_ORDER.filter(k => v.kinds[k]).map(k => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 32, padding: '0 12px 0 4px', borderRadius: 9999, background: 'var(--s2)', fontSize: 14 }}>
              <Shape kind={k} size={24} />{k === 'Leads' ? 'Leads' : k}<span style={{ color: 'var(--text-2)' }}>{v.kinds[k]}</span>
            </span>
          ))}
        </div>
      )}

      <div className="hb-two-col">
        <Card pad={0}>
          <div style={{ padding: 16 }}><H2 sub="Most urgent first">Your next steps</H2></div>
          {loading && <div style={{ padding: '16px', borderTop: '1px solid var(--border)', color: 'var(--text-2)' }}>Loading…</div>}
          {v && !v.next.length && <div style={{ padding: '24px 16px', borderTop: '1px solid var(--border)', color: 'var(--text-2)', fontSize: 14 }}>You’re all caught up.</div>}
          {v && v.next.map((t, i) => {
            const b = btnFor(t, i)
            const primary = i === 0
            const style = { height: 32, padding: '0 16px', borderRadius: 9999, border: 'none', fontSize: 14, whiteSpace: 'nowrap', cursor: 'pointer', textDecoration: 'none',
              display: 'inline-flex', alignItems: 'center',
              ...(primary ? { background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 600 } : { background: 'var(--s3)', color: 'var(--text-1)', fontWeight: 500 }) }
            return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
                {t.kind ? <Shape kind={t.kind} size={32} /> : <span style={{ width: 32 }} />}
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 16, lineHeight: '22px', fontWeight: 600 }}>{t.title}</span>
                  <span style={{ fontSize: 14, lineHeight: '20px', color: 'var(--text-2)' }}>{t.why}</span>
                </span>
                {b.href ? <a href={b.href} style={style}>{b.label}</a> : <button onClick={b.go} style={style}>{b.label}</button>}
              </div>
            )
          })}
          {v && v.next.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
              <Pill kind="ghost" onClick={() => navigate('/tasks')} style={{ padding: 0 }}>See all tasks →</Pill>
            </div>
          )}
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Card>
            <H2>Today</H2>
            <div style={{ borderTop: '1px solid var(--border)' }}>
              {v && !v.rows.length && <div style={{ minHeight: 48, display: 'flex', alignItems: 'center', fontSize: 14, color: 'var(--text-2)', borderBottom: '1px solid var(--border)' }}>Nothing booked</div>}
              {v && v.rows.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 48, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <Shape kind={r.kind} size={24} />
                  <span style={{ width: 44, fontWeight: 600, fontSize: 14 }}>{r.time}</span>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 14, lineHeight: '20px', fontWeight: 500 }}>{r.what}</span>
                    {r.who && <span style={{ fontSize: 12, lineHeight: '16px', color: 'var(--text-2)' }}>{r.who}</span>}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <H2>This week</H2>
            {v && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                <Stat label="Booked work" value={money(v.stats.booked)} />
                <Stat label="Consults" value={v.stats.consults} />
                <Stat label="Jobs running" value={v.stats.running} />
                <Stat label="Live in auctions" value={money(v.stats.live)} />
              </div>
            )}
          </Card>
        </div>
      </div>
    </Page>
  )
}
