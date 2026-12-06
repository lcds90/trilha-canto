import { describe, expect, it } from 'vitest'
import { resolveDeviceId, toMicOptions } from './micDevice'

const dev = (kind: string, deviceId: string, label = '') => ({ kind, deviceId, label, groupId: '' }) as MediaDeviceInfo

describe('toMicOptions', () => {
  it('mantém só entradas de áudio e nomeia as sem rótulo', () => {
    const out = toMicOptions([dev('videoinput', 'v'), dev('audioinput', 'a'), dev('audiooutput', 'o'), dev('audioinput', 'b')])
    expect(out).toEqual([{ id: 'a', label: 'Microfone 1' }, { id: 'b', label: 'Microfone 2' }])
  })
  it('usa o rótulo real e ignora os aliases default/communications', () => {
    const out = toMicOptions([dev('audioinput', 'default', 'Padrão - USB'), dev('audioinput', 'communications', 'X'), dev('audioinput', 'u', 'USB Mic')])
    expect(out).toEqual([{ id: 'u', label: 'USB Mic' }])
  })
})

it('descarta entradas sem deviceId (antes da permissão)', () => {
  expect(toMicOptions([dev('audioinput', ''), dev('audioinput', '')])).toEqual([])
})

describe('resolveDeviceId', () => {
  const opts = [{ id: 'abc', label: 'A' }]
  it('mantém o salvo se ainda existe', () => expect(resolveDeviceId('abc', opts)).toBe('abc'))
  it('volta ao padrão se sumiu', () => expect(resolveDeviceId('sumiu', opts)).toBeNull())
  it('padrão quando nada salvo', () => expect(resolveDeviceId(null, opts)).toBeNull())
})
