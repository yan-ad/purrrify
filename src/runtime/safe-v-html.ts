import { sanitizeHtml } from './sanitizer'
import type { Profiles } from '../types'

export type SafeHtmlRenderer = (value: unknown, profile?: string, enabled?: boolean) => unknown

/** Used by compiled v-html expressions, identically on the server and client. */
export function createSafeHtmlRenderer(profiles: Profiles | undefined, compatibility = false): SafeHtmlRenderer {
  return (value, profile, enabled = true) => {
    // Explicit false is the only bypass. In particular, an HTML attribute's
    // literal value "false" is a string, not an accidental safety opt-out.
    if (enabled === false) return value
    const options = profile && profiles && Object.hasOwn(profiles, profile) ? profiles[profile] : undefined
    // Vue permits nullish bindings and coerces other values for innerHTML.
    return sanitizeHtml(value == null ? '' : String(value), { compatibility, ...options })
  }
}
