import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { View, Image, TouchableWithoutFeedback, StyleSheet, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native'

import { useTheme } from '@/store/theme/hook'

export interface SlideshowProps {
  images: ImageSourcePropType[]
  /** 自动切换间隔（毫秒），<=0 表示不自动切换 */
  interval?: number
  style?: StyleProp<ViewStyle>
  /** 点击第 n 张图时触发 */
  onPress?: (index: number) => void
  /** 是否显示底部指示点 */
  showIndicator?: boolean
}

/**
 * 轮播图组件（纯 JS/RN 实现，不依赖 WebView 与 RN Skia）。
 *
 * 对应魔改包 assets/slideshow 下由 WebView 加载 HTML 实现的启动/首页轮播能力，
 * 这里用原生视图实现，避免为了几张静态图引入 WebView 依赖。
 */
export default memo(({ images, interval = 4000, style, onPress, showIndicator = true }: SlideshowProps) => {
  const theme = useTheme()
  const [activeIndex, setActiveIndex] = useState(0)
  const indexRef = useRef(0)

  useEffect(() => {
    indexRef.current = 0
    setActiveIndex(0)
  }, [images])

  useEffect(() => {
    if (interval <= 0 || images.length <= 1) return
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % images.length
      indexRef.current = next
      setActiveIndex(next)
    }, interval)
    return () => {
      clearInterval(timer)
    }
  }, [images, interval])

  const handlePress = useCallback(() => {
    onPress?.(indexRef.current)
  }, [onPress])

  if (!images.length) return null

  return (
    <TouchableWithoutFeedback onPress={onPress ? handlePress : undefined}>
      <View style={[styles.container, style]}>
        {images.map((source, index) => (
          <Image
            key={index}
            source={source}
            resizeMode="cover"
            style={[styles.image, index === activeIndex ? styles.imageActive : styles.imageHidden]}
          />
        ))}
        {showIndicator && images.length > 1
          ? (
              <View style={styles.indicator}>
                {images.map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.dot,
                      { backgroundColor: index === activeIndex ? theme['c-primary'] : 'rgba(255,255,255,0.45)' },
                    ]}
                  />
                ))}
              </View>
            )
          : null}
      </View>
    </TouchableWithoutFeedback>
  )
})

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  imageActive: {
    opacity: 1,
  },
  imageHidden: {
    opacity: 0,
  },
  indicator: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 4,
  },
})
