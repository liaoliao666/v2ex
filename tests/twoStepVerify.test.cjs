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

const { detectTwoStepVerify } = require('../utils/twoStepVerify.ts')

test('detects the V2EX two-step verification form and extracts once', () => {
  const html = `
    <html>
      <head><title>两步验证 - V2EX</title></head>
      <body>
        <div id="Main">
          <div class="box">
            <form method="post" action="/2fa">
              <input type="hidden" name="once" value="abc123" />
              <input type="text" id="otp_code" name="otp_code" />
            </form>
          </div>
        </div>
      </body>
    </html>
  `
  assert.deepEqual(detectTwoStepVerify(load(html)), { once: 'abc123' })
})

test('detects /2fa form without the otp input id', () => {
  const html = `<form action="/2fa"><input name="once" value="xyz"></form>`
  assert.deepEqual(detectTwoStepVerify(load(html)), { once: 'xyz' })
})

test('reads once from the two-step form only', () => {
  const html = `
    <form action="/search"><input name="once" value="wrong"></form>
    <form action="/2fa">
      <input name="once" value="right">
      <input id="otp_code" name="code">
    </form>
  `
  assert.deepEqual(detectTwoStepVerify(load(html)), { once: 'right' })
})

test('does not detect the 2fa settings page', () => {
  const html = `
    <form action="/settings/2fa">
      <input name="once" value="xyz">
      <input id="otp_code" name="otp_code">
    </form>
  `
  assert.equal(detectTwoStepVerify(load(html)), null)
})

test('does not treat normal topic pages mentioning two-step verification as 2fa', () => {
  const html = `
    <html>
      <head><title>最近的主题 - V2EX</title></head>
      <body>
        <div id="Main">
          <div class="box">
            <div class="cell item">
              <div class="reply_content">如何设置两步验证？</div>
            </div>
          </div>
        </div>
      </body>
    </html>
  `
  assert.equal(detectTwoStepVerify(load(html)), null)
})

test('does not detect a normal signin form', () => {
  const html = `
    <form method="post" action="/signin">
      <input type="text" name="u" />
      <input type="password" name="p" />
    </form>
  `
  assert.equal(detectTwoStepVerify(load(html)), null)
})
