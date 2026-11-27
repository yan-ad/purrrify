import MyModule from '../../../src/module'

export default defineNuxtConfig({
  modules: [MyModule],
  dompurify: {
    profiles: {
      uppercase: { ALLOWED_TAGS: ['h1'], ALLOWED_ATTR: [] },
      precedence: { ALLOWED_TAGS: ['h1'] }
    }
  },
  purrrify: {
    safeVHtml: true,
    compatibility: true,
    profiles: {
      headingsOnly: {
        allowedTags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
      },
      plainText: {
        allowedTags: [],
        allowedAttributes: {}
      },
      mixed: { ALLOWED_TAGS: ['h1'], allowedTags: ['p'] },
      precedence: { allowedTags: ['p'] }
    }
  },
})
