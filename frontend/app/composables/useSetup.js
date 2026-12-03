// First-run settings: the OpenAI key (required) and optional email for password reset.
const status = ref(null)
const open = ref(false)

async function loadSetup() {
  try {
    status.value = await $fetch('/api/setup/status')
    if (!status.value.configured) open.value = true
  } catch {
    status.value = null
  }
  return status.value
}

function openSetup() { open.value = true }
function closeSetup() { if (status.value?.configured) open.value = false }

export function useSetup() {
  return { status, open, loadSetup, openSetup, closeSetup }
}
