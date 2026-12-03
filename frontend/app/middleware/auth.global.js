const OPEN = ['/login', '/register', '/forgot', '/reset']

export default defineNuxtRouteMiddleware((to) => {
  const { token } = useAuth()
  if (!token.value && !OPEN.includes(to.path)) return navigateTo('/login')
  if (token.value && (to.path === '/login' || to.path === '/register')) return navigateTo('/')
})
