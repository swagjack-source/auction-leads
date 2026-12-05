// Small shared building blocks for the redesigned pages.
import { useEffect } from 'react'

export const display = {
  fontFamily: 'var(--font-display)', fontWeight: 400, letterSpacing: '-0.03em',
}

// Scrolling page body with the design's padding.
export function Page({ children, gap = 32, maxWidth }) {
  return (
    <div className="hb-scroll" style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
      <div className="hb-page" style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap, maxWidth, margin: maxWidth ? '0 auto' : undefined }}>
        {children}
      </div>
    </div>
  )
}

export function Card({ children, pad = 24, gap = 16, style, as: Tag = 'section', ...rest }) {
  return (
    <Tag {...rest} style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden',
      padding: pad, display: 'flex', flexDirection: 'column', gap: pad ? gap : 0, ...style }}>
      {children}
    </Tag>
  )
}

export function H2({ children, sub }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
      <h2 style={{ margin: 0, fontSize: 17, lineHeight: '22px', fontWeight: 600, letterSpacing: '-0.02em' }}>{children}</h2>
      {sub && <span style={{ fontSize: 12, lineHeight: '16px', fontWeight: 500, color: 'var(--text-2)' }}>{sub}</span>}
    </div>
  )
}

export function Stat({ label, value, note, tone, size = 32 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <span style={{ fontSize: 12, lineHeight: '16px', fontWeight: 500, color: 'var(--text-2)' }}>{label}</span>
      <span style={{ ...display, fontSize: size, lineHeight: 1, color: tone || 'var(--text-1)' }}>{value}</span>
      {note && <span style={{ fontSize: 12, lineHeight: '16px', color: 'var(--text-2)' }}>{note}</span>}
    </div>
  )
}

// Pill segmented control. options: ['A','B'] or [['value','Label'], ...]
export function Segmented({ options, value, onChange, label }) {
  const opts = options.map(o => Array.isArray(o) ? o : [o, o])
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'inline-flex', maxWidth: '100%', overflowX: 'auto', gap: 4, padding: 4, borderRadius: 9999, background: 'var(--s2)' }}>
      {opts.map(([v, l]) => {
        const on = v === value
        return (
          <button key={v} role="radio" aria-checked={on} onClick={() => onChange(v)}
            style={{ height: 32, padding: '0 16px', borderRadius: 9999, border: 'none', fontSize: 14, whiteSpace: 'nowrap', cursor: 'pointer',
              background: on ? 'var(--s3)' : 'transparent', color: 'var(--text-1)', fontWeight: on ? 600 : 400 }}>
            {l}
          </button>
        )
      })}
    </div>
  )
}

export function Pill({ children, onClick, kind = 'secondary', size = 32, style, ...rest }) {
  const looks = {
    primary: { background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 600 },
    secondary: { background: 'var(--s3)', color: 'var(--text-1)', fontWeight: 500 },
    outline: { background: 'transparent', color: 'var(--text-1)', boxShadow: 'inset 0 0 0 1px var(--border-strong)' },
    ghost: { background: 'transparent', color: 'var(--text-2)' },
  }
  return (
    <button onClick={onClick} {...rest} style={{ height: size, padding: '0 16px', borderRadius: 9999, border: 'none', fontSize: 14,
      whiteSpace: 'nowrap', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, ...looks[kind], ...style }}>
      {children}
    </button>
  )
}

export function Toast({ text, onUndo, onClose, ms = 6000 }) {
  useEffect(() => { const t = setTimeout(onClose, ms); return () => clearTimeout(t) }, [text, onClose, ms])
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 32, transform: 'translateX(-50%)', zIndex: 300,
      display: 'inline-flex', alignItems: 'center', gap: 12, height: 48, padding: '0 8px 0 16px', borderRadius: 9999,
      background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 14, boxShadow: 'var(--shadow-lg)', maxWidth: 'calc(100vw - 32px)' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
      {onUndo && (
        <button onClick={() => { onUndo(); onClose() }} style={{ height: 32, padding: '0 16px', borderRadius: 9999, border: 'none', cursor: 'pointer',
          background: 'var(--s3)', color: 'var(--text-1)', fontWeight: 600, fontSize: 14 }}>Undo</button>
      )}
    </div>
  )
}

export function Empty({ title, sub, action }) {
  return (
    <div style={{ padding: '48px 24px', borderRadius: 16, border: '1px dashed var(--border-strong)', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 17, fontWeight: 600 }}>{title}</span>
      {sub && <span style={{ fontSize: 14, color: 'var(--text-2)', maxWidth: 420 }}>{sub}</span>}
      {action}
    </div>
  )
}

export function ErrorNote({ children, onRetry }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 12,
      background: 'var(--lose-soft)', color: 'var(--text-1)', fontSize: 14 }}>
      <span style={{ flex: 1 }}>{children}</span>
      {onRetry && <Pill onClick={onRetry}>Try again</Pill>}
    </div>
  )
}
