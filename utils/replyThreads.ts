import { load } from 'cheerio'
import type { AnyNode, Cheerio } from 'cheerio'

import type { Reply, ReplyQuote } from '../servicies/types'
import { getReplyReferences } from './replyReference'

export const REPLY_THREAD_STYLES = [
  { value: 'off', label: '经典平铺' },
  { value: 'quote', label: '引用条' },
  { value: 'preview', label: '角标 + 悬浮预览' },
  { value: 'nested', label: '楼中楼' },
  { value: 'tree', label: '树形缩进' },
  { value: 'lines', label: '对话连线' },
  { value: 'quotes', label: '引用楼层' },
] as const

export type ReplyThreadStyle = (typeof REPLY_THREAD_STYLES)[number]['value']
export type ThreadReply = {
  reply: Reply
  references: ReplyQuote[]
  ancestors: Reply[]
  children: Reply[]
  descendantCount: number
  depth: number
  continues: boolean[]
  groupStart?: boolean
  groupEnd?: boolean
  lane?: number
  lanes: { lane: number; root: number; start: boolean; end: boolean }[]
}

export function getReplyTreeLayout(
  reply: Pick<ThreadReply, 'depth' | 'continues'>
) {
  const depth = Math.min(reply.depth, 4)
  return {
    depth,
    inline: reply.depth > depth,
    continues: reply.continues.slice(0, depth),
    continuesAtLimit: reply.continues.slice(depth).some(Boolean),
  }
}

export function getThreadReplyContent(html: string, username: string) {
  const $ = load(html, undefined, false)
  let changed = false
  $('.reply-at').each((_, element) => {
    const link = $(element).find('a').first()
    if (
      link.attr('href')?.toLowerCase() !== `/member/${username.toLowerCase()}`
    )
      return
    $(element).remove()
    changed = true
  })
  let content: Cheerio<AnyNode> = $.root()
  while (true) {
    const nodes = content
      .contents()
      .toArray()
      .filter(node => node.type !== 'text' || node.data.trim())
    const first = nodes[0]
    if (first?.type === 'tag' && ['div', 'p'].includes(first.name)) {
      content = $(first)
      continue
    }
    const link = nodes[1]
    if (
      first?.type === 'text' &&
      /^\s*@\s*$/.test(first.data) &&
      link?.type === 'tag' &&
      link.name === 'a' &&
      $(link).attr('href')?.toLowerCase() ===
        `/member/${username.toLowerCase()}`
    ) {
      const following = link.next
      $(first).remove()
      $(link).remove()
      if (following?.type === 'text')
        following.data = following.data.replace(/^\s+/, '')
      changed = true
    }
    return changed ? $.html() : html
  }
}

export function buildReplyThreads(
  replies: Reply[],
  style: ReplyThreadStyle,
  reverse = false
) {
  const sorted = [...replies].sort((a, b) => a.no - b.no)
  const byId = new Map(sorted.map(reply => [reply.id, reply]))
  const byNo = new Map(sorted.map(reply => [reply.no, reply]))
  const latestByName = new Map<string, Reply>()
  const entries = new Map<number, ThreadReply>()

  for (const reply of sorted) {
    const references: ReplyQuote[] = (
      reply.references ??
      getReplyReferences(reply.content).map<ReplyQuote>(reference => ({
        no: reference.replyNo,
        username: reference.username,
      }))
    ).map(reference => {
      const target =
        reference.id !== undefined
          ? byId.get(reference.id)
          : reference.no !== undefined
          ? byNo.get(reference.no)
          : latestByName.get(reference.username.toLowerCase())
      if (
        !target ||
        target.no >= reply.no ||
        (reference.id === undefined &&
          target.member.username.toLowerCase() !==
            reference.username.toLowerCase())
      )
        return reference
      return {
        ...reference,
        id: target.id,
        no: target.no,
        username: target.member.username,
        content: target.content,
        text: target.text,
      }
    })
    let parent =
      reply.parent_id !== undefined
        ? byId.get(reply.parent_id)
        : references[0]?.id !== undefined
        ? byId.get(references[0].id)
        : undefined
    if (parent && parent.no >= reply.no) parent = undefined
    const parentEntry = parent && entries.get(parent.id)
    if (
      parentEntry &&
      !references.some(reference => reference.id === parent!.id)
    ) {
      references.unshift({
        id: parent!.id,
        no: parent!.no,
        username: parent!.member.username,
        content: parent!.content,
        text: parent!.text,
      })
    }
    const ancestors = parentEntry ? [...parentEntry.ancestors, parent!] : []
    entries.set(reply.id, {
      reply,
      references,
      ancestors,
      children: [],
      descendantCount: 0,
      depth: ancestors.length,
      continues: [],
      lanes: [],
    })
    parentEntry?.children.push(reply)
    latestByName.set(reply.member.username.toLowerCase(), reply)
  }

  const list = [...entries.values()]
  for (let index = list.length - 1; index >= 0; index--) {
    list[index].descendantCount = list[index].children.reduce(
      (count, child) => count + 1 + entries.get(child.id)!.descendantCount,
      0
    )
  }
  if (style === 'tree' || style === 'nested') {
    const roots = list.filter(entry => !entry.ancestors.length)
    const stack = reverse ? roots : roots.reverse()
    const result: ThreadReply[] = []
    while (stack.length) {
      const entry = stack.pop()!
      entry.continues = entry.ancestors.map((parent, index) => {
        const branch = entry.ancestors[index + 1] || entry.reply
        const siblings = entries.get(parent.id)!.children
        return siblings[siblings.length - 1].id !== branch.id
      })
      result.push(entry)
      for (let i = entry.children.length - 1; i >= 0; i--) {
        stack.push(entries.get(entry.children[i].id)!)
      }
    }
    if (style === 'nested')
      result.forEach((entry, index) => {
        entry.groupStart = entry.depth > 0 && !result[index - 1]?.depth
        entry.groupEnd = entry.depth > 0 && !result[index + 1]?.depth
      })
    return result
  }
  if (style === 'lines') {
    const rootOf = (entry: ThreadReply) =>
      entry.ancestors[0]?.id ?? entry.reply.id
    const last = new Map<number, number>()
    list.forEach((entry, index) => last.set(rootOf(entry), index))
    const active = new Map<number, number>()
    list.forEach((entry, index) => {
      const root = rootOf(entry)
      if (root === entry.reply.id && last.get(root)! > index) {
        const used = new Set(active.values())
        const lane = [0, 1, 2, 3, 4].find(value => !used.has(value))
        // shortcut: five lanes; add horizontal scrolling if more simultaneous lanes are needed.
        if (lane !== undefined) active.set(root, lane)
      }
      entry.lane = active.get(root)
      entry.lanes = [...active].map(([id, lane]) => ({
        lane,
        root: id,
        start: id === entry.reply.id,
        end: last.get(id) === index,
      }))
      if (last.get(root) === index) active.delete(root)
    })
  }
  if (reverse) {
    list.reverse()
    list.forEach(entry =>
      entry.lanes.forEach(line => {
        const start = line.start
        line.start = line.end
        line.end = start
      })
    )
  }
  return list
}
