import React, { useState, useRef } from 'react'
import { View, Text, Input, Textarea, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import type { JumpScareType, JumpScarePoint } from '@/types'
import { JUMP_SCARE_TYPE_MAP, formatTime } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const JS_TYPES: JumpScareType[] = ['volume', 'visual', 'chase', 'trap']

const CreatePage: React.FC = () => {
  const { addSession } = useAppContext()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [jumpScares, setJumpScares] = useState<JumpScarePoint[]>([])
  const [currentTime, setCurrentTime] = useState(0)
  const duration = 180
  const inputRef = useRef<any>(null)

  const addJumpScare = () => {
    const time = Math.max(0, Math.min(duration, currentTime))
    const exists = jumpScares.some(js => Math.abs(js.time - time) < 2)
    if (exists) {
      Taro.showToast({ title: '此处附近已有标记', icon: 'none' })
      return
    }
    const newJs: JumpScarePoint = {
      id: Math.random().toString(36).slice(2, 10),
      time,
      type: 'volume',
      description: ''
    }
    setJumpScares(prev => [...prev, newJs].sort((a, b) => a.time - b.time))
    Taro.showToast({ title: '已添加跳吓标记', icon: 'success' })
  }

  const updateJumpScare = (id: string, data: Partial<JumpScarePoint>) => {
    setJumpScares(prev => prev.map(js => js.id === id ? { ...js, ...data } : js))
  }

  const removeJumpScare = (id: string) => {
    setJumpScares(prev => prev.filter(js => js.id !== id))
  }

  const handleTimelineClick = (e: any) => {
    try {
      const touch = e.touches?.[0] || e.changedTouches?.[0] || e.detail
      const target = e.currentTarget
      const rect = target?.getBoundingClientRect?.() || { left: 0, width: 686 }
      const x = (touch?.clientX ?? touch?.x ?? 0) - (rect?.left ?? 0)
      const width = rect?.width ?? 686
      const percent = Math.max(0, Math.min(1, x / width))
      setCurrentTime(percent * duration)
    } catch (err) {
      console.error('[CreatePage] handleTimelineClick error:', err)
    }
  }

  const handleSave = (status: 'draft' | 'testing') => {
    if (!title.trim()) {
      Taro.showToast({ title: '请输入测试标题', icon: 'none' })
      return
    }
    if (jumpScares.length === 0 && status === 'testing') {
      Taro.showToast({ title: '请至少添加一个跳吓点', icon: 'none' })
      return
    }
    const session = {
      id: 'test_' + Date.now(),
      title: title.trim(),
      description: description.trim(),
      videoUrl: videoUrl || 'https://www.w3schools.com/html/mov_bbb.mp4',
      coverUrl: 'https://picsum.photos/id/1025/750/400',
      duration,
      jumpScares,
      status,
      createdAt: Date.now(),
      createdBy: '当前用户',
      results: [],
      tags: []
    }
    addSession(session)
    Taro.showToast({
      title: status === 'draft' ? '已保存草稿' : '已发布测试',
      icon: 'success'
    })
    setTimeout(() => {
      Taro.switchTab({ url: '/pages/home/index' })
    }, 800)
  }

  const canPublish = title.trim() && jumpScares.length > 0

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
          <View className={styles.videoPreview}>
            <Text className={styles.videoIcon}>🎬</Text>
            <Text className={styles.videoText}>
              {videoUrl ? '视频已上传（示例链接）' : '点击上传灰盒录屏或预告片'}
            </Text>
            <View
              className={styles.videoChangeBtn}
              onClick={() => {
                setVideoUrl('https://www.w3schools.com/html/mov_bbb.mp4')
                Taro.showToast({ title: '已添加示例视频', icon: 'success' })
              }}
            >
              添加示例视频
            </View>
          </View>
          <Text className={styles.inputLabel}>视频时长 (秒): {duration}s</Text>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>跳吓时间轴</Text>
          <Text className={styles.inputLabel}>点击时间轴添加标记，或拖动滑块定位</Text>

          <View
            className={styles.timelineBar}
            onClick={handleTimelineClick}
            onTouchMove={handleTimelineClick}
          >
            <View
              className={styles.timelineProgress}
              style={{ width: `${(currentTime / duration) * 100}%` }}
            />
            <View className={styles.timelineMarkers}>
              {jumpScares.map(js => {
                const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
                return (
                  <View
                    key={js.id}
                    className={styles.markerPin}
                    style={{ left: `${(js.time / duration) * 100}%` }}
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

          <View className={styles.addBtn} onClick={addJumpScare}>
            <Text className={styles.addBtnText}>+ 在 {formatTime(currentTime)} 处添加跳吓点</Text>
          </View>

          <View className={styles.jsList}>
            {jumpScares.map((js, idx) => {
              const typeInfo = JUMP_SCARE_TYPE_MAP[js.type]
              return (
                <View key={js.id} className={styles.jsItem}>
                  <View className={styles.jsTimeBadge}>{formatTime(js.time)}</View>
                  <View className={styles.jsContent}>
                    <Text
                      className={styles.inputLabel}
                      style={{ marginBottom: 8 }}
                    >#{idx + 1} 跳吓类型</Text>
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
                    <View
                      className={styles.jsDelete}
                      onClick={() => removeJumpScare(js.id)}
                    >
                      删除此标记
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
          className={styles.secondaryBtn}
          onClick={() => handleSave('draft')}
        >
          <Text className={styles.secondaryBtnText}>存草稿</Text>
        </View>
        <View
          className={classnames(styles.primaryBtn, !canPublish && styles.disabled)}
          onClick={() => handleSave('testing')}
        >
          <Text className={styles.primaryBtnText}>发布测试</Text>
        </View>
      </View>
    </ScrollView>
  )
}

export default CreatePage
