// iOS-style switch used in the sidebar and settings.
export default function Toggle({ on }) {
  return (
    <span aria-hidden="true" style={{
      position: 'relative', width: 44, height: 24, flex: 'none', borderRadius: 9999,
      background: on ? 'var(--accent)' : 'var(--s3)', transition: 'background 180ms var(--ease)',
    }}>
      <span style={{
        position: 'absolute', top: 2, left: on ? 22 : 2, width: 20, height: 20,
        borderRadius: 9999, background: '#fff', transition: 'left 180ms var(--ease)',
      }} />
    </span>
  )
}
