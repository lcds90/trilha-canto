import { ref } from 'vue'

/** Pedido para abrir a Curadoria de canais de fora do cabeçalho (ex.: estado vazio das Sugestões). */
const requested = ref(0)

export function useCuratorRequest() {
  return {
    requested,
    openCurator: () => { requested.value++ },
  }
}
