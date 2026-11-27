import { describe, expect, it, vi } from 'vitest'
import type { ModuleOptions, Profiles } from '../src/types'

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (module: unknown) => module,
  addPlugin: vi.fn(),
  addTypeTemplate: vi.fn(),
  createResolver: () => ({ resolve: (path: string) => path })
}))
import module from '../src/module'

type Config = { compatibility?: boolean, profiles?: Profiles }
function setup(options: ModuleOptions, alternate?: { profiles?: Profiles }, existing?: Config) {
  const nuxt = { options: { runtimeConfig: { public: { purrrify: existing } }, dompurify: alternate } }
  ;(module as unknown as { setup: (options: ModuleOptions, nuxt: unknown) => void }).setup(options, nuxt)
  return nuxt.options.runtimeConfig.public.purrrify!
}

describe('module configuration', () => {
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
