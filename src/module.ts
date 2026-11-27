import {
  defineNuxtModule,
  addPlugin,
  addTypeTemplate,
  createResolver
} from '@nuxt/kit'
import type { ModuleOptions } from './types'

export * from './types'

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'purrrify',
    configKey: 'purrrify'
  },
  setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)

    const compatibility = options.compatibility ?? false
    const existing = nuxt.options.runtimeConfig.public.purrrify
    nuxt.options.runtimeConfig.public.purrrify = {
      ...existing,
      compatibility,
      profiles: {
        ...(compatibility ? nuxt.options.dompurify?.profiles : {}),
        ...existing?.profiles,
        ...options.profiles
      }
    }

    addTypeTemplate({
      filename: 'types/purrrify.d.ts',
      getContents() {
        return `import type { ObjectDirective } from 'vue'
declare module 'vue' {
  interface GlobalDirectives {
    vPurrrify: ObjectDirective<HTMLElement, string>
    vSanitizeHtml: ObjectDirective<HTMLElement, string>
  }
}
export {}`
      }
    })

    addPlugin(resolver.resolve('./runtime/plugin'))
  }
})
