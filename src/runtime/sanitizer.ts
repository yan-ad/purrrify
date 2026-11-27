import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'

/** Serializable profile options shared by SSR and the browser. */
export interface SanitizerOptions {
  /** Enable uppercase configuration aliases. Disabled by default. */
  compatibility?: boolean
  allowedTags?: readonly string[]
  allowedAttributes?: readonly string[] | Readonly<Record<string, readonly string[]>>
  allowedClasses?: Readonly<Record<string, readonly string[]>>
  allowedSchemes?: readonly string[]
  allowedSchemesByTag?: Readonly<Record<string, readonly string[]>>
  allowProtocolRelative?: boolean
  /** Additional elements whose contents should also be removed. */
  nonTextTags?: readonly string[]
  additionalTags?: readonly string[]
  additionalAttributes?: readonly string[]
  forbiddenTags?: readonly string[]
  forbiddenAttributes?: readonly string[]
  allowDataAttributes?: boolean
  allowAriaAttributes?: boolean
  keepContent?: boolean
  ALLOWED_TAGS?: readonly string[]
  ALLOWED_ATTR?: readonly string[]
  ADD_TAGS?: readonly string[]
  ADD_ATTR?: readonly string[]
  FORBID_TAGS?: readonly string[]
  FORBID_ATTR?: readonly string[]
  FORBID_CONTENTS?: readonly string[]
  ALLOW_DATA_ATTR?: boolean
  ALLOW_ARIA_ATTR?: boolean
  KEEP_CONTENT?: boolean
}

function normalizeOptions(options: SanitizerOptions): NormalizedOptions {
  const normalized = { ...options }
  for (const key of Object.keys(options)) {
    if (optionNames.has(key)) continue
    if (!Object.hasOwn(aliases, key)) throw new TypeError(`[purrrify] Unsupported sanitizer option: ${key}`)
    if (options.compatibility !== true) throw new TypeError(`[purrrify] ${key} requires compatibility: true`)
  }
  if (options.compatibility === true) {
    for (const [alias, canonical] of Object.entries(aliases)) {
      if (Object.hasOwn(options, alias) && options[canonical] === undefined) {
        Object.assign(normalized, { [canonical]: options[alias as keyof typeof aliases] })
      }
    }
    // Attribute allowlists in compatibility mode retain data/ARIA attributes
    // unless explicitly disabled, but still pass through the fixed safety cap.
    normalized.allowDataAttributes ??= true
    normalized.allowAriaAttributes ??= true
  }
  for (const key of ['allowedTags', 'allowedSchemes', 'nonTextTags', 'additionalTags', 'additionalAttributes', 'forbiddenTags', 'forbiddenAttributes'] as const) {
    if (normalized[key] !== undefined && (!Array.isArray(normalized[key]) || !normalized[key].every(value => typeof value === 'string'))) {
      throw new TypeError(`[purrrify] ${key} must be an array of strings`)
    }
  }
  for (const key of ['compatibility', 'allowProtocolRelative', 'allowDataAttributes', 'allowAriaAttributes', 'keepContent'] as const) {
    if (normalized[key] !== undefined && typeof normalized[key] !== 'boolean') {
      throw new TypeError(`[purrrify] ${key} must be a boolean`)
    }
  }
  const attributes = normalized.allowedAttributes
  const allowedAttributes = Array.isArray(attributes) ? { '*': attributes } : attributes as NormalizedOptions['allowedAttributes']
  for (const [key, record] of Object.entries({ allowedAttributes, allowedClasses: normalized.allowedClasses, allowedSchemesByTag: normalized.allowedSchemesByTag })) {
    if (record === undefined) continue
    if (!record || typeof record !== 'object' || Array.isArray(record)
      || Object.values(record).some(values => !Array.isArray(values) || values.some(value => typeof value !== 'string'))) {
      throw new TypeError(`[purrrify] ${key} must contain arrays of strings`)
    }
  }
  return { ...normalized, allowedAttributes }
}

interface NormalizedOptions extends Omit<SanitizerOptions, 'allowedAttributes'> {
  allowedAttributes?: Readonly<Record<string, readonly string[]>>
}

const safeTags = new Set(`address article aside footer header h1 h2 h3 h4 h5 h6 hgroup main nav section
  blockquote dd div dl dt figcaption figure hr li menu ol p pre ul a abbr b bdi bdo br cite code
  data dfn em i kbd mark q rp rt ruby s samp small span strong sub sup time u var wbr
  caption col colgroup table tbody td tfoot th thead tr img`.split(/\s+/))
const blockedTags = new Set(`script style textarea title xmp iframe noembed noframes noscript plaintext
  template object embed applet base link meta svg math`.split(/\s+/))
const voidTags = new Set(['br', 'col', 'hr', 'img', 'wbr'])
const safeAttributes = new Set(`abbr align alt class colspan datetime dir height href lang loading
  rel reversed role rowspan scope span src start target title type value width cite`.split(/\s+/))
const urlAttributes = new Set(['href', 'src', 'cite'])
const safeSchemes = new Set(['http', 'https', 'ftp', 'mailto', 'tel'])
const optionNames = new Set([
  'compatibility',
  'allowedTags', 'allowedAttributes', 'allowedClasses', 'allowedSchemes',
  'allowedSchemesByTag', 'allowProtocolRelative', 'nonTextTags',
  'additionalTags', 'additionalAttributes', 'forbiddenTags', 'forbiddenAttributes',
  'allowDataAttributes', 'allowAriaAttributes', 'keepContent'
])
const aliases = {
  ALLOWED_TAGS: 'allowedTags',
  ALLOWED_ATTR: 'allowedAttributes',
  ADD_TAGS: 'additionalTags',
  ADD_ATTR: 'additionalAttributes',
  FORBID_TAGS: 'forbiddenTags',
  FORBID_ATTR: 'forbiddenAttributes',
  FORBID_CONTENTS: 'nonTextTags',
  ALLOW_DATA_ATTR: 'allowDataAttributes',
  ALLOW_ARIA_ATTR: 'allowAriaAttributes',
  KEEP_CONTENT: 'keepContent'
} as const

export const defaults = Object.freeze({
  allowedTags: Object.freeze([...safeTags].filter(tag => tag !== 'img')),
  allowedAttributes: Object.freeze({
    a: Object.freeze(['href', 'target']),
    img: Object.freeze(['src', 'alt', 'title', 'width', 'height', 'loading'])
  }),
  allowedSchemes: Object.freeze(['http', 'https', 'ftp', 'mailto', 'tel']),
  allowProtocolRelative: true
})

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function matches(name: string, patterns: readonly string[]): boolean {
  return patterns.some(pattern => pattern === name
    || (pattern.endsWith('*') && name.startsWith(pattern.slice(0, -1))))
}

function isSafeUrl(value: string, tag: string, options: SanitizerOptions): boolean {
  // HTML entities have already been decoded by the parser. Browsers ignore
  // tabs/newlines in schemes and treat backslashes as slashes in network URLs.
  // eslint-disable-next-line no-control-regex -- Strip browser-ignored URL control characters.
  const normalized = value.replace(/[\u0000-\u0020\u007F-\u009F]/g, '').replace(/\\/g, '/')
  if (normalized.startsWith('//') && options.allowProtocolRelative === false) return false
  const scheme = normalized.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase()
  if (!scheme) return true
  const allowed = options.allowedSchemesByTag?.[tag] ?? options.allowedSchemes ?? defaults.allowedSchemes
  return safeSchemes.has(scheme) && allowed.includes(scheme)
}

function attributesFor(element: DefaultTreeAdapterTypes.Element, options: NormalizedOptions): string {
  const tag = element.tagName
  const allowed: Readonly<Record<string, readonly string[]>> = options.allowedAttributes ?? defaults.allowedAttributes
  const patterns = [
    ...(Object.hasOwn(allowed, tag) ? allowed[tag] ?? [] : []),
    ...(Object.hasOwn(allowed, '*') ? allowed['*'] ?? [] : []),
    ...(options.additionalAttributes ?? [])
  ]
  const attrs = new Map<string, string>()

  for (const attr of element.attrs) {
    const { name } = attr
    // An allowlist cannot enable event handlers, CSS, custom elements, DOM
    // clobbering identifiers, embedded documents, or compound URL attributes.
    if (attr.namespace || attr.prefix || matches(name, options.forbiddenAttributes ?? [])) continue
    if (name.startsWith('data-') && options.allowDataAttributes === false) continue
    if (name.startsWith('aria-') && options.allowAriaAttributes === false) continue
    if (!matches(name, patterns)
      && !(name.startsWith('data-') && options.allowDataAttributes)
      && !(name.startsWith('aria-') && options.allowAriaAttributes)) continue
    if (!safeAttributes.has(name) && !/^data-[a-z\d_.-]+$/.test(name) && !/^aria-[a-z-]+$/.test(name)) continue
    if (urlAttributes.has(name) && !isSafeUrl(attr.value, tag, options)) continue
    if (name === 'target' && !['_blank', '_self'].includes(attr.value)) continue

    let value = attr.value
    if (name === 'class' && options.allowedClasses) {
      const classes = [
        ...(Object.hasOwn(options.allowedClasses, tag) ? options.allowedClasses[tag]! : []),
        ...(Object.hasOwn(options.allowedClasses, '*') ? options.allowedClasses['*']! : [])
      ]
      value = value.split(/\s+/).filter(token => token && matches(token, classes)).join(' ')
      if (!value) continue
    }
    attrs.set(name, value)
  }

  if (attrs.get('target') === '_blank') {
    const rel = new Set((attrs.get('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean))
    rel.delete('opener')
    rel.add('noopener')
    rel.add('noreferrer')
    attrs.set('rel', [...rel].join(' '))
  }
  return [...attrs].map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join('')
}

function sanitizePass(input: string, options: NormalizedOptions): string {
  const fragment = parseFragment(input, { scriptingEnabled: true })
  const allowedTags = new Set([...(options.allowedTags ?? defaults.allowedTags), ...(options.additionalTags ?? [])])
  const forbiddenTags = new Set(options.forbiddenTags ?? [])
  const nonTextTags = new Set(options.nonTextTags ?? [])
  // Iterative traversal avoids overflowing the JS stack on deeply nested input.
  const stack: (DefaultTreeAdapterTypes.ChildNode | string)[] = []
  const output: string[] = []
  for (let i = fragment.childNodes.length - 1; i >= 0; i--) stack.push(fragment.childNodes[i]!)
  while (stack.length) {
    const node = stack.pop()!
    if (typeof node === 'string') {
      output.push(node)
      continue
    }
    if ('value' in node) {
      output.push(escapeHtml(node.value))
      continue
    }
    if (!('tagName' in node)) continue
    const tag = node.tagName
    if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || blockedTags.has(tag) || nonTextTags.has(tag)) continue
    const keep = safeTags.has(tag) && allowedTags.has(tag) && !forbiddenTags.has(tag)
    if (!keep && options.keepContent === false) continue
    if (keep) {
      output.push(`<${tag}${attributesFor(node, options)}>`)
      if (voidTags.has(tag)) continue
      stack.push(`</${tag}>`)
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!)
  }
  return output.join('')
}

/** Sanitize an HTML fragment for insertion into a normal HTML container. */
export function sanitizeHtml(input: string | null | undefined, options: SanitizerOptions = {}): string {
  const normalized = normalizeOptions(options)
  if (input == null) return ''
  if (typeof input !== 'string') throw new TypeError('[purrrify] HTML must be a string')
  // Require a fixed point after reparsing: stripping wrappers can change HTML5
  // tree construction. Never return markup whose sanitized interpretation drifts.
  let result = sanitizePass(input, normalized)
  for (let pass = 0; pass < 5; pass++) {
    const next = sanitizePass(result, normalized)
    if (next === result) return result
    result = next
  }
  return ''
}

export default sanitizeHtml
