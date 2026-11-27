import { describe, expect, it } from 'vitest'
import { Window } from 'happy-dom'
import { defaults, sanitizeHtml, type SanitizerOptions } from '../src/runtime/sanitizer'

const attacks = [
  '<script>alert(1)</script><p>safe</p>',
  '<img src=x onerror=alert(1)>',
  '<a href="javascript:alert(1)">link</a>',
  '<a href="jav&#x61;script&colon;alert(1)">link</a>',
  '<a href="java&#9;script:alert(1)">link</a>',
  '<a href="\u0001javascript:alert(1)">link</a>',
  '<img src="data:image/svg+xml,<svg onload=alert(1)>">',
  '<svg><foreignObject><p onclick=alert(1)>bad</p></foreignObject></svg>',
  '<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert(1)>">',
  '<svg></p><style><a id="</style><img src=x onerror=alert(1)>">',
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  '<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>',
  '<template shadowrootmode=open><script>alert(1)</script></template>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<div style="background:url(javascript:alert(1))" onclick=alert(1)>text</div>',
  '<a id=location name=location href="vbscript:alert(1)">bad</a>',
  '<img srcset="javascript:alert(1) 1x" src="https://example.com/image.png">',
  '<!--><img src=x onerror=alert(1)>-->',
  '<x-widget onclick=alert(1)>text</x-widget>'
]
const permissive: SanitizerOptions = {
  allowedTags: [...defaults.allowedTags, 'img', 'script', 'style', 'svg', 'math', 'iframe', 'template', 'x-widget'],
  allowedAttributes: { '*': ['*'] },
  allowedSchemes: ['https', 'http', 'javascript', 'data', 'vbscript']
}

describe('internal sanitizer', () => {
  it('requires explicit opt-in for uppercase aliases', () => {
    expect(() => sanitizeHtml('<p>Hi</p>', { ALLOWED_TAGS: ['p'] })).toThrow('requires compatibility: true')
    expect(sanitizeHtml('<p>Hi <strong>there</strong></p>', { compatibility: true, ALLOWED_TAGS: ['p'] }))
      .toBe('<p>Hi there</p>')
  })

  it('supports flat attribute lists with either option style', () => {
    const input = '<p title="Greeting" class="intro" onclick="bad()">Hi</p>'
    expect(sanitizeHtml(input, { allowedAttributes: ['title'] })).toBe('<p title="Greeting">Hi</p>')
    expect(sanitizeHtml(input, { compatibility: true, ALLOWED_ATTR: ['title'] })).toBe('<p title="Greeting">Hi</p>')
  })

  it('gives camelCase precedence including empty arrays and false booleans', () => {
    const options: SanitizerOptions = {
      compatibility: true,
      ALLOWED_TAGS: ['p'], allowedTags: [],
      ALLOW_DATA_ATTR: true, allowDataAttributes: false
    }
    expect(sanitizeHtml('<p data-id="1">Hi</p>', options)).toBe('Hi')
    expect(sanitizeHtml('<p title="T" class="C">Hi</p>', {
      compatibility: true, ALLOWED_ATTR: ['title'], allowedAttributes: ['class']
    })).toBe('<p class="C">Hi</p>')
    expect(sanitizeHtml('<p data-id="1" aria-label="Hi">Hi</p>', {
      compatibility: true, ALLOW_DATA_ATTR: true, allowDataAttributes: false, ALLOW_ARIA_ATTR: false
    })).toBe('<p>Hi</p>')
  })

  it('lets forbid rules override additions and allowlists', () => {
    expect(sanitizeHtml('<p title="T" class="C">Hi</p><img src="/cat.png"><strong>text</strong>', {
      compatibility: true,
      ALLOWED_TAGS: ['p'], ADD_TAGS: ['img', 'strong'], FORBID_TAGS: ['strong'],
      ALLOWED_ATTR: ['title'], ADD_ATTR: ['class', 'src'], FORBID_ATTR: ['title']
    })).toBe('<p class="C">Hi</p><img src="/cat.png">text')
  })

  it('supports subtree and content controls', () => {
    expect(sanitizeHtml('<div>drop<p>nested</p></div><p>keep</p>', {
      compatibility: true, FORBID_CONTENTS: ['div']
    })).toBe('<p>keep</p>')
    expect(sanitizeHtml('<div>drop<p>nested</p></div><p>keep</p>', {
      compatibility: true, ALLOWED_TAGS: ['p'], KEEP_CONTENT: false
    })).toBe('<p>keep</p>')
  })

  it('retains data and ARIA attributes only when enabled, respecting explicit forbids', () => {
    const input = '<p data-id="1" aria-label="Hi">Hi</p>'
    expect(sanitizeHtml(input)).toBe('<p>Hi</p>')
    expect(sanitizeHtml(input, { compatibility: true })).toBe(input)
    expect(sanitizeHtml(input, { compatibility: true, FORBID_ATTR: ['data-*', 'aria-*'] })).toBe('<p>Hi</p>')
    expect(sanitizeHtml(input, { allowedAttributes: ['data-*', 'aria-*'], allowDataAttributes: false, allowAriaAttributes: false })).toBe('<p>Hi</p>')
  })

  it('keeps compatibility configuration immutable', () => {
    const options = Object.freeze({ compatibility: true, ALLOWED_TAGS: Object.freeze(['p']) })
    expect(sanitizeHtml('<p>Hi</p>', options)).toBe('<p>Hi</p>')
    expect(options).not.toHaveProperty('allowedTags')
  })

  it.each(attacks)('keeps the safety cap with uppercase options: %s', input => {
    const options = {
      compatibility: true,
      ALLOWED_TAGS: permissive.allowedTags,
      ALLOWED_ATTR: ['*'],
      ADD_TAGS: ['script', 'svg', 'iframe'],
      ADD_ATTR: ['onclick', 'onerror', 'style', 'srcdoc']
    }
    const output = sanitizeHtml(input, options)
    expect(sanitizeHtml(output, options)).toBe(output)
    expect(output).toBe(sanitizeHtml(input, { ...permissive, compatibility: true }))
  })

  it.each([
    { compatibility: true, ALLOWED_TAGS: false },
    { compatibility: true, ALLOWED_ATTR: ['href', 1] },
    { compatibility: true, ALLOW_DATA_ATTR: 'false' },
    { allowedAttributes: { a: 'href' } },
    { allowedClasses: { '*': [42] } },
    { compatibility: true, RETURN_DOM: true }
  ])('rejects invalid or unsupported configuration: %j', options => {
    expect(() => sanitizeHtml('text', options as unknown as SanitizerOptions)).toThrow(TypeError)
  })

  it('accepts frozen defaults and the documented typed options', () => {
    const options: SanitizerOptions = {
      allowedTags: [...defaults.allowedTags, 'img'],
      allowedAttributes: { ...defaults.allowedAttributes, img: ['src', 'alt'] }
    }
    expect(sanitizeHtml('<p>Hi</p>', defaults)).toBe('<p>Hi</p>')
    expect(sanitizeHtml('<img src="/cat.png" alt="Cat">', options)).toBe('<img src="/cat.png" alt="Cat">')
  })

  it('preserves safe default formatting and links', () => {
    expect(sanitizeHtml('<h1>Hi</h1><p>This is <strong>safe</strong>.</p><a href="https://example.com?a=1&amp;b=2">Link</a>'))
      .toBe('<h1>Hi</h1><p>This is <strong>safe</strong>.</p><a href="https://example.com?a=1&amp;b=2">Link</a>')
  })

  it('removes scripts, styles, comments and their contents', () => {
    expect(sanitizeHtml('<p>Hi</p><script>bad()</script><style>bad{}</style><!-- comment -->')).toBe('<p>Hi</p>')
  })

  it('allows images only when opted in', () => {
    expect(sanitizeHtml('<img src="/safe.png" alt="image">')).toBe('')
    expect(sanitizeHtml('<img src="/safe.png" onerror="bad()" alt="image">', { allowedTags: ['img'] }))
      .toBe('<img src="/safe.png" alt="image">')
  })

  it('unwraps disallowed formatting and supports plain text profiles', () => {
    const input = '<div><h1>Title</h1><p>A &amp; B</p></div>'
    expect(sanitizeHtml(input, { allowedTags: ['h1'] })).toBe('<h1>Title</h1>A &amp; B')
    expect(sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} })).toBe('TitleA &amp; B')
  })

  it('escapes text and attribute values after entity decoding', () => {
    expect(sanitizeHtml('&lt;script&gt; &amp; <a href="/search?q=&quot;&lt;img&gt;">link</a>'))
      .toBe('&lt;script&gt; &amp; <a href="/search?q=&quot;&lt;img&gt;">link</a>')
  })

  it('supports global attribute patterns and class restrictions', () => {
    expect(sanitizeHtml('<p class="good good-large bad" data-id="1" aria-label="Text" onclick="bad()">Hi</p>', {
      allowedAttributes: { '*': ['class', 'data-*', 'aria-*', 'on*'] },
      allowedClasses: { p: ['good', 'good-*'] }
    })).toBe('<p class="good good-large" data-id="1" aria-label="Text">Hi</p>')
  })

  it('protects new-window links', () => {
    expect(sanitizeHtml('<a href="/" target="_blank" rel="opener external">Link</a>', { allowedAttributes: { a: ['href', 'target', 'rel'] } }))
      .toBe('<a href="/" target="_blank" rel="external noopener noreferrer">Link</a>')
  })

  it.each(['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'java\nscript:alert(1)', 'data:text/html,test', 'vbscript:bad()'])('rejects unsafe URL %s', href => {
    expect(sanitizeHtml(`<a href="${href}">Link</a>`, permissive)).toBe('<a>Link</a>')
  })

  it.each(['/path', '../path', '#anchor', '?query', 'https://example.com', 'mailto:a@example.com', 'tel:+123'])('preserves safe URL %s', href => {
    expect(sanitizeHtml(`<a href="${href}">Link</a>`)).toBe(`<a href="${href}">Link</a>`)
  })

  it('restricts schemes globally and per tag', () => {
    expect(sanitizeHtml('<a href="http://example.com">Link</a>', { allowedSchemes: ['https'] })).toBe('<a>Link</a>')
    expect(sanitizeHtml('<a href="mailto:a@example.com">Link</a>', { allowedSchemesByTag: { a: ['https'] } })).toBe('<a>Link</a>')
    expect(sanitizeHtml('<a href="http://example.com">Link</a>', { allowedSchemes: ['https'], allowedSchemesByTag: { a: ['http'] } }))
      .toBe('<a href="http://example.com">Link</a>')
  })

  it.each(['//example.com', '\\\\example.com', '/\\example.com', '&#9;//example.com'])('blocks protocol-relative URL %s when disabled', href => {
    expect(sanitizeHtml(`<a href="${href}">Link</a>`, { allowProtocolRelative: false })).toBe('<a>Link</a>')
  })

  it('supports additional non-text tags without weakening mandatory exclusions', () => {
    expect(sanitizeHtml('<div>remove</div><p>keep</p><script>bad()</script>', { nonTextTags: ['div'] })).toBe('<p>keep</p>')
  })

  it('normalizes malformed HTML using HTML5 tree construction', () => {
    expect(sanitizeHtml('<p>one<p>two')).toBe('<p>one</p><p>two</p>')
    expect(sanitizeHtml('<table><tr><td>Cell</table>')).toBe('<table><tbody><tr><td>Cell</td></tr></tbody></table>')
  })

  it('handles empty bindings and rejects unexpected input or unsupported legacy options', () => {
    expect(sanitizeHtml(undefined)).toBe('')
    expect(sanitizeHtml(null)).toBe('')
    expect(sanitizeHtml('')).toBe('')
    expect(() => sanitizeHtml(42 as unknown as string)).toThrow('HTML must be a string')
    expect(() => sanitizeHtml('text', { allowedTags: false } as unknown as SanitizerOptions)).toThrow('allowedTags must be an array')
    expect(() => sanitizeHtml('text', { transformTags: {} } as SanitizerOptions)).toThrow('Unsupported sanitizer option')
  })

  it('does not inherit profile attributes from Object.prototype', () => {
    expect(sanitizeHtml('<p class=x>text</p>', { allowedAttributes: {} })).toBe('<p>text</p>')
  })

  it('handles deeply nested input without recursive traversal', () => {
    const output = sanitizeHtml('<div>'.repeat(3000) + 'text' + '</div>'.repeat(3000))
    expect(output).toContain('text')
    expect(sanitizeHtml(output)).toBe(output)
  })

  it.each(attacks)('returns stable, inert HTML for %s', input => {
    const output = sanitizeHtml(input, permissive)
    expect(sanitizeHtml(output, permissive)).toBe(output)
    const window = new Window()
    try {
      const container = window.document.createElement('div')
      container.innerHTML = output
      expect(container.querySelector('script, style, svg, math, iframe, template, object, embed, x-widget')).toBeNull()
      for (const element of container.querySelectorAll('*')) {
        for (const attr of element.attributes) {
          expect(attr.name).not.toMatch(/^(?:on|style$|id$|name$|srcdoc$|srcset$)/i)
          if (['href', 'src', 'cite'].includes(attr.name)) expect(attr.value?.replace(/\s/g, '')).not.toMatch(/^(?:javascript|data|vbscript):/i)
        }
      }
    } finally {
      window.happyDOM.abort()
    }
  })
})
