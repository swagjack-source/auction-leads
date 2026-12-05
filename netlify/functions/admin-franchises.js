// Admin: every franchise on Homebase (Homebase owner only).
//
// Needs Netlify env vars: SUPABASE_SERVICE_KEY (server only), and optionally
// HOMEBASE_ADMIN_EMAILS (comma separated; defaults to the owner's email).
const { createClient } = require('@supabase/supabase-js')
const { checkRateLimit } = require('./_utils/rateLimit')

const DAY = 86400000
const ADMINS = (process.env.HOMEBASE_ADMIN_EMAILS || 'jacktully200@gmail.com')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)

const json = (statusCode, body, headers = {}) => ({
  statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }, body: JSON.stringify(body),
})

function ago(ts) {
  if (!ts) return 'Not yet'
  const d = Math.floor((Date.now() - new Date(ts).getTime()) / DAY)
  const h = Math.floor((Date.now() - new Date(ts).getTime()) / 3600000)
  if (h < 1) return 'Just now'
  if (d < 1) return `${h} hour${h === 1 ? '' : 's'} ago`
  if (d === 1) return 'Yesterday'
  return `${d} days ago`
}

exports.handler = async function (event) {
  const ip = event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'] || 'unknown'
  const rl = checkRateLimit(`admin:${ip}`, { max: 30, windowMs: 60_000 })
  if (!rl.allowed) return json(429, { error: 'Too many requests' }, rl.headers)

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_KEY
  if (!service) return json(503, { error: 'Admin is not set up yet: add SUPABASE_SERVICE_KEY in Netlify.' })

  const token = (event.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'Sign in first' })
  const sb = createClient(url, service, { auth: { persistSession: false } })
  const { data: who, error: whoErr } = await sb.auth.getUser(token)
  const email = who?.user?.email?.toLowerCase()
  if (whoErr || !email || !ADMINS.includes(email)) return json(403, { error: 'Not allowed' })

  const [orgs, members, users, leads, invites] = await Promise.all([
    sb.from('organizations').select('id, name, created_at, owner_id'),
    sb.from('organization_members').select('organization_id, user_id, role, created_at'),
    sb.auth.admin.listUsers({ perPage: 1000 }),
    sb.from('leads').select('organization_id, updated_at, created_at').order('updated_at', { ascending: false }).limit(5000),
    sb.from('org_invites').select('organization_id, email, accepted_at, expires_at'),
  ])
  if (orgs.error) return json(500, { error: orgs.error.message })

  const userById = Object.fromEntries((users.data?.users || []).map(u => [u.id, u]))
  const nameOf = (u) => (u?.user_metadata?.full_name || u?.email?.split('@')[0] || '').split(' ')[0]

  const rows = (orgs.data || []).map(o => {
    const mem = (members.data || []).filter(m => m.organization_id === o.id)
    const owners = mem.filter(m => m.role === 'owner' || m.user_id === o.owner_id).map(m => nameOf(userById[m.user_id])).filter(Boolean)
    const orgLeads = (leads.data || []).filter(l => l.organization_id === o.id)
    const lastSignIn = mem.map(m => userById[m.user_id]?.last_sign_in_at).filter(Boolean).sort().pop()
    const lastLead = orgLeads[0]?.updated_at
    const last = [lastSignIn, lastLead].filter(Boolean).sort().pop()
    const pending = (invites.data || []).filter(i => i.organization_id === o.id && !i.accepted_at)
    // setup steps: business, team, area, apps, leads (area/apps aren't stored yet)
    const steps = 1 + (mem.length > 1 || pending.length ? 1 : 0) + (orgLeads.length ? 1 : 0)
    const idle = last ? (Date.now() - new Date(last).getTime()) / DAY : Infinity
    const status = !mem.length ? 'invited' : idle > 7 && steps < 3 ? 'stuck' : steps >= 3 && idle <= 7 ? 'active' : 'setup'
    return {
      id: o.id, name: o.name, owners: owners.join(' and ') || '—', plan: '—', steps, users: mem.length,
      seen: ago(last), status, mrr: '—', joined: new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      newThisMonth: new Date(o.created_at) >= new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    }
  })
  return json(200, { rows })
}
