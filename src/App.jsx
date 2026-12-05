import { useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, useNavigate, NavLink } from 'react-router-dom'
import { Menu, Monitor, Home as HomeIcon, Columns3, ListChecks, MoreHorizontal } from 'lucide-react'
import Tour from './components/Tour'
import { useTheme } from './lib/ThemeContext'
import ErrorBoundary from './components/ErrorBoundary'
import { HIDDEN_ROUTES } from './lib/featureFlags'
import PrivateRoute from './components/PrivateRoute'
import Sidebar from './components/Layout/Sidebar'

// Route-based code splitting — each page loads only when first visited.
const Home         = lazy(() => import('./pages/Home'))
const Today        = lazy(() => import('./pages/Today'))
const Tasks        = lazy(() => import('./pages/Tasks'))
const DesignApp    = lazy(() => import('./design/DesignApp'))
const AuthApp      = lazy(() => import('./design/AuthApp'))
const Pipeline     = lazy(() => import('./pages/Pipeline'))
const DealScorer   = lazy(() => import('./pages/DealScorer'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const Contacts     = lazy(() => import('./pages/Contacts'))
const Projects     = lazy(() => import('./pages/Projects'))
const BDR          = lazy(() => import('./pages/BDR'))
const Training     = lazy(() => import('./pages/Training'))
const Library      = lazy(() => import('./pages/Library'))
const Activity     = lazy(() => import('./pages/Activity'))
const Templates    = lazy(() => import('./pages/Templates'))
const Expenses     = lazy(() => import('./pages/Expenses'))
const Inventory    = lazy(() => import('./pages/Inventory'))
const CTBids       = lazy(() => import('./pages/CTBids'))
const SavedViews   = lazy(() => import('./pages/SavedViews'))
const CrewSchedule = lazy(() => import('./pages/CrewSchedule'))
const TeamSettings = lazy(() => import('./pages/TeamSettings'))
const Partners     = lazy(() => import('./pages/Partners'))
const Login        = lazy(() => import('./pages/Login'))
const Join         = lazy(() => import('./pages/Join'))
import { TeamProvider } from './lib/TeamContext'
import { ThemeProvider } from './lib/ThemeContext'
import { AuthProvider, useAuth } from './lib/AuthContext'
import { useIsMobile } from './hooks/useIsMobile'
import './index.css'

const PAGE_TITLES = {
  '/':           ['Today'],
  '/tasks':      ['Tasks'],
  '/overview':   ['Overview'],
  '/pipeline':   ['Pipeline', 'Leads'],
  '/projects':   ['Projects'],
  '/calendar':   ['Calendar'],
  '/bdr':        ['Outreach', 'Reach out'],
  '/contacts':   ['Contacts'],
  '/training':   ['Training'],
  '/library':    ['Library'],
  '/activity':   ['Activity'],
  '/templates':  ['Templates', 'Message templates'],
  '/expenses':   ['Expenses', 'Spending'],
  '/inventory':  ['Supplies'],
  '/ctbids':     ['CTBids', 'Auctions'],
  '/saved':      ['Saved views'],
  '/schedule':   ['Schedule'],
  '/team':       ['Team & access'],
  '/partners':   ['Network', 'Partners'],
}

const HELP = {
  '/':         ['This is your day at a glance.', 'Your next steps are sorted with the most urgent first. Press the button on a row to do it.', 'The bars at the top show how busy each day this week is.'],
  '/tasks':    ['Every task across Homebase, in one list.', 'Tick the circle when something is done. You can undo it right after.', 'Type in the box to add your own task.'],
  '/pipeline': ['Each column is a step a lead goes through.', 'Drag a card to the next column when the lead moves forward.', 'Click a card to see everything about that lead.'],
  '/projects': ['Every job you have booked or finished.', 'Click a job to see its crew, dates and notes.'],
  '/ctbids':   ['Your auctions on CTBids, live and past.', 'Live shows what is selling right now.'],
}

function Topbar({ onMenuClick, isMobile }) {
  const location = useLocation()
  const { theme, toggle, easy } = useTheme()
  const [helpOpen, setHelpOpen] = useState(false)
  const path = '/' + (location.pathname.split('/')[1] || '')
  const [std, simple] = PAGE_TITLES[path] || ['Homebase']
  const title = easy && simple ? simple : std
  const help = HELP[path] || ['Use the menu on the left to move between pages.', 'Turn Easy viewing off at the bottom left to see the full menu names.']

  const primary = {
    '/pipeline': ['New lead', () => document.getElementById('global-new-lead-trigger')?.click()],
    '/projects': ['New project', () => document.getElementById('projects-new-btn')?.click()],
    '/tasks':    ['New task', () => window.dispatchEvent(new Event('hb:new-task'))],
  }[path]

  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 10, height: 56, flexShrink: 0, boxSizing: 'border-box',
      padding: isMobile ? '0 16px' : '0 48px', display: 'flex', alignItems: 'center', gap: 8,
      background: 'var(--bg)', borderBottom: '1px solid var(--border)',
    }}>
      {isMobile && (
        <button onClick={onMenuClick} aria-label="Open menu" style={iconBtn}><Menu size={20} /></button>
      )}
      <h1 style={{ margin: 0, fontSize: 22, lineHeight: '28px', fontWeight: 600, letterSpacing: '-0.01em' }}>{title}</h1>
      <div style={{ flex: 1 }} />
      {easy && (
        <button onClick={() => setHelpOpen(o => !o)} aria-label="Help for this page" aria-expanded={helpOpen}
          style={{ height: 32, padding: '0 12px', marginRight: 4, borderRadius: 9999, border: 'none', background: 'var(--s3)', color: 'var(--text-1)',
            fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <span style={{ width: 18, height: 18, borderRadius: 9999, border: '1.5px solid currentColor', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, lineHeight: 1 }}>?</span>Help
        </button>
      )}
      <button onClick={toggle} aria-label="Toggle light or dark" title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'} style={iconBtn}>
        {theme === 'dark'
          ? <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" /></svg>
          : <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>}
      </button>
      <button aria-label="Notifications" style={iconBtn}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 003.4 0" /></svg>
      </button>
      {primary && (
        <button onClick={primary[1]} id={path === '/pipeline' ? 'global-new-lead' : undefined}
          style={{ height: 32, padding: '0 16px', marginLeft: 8, borderRadius: 9999, border: 'none', background: 'var(--primary)', color: 'var(--on-primary)',
            fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          {primary[0]}
        </button>
      )}
      {helpOpen && easy && (
        <div role="dialog" aria-label="Help" style={{ position: 'absolute', top: 64, right: 48, zIndex: 20, width: 360, padding: 24, boxSizing: 'border-box', borderRadius: 22,
          background: 'var(--s1)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, fontSize: 22, lineHeight: '28px', fontWeight: 600, letterSpacing: '-0.01em' }}>{title}</span>
            <button onClick={() => setHelpOpen(false)} aria-label="Close help" style={iconBtn}>✕</button>
          </div>
          {help.map((t, i) => <span key={i} style={{ fontSize: 16, lineHeight: '24px', color: 'var(--text-2)' }}>{t}</span>)}
        </div>
      )}
    </header>
  )
}

const iconBtn = {
  width: 32, height: 32, borderRadius: 9999, border: 'none',
  background: 'transparent', cursor: 'pointer',
  display: 'grid', placeItems: 'center',
  color: 'var(--text-2)', position: 'relative',
}

// Routes that are fully optimised for mobile — no banner on these.
const MOBILE_ROUTES = ['/', '/tasks', '/pipeline', '/contacts']

function DesktopOnlyBanner() {
  const { pathname } = useLocation()
  const isMobileRoute = MOBILE_ROUTES.some(r => r === '/' ? pathname === '/' : pathname.startsWith(r))
  if (isMobileRoute) return null
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '7px 16px', flexShrink: 0,
      background: 'color-mix(in oklab, #f59e0b 12%, var(--panel))',
      borderBottom: '1px solid color-mix(in oklab, #f59e0b 30%, var(--line))',
      fontSize: 12.5, color: 'var(--ink-2)',
    }}>
      <Monitor size={14} strokeWidth={1.8} color="#f59e0b" style={{ flexShrink: 0 }} />
      Best viewed on a desktop or laptop browser.
    </div>
  )
}

// ── Bottom tab bar (mobile only) ──────────────────────────────────────────────
const BOTTOM_TABS = [
  { to: '/',         icon: HomeIcon,  label: 'Today'    },
  { to: '/tasks',    icon: ListChecks, label: 'Tasks'   },
  { to: '/pipeline', icon: Columns3,  label: 'Pipeline' },
]

function BottomNav({ onMoreClick }) {
  const { pathname } = useLocation()
  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 150,
      height: 58, background: 'var(--panel)',
      borderTop: '1px solid var(--line)',
      display: 'flex', alignItems: 'stretch',
      paddingBottom: 'env(safe-area-inset-bottom)',
    }}>
      {BOTTOM_TABS.map(({ to, icon: Icon, label }) => {
        const active = to === '/' ? pathname === '/' : pathname.startsWith(to)
        return (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 3,
              textDecoration: 'none', color: active ? 'var(--accent)' : 'var(--ink-3)',
              fontSize: 10, fontWeight: active ? 700 : 500,
              transition: 'color 120ms',
              paddingBottom: 4,
            }}
          >
            <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
            {label}
          </NavLink>
        )
      })}
      <button
        onClick={onMoreClick}
        style={{
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 3, background: 'none', border: 'none',
          color: 'var(--ink-3)', fontSize: 10, fontWeight: 500, cursor: 'pointer',
          fontFamily: 'inherit', paddingBottom: 4,
        }}
      >
        <MoreHorizontal size={22} strokeWidth={1.8} />
        More
      </button>
    </nav>
  )
}

function AppLayout() {
  const isMobile = useIsMobile()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [tourActive, setTourActive] = useState(false)

  return (
    <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden', background: 'var(--bg)' }}>
      {!isMobile && (
        <ErrorBoundary inline>
          <Sidebar />
        </ErrorBoundary>
      )}

      {isMobile && sidebarOpen && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, background: 'var(--overlay-heavy)', zIndex: 199 }}
            onClick={() => setSidebarOpen(false)}
          />
          <ErrorBoundary inline>
            <Sidebar mobile onClose={() => setSidebarOpen(false)} />
          </ErrorBoundary>
        </>
      )}

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Topbar onMenuClick={() => setSidebarOpen(true)} isMobile={isMobile} />
        {isMobile && <DesktopOnlyBanner />}
        <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', paddingBottom: isMobile ? 58 : 0 }}>
          <Suspense fallback={
            <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: 13 }}>
              Loading…
            </div>
          }>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {isMobile && <BottomNav onMoreClick={() => setSidebarOpen(true)} />}
      {tourActive && <Tour onClose={() => setTourActive(false)} />}
    </div>
  )
}

// The redesigned app (generated from the Homebase design file).
function DesignHost() {
  const { user, organizationId } = useAuth()
  return (
    <Suspense fallback={null}>
      <DesignApp user={user} organizationId={organizationId} />
    </Suspense>
  )
}

export default function App() {
  const classic = typeof location !== 'undefined' && location.pathname.startsWith('/classic')
  if (!classic) {
    return (
      <ErrorBoundary>
        <ThemeProvider>
          <AuthProvider>
            <TeamProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/login" element={<Suspense fallback={null}><AuthApp mode="signin" /></Suspense>} />
                  <Route path="/join"  element={<Suspense fallback={null}><AuthApp mode="invite" /></Suspense>} />
                  <Route path="/reset" element={<Suspense fallback={null}><AuthApp mode="reset" /></Suspense>} />
                  <Route path="*"      element={<PrivateRoute><DesignHost /></PrivateRoute>} />
                </Routes>
              </BrowserRouter>
            </TeamProvider>
          </AuthProvider>
        </ThemeProvider>
      </ErrorBoundary>
    )
  }
  // Previous app, kept at /classic/* while features move into the new design.
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <TeamProvider>
            <BrowserRouter basename="/classic">
              <ErrorBoundary>
                <Routes>
                  <Route path="/login" element={<Suspense fallback={null}><Login /></Suspense>} />
                  <Route path="/join"  element={<Suspense fallback={null}><Join /></Suspense>} />
                  <Route element={<AppLayout />}>
                    <Route path="/"          element={<PrivateRoute><Today /></PrivateRoute>} />
                    <Route path="/tasks"     element={<PrivateRoute><Tasks /></PrivateRoute>} />
                    <Route path="/overview"  element={<PrivateRoute><Home /></PrivateRoute>} />
                    <Route path="/pipeline"  element={<PrivateRoute><Pipeline /></PrivateRoute>} />
                    {/* Legacy /scorer route — Deal Scorer now opens from Projects */}
                    <Route path="/scorer"    element={<Navigate to="/projects?openScorer=true" replace />} />
                    <Route path="/calendar"  element={<PrivateRoute><CalendarPage /></PrivateRoute>} />
                    <Route path="/bdr"       element={<PrivateRoute><BDR /></PrivateRoute>} />
                    <Route path="/contacts"  element={<PrivateRoute><Contacts /></PrivateRoute>} />
                    <Route path="/projects"  element={<PrivateRoute><Projects /></PrivateRoute>} />
                    {/* Hidden routes — redirect to / until feature is ready */}
                    <Route path="/training"  element={HIDDEN_ROUTES.has('/training')  ? <Navigate to="/" replace /> : <PrivateRoute><Training /></PrivateRoute>} />
                    <Route path="/library"   element={HIDDEN_ROUTES.has('/library')   ? <Navigate to="/" replace /> : <PrivateRoute><Library /></PrivateRoute>} />
                    <Route path="/activity"  element={HIDDEN_ROUTES.has('/activity')  ? <Navigate to="/" replace /> : <PrivateRoute><Activity /></PrivateRoute>} />
                    <Route path="/templates" element={HIDDEN_ROUTES.has('/templates') ? <Navigate to="/" replace /> : <Navigate to="/library?tab=templates" replace />} />
                    <Route path="/expenses"  element={HIDDEN_ROUTES.has('/expenses')  ? <Navigate to="/" replace /> : <PrivateRoute><Expenses /></PrivateRoute>} />
                    <Route path="/inventory" element={HIDDEN_ROUTES.has('/inventory') ? <Navigate to="/" replace /> : <PrivateRoute><Inventory /></PrivateRoute>} />
                    <Route path="/saved"     element={HIDDEN_ROUTES.has('/saved')     ? <Navigate to="/" replace /> : <PrivateRoute><SavedViews /></PrivateRoute>} />
                    <Route path="/schedule"  element={HIDDEN_ROUTES.has('/schedule')  ? <Navigate to="/" replace /> : <PrivateRoute><CrewSchedule /></PrivateRoute>} />
                    <Route path="/ctbids"    element={<PrivateRoute><CTBids /></PrivateRoute>} />
                    <Route path="/team"     element={<PrivateRoute><TeamSettings /></PrivateRoute>} />
                    <Route path="/partners" element={<PrivateRoute><Partners /></PrivateRoute>} />
                  </Route>
                </Routes>
              </ErrorBoundary>
            </BrowserRouter>
          </TeamProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
