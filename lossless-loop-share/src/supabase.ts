import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key && !url.includes('YOUR_PROJECT'))
export const supabase = isConfigured ? createClient(url!, key!) : null

export type Track = {
  id: string
  title: string
  storage_path: string
  duration_seconds: number
  file_size_bytes: number
  created_at: string
}
