// Category shape tiles from the Homebase design system.
// Each area of the business has its own colour + shape so people can scan
// by shape as well as by colour (Leads ●, Partners ◎, Team ▬, Projects ■,
// Schedule ◆, Auctions ▲, Money ◗).
export const KINDS = {
  Leads:    { shape: 'circle',  key: 'leads' },
  Partners: { shape: 'ring',    key: 'partners' },
  Team:     { shape: 'pill',    key: 'team' },
  Projects: { shape: 'sq',      key: 'projects' },
  Schedule: { shape: 'diamond', key: 'schedule' },
  Auctions: { shape: 'tri',     key: 'auctions' },
  Money:    { shape: 'half',    key: 'money' },
}

export default function Shape({ kind = 'Leads', size = 32, radius = 6, style }) {
  const k = KINDS[kind] || KINDS.Leads
  return (
    <span
      className="tile q-play"
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: radius, ...style }}
    >
      <i
        className={`q s-${k.shape}`}
        style={{ '--qb': `var(--q-${k.key}-b)`, '--qf': `var(--q-${k.key}-f)` }}
      />
    </span>
  )
}

// The Homebase mark: four category tiles in a 2×2 grid.
export function Logo({ size = 12 }) {
  return (
    <span aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: `repeat(2, ${size}px)`, flex: 'none' }}>
      {['Leads', 'Projects', 'Auctions', 'Money'].map(k => (
        <span key={k} style={{ width: size, height: size, display: 'block' }}>
          <Shape kind={k} size={size} radius={0} />
        </span>
      ))}
    </span>
  )
}
