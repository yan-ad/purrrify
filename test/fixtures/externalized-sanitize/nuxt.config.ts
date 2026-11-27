import MyModule from '../../../src/module'

export default defineNuxtConfig({
  modules: [MyModule],
  nitro: {
    externals: {
      external: ['parse5']
    }
  },
  vite: {
    optimizeDeps: {
      exclude: ['parse5']
    }
  },
  purrrify: {
    safeVHtml: { mode: 'all', profile: 'plain' },
    profiles: { plain: { allowedTags: [] }, paragraphs: { allowedTags: ['p'] } }
  },
})
