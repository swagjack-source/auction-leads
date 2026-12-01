import { useEffect, useReducer, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import AuthLogic from './AuthLogic'
import { renderDesign } from './AuthView'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import logger from '../lib/logger'
import './auth.css'

const cache = new Map()
function css(str) {
  if (!str) return undefined
  let o = cache.get(str)
  if (o) return o
  o = {}
  for (const decl of String(str).split(';')) {
    const i = decl.indexOf(':')
    if (i < 0) continue
    const k = decl.slice(0, i).trim(), val = decl.slice(i + 1).trim()
    if (!k || val === '' || val === 'undefined' || val === 'null') continue
    o[k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = val
  }
  cache.set(str, o)
  return o
}
const attr = (x) => (x === false || x == null ? undefined : x === true ? 'true' : x)
const n = (x) => (x == null || x === false ? '' : x)
const val = (id) => (document.getElementById(id)?.value || '').trim()
const ACCESS = (inv) => inv.is_admin ? 'Full access' : inv.role === 'manager' ? 'Manager' : inv.role === 'owner' ? 'Full access' : 'Crew'

// mode: 'signin' | 'invite' | 'reset'
export default function AuthApp({ mode = 'signin' }) {
  const { session } = useAuth()
  const [, force] = useReducer(x => x + 1, 0)
  const [live, setLive] = useState({ email: '', reset: mode === 'reset' })
  const [note, setNote] = useState(null)
  const [inviteBad, setInviteBad] = useState(null)
  const ref = useRef(null)
  const token = mode === 'invite' ? new URLSearchParams(window.location.hash.slice(1)).get('token') : null

  if (!ref.current) {
    const inst = new AuthLogic({})
    let saved = {}
    try { saved = JSON.parse(localStorage.getItem('hb-view') || '{}') } catch { /* ignore */ }
    Object.assign(inst.state, { scr: mode === 'signin' ? 'signin' : 'invite', theme: saved.theme || null, easy: !!saved.easy })
    inst._onChange = force
    ref.current = inst
  }
  const inst = ref.current

  // Accept-invite: load who invited them
  useEffect(() => {
    if (mode !== 'invite') return
    if (!token) { setInviteBad('This invite link isn’t complete. Ask your franchise owner to send it again.'); return }
    supabase.rpc('get_invite_by_token', { invite_token: token }).then(({ data }) => {
      if (!data) return setInviteBad('This invite link isn’t valid. Ask your franchise owner to send a new one.')
      if (data.accepted_at) return setInviteBad('This invite was already used. Sign in instead.')
      if (new Date(data.expires_at) < new Date()) return setInviteBad('This invite has expired. Ask your franchise owner to send a new one.')
      if (!data.email) { window.location.href = `/classic/join#token=${token}`; return }
      const days = Math.max(1, Math.ceil((new Date(data.expires_at) - Date.now()) / 86400000))
      setLive(l => ({ ...l, invite: { inviter: data.organization_name, org: 'Invited you to Homebase', access: ACCESS(data), name: '', email: data.email, expires: `This invite expires in ${days} day${days === 1 ? '' : 's'}.` } }))
    })
  }, [mode, token])

  // After signing up through an invite, join the franchise
  useEffect(() => {
    if (mode !== 'invite' || !session || !live.invite) return
    supabase.rpc('accept_invite', { invite_token: token }).then(({ data }) => {
      if (data?.error === 'email_mismatch') {
        setNote(`This invite was sent to ${live.invite.email}. Sign in with that address.`)
        supabase.auth.signOut()
        return
      }
      window.location.href = '/'
    })
  }, [mode, session, live.invite, token])

  // keep the design's Easy viewing / theme in sync with the app
  inst._onChange = () => {
    try {
      const prev = JSON.parse(localStorage.getItem('hb-view') || '{}')
      localStorage.setItem('hb-view', JSON.stringify({ ...prev, easy: inst.state.easy, theme: inst.state.theme }))
    } catch { /* ignore */ }
    force()
  }

  const onAction = async (name) => {
    setNote(null)
    try {
      if (name === 'signIn') {
        const email = val('hb-signin-email'), password = document.getElementById('hb-signin-pw')?.value || ''
        if (!email || !password) return inst.setState({ err: true, errMsg: 'Type your email and password.' })
        inst.setState({ busy: true, err: false })
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        inst.setState({ busy: false })
        if (error) inst.setState({ err: true, errMsg: /invalid/i.test(error.message) ? 'That email and password don’t match. Try again, or reset it.' : error.message })
        return
      }
      if (name === 'forgot' || name === 'resend') {
        const email = name === 'resend' ? inst.state.sentTo : val('hb-forgot-email')
        if (!email) { setNote('Type the email you sign in with.'); return }
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset` })
        if (error) throw error
        inst.setState(name === 'resend' ? { resent: true } : { scr: 'sent', sentTo: email })
        return
      }
      if (name === 'join' || name === 'resetPw') {
        const password = document.getElementById('hb-invite-pw')?.value || ''
        if (password.length < 8) { setNote('Your password needs at least 8 characters.'); return }
        inst.setState({ busy: true })
        if (name === 'resetPw') {
          const { error } = await supabase.auth.updateUser({ password })
          inst.setState({ busy: false })
          if (error) throw error
          window.location.href = '/'
          return
        }
        const full = val('hb-invite-name')
        if (!full) { inst.setState({ busy: false }); setNote('Type your name.'); return }
        const { data, error } = await supabase.auth.signUp({
          email: live.invite.email, password,
          options: { data: { skip_org_creation: 'true', full_name: full } },
        })
        inst.setState({ busy: false })
        if (error) throw error
        if (!data.session) setNote('Check your email to confirm your address, then open this invite link again.')
      }
    } catch (e) {
      logger.error('Auth action failed', e)
      inst.setState({ busy: false })
      setNote(e?.message || 'Something went wrong. Try again.')
    }
  }

  if (session && mode === 'signin') return <Navigate to="/" replace />

  inst.props = { live: { ...live, email: live.email }, onAction }
  if (inviteBad) inst.state.scr = 'signin'
  const v = inst.renderVals()
  return (
    <>
      {renderDesign(v, css, attr, n)}
      {(note || inviteBad) && (
        <div role="alert" style={{ position: 'fixed', left: '50%', top: 24, transform: 'translateX(-50%)', zIndex: 50, maxWidth: 420, padding: '12px 16px', borderRadius: 12,
          background: v.t.s1, color: v.t.text1, border: `1px solid ${v.t.border}`, boxShadow: v.t.shadow, fontSize: 14, lineHeight: '20px' }}>
          {note || inviteBad}
        </div>
      )}
    </>
  )
}
