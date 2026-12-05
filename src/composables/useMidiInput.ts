import { onUnmounted, ref, type Ref } from 'vue'
import { isMidiSupported, parseMidiMessage } from '@/lib/midi'
import type { NoteName } from '@/lib/notes'

export type MidiStatus = 'idle' | 'connected' | 'no-devices' | 'denied' | 'unsupported'

export interface UseMidiInputReturn {
  supported: boolean
  status: Ref<MidiStatus>
  deviceNames: Ref<string[]>
  connect: () => Promise<void>
  disconnect: () => void
}

/** Escuta todos os teclados MIDI conectados (com hot-plug) e repassa note-on/note-off. */
export function useMidiInput(handlers: { onNoteOn(note: NoteName): void; onNoteOff(note: NoteName): void }): UseMidiInputReturn {
  const supported = isMidiSupported()
  const status = ref<MidiStatus>(supported ? 'idle' : 'unsupported')
  const deviceNames = ref<string[]>([])
  let access: MIDIAccess | null = null

  function onMessage(e: MIDIMessageEvent) {
    if (!e.data) return
    const ev = parseMidiMessage(e.data)
    if (!ev) return
    if (ev.type === 'on') handlers.onNoteOn(ev.note)
    else handlers.onNoteOff(ev.note)
  }

  function bindInputs() {
    if (!access) return
    const names: string[] = []
    access.inputs.forEach(input => {
      input.onmidimessage = onMessage
      names.push(input.name ?? 'Teclado MIDI')
    })
    deviceNames.value = names
    status.value = names.length ? 'connected' : 'no-devices'
  }

  async function connect() {
    if (!supported) return
    try {
      access = await navigator.requestMIDIAccess({ sysex: false })
      access.onstatechange = bindInputs
      bindInputs()
    } catch {
      status.value = 'denied'
    }
  }

  function disconnect() {
    if (!access) return
    access.inputs.forEach(input => { input.onmidimessage = null })
    access.onstatechange = null
    access = null
    deviceNames.value = []
    if (supported) status.value = 'idle'
  }

  onUnmounted(disconnect)

  return { supported, status, deviceNames, connect, disconnect }
}
