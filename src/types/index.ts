export type JumpScareType = 'volume' | 'visual' | 'chase' | 'trap'

export type PlayerType = 'veteran' | 'newbie' | 'story'

export type ResultTag = 'keep' | 'delay' | 'padding'

export interface JumpScarePoint {
  id: string
  time: number
  type: JumpScareType
  description?: string
  preTime?: number
}

export interface PreFeedbackItem {
  jumpScareId: string
  expectScared: number
  timestamp: number
}

export interface PostFeedbackItem {
  jumpScareId: string
  scared: boolean
  wantContinue: boolean
  isCheap: boolean
  affectStory: boolean
  timestamp: number
}

export interface JumpScareFeedback {
  jumpScareId: string
  pre?: PreFeedbackItem
  post?: PostFeedbackItem
}

export interface PlayerResult {
  playerType: PlayerType
  feedbacks: JumpScareFeedback[]
  completedAt: number
}

export interface TestSession {
  id: string
  title: string
  description: string
  videoUrl: string
  videoTempPath?: string
  videoSaveMethod?: 'http' | 'saveFile' | 'copyFile' | 'tempOnly'
  coverUrl: string
  duration: number
  jumpScares: JumpScarePoint[]
  status: 'draft' | 'testing' | 'completed'
  createdAt: number
  createdBy: string
  results: PlayerResult[]
  tags?: ResultTag[]
}

export const JUMP_SCARE_TYPE_MAP: Record<JumpScareType, { label: string; color: string }> = {
  volume: { label: '音量爆点', color: '#EF4444' },
  visual: { label: '画面突现', color: '#8B5CF6' },
  chase: { label: '追逐转场', color: '#F59E0B' },
  trap: { label: '假安全屋反杀', color: '#EC4899' }
}

export const PLAYER_TYPE_MAP: Record<PlayerType, { label: string; color: string; desc: string }> = {
  veteran: { label: '恐怖游戏老玩家', color: '#10B981', desc: '玩过10款以上恐怖游戏' },
  newbie: { label: '恐怖游戏新手', color: '#F59E0B', desc: '很少接触恐怖游戏' },
  story: { label: '只看剧情党', color: '#7C3AED', desc: '更关注剧情而非惊吓' }
}

export const RESULT_TAG_MAP: Record<ResultTag, { label: string; color: string; bgColor: string }> = {
  keep: { label: '可保留', color: '#10B981', bgColor: 'rgba(16, 185, 129, 0.15)' },
  delay: { label: '建议延后', color: '#F59E0B', bgColor: 'rgba(245, 158, 11, 0.15)' },
  padding: { label: '需要增加铺垫', color: '#EF4444', bgColor: 'rgba(239, 68, 68, 0.15)' }
}

export const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

export const formatDate = (timestamp: number): string => {
  const date = new Date(timestamp)
  const y = date.getFullYear()
  const m = (date.getMonth() + 1).toString().padStart(2, '0')
  const d = date.getDate().toString().padStart(2, '0')
  return `${y}-${m}-${d}`
}

export type VideoAssetStatus = 'http_ok' | 'local_saved' | 'local_temp' | 'missing' | 'unknown'

export const getVideoStatusLabel = (status: VideoAssetStatus): { label: string; color: string; bg: string; desc: string } => {
  switch (status) {
    case 'http_ok':
      return { label: '网络视频', color: '#10B981', bg: 'rgba(16,185,129,0.15)', desc: '稳定可复用' }
    case 'local_saved':
      return { label: '本地已保存', color: '#7C3AED', bg: 'rgba(124,58,237,0.15)', desc: '本机持久化存储' }
    case 'local_temp':
      return { label: '临时缓存', color: '#F59E0B', bg: 'rgba(245,158,11,0.15)', desc: '仅当前会话可用' }
    case 'missing':
      return { label: '已失效', color: '#DC2626', bg: 'rgba(220,38,38,0.15)', desc: '无法播放，需重新绑定' }
    case 'unknown':
    default:
      return { label: '未知', color: '#64748B', bg: 'rgba(100,116,139,0.15)', desc: '请检查视频链接' }
  }
}
