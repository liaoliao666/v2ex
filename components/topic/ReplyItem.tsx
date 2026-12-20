import { useActionSheet } from '@expo/react-native-action-sheet'
import { Feather } from '@expo/vector-icons'
import { CustomMixedRenderer } from '@native-html/render'
import { useRecyclingState } from '@shopify/flash-list'
import { adjustHue, mix } from 'color2k'
import { produce } from 'immer'
import { useAtomValue } from 'jotai'
import { compact, find, findIndex, isBoolean } from 'lodash-es'
import { Fragment, memo, useMemo, useState } from 'react'
import { Platform, Pressable, Share, Text, View } from 'react-native'
import Toast from 'react-native-toast-message'
import { inferData } from 'react-query-kit'

import { v2exURL } from '@/jotai/baseUrlAtom'
import { enabledParseContentAtom } from '@/jotai/enabledParseContent'
import { store } from '@/jotai/store'
import { colorSchemeAtom } from '@/jotai/themeAtom'
import { uiAtom } from '@/jotai/uiAtom'
import { navigation } from '@/navigation/navigationRef'
import { Reply, ReplyQuote, k } from '@/servicies'
import { isSelf, isSignined } from '@/utils/authentication'
import { confirm } from '@/utils/confirm'
import { queryClient } from '@/utils/query'
import {
  ReplyThreadStyle,
  ThreadReply,
  getReplyTreeLayout,
  getThreadReplyContent,
} from '@/utils/replyThreads'
import { BizError } from '@/utils/request'
import { sleep } from '@/utils/sleep'
import tw from '@/utils/tw'

import Html from '../Html'
import ImageRenderer from '../Html/ImageRenderer'
import IconButton from '../IconButton'
import StyledImage from '../StyledImage'
import ProBadge from './ProBadge'

const badgeStyle = tw`items-center justify-center px-[3px] py-px rounded-sm`

const ReplyImage: CustomMixedRenderer = props => (
  <ImageRenderer
    key={props.tnode.attributes.src}
    {...props}
    placeholderHeight={24}
  />
)
const replyRenderers = { img: ReplyImage }

export default memo(ReplyItem)

function ReplyItem({
  reply,
  topicId,
  once,
  hightlight,
  onReply,
  related,
  inModalScreen,
  thread,
  threadStyle = 'off',
  collapsed = false,
  onToggleCollapse,
  onOpenReply,
}: {
  topicId: number
  once?: string
  reply: Reply
  hightlight?: boolean
  onReply: (username: string, replyNo?: number) => void
  related?: boolean
  inModalScreen?: boolean
  thread?: ThreadReply
  threadStyle?: ReplyThreadStyle
  collapsed?: boolean
  onToggleCollapse?: () => void
  onOpenReply?: (reference: ReplyQuote, preview?: boolean) => void
}) {
  const [isParsed, setIsParsed] = useRecyclingState(
    store.get(enabledParseContentAtom)!,
    [reply.id]
  )
  const [contentWidth, setContentWidth] = useState<number>()
  const [showEarlierQuotes, setShowEarlierQuotes] = useRecyclingState(false, [
    reply.id,
  ])
  const { colors, fontSize } = useAtomValue(uiAtom)
  const lineColors = useMemo(
    () =>
      [0, 72, 144, 216, 288].map(hue =>
        mix(adjustHue(colors.primary, hue), colors.foreground, 0.15)
      ),
    [colors.primary, colors.foreground]
  )
  const borderColor = mix(colors.base200, colors.default, 0.24)
  const treeColor = mix(colors.default, colors.base100, 0.6)
  const chipColor = mix(colors.primary, colors.base100, 0.92)
  const nested = threadStyle === 'nested' && !!thread?.depth
  const tree =
    threadStyle === 'tree' && thread ? getReplyTreeLayout(thread) : undefined
  const depth = tree?.depth || 0
  const showReferences =
    threadStyle !== 'off' &&
    threadStyle !== 'preview' &&
    !!thread?.references.length &&
    (threadStyle !== 'nested' || !thread.depth) &&
    (threadStyle !== 'tree' || !thread.depth || tree?.inline)
  const earlierQuotes: ReplyQuote[] =
    thread && thread.ancestors.length > 1
      ? thread.ancestors.slice(0, -1).map(parent => ({
          id: parent.id,
          no: parent.no,
          username: parent.member.username,
          content: parent.content,
        }))
      : thread?.references[0]?.earlier || []
  const badgeTextStyle = tw.style(fontSize.tiny, {
    lineHeight: 12,
    includeFontPadding: false,
  })
  const sourceHtml =
    isParsed && reply.parsed_content ? reply.parsed_content : reply.content
  const replyHtml = useMemo(
    () =>
      threadStyle === 'tree' && thread?.ancestors.length
        ? getThreadReplyContent(
            sourceHtml,
            thread.ancestors[thread.ancestors.length - 1].member.username
          )
        : sourceHtml,
    [sourceHtml, threadStyle, thread?.ancestors]
  )
  const contentInset =
    60 + depth * 20 + (nested ? 40 : threadStyle === 'lines' ? 48 : 0)
  const openMember = () => {
    if (inModalScreen) navigation.goBack()
    else navigation.push('MemberDetail', { username: reply.member.username })
  }
  const referenceChip = (reference: ReplyQuote, key?: number) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={`预览 ${reference.username} 的回复`}
      onPress={() => onOpenReply?.(reference, true)}
      hitSlop={4}
      style={tw.style(`rounded px-1.5 py-0.5`, { backgroundColor: chipColor })}
    >
      <Text style={tw`${fontSize.small} text-[${colors.primary}]`}>
        ↩ {reference.no ? `#${reference.no}` : reference.username}
      </Text>
    </Pressable>
  )
  const quote = (
    reference: ReplyQuote,
    full = false,
    key?: number,
    historical = false
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={`查看 ${reference.username} 的第 ${
        reference.no || '?'
      } 层回复`}
      onPress={() => onOpenReply?.(reference)}
      hitSlop={4}
      style={({ pressed }) =>
        tw.style(
          `rounded my-1 px-2 py-1.5`,
          full ? `border` : `border-l-2`,
          {
            backgroundColor: historical ? colors.base100 : colors.base200,
            borderColor,
          },
          pressed && `opacity-70`
        )
      }
    >
      <View style={tw`flex-row items-center gap-1`}>
        {full ? (
          <Text style={tw`${fontSize.medium} text-[${colors.default}]`}>“</Text>
        ) : (
          <Feather name="corner-up-left" size={12} color={colors.default} />
        )}
        <Text
          numberOfLines={1}
          style={tw`${fontSize.small} font-medium text-[${colors.default}] flex-shrink`}
        >
          {reference.username || '原回复'}
        </Text>
        {!!reference.no && (
          <Text style={tw`${fontSize.small} text-[${colors.default}]`}>
            #{reference.no}
          </Text>
        )}
        {!full && !!reference.text && (
          <Text
            numberOfLines={1}
            style={tw`${fontSize.small} text-[${colors.default}] flex-1 ml-1`}
          >
            {reference.text}
          </Text>
        )}
      </View>
      {full && !historical && key === 0 && earlierQuotes.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showEarlierQuotes }}
            onPress={event => {
              event.stopPropagation()
              setShowEarlierQuotes(!showEarlierQuotes)
            }}
            style={tw`flex-row items-center gap-1 py-1`}
          >
            <Feather
              name={showEarlierQuotes ? 'chevron-up' : 'chevron-down'}
              size={12}
              color={colors.default}
            />
            <Text style={tw`${fontSize.small} text-[${colors.default}]`}>
              上文 · {earlierQuotes.length} 条引用
            </Text>
            <Text style={tw`${fontSize.small} text-[${colors.primary}]`}>
              {showEarlierQuotes ? '收起' : '展开'}
            </Text>
          </Pressable>
          {showEarlierQuotes &&
            earlierQuotes.map((parent, index) =>
              quote(parent, true, index, true)
            )}
        </>
      )}
      {full && reference.content && (
        <View
          style={tw.style(`pt-1 overflow-hidden`, {
            maxHeight:
              ((tw.style(fontSize.medium).lineHeight as number) || 20) * 6,
          })}
        >
          <Html
            renderers={replyRenderers}
            source={{ html: reference.content }}
            contentWidth={
              contentWidth === undefined
                ? undefined
                : Math.max(0, contentWidth - (historical ? 36 : 18))
            }
            paddingX={contentInset + (historical ? 36 : 18)}
            inModalScreen={inModalScreen}
          />
        </View>
      )}
    </Pressable>
  )

  return (
    <View
      style={tw.style(
        `px-4 py-3`,
        `bg-[${
          hightlight ? colors.base200 : nested ? colors.base200 : colors.base100
        }]`,
        nested && `ml-12 mr-4 px-2 py-2`,
        nested && thread.groupStart && `rounded-t-md mt-1`,
        nested && thread.groupEnd && `rounded-b-md mb-3`,
        (threadStyle === 'nested' || threadStyle === 'tree') &&
          !thread?.depth &&
          `border-t border-[${colors.divider}]`,
        depth > 0 && { marginLeft: depth * 20 },
        isBoolean(related) && !related && `opacity-64`
      )}
    >
      {nested && !thread.groupStart && (
        <View
          pointerEvents="none"
          style={tw.style(`absolute top-0 left-2 right-2 border-t`, {
            borderColor,
          })}
        />
      )}
      {tree &&
        tree.continues.map((continues, index) => {
          const parent = !tree.inline && index === depth - 1
          if (!continues && !parent) return null
          const left = 28 + (index - depth) * 20
          return (
            <Fragment key={index}>
              {continues && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left,
                    top: 0,
                    bottom: 0,
                    width: 1,
                    backgroundColor: treeColor,
                  }}
                />
              )}
              {parent && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left,
                    top: 0,
                    width: 16 - left,
                    height: 24,
                    borderLeftWidth: 1,
                    borderBottomWidth: 1,
                    borderBottomLeftRadius: 8,
                    borderColor: treeColor,
                  }}
                />
              )}
            </Fragment>
          )
        })}
      {tree?.inline && (
        <View
          pointerEvents="none"
          style={tw.style(`absolute left-7 top-0 h-3 border-l`, {
            borderColor: treeColor,
          })}
        />
      )}
      {tree &&
        ((!!thread?.children.length && !collapsed) ||
          tree.continuesAtLimit) && (
          <View
            pointerEvents="none"
            style={tw.style(`absolute left-7 top-9 bottom-0 border-l`, {
              borderColor: treeColor,
            })}
          />
        )}
      {threadStyle === 'lines' &&
        thread?.lanes.map(line => (
          <View
            key={line.root}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 16 + line.lane * 8,
              width: 2,
              top: line.start ? 24 : 0,
              bottom: line.end ? undefined : 0,
              height: line.end ? 24 : undefined,
              backgroundColor: lineColors[line.root % lineColors.length],
            }}
          />
        ))}
      {threadStyle === 'lines' && thread?.lane !== undefined && (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 24,
              left: 16 + thread.lane * 8,
              width: 48 - thread.lane * 8,
              height: 2,
              backgroundColor:
                lineColors[
                  (thread.ancestors[0]?.id ?? reply.id) % lineColors.length
                ],
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 21,
              left: 14 + thread.lane * 8,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor:
                lineColors[
                  (thread.ancestors[0]?.id ?? reply.id) % lineColors.length
                ],
            }}
          />
        </>
      )}
      <View style={tw.style(`flex-row`, threadStyle === 'lines' && `ml-12`)}>
        <View style={tw`w-6`}>
          <Pressable
            onPress={openMember}
            accessibilityRole="button"
            accessibilityLabel={`查看 ${reply.member.username}`}
          >
            <StyledImage
              style={tw`w-6 h-6 rounded-full`}
              source={reply.member.avatar}
            />
          </Pressable>
          {onToggleCollapse && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collapsed ? '展开回复' : '收起回复'}
              accessibilityState={{ expanded: !collapsed }}
              onPress={onToggleCollapse}
              hitSlop={8}
              style={tw`absolute top-7 left-1 rounded-full bg-[${colors.base100}]`}
            >
              <Feather
                name={collapsed ? 'plus-circle' : 'minus-circle'}
                size={16}
                color={colors.default}
              />
            </Pressable>
          )}
        </View>
        <View style={tw`flex-1 ml-2`}>
          <View style={tw`flex-row items-start gap-2`}>
            <View style={tw`flex-1 flex-row flex-wrap items-center gap-x-2`}>
              <Text
                style={tw`text-[${colors.foreground}] ${fontSize.medium} font-medium flex-shrink`}
                numberOfLines={1}
                onPress={openMember}
              >
                {reply.member.username}
              </Text>
              <View style={tw`flex-row items-center`}>
                {reply.mod && (
                  <View
                    style={tw.style(
                      badgeStyle,
                      `bg-[${colors.primary}] border-[${colors.primary}] border`,
                      (reply.op || reply.pro) && `border-r-0 rounded-r-none`
                    )}
                  >
                    <Text
                      style={[badgeTextStyle, tw`text-[rgba(255,255,255,0.8)]`]}
                    >
                      MOD
                    </Text>
                  </View>
                )}
                {reply.op && (
                  <View
                    style={tw.style(
                      badgeStyle,
                      `border-[${colors.primary}] border`,
                      reply.mod && `border-l-0 rounded-l-none`,
                      reply.pro && `border-r-0 rounded-r-none`
                    )}
                  >
                    <Text style={[badgeTextStyle, { color: colors.primary }]}>
                      OP
                    </Text>
                  </View>
                )}
                {reply.pro && <ProBadge joined={reply.mod || reply.op} />}
              </View>
              {nested && thread.depth > 1 && thread.references[0] && (
                <Text
                  style={tw`${fontSize.small} text-[${colors.default}]`}
                  onPress={() => onOpenReply?.(thread.references[0])}
                >
                  回复 {thread.references[0].username}
                </Text>
              )}
              <Text style={tw`text-[${colors.default}] ${fontSize.small}`}>
                {reply.created}
              </Text>
              {threadStyle === 'preview' &&
                thread?.references.map((reference, index) =>
                  referenceChip(reference, index)
                )}
            </View>
            <Text style={tw`${fontSize.small} text-[${colors.default}]`}>
              #{reply.no}
            </Text>
          </View>
          {collapsed ? (
            <Text
              onPress={onToggleCollapse}
              style={tw`${fontSize.small} text-[${colors.primary}] mt-1`}
            >
              展开 {thread?.descendantCount} 条回复
            </Text>
          ) : (
            <>
              <View
                collapsable={false}
                onLayout={event =>
                  setContentWidth(event.nativeEvent.layout.width)
                }
                style={tw`pt-1 w-full`}
              >
                {showReferences &&
                  thread!.references.map((reference, index) =>
                    quote(reference, threadStyle === 'quotes', index)
                  )}
                {contentWidth !== undefined && (
                  <Html
                    renderers={replyRenderers}
                    source={{ html: replyHtml }}
                    contentWidth={contentWidth}
                    inModalScreen={inModalScreen}
                    paddingX={contentInset}
                  tagsStyles={{ p: { marginTop: 8, marginBottom: 0 } }}
                  />
                )}
              </View>
              {threadStyle === 'preview' && !!thread?.children.length && (
                <View style={tw`flex-row flex-wrap items-center gap-2 pt-1`}>
                  <Text style={tw`${fontSize.small} text-[${colors.default}]`}>
                    回复
                  </Text>
                  {thread.children.map(child =>
                    referenceChip(
                      {
                        id: child.id,
                        no: child.no,
                        username: child.member.username,
                        content: child.content,
                      },
                      child.id
                    )
                  )}
                </View>
              )}
              {isBoolean(related) && !related && (
                <Text style={tw`${fontSize.small} text-[${colors.default}]`}>
                  可能是无关内容
                </Text>
              )}
              <View style={tw`flex-row items-center gap-4 pt-3`}>
                {!(isSelf(reply.member.username) && !reply.thanks) && (
                  <ThankReply topicId={topicId} once={once} reply={reply} />
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="回复这条评论"
                  hitSlop={8}
                  style={tw`flex-row items-center`}
                  onPress={() => onReply(reply.member.username, reply.no)}
                >
                  {({ pressed }) => (
                    <Fragment>
                      <IconButton
                        pressed={pressed}
                        color={colors.default}
                        activeColor={colors.primary}
                        size={15}
                        icon={<Feather name="message-circle" />}
                      />
                      <Text
                        style={tw`pl-1 ${fontSize.small} text-[${colors.default}]`}
                      >
                        回复
                      </Text>
                    </Fragment>
                  )}
                </Pressable>
                <MoreButton
                  once={once}
                  reply={reply}
                  topicId={topicId}
                  isParsed={isParsed}
                  onToggleParsed={
                    reply.parsed_content
                      ? () => setIsParsed(!isParsed)
                      : undefined
                  }
                  onShowConversation={
                    reply.has_related_replies && !inModalScreen
                      ? () =>
                          navigation.navigate('RelatedReplies', {
                            replyId: reply.id,
                            topicId,
                            onReply: (username, replyNo) => {
                              navigation.goBack()
                              sleep(300).then(() => onReply(username, replyNo))
                            },
                          })
                      : undefined
                  }
                />
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  )
}

function ThankReply({
  reply,
  once,
  topicId,
}: {
  topicId: number
  once?: string
  reply: Reply
}) {
  const { mutateAsync, isPending } = k.reply.thank.useMutation()

  const disabled = isSelf(reply.member.username) || reply.thanked

  const { colors, fontSize } = useAtomValue(uiAtom)

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        reply.thanked ? `已感谢，${reply.thanks} 次感谢` : '感谢这条回复'
      }
      accessibilityState={{ disabled: disabled || isPending }}
      hitSlop={8}
      onPress={async () => {
        if (!isSignined()) {
          navigation.navigate('Login')
          return
        }

        if (isPending || disabled) return

        await confirm(
          `确认花费 10 个铜币向 @${reply.member.username} 的这条回复发送感谢？`
        )

        try {
          updateReply(topicId, {
            id: reply.id,
            thanked: !reply.thanked,
            thanks: reply.thanks + 1,
          })

          await mutateAsync({
            id: reply.id,
            once: once!,
          })
        } catch (error) {
          updateReply(topicId, {
            id: reply.id,
            thanked: reply.thanked,
            thanks: reply.thanks,
          })

          Toast.show({
            type: 'error',
            text1: error instanceof BizError ? error.message : '发送感谢失败',
          })
        }
      }}
      style={tw.style(`flex-row items-center`)}
    >
      {({ pressed }) => (
        <Fragment>
          <IconButton
            size={16}
            active={reply.thanked}
            name={reply.thanked ? 'heart' : 'heart-outline'}
            color={reply.thanks ? colors.heart : colors.default}
            activeColor={colors.heart}
            pressed={disabled ? false : pressed}
          />

          <Text
            style={tw.style(
              `${fontSize.small} pl-0.5`,
              reply.thanks
                ? `text-[${colors.heart}]`
                : `text-[${colors.default}]`
            )}
          >
            {reply.thanks || '感谢'}
          </Text>
        </Fragment>
      )}
    </Pressable>
  )
}

function MoreButton({
  topicId,
  reply,
  once,
  onShowConversation,
  onToggleParsed,
  isParsed,
}: {
  topicId: number
  reply: Reply
  once?: string
  onShowConversation?: () => void
  onToggleParsed?: () => void
  isParsed?: boolean
}) {
  const { showActionSheetWithOptions } = useActionSheet()

  const ignoreReplyMutation = k.reply.ignore.useMutation()

  const { colors } = useAtomValue(uiAtom)

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="更多回复操作"
      style={tw`ml-auto`}
      hitSlop={8}
      onPress={() => {
        const parsedLabel = isParsed ? '显示原始回复' : '隐藏原始回复'
        const options = compact([
          onShowConversation && '查看对话',
          onToggleParsed && parsedLabel,
          !isSelf(reply.member.username) && '隐藏',
          '分享',
          '取消',
        ])
        const destructiveButtonIndex = options.indexOf('隐藏')
        const cancelButtonIndex = options.indexOf('取消')

        showActionSheetWithOptions(
          {
            options,
            destructiveButtonIndex,
            cancelButtonIndex,
            userInterfaceStyle: store.get(colorSchemeAtom),
          },
          async selectedIndex => {
            if (
              onShowConversation &&
              selectedIndex === options.indexOf('查看对话')
            ) {
              onShowConversation()
              return
            }
            if (
              onToggleParsed &&
              selectedIndex === options.indexOf(parsedLabel)
            ) {
              onToggleParsed()
              return
            }
            switch (selectedIndex) {
              case options.indexOf('分享'):
                const url = `${v2exURL}/t/${topicId}?p=${Math.ceil(
                  reply.no / 100
                )}#r_${reply.id}`
                Share.share(
                  Platform.OS === 'android'
                    ? {
                        title: reply.content,
                        message: url,
                      }
                    : {
                        title: reply.content,
                        url: url,
                      }
                )
                break

              case destructiveButtonIndex: {
                if (!isSignined()) {
                  navigation.navigate('Login')
                  return
                }

                if (ignoreReplyMutation.isPending) return

                await confirm('确定隐藏该回复么?')

                try {
                  await ignoreReplyMutation.mutateAsync({
                    id: reply.id,
                    once: once!,
                  })

                  queryClient.setQueryData(
                    k.topic.detail.getKey({ id: topicId }),
                    produce<inferData<typeof k.topic.detail>>(draft => {
                      if (!draft) return
                      for (const page of draft.pages) {
                        const i = findIndex(page.replies, {
                          id: reply.id,
                        })
                        if (i > -1) {
                          page.replies.splice(i, 1)
                          break
                        }
                      }
                    })
                  )

                  Toast.show({
                    type: 'success',
                    text1: '隐藏成功',
                  })
                } catch (error) {
                  Toast.show({
                    type: 'error',
                    text1:
                      error instanceof BizError ? error.message : '隐藏失败',
                  })
                }
                break
              }

              case cancelButtonIndex:
              // Canceled
            }
          }
        )
      }}
    >
      {({ pressed }) => (
        <IconButton
          name="dots-horizontal"
          color={colors.default}
          activeColor={colors.primary}
          size={16}
          pressed={pressed}
        />
      )}
    </Pressable>
  )
}

function updateReply(topicId: number, reply: Partial<Reply>) {
  queryClient.setQueryData(
    k.topic.detail.getKey({ id: topicId }),
    produce<inferData<typeof k.topic.detail>>(data => {
      for (const topic of data?.pages || []) {
        const result = find(topic.replies, { id: reply.id })

        if (result) {
          Object.assign(result, reply)
          break
        }
      }
    })
  )
}
