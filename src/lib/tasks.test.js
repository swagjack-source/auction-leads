import { describe, it, expect } from 'vitest'
import { vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { groupFor, dueLabel, buildAutoTasks, mergeTasks, ymd } from './tasks'

const DAY = 86_400_000
const d = (offset) => ymd(new Date(Date.now() + offset * DAY))

describe('task grouping', () => {
  it('buckets by due date', () => {
    expect(groupFor(d(-2))).toBe('late')
    expect(groupFor(d(0))).toBe('today')
    expect(groupFor(d(40))).toBe('later')
    expect(groupFor(null)).toBe('later')
  })
  it('labels late and today', () => {
    expect(dueLabel(d(-1))).toBe('1 day late')
    expect(dueLabel(d(-3))).toBe('3 days late')
    expect(dueLabel(d(0))).toBe('Today')
    expect(dueLabel(null)).toBe('Anytime')
  })
})

describe('auto tasks', () => {
  const lead = (o) => ({ id: 'l1', name: 'Susan Mitchell', created_at: new Date(Date.now() - 3 * DAY).toISOString(), updated_at: new Date(Date.now() - 3 * DAY).toISOString(), ...o })

  it('asks for a call back on new leads', () => {
    const [t] = buildAutoTasks({ leads: [lead({ status: 'New Lead' })] })
    expect(t.title).toBe('Call Susan Mitchell back')
    expect(t.kind).toBe('Leads')
  })
  it('ignores closed leads', () => {
    expect(buildAutoTasks({ leads: [lead({ status: 'Won' }), lead({ status: 'Lost' })] })).toHaveLength(0)
  })
  it('keeps checked-off auto tasks done', () => {
    const data = { leads: [lead({ status: 'New Lead' })], events: [], lots: [] }
    const key = buildAutoTasks(data)[0].key
    const merged = mergeTasks({ ...data, saved: [{ id: 'r1', source_key: key, done: true }] })
    expect(merged[0].done).toBe(true)
  })
  it('includes manual tasks', () => {
    const merged = mergeTasks({ leads: [], events: [], lots: [], saved: [{ id: 'm1', title: 'Run payroll', due_date: d(0), done: false }] })
    expect(merged).toHaveLength(1)
    expect(merged[0].auto).toBe(false)
  })
})
