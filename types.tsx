/**
 * Learn more about using TypeScript with React Navigation:
 * https://reactnavigation.org/docs/typescript/
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack'

import { Node, Topic } from './servicies/types'

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}

declare module 'axios' {
  export interface AxiosRequestConfig {
    transformResponseScript?: string
  }
}

export type RootStackParamList = {
  Root: undefined
  Home: undefined
  SortTabs: undefined
  NotFound: undefined
  MyNodes: undefined
  MyTopics: undefined
  MyFollowing: undefined
  Notifications: undefined
  Search: {
    query?: string
  }
  SearchOptions: undefined
  SearchNode: {
    multiple?: boolean
    selectedNodeNames?: string[]
    onPressNodeItem?: (node: Node) => void
    onSelectNodes?: (nodes: Node[]) => void
  }
  SearchReplyMember: {
    topicId: number
    onAtNames: (atNames: string) => void
  }
  Login: undefined
  TwoStepVerify: {
    once?: string
    origin?: string
  }
  TopicDetail: Partial<Topic> & { hightlightReplyNo?: number; id: number }
  RelatedReplies: {
    replyId: number
    onReply: (username: string, replyNo?: number) => void
    topicId: number
  }
  NodeTopics: {
    name: string
  }
  MemberDetail: {
    username: string
  }
  WriteTopic: {
    topic?: Topic
  }
  NavNodes: undefined
  GItHubMD: {
    url: string
    title: string
  }
  WebSignin: undefined
  RecentTopic: undefined
  Setting: undefined
  Rank: undefined
  BlankList: undefined
  Webview: {
    url: string
  }
  ImgurConfig: undefined
  HotestTopics: undefined
  ConfigureDomain: undefined
  CustomizeTheme: undefined
  TopicBlockSettings: undefined
}

export type RootStackScreenProps<Screen extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, Screen>
