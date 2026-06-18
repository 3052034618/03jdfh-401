import React, { createContext, useContext, useState, useMemo, ReactNode } from 'react'
import type { TestSession, PlayerType } from '@/types'
import { mockTestSessions } from '@/data/mockData'

interface AppContextValue {
  sessions: TestSession[]
  currentPlayerType: PlayerType | null
  setCurrentPlayerType: (type: PlayerType | null) => void
  addSession: (session: TestSession) => void
  updateSession: (id: string, data: Partial<TestSession>) => void
  getSessionById: (id: string) => TestSession | undefined
  addPlayerResult: (sessionId: string, playerType: PlayerType, feedbacks: any[]) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<TestSession[]>(mockTestSessions)
  const [currentPlayerType, setCurrentPlayerType] = useState<PlayerType | null>(null)

  const addSession = (session: TestSession) => {
    setSessions(prev => [session, ...prev])
    console.log('[AppContext] addSession:', session.id, session.title)
  }

  const updateSession = (id: string, data: Partial<TestSession>) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))
    console.log('[AppContext] updateSession:', id)
  }

  const getSessionById = (id: string) => sessions.find(s => s.id === id)

  const addPlayerResult = (sessionId: string, playerType: PlayerType, feedbacks: any[]) => {
    setSessions(prev => prev.map(s => {
      if (s.id !== sessionId) return s
      return {
        ...s,
        results: [...s.results, { playerType, feedbacks, completedAt: Date.now() }]
      }
    }))
    console.log('[AppContext] addPlayerResult:', sessionId, playerType)
  }

  const value = useMemo(() => ({
    sessions,
    currentPlayerType,
    setCurrentPlayerType,
    addSession,
    updateSession,
    getSessionById,
    addPlayerResult
  }), [sessions, currentPlayerType])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const useAppContext = (): AppContextValue => {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useAppContext must be used within AppProvider')
  return ctx
}
