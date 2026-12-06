import { onUnmounted, ref, watch } from 'vue'
import { resolveDeviceId, toMicOptions, type MicOption } from '@/lib/micDevice'

const STORAGE_KEY = 'mic-device-id'

/**
 * Lista os microfones e guarda a escolha neste aparelho (IDs mudam entre aparelhos,
 * por isso não sincroniza no Firestore). Antes da permissão a lista vem vazia:
 * chame `refresh()` depois que a escuta começar para ver os nomes reais.
 */
export function useMicDevices() {
  const options = ref<MicOption[]>([])
  const selectedId = ref<string | null>(localStorage.getItem(STORAGE_KEY))

  watch(selectedId, id => {
    if (id) localStorage.setItem(STORAGE_KEY, id)
    else localStorage.removeItem(STORAGE_KEY)
  })

  async function refresh(): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) return
    options.value = toMicOptions(await navigator.mediaDevices.enumerateDevices())
    // Só descarta a escolha quando a lista já é confiável (com permissão há IDs)
    if (options.value.length) selectedId.value = resolveDeviceId(selectedId.value, options.value)
  }

  const onChange = () => { void refresh() }
  navigator.mediaDevices?.addEventListener?.('devicechange', onChange)
  onUnmounted(() => navigator.mediaDevices?.removeEventListener?.('devicechange', onChange))
  void refresh()

  return { options, selectedId, refresh }
}
