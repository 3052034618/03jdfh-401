import React, { useState, useEffect, useRef, useMemo } from 'react'
import { View, Text, Video } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import PreFeedbackModal from '@/components/PreFeedbackModal'
import FeedbackModal from '@/components/FeedbackModal'
import type {
  JumpScarePoint,
  PlayerType,
  TestSession,
  JumpScareFeedback,
  PreFeedbackItem,
  PostFeedbackItem
} from '@/types'
import { JUMP_SCARE_TYPE_MAP, PLAYER_TYPE_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const PLAYER_TYPES: PlayerType[] = ['veteran', 'newbie', 'story']

type ModalState = 'none' | 'pre' | 'post'

const PlayPage: React.FC = () => {
  const router = useRouter()
  const id = router.params.id
  const { getSessionById, currentPlayerType, setCurrentPlayerType, addPlayerResult } = useAppContext()

  const session: TestSession | undefined = useMemo(() => getSessionById(id || ''), [id, getSessionById])

  const [selectedType, setSelectedType] = useState<PlayerType | null>(currentPlayerType)
  const [started, setStarted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [feedbacks, setFeedbacks] = useState<JumpScareFeedback[]>([])
  const [modalState, setModalState] = useState<ModalState>('none')
  const [currentJumpScare, setCurrentJumpScare] = useState<JumpScarePoint | null>(null)
  const [allDone, setAllDone] = useState(false)

  const videoRef = useRef<any>(null)
  const preTriggeredRef = useRef<Set<string>>(new Set())
  const postTriggeredRef = useRef<Set<string>>(new Set())

  const findFeedback = (jsId: string): JumpScareFeedback | undefined =>
    feedbacks.find(f => f.jumpScareId === jsId)

  useEffect(() => {
    if (!session) return
    if (modalState !== 'none') return
    if (!started) return

    const sorted = [...session.jumpScares].sort((a, b) => a.time - b.time)

    for (const js of sorted) {
      const preTime = js.preTime ?? Math.max(0, js.time - 3)

      if (
        currentTime >= preTime &&
        currentTime < preTime + 1.5 &&
        !preTriggeredRef.current.has(js.id)
      ) {
        preTriggeredRef.current.add(js.id)
        setCurrentJumpScare(js)
        setModalState('pre')
        try { videoRef.current?.pause?.() } catch (e) { console.error('[PlayPage] pause error:', e) }
        return
      }

      if (
        currentTime >= js.time &&
        currentTime < js.time + 1.5 &&
        !postTriggeredRef.current.has(js.id)
      ) {
        postTriggeredRef.current.add(js.id)
        setCurrentJumpScare(js)
        setModalState('post')
        try { videoRef.current?.pause?.() } catch (e) { console.error('[PlayPage] pause error:', e) }
        return
      }
    }

    const postCount = feedbacks.filter(f => f.post).length
    if (
      (currentTime >= session.duration - 1 || postCount >= session.jumpScares.length) &&
      postCount >= session.jumpScares.length &&
      !allDone
    ) {
      setAllDone(true)
    }
  }, [currentTime, session, modalState, started, feedbacks.length, allDone])

  const handlePreSubmit = (preFeedback: PreFeedbackItem) => {
    setFeedbacks(prev => {
      const existing = prev.find(f => f.jumpScareId === preFeedback.jumpScareId)
      if (existing) {
        return prev.map(f => f.jumpScareId === preFeedback.jumpScareId
          ? { ...f, pre: preFeedback }
          : f
        )
      }
      return [...prev, { jumpScareId: preFeedback.jumpScareId, pre: preFeedback }]
    })
    setModalState('none')
    setCurrentJumpScare(null)
    try { videoRef.current?.play?.() } catch (e) { console.error('[PlayPage] play error:', e) }
  }

  const handlePreSkip = () => {
    setModalState('none')
    setCurrentJumpScare(null)
    try { videoRef.current?.play?.() } catch (e) { console.error('[PlayPage] play skip error:', e) }
  }

  const handlePostSubmit = (postFeedback: PostFeedbackItem) => {
    setFeedbacks(prev => {
      const existing = prev.find(f => f.jumpScareId === postFeedback.jumpScareId)
      if (existing) {
        return prev.map(f => f.jumpScareId === postFeedback.jumpScareId
          ? { ...f, post: postFeedback }
          : f
        )
      }
      return [...prev, { jumpScareId: postFeedback.jumpScareId, post: postFeedback }]
    })
    setModalState('none')
    setCurrentJumpScare(null)
    try { videoRef.current?.play?.() } catch (e) { console.error('[PlayPage] play post error:', e) }

    const postCount = feedbacks.filter(f => f.post).length + 1
    if (postCount >= (session?.jumpScares.length || 0)) {
      setTimeout(() => setAllDone(true), 500)
    }
  }

  const handleStart = () => {
    if (!selectedType) {
      Taro.showToast({ title: '请先选择玩家类型', icon: 'none' })
      return
    }
    setCurrentPlayerType(selectedType)
    setStarted(true)
    preTriggeredRef.current = new Set()
    postTriggeredRef.current = new Set()
    setFeedbacks([])
    try { videoRef.current?.play?.() } catch (e) { console.error('[PlayPage] start play error:', e) }
  }

  const handleFinish = () => {
    if (selectedType && id && feedbacks.length > 0) {
      addPlayerResult(id, selectedType, feedbacks)
    }
    Taro.showToast({ title: '测试完成，感谢参与！', icon: 'success' })
    setTimeout(() => {
      Taro.switchTab({ url: '/pages/home/index' })
    }, 1200)
  }

  const handleBack = () => {
    Taro.navigateBack()
  }

  if (!session) {
    return (
      <View className={styles.page}>
        <View className={styles.navBar}>
          <View className={styles.backBtn} onClick={handleBack}>‹</View>
          <Text className={styles.navTitle}>测试不存在</Text>
        </View>
        <View style={{ padding: 80, textAlign: 'center' }}>
          <Text style={{ fontSize: 80, opacity: 0.3, display: 'block', marginBottom: 16 }}>😵</Text>
          <Text style={{ fontSize: 28, color: '#64748B' }}>未找到该测试</Text>
        </View>
      </View>
    )
  }

  const preCount = feedbacks.filter(f => f.pre).length
  const postCount = feedbacks.filter(f => f.post).length
  const totalJs = session.jumpScares.length
  const overallProgress = totalJs > 0 ? (preCount + postCount) / (totalJs * 2) : 0

  return (
    <View className={styles.page}>
      <View className={styles.navBar}>
        <View className={styles.backBtn} onClick={handleBack}>‹</View>
        <Text className={styles.navTitle}>{session.title}</Text>
        {started && selectedType && (
          <View className={styles.playerTypeBadge}>
            {PLAYER_TYPE_MAP[selectedType].label}
          </View>
        )}
      </View>

      <View className={styles.videoWrap}>
        <Video
          ref={videoRef}
          className={styles.video}
          src={session.videoUrl}
          controls={!started}
          autoplay={false}
          showCenterPlayBtn
          objectFit="contain"
          onTimeUpdate={(e: any) => {
            const t = e.detail?.currentTime ?? 0
            setCurrentTime(t)
          }}
          onEnded={() => {
            const postCnt = feedbacks.filter(f => f.post).length
            if (postCnt >= session.jumpScares.length) {
              setAllDone(true)
            }
          }}
          onError={(e) => console.error('[PlayPage] video error:', e)}
        />
      </View>

      <View className={styles.content}>
        <Text className={styles.testTitle}>{session.title}</Text>
        <Text className={styles.testDesc}>{session.description}</Text>

        {!started ? (
          <>
            <View className={styles.typeSelectCard}>
              <Text className={styles.typeSelectTitle}>请选择你的玩家类型</Text>
              <View className={styles.typeOptions}>
                {PLAYER_TYPES.map(type => {
                  const info = PLAYER_TYPE_MAP[type]
                  return (
                    <View
                      key={type}
                      className={classnames(styles.typeOption, selectedType === type && styles.active)}
                      onClick={() => setSelectedType(type)}
                    >
                      <View className={styles.typeDot} style={{ backgroundColor: info.color }} />
                      <View>
                        <Text className={styles.typeLabel}>{info.label}</Text>
                        <Text style={{ fontSize: 22, color: '#64748B', marginTop: 4 }}>{info.desc}</Text>
                      </View>
                    </View>
                  )
                })}
              </View>
            </View>

            <View className={styles.infoCard}>
              <Text className={styles.infoTitle}>
                <Text className={styles.infoIcon}>🎧</Text>测试准备提示
              </Text>
              <Text className={styles.infoText}>
                请佩戴耳机并在安静环境下进行测试。视频中共有 {session.jumpScares.length} 处跳吓点，每处跳吓前有预判反馈、跳吓后有感受反馈，请如实填写你的感受。
              </Text>
            </View>

            <View
              className={classnames(styles.actionBtn, !selectedType && styles.disabled)}
              onClick={handleStart}
            >
              <Text className={styles.actionBtnText}>开始观看并测试</Text>
            </View>
          </>
        ) : allDone ? (
          <>
            <View className={styles.doneCard}>
              <Text className={styles.doneIcon}>🎉</Text>
              <Text className={styles.doneTitle}>测试完成！</Text>
              <Text className={styles.doneText}>
                感谢你参与本次跳吓测试，你的反馈将帮助开发者打造更优质的恐怖游戏体验。
              </Text>
            </View>
            <View className={styles.actionBtn} onClick={handleFinish}>
              <Text className={styles.actionBtnText}>提交并返回</Text>
            </View>
          </>
        ) : (
          <>
            <View className={styles.progressCard}>
              <View className={styles.progressHeader}>
                <Text className={styles.progressTitle}>测试进度</Text>
                <Text className={styles.progressCount}>
                  预判 {preCount}/{totalJs} · 感受 {postCount}/{totalJs}
                </Text>
              </View>
              <View className={styles.progressBar}>
                <View className={styles.progressFill} style={{ width: `${overallProgress * 100}%` }} />
              </View>
              <View className={styles.progressLegend}>
                <View className={styles.legendItem}>
                  <View className={styles.legendDot} style={{ backgroundColor: '#F59E0B' }} />
                  <Text className={styles.legendText}>预判</Text>
                </View>
                <View className={styles.legendItem}>
                  <View className={styles.legendDot} style={{ backgroundColor: '#7C3AED' }} />
                  <Text className={styles.legendText}>感受</Text>
                </View>
                <View className={styles.legendItem}>
                  <View className={styles.legendDot} style={{ backgroundColor: '#334155' }} />
                  <Text className={styles.legendText}>未完成</Text>
                </View>
              </View>
              <View className={styles.jsList}>
                {session.jumpScares.map(js => {
                  const info = JUMP_SCARE_TYPE_MAP[js.type]
                  const fb = findFeedback(js.id)
                  const hasPre = !!fb?.pre
                  const hasPost = !!fb?.post
                  const status = hasPost ? 'post' : hasPre ? 'pre' : 'none'
                  return (
                    <View
                      key={js.id}
                      className={classnames(
                        styles.jsMiniTag,
                        status === 'post' && styles.donePost,
                        status === 'pre' && styles.donePre,
                        status === 'none' && styles.pending
                      )}
                      style={{ borderColor: info.color }}
                    >
                      <Text className={styles.jsTagTime}>{formatTime(js.time)}</Text>
                      <View className={styles.jsTagBadge}>
                        {hasPre && <Text className={styles.jsBadgePre}>预</Text>}
                        {hasPost && <Text className={styles.jsBadgePost}>感</Text>}
                        {!hasPre && !hasPost && <Text className={styles.jsBadgeNone}>待</Text>}
                      </View>
                    </View>
                  )
                })}
              </View>
            </View>

            <View className={styles.infoCard}>
              <Text className={styles.infoTitle}>
                <Text className={styles.infoIcon}>⏱️</Text>当前播放时间
              </Text>
              <Text className={styles.infoText}>
                {formatTime(currentTime)} / {formatTime(session.duration)}
              </Text>
            </View>

            <View
              className={styles.secondaryAction}
              onClick={() => setAllDone(true)}
            >
              <Text className={styles.secondaryActionText}>提前结束测试</Text>
            </View>
          </>
        )}
      </View>

      <PreFeedbackModal
        visible={modalState === 'pre'}
        jumpScare={currentJumpScare}
        onSubmit={handlePreSubmit}
        onSkip={handlePreSkip}
      />

      <FeedbackModal
        visible={modalState === 'post'}
        jumpScare={currentJumpScare}
        onSubmit={handlePostSubmit as any}
      />
    </View>
  )
}

export default PlayPage
