import React, { useState, useMemo } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import { useAppContext } from '@/store/AppContext'
import TestCard from '@/components/TestCard'
import type { TestSession } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

type FilterType = 'all' | 'testing' | 'completed' | 'draft'

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'testing', label: '测试中' },
  { key: 'completed', label: '已完成' },
  { key: 'draft', label: '草稿' }
]

const isVideoReusable = (s: TestSession): boolean => {
  if (!s.videoUrl) return false
  if (s.videoUrl.startsWith('http://') || s.videoUrl.startsWith('https://')) return true
  return s.videoSaveMethod === 'saveFile' || s.videoSaveMethod === 'copyFile'
}

const HomePage: React.FC = () => {
  const { sessions } = useAppContext()
  const [filter, setFilter] = useState<FilterType>('all')

  const visibleSessions = useMemo(() => {
    return sessions.filter(s => {
      if (s.status === 'draft') return true
      if (s.status === 'testing' && !isVideoReusable(s)) return false
      return true
    })
  }, [sessions])

  const filteredSessions = filter === 'all'
    ? visibleSessions
    : visibleSessions.filter(s => s.status === filter)

  const stats = {
    total: visibleSessions.length,
    testing: visibleSessions.filter(s => s.status === 'testing').length,
    completed: visibleSessions.filter(s => s.status === 'completed').length
  }

  return (
    <ScrollView scrollY className="pageContainer">
      <View className={styles.header}>
        <Text className={styles.greeting}>欢迎来到恐怖试片室 👻</Text>
        <Text className={styles.subtitle}>测试你的跳吓镜头，让发行前的恐惧更精准</Text>
        <View className={styles.statRow}>
          <View className={styles.statCard}>
            <Text className={styles.statNum}>{stats.total}</Text>
            <Text className={styles.statLabel}>总测试数</Text>
          </View>
          <View className={styles.statCard}>
            <Text className={styles.statNum}>{stats.testing}</Text>
            <Text className={styles.statLabel}>进行中</Text>
          </View>
          <View className={styles.statCard}>
            <Text className={styles.statNum}>{stats.completed}</Text>
            <Text className={styles.statLabel}>已完成</Text>
          </View>
        </View>
      </View>

      <View className={styles.filterBar}>
        {FILTERS.map(f => (
          <View
            key={f.key}
            className={classnames(styles.filterChip, filter === f.key && styles.active)}
            onClick={() => setFilter(f.key)}
          >
            <Text className={styles.filterText}>{f.label}</Text>
          </View>
        ))}
      </View>

      <Text className={styles.sectionTitle}>测试列表</Text>

      {filteredSessions.length === 0 ? (
        <View className={styles.emptyState}>
          <Text className={styles.emptyIcon}>🎬</Text>
          <Text className={styles.emptyText}>暂无测试数据</Text>
        </View>
      ) : (
        filteredSessions.map((session: TestSession) => (
          <TestCard key={session.id} session={session} />
        ))
      )}
    </ScrollView>
  )
}

export default HomePage
