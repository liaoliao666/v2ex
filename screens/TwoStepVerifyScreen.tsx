import { RouteProp, useRoute } from '@react-navigation/native'
import { useAtomValue, useSetAtom } from 'jotai'
import { ScrollView, Text, View } from 'react-native'

import NavBar, { useNavBarHeight } from '@/components/NavBar'
import StyledBlurView from '@/components/StyledBlurView'
import TwoStepVerifyForm from '@/components/TwoStepVerifyForm'
import { twoStepVerifiedVersionAtom } from '@/jotai/twoStepVerifyAtom'
import { uiAtom } from '@/jotai/uiAtom'
import { navigation } from '@/navigation/navigationRef'
import { RootStackParamList } from '@/types'
import { queryClient } from '@/utils/query'
import tw from '@/utils/tw'
import { TwoStepVerifyError } from '@/utils/twoStepVerify'

export default function TwoStepVerifyScreen() {
  const navbarHeight = useNavBarHeight()
  const { colors, fontSize } = useAtomValue(uiAtom)
  const setVerifiedVersion = useSetAtom(twoStepVerifiedVersionAtom)
  const { params } = useRoute<RouteProp<RootStackParamList, 'TwoStepVerify'>>()
  const once = params?.once
  const origin = params?.origin

  return (
    <View style={tw`flex-1`}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: navbarHeight }}
      >
        <View style={tw`w-3/4 mx-auto mt-8`}>
          {once ? (
            <TwoStepVerifyForm
              once={once}
              origin={origin}
              onSuccess={() => {
                navigation.goBack()
                queryClient.resetQueries({
                  predicate: query =>
                    query.state.error instanceof TwoStepVerifyError,
                })
                setVerifiedVersion(version => version + 1)
              }}
            />
          ) : (
            <Text style={tw`${fontSize.medium} text-[${colors.foreground}]`}>
              缺少验证参数，请返回重试
            </Text>
          )}
        </View>
      </ScrollView>

      <View style={tw`absolute top-0 inset-x-0`}>
        <StyledBlurView style={tw`absolute inset-0`} />
        <NavBar
          title="两步验证"
          style={tw`border-b border-solid border-[${colors.divider}]`}
        />
      </View>
    </View>
  )
}
