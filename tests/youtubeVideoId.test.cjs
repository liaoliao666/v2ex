const assert = require('node:assert/strict')
const { test } = require('node:test')
const { getYoutubeVideoId } = require('../components/Html/getYoutubeVideoId.ts')

test('extracts only the video ID from YouTube embeds', () => {
  for (const src of [
    'https://www.youtube.com/embed/abc-def_123',
    'https://youtube.com/embed/abc-def_123?start=30&si=xyz',
    '//www.youtube-nocookie.com/embed/abc-def_123/#t=30',
  ]) {
    assert.equal(getYoutubeVideoId(src), 'abc-def_123')
  }
})

test('ignores missing IDs, unrelated hosts and non-embed paths', () => {
  for (const src of [
    undefined,
    'https://www.youtube.com/embed/?start=30',
    'https://www.youtube.com.example.org/embed/abc123',
    'https://www.youtube.com/channel/abc123',
  ]) {
    assert.equal(getYoutubeVideoId(src), undefined)
  }
})
