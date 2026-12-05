/** Compara versões semver simples (x.y.z). Negativo se a < b. Ignora metadados de build (+hash). */
export function compareVersions(a: string, b: string): number {
  a = a.split('+')[0] ?? ''
  b = b.split('+')[0] ?? ''
  const pa = a.split('.').map(n => parseInt(n, 10) || 0)
  const pb = b.split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}
