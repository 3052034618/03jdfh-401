import React, { useState, useMemo } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useDidHide } from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import PlayerTypeTag from '@/components/PlayerTypeTag'
import ResultTagComponent from '@/components/ResultTag'
import type { TestSession, PlayerType, JumpScareType, JumpScarePoint, ResultTag, PostFeedbackItem, PreFeedbackItem } from '@/types'
import { PLAYER_TYPE_MAP, JUMP_SCARE_TYPE_MAP, RESULT_TAG_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const ALL_PLAYER_TYPES: (PlayerType | 'all')[] = ['all', 'veteran', 'newbie', 'story']
const ALL_JS_TYPES: (JumpScareType | 'all')[] = ['all', 'volume', 'visual', 'chase', 'trap']
const STORAGE_KEY_RESULT_FILTERS = 'horror_result_filters_v2'

interface FilterState {
  sessionId: string | 'all'
  playerType: PlayerType | 'all'
  jsType: JumpScareType | 'all'
}

const defaultFilters: FilterState = {
  sessionId: 'all',
  playerType: 'all',
  jsType: 'all'
}

const loadFilters = (): FilterState => {
  try {
    const saved = Taro.getStorageSync(STORAGE_KEY_RESULT_FILTERS)
    if (saved && typeof saved === 'object') {
      return { ...defaultFilters, ...saved }
    }
  } catch (e) {}
  return { ...defaultFilters }
}

interface GroupStats {
  scaredRate: number
  continueRate: number
  cheapRate: number
  storyAffectRate: number
  avgExpect: number
  sampleCount: number
  jsCount: number
}

interface JsAnalysis {
  sessionId: string
  sessionTitle: string
  jumpScare: JumpScarePoint
  scaredRate: number
  cheapRate: number
  continueRate: number
  avgExpect: number
  sampleCount: number
  preCount: number
  postCount: number
  tag: ResultTag
}

const calcJsTag = (scaredRate: number, cheapRate: number): ResultTag => {
  if (scaredRate < 0.3) return 'padding'
  if (scaredRate > 0.7 && cheapRate > 0.4) return 'delay'
  return 'keep'
}

const ResultPage: React.FC = () => {
  const { sessions } = useAppContext()
  const [filters, setFilters] = useState<FilterState>(loadFilters)

  const persistFilters = (next: FilterState) => {
    setFilters(next)
    try { Taro.setStorageSync(STORAGE_KEY_RESULT_FILTERS, next) } catch (e) {}
  }

  useDidShow(() => {
    try {
      const saved = Taro.getStorageSync(STORAGE_KEY_RESULT_FILTERS)
      if (saved && typeof saved === 'object') {
        setFilters(prev => ({ ...prev, ...saved }))
      }
    } catch (e) {}
  })

  useDidHide(() => {
    try { Taro.setStorageSync(STORAGE_KEY_RESULT_FILTERS, filters) } catch (e) {}
  })

  const setFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    persistFilters({ ...filters, [key]: value })
  }

  const completedSessions = useMemo(
    () => sessions.filter(s => s.results.length > 0),
    [sessions]
  )

  const filterableSessions = useMemo(() => {
    if (filters.sessionId === 'all') return completedSessions
    return completedSessions.filter(s => s.id === filters.sessionId)
  }, [completedSessions, filters.sessionId])

  const filterPlayerResults = (session: TestSession) => {
    if (filters.playerType === 'all') return session.results
    return session.results.filter(r => r.playerType === filters.playerType)
  }

  const filterJumpScare = (js: JumpScarePoint): boolean => {
    return filters.jsType === 'all' || js.type === filters.jsType
  }

  const overallStats = useMemo((): GroupStats => {
    let totalScared = 0, totalContinue = 0, totalCheap = 0, totalStory = 0
    let totalExpectSum = 0, postCount = 0, preCount = 0, jsCount = 0

    filterableSessions.forEach(session => {
      const results = filterPlayerResults(session)
      results.forEach(result => {
        result.feedbacks.forEach(fb => {
          if (fb.post) {
            postCount++
            if (fb.post.scared) totalScared++
            if (fb.post.wantContinue) totalContinue++
            if (fb.post.isCheap) totalCheap++
            if (fb.post.affectStory) totalStory++
          }
          if (fb.pre) { preCount++; totalExpectSum += fb.pre.expectScared }
        })
      })
      session.jumpScares.forEach(js => {
        if (filterJumpScare(js)) jsCount++
      })
    })

    return {
      scaredRate: postCount > 0 ? totalScared / postCount : 0,
      continueRate: postCount > 0 ? totalContinue / postCount : 0,
      cheapRate: postCount > 0 ? totalCheap / postCount : 0,
      storyAffectRate: postCount > 0 ? totalStory / postCount : 0,
      avgExpect: preCount > 0 ? totalExpectSum / preCount : 0,
      sampleCount: postCount,
      jsCount
    }
  }, [filterableSessions, filters.playerType, filters.jsType])

  const playerGroups = useMemo(() => {
    const types: PlayerType[] = ['veteran', 'newbie', 'story']
    return types.map(type => {
      let totalScared = 0, totalContinue = 0, totalCheap = 0, totalStory = 0
      let postCount = 0, preCount = 0, expectSum = 0

      filterableSessions.forEach(session => {
        session.results
          .filter(r => r.playerType === type)
          .forEach(result => {
            result.feedbacks.forEach(fb => {
              if (fb.post) {
                postCount++
                if (fb.post.scared) totalScared++
                if (fb.post.wantContinue) totalContinue++
                if (fb.post.isCheap) totalCheap++
                if (fb.post.affectStory) totalStory++
              }
              if (fb.pre) { preCount++; expectSum += fb.pre.expectScared }
            })
          })
      })

      return {
        type,
        stats: {
          scaredRate: postCount > 0 ? totalScared / postCount : 0,
          continueRate: postCount > 0 ? totalContinue / postCount : 0,
          cheapRate: postCount > 0 ? totalCheap / postCount : 0,
          storyAffectRate: postCount > 0 ? totalStory / postCount : 0,
          avgExpect: preCount > 0 ? expectSum / preCount : 0,
          sampleCount: postCount,
          jsCount: 0
        }
      }
    })
  }, [filterableSessions])

  const jsAnalyses = useMemo((): JsAnalysis[] => {
    const analyses: JsAnalysis[] = []

    filterableSessions.forEach(session => {
      const filteredResults = filterPlayerResults(session)

      session.jumpScares.forEach(js => {
        if (!filterJumpScare(js)) return

        const matched: { pre?: PreFeedbackItem; post?: PostFeedbackItem }[] = []
        filteredResults.forEach(result => {
          const fb = result.feedbacks.find(f => f.jumpScareId === js.id)
          if (fb && (fb.pre || fb.post)) matched.push({ pre: fb.pre, post: fb.post })
        })

        const postList = matched.filter(m => m.post).map(m => m.post!)
        const preList = matched.filter(m => m.pre).map(m => m.pre!)
        if (postList.length === 0 && preList.length === 0) return

        analyses.push({
          sessionId: session.id,
          sessionTitle: session.title,
          jumpScare: js,
          scaredRate: postList.length > 0 ? postList.filter(p => p.scared).length / postList.length : 0,
          cheapRate: postList.length > 0 ? postList.filter(p => p.isCheap).length / postList.length : 0,
          continueRate: postList.length > 0 ? postList.filter(p => p.wantContinue).length / postList.length : 0,
          avgExpect: preList.length > 0 ? preList.reduce((sum, p) => sum + p.expectScared, 0) / preList.length : 0,
          sampleCount: postList.length,
          preCount: preList.length,
          postCount: postList.length,
          tag: calcJsTag(
            postList.length > 0 ? postList.filter(p => p.scared).length / postList.length : 0,
            postList.length > 0 ? postList.filter(p => p.isCheap).length / postList.length : 0
          )
        })
      })
    })

    return analyses.sort((a, b) => b.scaredRate - a.scaredRate)
  }, [filterableSessions, filters.playerType, filters.jsType])

  const renderBar = (rate: number, color: string) => (
    <View className={styles.metricBar}>
      <View className={styles.metricFill} style={{ width: `${rate * 100}%`, backgroundColor: color }} />
    </View>
  )

  const MetricRow = ({ label, rate, color }: { label: string; rate: number; color: string }) => (
    <View className={styles.metricRow}>
      <Text className={styles.metricLabel}>{label}</Text>
      {renderBar(rate, color)}
      <Text className={styles.metricVal}>{Math.round(rate * 100)}%</Text>
    </View>
  )

  const hasActiveFilter = filters.sessionId !== 'all' || filters.playerType !== 'all' || filters.jsType !== 'all'

  return (
    <ScrollView scrollY className="pageContainer">
      <View className={styles.container}>
        <View className={styles.summaryCard}>
          <View className={styles.summaryHeader}>
            <Text className={styles.summaryTitle}>整体数据概览</Text>
            {hasActiveFilter && (
              <View className={styles.resetBtn} onClick={() => persistFilters({ ...defaultFilters })}>
                <Text style={{ color: '#7C3AED', fontSize: 22 }}>重置筛选</Text>
              </View>
            )}
          </View>
          <View className={styles.summaryStats}>
            <View className={styles.summaryStat}>
              <Text className={styles.summaryNum} style={{ color: '#DC2626' }}>
                {Math.round(overallStats.scaredRate * 100)}%
              </Text>
              <Text className={styles.summaryLabel}>被吓到率</Text>
            </View>
            <View className={styles.summaryStat}>
              <Text className={styles.summaryNum} style={{ color: '#10B981' }}>
                {Math.round(overallStats.continueRate * 100)}%
              </Text>
              <Text className={styles.summaryLabel}>想继续玩</Text>
            </View>
            <View className={styles.summaryStat}>
              <Text className={styles.summaryNum} style={{ color: '#F59E0B' }}>
                {Math.round(overallStats.cheapRate * 100)}%
              </Text>
              <Text className={styles.summaryLabel}>觉得廉价</Text>
            </View>
          </View>
          <View className={styles.summaryExtra}>
            <Text className={styles.summaryExtraText}>
              样本: <Text style={{ color: '#F1F5F9', fontWeight: 600 }}>{overallStats.sampleCount}</Text> 条反馈 ·
              预判均值: <Text style={{ color: '#F59E0B', fontWeight: 600 }}>{overallStats.avgExpect.toFixed(1)}</Text> / 5 ·
              跳吓点: <Text style={{ color: '#7C3AED', fontWeight: 600 }}>{overallStats.jsCount}</Text>
            </Text>
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>按测试筛选</Text>
          <View className={styles.typeTabs}>
            <View
              className={classnames(styles.typeTab, filters.sessionId === 'all' && styles.active)}
              onClick={() => setFilter('sessionId', 'all')}
            >
              <Text className={styles.typeTabText}>全部测试</Text>
            </View>
            {completedSessions.map(s => (
              <View
                key={s.id}
                className={classnames(styles.typeTab, filters.sessionId === s.id && styles.active)}
                onClick={() => setFilter('sessionId', s.id)}
              >
                <Text className={styles.typeTabText}>{s.title}</Text>
              </View>
            ))}
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>按跳吓类型筛选</Text>
          <View className={styles.typeTabs}>
            {ALL_JS_TYPES.map(t => {
              const info = t === 'all' ? { label: '全部类型' } : JUMP_SCARE_TYPE_MAP[t]
              return (
                <View
                  key={t}
                  className={classnames(styles.typeTab, filters.jsType === t && styles.active)}
                  onClick={() => setFilter('jsType', t)}
                >
                  <Text className={styles.typeTabText}>{info.label}</Text>
                </View>
              )
            })}
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>按玩家类型筛选</Text>
          <View className={styles.typeTabs}>
            {ALL_PLAYER_TYPES.map(t => (
              <View
                key={t}
                className={classnames(styles.typeTab, filters.playerType === t && styles.active)}
                onClick={() => setFilter('playerType', t)}
              >
                <Text className={styles.typeTabText}>
                  {t === 'all' ? '全部玩家' : PLAYER_TYPE_MAP[t].label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View className={styles.section}>
          <View className={styles.sectionHeader}>
            <Text className={styles.sectionTitle}>玩家类型分组对比</Text>
          </View>

          {playerGroups.map(({ type, stats }) => {
            const info = PLAYER_TYPE_MAP[type]
            return (
              <View key={type} className={styles.playerGroup}>
                <View className={styles.groupHeader}>
                  <View className={styles.groupLeft}>
                    <PlayerTypeTag type={type} size="md" />
                  </View>
                  <View className={styles.groupCount}>
                    {stats.sampleCount} 条反馈 · 预判 {stats.avgExpect.toFixed(1)}
                  </View>
                </View>
                {stats.sampleCount === 0 ? (
                  <Text style={{ fontSize: 24, color: '#64748B' }}>暂无该类型玩家数据</Text>
                ) : (
                  <View className={styles.metricList}>
                    <MetricRow label="被吓到率" rate={stats.scaredRate} color="#DC2626" />
                    <MetricRow label="想继续玩" rate={stats.continueRate} color="#10B981" />
                    <MetricRow label="觉得廉价" rate={stats.cheapRate} color="#F59E0B" />
                    <MetricRow label="影响剧情" rate={stats.storyAffectRate} color="#7C3AED" />
                  </View>
                )}
              </View>
            )
          })}
        </View>

        <View className={styles.section}>
          <View className={styles.sectionHeader}>
            <Text className={styles.sectionTitle}>跳吓点详细分析</Text>
            <Text className={styles.seeAll}>共 {jsAnalyses.length} 个</Text>
          </View>

          {jsAnalyses.length === 0 ? (
            <View style={{ padding: 48, textAlign: 'center' }}>
              <Text style={{ fontSize: 48, opacity: 0.3, display: 'block', marginBottom: 16 }}>📊</Text>
              <Text style={{ fontSize: 28, color: '#64748B' }}>暂无符合筛选条件的数据</Text>
            </View>
          ) : (
            jsAnalyses.slice(0, 12).map(analysis => {
              const js = analysis.jumpScare
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              const tagInfo = RESULT_TAG_MAP[analysis.tag]
              return (
                <View
                  key={`${analysis.sessionId}-${js.id}`}
                  className={styles.jsResultCard}
                  onClick={() => Taro.navigateTo({ url: `/pages/testDetail/index?id=${analysis.sessionId}` })}
                >
                  <View className={styles.jsHeader}>
                    <View className={styles.jsLeft}>
                      <Text className={styles.jsSession}>{analysis.sessionTitle}</Text>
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
                  <View className={styles.jsMetrics}>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>被吓到率</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#DC2626' }}>
                        {Math.round(analysis.scaredRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>预判均值</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#F59E0B' }}>
                        {analysis.preCount > 0 ? analysis.avgExpect.toFixed(1) : '-'}
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>廉价感</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#F59E0B' }}>
                        {Math.round(analysis.cheapRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>想继续玩</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#10B981' }}>
                        {Math.round(analysis.continueRate * 100)}%
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>感受样本</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#7C3AED' }}>
                        N={analysis.postCount}
                      </Text>
                    </View>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>预判样本</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#8B5CF6' }}>
                        N={analysis.preCount}
                      </Text>
                    </View>
                  </View>
                </View>
              )
            })
          )}
        </View>
      </View>
    </ScrollView>
  )
}

export default ResultPage
