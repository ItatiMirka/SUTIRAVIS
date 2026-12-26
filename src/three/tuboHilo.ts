import { BufferAttribute, BufferGeometry, Color, MeshPhongMaterial, Vector2, Vector3 } from 'three'
import { texturaTrenza } from './texturas'

export const N_HILO = 900
const LADOS = 10
/** El hilo se dibuja más grueso que uno 4-0 real para que se vea. */
const RADIO_HILO = 0.16
const COLOR_HILO = new Color('#3563de')
const COLOR_RESALTE = new Color('#f59e0b')

/** Tubo vacío: después se escribe con escribirTubo. */
export function geometriaTubo(): BufferGeometry {
  const g = new BufferGeometry()
  const nv = N_HILO * (LADOS + 1)
  g.setAttribute('position', new BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(nv * 2), 2))
  const idx: number[] = []
  for (let i = 0; i < N_HILO - 1; i++) {
    for (let j = 0; j < LADOS; j++) {
      const a = i * (LADOS + 1) + j
      const b = a + LADOS + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  g.setIndex(idx)
  return g
}

const tmp = { t: new Vector3(), n: new Vector3(), b: new Vector3(), q: new Vector3() }

/** Escribe un tubo que sigue los N_HILO puntos de `pts` (marcos por transporte paralelo). */
export function escribirTubo(g: BufferGeometry, pts: Float32Array, marcas: Uint8Array, radio = RADIO_HILO, color = COLOR_HILO) {
  const pos = g.getAttribute('position') as BufferAttribute
  const nor = g.getAttribute('normal') as BufferAttribute
  const col = g.getAttribute('color') as BufferAttribute
  const P = pos.array as Float32Array
  const Nn = nor.array as Float32Array
  const C = col.array as Float32Array
  const uv = g.getAttribute('uv') as BufferAttribute
  const U = uv.array as Float32Array
  let largo = 0
  const { t, n, b, q } = tmp
  t.set(pts[3] - pts[0], pts[4] - pts[1], pts[5] - pts[2]).normalize()
  n.set(0, 1, 0)
  if (Math.abs(t.dot(n)) > 0.9) n.set(1, 0, 0)
  for (let i = 0; i < N_HILO; i++) {
    const i0 = Math.max(0, i - 1)
    const i1 = Math.min(N_HILO - 1, i + 1)
    q.set(pts[i1 * 3] - pts[i0 * 3], pts[i1 * 3 + 1] - pts[i0 * 3 + 1], pts[i1 * 3 + 2] - pts[i0 * 3 + 2])
    if (q.lengthSq() > 1e-12) t.copy(q.normalize())
    n.sub(q.copy(t).multiplyScalar(n.dot(t)))
    if (n.lengthSq() < 1e-10) n.set(t.y, -t.x, 0.3)
    n.normalize()
    b.crossVectors(t, n)
    if (i > 0) largo += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1])
    // Las puntas van cerradas.
    const grosor = i === 0 || i === N_HILO - 1 ? 0 : radio
    const c = marcas[i] ? COLOR_RESALTE : color
    for (let j = 0; j <= LADOS; j++) {
      const a = (j / LADOS) * Math.PI * 2
      const cx = Math.cos(a)
      const sx = Math.sin(a)
      const k = (i * (LADOS + 1) + j) * 3
      const nx = n.x * cx + b.x * sx
      const ny = n.y * cx + b.y * sx
      const nz = n.z * cx + b.z * sx
      P[k] = pts[i * 3] + nx * grosor
      P[k + 1] = pts[i * 3 + 1] + ny * grosor
      P[k + 2] = pts[i * 3 + 2] + nz * grosor
      U[(k / 3) * 2] = j / LADOS
      U[(k / 3) * 2 + 1] = largo / (radio * 5)
      Nn[k] = nx
      Nn[k + 1] = ny
      Nn[k + 2] = nz
      C[k] = c.r
      C[k + 1] = c.g
      C[k + 2] = c.b
    }
  }
  pos.needsUpdate = true
  nor.needsUpdate = true
  col.needsUpdate = true
  uv.needsUpdate = true
  g.computeBoundingSphere()
}

/** El hilo trenzado, con las hebras a la vista. */
export function materialHilo(): MeshPhongMaterial {
  const t = texturaTrenza()
  return new MeshPhongMaterial({ vertexColors: true, map: t.color, normalMap: t.relieve, normalScale: new Vector2(0.8, 0.8), shininess: 45, specular: '#556' })
}

export function soltarHilo(m: MeshPhongMaterial) {
  m.map?.dispose()
  m.normalMap?.dispose()
  m.dispose()
}
