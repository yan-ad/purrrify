import type { SanitizerOptions } from './runtime/sanitizer'
import type { ObjectDirective } from 'vue'

export type { SanitizerOptions } from './runtime/sanitizer'

export interface Profiles {
  [key: string]: SanitizerOptions
}

export interface SafeVHtmlOptions {
  /** Only marked elements by default; 'all' wraps every compiled v-html. */
  mode?: 'opt-in' | 'all'
  /** Default named profile for safe v-html. */
  profile?: string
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
  safeVHtml?: boolean | SafeVHtmlOptions
}

// Public runtime config and directive types are available to Nuxt consumers.
declare module 'nuxt/schema' {
  interface PublicRuntimeConfig {
    purrrify: {
      compatibility?: boolean
      profiles?: Profiles
      safeVHtml?: boolean
    }
  }
}

declare module 'vue' {
  interface GlobalDirectives {
    vPurrrify: ObjectDirective<HTMLElement, string>
    vSanitizeHtml: ObjectDirective<HTMLElement, string>
  }
}
