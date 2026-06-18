import React, { useState, useEffect } from 'react'
import { View, Text } from '@tarojs/components'
import type { JumpScarePoint, PreFeedbackItem } from '@/types'
import { JUMP_SCARE_TYPE_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

interface Props {
  visible: boolean
  jumpScare: JumpScarePoint | null
  onSubmit: (feedback: PreFeedbackItem) => void
  onSkip?: () => void
}

const PreFeedbackModal: React.FC<Props> = ({ visible, jumpScare, onSubmit, onSkip }) => {
  const [expectLevel, setExpectLevel] = useState<number>(0)

  useEffect(() => {
    if (visible) {
      setExpectLevel(0)
    }
  }, [visible, jumpScare?.id])

  const handleSubmit = () => {
    if (!jumpScare || expectLevel === 0) return
    onSubmit({
      jumpScareId: jumpScare.id,
      expectScared: expectLevel,
      timestamp: Date.now()
    })
  }

  if (!visible || !jumpScare) return null

  const typeInfo = JUMP_SCARE_TYPE_MAP[jumpScare.type]
  const levels = [1, 2, 3, 4, 5]
  const labels = ['完全不', '有一点', '一般', '比较怕', '非常怕']

  return (
    <View className={styles.mask}>
      <View className={styles.container}>
        <View className={styles.header}>
          <View className={styles.preBadge}>⚠️ 预判反馈</View>
          <Text className={styles.subtitle}>即将来到跳吓点</Text>
        </View>

        <View className={styles.jsInfo}>
          <View className={styles.typeBadge} style={{ backgroundColor: typeInfo.color }}>
            {typeInfo.label}
          </View>
          {jumpScare.description && (
            <Text className={styles.jsDesc}>{jumpScare.description}</Text>
          )}
          <Text className={styles.timeLabel}>
            距离跳吓还有 <Text className={styles.timeNum}>{formatTime(Math.max(0, jumpScare.time - (jumpScare.preTime || 0)))}</Text>
          </Text>
        </View>

        <Text className={styles.question}>你觉得接下来会有多吓人？</Text>

        <View className={styles.levelRow}>
          {levels.map(level => (
            <View
              key={level}
              className={classnames(styles.levelBtn, expectLevel === level && styles.active)}
              onClick={() => setExpectLevel(level)}
            >
              <Text className={styles.levelNum}>{level}</Text>
              <Text className={styles.levelLabel}>{labels[level - 1]}</Text>
            </View>
          ))}
        </View>

        <View className={styles.footer}>
          <View className={styles.skipBtn} onClick={onSkip}>
            <Text className={styles.skipText}>跳过预判</Text>
          </View>
          <View
            className={classnames(styles.submitBtn, expectLevel === 0 && styles.disabled)}
            onClick={handleSubmit}
          >
            <Text className={styles.submitText}>提交，继续播放</Text>
          </View>
        </View>
      </View>
    </View>
  )
}

export default PreFeedbackModal
