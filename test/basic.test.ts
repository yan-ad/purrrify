import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, $fetch } from '@nuxt/test-utils/e2e'

describe('ssr', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/basic', import.meta.url))
  })

  it('sanitizes selected v-html and consumes controls while leaving unmarked v-html unchanged', async () => {
    const html = await $fetch('/')
    expect(html).toContain('id="safe-v-html"><p>Hello</p></div>')
    expect(html).toContain('id="profile-v-html"><h1>Title</h1>Paragraph<h3>Subtitle</h3>Block</div>')
    expect(html).toContain('id="bound-v-html">TitleParagraphSubtitleBlock</div>')
    expect(html).toContain('id="original-v-html"><em class=original>Trusted</em></div>')
    expect(html).not.toMatch(/<div[^>]*\s(?:purrrify|purrrify-profile)[\s=>]/)
  })

  it('supports native directives, uppercase options, alternate config, and camelCase precedence', async () => {
    const html = await $fetch('/')
    const content = (id: string) => html.match(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)<\\/div>`))?.[1]
    expect(content('native-directive')).toBe('<p>This is <strong>safe</strong> HTML.</p>')
    expect(content('uppercase')).toContain('<h1>Title</h1>')
    expect(content('uppercase')).not.toContain('<p>')
    for (const id of ['mixed', 'precedence']) {
      expect(content(id)).toContain('<p>Paragraph</p>')
      expect(content(id)).not.toContain('<h1>')
    }
  })

  it('sanitizes script tags', async () => {
    const html = await $fetch('/')
    expect(html).toContain('<p>Hello</p>')
    expect(html).not.toContain('alert(1)')
  })

  it('strips onerror from img tags', async () => {
    const html = await $fetch('/')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain("alert('xss')")
  })

  it('strips onclick event handlers', async () => {
    const html = await $fetch('/')
    expect(html).toContain('https://example.com')
    expect(html).not.toContain('onclick')
    expect(html).not.toContain('stealCookies')
  })

  it('preserves safe HTML', async () => {
    const html = await $fetch('/')
    expect(html).toContain('<p>This is <strong>safe</strong> HTML.</p>')
  })

  it('applies headingsOnly profile', async () => {
    const html = await $fetch('/')
    const match = html.match(/id="profile-headings"[^>]*>([\s\S]*?)<\/div>/)
    expect(match).toBeTruthy()
    const content = match![1]
    expect(content).toContain('<h1>Title</h1>')
    expect(content).toContain('<h3>Subtitle</h3>')
    expect(content).not.toContain('<p>')
    expect(content).not.toContain('<div>')
  })

  it('applies plainText profile', async () => {
    const html = await $fetch('/')
    const match = html.match(/id="profile-plain"[^>]*>([\s\S]*?)<\/div>/)
    expect(match).toBeTruthy()
    const content = match![1]
    expect(content).not.toContain('<h1>')
    expect(content).not.toContain('<p>')
    expect(content).toContain('Title')
    expect(content).toContain('Paragraph')
  })
})
