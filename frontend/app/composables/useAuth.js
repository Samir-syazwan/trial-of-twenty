const token = ref(import.meta.client ? localStorage.getItem('token') || '' : '')
const user = ref(null)

function setToken(value) {
  token.value = value
  if (value) localStorage.setItem('token', value)
  else localStorage.removeItem('token')
}

async function api(path, options = {}) {
  const headers = token.value ? { Authorization: `Bearer ${token.value}` } : {}
  try {
    return await $fetch(`/api${path}`, { ...options, headers })
  } catch (e) {
    if (e.status === 424 && e.data?.code === 'key') useSetup().openSetup()
    if (e.status === 401 && token.value) {
      setToken('')
      user.value = null
      navigateTo('/login')
    }
    throw new Error(e.data?.detail || 'Could not reach the server. Is the game still running?')
  }
}

async function loadUser() {
  user.value = await api('/me')
}

function signIn(result) {
  setToken(result.token)
  user.value = result.user
}

async function logout() {
  useGate().gate('leave', user.value?.username || '')
  try {
    await api('/auth/logout', { method: 'POST' })
  } catch {}
  setToken('')
  user.value = null
  await navigateTo('/login')
}

export function useAuth() {
  return { token, user, api, loadUser, signIn, logout }
}
