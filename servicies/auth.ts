import { load } from 'cheerio'
import { router } from 'react-query-kit'

import { deletedNamesAtom } from '@/jotai/deletedNamesAtom'
import { store } from '@/jotai/store'
import { getCookie } from '@/utils/cookie'
import { BizError, request } from '@/utils/request'
import { paramsSerializer } from '@/utils/request/paramsSerializer'
import { sleep } from '@/utils/sleep'
import { detectTwoStepVerify } from '@/utils/twoStepVerify'
import { getBaseURL, getOrigin } from '@/utils/url'

import { isLogined } from './helper'

function getResponseOrigin(response: { request?: unknown }) {
  return getOrigin((response.request as any)?.responseURL)
}

export const authRouter = router(`auth`, {
  signout: router.mutation({
    mutationFn: async ({ once }: { once: string }) => {
      const { data } = await request.get(`/signout?once=${once}`, {
        responseType: 'text',
      })
      const $ = load(data)

      if (isLogined($)) {
        return Promise.reject(new Error('Failed to logout'))
      }
    },
  }),

  signinInfo: router.query({
    fetcher: async (_, { signal }) => {
      const response = await request.get(`/signin`, {
        responseType: 'text',
        signal,
      })
      const { data } = response
      const $ = load(data)

      const signinOrigin = getResponseOrigin(response) || getBaseURL()

      const captchaSrc = $('#captcha-image').attr('src')
      const captcha = captchaSrc
        ? captchaSrc.startsWith('//')
          ? `https:${captchaSrc}`
          : captchaSrc.startsWith('http')
          ? captchaSrc
          : `${signinOrigin}${
              captchaSrc.startsWith('/') ? '' : '/'
            }${captchaSrc}`
        : undefined

      const once = $(
        '#Main > div.box > div.cell > form > table > tbody > tr:nth-child(4) > td:nth-child(2) > input[type=hidden]:nth-child(1)'
      ).attr('value')
      const username_hash = $(
        '#Main > div.box > div.cell > form > table > tbody > tr:nth-child(1) > td:nth-child(2) > input'
      ).attr('name')
      const password_hash = $(
        '#Main > div.box > div.cell > form > table > tbody > tr:nth-child(2) > td:nth-child(2) > input'
      ).attr('name')
      const code_hash = $(
        '#Main > div.box > div.cell > form > table > tbody > tr:nth-child(3) > td:nth-child(2) > input'
      ).attr('name')

      return {
        is_limit: !captcha,
        captcha: captcha
          ? `${captcha}${captcha.includes('?') ? '&' : '?'}now=${Date.now()}`
          : undefined,
        signinOrigin,
        once,
        username_hash,
        password_hash,
        code_hash,
        cookie: await getCookie(signinOrigin),
      }
    },
    gcTime: 0,
    staleTime: 0,
  }),

  signin: router.mutation({
    mutationFn: async ({
      username,
      signinOrigin,
      ...args
    }: Record<string, any>): Promise<{
      '2fa'?: boolean
      once?: string
      origin?: string
    }> => {
      if (await store.get(deletedNamesAtom)?.includes(username)) {
        await sleep(1000)
        return Promise.reject(new BizError('该帐号已注销'))
      }

      const authBase = signinOrigin || getBaseURL()

      const response = await request.post(
        `${authBase}/signin`,
        paramsSerializer(args),
        {
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            Referer: `${authBase}/signin`,
            origin: authBase,
          },
        }
      )
      const { data } = response
      const $ = load(data)

      const twoStep = detectTwoStepVerify($)
      if (twoStep) {
        return {
          '2fa': true,
          once: twoStep.once,
          origin: getResponseOrigin(response) || authBase,
        }
      }

      const problem = $(`#Main > div.box > div.problem > ul > li`)
        .eq(0)
        .text()
        .trim()

      if (isLogined($) && !problem) {
        return {}
      }

      return Promise.reject(
        new BizError(
          $('#captcha-image').attr('src')
            ? '登录失败'
            : '由于当前 IP 在短时间内的登录尝试次数太多，目前暂时不能继续尝试。'
        )
      )
    },
  }),

  twoStepSignin: router.mutation({
    mutationFn: async ({
      origin,
      ...args
    }: {
      code: string
      once: string
      origin?: string
    }): Promise<void> => {
      const authBase = origin || getBaseURL()
      const { data } = await request.post(
        `${authBase}/2fa`,
        paramsSerializer(args),
        {
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            Referer: `${authBase}/2fa`,
            origin: authBase,
          },
        }
      )

      const $ = load(data)

      const problem = $(`#Main > div.box > div.problem > ul > li`)
        .eq(0)
        .text()
        .trim()

      if (!isLogined($) || problem) {
        return Promise.reject(new Error(`${problem || '登录失败'}`))
      }
    },
  }),
})
