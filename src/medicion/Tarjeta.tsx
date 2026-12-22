import { celdasBlancas, LINEA_CONTROL_MM, ORIGENES, TARJETA } from './marcador'

const { ancho, alto, ventana: v, marca } = TARJETA
const largoRaya = (mm: number) => (mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2.2 : 1.3)
const TINTA = '#111111'

/** La tarjeta de medición, dibujada en milímetros reales. */
export function Tarjeta({ y = 0 }: { y?: number }) {
  const c = marca / 6
  return (
    <g transform={`translate(0 ${y})`} fontFamily="Inter, Arial, sans-serif" fill={TINTA}>
      <rect width={ancho} height={alto} fill="#ffffff" stroke="#999999" strokeWidth={0.15} strokeDasharray="1.5 1" />
      {ORIGENES.map((o, id) => (
        <g key={id} transform={`translate(${o.x} ${o.y})`}>
          <rect width={marca} height={marca} />
          {celdasBlancas(id).map((b) => (
            // Un pelo más grandes, para que no queden rayas negras entre celdas vecinas al imprimir.
            <rect key={`${b.x}-${b.y}`} x={b.x * c - 0.02} y={b.y * c - 0.02} width={c + 0.04} height={c + 0.04} fill="#ffffff" />
          ))}
        </g>
      ))}
      <rect x={v.x} y={v.y} width={v.ancho} height={v.alto} fill="#ffffff" stroke="#999999" strokeWidth={0.15} strokeDasharray="1.5 1" />
      <g stroke={TINTA} strokeWidth={0.15}>
        {Array.from({ length: v.ancho + 1 }, (_, i) => (
          <line key={i} x1={v.x + i} x2={v.x + i} y1={v.y} y2={v.y - largoRaya(i)} />
        ))}
        {Array.from({ length: v.alto + 1 }, (_, i) => (
          <line key={i} x1={v.x} x2={v.x - largoRaya(i)} y1={v.y + i} y2={v.y + i} />
        ))}
      </g>
      {Array.from({ length: v.ancho / 10 - 1 }, (_, i) => (
        <text key={i} x={v.x + (i + 1) * 10} y={v.y - 3.8} fontSize={2.6} textAnchor="middle">{(i + 1) * 10}</text>
      ))}
      <text x={ancho / 2} y={v.y + v.alto / 2 - 1} fontSize={3.4} textAnchor="middle" fill="#777777">Recorta esta ventana</text>
      <text x={ancho / 2} y={v.y + v.alto / 2 + 4} fontSize={2.8} textAnchor="middle" fill="#777777">La sutura se ve a través de ella</text>
      <text x={ancho / 2} y={v.y + v.alto + 7} fontSize={3.6} fontWeight={600} textAnchor="middle">SUTURAVIS · tarjeta de medición</text>
      <text x={ancho / 2} y={v.y + v.alto + 11.5} fontSize={2.5} textAnchor="middle">Apóyala plana, a la altura de la piel. No tapes las marcas.</text>
    </g>
  )
}

export const HOJA = { ancho: 130, alto: 208 }

/** Hoja con dos tarjetas y la línea de control. Entra en papel carta y en A4. */
export function HojaTarjetas({ className }: { className?: string }) {
  const x0 = (HOJA.ancho - LINEA_CONTROL_MM) / 2
  const y = 6
  return (
    <svg className={className} viewBox={`0 0 ${HOJA.ancho} ${HOJA.alto}`} width={`${HOJA.ancho}mm`} height={`${HOJA.alto}mm`} role="img" aria-label="Hoja con dos tarjetas de medición y una línea de 100 milímetros">
      <rect width={HOJA.ancho} height={HOJA.alto} fill="#ffffff" />
      <g stroke={TINTA} strokeWidth={0.25}>
        <line x1={x0} x2={x0 + LINEA_CONTROL_MM} y1={y} y2={y} />
        <line x1={x0} x2={x0} y1={y - 3} y2={y + 3} />
        <line x1={x0 + LINEA_CONTROL_MM} x2={x0 + LINEA_CONTROL_MM} y1={y - 3} y2={y + 3} />
      </g>
      <text x={HOJA.ancho / 2} y={y + 6.6} fontSize={3} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fill={TINTA}>
        Mide esta línea con tu regla: tiene que dar 100 mm. Imprime en tamaño real (100 %).
      </text>
      <g transform="translate(5 16)">
        <Tarjeta />
        <Tarjeta y={99} />
      </g>
    </svg>
  )
}
