import React, { useState, useMemo } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import { useAppContext } from '@/store/AppContext'
import PlayerTypeTag from '@/components/PlayerTypeTag'
import ResultTagComponent from '@/components/ResultTag'
import type { TestSession, PlayerType, FeedbackItem, JumpScarePoint, ResultTag } from '@/types'
import { PLAYER_TYPE_MAP, JUMP_SCARE_TYPE_MAP, RESULT_TAG_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const ALL_TYPES: (PlayerType | 'all')[] = ['all', 'veteran', 'newbie', 'story']

interface GroupStats {
  scaredRate: number
  continueRate: number
  cheapRate: number
  storyAffectRate: number
  count: number
}

interface JsAnalysis {
  jumpScare: JumpScarePoint
  scaredRate: number
  cheapRate: number
  continueRate: number
  tag: ResultTag
}

const calcGroupStats = (feedbacks: FeedbackItem[]): GroupStats => {
  if (feedbacks.length === 0) {
    return { scaredRate: 0, continueRate: 0, cheapRate: 0, storyAffectRate: 0, count: 0 }
  }
  return {
    count: feedbacks.length,
    scaredRate: feedbacks.filter(f => f.scared).length / feedbacks.length,
    continueRate: feedbacks.filter(f => f.wantContinue).length / feedbacks.length,
    cheapRate: feedbacks.filter(f => f.isCheap).length / feedbacks.length,
    storyAffectRate: feedbacks.filter(f => f.affectStory).length / feedbacks.length
  }
}

const calcJsTag = (scaredRate: number, cheapRate: number): ResultTag => {
  if (scaredRate < 0.3) return 'padding'
  if (scaredRate > 0.7 && cheapRate > 0.4) return 'delay'
  return 'keep'
}

const ResultPage: React.FC = () => {
  const { sessions } = useAppContext()
  const [selectedType, setSelectedType] = useState<PlayerType | 'all'>('all')

  const completedSessions = useMemo(() => sessions.filter(s => s.results.length > 0), [sessions])

  const allFeedbacks = useMemo(() => {
    let list = completedSessions.flatMap(s => s.results.flatMap(r => r.feedbacks.map(f => ({ ...f, playerType: (s.results.find(pr => pr.feedbacks.includes(f))?.playerType) as PlayerType }))))
    if (selectedType !== 'all') {
      list = list.filter(f => f.playerType === selectedType)
    }
    return list
  }, [completedSessions, selectedType])

  const overallStats = useMemo(() => calcGroupStats(allFeedbacks as any), [allFeedbacks])

  const playerGroups = useMemo(() => {
    const types: PlayerType[] = ['veteran', 'newbie', 'story']
    return types.map(type => {
      const groupFeedbacks = allFeedbacks.filter(f => (f as any).playerType === type) as FeedbackItem[]
      return { type, stats: calcGroupStats(groupFeedbacks) }
    })
  }, [allFeedbacks])

  const jsAnalyses = useMemo((): JsAnalysis[] => {
    const analyses: JsAnalysis[] = []
    completedSessions.forEach(session => {
      session.jumpScares.forEach(js => {
        const jsFeedbacks = session.results
          .filter(r => selectedType === 'all' || r.playerType === selectedType)
          .flatMap(r => r.feedbacks.filter(f => f.jumpScareId === js.id))
        if (jsFeedbacks.length === 0) return
        const scaredRate = jsFeedbacks.filter(f => f.scared).length / jsFeedbacks.length
        const cheapRate = jsFeedbacks.filter(f => f.isCheap).length / jsFeedbacks.length
        const continueRate = jsFeedbacks.filter(f => f.wantContinue).length / jsFeedbacks.length
        analyses.push({
          jumpScare: js,
          scaredRate,
          cheapRate,
          continueRate,
          tag: calcJsTag(scaredRate, cheapRate)
        })
      })
    })
    return analyses.sort((a, b) => b.scaredRate - a.scaredRate)
  }, [completedSessions, selectedType])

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

  return (
    <ScrollView scrollY className="pageContainer">
      <View className={styles.container}>
        <View className={styles.summaryCard}>
          <Text className={styles.summaryTitle}>整体数据概览</Text>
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
        </View>

        <View className={styles.section}>
          <View className={styles.sectionHeader}>
            <Text className={styles.sectionTitle}>按玩家类型筛选</Text>
          </View>
          <View className={styles.typeTabs}>
            {ALL_TYPES.map(t => (
              <View
                key={t}
                className={classnames(styles.typeTab, selectedType === t && styles.active)}
                onClick={() => setSelectedType(t)}
              >
                <Text className={styles.typeTabText}>
                  {t === 'all' ? '全部玩家' : PLAYER_TYPE_MAP[t as PlayerType].label}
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
                  <View className={styles.groupCount}>{stats.count} 条反馈</View>
                </View>
                {stats.count === 0 ? (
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
              <Text style={{ fontSize: 28, color: '#64748B' }}>暂无分析数据</Text>
            </View>
          ) : (
            jsAnalyses.slice(0, 6).map(analysis => {
              const js = analysis.jumpScare
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              const tagInfo = RESULT_TAG_MAP[analysis.tag]
              return (
                <View key={js.id} className={styles.jsResultCard}>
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
                  <View className={styles.jsMetrics}>
                    <View className={styles.jsMetric}>
                      <Text className={styles.jsMetricLabel}>被吓到率</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#DC2626' }}>
                        {Math.round(analysis.scaredRate * 100)}%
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
                      <Text className={styles.jsMetricLabel}>样本数</Text>
                      <Text className={styles.jsMetricVal} style={{ color: '#7C3AED' }}>
                        N={allFeedbacks.length || '-'}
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
