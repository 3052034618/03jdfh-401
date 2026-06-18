import React from 'react'
import { View, Text } from '@tarojs/components'
import type { ResultTag as ResultTagType } from '@/types'
import { RESULT_TAG_MAP } from '@/types'
import styles from './index.module.scss'
import classnames from 'classnames'

interface Props {
  tag: ResultTagType
  size?: 'sm' | 'md'
}

const ResultTagComponent: React.FC<Props> = ({ tag, size = 'md' }) => {
  const info = RESULT_TAG_MAP[tag]
  return (
    <View
      className={classnames(styles.tag, styles[size])}
      style={{ backgroundColor: info.bgColor, color: info.color, borderColor: info.color }}
    >
      <Text className={styles.label}>{info.label}</Text>
    </View>
  )
}

export default ResultTagComponent
