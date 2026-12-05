import { useState, useEffect, useRef } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { HIDDEN_ROUTES } from '../../lib/featureFlags'
import { supabase } from '../../lib/supabase'
import { useTheme } from '../../lib/ThemeContext'
import { useAuth } from '../../lib/AuthContext'
import { useTaskCount } from '../../lib/tasks'
import { Logo } from '../ui/Shape'
import Toggle from '../ui/Toggle'

// Stroke icons from the Homebase design (24×24 paths).
const I = {
  today: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
  tasks: 'M4 6l2 2 4-4M4 13l2 2 4-4M4 20l2 2 4-4M13 6h8M13 13h8M13 20h8',
  sales: 'M3 5h6v14H3zM11 5h4v9h-4zM17 5h4v6h-4z',
  jobs: 'M3 7h18v12H3zM8 7V4h8v3',
  team: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20a6 6 0 0112 0M17 11a3 3 0 000-6M21 20a6 6 0 00-4-5.6',
  more: 'M5 4h4v16H5zM10 4h4v16h-4zM15 5l4 1-3 14-4-1',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
  search: 'M20 20l-3.5-3.5',
}

function Icon({ d, color = 'currentColor', size = 18, children }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      {d && <path d={d} />}
      {children}
    </svg>
  )
}

const rowBase = {
  display: 'flex', alignItems: 'center', gap: 12, height: 40, padding: '0 12px',
  border: 'none', borderRadius: 12, textAlign: 'left', font: 'inherit', fontSize: 16,
  whiteSpace: 'nowrap', width: '100%', boxSizing: 'border-box', textDecoration: 'none',
  cursor: 'pointer', transition: 'background-color 180ms var(--ease)',
}

function isActive(pathname, to) {
  const path = to.split('?')[0]
  return path === '/' ? pathname === '/' : pathname.startsWith(path)
}

export default function Sidebar({ mobile, onClose }) {
  const { theme, toggle, easy, toggleEasy } = useTheme()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [pipelineCount, setPipelineCount] = useState(null)
  const taskCount = useTaskCount()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hb-sb-collapsed') === '1')
  const [closed, setClosed] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hb-sb-groups')) || { jobs: true, team: true, more: true } }
    catch { return { jobs: true, team: true, more: true } }
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    supabase.from('leads').select('id', { count: 'exact', head: true })
      .in('status', ['New Lead', 'Contacted', 'In Talks', 'Consult Scheduled', 'Consult Completed', 'Estimate Sent', 'Project Accepted', 'Project Scheduled'])
      .then(({ count }) => setPipelineCount(count || null))
  }, [])

  useEffect(() => { localStorage.setItem('hb-sb-collapsed', collapsed ? '1' : '0') }, [collapsed])
  useEffect(() => { localStorage.setItem('hb-sb-groups', JSON.stringify(closed)) }, [closed])
  useEffect(() => {
    if (!menuOpen) return
    const off = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [menuOpen])

  const sbC = collapsed && !easy && !mobile
  const L = (std, simple) => (easy && simple ? simple : std)

  const top = [
    { to: '/', label: 'Today', icon: I.today },
    { to: '/tasks', label: 'Tasks', icon: I.tasks, count: taskCount },
  ]
  const groups = [
    { key: 'sales', label: 'Sales', icon: I.sales, items: [
      { to: '/pipeline', label: L('Pipeline', 'Leads'), count: pipelineCount },
      { to: '/partners', label: L('Network', 'Partners') },
      { to: '/bdr', label: L('Outreach', 'Reach out') },
      { to: '/contacts', label: 'Contacts' },
      { to: '/scorer', label: L('Deal Scorer', 'Price a job') },
    ] },
    { key: 'jobs', label: 'Jobs', icon: I.jobs, items: [
      { to: '/projects', label: 'Projects' },
      { to: '/calendar', label: 'Calendar' },
      { to: '/schedule', label: 'Schedule' },
      { to: '/ctbids', label: L('CTBids', 'Auctions') },
      { to: '/inventory', label: 'Supplies' },
      { to: '/expenses', label: L('Expenses', 'Spending') },
    ] },
    { key: 'team', label: 'Team', icon: I.team, items: [
      { to: '/team', label: 'Team & access' },
      { to: '/training', label: 'Training' },
    ] },
    { key: 'more', label: 'Resources', icon: I.more, items: [
      { to: '/library', label: 'Library' },
      { to: '/templates', label: L('Templates', 'Message templates') },
      { to: '/activity', label: 'Activity' },
      { to: '/saved', label: 'Saved views' },
    ] },
  ]
    .map(g => ({ ...g, items: g.items.filter(i => !HIDDEN_ROUTES.has(i.to)) }))
    .filter(g => g.items.length)

  const go = (to) => { navigate(to); if (mobile) onClose?.() }
  const name = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Signed in'
  const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?'

  return (
    <nav aria-label="Main" style={{
      flex: `0 0 ${sbC ? 72 : 248}px`, width: sbC ? 72 : 248, height: '100%', boxSizing: 'border-box',
      padding: `24px ${sbC ? 12 : 16}px 16px`, display: 'flex', flexDirection: 'column', gap: 2,
      background: 'var(--s1)', borderRight: '1px solid var(--border)', overflowY: 'auto',
      transition: 'flex-basis .2s, width .2s',
      ...(mobile ? { position: 'fixed', top: 0, left: 0, bottom: 0, zIndex: 200, boxShadow: 'var(--shadow-lg)' } : {}),
    }}>
      {/* Brand */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, height: sbC ? 'auto' : 40,
        padding: sbC ? 0 : '0 4px 0 12px', marginBottom: 12,
        flexDirection: sbC ? 'column' : 'row', ...(sbC ? { gap: 12 } : {}),
      }}>
        <Logo />
        {!sbC && <span style={{ flex: 1, fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em' }}>Homebase</span>}
        {!easy && !mobile && (
          <button onClick={() => setCollapsed(c => !c)} aria-label={sbC ? 'Expand sidebar' : 'Collapse sidebar'} title={sbC ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{ width: 32, height: 32, flex: 'none', borderRadius: 9999, border: 'none', background: 'transparent', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon d={`M4 5h16v14H4zM9 5v14${sbC ? 'M13 10l2 2-2 2' : 'M15 10l-2 2 2 2'}`} size={18} />
          </button>
        )}
        {mobile && (
          <button onClick={onClose} aria-label="Close menu" style={{ width: 32, height: 32, borderRadius: 9999, border: 'none', background: 'transparent', color: 'var(--text-2)', cursor: 'pointer' }}>✕</button>
        )}
      </div>

      {/* Search */}
      <button aria-label="Search" style={{
        ...rowBase, gap: 8, marginBottom: 12, borderRadius: 9999, background: 'var(--s3)',
        color: 'var(--text-2)', fontSize: 14, justifyContent: sbC ? 'center' : 'flex-start',
      }}>
        <Icon size={16}><circle cx="11" cy="11" r="7" /><path d={I.search} /></Icon>
        {!sbC && <span style={{ flex: 1 }}>Search</span>}
      </button>

      {top.map(n => {
        const on = isActive(pathname, n.to)
        return (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} onClick={mobile ? onClose : undefined} title={n.label}
            style={{ ...rowBase, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-1)',
              background: on ? 'var(--s3)' : 'transparent', fontWeight: on ? 600 : 500 }}>
            <Icon d={n.icon} color={on ? 'var(--accent)' : 'var(--text-2)'} />
            {!sbC && <span style={{ flex: 1 }}>{n.label}</span>}
            {!sbC && n.count ? <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{n.count}</span> : null}
          </NavLink>
        )
      })}

      <div style={{ height: 8 }} />

      {groups.map(g => {
        const has = g.items.some(i => isActive(pathname, i.to))
        const open = !closed[g.key]
        const total = g.items.reduce((a, i) => a + (Number(i.count) || 0), 0)
        return (
          <div key={g.key}>
            <button
              onClick={sbC ? () => go(has ? pathname : g.items[0].to) : () => setClosed(c => ({ ...c, [g.key]: open }))}
              aria-expanded={open} title={g.label}
              style={{ ...rowBase, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-1)', fontWeight: 500,
                background: sbC && has ? 'var(--s3)' : 'transparent' }}>
              <Icon d={g.icon} color={has ? 'var(--accent)' : 'var(--text-2)'} />
              {!sbC && <span style={{ flex: 1 }}>{g.label}</span>}
              {!sbC && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-2)' }}>
                  {!open && total ? <span style={{ fontSize: 12 }}>{total}</span> : null}
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .18s' }}><path d="M6 9l6 6 6-6" /></svg>
                </span>
              )}
            </button>
            {open && !sbC && (
              <div style={{ margin: '2px 0 6px 21px', borderLeft: '1px solid var(--border)' }}>
                {g.items.map(i => {
                  const on = isActive(pathname, i.to)
                  return (
                    <NavLink key={i.to} to={i.to} onClick={mobile ? onClose : undefined}
                      style={{ position: 'relative', display: 'flex', alignItems: 'center', width: 'calc(100% - 4px)', height: 32,
                        marginLeft: 4, padding: '0 12px 0 18px', boxSizing: 'border-box', borderRadius: 12, fontSize: 14,
                        whiteSpace: 'nowrap', textDecoration: 'none',
                        background: on ? 'var(--s2)' : 'transparent', color: on ? 'var(--text-1)' : 'var(--text-2)', fontWeight: on ? 600 : 400 }}>
                      <span aria-hidden="true" style={{ position: 'absolute', left: -7, width: 5, height: 5, borderRadius: 9999, background: on ? 'var(--accent)' : 'var(--border)' }} />
                      <span style={{ flex: 1 }}>{i.label}</span>
                      {i.count ? <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{i.count}</span> : null}
                    </NavLink>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}

      <NavLink to="/team" title="Settings" onClick={mobile ? onClose : undefined}
        style={{ ...rowBase, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-1)', fontWeight: 500, background: 'transparent' }}>
        <Icon d={I.settings} color="var(--text-2)" />
        {!sbC && <span style={{ flex: 1 }}>Settings</span>}
      </NavLink>

      <div style={{ flex: 1, minHeight: 24 }} />

      {/* Account */}
      <div ref={menuRef} style={{ position: 'relative' }}>
        <button onClick={() => setMenuOpen(o => !o)} aria-label={`${name}. Account menu`} aria-expanded={menuOpen}
          style={{ ...rowBase, height: 48, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-1)', background: 'transparent' }}>
          <span style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 9999, background: 'var(--s3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600 }}>{initials}</span>
          {!sbC && <span style={{ flex: 1, fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>}
          {!sbC && <span style={{ color: 'var(--text-2)', fontSize: 16, letterSpacing: 1 }}>···</span>}
        </button>
        {menuOpen && (
          <div role="menu" style={{ position: 'absolute', bottom: 52, left: 0, right: sbC ? 'auto' : 0, minWidth: 200, padding: 8, borderRadius: 16,
            background: 'var(--s1)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)', zIndex: 20 }}>
            <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.email}</div>
            <button role="menuitem" onClick={() => { setMenuOpen(false); go('/team') }} style={{ ...rowBase, fontSize: 14, color: 'var(--text-1)', background: 'transparent' }}>Settings</button>
            <button role="menuitem" onClick={() => supabase.auth.signOut()} style={{ ...rowBase, fontSize: 14, color: 'var(--danger)', background: 'transparent' }}>Sign out</button>
          </div>
        )}
      </div>

      <div style={{ height: 1, background: 'var(--border)', margin: '8px 12px' }} />

      <button onClick={toggleEasy} role="switch" aria-checked={easy} aria-label="Easy viewing"
        style={{ ...rowBase, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-2)', fontSize: 14, background: 'transparent' }}>
        {!sbC && <span style={{ flex: 1 }}>Easy viewing</span>}
        <Toggle on={easy} />
      </button>
      <button onClick={toggle} role="switch" aria-checked={theme === 'dark'} aria-label="Dark mode"
        style={{ ...rowBase, justifyContent: sbC ? 'center' : 'flex-start', color: 'var(--text-2)', fontSize: 14, background: 'transparent' }}>
        {!sbC && <span style={{ flex: 1 }}>Dark mode</span>}
        <Toggle on={theme === 'dark'} />
      </button>
    </nav>
  )
}
