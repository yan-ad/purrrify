import { createRequire } from 'node:module'
import { compile as compileDOM } from '@vue/compiler-dom'
import { compile as compileSSR } from '@vue/compiler-ssr'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'
import { createSafeVHtmlTransform } from '../src/v-html'
import { createSafeHtmlRenderer } from '../src/runtime/safe-v-html'
import type { SafeVHtmlOptions } from '../src/types'

const require = createRequire(import.meta.url)
const dirty = '<p onclick="bad()">Hello <strong>world</strong></p><script>bad()</script>'
const helper = createSafeHtmlRenderer({ plain: { allowedTags: [] }, headings: { allowedTags: ['h1'] } })

function compile(template: string, options: SafeVHtmlOptions = {}, ssr = false) {
  return (ssr ? compileSSR : compileDOM)(template, {
    mode: 'function',
    prefixIdentifiers: true,
    nodeTransforms: [createSafeVHtmlTransform(options)]
  }).code
}

async function ssr(template: string, options: SafeVHtmlOptions = {}, values = {}) {
  const ssrRender = new Function('require', compile(template, options, true))(require)
  const app = Vue.createSSRApp({ data: () => ({ html: dirty, ...values }), ssrRender })
  app.config.globalProperties.$purrrifyHtml = helper
  return renderToString(app)
}

describe('safe v-html compiler', () => {
  it('does not wrap unmarked v-html in opt-in mode', async () => {
    expect(compile('<div v-html="html" />')).not.toContain('$purrrifyHtml')
    expect(await ssr('<div v-html="html" />')).toBe(`<div>${dirty}</div>`)
  })

  it('groups comma expressions so they cannot shift helper arguments or bypass safety', async () => {
    expect(await ssr('<div v-html="ignored, html" purrrify />', {}, { ignored: 'wrong' }))
      .toBe('<div><p>Hello <strong>world</strong></p></div>')
    expect(await ssr('<div v-html="html" :purrrify-profile="profile, false" />', {}, { profile: 'plain' }))
      .toBe('<div><p>Hello <strong>world</strong></p></div>')
    expect(await ssr('<div v-html="html" :purrrify="false, true" />'))
      .toBe('<div><p>Hello <strong>world</strong></p></div>')
  })

  it('does not confuse template aliases with the component context', async () => {
    const output = await ssr('<div><p v-for="_ctx in items" v-html="_ctx.html" purrrify /></div>', {}, {
      items: [{ html: dirty }]
    })
    expect(output).toContain('<p><p>Hello <strong>world</strong></p></p>')
    expect(output).not.toContain('bad()')
  })

  it.each([
    '<div v-html="html" v-bind="attrs" purrrify />',
    '<div v-bind="attrs" v-html="html" purrrify />',
    '<div v-html="html" :[key]="value" purrrify />',
    '<div v-html="html" :innerHTML="other" purrrify />',
    '<div v-html="html" :textContent="other" purrrify />'
  ])('rejects conflicting dynamic content sources before DOM or SSR codegen: %s', template => {
    expect(() => compile(template)).toThrow('Safe v-html cannot be combined')
    expect(() => compile(template, {}, true)).toThrow('Safe v-html cannot be combined')
  })

  it('wraps marked v-html before SSR insertion and consumes controls', async () => {
    expect(await ssr('<div id="content" class="prose" v-html="html" purrrify />'))
      .toBe('<div id="content" class="prose"><p>Hello <strong>world</strong></p></div>')
    expect(compile('<div v-html="html" purrrify />')).not.toContain('purrrify:')
  })

  it('supports static and reactive profile selection', async () => {
    expect(await ssr('<div v-html="html" purrrify-profile="plain" />')).toBe('<div>Hello world</div>')
    expect(await ssr('<div v-html="html" :purrrify-profile="profile" />', {}, { profile: 'plain' })).toBe('<div>Hello world</div>')
  })

  it('wraps all v-html in all mode, with a configurable default profile', async () => {
    expect(await ssr('<div v-html="html" />', { mode: 'all' })).toBe('<div><p>Hello <strong>world</strong></p></div>')
    expect(await ssr('<div v-html="html" />', { mode: 'all', profile: 'plain' })).toBe('<div>Hello world</div>')
    expect(await ssr('<div v-html="html" purrrify-profile="headings" />', { mode: 'all', profile: 'plain' }, { html: '<h1>Title</h1><p>Text</p>' }))
      .toBe('<div><h1>Title</h1>Text</div>')
  })

  it('preserves trusted v-html when explicitly bypassed with bound false', async () => {
    expect(await ssr('<div v-html="html" :purrrify="false" />', { mode: 'all' })).toBe(`<div>${dirty}</div>`)
    expect(await ssr('<div v-html="html" purrrify="false" />', { mode: 'all' })).not.toContain('onclick')
  })

  it('preserves Vue nullish and numeric binding behavior', async () => {
    expect(await ssr('<div v-html="html" purrrify />', {}, { html: null })).toBe('<div></div>')
    expect(await ssr('<div v-html="html" purrrify />', {}, { html: 123 })).toBe('<div>123</div>')
  })

  it('preserves expression scope in loops, conditionals and complex bindings', async () => {
    const output = await ssr('<div><p v-for="item in items" v-html="item.value" purrrify /><section v-if="show" v-html="choose(html)" :purrrify-profile="profile" /></div>', {}, {
      items: [{ value: '<strong>one</strong><script>bad()</script>' }], show: true,
      choose: (value: string) => value, profile: 'plain'
    })
    expect(output).toContain('<p><strong>one</strong></p>')
    expect(output).toContain('<section>Hello world</section>')
    expect(output).not.toContain('bad()')
  })

  it('does not consume component props or attributes without v-html', () => {
    expect(compile('<Widget v-html="html" purrrify />', { mode: 'all' })).not.toContain('$purrrifyHtml')
    expect(compile('<div purrrify="unrelated" />', { mode: 'all' })).toContain('purrrify: "unrelated"')
  })

  it.each(['script', 'style', 'textarea', 'svg', 'math'])('rejects selected unsafe insertion context %s', tag => {
    expect(() => compile(`<${tag} v-html="html" purrrify />`, {}, true)).toThrow()
  })

  it('preserves missing-expression compiler errors', () => {
    expect(() => compile('<div v-html purrrify />')).toThrow()
  })

  it('preserves existing compiler transforms', () => {
    let visited = false
    const result = compileDOM('<div v-html="html" purrrify />', {
      nodeTransforms: [() => { visited = true }, createSafeVHtmlTransform()]
    })
    expect(visited).toBe(true)
    expect(result.code).toContain('$purrrifyHtml')
  })

  it('sanitizes client rendering and reactive updates before innerHTML is assigned', async () => {
    interface Element { props: Record<string, unknown>, children: Element[], parent?: Element }
    const assignments: unknown[] = []
    const renderer = Vue.createRenderer<Element, Element>({
      createElement: () => ({ props: {}, children: [] }),
      createText: () => ({ props: {}, children: [] }),
      createComment: () => ({ props: {}, children: [] }),
      setText: () => {}, setElementText: () => {},
      parentNode: node => node.parent ?? null,
      nextSibling: () => null,
      insert: (child, parent) => {
        child.parent = parent
        parent.children.push(child)
      },
      remove: () => {},
      patchProp: (el, key, _prev, value) => {
        el.props[key] = value
        if (key === 'innerHTML') assignments.push(value)
      }
    })
    const state = Vue.reactive({ html: dirty, profile: 'plain', enabled: true })
    const render = new Function('Vue', compile('<div class="content" v-html="html" :purrrify="enabled" :purrrify-profile="profile" />'))(Vue)
    const app = renderer.createApp({ setup: () => state, render })
    app.config.globalProperties.$purrrifyHtml = helper
    const root: Element = { props: {}, children: [] }
    app.mount(root)
    expect(assignments).toEqual(['Hello world'])
    expect(root.children[0]?.props).toEqual({ class: 'content', innerHTML: 'Hello world' })
    state.html = '<h1>Title</h1><img src=x onerror=bad()>'
    state.profile = 'headings'
    await Vue.nextTick()
    expect(assignments.at(-1)).toBe('<h1>Title</h1>')
    state.enabled = false
    await Vue.nextTick()
    expect(assignments.at(-1)).toBe(state.html)
    app.unmount()
  })
})

describe('safe v-html runtime helper', () => {
  it('uses only own profile properties, falls back safely, and preserves explicit opt-out values', () => {
    expect(helper(dirty, 'constructor')).toBe('<p>Hello <strong>world</strong></p>')
    expect(helper(dirty, 'missing')).toBe('<p>Hello <strong>world</strong></p>')
    expect(helper(null, undefined, false)).toBeNull()
    expect(helper(42, undefined, false)).toBe(42)
  })

  it('uses the same compatibility normalization as directive profiles', () => {
    const render = createSafeHtmlRenderer({ uppercase: { ALLOWED_TAGS: ['strong'] } }, true)
    expect(render(dirty, 'uppercase')).toBe('Hello <strong>world</strong>')
  })
})
