import type { ReplyThreadStyle } from '@/utils/replyThreads'

import { atomWithAsyncStorage } from './utils/atomWithAsyncStorage'

export type RepliesMode = 'default' | 'reverse'

export const repliesModeAtom = atomWithAsyncStorage<RepliesMode>(
  'repliesMode',
  'default'
)

export const replyThreadStyleAtom = atomWithAsyncStorage<ReplyThreadStyle>(
  'replyThreadStyle',
  'off'
)
