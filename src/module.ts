import {
  defineNuxtModule,
  addPlugin,
  addTypeTemplate,
  createResolver
} from '@nuxt/kit'
import type { ModuleOptions } from './types'
import { createSafeVHtmlTransform } from './v-html'

export * from './types'

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'purrrify',
    configKey: 'purrrify'
  },
  setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)

    const compatibility = options.compatibility ?? false
    const safeVHtml = options.safeVHtml ?? false
    if (safeVHtml) {
      nuxt.options.vue.compilerOptions.nodeTransforms ||= []
      nuxt.options.vue.compilerOptions.nodeTransforms.push(createSafeVHtmlTransform(
        safeVHtml === true ? {} : safeVHtml
      ))
    }
    const existing = nuxt.options.runtimeConfig.public.purrrify
    nuxt.options.runtimeConfig.public.purrrify = {
      ...existing,
      compatibility,
      ...(safeVHtml ? { safeVHtml: true } : {}),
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
