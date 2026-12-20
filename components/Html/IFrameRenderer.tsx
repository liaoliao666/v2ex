import { CustomBlockRenderer } from '@native-html/render'
import { useContext } from 'react'
import { View } from 'react-native'
import YoutubePlayer, { YoutubeIframeProps } from 'react-native-youtube-iframe'

import tw from '@/utils/tw'
import { useScreenWidth } from '@/utils/useScreenWidth'

import { HtmlContext } from './HtmlContext'
import { getYoutubeVideoId } from './getYoutubeVideoId'

const aspectRatio = 1.778523489932886

const webViewProps: YoutubeIframeProps['webViewProps'] = {
  androidLayerType: 'software',
}

const IFrameRenderer: CustomBlockRenderer = ({ tnode }) => {
  const { paddingX } = useContext(HtmlContext)
  const width = useScreenWidth() - paddingX
  const height = width / aspectRatio

  const videoId = getYoutubeVideoId(tnode.attributes.src)

  if (!videoId) return null

  return (
    <View style={tw`bg-black`}>
      <YoutubePlayer
        width={width}
        height={height}
        videoId={videoId}
        webViewProps={webViewProps}
      />
    </View>
  )
}

export default IFrameRenderer
