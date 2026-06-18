import React, { createContext, useContext, useState, useMemo, useEffect, ReactNode } from 'react'
import Taro from '@tarojs/taro'
import type { TestSession, PlayerType, JumpScareFeedback, PreFeedbackItem, PostFeedbackItem } from '@/types'
import { mockTestSessions, STORAGE_KEY_SESSIONS, STORAGE_KEY_PLAYER_TYPE } from '@/data/mockData'

interface AppContextValue {
  sessions: TestSession[]
  currentPlayerType: PlayerType | null
  setCurrentPlayerType: (type: PlayerType | null) => void
  addSession: (session: TestSession) => void
  updateSession: (id: string, data: Partial<TestSession>) => void
  getSessionById: (id: string) => TestSession | undefined
  addPlayerResult: (sessionId: string, playerType: PlayerType, feedbacks: JumpScareFeedback[]) => void
}

const AppContext = createContext<AppContextValue | null>(null)

const loadSessionsFromStorage = (): TestSession[] => {
  try {
    const data = Taro.getStorageSync(STORAGE_KEY_SESSIONS)
    if (data && Array.isArray(data) && data.length > 0) {
      console.log('[AppContext] loaded sessions from storage:', data.length)
      return data as TestSession[]
    }
  } catch (e) {
    console.error('[AppContext] load sessions error:', e)
  }
  return mockTestSessions
}

const loadPlayerTypeFromStorage = (): PlayerType | null => {
  try {
    const data = Taro.getStorageSync(STORAGE_KEY_PLAYER_TYPE)
    if (data && ['veteran', 'newbie', 'story'].includes(data)) {
      return data as PlayerType
    }
  } catch (e) {
    console.error('[AppContext] load player type error:', e)
  }
  return null
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<TestSession[]>(() => loadSessionsFromStorage())
  const [currentPlayerType, setCurrentPlayerTypeState] = useState<PlayerType | null>(() => loadPlayerTypeFromStorage())

  useEffect(() => {
    try {
      Taro.setStorageSync(STORAGE_KEY_SESSIONS, sessions)
      console.log('[AppContext] sessions saved to storage, count:', sessions.length)
    } catch (e) {
      console.error('[AppContext] save sessions error:', e)
    }
  }, [sessions])

  const setCurrentPlayerType = (type: PlayerType | null) => {
    setCurrentPlayerTypeState(type)
    try {
      if (type) {
        Taro.setStorageSync(STORAGE_KEY_PLAYER_TYPE, type)
      } else {
        Taro.removeStorageSync(STORAGE_KEY_PLAYER_TYPE)
      }
    } catch (e) {
      console.error('[AppContext] save player type error:', e)
    }
  }

  const addSession = (session: TestSession) => {
    setSessions(prev => [session, ...prev])
    console.log('[AppContext] addSession:', session.id, session.title)
  }

  const updateSession = (id: string, data: Partial<TestSession>) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))
    console.log('[AppContext] updateSession:', id)
  }

  const getSessionById = (id: string) => sessions.find(s => s.id === id)

  const addPlayerResult = (sessionId: string, playerType: PlayerType, feedbacks: JumpScareFeedback[]) => {
    setSessions(prev => prev.map(s => {
      if (s.id !== sessionId) return s
      return {
        ...s,
        results: [...s.results, { playerType, feedbacks, completedAt: Date.now() }]
      }
    }))
    console.log('[AppContext] addPlayerResult:', sessionId, playerType, 'feedbacks:', feedbacks.length)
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
