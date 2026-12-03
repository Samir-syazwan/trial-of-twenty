// A short fight played over the whole app when you enter or leave the arena.
const scene = ref(null)
let pid = 0

function gate(kind, name = '') {
  scene.value = { kind, name, id: ++pid }
}

function closeGate() {
  scene.value = null
}

export function useGate() {
  return { scene, gate, closeGate }
}
