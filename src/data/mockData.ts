import type { TestSession, PlayerType, JumpScareFeedback, JumpScarePoint, ResultTag } from '@/types'

const generateId = (): string => Math.random().toString(36).slice(2, 10)

const mockJumpScares1: JumpScarePoint[] = [
  { id: generateId(), time: 12, preTime: 9, type: 'volume', description: '走廊尽头突然关门' },
  { id: generateId(), time: 45, preTime: 42, type: 'visual', description: '镜中鬼脸闪现' },
  { id: generateId(), time: 98, preTime: 95, type: 'trap', description: '关门后转身遇怪' },
  { id: generateId(), time: 156, preTime: 152, type: 'chase', description: '安全屋被破门追逐' }
]

const mockJumpScares2: JumpScarePoint[] = [
  { id: generateId(), time: 8, preTime: 5, type: 'visual', description: '窗外人影闪过' },
  { id: generateId(), time: 30, preTime: 27, type: 'volume', description: '收音机突然开启' },
  { id: generateId(), time: 72, preTime: 68, type: 'chase', description: '地下室追逐战' },
  { id: generateId(), time: 120, preTime: 116, type: 'trap', description: '假结局反杀' },
  { id: generateId(), time: 165, preTime: 162, type: 'visual', description: '主角脸部变形' }
]

const mockJumpScares3: JumpScarePoint[] = [
  { id: generateId(), time: 20, preTime: 17, type: 'volume', description: '钢琴自动弹奏' },
  { id: generateId(), time: 55, preTime: 52, type: 'visual', description: '画中人眨眼' }
]

const generateFeedbacks = (jsList: JumpScarePoint[], playerType: PlayerType): JumpScareFeedback[] => {
  const scaredRateMap: Record<PlayerType, number> = { veteran: 0.3, newbie: 0.8, story: 0.6 }
  const cheapRateMap: Record<PlayerType, number> = { veteran: 0.5, newbie: 0.2, story: 0.4 }
  const rate = scaredRateMap[playerType]
  const cheapRate = cheapRateMap[playerType]

  return jsList.map(js => ({
    jumpScareId: js.id,
    pre: {
      jumpScareId: js.id,
      expectScared: Math.floor(Math.random() * 5) + 1,
      timestamp: Date.now()
    },
    post: {
      jumpScareId: js.id,
      scared: Math.random() < rate,
      wantContinue: Math.random() > 0.15,
      isCheap: Math.random() < cheapRate,
      affectStory: Math.random() < 0.2,
      timestamp: Date.now()
    }
  }))
}

const generateResults = (jsList: JumpScarePoint[]) => {
  const types: PlayerType[] = ['veteran', 'veteran', 'newbie', 'newbie', 'newbie', 'story', 'story']
  return types.map(type => ({
    playerType: type,
    feedbacks: generateFeedbacks(jsList, type),
    completedAt: Date.now() - Math.random() * 86400000
  }))
}

const calcTags = (session: TestSession): ResultTag[] => {
  const tags: ResultTag[] = []
  if (session.results.length === 0) return tags

  const allPosts = session.results.flatMap(r => r.feedbacks.filter(f => f.post).map(f => f.post!))
  if (allPosts.length === 0) return tags

  const scaredCount = allPosts.filter(f => f.scared).length
  const cheapCount = allPosts.filter(f => f.isCheap).length
  const rate = scaredCount / allPosts.length
  const cheapRate = cheapCount / allPosts.length

  if (rate < 0.3) tags.push('padding')
  else if (rate > 0.7 && cheapRate > 0.4) tags.push('delay')
  else tags.push('keep')

  return tags
}

const session1: TestSession = {
  id: 'test_001',
  title: '《幽暗回廊》灰盒预告片测试',
  description: '内测版本第一章主要跳吓点试片，招募5名玩家测试惊吓强度',
  videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
  coverUrl: 'https://picsum.photos/id/1025/750/400',
  duration: 180,
  jumpScares: mockJumpScares1,
  status: 'completed',
  createdAt: Date.now() - 86400000 * 3,
  createdBy: '运营小王',
  results: generateResults(mockJumpScares1),
  tags: []
}
session1.tags = calcTags(session1)

const session2: TestSession = {
  id: 'test_002',
  title: '《古屋低语》第二章跳吓测试',
  description: '测试地下室追逐战和假结局的惊吓效果',
  videoUrl: 'https://www.w3schools.com/html/movie.mp4',
  coverUrl: 'https://picsum.photos/id/1015/750/400',
  duration: 200,
  jumpScares: mockJumpScares2,
  status: 'testing',
  createdAt: Date.now() - 86400000,
  createdBy: '制作人老李',
  results: generateResults(mockJumpScares2),
  tags: []
}
session2.tags = calcTags(session2)

const session3: TestSession = {
  id: 'test_003',
  title: '《午夜琴键》Demo试片',
  description: '钢琴主题恐怖游戏，验证氛围型跳吓的接受度',
  videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
  coverUrl: 'https://picsum.photos/id/1039/750/400',
  duration: 90,
  jumpScares: mockJumpScares3,
  status: 'draft',
  createdAt: Date.now() - 3600000,
  createdBy: '关卡设计师阿紫',
  results: [],
  tags: []
}

export const mockTestSessions: TestSession[] = [session1, session2, session3]

export const STORAGE_KEY_SESSIONS = 'horror_test_sessions'
export const STORAGE_KEY_PLAYER_TYPE = 'horror_test_player_type'
