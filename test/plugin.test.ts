import type { DirectiveBinding, ObjectDirective } from 'vue'
import { describe, expect, it, vi } from 'vitest'

const config = vi.hoisted(() => ({
  public: { purrrify: { safeVHtml: false, compatibility: false, profiles: { plainText: { allowedTags: [] as string[] }, uppercase: { ALLOWED_TAGS: ['strong'] } } } }
}))
vi.mock('#app', () => ({ defineNuxtPlugin: (plugin: unknown) => plugin }))
vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))
import plugin from '../src/runtime/plugin'

function directive() {
  const register = vi.fn()
  ;(plugin as unknown as (app: unknown) => void)({ vueApp: { directive: register } })
  expect(register.mock.calls[0]![0]).toBe('purrrify')
  expect(register.mock.calls[1]![0]).toBe('sanitize-html')
  expect(register.mock.calls[1]![1]).toBe(register.mock.calls[0]![1])
  return register.mock.calls[0]![1] as ObjectDirective<HTMLElement, string>
}

function binding(value: string, arg?: string) {
  return { value, arg } as DirectiveBinding<string>
}

function invoke(hook: unknown, ...args: unknown[]) {
  return (hook as (...args: unknown[]) => unknown)(...args)
}

describe('sanitization directive', () => {
  it('only installs the safe v-html helper when enabled', () => {
    const run = () => {
      const vueApp = { directive: vi.fn(), config: { globalProperties: {} as Record<string, unknown> } }
      ;(plugin as unknown as (app: unknown) => void)({ vueApp })
      return vueApp.config.globalProperties
    }
    expect(run()).not.toHaveProperty('$purrrifyHtml')
    config.public.purrrify.safeVHtml = true
    try {
      const globals = run()
      expect(typeof globals.$purrrifyHtml).toBe('function')
      expect(invoke(globals.$purrrifyHtml, '<p>Hello</p><script>bad()</script>', 'plainText')).toBe('Hello')
    } finally {
      config.public.purrrify.safeVHtml = false
    }
  })

  it('applies the module compatibility switch to client and SSR profiles', () => {
    config.public.purrrify.compatibility = true
    try {
      const hooks = directive()
      const element = { innerHTML: '' }
      const value = binding('<p>Hello <strong>world</strong></p>', 'uppercase')
      invoke(hooks.created, element, value)
      expect(element.innerHTML).toBe('Hello <strong>world</strong>')
      expect(invoke(hooks.getSSRProps, value)).toEqual({ innerHTML: element.innerHTML })
    } finally {
      config.public.purrrify.compatibility = false
    }
  })

  it('sanitizes initial client rendering and updates', () => {
    const hooks = directive()
    const element = { innerHTML: '' }
    invoke(hooks.created, element, binding('<p onclick="bad()">Hello</p><script>bad()</script>'))
    expect(element.innerHTML).toBe('<p>Hello</p>')
    invoke(hooks.updated, element, binding('<strong>Updated</strong><img src=x onerror=bad()>'))
    expect(element.innerHTML).toBe('<strong>Updated</strong>')
  })

  it('applies the same profile to client and SSR hooks', () => {
    const hooks = directive()
    const element = { innerHTML: '' }
    const value = binding('<h1>Hello</h1><script>bad()</script>', 'plainText')
    invoke(hooks.created, element, value)
    expect(element.innerHTML).toBe('Hello')
    expect(invoke(hooks.getSSRProps, value)).toEqual({ innerHTML: element.innerHTML })
  })

  it.each(['missing', 'constructor', 'toString', '__proto__'])('falls back safely for an unknown or inherited profile: %s', arg => {
    const hooks = directive()
    expect(invoke(hooks.getSSRProps, binding('<p>Hello</p><script>bad()</script>', arg)))
      .toEqual({ innerHTML: '<p>Hello</p>' })
  })
})
