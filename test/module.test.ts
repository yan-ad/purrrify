import { describe, expect, it, vi } from 'vitest'
import type { ModuleOptions, Profiles } from '../src/types'

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (module: unknown) => module,
  addPlugin: vi.fn(),
  addTypeTemplate: vi.fn(),
  createResolver: () => ({ resolve: (path: string) => path })
}))
import module from '../src/module'
import { createSafeVHtmlTransform } from '../src/v-html'

type Config = { compatibility?: boolean, profiles?: Profiles }
function setup(options: ModuleOptions, alternate?: { profiles?: Profiles }, existing?: Config) {
  const nuxt = { options: { runtimeConfig: { public: { purrrify: existing } }, dompurify: alternate } }
  ;(module as unknown as { setup: (options: ModuleOptions, nuxt: unknown) => void }).setup(options, nuxt)
  return nuxt.options.runtimeConfig.public.purrrify!
}

describe('module configuration', () => {
  it('adds a compiler transform only when enabled and preserves existing transforms', () => {
    const previous = createSafeVHtmlTransform()
    const run = (safeVHtml: ModuleOptions['safeVHtml']) => {
      const nuxt = { options: { vue: { compilerOptions: { nodeTransforms: [previous] } }, runtimeConfig: { public: { purrrify: {} } } } }
      ;(module as unknown as { setup: (options: ModuleOptions, nuxt: unknown) => void }).setup({ safeVHtml }, nuxt)
      return nuxt
    }
    expect(run(false).options.vue.compilerOptions.nodeTransforms).toEqual([previous])
    for (const option of [true, { mode: 'all' as const, profile: 'plain' }]) {
      const nuxt = run(option)
      expect(nuxt.options.vue.compilerOptions.nodeTransforms).toHaveLength(2)
      expect(nuxt.options.vue.compilerOptions.nodeTransforms[0]).toBe(previous)
      expect(nuxt.options.runtimeConfig.public.purrrify).toHaveProperty('safeVHtml', true)
    }
  })

  it('ignores the alternate config key unless compatibility is enabled', () => {
    const result = setup({}, { profiles: { alternate: { ALLOWED_TAGS: ['p'] } } })
    expect(result).toEqual({ compatibility: false, profiles: {} })
  })

  it('accepts alternate profiles only with opt-in and gives explicit options precedence', () => {
    const result = setup({ compatibility: true, profiles: { shared: { allowedTags: ['p'] } } }, {
      profiles: { shared: { ALLOWED_TAGS: ['h1'] }, alternate: { ALLOWED_TAGS: ['strong'] } }
    })
    expect(result.compatibility).toBe(true)
    expect(result.profiles?.shared).toEqual({ allowedTags: ['p'] })
    expect(result.profiles?.alternate).toEqual({ ALLOWED_TAGS: ['strong'] })
  })

  it('preserves runtime profiles without mutating the supplied config', () => {
    const existing = { profiles: { runtime: { allowedTags: ['em'] } } }
    const result = setup({ profiles: { explicit: { allowedTags: [] } } }, undefined, existing)
    expect(result.profiles).toEqual({ runtime: { allowedTags: ['em'] }, explicit: { allowedTags: [] } })
    expect(existing.profiles).not.toHaveProperty('explicit')
  })
})
