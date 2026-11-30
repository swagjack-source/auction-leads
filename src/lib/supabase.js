import { createClient } from '@supabase/supabase-js'
import { demoClient } from './demoClient'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

// VITE_DEMO=1 runs the app on in-memory sample data (no database calls).
export const isDemo = import.meta.env.VITE_DEMO === '1'

export const supabase = isDemo
  ? demoClient
  : createClient(supabaseUrl, supabaseAnonKey)
