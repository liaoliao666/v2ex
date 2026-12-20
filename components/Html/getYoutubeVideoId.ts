const youtubeEmbed =
  /^(?:https?:)?\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]+)\/?(?:[?#]|$)/i

export function getYoutubeVideoId(src = '') {
  return src.trim().match(youtubeEmbed)?.[1]
}
