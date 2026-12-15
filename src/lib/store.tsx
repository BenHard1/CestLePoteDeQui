import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from './supabase'
import type { Action, Category, Defense, Profile } from './types'

type Store = {
  session: Session | null
  loadingSession: boolean
  me: Profile | null
  loadingProfile: boolean
  members: Profile[]
  categories: Category[]
  actions: Action[]
  defenses: Record<string, Defense>
  memberById: (id: string) => Profile | undefined
  categoryById: (id: string) => Category | undefined
  refresh: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [me, setMe] = useState<Profile | null>(null)
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [members, setMembers] = useState<Profile[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [actions, setActions] = useState<Action[]>([])
  const [defenses, setDefenses] = useState<Record<string, Defense>>({})

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoadingSession(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setMe(null)
      return
    }
    setLoadingProfile(true)
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setMe(data)
    setLoadingProfile(false)
  }, [userId])

  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  const refresh = useCallback(async () => {
    if (!me) return
    const [m, c, a, d] = await Promise.all([
      supabase.from('profiles').select('*').order('display_name'),
      supabase.from('categories').select('*').order('position').order('created_at'),
      supabase.from('actions').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('defenses').select('*'),
    ])
    if (m.data) setMembers(m.data)
    if (c.data) setCategories(c.data)
    if (a.data) setActions(a.data.map((x) => ({ ...x, final_score: x.final_score === null ? null : Number(x.final_score) })))
    if (d.data) setDefenses(Object.fromEntries(d.data.map((x: Defense) => [x.action_id, x])))
  }, [me])

  useEffect(() => {
    if (!me) return
    refresh()
    let timer: number | undefined
    const later = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(refresh, 300)
    }
    const channel = supabase
      .channel('group')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'actions' }, later)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'defenses' }, later)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, later)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, later)
      .subscribe()
    const onFocus = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onFocus)
      supabase.removeChannel(channel)
    }
  }, [me, refresh])

  const value = useMemo<Store>(() => {
    const mIndex = new Map(members.map((m) => [m.id, m]))
    const cIndex = new Map(categories.map((c) => [c.id, c]))
    return {
      session,
      loadingSession,
      me,
      loadingProfile,
      members,
      categories,
      actions,
      defenses,
      memberById: (id) => mIndex.get(id),
      categoryById: (id) => cIndex.get(id),
      refresh,
      refreshProfile,
    }
  }, [session, loadingSession, me, loadingProfile, members, categories, actions, defenses, refresh, refreshProfile])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider manquant')
  return s
}
