import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'

export function useIdeas() {
  const [ideas,   setIdeas]   = useState([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    setLoading(true)
    if (!supabase) { setLoading(false); return }
    const { data } = await supabase
      .from('ideas')
      .select('*')
      .order('created_at', { ascending: false })
    setIdeas(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const addIdea = useCallback(async (idea) => {
    const newIdea = {
      ...idea,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      status: 'raw',
    }
    setIdeas(prev => [newIdea, ...prev])
    if (!supabase) return newIdea
    const { data } = await supabase.from('ideas').insert(idea).select().single()
    if (data) setIdeas(prev => [data, ...prev.filter(i => i.id !== newIdea.id)])
    return data ?? newIdea
  }, [])

  const updateIdea = useCallback(async (id, fields) => {
    setIdeas(prev => prev.map(i => i.id === id ? { ...i, ...fields } : i))
    if (!supabase) return
    await supabase.from('ideas').update(fields).eq('id', id)
  }, [])

  const deleteIdea = useCallback(async (id) => {
    setIdeas(prev => prev.filter(i => i.id !== id))
    if (!supabase) return
    await supabase.from('ideas').delete().eq('id', id)
  }, [])

  return { ideas, loading, addIdea, updateIdea, deleteIdea, refresh: fetch }
}
