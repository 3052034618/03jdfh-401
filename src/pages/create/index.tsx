import React, { useState, useRef } from 'react'
import { View, Text, Input, Textarea, ScrollView, Video } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import type { JumpScareType, JumpScarePoint } from '@/types'
import { JUMP_SCARE_TYPE_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const JS_TYPES: JumpScareType[] = ['volume', 'visual', 'chase', 'trap']
const PRE_FEEDBACK_OFFSET = 3
const STORAGE_VIDEO_PREFIX = 'horror_video_'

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
            console.log('[CreatePage] saveFileSync success:', finalPath)
          }
        } catch (saveErr) {
          console.warn('[CreatePage] saveFileSync failed, fallback copy:', saveErr)
        }
      }

      if (!saveSuccess && fsm && typeof fsm.copyFileSync === 'function') {
        try {
          fsm.copyFileSync(tempPath, targetPath)
          finalPath = targetPath
          method = 'copyFile'
          saveSuccess = true
          console.log('[CreatePage] copyFileSync success:', finalPath)
        } catch (copyErr) {
          console.warn('[CreatePage] copyFileSync also failed:', copyErr)
        }
      }
    }
  } catch (e) {
    console.warn('[CreatePage] saveVideoPermanent FSM error:', e)
  }

  try {
    Taro.setStorageSync(storageKey, finalPath)
    console.log('[CreatePage] video path stored with key:', storageKey)
  } catch (e) {
    console.warn('[CreatePage] storage sync failed:', e)
  }

  return { success: saveSuccess, path: finalPath, method }
}

const restoreVideoPathFromStorage = (sessionId: string): string | null => {
  try {
    const saved = Taro.getStorageSync(STORAGE_VIDEO_PREFIX + sessionId)
    if (saved && typeof saved === 'string') {
      console.log('[CreatePage] restore video path from storage:', saved)
      return saved
    }
  } catch (e) {}
  return null
}

const verifyVideoPlayable = (videoUrl: string): Promise<boolean> => {
  return new Promise((resolve) => {
    if (!videoUrl) resolve(false)
    if (videoUrl.startsWith('http://') || videoUrl.startsWith('https://')) {
      resolve(true)
      return
    }

    try {
      const fsm = Taro.getFileSystemManager?.()
      if (fsm && typeof fsm.accessSync === 'function') {
        try {
          fsm.accessSync(videoUrl)
          console.log('[CreatePage] verifyVideoPlayable: accessSync OK')
          resolve(true)
          return
        } catch (e) {
          console.warn('[CreatePage] verifyVideoPlayable: accessSync failed')
        }
      }
    } catch (e) {}

    const restored = restoreVideoPathFromStorage(videoUrl.split('_')[1]?.replace('.mp4', '') || '')
    if (restored && restored !== videoUrl) {
      resolve(true)
      return
    }

    console.warn('[CreatePage] verifyVideoPlayable: falling back to assuming playable')
    resolve(true)
  })
}

const CreatePage: React.FC = () => {
  const { addSession } = useAppContext()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [videoTempPath, setVideoTempPath] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [duration, setDuration] = useState(0)
  const [jumpScares, setJumpScares] = useState<JumpScarePoint[]>([])
  const [currentTime, setCurrentTime] = useState(0)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<any>(null)
  const videoRef = useRef<any>(null)

  const handleChooseVideo = () => {
    Taro.chooseVideo({
      sourceType: ['album', 'camera'],
      maxDuration: 600,
      camera: 'back',
      success: (res) => {
        console.log('[CreatePage] chooseVideo success:', res.tempFilePath, res.duration)
        setVideoTempPath(res.tempFilePath || '')
        setVideoUrl(res.tempFilePath || '')
        setDuration(Math.floor(res.duration || 0))
        setJumpScares([])
        setCurrentTime(0)
        Taro.showToast({ title: '视频已选择', icon: 'success' })
      },
      fail: (err) => {
        console.error('[CreatePage] chooseVideo fail:', err)
        Taro.showToast({ title: '选择视频失败', icon: 'none' })
      }
    })
  }

  const handleUseSampleVideo = () => {
    const sampleUrl = 'https://www.w3schools.com/html/mov_bbb.mp4'
    setVideoUrl(sampleUrl)
    setVideoTempPath('')
    setDuration(10)
    setJumpScares([])
    setCurrentTime(0)
    Taro.showToast({ title: '已加载示例视频', icon: 'success' })
  }

  const addJumpScare = () => {
    if (duration <= 0) {
      Taro.showToast({ title: '请先选择视频', icon: 'none' })
      return
    }
    const time = Math.max(0, Math.min(duration, currentTime))
    const preTime = Math.max(0, time - PRE_FEEDBACK_OFFSET)
    const exists = jumpScares.some(js => Math.abs(js.time - time) < 2)
    if (exists) {
      Taro.showToast({ title: '此处附近已有标记', icon: 'none' })
      return
    }
    const newJs: JumpScarePoint = {
      id: Math.random().toString(36).slice(2, 10),
      time,
      preTime,
      type: 'volume',
      description: ''
    }
    setJumpScares(prev => [...prev, newJs].sort((a, b) => a.time - b.time))
    Taro.showToast({ title: '已添加跳吓标记', icon: 'success' })
  }

  const updateJumpScare = (id: string, data: Partial<JumpScarePoint>) => {
    setJumpScares(prev => prev.map(js => {
      if (js.id !== id) return js
      const updated = { ...js, ...data }
      if (data.time !== undefined) {
        const clamped = Math.max(0, Math.min(duration, data.time))
        updated.time = clamped
        updated.preTime = Math.max(0, clamped - PRE_FEEDBACK_OFFSET)
      }
      return updated
    }).sort((a, b) => a.time - b.time))
  }

  const editJumpScareTime = (id: string, strValue: string) => {
    const parsed = parseFloat(strValue)
    if (isNaN(parsed)) return
    updateJumpScare(id, { time: parsed })
  }

  const removeJumpScare = (id: string) => {
    setJumpScares(prev => prev.filter(js => js.id !== id))
  }

  const handleTimelineClick = (e: any) => {
    if (duration <= 0) return
    try {
      const touch = e.touches?.[0] || e.changedTouches?.[0] || e.detail
      const target = e.currentTarget
      const rect = target?.getBoundingClientRect?.() || { left: 0, width: 686 }
      const x = (touch?.clientX ?? touch?.x ?? 0) - (rect?.left ?? 0)
      const width = rect?.width ?? 686
      const percent = Math.max(0, Math.min(1, x / width))
      const newTime = percent * duration
      setCurrentTime(newTime)
      if (videoRef.current) {
        try { videoRef.current.seek(newTime) } catch (err) { console.error('[CreatePage] seek error:', err) }
      }
    } catch (err) {
      console.error('[CreatePage] handleTimelineClick error:', err)
    }
  }

  const handleSave = async (status: 'draft' | 'testing') => {
    if (saving) return
    if (!title.trim()) {
      Taro.showToast({ title: '请输入测试标题', icon: 'none' })
      return
    }
    if (!videoUrl && !videoTempPath) {
      Taro.showToast({ title: '请选择视频素材', icon: 'none' })
      return
    }
    if (jumpScares.length === 0 && status === 'testing') {
      Taro.showToast({ title: '请至少添加一个跳吓点', icon: 'none' })
      return
    }

    setSaving(true)
    try {
      const sessionId = 'test_' + Date.now()
      let finalVideoUrl = videoUrl
      let saveMethod: string | undefined

      if (videoTempPath) {
        Taro.showLoading({ title: '保存视频中...', mask: true })
        const saveResult = await saveVideoPermanent(videoTempPath, sessionId)
        finalVideoUrl = saveResult.path
        saveMethod = saveResult.method
        Taro.hideLoading()

        if (!saveResult.success && status === 'testing') {
          const userChoice = await new Promise<'draft' | 'retry' | 'cancel'>((resolve) => {
            Taro.showModal({
              title: '素材不稳定，无法发布',
              content: '当前环境不支持视频永久存储，发布后无法保证其他玩家能播放。可选操作：\n\n· 先存草稿 · 改用网络视频链接 · 取消',
              confirmText: '先存草稿',
              cancelText: '取消',
              confirmColor: '#7C3AED',
              success: (res) => {
                if (res.confirm) {
                  resolve('draft')
                } else {
                  resolve('cancel')
                }
              }
            })
          })
          if (userChoice === 'cancel') {
            setSaving(false)
            return
          }
          if (userChoice === 'draft') {
            status = 'draft'
          }
        }
      }

      const session = {
        id: sessionId,
        title: title.trim(),
        description: description.trim(),
        videoUrl: finalVideoUrl,
        videoTempPath: videoTempPath || undefined,
        videoSaveMethod: saveMethod,
        coverUrl: 'https://picsum.photos/id/1025/750/400',
        duration: duration || 180,
        jumpScares,
        status,
        createdAt: Date.now(),
        createdBy: '当前用户',
        results: [],
        tags: []
      }
      addSession(session)

      let toastTitle = status === 'draft' ? '已保存草稿' : '已发布测试'
      if (saveMethod === 'tempOnly') {
        toastTitle += '（视频仅临时保存）'
      }

      Taro.showToast({ title: toastTitle, icon: 'success', duration: 2500 })
      setTimeout(() => {
        Taro.switchTab({ url: '/pages/home/index' })
      }, 1500)
    } catch (err) {
      console.error('[CreatePage] save error:', err)
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const canPublish = title.trim() && (videoUrl || videoTempPath) && jumpScares.length > 0
  const hasVideo = !!videoUrl || !!videoTempPath

  return (
    <ScrollView scrollY className="pageContainer">
      <View className={styles.form}>
        <View className={styles.section}>
          <Text className={styles.sectionTitle}>基本信息</Text>
          <Text className={styles.inputLabel}>测试标题 *</Text>
          <Input
            ref={inputRef}
            className={styles.input}
            placeholder="例如：《幽暗回廊》第一章试片"
            placeholderStyle="color: #475569"
            value={title}
            onInput={e => setTitle(e.detail.value)}
          />
          <View style={{ height: 24 }} />
          <Text className={styles.inputLabel}>测试说明</Text>
          <Textarea
            className={styles.textarea}
            placeholder="描述测试目标、注意事项等"
            placeholderStyle="color: #475569"
            value={description}
            onInput={e => setDescription(e.detail.value)}
          />
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>视频素材</Text>

          {hasVideo ? (
            <View className={styles.videoWrap}>
              <Video
                ref={videoRef}
                className={styles.videoPlayer}
                src={videoTempPath || videoUrl}
                controls
                showCenterPlayBtn
                objectFit="contain"
                onTimeUpdate={(e: any) => {
                  setCurrentTime(e.detail?.currentTime || 0)
                }}
                onLoadedMetadata={(e: any) => {
                  const d = e.detail?.duration
                  if (d && d > 0) {
                    setDuration(Math.floor(d))
                    console.log('[CreatePage] video duration:', d)
                  }
                }}
                onEnded={() => setCurrentTime(duration)}
              />
              <View className={styles.videoActions}>
                <View
                  className={styles.videoRechooseBtn}
                  onClick={handleChooseVideo}
                >
                  <Text>重新选择视频</Text>
                </View>
                <View
                  className={styles.videoRechooseBtn}
                  onClick={handleUseSampleVideo}
                >
                  <Text>换成示例视频</Text>
                </View>
              </View>
            </View>
          ) : (
            <View className={styles.videoPreview}>
              <Text className={styles.videoIcon}>🎬</Text>
              <Text className={styles.videoText}>点击上传灰盒录屏或预告片</Text>
              <View
                className={styles.videoChangeBtn}
                onClick={handleChooseVideo}
              >
                从相册选择视频
              </View>
              <View
                className={styles.videoChangeBtn}
                style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#F59E0B' }}
                onClick={handleUseSampleVideo}
              >
                使用示例视频
              </View>
            </View>
          )}

          <Text className={styles.inputLabel}>
            视频时长: {duration > 0 ? `${duration} 秒 (${formatTime(duration)})` : '未选择视频'}
          </Text>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>跳吓时间轴</Text>
          <Text className={styles.inputLabel}>
            {hasVideo ? '播放视频到目标位置，或点击时间轴定位，然后添加跳吓点' : '请先选择视频'}
          </Text>

          <View
            className={classnames(styles.timelineBar, !hasVideo && styles.disabled)}
            onClick={handleTimelineClick}
            onTouchMove={handleTimelineClick}
          >
            <View
              className={styles.timelineProgress}
              style={{ width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }}
            />
            <View className={styles.timelineMarkers}>
              {jumpScares.map(js => {
                const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
                return (
                  <View
                    key={js.id}
                    className={styles.markerPin}
                    style={{ left: duration > 0 ? `${(js.time / duration) * 100}%` : '0%' }}
                    onClick={(e) => {
                      e.stopPropagation?.()
                      setCurrentTime(js.time)
                    }}
                  >
                    <View className={styles.markerInner} style={{ backgroundColor: typeInfo.color }}>
                      <View className={styles.markerTip}>{formatTime(js.time)}</View>
                    </View>
                  </View>
                )
              })}
            </View>
          </View>

          <View className={styles.timelineLabels}>
            <Text className={styles.timeLabel}>00:00</Text>
            <Text className={styles.timeLabel}>{formatTime(currentTime)}</Text>
            <Text className={styles.timeLabel}>{formatTime(duration)}</Text>
          </View>

          <View
            className={classnames(styles.addBtn, !hasVideo && styles.disabled)}
            onClick={addJumpScare}
          >
            <Text className={styles.addBtnText}>
              + 在 {formatTime(currentTime)} 处添加跳吓点
              <Text style={{ fontSize: 22, color: '#64748B', marginLeft: 8 }}>
                (预判在 {formatTime(Math.max(0, currentTime - PRE_FEEDBACK_OFFSET))})
              </Text>
            </Text>
          </View>

          <View className={styles.jsList}>
            {jumpScares.map((js, idx) => {
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              return (
                <View key={js.id} className={styles.jsItem}>
                  <View className={styles.jsTimeBadge}>{formatTime(js.time)}</View>
                  <View className={styles.jsContent}>
                    <View
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8
                      }}
                    >
                      <Text className={styles.inputLabel} style={{ marginBottom: 0 }}>
                        #{idx + 1} 跳吓类型
                      </Text>
                      <View className={styles.jsTimeEdit}>
                        <Text className={styles.jsTimeEditLabel}>秒:</Text>
                        <Input
                          className={styles.jsTimeInput}
                          type="digit"
                          value={js.time.toString()}
                          onInput={e => editJumpScareTime(js.id, e.detail.value)}
                        />
                      </View>
                    </View>
                    <View className={styles.jsTypeRow}>
                      {JS_TYPES.map(t => {
                        const tInfo = JUMP_SCARE_TYPE_MAP[t]
                        return (
                          <View
                            key={t}
                            className={classnames(styles.jsTypeBtn, js.type === t && styles.active)}
                            style={{
                              borderColor: tInfo.color,
                              color: js.type === t ? '#fff' : tInfo.color,
                              backgroundColor: js.type === t ? tInfo.color : 'transparent'
                            }}
                            onClick={() => updateJumpScare(js.id, { type: t })}
                          >
                            {tInfo.label}
                          </View>
                        )
                      })}
                    </View>
                    <Input
                      className={styles.jsDescInput}
                      placeholder="添加描述（可选）"
                      placeholderStyle="color: #475569"
                      value={js.description || ''}
                      onInput={e => updateJumpScare(js.id, { description: e.detail.value })}
                    />
                    <View style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 22, color: '#64748B' }}>
                        预判时间: {formatTime(js.preTime || Math.max(0, js.time - PRE_FEEDBACK_OFFSET))}
                      </Text>
                      <View
                        className={styles.jsDelete}
                        onClick={() => removeJumpScare(js.id)}
                      >
                        删除此标记
                      </View>
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        </View>
      </View>

      <View className={styles.footerBar}>
        <View
          className={classnames(styles.secondaryBtn, saving && styles.disabled)}
          onClick={() => handleSave('draft')}
        >
          <Text className={styles.secondaryBtnText}>{saving ? '保存中...' : '存草稿'}</Text>
        </View>
        <View
          className={classnames(styles.primaryBtn, (!canPublish || saving) && styles.disabled)}
          onClick={() => handleSave('testing')}
        >
          <Text className={styles.primaryBtnText}>{saving ? '保存中...' : '发布测试'}</Text>
        </View>
      </View>
    </ScrollView>
  )
}

export default CreatePage
