import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'

import SourceSelector, {
  type SourceSelectorType as _SourceSelectorType,
  // type SourceSelectorProps as _SourceSelectorProps,
} from '@/components/SourceSelector'
import BoardsList, { type BoardsListType, type BoardsListProps } from '../BoardsList'
import { BorderWidths } from '@/theme'
import { createStyle, toast } from '@/utils/tools'
import { handleCollect, handlePlay } from '../listAction'
import boardState, { type InitState } from '@/store/leaderboard/state'
import { useTheme } from '@/store/theme/hook'
import { getBoardsList } from '@/core/leaderboard'
import { useNetRetryRefresh } from '@/utils/useNetRetryRefresh'
import { playRecommendList } from '@/core/recommend'

type Sources = Readonly<InitState['sources']>
// type SourceSelectorProps = _SourceSelectorProps<Sources>
type SourceSelectorType = _SourceSelectorType<Sources>

export interface LeftBarProps {
  onChangeList: (source: LX.OnlineSource, id: string) => void
}

export interface LeftBarType {
  setBound: (source: LX.OnlineSource, id: string) => void
}

export default forwardRef<LeftBarType, LeftBarProps>(({ onChangeList }, ref) => {
  const theme = useTheme()
  const sourceSelectorRef = useRef<SourceSelectorType>(null)
  const boardsListRef = useRef<BoardsListType>(null)
  const boundInfo = useRef<{ source: LX.OnlineSource, id: string | null }>({ source: 'kw', id: null })
  // 供榜单列表拉取官方封面 / 播放量 / 预告使用
  const [boardSource, setBoardSource] = useState<LX.OnlineSource>('kw')
  useImperativeHandle(ref, () => ({
    setBound(source, listId) {
      boundInfo.current = { source, id: listId }
      setBoardSource(source)
      sourceSelectorRef.current?.setSourceList(boardState.sources, source)
      void getBoardsList(source).then(list => {
        boardsListRef.current?.setList(list, listId)
      })
    },
  }), [])


  const reloadBoardsRef = useRef<() => void>(() => {})
  reloadBoardsRef.current = () => {
    const { source, id } = boundInfo.current
    if (!source) return
    void getBoardsList(source).then(list => {
      if (!list.length) return
      boardsListRef.current?.setList(list, id ?? list[0].id)
    }).catch(() => {})
  }
  // 网络恢复后自动补齐排行榜列表，避免开机空档期显示空白/联网失败
  useNetRetryRefresh(['boards__'], () => reloadBoardsRef.current())

  const onSourceChange = (source: LX.OnlineSource) => {
    boundInfo.current.source = source
    setBoardSource(source)
    void getBoardsList(source).then(list => {
      const id = list[0].id
      requestAnimationFrame(() => {
        boardsListRef.current?.setList(list, id)
        requestAnimationFrame(() => {
          onChangeList(source, id)
        })
      })
    })
  }
  const onBoundChange: BoardsListProps['onBoundChange'] = (id) => {
    boundInfo.current.id = id
    onChangeList(boundInfo.current.source, id)
  }
  const onPlay: BoardsListProps['onPlay'] = (id) => {
    boundInfo.current.id = id
    void handlePlay(id, boardState.listDetailInfo.list)
  }
  const onCollect: BoardsListProps['onCollect'] = (id, name) => {
    boundInfo.current.id = id
    void handleCollect(id, name, boundInfo.current.source)
  }
  const onRecommend: BoardsListProps['onRecommend'] = () => {
    void playRecommendList().then(() => {
      toast(global.i18n.t('recommend_play_success'))
    }).catch(err => {
      console.warn('[recommend] 播放推荐失败', err)
      toast(String(err?.message ?? global.i18n.t('recommend_play_failed')))
    })
  }

  return (
    <View style={{ ...styles.container, borderRightColor: theme['c-list-header-border-bottom'] }}>
      <View style={styles.selector}>
        <SourceSelector ref={sourceSelectorRef} onSourceChange={onSourceChange} />
      </View>
      <BoardsList
        ref={boardsListRef}
        source={boardSource}
        onBoundChange={onBoundChange}
        onPlay={onPlay}
        onCollect={onCollect}
        onRecommend={onRecommend}
      />
    </View>
  )
})

const styles = createStyle({
  container: {
    flexDirection: 'column',
    width: '26%',
    maxWidth: 180,
    minWidth: 110,
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: BorderWidths.normal,
  },
  selector: {
    height: 38,
  },
})

