import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, $fetch } from '@nuxt/test-utils/e2e'

describe('Nitro dependency bundling', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/externalized-sanitize', import.meta.url))
  })

  it('works when the ESM HTML parser is configured as a Nitro external', async () => {
    const html = await $fetch('/')
    expect(html).toContain('<p>Hello</p>')
    expect(html).not.toContain('alert(1)')
    expect(html).toContain('id="all-v-html">Hello</div>')
    expect(html).toContain('id="override-v-html"><p>Hello</p></div>')
    expect(html).toContain('id="trusted-v-html"><em class=original>Trusted</em></div>')
    expect(html).not.toMatch(/<div[^>]*\s(?:purrrify|purrrify-profile)[\s=>]/)
  })
})
