import { Html, Line } from '@react-three/drei'
import { Vector3 } from 'three'
import type { Marca } from '../nudos/motor'

function Etiqueta({ en, texto, color = '#0f3d3e' }: { en: Vector3; texto: string; color?: string }) {
  return (
    <Html position={en} center zIndexRange={[20, 0]}>
      <span
        data-etiqueta
        className="pointer-events-none rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow select-none"
        style={{ background: color }}
      >
        {texto}
      </span>
    </Html>
  )
}

export default function DibujoMarca({ m }: { m: Marca }) {
  switch (m.tipo) {
    case 'regla': {
      const perp = new Vector3(0.8, 0, 0)
      const pts = [m.a.clone().add(perp), m.a.clone().sub(perp), m.a, m.b, m.b.clone().add(perp), m.b.clone().sub(perp)]
      const medio = m.a.clone().lerp(m.b, 0.5).add(new Vector3(-2.5, 1.4, 0))
      return (
        <group>
          <Line points={pts} color="#0e7490" lineWidth={2.5} depthTest={false} />
          <Etiqueta en={medio} texto={m.texto} color="#0e7490" />
        </group>
      )
    }
    case 'angulo': {
      const r = 3.2
      const a = m.a.clone().normalize()
      const b = m.b.clone().normalize()
      const ang = a.angleTo(b)
      const eje = a.clone().cross(b).normalize()
      const pts: Vector3[] = []
      for (let i = 0; i <= 20; i++) pts.push(m.vertice.clone().addScaledVector(a.clone().applyAxisAngle(eje, (ang * i) / 20), r))
      const medio = m.vertice.clone().addScaledVector(a.clone().applyAxisAngle(eje, ang / 2), r + 2.4)
      return (
        <group>
          <Line points={[m.vertice.clone().addScaledVector(a, r + 1.5), m.vertice, m.vertice.clone().addScaledVector(b, r + 1.5)]} color="#be123c" lineWidth={2} depthTest={false} />
          <Line points={pts} color="#be123c" lineWidth={2.5} depthTest={false} />
          <Etiqueta en={medio} texto={m.texto} color="#be123c" />
        </group>
      )
    }
    case 'giro': {
      const e = m.eje.clone().normalize()
      const u = new Vector3(0, 1, 0).sub(e.clone().multiplyScalar(e.y)).normalize()
      const pts: Vector3[] = []
      const total = Math.PI * 1.6
      for (let i = 0; i <= 32; i++) pts.push(m.centro.clone().addScaledVector(u.clone().applyAxisAngle(e, (m.sentido * total * i) / 32), m.radio))
      const fin = pts[pts.length - 1]
      const tang = fin.clone().sub(pts[pts.length - 2]).normalize()
      const lado = tang.clone().cross(e).normalize()
      const punta = [fin.clone().addScaledVector(tang, -1.4).addScaledVector(lado, 0.9), fin.clone().addScaledVector(tang, 0.6), fin.clone().addScaledVector(tang, -1.4).addScaledVector(lado, -0.9)]
      return (
        <group>
          <Line points={pts} color={m.color} lineWidth={3} depthTest={false} />
          <Line points={punta} color={m.color} lineWidth={3} depthTest={false} />
          <Etiqueta en={m.centro.clone().add(new Vector3(0, m.radio + 2.5, 0))} texto={m.texto} color={m.color} />
        </group>
      )
    }
    case 'nota':
      return <Etiqueta en={m.en} texto={m.texto} />
  }
}
