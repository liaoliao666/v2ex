import type { CheerioAPI } from 'cheerio'

export class TwoStepVerifyError extends Error {
  once?: string
  origin?: string
  constructor(once?: string, origin?: string) {
    super('需要两步验证')
    this.name = '需要两步验证'
    this.once = once
    this.origin = origin
  }
}

export function detectTwoStepVerify($: CheerioAPI): { once?: string } | null {
  const $form = $('form')
    .filter((_, el) => {
      const $el = $(el)
      const actionPath = ($el.attr('action') || '')
        .replace(/^https?:\/\/[^/]+/, '')
        .split(/[?#]/)[0]

      if (actionPath.includes('settings')) return false

      return (
        actionPath === '/2fa' ||
        $el.find('#otp_code, input[name="otp_code"]').length > 0
      )
    })
    .first()

  if (!$form.length) return null

  return {
    once: $form.find('input[name="once"]').attr('value'),
  }
}
