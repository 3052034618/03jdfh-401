import React, { useState, useRef, useMemo, useEffect } from 'react'
import { View, Text, Video, ScrollView, Input } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import ResultTagComponent from '@/components/ResultTag'
import type { PlayerType, TestSession, ResultTag, VideoAssetStatus, JumpScarePoint } from '@/types'
import { PLAYER_TYPE_MAP, JUMP_SCARE_TYPE_MAP, RESULT_TAG_MAP, formatTime, formatDate, getVideoStatusLabel } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: '草稿', color: '#64748B', bg: 'rgba(100, 116, 139, 0.3)' },
  testing: { label: '测试中', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.3)' },
  completed: { label: '已完成', color: '#10B981', bg: 'rgba(16, 185, 129, 0.3)' }
}

const ALL_TYPES: (PlayerType | 'all')[] = ['all', 'veteran', 'newbie', 'story']
const PLAYER_TYPES: PlayerType[] = ['veteran', 'newbie', 'story']
const STORAGE_VIDEO_PREFIX = 'horror_video_'

interface TypeBreakdown {
  playerType: PlayerType
  preCount: number
  postCount: number
  avgExpect: number
  scaredRate: number
  cheapRate: number
  continueRate: number
  expectDist: number[]
}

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
  breakdown: TypeBreakdown[]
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

const detectVideoStatus = (session: TestSession, forceMissing = false): VideoAssetStatus => {
  if (forceMissing) return 'missing'
  const url = session.videoUrl
  if (!url) return 'unknown'
  if (url.startsWith('http://') || url.startsWith('https://')) return 'http_ok'
  const method = session.videoSaveMethod
  if (method === 'saveFile' || method === 'copyFile') return 'local_saved'
  if (method === 'tempOnly') return 'local_temp'
  return 'unknown'
}

const saveVideoPermanent = async (tempPath: string, sessionId: string): Promise<{
  success: boolean
  path: string
  method: 'http' | 'saveFile' | 'copyFile' | 'tempOnly'
}> => {
  if (!tempPath) return { success: true, path: tempPath, method: 'http' }
  if (tempPath.startsWith('http://') || tempPath.startsWith('https://')) {
    return { success: true, path: tempPath, method: 'http' }
  }
  const storageKey = STORAGE_VIDEO_PREFIX + sessionId
  let finalPath = tempPath
  let method: 'saveFile' | 'copyFile' | 'tempOnly' = 'tempOnly'
  let saveSuccess = false
  try {
    const fsm = Taro.getFileSystemManager?.()
    if (fsm) {
      const targetPath = `${Taro.env.USER_DATA_PATH}/${sessionId}_${Date.now()}.mp4`
      if (typeof fsm.saveFileSync === 'function') {
        try {
          const savedPath = fsm.saveFileSync(tempPath, targetPath)
          if (savedPath) {
            finalPath = savedPath
            method = 'saveFile'
            saveSuccess = true
          }
        } catch (e) {}
      }
      if (!saveSuccess && typeof fsm.copyFileSync === 'function') {
        try {
          fsm.copyFileSync(tempPath, targetPath)
          finalPath = targetPath
          method = 'copyFile'
          saveSuccess = true
        } catch (e) {}
      }
    }
  } catch (e) {}
  try { Taro.setStorageSync(storageKey, finalPath) } catch (e) {}
  return { success: saveSuccess, path: finalPath, method }
}

const TestDetailPage: React.FC = () => {
  const router = useRouter()
  const id = router.params.id
  const { getSessionById, sessions, updateSession } = useAppContext()

  const [playerFilter, setPlayerFilter] = useState<PlayerType | 'all'>('all')
  const [selectedJsId, setSelectedJsId] = useState<string | null>(null)
  const [expandedJsId, setExpandedJsId] = useState<string | null>(null)
  const [currentVideoTime, setCurrentVideoTime] = useState(0)
  const [videoError, setVideoError] = useState(false)
  const [showRebind, setShowRebind] = useState(false)
  const [rebindUrl, setRebindUrl] = useState('')
  const [savingVideo, setSavingVideo] = useState(false)
  const videoRef = useRef<any>(null)

  const session: TestSession | undefined = useMemo(
    () => getSessionById(id || ''),
    [id, sessions]
  )

  const videoStatus: VideoAssetStatus = useMemo(() => {
    if (!session) return 'unknown'
    return detectVideoStatus(session, videoError)
  }, [session, videoError])

  const videoStatusInfo = getVideoStatusLabel(videoStatus)
  const videoReusable = videoStatus === 'http_ok' || videoStatus === 'local_saved'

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
      const breakdown: TypeBreakdown[] = PLAYER_TYPES.map(pt => {
        let preCount = 0, postCount = 0
        let expectSum = 0, scared = 0, cheap = 0, cont = 0
        const expectDist = [0, 0, 0, 0, 0]
        const ptResults = session!.results.filter(r => r.playerType === pt)
        ptResults.forEach(r => {
          const fb = r.feedbacks.find(f => f.jumpScareId === js.id)
          if (!fb) return
          if (fb.pre) {
            preCount++
            expectSum += fb.pre.expectScared
            const idx = Math.max(0, Math.min(4, Math.round(fb.pre.expectScared) - 1))
            expectDist[idx]++
          }
          if (fb.post) {
            postCount++
            if (fb.post.scared) scared++
            if (fb.post.isCheap) cheap++
            if (fb.post.wantContinue) cont++
          }
        })
        return {
          playerType: pt,
          preCount,
          postCount,
          avgExpect: preCount > 0 ? expectSum / preCount : 0,
          scaredRate: postCount > 0 ? scared / postCount : 0,
          cheapRate: postCount > 0 ? cheap / postCount : 0,
          continueRate: postCount > 0 ? cont / postCount : 0,
          expectDist
        }
      })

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
        expectVsActualGap: preCount > 0 && postCount > 0 ? calcGap(avgExpect, scaredRate) : 0,
        breakdown
      }
    })
  }, [session, filteredResults])

  const handleJumpToJs = (time: number, jsId: string) => {
    setSelectedJsId(jsId)
    if (videoRef.current) {
      try {
        videoRef.current.seek(time)
      } catch (e) {
        Taro.showToast({ title: '跳转失败，请手动拖动进度条', icon: 'none' })
      }
    }
  }

  const toggleExpand = (jsId: string, e: any) => {
    e.stopPropagation?.()
    setExpandedJsId(prev => prev === jsId ? null : jsId)
  }

  const handlePlay = () => {
    if (!session) return
    if (!videoReusable) {
      Taro.showModal({
        title: '视频素材不可复用',
        content: '当前视频仅临时可用或已失效。建议先重新绑定稳定素材后再试玩。',
        showCancel: false
      })
      return
    }
    Taro.navigateTo({ url: `/pages/play/index?id=${session.id}` })
  }

  const handleRebindLocal = () => {
    if (!session) return
    Taro.chooseVideo({
      sourceType: ['album', 'camera'],
      maxDuration: 600,
      success: async (res) => {
        setSavingVideo(true)
        Taro.showLoading({ title: '保存视频中...', mask: true })
        const result = await saveVideoPermanent(res.tempFilePath || '', session.id)
        Taro.hideLoading()
        setSavingVideo(false)
        if (!result.success) {
          Taro.showModal({
            title: '保存失败',
            content: '当前环境不支持视频永久存储，是否仍绑定该临时路径？',
            confirmText: '仍要绑定',
            cancelText: '取消',
            success: (modalRes) => {
              if (modalRes.confirm) {
                applyNewVideo(result.path, result.method, res.duration)
              }
            }
          })
          return
        }
        applyNewVideo(result.path, result.method, res.duration)
      },
      fail: () => Taro.showToast({ title: '选择视频失败', icon: 'none' })
    })
  }

  const handleRebindUrl = () => {
    if (!session) return
    if (!rebindUrl.trim() || (!rebindUrl.startsWith('http://') && !rebindUrl.startsWith('https://'))) {
      Taro.showToast({ title: '请输入有效的 http(s) 链接', icon: 'none' })
      return
    }
    applyNewVideo(rebindUrl.trim(), 'http', session.duration)
    setRebindUrl('')
    setShowRebind(false)
  }

  const applyNewVideo = (url: string, method: 'http' | 'saveFile' | 'copyFile' | 'tempOnly', newDuration?: number) => {
    if (!session) return
    updateSession(session.id, {
      videoUrl: url,
      videoSaveMethod: method,
      duration: newDuration || session.duration,
      videoTempPath: undefined
    })
    setVideoError(false)
    Taro.showToast({ title: '视频已重新绑定', icon: 'success' })
  }

  useEffect(() => {
    setPlayerFilter('all')
    setSelectedJsId(null)
    setExpandedJsId(null)
    setVideoError(false)
    setShowRebind(false)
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

        <View className={styles.assetSection}>
          <View className={styles.sectionRow}>
            <Text className={styles.sectionTitleInline}>素材状态</Text>
            <View
              className={styles.assetBadge}
              style={{ backgroundColor: videoStatusInfo.bg, color: videoStatusInfo.color }}
            >
              {videoStatusInfo.label}
              <Text style={{ opacity: 0.7, marginLeft: 8, fontSize: 20 }}>{videoStatusInfo.desc}</Text>
            </View>
          </View>

          {!videoReusable && (
            <View className={styles.assetWarn}>
              <Text className={styles.assetWarnIcon}>⚠️</Text>
              <View style={{ flex: 1 }}>
                <Text className={styles.assetWarnTitle}>
                  {videoStatus === 'missing' ? '当前视频已失效' : '当前视频不可长期复用'}
                </Text>
                <Text className={styles.assetWarnDesc}>
                  {videoStatus === 'missing'
                    ? '视频文件无法播放，大厅和试玩页也无法使用。请重新绑定。'
                    : '该视频仅在当前会话内可播，重进小程序或发布后可能无法播放。'}
                </Text>
              </View>
            </View>
          )}

          <View className={styles.assetActions}>
            <View
              className={styles.assetActionBtn}
              onClick={handleRebindLocal}
            >
              <Text>📹 重新选择本机视频</Text>
            </View>
            <View
              className={styles.assetActionBtn}
              style={{ backgroundColor: 'rgba(124,58,237,0.12)', color: '#7C3AED' }}
              onClick={() => setShowRebind(!showRebind)}
            >
              <Text>🔗 换成网络视频链接</Text>
            </View>
          </View>

          {showRebind && (
            <View className={styles.urlRebind}>
              <Input
                className={styles.urlInput}
                placeholder="粘贴 http(s):// 视频链接"
                placeholderStyle="color:#475569"
                value={rebindUrl}
                onInput={e => setRebindUrl(e.detail.value)}
              />
              <View className={styles.confirmBtn} onClick={handleRebindUrl}>
                <Text className={styles.confirmBtnText}>确定替换</Text>
              </View>
            </View>
          )}
        </View>

        <View className={styles.videoSection}>
          <Text className={styles.sectionTitle}>视频复核</Text>
          {videoError || !session.videoUrl ? (
            <View className={styles.videoError}>
              <Text className={styles.videoErrorIcon}>⚠️</Text>
              <Text className={styles.videoErrorText}>视频加载失败</Text>
              <Text className={styles.videoErrorDesc}>
                请使用上方的重新绑定功能，或换用网络视频链接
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
              {PLAYER_TYPES.map(type => {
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
            跳吓点复盘 · {playerFilter === 'all' ? '全部玩家' : PLAYER_TYPE_MAP[playerFilter].label}
          </Text>
          {jsStats.length === 0 || totalPlayers === 0 ? (
            <View className={styles.emptyTip}>
              <Text className={styles.emptyTipText}>暂无跳吓数据</Text>
            </View>
          ) : (
            jsStats.map(stat => {
              const js = session.jumpScares.find((j: JumpScarePoint) => j.id === stat.jumpScareId)
              if (!js) return null
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              const tagInfo = RESULT_TAG_MAP[stat.tag]
              const hasGap = stat.preCount > 0 && stat.postCount > 0
              let gapLabel = '匹配'
              let gapColor = '#10B981'
              if (hasGap) {
                const gapAbs = Math.abs(stat.expectVsActualGap)
                if (gapAbs > 0.2) {
                  gapLabel = stat.expectVsActualGap > 0 ? '比预期更吓人' : '预期过高'
                  gapColor = stat.expectVsActualGap > 0 ? '#DC2626' : '#7C3AED'
                }
              } else {
                gapLabel = '样本不足'
                gapColor = '#64748B'
              }
              const isSelected = selectedJsId === js.id
              const isExpanded = expandedJsId === js.id

              return (
                <View
                  key={js.id}
                  className={classnames(styles.jsListItem, isSelected && styles.jsSelected)}
                >
                  <View onClick={() => handleJumpToJs(js.time, js.id)}>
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
                      <View style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                        <View
                          className={styles.jsTag}
                          style={{ backgroundColor: tagInfo.bgColor, color: tagInfo.color }}
                        >
                          {tagInfo.label}
                        </View>
                        <View
                          className={styles.expandBtn}
                          onClick={(e) => toggleExpand(js.id, e)}
                        >
                          <Text style={{ fontSize: 20 }}>
                            {isExpanded ? '收起明细 ▲' : '展开明细 ▼'}
                          </Text>
                        </View>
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
                      {!hasGap && (
                        <Text style={{ textAlign: 'center', fontSize: 20, color: '#64748B', marginTop: 6 }}>
                          （预判样本不足，落差不计算）
                        </Text>
                      )}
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
                          {hasGap
                            ? `${stat.expectVsActualGap > 0 ? '+' : ''}${Math.round(stat.expectVsActualGap * 100)}%`
                            : '—'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {isExpanded && (
                    <View className={styles.breakdownWrap}>
                      <Text className={styles.breakdownTitle}>📊 按玩家类型明细</Text>
                      {stat.breakdown.map(bd => {
                        const info = PLAYER_TYPE_MAP[bd.playerType]
                        const total = bd.expectDist.reduce((a, b) => a + b, 0)
                        return (
                          <View key={bd.playerType} className={styles.breakdownRow}>
                            <View className={styles.bdHeader}>
                              <View className={styles.bdPlayer}>
                                <View className={styles.bdDot} style={{ backgroundColor: info.color }} />
                                <Text style={{ color: info.color, fontWeight: 600 }}>{info.label}</Text>
                              </View>
                              <View className={styles.bdCounts}>
                                <Text style={{ color: '#8B5CF6', marginRight: 12 }}>预判 N={bd.preCount}</Text>
                                <Text style={{ color: '#7C3AED' }}>感受 N={bd.postCount}</Text>
                              </View>
                            </View>
                            {bd.preCount > 0 && (
                              <>
                                <Text className={styles.bdSubTitle}>预判分布（1完全不怕 → 5非常怕）</Text>
                                <View className={styles.distBars}>
                                  {bd.expectDist.map((cnt, idx) => {
                                    const w = total > 0 ? (cnt / total) * 100 : 0
                                    return (
                                      <View key={idx} className={styles.distBarCol}>
                                        <View className={styles.distBar}>
                                          <View
                                            className={styles.distBarFill}
                                            style={{
                                              height: `${w}%`,
                                              backgroundColor: ['#64748B', '#10B981', '#F59E0B', '#EF4444', '#DC2626'][idx]
                                            }}
                                          />
                                        </View>
                                        <Text className={styles.distLabel}>{idx + 1}</Text>
                                        <Text className={styles.distCount}>{cnt}</Text>
                                      </View>
                                    )
                                  })}
                                </View>
                              </>
                            )}
                            {bd.postCount > 0 && (
                              <>
                                <Text className={styles.bdSubTitle}>后置反馈摘要</Text>
                                <View className={styles.bdPostMetrics}>
                                  <View className={styles.bdPostItem}>
                                    <Text className={styles.bdPostLabel}>被吓率</Text>
                                    <Text className={styles.bdPostVal} style={{ color: '#DC2626' }}>
                                      {Math.round(bd.scaredRate * 100)}%
                                    </Text>
                                  </View>
                                  <View className={styles.bdPostItem}>
                                    <Text className={styles.bdPostLabel}>廉价感</Text>
                                    <Text className={styles.bdPostVal} style={{ color: '#F59E0B' }}>
                                      {Math.round(bd.cheapRate * 100)}%
                                    </Text>
                                  </View>
                                  <View className={styles.bdPostItem}>
                                    <Text className={styles.bdPostLabel}>想继续</Text>
                                    <Text className={styles.bdPostVal} style={{ color: '#10B981' }}>
                                      {Math.round(bd.continueRate * 100)}%
                                    </Text>
                                  </View>
                                  <View className={styles.bdPostItem}>
                                    <Text className={styles.bdPostLabel}>预判均值</Text>
                                    <Text className={styles.bdPostVal} style={{ color: '#8B5CF6' }}>
                                      {bd.avgExpect.toFixed(1)}
                                    </Text>
                                  </View>
                                </View>
                              </>
                            )}
                            {bd.preCount === 0 && bd.postCount === 0 && (
                              <Text style={{ fontSize: 22, color: '#64748B', padding: '12rpx 0' }}>
                                该类型暂无样本
                              </Text>
                            )}
                          </View>
                        )
                      })}
                    </View>
                  )}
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
          style={!videoReusable ? { opacity: 0.6 } : {}}
        >
          <Text className={styles.primaryBtnText}>
            {videoReusable ? '开始试玩测试' : (videoStatus === 'missing' ? '视频失效' : '素材不稳定')}
          </Text>
        </View>
      </View>
    </ScrollView>
  )
}

export default TestDetailPage
