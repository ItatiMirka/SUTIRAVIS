import { z } from 'zod'

/** Fracción de círculo que describe la curvatura de la aguja. */
export const FRACCIONES = ['1/4', '3/8', '1/2', '5/8'] as const
export const Fraccion = z.enum(FRACCIONES)
export type Fraccion = z.infer<typeof Fraccion>

/** Tipos de punta que el generador sabe dibujar. */
export const PUNTAS = [
  'conica',
  'cortante_reversa',
  'cortante_convencional',
  'conica_cortante',
  'roma',
] as const
export const Punta = z.enum(PUNTAS)
export type Punta = z.infer<typeof Punta>

export const NOMBRE_PUNTA: Record<Punta, string> = {
  conica: 'Cónica (redonda)',
  cortante_reversa: 'Cortante reversa',
  cortante_convencional: 'Cortante convencional',
  conica_cortante: 'Cónica-cortante (taper-cut)',
  roma: 'Roma',
}

/** Medidas con las que el generador construye la aguja en 3D. */
export const ParametrosAguja = z.object({
  fraccion: Fraccion,
  /** Distancia en línea recta entre el extremo y la punta, en mm. */
  cuerdaMm: z.number().min(3).max(80),
  /** Diámetro del alambre, en mm. */
  diametroMm: z.number().min(0.05).max(2),
  punta: Punta,
})
export type ParametrosAguja = z.infer<typeof ParametrosAguja>

/** Datos de revisión clínica: nada se publica como revisado sin firma. */
export const Revision = z.object({
  estado: z.enum(['borrador', 'revisado']),
  revisadoPor: z.string().nullable(),
  fecha: z.iso.date().nullable(),
}).refine(
  (r) => r.estado === 'borrador' || (r.revisadoPor !== null && r.fecha !== null),
  { message: 'Una ficha revisada necesita nombre de quien revisa y fecha.' },
)

export const Fuente = z.object({
  titulo: z.string().min(1),
  url: z.url().optional(),
})

export const FichaAguja = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  resumen: z.string().min(1),
  parametros: ParametrosAguja,
  revision: Revision,
  fuentes: z.array(Fuente),
})
export type FichaAguja = z.infer<typeof FichaAguja>
