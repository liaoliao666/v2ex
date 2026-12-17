import type { Cheerio, CheerioAPI, Element } from 'cheerio'

import type { Reply, ReplyQuote } from './types'

function readReference(source: Cheerio<Element>): ReplyQuote | undefined {
  const quote = source.clone()
  quote.find('.reply-quote-up, .reply-quote').remove()
  const link = quote.is('a') ? quote : quote.find('a[href*="#r_"]').first()
  const id =
    Number((link.attr('href') || '').match(/#r_(\d+)/)?.[1]) || undefined
  if (!id) return
  const text = quote.text().trim()
  const username = quote
    .find('.reply-strip-who, .reply-quote-head a.dark')
    .first()
    .text()
    .trim()
  return {
    id,
    no: Number(text.match(/#(\d+)/)?.[1]) || undefined,
    username:
      username.match(/[A-Za-z0-9_]+/)?.[0] ||
      text.match(/↩\s*([A-Za-z0-9_]+)/)?.[1] ||
      '',
    text: quote.find('.reply-strip-text').text().trim(),
    content: quote.find('.reply-quote-text').first().html() || undefined,
  }
}

function parseReferences($reply: Cheerio<Element>): ReplyQuote[] {
  const references: ReplyQuote[] = []
  const quotes = $reply.find(
    '.reply-strip, .reply-chip, .reply-quote, .reply-to a'
  )
  quotes.each(index => {
    const quote = quotes.eq(index)
    if (quote.parents('.reply-answered, .reply-quote').length) return
    const reference = readReference(quote)
    if (!reference || references.some(item => item.id === reference.id)) return
    const earlier = quote.find('.reply-quote')
    reference.earlier = earlier.toArray().flatMap((_, nestedIndex) => {
      const parent = readReference(earlier.eq(nestedIndex))
      return parent ? [parent] : []
    })
    references.push(reference)
  })
  return references
}

export function parseReplies($: CheerioAPI): Reply[] {
  const ancestors: number[] = []
  return $('#Main [id^=r_]')
    .filter(
      (_, element) => !$(element).parents('.reply-quote, template').length
    )
    .map((_, element) => {
      const $reply = $(element).clone()
      $reply.find('[id^=r_], .reply-group, .reply-answered, template').remove()
      const id = Number($reply.attr('id')?.replace('r_', ''))
      const references = parseReferences($reply)
      let parent_id = Number($reply.attr('data-parent-id')) || references[0]?.id
      const group = $(element).closest('.reply-group')
      parent_id ??=
        Number(
          group.prev('[id^=r_]').attr('data-reply-id') ||
            group.parents('[id^=r_]').first().attr('id')?.replace('r_', '')
        ) || undefined
      const depth = Number($reply.attr('data-depth'))
      if (
        $reply.attr('data-depth') !== undefined &&
        Number.isInteger(depth) &&
        depth >= 0 &&
        depth <= ancestors.length
      ) {
        parent_id ??= ancestors[depth - 1]
        ancestors[depth] = id
        ancestors.length = depth + 1
      }
      $reply.find('.reply-strip, .reply-quote, .reply-to, .reply-chip').remove()
      const $content = $reply.find('.reply_content').first()
      const threadBox = $(element).closest('.reply-threads')
      if (
        !references.length &&
        (!threadBox.length || threadBox.hasClass('reply-threads-off'))
      ) {
        $content.find('a[href^="/member/"]').each((linkIndex, link) => {
          const username = $(link)
            .attr('href')
            ?.match(/^\/member\/([A-Za-z0-9_]+)$/)?.[1]
          if (
            !username ||
            link.prev?.type !== 'text' ||
            !/@\s*$/.test(link.prev.data)
          )
            return
          const next = link.next?.type === 'text' ? link.next.data : ''
          references.push({
            username,
            no: Number(next.match(/^\s*#(\d+)/)?.[1]) || undefined,
          })
        })
      }
      const $avatar = $reply.find('.avatar').first()
      const no = Number($reply.find('.no').first().text())
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        !Number.isSafeInteger(no) ||
        no <= 0
      )
        return null
      return {
        id,
        parent_id,
        references,
        member: {
          username: $avatar.attr('alt')!,
          avatar: $avatar.attr('src')!,
        },
        no,
        created: $reply.find('.ago').first().text().trim(),
        content: $content.html() || '',
        text: $content.text().trim(),
        thanks: parseInt($reply.find('.small.fade').first().text() || '0', 10),
        thanked: !!$reply.find('.thanked').length,
        op: !!$reply.find('.badge.op').length,
        mod: !!$reply.find('.badge.mod').length,
        pro: !!$reply.find('.badge.pro').length,
        has_related_replies: !!$content.find('a[href^="/member/"]').length,
      }
    })
    .get()
}
