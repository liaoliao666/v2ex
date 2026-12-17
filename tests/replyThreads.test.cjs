const assert = require('node:assert/strict')
const fs = require('node:fs')
const { test } = require('node:test')
const ts = require('typescript')
const { load } = require('cheerio')

require.extensions['.ts'] = (module, filename) => {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    filename
  )
}
const { parseReplies } = require('../servicies/parseReplies.ts')
const {
  buildReplyThreads,
  REPLY_THREAD_STYLES,
  getThreadReplyContent,
  getReplyTreeLayout,
} = require('../utils/replyThreads.ts')
const reply = (no, username, content = '', extra = {}) => ({
  id: no + 100,
  no,
  member: { username, avatar: '/avatar.png' },
  content,
  text: content,
  created: '刚刚',
  thanks: 0,
  thanked: false,
  ...extra,
})
const cell = (no, username, content, extra = '', className = 'cell') => `
  <div id="r_${100 + no}" class="${className}" ${extra}>
    <table><tr><td><img class="avatar" alt="${username}" src="/avatar.png"></td>
      <td><strong><a href="/member/${username}">${username}</a></strong><span class="no">${no}</span>
      <span class="ago">刚刚</span><div class="reply_content">${content}</div></td></tr></table>
  </div>`
const parse = html => parseReplies(load(`<div id="Main">${html}</div>`))
const sample = [
  reply(1, 'Alice'),
  reply(2, 'Bob'),
  reply(3, 'Carol', '@Alice #1'),
  reply(4, 'Dan', '@Carol #3'),
]

test('all seven styles keep every reply and its original floor number', () => {
  for (const { value } of REPLY_THREAD_STYLES) {
    const list = buildReplyThreads(sample, value)
    assert.deepEqual(
      list.map(item => item.reply.no).sort((a, b) => a - b),
      [1, 2, 3, 4]
    )
    assert.deepEqual(
      sample.map(item => item.no),
      [1, 2, 3, 4]
    )
    assert.equal(list.find(item => item.reply.no === 4).depth, 2)
  }
})
test('only nested and tree styles reorder conversations; newest reverses roots', () => {
  assert.deepEqual(
    buildReplyThreads(sample, 'tree').map(item => item.reply.no),
    [1, 3, 4, 2]
  )
  assert.deepEqual(
    buildReplyThreads(sample, 'nested', true).map(item => item.reply.no),
    [2, 1, 3, 4]
  )
  assert.deepEqual(
    buildReplyThreads(sample, 'quote', true).map(item => item.reply.no),
    [4, 3, 2, 1]
  )
})
test('explicit floor wins; absent, mismatched and future floors never attach to another reply', () => {
  const rows = [
    reply(1, 'Alice'),
    reply(2, 'Alice'),
    reply(3, 'Bob', '@alice #1'),
    reply(4, 'Bob', '@Alice #99'),
    reply(5, 'Bob', '@Alice #3'),
    reply(6, 'Bob', '@Alice #7'),
  ]
  const list = buildReplyThreads(rows, 'tree')
  assert.deepEqual(
    list.find(item => item.reply.no === 3).ancestors.map(item => item.no),
    [1]
  )
  for (const no of [4, 5, 6])
    assert.equal(list.find(item => item.reply.no === no).depth, 0)
  assert.equal(list.find(item => item.reply.no === 4).references[0].no, 99)
})
test('HTML mentions and multiple references survive; plain mentions use the latest preceding author', () => {
  const rows = [
    reply(1, 'Alice'),
    reply(2, 'Alice'),
    reply(3, 'Bob', '@<a href="/member/Alice">Alice</a> #1 @Carol #90'),
    reply(4, 'Dan', '@Alice'),
  ]
  const list = buildReplyThreads(rows, 'preview')
  assert.equal(list[2].references.length, 2)
  assert.equal(list[2].ancestors[0].no, 1)
  assert.equal(list[3].ancestors[0].no, 2)
})
test('server parents take precedence and cycles or future parents stay ungrouped', () => {
  const rows = [
    reply(1, 'Alice'),
    reply(2, 'Bob'),
    reply(3, 'Carol', '@Alice', { parent_id: 102 }),
    reply(4, 'Dan', '', { parent_id: 104 }),
  ]
  const list = buildReplyThreads(rows, 'tree')
  assert.equal(list.find(item => item.reply.no === 3).ancestors[0].no, 2)
  assert.equal(list.find(item => item.reply.no === 4).depth, 0)
})
test('line lanes remain continuous across interleaved conversations and free at their last reply', () => {
  const list = buildReplyThreads(
    [
      reply(1, 'Alice'),
      reply(2, 'Bob'),
      reply(3, 'Carol', '@Alice'),
      reply(4, 'Dan', '@Bob'),
      reply(5, 'Eve'),
      reply(6, 'Frank', '@Eve'),
    ],
    'lines'
  )
  assert.equal(list[0].lane, list[2].lane)
  assert.notEqual(list[0].lane, list[1].lane)
  assert.equal(list[2].lanes.find(line => line.root === 101).end, true)
  assert.equal(list[4].lane, list[0].lane)
})
test('HTML groups and quoted headers do not contaminate the current reply', () => {
  const quote =
    '<div class="reply-quote"><div class="reply-quote-head"><a class="dark" href="/member/Alice">Alice</a><a href="#r_101">#1</a></div><div class="reply-quote-text"><b>old text</b></div></div>'
  const html = cell(
    1,
    'Alice',
    'first' +
      '<div class="reply-group">' +
      cell(
        3,
        'Carol',
        quote + 'third',
        'data-parent-id="101"',
        'reply-group-item'
      ) +
      '</div>'
  )
  const rows = parse(html)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].content, 'first')
  assert.equal(rows[1].content, 'third')
  assert.equal(rows[1].no, 3)
  assert.equal(rows[1].member.username, 'Carol')
  assert.equal(rows[1].references[0].username, 'Alice')
  assert.equal(rows[1].references[0].content, '<b>old text</b>')
})
test('strip, preview chip, nested reply-to and full quote links preserve cross-page targets', () => {
  for (const markup of [
    '<a class="reply-strip" href="/t/1?p=1#r_101"><span class="reply-strip-who">Alice #1</span><span class="reply-strip-text">first</span></a>',
    '<a class="reply-chip" data-reply-preview="101" href="/t/1?p=1#r_101">↩ #1</a>',
    '<div class="reply-to"><a href="#r_101">↩ Alice #1</a></div>',
  ]) {
    const rows = parse(cell(120, 'Bob', markup + 'body'))
    assert.equal(rows[0].content, 'body')
    assert.equal(rows[0].references[0].id, 101)
    assert.equal(rows[0].references[0].no, 1)
    assert.equal(buildReplyThreads(rows, 'quotes')[0].depth, 0)
  }
})
test('tree depths infer parents and invalid depth does not allocate a huge ancestor array', () => {
  const rows = parse(
    cell(1, 'Alice', 'first', 'data-depth="0"') +
      cell(2, 'Bob', 'second', 'data-depth="1"') +
      cell(3, 'Carol', 'third', 'data-depth="999999999"')
  )
  assert.equal(rows[1].parent_id, 101)
  assert.equal(rows[2].parent_id, undefined)
})
test('embedded previews and answered chips never become extra replies or parent references', () => {
  const rows = parse(
    cell(
      1,
      'Alice',
      'first' +
        '<div class="reply-answered"><a class="reply-chip" href="#r_102">Bob #2</a></div>'
    ) +
      '<template>' +
      cell(2, 'Bob', 'hidden') +
      '</template>' +
      '<div id="r_bad">invalid</div>'
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].references.length, 0)
})

test('full quote history keeps the immediate parent separate from older quoted floors', () => {
  const quote = (id, name, body, earlier = '') => `<div class="reply-quote">
    <details class="reply-quote-up"><summary>更早的引用</summary>${earlier}</details>
    <div class="reply-quote-head"><a class="dark" href="/member/${name}">${name}</a><a href="#r_${id}">#${
    id - 100
  }</a></div>
    <div class="reply-quote-text">${body}</div></div>`
  const rows = parse(
    cell(
      120,
      'Dan',
      quote(103, 'Carol', 'parent', quote(101, 'Alice', 'older')) + 'body'
    )
  )
  assert.equal(rows[0].content, 'body')
  assert.equal(rows[0].references[0].id, 103)
  assert.equal(rows[0].references[0].content, 'parent')
  assert.equal(rows[0].references[0].earlier[0].id, 101)
  assert.equal(rows[0].references[0].earlier[0].content, 'older')
})

test('tree continuation lines end at the last sibling, and collapsing preserves sibling branches', () => {
  const rows = [
    reply(1, 'Alice'),
    reply(2, 'Bob', '@Alice'),
    reply(3, 'Carol', '@Bob'),
    reply(4, 'Dan', '@Alice'),
  ]
  const list = buildReplyThreads(rows, 'tree')
  assert.deepEqual(list[1].continues, [true])
  assert.equal(list[0].descendantCount, 3)
  assert.equal(list[1].descendantCount, 1)
  assert.deepEqual(list[2].continues, [true, false])
  assert.deepEqual(list[3].continues, [false])
  const collapsed = new Set([102])
  assert.deepEqual(
    list
      .filter(item => !item.ancestors.some(parent => collapsed.has(parent.id)))
      .map(item => item.reply.no),
    [1, 2, 4]
  )
})

test('tree content hides only the leading linked parent mention and preserves the original HTML', () => {
  const html =
    '<div class="markdown_body"><p>@<a href="/member/Alice">Alice</a> #1 hello @<a href="/member/Bob">Bob</a></p></div>'
  const displayed = getThreadReplyContent(html, 'Alice')
  assert.equal(load(displayed).text(), '#1 hello @Bob')
  assert.equal(getThreadReplyContent(html, 'Bob'), html)
  assert.equal(
    getThreadReplyContent('<p>Contact @Alice in the post</p>', 'Alice'),
    '<p>Contact @Alice in the post</p>'
  )
  assert.equal(
    load(
      getThreadReplyContent(
        '<p><span class="reply-at">@<a href="/member/Alice">Alice</a> </span>hello</p>',
        'Alice'
      )
    ).text(),
    'hello'
  )
  assert.ok(html.includes('@<a href="/member/Alice">'))
})

test('nested groups have one top and bottom edge and preserve root boundaries', () => {
  const list = buildReplyThreads(sample, 'nested')
  assert.equal(list.find(item => item.reply.no === 3).groupStart, true)
  assert.equal(list.find(item => item.reply.no === 4).groupEnd, true)
  assert.equal(list.find(item => item.reply.no === 1).groupStart, false)
  assert.equal(list.find(item => item.reply.no === 2).groupEnd, false)
})

test('server reply references are authoritative and plain at-text stays outside a conversation', () => {
  const html =
    '<div class="reply-threads reply-threads-a">' +
    cell(1, 'Alice', 'first') +
    cell(2, 'Bob', '@Alice +1') +
    cell(
      3,
      'Carol',
      '<a class="reply-strip" href="#r_101"><span class="reply-strip-who">Alice #1</span></a>reply'
    ) +
    '</div>'
  const list = buildReplyThreads(parse(html), 'tree')
  assert.equal(list.find(item => item.reply.no === 2).depth, 0)
  assert.equal(list.find(item => item.reply.no === 3).ancestors[0].no, 1)
  const flat = parse(
    cell(1, 'Alice', 'first') +
      cell(2, 'Bob', '@<a href="/member/Alice">Alice</a> #1 reply')
  )
  assert.equal(buildReplyThreads(flat, 'tree')[1].ancestors[0].no, 1)
})

test('deep tree replies keep outer ancestor lanes and join inline after the indentation limit', () => {
  const parents = [
    [1],
    [4, 1],
    [7, 4],
    [29, 7],
    [33, 29],
    [46, 33],
    [64, 29],
    [81, 1],
  ]
  const list = buildReplyThreads(
    parents.map(([no, parent]) =>
      reply(no, `user${no}`, '', {
        parent_id: parent === undefined ? undefined : parent + 100,
      })
    ),
    'tree'
  )
  const layout = no =>
    getReplyTreeLayout(list.find(item => item.reply.no === no))
  assert.deepEqual(layout(33), {
    depth: 4,
    inline: false,
    continues: [true, false, false, true],
    continuesAtLimit: false,
  })
  assert.deepEqual(layout(46), {
    depth: 4,
    inline: true,
    continues: [true, false, false, true],
    continuesAtLimit: false,
  })
  assert.deepEqual(layout(64), {
    depth: 4,
    inline: false,
    continues: [true, false, false, false],
    continuesAtLimit: false,
  })
  assert.deepEqual(layout(81), {
    depth: 1,
    inline: false,
    continues: [false],
    continuesAtLimit: false,
  })
})

test('siblings below the indentation limit keep their shared column connected', () => {
  const rows = Array.from({ length: 7 }, (_, index) =>
    reply(index + 1, `user${index}`, '', {
      parent_id: index ? index + 100 : undefined,
    })
  )
  rows.push(reply(8, 'sibling', '', { parent_id: 105 }))
  const list = buildReplyThreads(rows, 'tree')
  const deepest = getReplyTreeLayout(list.find(item => item.reply.no === 7))
  assert.equal(deepest.depth, 4)
  assert.equal(deepest.inline, true)
  assert.equal(deepest.continuesAtLimit, true)
  const last = getReplyTreeLayout(list.find(item => item.reply.no === 8))
  assert.equal(last.inline, true)
  assert.equal(last.continuesAtLimit, false)
})
