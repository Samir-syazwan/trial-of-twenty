const toasts = ref([])
let nextId = 0

function dismiss(id) {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}

function toast(text, type = 'info', ms = 3200) {
  const id = ++nextId
  toasts.value.push({ id, text, type })
  setTimeout(() => dismiss(id), ms)
}

export function useToast() {
  return { toasts, toast, dismiss }
}
