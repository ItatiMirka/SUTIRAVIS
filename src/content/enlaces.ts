import { ParametrosAguja } from './schema'

// Una aguja se puede compartir como enlace: /agujas?forma=1/2&largo=31&...

export function enlaceAguja(p: ParametrosAguja, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({
    forma: p.forma,
    largo: String(p.largoMm),
    diametro: String(p.diametroMm),
    punta: p.punta,
    cuerpo: p.cuerpo,
    union: p.union,
    ...extra,
  })
  return `/agujas?${q.toString()}`
}

/** Lee una aguja de la dirección; null si falta algún dato o no es válido. */
export function agujaDeEnlace(q: URLSearchParams): ParametrosAguja | null {
  if (!q.has('forma')) return null
  const r = ParametrosAguja.safeParse({
    forma: q.get('forma'),
    largoMm: Number(q.get('largo')),
    diametroMm: Number(q.get('diametro')),
    punta: q.get('punta'),
    cuerpo: q.get('cuerpo') ?? undefined,
    union: q.get('union') ?? undefined,
  })
  return r.success ? r.data : null
}
