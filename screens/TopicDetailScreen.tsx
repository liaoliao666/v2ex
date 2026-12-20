import { Entypo, Feather } from '@expo/vector-icons'
import { RouteProp, useRoute } from '@react-navigation/native'
import { FlashList, FlashListRef } from '@shopify/flash-list'
import { useAtom, useAtomValue } from 'jotai'
import { last } from 'lodash-es'
import {
  Fragment,
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Animated,
  ListRenderItem,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import Toast from 'react-native-toast-message'

import BottomSheet from '@/components/BottomSheet'
import Empty from '@/components/Empty'
import Html from '@/components/Html'
import IconButton from '@/components/IconButton'
import NavBar, { useNavBarHeight } from '@/components/NavBar'
import {
  FallbackComponent,
  withQuerySuspense,
} from '@/components/QuerySuspense'
import { LineSeparator } from '@/components/Separator'
import StyledActivityIndicator from '@/components/StyledActivityIndicator'
import StyledBlurView from '@/components/StyledBlurView'
import StyledImage from '@/components/StyledImage'
import StyledRefreshControl from '@/components/StyledRefreshControl'
import TopicDetailPlaceholder from '@/components/placeholder/TopicDetailPlaceholder'
import TopicPlaceholder from '@/components/placeholder/TopicPlaceholder'
import ReplyBox, { ReplyInfo } from '@/components/topic/ReplyBox'
import ReplyItem from '@/components/topic/ReplyItem'
import TopicInfo, {
  LikeTopic,
  ThankTopic,
  VoteButton,
} from '@/components/topic/TopicInfo'
import {
  RepliesMode,
  repliesModeAtom,
  replyThreadStyleAtom,
} from '@/jotai/repliesMode'
import { colorSchemeAtom } from '@/jotai/themeAtom'
import { uiAtom } from '@/jotai/uiAtom'
import { navigation } from '@/navigation/navigationRef'
import { Reply, ReplyQuote, Topic, k } from '@/servicies'
import { RootStackParamList } from '@/types'
import { isSelf } from '@/utils/authentication'
import { queryClient } from '@/utils/query'
import {
  REPLY_THREAD_STYLES,
  ReplyThreadStyle,
  ThreadReply,
  buildReplyThreads,
} from '@/utils/replyThreads'
import { BizError } from '@/utils/request'
import tw from '@/utils/tw'
import { getBaseURL, openURL } from '@/utils/url'
import useMount from '@/utils/useMount'
import { useRefreshByUser } from '@/utils/useRefreshByUser'
import { useScreenWidth } from '@/utils/useScreenWidth'

type ReplyListEntry = ThreadReply & { collapsed: boolean }

const REPLY_LIST_PERFORMANCE_PROPS = {
  initialNumToRender: 6,
  maxToRenderPerBatch: 4,
  updateCellsBatchingPeriod: 50,
  windowSize: 7,
} as const

const REPLY_MODE_OPTIONS = [
  { label: '默认', value: 'default' },
  { label: '最新', value: 'reverse' },
] as {
  label: string
  value: RepliesMode
}[]
const AnimatedFlashList = Animated.createAnimatedComponent(FlashList) as any

function keyExtractor(item: ReplyListEntry) {
  return String(item.reply.id)
}

const TopicDetailHeader = memo(function TopicDetailHeader({
  topic,
  orderBy,
  showLoading,
  onAppend,
  onOrderByChange,
  threadStyle,
  onThreadStyleChange,
}: {
  topic: Topic
  orderBy: RepliesMode
  showLoading: boolean
  threadStyle: ReplyThreadStyle
  onThreadStyleChange: () => void
  onAppend: () => void
  onOrderByChange: (value: RepliesMode) => void
}) {
  const { colors, fontSize } = useAtomValue(uiAtom)
  const threadLabel = REPLY_THREAD_STYLES.find(
    item => item.value === threadStyle
  )?.label

  return (
    <TopicInfo topic={topic} onAppend={onAppend}>
      <View
        style={tw`flex-row flex-wrap items-center gap-x-2 pt-1.5 mt-2 border-t border-solid border-[${colors.divider}]`}
      >
        <View style={tw`flex-row items-center gap-2`}>
          <Text
            style={tw`text-[${colors.foreground}] ${fontSize.medium} font-semibold`}
          >
            全部回复
          </Text>
          {showLoading && <StyledActivityIndicator size="small" />}
        </View>
        <View style={tw`ml-auto -mr-2.5 flex-row items-center max-w-full`}>
          <TouchableOpacity
            onPress={onThreadStyleChange}
            accessibilityRole="button"
            accessibilityLabel="选择楼中楼显示方式"
            accessibilityValue={{ text: threadLabel }}
            style={tw`flex-row shrink items-center gap-1 min-h-11 px-3`}
          >
            <Text
              numberOfLines={1}
              style={tw`shrink ${fontSize.small} text-[${colors.default}]`}
            >
              {threadLabel}
            </Text>
            <Feather name="chevron-down" size={14} color={colors.default} />
          </TouchableOpacity>
          <View style={tw`w-px h-3 mx-1 bg-[${colors.neutral}] opacity-60`} />
          {REPLY_MODE_OPTIONS.map(({ label, value }) => {
            const active = orderBy === value
            return (
              <TouchableOpacity
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                activeOpacity={active ? 1 : 0.5}
                onPress={() => {
                  if (!active) onOrderByChange(value)
                }}
                style={tw`items-center justify-center min-h-11 px-2.5`}
              >
                <Text
                  style={tw.style(
                    fontSize.small,
                    active
                      ? `text-[${colors.foreground}] font-semibold`
                      : `text-[${colors.default}]`
                  )}
                >
                  {label}
                </Text>
                {active && (
                  <View
                    style={tw`absolute bottom-1 w-4 h-0.5 rounded-full bg-[${colors.primary}]`}
                  />
                )}
              </TouchableOpacity>
            )
          })}
        </View>
      </View>
    </TopicInfo>
  )
})

export default withQuerySuspense(TopicDetailScreen, {
  LoadingComponent: () => {
    const { params } = useRoute<RouteProp<RootStackParamList, 'TopicDetail'>>()
    return (
      <TopicDetailPlaceholder topic={params}>
        <TopicPlaceholder />
      </TopicDetailPlaceholder>
    )
  },
  FallbackComponent: props => {
    const { params } = useRoute<RouteProp<RootStackParamList, 'TopicDetail'>>()
    return (
      <TopicDetailPlaceholder topic={params} isError>
        <FallbackComponent {...props} />
      </TopicDetailPlaceholder>
    )
  },
})

function TopicDetailScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'TopicDetail'>>()
  const {
    data,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetching,
  } = k.topic.detail.useSuspenseInfiniteQuery({
    variables: { id: params.id },
  })

  const topic = last(data?.pages)!
  const [isFetchingAllPage, setIsFetchingAllPage] = useState(false)
  const fetchAllPages = useCallback(async () => {
    if (isFetchingAllPage) return

    setIsFetchingAllPage(true)
    try {
      const pageToData = Object.fromEntries(
        data!.pageParams.map((page, i) => [page, data!.pages[i]])
      )
      const allPageNo = Array.from({
        length: topic.last_page,
      }).map((_, i) => i + 1)
      const pageDatas = await Promise.all(
        allPageNo.map(page => {
          if (!pageToData[page] || page === topic.last_page) {
            return k.topic.detail.fetcher(
              {
                id: params.id,
              },
              {
                pageParam: page,
              }
            )
          }
          return pageToData[page]
        })
      )

      queryClient.setQueryData(
        k.topic.detail.getKey({ id: params.id }),
        allPageNo.reduce(
          (acc, p, i) => {
            acc.pageParams[i] = p
            acc.pages[i] = pageDatas[i]
            return acc
          },
          {
            pages: [],
            pageParams: [],
          } as typeof data
        )
      )
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: error instanceof BizError ? error.message : '请求失败',
      })
    } finally {
      setIsFetchingAllPage(false)
    }
  }, [data, isFetchingAllPage, params.id, topic.last_page])

  useMount(() => {
    if (hasNextPage) {
      fetchNextPage()
    }
  })

  const { isRefetchingByUser, refetchByUser } = useRefreshByUser(refetch)
  const [repliesMode = 'default', setRepliesMode] = useAtom(repliesModeAtom)
  const [orderBy, setOrderBy] = useState<RepliesMode>(
    repliesMode === 'reverse' ? 'reverse' : 'default'
  )
  const rawReplies = useMemo(() => {
    const seenReplyIds = new Set<number>()
    const replies: Reply[] = []

    data?.pages.forEach(page => {
      page.replies.forEach(reply => {
        if (seenReplyIds.has(reply.id)) return

        seenReplyIds.add(reply.id)
        replies.push(reply)
      })
    })

    return replies
  }, [data?.pages])
  const [storedThreadStyle = 'off', setThreadStyle] =
    useAtom(replyThreadStyleAtom)
  const threadStyle = REPLY_THREAD_STYLES.some(
    item => item.value === storedThreadStyle
  )
    ? storedThreadStyle
    : 'off'
  const [collapsedReplyIds, setCollapsedReplyIds] = useState<Set<number>>(
    () => new Set()
  )
  const [preview, setPreview] = useState<ReplyQuote | null>(null)
  const [pendingReplyId, setPendingReplyId] = useState<number>()
  const flatListRef = useRef<FlashListRef<ReplyListEntry>>(null)
  const screenWidth = useScreenWidth()
  const [showThreadStyles, setShowThreadStyles] = useState(false)
  const threadReplies = useMemo(
    () => buildReplyThreads(rawReplies, threadStyle, orderBy === 'reverse'),
    [rawReplies, threadStyle, orderBy]
  )
  const replyListData = useMemo<ReplyListEntry[]>(
    () =>
      threadReplies
        .filter(
          entry =>
            !entry.ancestors.some(parent => collapsedReplyIds.has(parent.id))
        )
        .map(entry => ({
          ...entry,
          collapsed: collapsedReplyIds.has(entry.reply.id),
        })),
    [threadReplies, collapsedReplyIds]
  )
  useEffect(() => {
    if (pendingReplyId === undefined) return
    const index = replyListData.findIndex(
      entry => entry.reply.id === pendingReplyId
    )
    if (index < 0) return
    flatListRef.current?.scrollToIndex({
      index,
      animated: true,
      viewPosition: 0.2,
    })
    setPendingReplyId(undefined)
  }, [pendingReplyId, replyListData])
  const chooseThreadStyle = useCallback(() => {
    setShowThreadStyles(true)
  }, [])
  const [replyInfo, setReplyInfo] = useState<ReplyInfo | null>(null)
  const toggleReplyCollapse = useCallback((replyId: number) => {
    startTransition(() => {
      setCollapsedReplyIds(prev => {
        const next = new Set(prev)
        if (next.has(replyId)) {
          next.delete(replyId)
        } else {
          next.add(replyId)
        }
        return next
      })
    })
  }, [])
  const handleReply = useCallback(
    (username: string, replyNo?: number) =>
      setReplyInfo({ topicId: topic.id, username, replyNo }),
    [topic.id]
  )
  const handleAppend = useCallback(() => {
    setReplyInfo({ topicId: topic.id, isAppend: true })
  }, [topic.id])
  const handleOrderByChange = useCallback(
    async (v: RepliesMode) => {
      if (v === 'reverse' && (isFetching || isFetchingAllPage)) {
        Toast.show({
          type: 'error',
          text1: '请等待当前请求完成后再切换',
        })
        return
      }

      if (v === 'reverse' && hasNextPage && topic.last_page - topic.page > 9) {
        Toast.show({
          type: 'error',
          text1: '该帖子页数过多无法启用最新模式',
        })
        return
      }

      if (v !== 'reverse') {
        setRepliesMode(v)
      }

      startTransition(() => {
        setCollapsedReplyIds(new Set())
        setOrderBy(v)
      })

      if (v === 'reverse' && hasNextPage) {
        // using fetchNextPage if the topic has only a next page
        if (topic.last_page - topic.page === 1) {
          fetchNextPage()
          return
        }

        // fetch all page
        fetchAllPages()
      }
    },
    [
      fetchAllPages,
      fetchNextPage,
      hasNextPage,
      isFetching,
      isFetchingAllPage,
      setRepliesMode,
      topic.last_page,
      topic.page,
    ]
  )
  const { colors, fontSize } = useAtomValue(uiAtom)
  const openReply = useCallback(
    (reference: ReplyQuote, showPreview = false) => {
      const index = replyListData.findIndex(
        entry =>
          entry.reply.id === reference.id ||
          (reference.no !== undefined && entry.reply.no === reference.no)
      )
      if (showPreview && reference.content) {
        setPreview(reference)
      } else if (index >= 0) {
        flatListRef.current?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.2,
        })
      } else if (threadReplies.some(entry => entry.reply.id === reference.id)) {
        const target = threadReplies.find(
          entry => entry.reply.id === reference.id
        )!
        setCollapsedReplyIds(
          previous =>
            new Set(
              [...previous].filter(
                id => !target.ancestors.some(parent => parent.id === id)
              )
            )
        )
        setPendingReplyId(target.reply.id)
      } else if (reference.no || reference.id) {
        openURL(
          `${getBaseURL()}/t/${topic.id}?p=${Math.ceil(
            (reference.no || 1) / 100
          )}${reference.id ? `#r_${reference.id}` : `#reply${reference.no}`}`
        )
      }
    },
    [replyListData, threadReplies, topic.id]
  )
  const renderItem: ListRenderItem<ReplyListEntry> = useCallback(
    ({ item }) => (
      <ReplyItem
        reply={item.reply}
        thread={item}
        threadStyle={threadStyle}
        topicId={topic.id}
        once={topic.once}
        hightlight={params.hightlightReplyNo === item.reply.no}
        collapsed={item.collapsed}
        onToggleCollapse={
          threadStyle === 'tree' && item.children.length
            ? () => toggleReplyCollapse(item.reply.id)
            : undefined
        }
        onOpenReply={openReply}
        onReply={handleReply}
      />
    ),
    [
      topic.id,
      topic.once,
      params.hightlightReplyNo,
      threadStyle,
      toggleReplyCollapse,
      openReply,
      handleReply,
    ]
  )

  const colorScheme = useAtomValue(colorSchemeAtom)

  const navbarHeight = useNavBarHeight()

  const safeAreaInsets = useSafeAreaInsets()

  const scrollY = useRef(new Animated.Value(0)).current

  return (
    <View style={tw`flex-1 bg-[${colors.base100}]`}>
      <AnimatedFlashList
        ref={flatListRef}
        key={colorScheme}
        data={replyListData}
        keyExtractor={keyExtractor}
        ItemSeparatorComponent={
          threadStyle === 'nested' || threadStyle === 'tree'
            ? undefined
            : LineSeparator
        }
        {...REPLY_LIST_PERFORMANCE_PROPS}
        removeClippedSubviews={false}
        maintainVisibleContentPosition={{ disabled: true }}
        contentContainerStyle={{
          paddingTop: navbarHeight,
        }}
        refreshControl={
          <StyledRefreshControl
            refreshing={isRefetchingByUser}
            onRefresh={refetchByUser}
            progressViewOffset={navbarHeight}
          />
        }
        renderItem={renderItem}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          {
            useNativeDriver: true,
          }
        )}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage()
          }
        }}
        onEndReachedThreshold={0.3}
        ListHeaderComponent={
          <View>
            <TopicDetailHeader
              topic={topic}
              orderBy={orderBy}
              showLoading={
                (isFetching || isFetchingAllPage) && !isRefetchingByUser
              }
              onAppend={handleAppend}
              onOrderByChange={handleOrderByChange}
              threadStyle={threadStyle}
              onThreadStyleChange={chooseThreadStyle}
            />
          </View>
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <StyledActivityIndicator style={tw`py-4`} />
          ) : null
        }
        ListEmptyComponent={<Empty description="目前还没有回复" />}
      />

      <BottomSheet
        visible={showThreadStyles}
        title="楼中楼显示方式"
        onClose={() => setShowThreadStyles(false)}
      >
        <ThreadStyleOptions
          threadStyle={threadStyle}
          onSelect={value => {
            setShowThreadStyles(false)
            if (value === threadStyle) return
            setCollapsedReplyIds(new Set())
            setThreadStyle(value)
          }}
        />
      </BottomSheet>
      <BottomSheet
        visible={!!preview}
        title={preview?.username || '回复预览'}
        subtitle={preview?.no ? `第 ${preview.no} 楼` : undefined}
        onClose={() => setPreview(null)}
      >
        <ScrollView contentContainerStyle={tw`p-4`}>
          {preview?.content && (
            <Html
              source={{ html: preview.content }}
              contentWidth={screenWidth - 32}
            />
          )}
        </ScrollView>
      </BottomSheet>
      {replyInfo ? (
        <ReplyBox
          replyInfo={replyInfo}
          onCancel={() => {
            setReplyInfo(null)
          }}
          onSuccess={() => {
            refetch()
            setReplyInfo(null)
          }}
          once={topic.once}
        />
      ) : (
        <View
          style={tw.style(
            `flex-row items-center justify-between pt-4 pb-[${Math.max(
              safeAreaInsets.bottom,
              16
            )}px] px-4 border-t border-solid border-[${colors.divider}]`
          )}
        >
          <VoteButton topic={topic} />

          <View style={tw`flex flex-row flex-shrink-0 ml-auto gap-4`}>
            <IconButton
              color={colors.default}
              activeColor={colors.foreground}
              size={24}
              name="arrow-collapse-up"
              onPress={() => {
                flatListRef.current?.scrollToOffset({ offset: 0 })
              }}
            />

            {!isSelf(topic.member?.username) && <ThankTopic topic={topic} />}

            <LikeTopic topic={topic} />

            <Pressable
              style={tw.style(`flex-row items-center relative`)}
              onPress={() => {
                setReplyInfo({ topicId: topic.id })
              }}
            >
              {({ pressed }) => (
                <Fragment>
                  <IconButton
                    color={colors.default}
                    activeColor={colors.primary}
                    icon={<Feather name="message-circle" />}
                    pressed={pressed}
                    size={24}
                  />

                  {!!topic.reply_count && (
                    <Text
                      style={tw.style(
                        `text-[10px] absolute -top-1 left-4 px-0.5  bg-[${colors.base100}] text-[${colors.default}] rounded-sm overflow-hidden`
                      )}
                    >
                      {topic.reply_count}
                    </Text>
                  )}
                </Fragment>
              )}
            </Pressable>

            <TouchableOpacity
              style={tw`relative`}
              onPress={() => {
                navigation.push('MemberDetail', {
                  username: topic.member?.username!,
                })
              }}
            >
              <StyledImage
                style={tw`rounded-full w-7 h-7`}
                source={topic.member?.avatar}
              />

              <View
                style={tw.style(
                  `w-full absolute -bottom-1 flex-row items-center justify-center`
                )}
              >
                <View
                  style={tw`border border-[${colors.divider}] border-solid px-1 bg-[${colors.base100}] rounded-full`}
                >
                  <Entypo name="link" size={10} color={colors.primary} />
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <View style={tw`absolute top-0 inset-x-0`}>
        <StyledBlurView style={tw`absolute inset-0`} />

        <NavBar>
          <Animated.Text
            numberOfLines={1}
            style={tw.style(
              `text-[${colors.foreground}] ${fontSize.large} font-semibold absolute inset-x-0`,
              {
                opacity: scrollY.interpolate({
                  inputRange: [0, 96],
                  outputRange: [1, 0],
                }),
              }
            )}
          >
            帖子
          </Animated.Text>
          <Animated.Text
            numberOfLines={1}
            style={tw.style(
              `text-[${colors.foreground}] ${fontSize.large} font-semibold absolute w-full inset-x-0`,
              {
                opacity: scrollY.interpolate({
                  inputRange: [70, 96],
                  outputRange: [0, 1],
                }),
                transform: [
                  {
                    translateY: scrollY.interpolate({
                      inputRange: [70, 106],
                      outputRange: [36, 0],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              }
            )}
          >
            {topic.title}
          </Animated.Text>
        </NavBar>
      </View>
    </View>
  )
}

function ThreadStyleOptions({
  threadStyle,
  onSelect,
}: {
  threadStyle: ReplyThreadStyle
  onSelect: (value: ReplyThreadStyle) => void
}) {
  const { colors, fontSize } = useAtomValue(uiAtom)
  return (
    <ScrollView contentContainerStyle={tw`py-5 px-2.5`}>
      <View
        style={tw`w-full max-w-[540px] self-center flex-row flex-wrap gap-y-4`}
      >
        {REPLY_THREAD_STYLES.map(({ value, label }) => {
          const selected = value === threadStyle
          const flat = value === 'off'
          return (
            <TouchableOpacity
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={
                flat ? `${label}，默认，按楼层顺序平铺` : label
              }
              accessibilityState={{ checked: selected }}
              onPress={() => onSelect(value)}
              style={flat ? tw`w-full flex-row items-center` : tw`w-1/2`}
            >
              <View style={tw.style('px-1.5', flat && 'w-1/2')}>
                <View
                  style={tw.style(
                    'rounded-xl',
                    { aspectRatio: 1.8 },
                    selected
                      ? `border-2 border-[${colors.primary}]`
                      : `border border-[${colors.divider}]`
                  )}
                >
                  <ThreadStylePreview value={value} />
                </View>
                {selected && (
                  <View
                    style={tw`absolute -top-1.5 right-0 w-6 h-6 items-center justify-center rounded-full border-2 border-[${colors.base100}] bg-[${colors.primary}]`}
                  >
                    <Feather
                      name="check"
                      size={15}
                      color={colors.primaryContent}
                    />
                  </View>
                )}
              </View>
              <View style={flat ? tw`flex-1 px-2` : tw`items-center mt-1.5`}>
                <View style={tw`flex-row items-center gap-1.5 flex-wrap`}>
                  <Text
                    style={tw.style(
                      fontSize.medium,
                      selected
                        ? `font-semibold text-[${colors.foreground}]`
                        : `text-[${colors.default}]`
                    )}
                  >
                    {label}
                  </Text>
                  {flat && (
                    <Text
                      style={tw`px-1.5 rounded bg-[${colors.base200}] text-[${colors.default}] ${fontSize.tiny}`}
                    >
                      默认
                    </Text>
                  )}
                </View>
                {flat && (
                  <Text
                    style={tw`mt-1 text-[${colors.default}] ${fontSize.small}`}
                  >
                    按楼层顺序平铺显示
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          )
        })}
      </View>
    </ScrollView>
  )
}

function ThreadStylePreview({ value }: { value: ReplyThreadStyle }) {
  const { colors } = useAtomValue(uiAtom)
  const blue = '#5064d9'
  const green = '#269467'
  const orange = '#c57a24'
  const purple = '#9660ce'
  const row = (x: number, y: number, color: string, width?: number) => (
    <G x={x} y={y}>
      <Circle r={3.8} fill={color} stroke="none" />
      <Path d="M9 -2h15" strokeOpacity={0.32} />
      {width && <Path d={`M9 3h${width}`} strokeOpacity={0.16} />}
    </G>
  )

  const panel = (
    x: number,
    y: number,
    width: number,
    height: number,
    inset = false
  ) => (
    <Rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={4}
      fill={inset ? colors.base200 : colors.base100}
      stroke={colors.foreground}
      strokeWidth={1}
      strokeOpacity={inset ? 0.07 : 0.17}
    />
  )

  return (
    <Svg width="100%" height="100%" viewBox="0 0 162 90">
      {value === 'nested' && panel(21, 21, 132, 62, true)}
      {value === 'tree' && (
        <Path
          d="M13 12v52q0 6 6 6h6M13 25q0 6 6 6h6M26 31v14q0 6 6 6h6"
          stroke={colors.foreground}
          strokeOpacity={0.22}
          fill="none"
        />
      )}
      {value === 'lines' && (
        <>
          <Path
            d="M27 11H17v68h10M17 45h10"
            stroke={blue}
            strokeWidth={1.5}
            fill="none"
          />
          <Path
            d="M27 28H10v34h17"
            stroke={green}
            strokeWidth={1.5}
            fill="none"
          />
        </>
      )}
      {value === 'quotes' && (
        <>
          {panel(21, 19, 132, 43, true)}
          {panel(28, 31, 118, 18)}
        </>
      )}
      <G
        stroke={colors.foreground}
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
      >
        {value !== 'lines' && row(13, 11, blue, 111)}
        {value === 'off' && (
          <>
            {row(13, 38, green, 118)}
            {row(13, 65, orange, 101)}
            <Path d="M22 20h72M22 47h55M22 74h88" strokeOpacity={0.16} />
            <Path
              d="M9 28h144M9 55h144"
              strokeWidth={0.8}
              strokeOpacity={0.15}
            />
          </>
        )}
        {value === 'quote' && (
          <>
            {row(13, 33, green)}
            <Rect
              x={21}
              y={36}
              width={126}
              height={9}
              rx={1}
              fill={blue}
              fillOpacity={0.1}
              stroke="none"
            />
            <Path d="M22 37v7M28 40h15" stroke={blue} strokeOpacity={0.72} />
            <Path d="M49 40h74M22 50h109M22 55h70" strokeOpacity={0.16} />
            {row(13, 73, orange, 96)}
          </>
        )}
        {value === 'preview' && (
          <>
            {row(13, 41, green, 105)}
            {row(13, 74, orange, 73)}
            <Path
              d="M40 21h10M58 21h10M76 21h10M45 39h13"
              stroke={blue}
              strokeWidth={6}
              strokeOpacity={0.25}
            />
            {panel(59, 46, 87, 30)}
            {row(68, 55, blue, 57)}
            <Path d="M77 64h44M77 69h51" strokeOpacity={0.16} />
            <Path
              d="M53 38l2 10 2-4 5-1z"
              fill={colors.foreground}
              stroke="none"
            />
          </>
        )}
        {value === 'nested' && (
          <>
            {row(31, 29, green, 91)}
            {row(31, 44, orange, 77)}
            {row(31, 59, purple, 98)}
            {row(31, 74, '#208c9c', 84)}
          </>
        )}
        {value === 'tree' && (
          <>
            {row(26, 31, green, 91)}
            {row(39, 51, orange, 78)}
            {row(26, 70, purple, 98)}
          </>
        )}
        {value === 'lines' && (
          <>
            {row(27, 11, blue, 101)}
            {row(27, 28, green, 83)}
            {row(27, 45, orange, 107)}
            {row(27, 62, purple, 76)}
            {row(27, 79, '#208c9c', 93)}
          </>
        )}
        {value === 'quotes' && (
          <>
            {row(30, 26, purple)}
            {row(37, 39, green, 80)}
            <Path d="M30 55h94M22 70h112M22 76h82" strokeOpacity={0.16} />
          </>
        )}
      </G>
    </Svg>
  )
}
