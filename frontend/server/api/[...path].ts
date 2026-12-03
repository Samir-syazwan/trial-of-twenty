// Development only: forwards /api/* from the Nuxt dev server (port 3010) to the
// Python backend (port 8401). Only the game's own endpoints are forwarded.
// The installed game does not use this: the backend serves the built page itself.
const ALLOWED = ['setup/', 'auth/', 'me', 'me/', 'games', 'games/', 'leaderboard']

export default defineEventHandler((event) => {
  const path = (getRouterParam(event, 'path') || '').replace(/^\/+/, '')
  if (path.includes('..') || !ALLOWED.some((prefix) => path === prefix.replace(/\/$/, '') || path.startsWith(prefix))) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const target = (process.env.API_URL || 'http://127.0.0.1:8401').replace(/\/$/, '')
  const query = getRequestURL(event).search
  return proxyRequest(event, `${target}/api/${path}${query}`)
})
