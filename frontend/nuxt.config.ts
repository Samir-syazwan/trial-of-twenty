export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  css: [
    '@fontsource/cinzel/latin-500.css',
    '@fontsource/cinzel/latin-700.css',
    '@fontsource/cinzel/latin-900.css',
    '@fontsource/cinzel-decorative/latin-700.css',
    '@fontsource/cinzel-decorative/latin-900.css',
    '@fontsource/nosifer/latin-400.css'
  ],
  app: {
    head: { title: 'Trial of Twenty', htmlAttrs: { lang: 'en' }, link: [{ rel: 'icon', type: 'image/png', href: '/favicon.png' }] },
    pageTransition: { name: 'page', mode: 'out-in' }
  },
  // Developers: `npm run dev` on port 3010; server/api/[...path].ts forwards /api to the backend.
  // Players: `npm run generate` builds a static page that the backend serves itself.
  devServer: { port: 3010, host: '127.0.0.1' }
})
