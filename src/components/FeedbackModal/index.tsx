import React, { useState, useEffect } from 'react'
import { View, Text } from '@tarojs/components'
import type { JumpScarePoint, PostFeedbackItem } from '@/types'
import { JUMP_SCARE_TYPE_MAP } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

interface Props {
  visible: boolean
  jumpScare: JumpScarePoint | null
  onSubmit: (feedback: PostFeedbackItem) => void
}

const FeedbackModal: React.FC<Props> = ({ visible, jumpScare, onSubmit }) => {
  const [scared, setScared] = useState<boolean | null>(null)
  const [wantContinue, setWantContinue] = useState<boolean | null>(null)
  const [isCheap, setIsCheap] = useState<boolean | null>(null)
  const [affectStory, setAffectStory] = useState<boolean | null>(null)

  useEffect(() => {
    if (visible) {
      setScared(null)
      setWantContinue(null)
      setIsCheap(null)
      setAffectStory(null)
    }
  }, [visible, jumpScare?.id])

  const canSubmit = scared !== null && wantContinue !== null && isCheap !== null && affectStory !== null

  const handleSubmit = () => {
    if (!jumpScare || !canSubmit) return
    const feedback: PostFeedbackItem = {
      jumpScareId: jumpScare.id,
      scared: scared!,
      wantContinue: wantContinue!,
      isCheap: isCheap!,
      affectStory: affectStory!,
      timestamp: Date.now()
    }
    console.log('[FeedbackModal] submit post feedback:', feedback)
    onSubmit(feedback)
  }

  if (!visible || !jumpScare) return null

  const typeInfo = JUMP_SCARE_TYPE_MAP[jumpScare.type]

  const renderBoolBtn = (
    value: boolean | null,
    onChange: (v: boolean) => void,
    yesLabel: string,
    noLabel: string
  ) => (
    <View className={styles.btnGroup}>
      <View
        className={classnames(styles.optionBtn, value === true && styles.activeYes)}
        onClick={() => onChange(true)}
      >
        <Text className={styles.optionText}>{yesLabel}</Text>
      </View>
      <View
        className={classnames(styles.optionBtn, value === false && styles.activeNo)}
        onClick={() => onChange(false)}
      >
        <Text className={styles.optionText}>{noLabel}</Text>
      </View>
    </View>
  )

  return (
    <View className={styles.mask}>
      <View className={styles.container}>
        <View className={styles.header}>
          <View className={styles.typeBadge} style={{ backgroundColor: typeInfo.color }}>
            {typeInfo.label}
          </View>
          {jumpScare.description && (
            <Text className={styles.jsDesc}>{jumpScare.description}</Text>
          )}
        </View>
        <Text className={styles.title}>跳吓感受反馈</Text>

        <View className={styles.question}>
          <Text className={styles.qText}>1. 刚才有被吓到吗？</Text>
          {renderBoolBtn(scared, setScared, '吓到了', '还好')}
        </View>

        <View className={styles.question}>
          <Text className={styles.qText}>2. 还想继续玩下去吗？</Text>
          {renderBoolBtn(wantContinue, setWantContinue, '想继续', '不想了')}
        </View>

        <View className={styles.question}>
          <Text className={styles.qText}>3. 这个跳吓是否觉得廉价？</Text>
          {renderBoolBtn(isCheap, setIsCheap, '很廉价', '很到位')}
        </View>

        <View className={styles.question}>
          <Text className={styles.qText}>4. 会影响对剧情的理解吗？</Text>
          {renderBoolBtn(affectStory, setAffectStory, '有影响', '不影响')}
        </View>

        <View className={styles.footer}>
          <View
            className={classnames(styles.submitBtn, !canSubmit && styles.disabled)}
            onClick={handleSubmit}
          >
            <Text className={styles.submitText}>提交反馈，继续观看</Text>
          </View>
        </View>
      </View>
    </View>
  )
}

export default FeedbackModal
