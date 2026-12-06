/** Lógica pura de escolha do microfone (sem acesso ao navegador). */

export interface MicOption { id: string; label: string }

/** Aliases do Chrome que duplicam um dispositivo real. */
const ALIASES = new Set(['default', 'communications'])

/** Entradas de áudio reais; antes da permissão o rótulo vem vazio → "Microfone N". */
export function toMicOptions(devices: MediaDeviceInfo[]): MicOption[] {
  return devices
    .filter(d => d.kind === 'audioinput' && !!d.deviceId && !ALIASES.has(d.deviceId))
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Microfone ${i + 1}` }))
}

/** Mic salvo se ainda está conectado; senão `null` (padrão do sistema). */
export function resolveDeviceId(saved: string | null, options: MicOption[]): string | null {
  return saved && options.some(o => o.id === saved) ? saved : null
}
