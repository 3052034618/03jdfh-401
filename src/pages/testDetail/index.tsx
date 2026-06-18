import React, { useState, useRef, useMemo, useEffect } from 'react'
import { View, Text, Video, ScrollView } from '@tarojs/components'
import Taro, { useRouter, useDidShow } from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import ResultTagComponent from '@/components/ResultTag'
import type { PlayerType, TestSession, ResultTag } from '@/types'
import { PLAYER_TYPE_MAP, JUMP_SCARE_TYPE_MAP, RESULT_TAG_MAP, formatTime, formatDate } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: '草稿', color: '#64748B', bg: 'rgba(100, 116, 139, 0.3)' },
  testing: { label: '测试中', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.3)' },
  completed: { label: '已完成', color: '#10B981', bg: 'rgba(16, 185, 129, 0.3)' }
}

const ALL_TYPES: (PlayerType | 'all')[] = ['all', 'veteran', 'newbie', 'story']

interface JsStat {
  jumpScareId: string
  preCount: number
  postCount: number
  avgExpect: number
  scaredRate: number
  cheapRate: number
  continueRate: number
  tag: ResultTag
  expectVsActualGap: number
}

const calcGap = (avgExpect: number, scaredRate: number): number => {
  const expectNormalized = (avgExpect - 1) / 4
  return scaredRate - expectNormalized
}

const calcTag = (scaredRate: number, cheapRate: number): ResultTag => {
  if (scaredRate < 0.3) return 'padding'
  if (scaredRate > 0.7 && cheapRate > 0.4) return 'delay'
  return 'keep'
}

const TestDetailPage: React.FC = () => {
  const router = useRouter()
  const id = router.params.id
  const { getSessionById, sessions } = useAppContext()

  const [playerFilter, setPlayerFilter] = useState<PlayerType | 'all'>('all')
  const [selectedJsId, setSelectedJsId] = useState<string | null>(null)
  const [currentVideoTime, setCurrentVideoTime] = useState(0)
  const [videoError, setVideoError] = useState(false)
  const videoRef = useRef<any>(null)

  const session: TestSession | undefined = useMemo(
    () => getSessionById(id || ''),
    [id, sessions]
  )

  const filteredResults = useMemo(() => {
    if (!session) return []
    if (playerFilter === 'all') return session.results
    return session.results.filter(r => r.playerType === playerFilter)
  }, [session, playerFilter])

  const playerDist = useMemo(() => {
    const dist: Record<PlayerType, number> = { veteran: 0, newbie: 0, story: 0 }
    if (!session) return dist
    session.results.forEach(r => { dist[r.playerType]++ })
    return dist
  }, [session])

  const totalPlayers = filteredResults.length
  const totalAllPlayers = session ? session.results.length : 0

  const overallStats = useMemo(() => {
    if (!session) return { scaredRate: 0, cheapRate: 0, continueRate: 0, avgExpect: 0, sampleCount: 0 }
    let scared = 0, cheap = 0, cont = 0, expectSum = 0
    let postN = 0, preN = 0
    filteredResults.forEach(r => r.feedbacks.forEach(fb => {
      if (fb.post) {
        postN++
        if (fb.post.scared) scared++
        if (fb.post.isCheap) cheap++
        if (fb.post.wantContinue) cont++
      }
      if (fb.pre) { preN++; expectSum += fb.pre.expectScared }
    }))
    return {
      sampleCount: postN,
      scaredRate: postN > 0 ? scared / postN : 0,
      cheapRate: postN > 0 ? cheap / postN : 0,
      continueRate: postN > 0 ? cont / postN : 0,
      avgExpect: preN > 0 ? expectSum / preN : 0
    }
  }, [session, filteredResults])

  const jsStats = useMemo((): JsStat[] => {
    if (!session) return []
    return session.jumpScares.map(js => {
      let preCount = 0, postCount = 0
      let expectSum = 0, scared = 0, cheap = 0, cont = 0
      filteredResults.forEach(r => {
        const fb = r.feedbacks.find(f => f.jumpScareId === js.id)
        if (!fb) return
        if (fb.pre) { preCount++; expectSum += fb.pre.expectScared }
        if (fb.post) {
          postCount++
          if (fb.post.scared) scared++
          if (fb.post.isCheap) cheap++
          if (fb.post.wantContinue) cont++
        }
      })
      const avgExpect = preCount > 0 ? expectSum / preCount : 0
      const scaredRate = postCount > 0 ? scared / postCount : 0
      const cheapRate = postCount > 0 ? cheap / postCount : 0
      const continueRate = postCount > 0 ? cont / postCount : 0
      return {
        jumpScareId: js.id,
        preCount,
        postCount,
        avgExpect,
        scaredRate,
        cheapRate,
        continueRate,
        tag: calcTag(scaredRate, cheapRate),
        expectVsActualGap: calcGap(avgExpect, scaredRate)
      }
    })
  }, [session, filteredResults])

  const handleJumpToJs = (time: number, jsId: string) => {
    setSelectedJsId(jsId)
    if (videoRef.current) {
      try {
        videoRef.current.seek(time)
        console.log('[TestDetail] seek to:', time, 'for js:', jsId)
      } catch (e) {
        console.error('[TestDetail] seek error:', e)
        Taro.showToast({ title: '跳转失败，请手动拖动进度条', icon: 'none' })
      }
    }
  }

  const handlePlay = () => {
    if (!session) return
    if (session.status === 'draft') {
      Taro.showToast({ title: '草稿不能试玩', icon: 'none' })
      return
    }
    Taro.navigateTo({ url: `/pages/play/index?id=${session.id}` })
  }

  useEffect(() => {
    setPlayerFilter('all')
    setSelectedJsId(null)
    setVideoError(false)
  }, [id])

  if (!session) {
    return (
      <View className="pageContainer">
        <View style={{ padding: 80, textAlign: 'center' }}>
          <Text style={{ fontSize: 80, opacity: 0.3, display: 'block', marginBottom: 16 }}>😵</Text>
          <Text style={{ fontSize: 28, color: '#64748B' }}>未找到该测试</Text>
        </View>
      </View>
    )
  }

  const statusInfo = STATUS_MAP[session.status]
  const canPlay = session.status !== 'draft'
  const duration = session.duration

  return (
    <ScrollView scrollY className="pageContainer">
      <View className={styles.container}>
        <View className={styles.headerSection}>
          <View
            className={styles.heroStatus}
            style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}
          >
            {statusInfo.label}
          </View>
          <Text className={styles.heroTitle}>{session.title}</Text>
          <Text className={styles.heroMeta}>
            创建于 {formatDate(session.createdAt)} · {formatTime(duration)}
          </Text>
          {session.tags && session.tags.length > 0 && (
            <View className={styles.tagRow}>
              {session.tags.map(tag => (
                <ResultTagComponent key={tag} tag={tag} size="sm" />
              ))}
            </View>
          )}
        </View>

        <View className={styles.videoSection}>
          <Text className={styles.sectionTitle}>视频复核</Text>
          {videoError ? (
            <View className={styles.videoError}>
              <Text className={styles.videoErrorIcon}>⚠️</Text>
              <Text className={styles.videoErrorText}>视频加载失败</Text>
              <Text className={styles.videoErrorDesc}>
                本地视频可能已被清理，建议在创建测试时使用网络视频，或重新上传并保存
              </Text>
            </View>
          ) : (
            <>
              <Video
                ref={videoRef}
                className={styles.videoPlayer}
                src={session.videoUrl}
                controls
                showCenterPlayBtn
                objectFit="contain"
                onTimeUpdate={(e: any) => {
                  setCurrentVideoTime(e.detail?.currentTime || 0)
                }}
                onError={(e) => {
                  console.error('[TestDetail] video error:', e)
                  setVideoError(true)
                }}
              />
              <Text className={styles.videoHint}>👆 播放视频，点击下方跳吓点可快速跳转复核</Text>
            </>
          )}

          <View className={styles.timelineSection}>
            <View className={styles.timelineBar}>
              <View
                className={styles.timelineProgress}
                style={{ width: duration > 0 ? `${(currentVideoTime / duration) * 100}%` : '0%' }}
              />
              <View className={styles.timelineMarkers}>
                {session.jumpScares.map(js => {
                  const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
                  const isSelected = selectedJsId === js.id
                  return (
                    <View
                      key={js.id}
                      className={classnames(styles.markerPin, isSelected && styles.markerActive)}
                      style={{ left: duration > 0 ? `${(js.time / duration) * 100}%` : '0%' }}
                      onClick={() => handleJumpToJs(js.time, js.id)}
                    >
                      <View
                        className={styles.markerInner}
                        style={{ backgroundColor: typeInfo.color }}
                      />
                      <View className={styles.markerLabel}>
                        <Text className={styles.markerLabelText}>{formatTime(js.time)}</Text>
                      </View>
                    </View>
                  )
                })}
              </View>
            </View>
            <View className={styles.timelineLabels}>
              <Text className={styles.timeLabel}>00:00</Text>
              <Text className={styles.timeLabel}>{formatTime(currentVideoTime)}</Text>
              <Text className={styles.timeLabel}>{formatTime(duration)}</Text>
            </View>
          </View>
        </View>

        <View className={styles.section}>
          <View className={styles.statsRow}>
            <View className={styles.statItem}>
              <Text className={styles.statNum} style={{ color: '#7C3AED' }}>
                {session.jumpScares.length}
              </Text>
              <Text className={styles.statLabel}>跳吓点数</Text>
            </View>
            <View className={styles.statItem}>
              <Text className={styles.statNum} style={{ color: '#10B981' }}>
                {totalAllPlayers}
              </Text>
              <Text className={styles.statLabel}>总参与人数</Text>
            </View>
            <View className={styles.statItem}>
              <Text className={styles.statNum} style={{ color: '#DC2626' }}>
                {Math.round(overallStats.scaredRate * 100)}%
              </Text>
              <Text className={styles.statLabel}>
                {playerFilter === 'all' ? '整体' : PLAYER_TYPE_MAP[playerFilter].label.slice(0, 4)}惊吓率
              </Text>
            </View>
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>按玩家类型筛选</Text>
          <View className={styles.typeTabs}>
            {ALL_TYPES.map(t => (
              <View
                key={t}
                className={classnames(styles.typeTab, playerFilter === t && styles.active)}
                onClick={() => setPlayerFilter(t)}
              >
                <Text className={styles.typeTabText}>
                  {t === 'all' ? '全部玩家' : PLAYER_TYPE_MAP[t].label}
                </Text>
              </View>
            ))}
          </View>
          {playerFilter !== 'all' && totalPlayers === 0 && (
            <View className={styles.filterEmptyTip}>
              <Text>该类型玩家暂无数据</Text>
            </View>
          )}
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>基本信息</Text>
          <View className={styles.infoCard}>
            <View className={styles.infoRow}>
              <Text className={styles.infoLabel}>测试说明</Text>
              <Text className={styles.infoValue} style={{ maxWidth: 400, textAlign: 'right' }}>
                {session.description || '—'}
              </Text>
            </View>
            <View className={styles.infoRow}>
              <Text className={styles.infoLabel}>创建者</Text>
              <Text className={styles.infoValue}>{session.createdBy}</Text>
            </View>
            <View className={styles.infoRow}>
              <Text className={styles.infoLabel}>视频时长</Text>
              <Text className={styles.infoValue}>{session.duration} 秒</Text>
            </View>
            <View className={styles.infoRow}>
              <Text className={styles.infoLabel}>当前筛选样本</Text>
              <Text className={styles.infoValue} style={{ color: '#7C3AED' }}>
                {totalPlayers} 人 · {overallStats.sampleCount} 条反馈
              </Text>
            </View>
            <View className={styles.infoRow}>
              <Text className={styles.infoLabel}>预判均值</Text>
              <Text className={styles.infoValue} style={{ color: '#F59E0B' }}>
                {overallStats.avgExpect > 0 ? `${overallStats.avgExpect.toFixed(1)} / 5` : '暂无数据'}
              </Text>
            </View>
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>玩家类型分布</Text>
          {totalAllPlayers === 0 ? (
            <View className={styles.emptyTip}>
              <Text className={styles.emptyTipText}>暂无玩家参与测试</Text>
            </View>
          ) : (
            <View className={styles.playerDist}>
              {(['veteran', 'newbie', 'story'] as PlayerType[]).map(type => {
                const info = PLAYER_TYPE_MAP[type]
                const count = playerDist[type]
                const pct = totalAllPlayers > 0 ? count / totalAllPlayers : 0
                return (
                  <View key={type} className={styles.playerDistRow}>
                    <View className={styles.playerDistLabel}>
                      <View className={styles.playerDot} style={{ backgroundColor: info.color }} />
                      <Text>{info.label}</Text>
                    </View>
                    <View className={styles.playerDistBar}>
                      <View
                        className={styles.playerDistFill}
                        style={{ width: `${pct * 100}%`, backgroundColor: info.color }}
                      />
                    </View>
                    <Text className={styles.playerDistCount}>{count}</Text>
                  </View>
                )
              })}
            </View>
          )}
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>
            跳吓点详情 · {playerFilter === 'all' ? '全部玩家' : PLAYER_TYPE_MAP[playerFilter].label}
            <Text style={{ fontSize: 22, color: '#64748B', fontWeight: 400, marginLeft: 8 }}>
              （点击快速复核）
            </Text>
          </Text>
          {jsStats.length === 0 || totalPlayers === 0 ? (
            <View className={styles.emptyTip}>
              <Text className={styles.emptyTipText}>暂无跳吓数据</Text>
            </View>
          ) : (
            jsStats.map(stat => {
              const js = session.jumpScares.find(j => j.id === stat.jumpScareId)
              if (!js) return null
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              const tagInfo = RESULT_TAG_MAP[stat.tag]
              const gapAbs = Math.abs(stat.expectVsActualGap)
              let gapLabel = '匹配'
              let gapColor = '#10B981'
              if (gapAbs > 0.2) {
                gapLabel = stat.expectVsActualGap > 0 ? '比预期更吓人' : '预期过高'
                gapColor = stat.expectVsActualGap > 0 ? '#DC2626' : '#7C3AED'
              }
              const isSelected = selectedJsId === js.id

              return (
                <View
                  key={js.id}
                  className={classnames(styles.jsListItem, isSelected && styles.jsSelected)}
                  onClick={() => handleJumpToJs(js.time, js.id)}
                >
                  <View className={styles.jsHeader}>
                    <View className={styles.jsLeft}>
                      <Text className={styles.jsTime}>{formatTime(js.time)}</Text>
                      <View className={styles.jsType} style={{ backgroundColor: typeInfo.color }}>
                        {typeInfo.label}
                      </View>
                      {js.description && (
                        <Text className={styles.jsDesc}>{js.description}</Text>
                      )}
                    </View>
                    <View
                      className={styles.jsTag}
                      style={{ backgroundColor: tagInfo.bgColor, color: tagInfo.color }}
                    >
                      {tagInfo.label}
                    </View>
                  </View>

                  <View className={styles.jsCompare}>
                    <Text className={styles.jsCompareTitle}>🎚️ 预期 vs 实际惊吓程度</Text>
                    <View className={styles.compareRow}>
                      <Text className={styles.compareLabel}>玩家预判均值</Text>
                      <Text className={styles.compareVal} style={{ color: '#F59E0B' }}>
                        {stat.preCount > 0 ? stat.avgExpect.toFixed(1) : '-'}
                      </Text>
                      <View className={styles.compareGap}>
                        <View
                          className={styles.gapBadge}
                          style={{ backgroundColor: `color-mix(in srgb, ${gapColor} 20%, transparent)`, color: gapColor }}
                        >
                          {gapLabel}
                        </View>
                      </View>
                      <Text className={styles.compareVal} style={{ color: '#DC2626' }}>
                        {stat.postCount > 0 ? `${Math.round(stat.scaredRate * 100)}%` : '-'}
                      </Text>
                      <Text className={styles.compareLabel} style={{ textAlign: 'right' }}>实际被吓率</Text>
                    </View>
                  </View>

                  <View className={styles.jsMetrics}>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>被吓到率</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#DC2626' }}>
                        {Math.round(stat.scaredRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>廉价感</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#F59E0B' }}>
                        {Math.round(stat.cheapRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>想继续</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#10B981' }}>
                        {Math.round(stat.continueRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>预判样本</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#8B5CF6' }}>
                        N={stat.preCount}
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>感受样本</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#7C3AED' }}>
                        N={stat.postCount}
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>落差</Text>
                      <Text className={styles.jsMetricVal} style={{ color: gapColor }}>
                        {stat.expectVsActualGap > 0 ? '+' : ''}
                        {Math.round(stat.expectVsActualGap * 100)}%
                      </Text>
                    </View>
                  </View>
                </View>
              )
            })
          )}
        </View>
      </View>

      <View className={styles.footerBar}>
        <View
          className={styles.secondaryBtn}
          onClick={() => Taro.switchTab({ url: '/pages/result/index' })}
        >
          <Text className={styles.secondaryBtnText}>查看总分析</Text>
        </View>
        <View
          className={styles.primaryBtn}
          onClick={handlePlay}
          style={!canPlay ? { opacity: 0.4 } : {}}
        >
          <Text className={styles.primaryBtnText}>
            {canPlay ? '开始试玩测试' : '草稿状态'}
          </Text>
        </View>
      </View>
    </ScrollView>
  )
}

export default TestDetailPage
