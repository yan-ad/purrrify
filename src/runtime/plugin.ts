import type { DirectiveBinding, ObjectDirective } from 'vue'
import type { Profiles } from '../types'
import { sanitizeHtml } from './sanitizer'
import { createSafeHtmlRenderer } from './safe-v-html'
import { defineNuxtPlugin } from '#app'
import { useRuntimeConfig } from '#imports'

export default defineNuxtPlugin(({ vueApp }) => {
  const {
    public: { purrrify }
  } = useRuntimeConfig()
  const profiles: Profiles | undefined = purrrify?.profiles
  if (purrrify?.safeVHtml) {
    vueApp.config.globalProperties.$purrrifyHtml = createSafeHtmlRenderer(profiles, purrrify.compatibility)
  }

  function sanitize(binding: DirectiveBinding) {
    const compatibility = purrrify?.compatibility ?? false
    if (binding.arg && profiles && Object.hasOwn(profiles, binding.arg)) {
      return sanitizeHtml(binding.value, { compatibility, ...profiles[binding.arg] })
    }

    return sanitizeHtml(binding.value, { compatibility })
  }

  const directive: ObjectDirective<HTMLElement, string> = {
    created(el, binding) {
      el.innerHTML = sanitize(binding)
    },
    updated(el, binding) {
      el.innerHTML = sanitize(binding)
    },
    getSSRProps(binding) {
      return {
        innerHTML: sanitize(binding)
      }
    }
  }
  vueApp.directive('purrrify', directive)
  // Keep existing templates working without coupling the parser to their name.
  vueApp.directive('sanitize-html', directive)
})
