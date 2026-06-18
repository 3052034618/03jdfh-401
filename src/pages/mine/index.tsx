import React from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useAppContext } from '@/store/AppContext'
import PlayerTypeTag from '@/components/PlayerTypeTag'
import type { PlayerType } from '@/types'
import { PLAYER_TYPE_MAP } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

const PLAYER_TYPES: PlayerType[] = ['veteran', 'newbie', 'story']

const MinePage: React.FC = () => {
  const { sessions, currentPlayerType, setCurrentPlayerType } = useAppContext()

  const myCreated = sessions.filter(s => s.createdBy === '当前用户').length
  const myTested = sessions.reduce((acc, s) => acc + s.results.filter(r => r.playerType === currentPlayerType).length, 0)

  const handleMenuClick = (key: string) => {
    Taro.showToast({ title: `功能开发中: ${key}`, icon: 'none' })
  }

  return (
    <View className="pageContainer">
      <View className={styles.container}>
        <View className={styles.profileCard}>
          <View className={styles.avatar}>👻</View>
          <View className={styles.profileInfo}>
            <Text className={styles.name}>恐怖测试员</Text>
            <Text className={styles.role}>
              {currentPlayerType ? PLAYER_TYPE_MAP[currentPlayerType].label : '尚未选择玩家类型'}
            </Text>
          </View>
        </View>

        <View className={styles.statsRow}>
          <View className={styles.statItem}>
            <Text className={styles.statNum}>{myCreated}</Text>
            <Text className={styles.statLabel}>我创建的测试</Text>
          </View>
          <View className={styles.statItem}>
            <Text className={styles.statNum}>{myTested}</Text>
            <Text className={styles.statLabel}>我参与的试片</Text>
          </View>
          <View className={styles.statItem}>
            <Text className={styles.statNum}>{sessions.length}</Text>
            <Text className={styles.statLabel}>全部测试数</Text>
          </View>
        </View>

        <View className={styles.tipCard}>
          <Text className={styles.tipTitle}>💡 测试小贴士</Text>
          <Text className={styles.tipText}>
            请佩戴耳机进行测试，确保环境安静。选择与自己匹配的玩家类型可以让测试数据更精准，帮助开发者优化游戏体验。
          </Text>
        </View>

        <View className={styles.playerTypeSection}>
          <Text className={styles.sectionTitle}>选择你的玩家类型</Text>
          <View className={styles.typeList}>
            {PLAYER_TYPES.map(type => {
              const info = PLAYER_TYPE_MAP[type]
              const isActive = currentPlayerType === type
              return (
                <View
                  key={type}
                  className={classnames(styles.typeOption, isActive && styles.active)}
                  onClick={() => setCurrentPlayerType(type)}
                >
                  <View className={styles.typeDot} style={{ backgroundColor: info.color }} />
                  <View className={styles.typeInfo}>
                    <Text className={styles.typeName}>{info.label}</Text>
                    <Text className={styles.typeDesc}>{info.desc}</Text>
                  </View>
                  {isActive && <View className={styles.checkMark}>✓</View>}
                </View>
              )
            })}
          </View>
        </View>

        <View className={styles.section}>
          <Text className={styles.sectionTitle}>更多功能</Text>
          <View className={styles.menuItem} onClick={() => handleMenuClick('我的报告')}>
            <View className={styles.menuIcon}>📊</View>
            <Text className={styles.menuText}>我的测试报告</Text>
            <Text className={styles.menuArrow}>›</Text>
          </View>
          <View className={styles.menuItem} onClick={() => handleMenuClick('收藏')}>
            <View className={styles.menuIcon}>⭐</View>
            <Text className={styles.menuText}>收藏的测试</Text>
            <Text className={styles.menuArrow}>›</Text>
          </View>
          <View className={styles.menuItem} onClick={() => handleMenuClick('消息')}>
            <View className={styles.menuIcon}>🔔</View>
            <Text className={styles.menuText}>消息通知</Text>
            <Text className={styles.menuArrow}>›</Text>
          </View>
          <View className={styles.menuItem} onClick={() => handleMenuClick('设置')}>
            <View className={styles.menuIcon}>⚙️</View>
            <Text className={styles.menuText}>设置</Text>
            <Text className={styles.menuArrow}>›</Text>
          </View>
          <View className={styles.menuItem} onClick={() => handleMenuClick('关于')}>
            <View className={styles.menuIcon}>ℹ️</View>
            <Text className={styles.menuText}>关于恐怖试片室</Text>
            <Text className={styles.menuArrow}>›</Text>
          </View>
        </View>
      </View>
    </View>
  )
}

export default MinePage
