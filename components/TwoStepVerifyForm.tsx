import { zodResolver } from '@hookform/resolvers/zod'
import { useAtomValue } from 'jotai'
import { useForm } from 'react-hook-form'
import { Text, View } from 'react-native'
import { z } from 'zod'

import { uiAtom } from '@/jotai/uiAtom'
import { k } from '@/servicies'
import tw from '@/utils/tw'
import { stripString } from '@/utils/zodHelper'

import FormControl from './FormControl'
import StyledButton from './StyledButton'
import StyledTextInput from './StyledTextInput'

const TwoStepVerifyArgs = z.object({
  code: z.preprocess(stripString, z.string()),
})

export default function TwoStepVerifyForm({
  once,
  origin,
  onSuccess,
}: {
  once: string
  origin?: string
  onSuccess?: () => void
}) {
  const { control, getValues, handleSubmit } = useForm<
    z.infer<typeof TwoStepVerifyArgs>
  >({
    resolver: zodResolver(TwoStepVerifyArgs) as any,
  })

  const { mutateAsync, isPending, error } = k.auth.twoStepSignin.useMutation()

  const { colors, fontSize } = useAtomValue(uiAtom)

  return (
    <View style={tw`w-full`}>
      <Text style={tw`${fontSize.medium} text-[${colors.foreground}] mb-2`}>
        你的 V2EX 账号已经开启了两步验证，请输入验证码继续
      </Text>

      <FormControl
        control={control}
        name="code"
        render={({ field: { onChange, onBlur, value } }) => (
          <StyledTextInput
            size="large"
            onBlur={onBlur}
            onChangeText={onChange}
            value={value?.toString()}
            placeholder="请输入验证码"
            keyboardType="email-address"
          />
        )}
      />

      <View style={tw`min-h-[16px]`}>
        {!!error?.message && (
          <Text style={tw`${fontSize.small} text-[#ff4d4f]`}>
            {error.message}
          </Text>
        )}
      </View>
      <StyledButton
        size="large"
        style={tw`w-full mt-4`}
        onPress={handleSubmit(async () => {
          if (isPending) return
          try {
            await mutateAsync({
              ...getValues(),
              once,
              origin,
            })
            onSuccess?.()
          } catch {
            // error is rendered from mutation state
          }
        })}
      >
        {isPending ? '验证中...' : '验证'}
      </StyledButton>
    </View>
  )
}
