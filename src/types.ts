import type { SanitizerOptions } from './runtime/sanitizer'
import type { ObjectDirective } from 'vue'

export type { SanitizerOptions } from './runtime/sanitizer'

export interface Profiles {
  [key: string]: SanitizerOptions
}

declare module '@nuxt/schema' {
  interface NuxtConfig {
    dompurify?: { profiles?: Profiles }
  }
  interface NuxtOptions {
    dompurify?: { profiles?: Profiles }
  }
}

export interface ModuleOptions {
  /** Accept uppercase profile options and the alternate configuration key. */
  compatibility?: boolean
  profiles?: Profiles
}

// Public runtime config and directive types are available to Nuxt consumers.
declare module 'nuxt/schema' {
  interface PublicRuntimeConfig {
    purrrify: {
      compatibility?: boolean
      profiles?: Profiles
    }
  }
}

declare module 'vue' {
  interface GlobalDirectives {
    vPurrrify: ObjectDirective<HTMLElement, string>
    vSanitizeHtml: ObjectDirective<HTMLElement, string>
  }
}
