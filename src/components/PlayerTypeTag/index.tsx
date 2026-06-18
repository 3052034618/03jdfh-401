import React from 'react'
import { View, Text } from '@tarojs/components'
import type { PlayerType } from '@/types'
import { PLAYER_TYPE_MAP } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

interface Props {
  type: PlayerType
  size?: 'sm' | 'md'
  showDesc?: boolean
}

const PlayerTypeTag: React.FC<Props> = ({ type, size = 'md', showDesc = false }) => {
  const info = PLAYER_TYPE_MAP[type]
  return (
    <View className={classnames(styles.tag, styles[size])}>
      <View className={styles.dot} style={{ backgroundColor: info.color }} />
      <Text className={styles.label}>{info.label}</Text>
      {showDesc && <Text className={styles.desc}>{info.desc}</Text>}
    </View>
  )
}

export default PlayerTypeTag
