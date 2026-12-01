// Demo client — an in-memory stand-in for Supabase.
// Enabled only when VITE_DEMO=1. Used for local previews, screenshots and
// sales demos. Never talks to the real database.
import { MOCK_LEADS } from './mockData'

const DAY = 86_400_000
const iso = (d) => new Date(d).toISOString()
const ymd = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const now = Date.now()
const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
const at = (dayOffset, h = 0, m = 0) => {
  const d = new Date(startOfToday.getTime() + dayOffset * DAY); d.setHours(h, m, 0, 0); return d
}

const ORG = 'demo-org'
const DENVER_ZIPS = ['80126', '80129', '80130', '80120', '80122', '80123', '80128', '80124', '80112', '80111']
const DENVER_TOWNS = ['Highlands Ranch, CO', 'Littleton, CO', 'Centennial, CO', 'Lone Tree, CO', 'Englewood, CO', 'Parker, CO']

function seedLeads() {
  return MOCK_LEADS.map((l, i) => {
    const created = now - (i % 9 + 1) * 2.3 * DAY
    const updated = now - (i % 5) * 1.7 * DAY
    const out = {
      ...l,
      organization_id: ORG,
      address: `${100 + i * 7} ${['Elm', 'Oak', 'Mineral', 'County Line', 'Broadway', 'Dry Creek'][i % 6]} St, ${DENVER_TOWNS[i % DENVER_TOWNS.length]}`,
      zip_code: DENVER_ZIPS[i % DENVER_ZIPS.length],
      phone: `(303) 555-${String(1000 + i * 37).slice(-4)}`,
      created_at: iso(created),
      updated_at: iso(updated),
      deal_score: l.deal_score ?? Math.round((5 + (i * 1.3) % 5) * 10) / 10,
      bid_amount: l.bid_amount ?? 3000 + (i * 1370) % 11000,
    }
    if (l.status === 'Consult Scheduled') out.consult_at = iso(at(i % 2 ? 0 : 2, 10 + (i % 4), 0))
    if (l.status === 'Project Scheduled') { out.project_start = ymd(at(-1)); out.project_end = ymd(at(2)) }
    if (l.status === 'Won') { out.project_start = ymd(at(-20)); out.project_end = ymd(at(-17)) }
    return out
  })
}

function seed() {
  const leads = seedLeads()
  const byStatus = (s) => leads.filter(l => l.status === s)
  const sched = byStatus('Project Scheduled')[0]
  const consult = byStatus('Consult Scheduled')[0]
  return {
    leads,
    calendar_events: [
      { id: 'ce1', organization_id: ORG, title: `Consult: ${consult?.name || 'New client'}`, event_date: ymd(at(0)), event_time: '10:00', event_type: 'consult', address: consult?.address, lead_id: consult?.id },
      { id: 'ce2', organization_id: ORG, title: 'Payroll and invoices', event_date: ymd(at(0)), event_time: '13:00', event_type: 'admin' },
      { id: 'ce3', organization_id: ORG, title: 'Chamber mixer', event_date: ymd(at(3)), event_time: '17:30', event_type: 'networking', address: 'Highlands Ranch' },
      { id: 'ce4', organization_id: ORG, title: 'Walkthrough', event_date: ymd(at(1)), event_time: '09:00', event_type: 'consult' },
      { id: 'ce5', organization_id: ORG, title: 'Donation pickup', event_date: ymd(at(2)), event_time: '11:00', event_type: 'admin' },
    ],
    project_events: sched ? [
      { id: 'pe1', organization_id: ORG, lead_id: sched.id, event_type: 'Clean Out', event_date: iso(at(0, 8)), notes: 'Day 2 of 4' },
      { id: 'pe2', organization_id: ORG, lead_id: sched.id, event_type: 'Auction Pickup', event_date: iso(at(2, 9)) },
    ] : [],
    ctbids_live: [
      { lot_number: 'A12', title: 'Tully Estate — Littleton', current_bid: 2940, bid_count: 212, ends_at: iso(at(0, 18)), status: 'live', estimate: 3500 },
      { lot_number: 'B04', title: 'Garcia Downsizing — Centennial', current_bid: 1180, bid_count: 96, ends_at: iso(at(3, 19)), status: 'live', estimate: 1800 },
    ],
    ctbids_auctions: [{ id: 'ca1', title: 'Hendricks Estate', end_date: ymd(at(-9)), total_revenue: 6420, items_sold: 184 }],
    organizations: [{ id: ORG, name: 'CT Denver Southeast' }],
    team_members: [
      { id: 'tm1', name: 'Anne', color: '#B79AC2', initials: 'AN' },
      { id: 'tm2', name: 'Jen', color: '#8DB4D4', initials: 'JE' },
      { id: 'tm3', name: 'Jack Tully', color: '#D8AE55', initials: 'JT' },
    ],
    employees: [
      { id: 'em1', name: 'Maria Lopez', role: 'Crew Lead', active: true },
      { id: 'em2', name: 'Dave Kim', role: 'Crew', active: true },
      { id: 'em3', name: 'Linda Park', role: 'Crew', active: true },
    ],
    contacts: [
      { id: 'c1', organization_id: ORG, name: 'Larry Benson', company: 'Mile High Piano', category: 'Vendor', phone: '303-945-6939', notes: 'Piano pickup. Does not do same day. Text this number.', updated_at: iso(now - 2 * DAY) },
      { id: 'c2', organization_id: ORG, name: 'Dawn Jones', company: 'Little Sparrow Enterprises', category: 'Partner', phone: '720-555-0142', email: 'dawn@littlesparrow.com', notes: 'Preferred partner. Call her first when a house has clocks or mid-century furniture.', updated_at: iso(now - 21 * DAY) },
      { id: 'c3', organization_id: ORG, name: 'Patsy Klein', company: 'MorningStar Littleton', category: 'Senior Living', phone: '303-555-0199', notes: 'Move-in coordinator.', updated_at: iso(now - 9 * DAY) },
    ],
    partners: [
      { id: 'pa1', organization_id: ORG, contact_name: 'Dawn Jones', business_name: 'Little Sparrow Enterprises', specialties: ['Realtor'], is_active: true, created_at: iso(now - 90 * DAY), updated_at: iso(now - 41 * DAY) },
    ],
    tasks: [
      { id: 'tk1', organization_id: ORG, title: 'Pick up donation receipts', assignee: 'Anne', due_date: ymd(at(0)), done: false, created_at: iso(now - DAY) },
      { id: 'tk2', organization_id: ORG, title: 'Run payroll', assignee: 'Anne', due_date: ymd(at(4)), done: false, created_at: iso(now - 2 * DAY), repeat: 'Every other Friday' },
    ],
  }
}

// localStorage demo-empty=1 previews a brand-new franchise with no data
const db = (typeof localStorage !== 'undefined' && localStorage.getItem('demo-empty') === '1')
  ? { team_members: seed().team_members, organizations: [{ id: ORG, name: 'CT Fort Collins' }] }
  : seed()

// ── Query builder ─────────────────────────────────────────────
function getPath(row, col) {
  return col.split('.').reduce((o, k) => (o == null ? o : o[k]), row)
}

class Query {
  constructor(table) {
    this.table = table
    this.filters = []
    this.orders = []
    this._limit = null
    this._range = null
    this.op = 'select'
    this.payload = null
    this.mode = 'many'
    this.countOpt = null
    this.head = false
  }
  select(_cols, opts) { if (this.op === 'select') this.op = 'select'; if (opts?.count) this.countOpt = opts.count; if (opts?.head) this.head = true; return this }
  insert(p) { this.op = 'insert'; this.payload = p; return this }
  upsert(p) { this.op = 'upsert'; this.payload = p; return this }
  update(p) { this.op = 'update'; this.payload = p; return this }
  delete() { this.op = 'delete'; return this }
  eq(c, v) { this.filters.push(r => getPath(r, c) == v); return this }
  neq(c, v) { this.filters.push(r => getPath(r, c) != v); return this }
  gt(c, v) { this.filters.push(r => getPath(r, c) > v); return this }
  gte(c, v) { this.filters.push(r => getPath(r, c) >= v); return this }
  lt(c, v) { this.filters.push(r => getPath(r, c) < v); return this }
  lte(c, v) { this.filters.push(r => getPath(r, c) <= v); return this }
  in(c, vs) { this.filters.push(r => (vs || []).includes(getPath(r, c))); return this }
  is(c, v) { this.filters.push(r => (getPath(r, c) ?? null) === v); return this }
  not(c, op, v) {
    if (op === 'is') this.filters.push(r => (getPath(r, c) ?? null) !== v)
    else if (op === 'in') { const list = String(v).replace(/[()]/g, '').split(',').map(s => s.trim().replace(/^"|"$/g, '')); this.filters.push(r => !list.includes(String(getPath(r, c)))) }
    else if (op === 'eq') this.filters.push(r => getPath(r, c) != v)
    return this
  }
  ilike(c, pat) { const re = new RegExp('^' + String(pat).replace(/%/g, '.*') + '$', 'i'); this.filters.push(r => re.test(getPath(r, c) ?? '')); return this }
  like(c, pat) { return this.ilike(c, pat) }
  match(obj) { Object.entries(obj).forEach(([k, v]) => this.eq(k, v)); return this }
  filter(c, op, v) { if (this[op]) return this[op](c, v); return this }
  or() { return this }
  contains() { return this }
  order(c, opts = {}) { this.orders.push([c, opts.ascending !== false]); return this }
  limit(n) { this._limit = n; return this }
  range(a, b) { this._range = [a, b]; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  run() {
    const rows = db[this.table] || (db[this.table] = [])
    const match = r => this.filters.every(f => f(r))
    let data
    if (this.op === 'insert' || this.op === 'upsert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(p => ({
        id: p.id || `demo-${Math.random().toString(36).slice(2, 10)}`,
        created_at: new Date().toISOString(),
        organization_id: ORG,
        ...p,
      }))
      list.forEach(p => {
        const i = rows.findIndex(r => r.id === p.id)
        if (i >= 0) rows[i] = { ...rows[i], ...p }; else rows.push(p)
      })
      data = list
    } else if (this.op === 'update') {
      data = rows.filter(match)
      data.forEach(r => Object.assign(r, this.payload, { updated_at: new Date().toISOString() }))
    } else if (this.op === 'delete') {
      data = rows.filter(match)
      db[this.table] = rows.filter(r => !match(r))
    } else {
      data = rows.filter(match)
    }
    data = data.map(r => ({ ...r }))
    for (const [c, asc] of [...this.orders].reverse()) {
      data.sort((a, b) => {
        const x = getPath(a, c), y = getPath(b, c)
        if (x == y) return 0
        if (x == null) return 1
        if (y == null) return -1
        return (x > y ? 1 : -1) * (asc ? 1 : -1)
      })
    }
    const count = data.length
    if (this._range) data = data.slice(this._range[0], this._range[1] + 1)
    if (this._limit != null) data = data.slice(0, this._limit)
    if (this.head) data = null
    if (this.mode === 'single') return { data: data?.[0] ?? null, error: data?.length ? null : { message: 'No rows' }, count }
    if (this.mode === 'maybe') return { data: data?.[0] ?? null, error: null, count }
    return { data, error: null, count: this.countOpt ? count : null }
  }
  then(resolve, reject) {
    try { return Promise.resolve(this.run()).then(resolve, reject) } catch (e) { return Promise.reject(e).then(resolve, reject) }
  }
}

const demoUser = { id: 'demo-user', email: (typeof localStorage !== 'undefined' && localStorage.getItem('demo-admin') === '1') ? 'jacktully200@gmail.com' : 'demo@homebase.app', user_metadata: { full_name: 'Jack Tully' } }
const demoSession = { user: demoUser, access_token: 'demo' }

export const demoClient = {
  from: (t) => new Query(t),
  rpc: async (name) => {
    if (name === 'user_organization_ids') return { data: [ORG], error: null }
    if (name === 'get_invite_by_token') return { data: { id: 'inv1', organization_id: ORG, organization_name: 'CT Denver Southeast', email: 'jen@example.com', role: 'owner', is_admin: true, expires_at: new Date(Date.now() + 6 * DAY).toISOString(), accepted_at: null }, error: null }
    return { data: null, error: null }
  },
  auth: {
    // localStorage demo-signed-out=1 previews the signed-out screens
    getSession: async () => ({ data: { session: localStorage.getItem('demo-signed-out') === '1' ? null : demoSession } }),
    getUser: async () => ({ data: { user: demoUser } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async ({ password }) => (password === 'demo1234' ? { data: { session: demoSession }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    updateUser: async () => ({ data: {}, error: null }),
    signUp: async () => ({ data: { session: demoSession }, error: null }),
    signOut: async () => ({ error: null }),
  },
  storage: {
    from: () => ({
      upload: async () => ({ data: {}, error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: '' }, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
      remove: async () => ({ data: {}, error: null }),
    }),
  },
  channel: () => ({ on() { return this }, subscribe() { return this }, unsubscribe() {} }),
  removeChannel: () => {},
}
