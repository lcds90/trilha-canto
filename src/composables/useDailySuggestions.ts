import { ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useRoutineStore } from '@/stores/routine'
import { watchChannels, watchSettings, type Channel } from '@/lib/ytCuration'
import { ensureDaily, watchDaily, type DailyView } from '@/lib/ytDaily'
import { existingVideoIds } from '@/lib/playlistImport'
import { useVideoLibrary } from '@/composables/useVideoLibrary'

/**
 * Sugestões diárias (singleton de módulo): observa `ytDaily` e, uma vez por sessão,
 * tenta gerar as de hoje se ninguém gerou ainda (custo de cota só para o primeiro cliente do dia).
 */

const daily = ref<DailyView | null>(null)
let started = false

export function useDailySuggestions() {
  if (!started) {
    started = true
    const auth = useAuthStore()
    const routine = useRoutineStore()
    const library = useVideoLibrary()
    let stops: (() => void)[] = []
    watch(() => auth.user?.uid, uid => {
      stops.forEach(s => s())
      stops = []
      daily.value = null
      if (!uid) return
      stops.push(watchDaily(d => (daily.value = d)))
      // Curadoria ou quantidade por etapa mudou: tenta (re)gerar as de hoje
      let tried = ''
      let channels: Channel[] | null = null
      let perStage: number | null = null
      const maybeBuild = () => {
        if (!channels || perStage === null || !library.ready.value) return
        const sig = `n${perStage}|` + channels.filter(c => c.active).map(c => `${c.channelId}:${c.sections.join('+')}`).join(',')
        if (!channels.some(c => c.active) || sig === tried) return
        tried = sig
        ensureDaily(routine.nodes.map(n => ({ id: n.id, title: n.title })), channels, false, {
          lib: library.lib.value, inRoutine: existingVideoIds(routine.nodes),
        }).catch(() => {})
      }
      stops.push(watchChannels(l => { channels = l; maybeBuild() }))
      stops.push(watchSettings(s => { perStage = s.perStage; maybeBuild() }))
      // Espera a primeira sincronização da biblioteca para filtrar pelo histórico
      stops.push(watch(library.ready, r => { if (r) maybeBuild() }))
    }, { immediate: true })
  }
  return { daily }
}
