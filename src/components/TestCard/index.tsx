import React from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import type { TestSession } from '@/types'
import { formatDate, formatTime, JUMP_SCARE_TYPE_MAP } from '@/types'
import ResultTagComponent from '@/components/ResultTag'
import styles from './index.module.scss'
import classnames from 'classnames'

interface Props {
  session: TestSession
  onClick?: () => void
  mode?: 'home' | 'result'
}

const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: '草稿', color: '#64748B', bg: 'rgba(100, 116, 139, 0.15)' },
  testing: { label: '测试中', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.15)' },
  completed: { label: '已完成', color: '#10B981', bg: 'rgba(16, 185, 129, 0.15)' }
}

const TestCard: React.FC<Props> = ({ session, onClick, mode = 'home' }) => {
  const statusInfo = STATUS_MAP[session.status]

  const handleClick = () => {
    if (onClick) {
      onClick()
      return
    }
    if (mode === 'home' && session.status !== 'draft') {
      Taro.navigateTo({ url: `/pages/play/index?id=${session.id}` })
    } else if (mode === 'result') {
      Taro.switchTab({ url: '/pages/result/index' })
    }
  }

  return (
    <View className={styles.card} onClick={handleClick}>
      <View className={styles.coverWrap}>
        <Image className={styles.cover} src={session.coverUrl} mode="aspectFill" />
        <View className={styles.overlay}>
          <View className={styles.statusTag} style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}>
            {statusInfo.label}
          </View>
          <View className={styles.duration}>
            <Text>{formatTime(session.duration)}</Text>
          </View>
        </View>
      </View>
      <View className={styles.content}>
        <Text className={styles.title}>{session.title}</Text>
        <Text className={styles.desc}>{session.description}</Text>
        <View className={styles.meta}>
          <View className={styles.metaLeft}>
            <View className={styles.jumpBadge}>
              <Text className={styles.jumpNum}>{session.jumpScares.length}</Text>
              <Text className={styles.jumpLabel}>处跳吓</Text>
            </View>
            {session.results.length > 0 && (
              <Text className={styles.playerCount}>{session.results.length} 人已测试</Text>
            )}
          </View>
          <Text className={styles.date}>{formatDate(session.createdAt)}</Text>
        </View>
        {session.tags && session.tags.length > 0 && (
          <View className={styles.tagRow}>
            {session.tags.map(tag => (
              <ResultTagComponent key={tag} tag={tag} size="sm" />
            ))}
          </View>
        )}
        <View className={styles.typeRow}>
          {Array.from(new Set(session.jumpScares.map(j => j.type))).map(type => (
            <View
              key={type}
              className={styles.typeTag}
              style={{ borderColor: JUMP_SCARE_TYPE_MAP[type].color, color: JUMP_SCARE_TYPE_MAP[type].color }}
            >
              {JUMP_SCARE_TYPE_MAP[type].label}
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

export default TestCard
