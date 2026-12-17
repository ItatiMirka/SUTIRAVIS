import { z } from 'zod'

/** Forma de la aguja vista de costado. */
export const FORMAS = ['recta', 'esqui', '1/4', '3/8', '1/2', '5/8', 'compuesta'] as const
export const Forma = z.enum(FORMAS)
export type Forma = z.infer<typeof Forma>

export const NOMBRE_FORMA: Record<Forma, string> = {
  recta: 'Recta',
  esqui: 'Semicurva (esquí)',
  '1/4': '1/4 de círculo',
  '3/8': '3/8 de círculo',
  '1/2': '1/2 círculo',
  '5/8': '5/8 de círculo',
  compuesta: 'Curva compuesta',
}

/** Tipos de punta que el generador sabe dibujar. */
export const PUNTAS = [
  'conica',
  'roma',
  'cortante_convencional',
  'cortante_reversa',
  'conica_cortante',
  'espatulada',
  'diamante',
] as const
export const Punta = z.enum(PUNTAS)
export type Punta = z.infer<typeof Punta>

export const NOMBRE_PUNTA: Record<Punta, string> = {
  conica: 'Cónica (redonda)',
  roma: 'Roma',
  cortante_convencional: 'Cortante convencional',
  cortante_reversa: 'Cortante reversa',
  conica_cortante: 'Cónica-cortante (taper-cut)',
  espatulada: 'Espatulada (corte lateral)',
  diamante: 'Diamante',
}

/** Sección transversal del cuerpo, entre el extremo de unión y la punta. */
export const CUERPOS = ['redondo', 'aplanado', 'triangular'] as const
export const Cuerpo = z.enum(CUERPOS)
export type Cuerpo = z.infer<typeof Cuerpo>

export const NOMBRE_CUERPO: Record<Cuerpo, string> = {
  redondo: 'Redondo',
  aplanado: 'Aplanado',
  triangular: 'Triangular',
}

/** Cómo se une el hilo a la aguja. */
export const UNIONES = ['engarzada', 'liberacion_controlada', 'ojo_cerrado', 'ojo_frances'] as const
export const Union = z.enum(UNIONES)
export type Union = z.infer<typeof Union>

export const NOMBRE_UNION: Record<Union, string> = {
  engarzada: 'Engarzada (atraumática)',
  liberacion_controlada: 'Liberación controlada',
  ojo_cerrado: 'Ojo cerrado',
  ojo_frances: 'Ojo francés (de resorte)',
}

/** Medidas con las que el generador construye la aguja en 3D. */
export const ParametrosAguja = z.object({
  forma: Forma,
  /** Largo de la aguja medido sobre la curva, como lo indica el envase, en mm. */
  largoMm: z.number().min(3).max(90),
  /** Diámetro del alambre, en mm. */
  diametroMm: z.number().min(0.05).max(2),
  punta: Punta,
  cuerpo: Cuerpo.default('redondo'),
  union: Union.default('engarzada'),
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

/** Fuente bibliográfica. Las fichas la citan por su id. */
export const Fuente = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  autoria: z.string().min(1),
  /** Qué tipo de fuente es, para que el lector sepa cuánto pesa. */
  tipo: z.enum(['asociacion', 'revision', 'libro', 'norma', 'fabricante']),
  fecha: z.string().min(4),
  url: z.url(),
})
export type Fuente = z.infer<typeof Fuente>

export const NOMBRE_TIPO_FUENTE: Record<Fuente['tipo'], string> = {
  asociacion: 'Colegio o asociación profesional',
  revision: 'Revisión científica',
  libro: 'Libro de texto',
  norma: 'Norma técnica',
  fabricante: 'Catálogo de fabricante',
}

export const CATEGORIAS = ['forma', 'punta', 'cuerpo', 'union'] as const
export type Categoria = (typeof CATEGORIAS)[number]
export const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  forma: 'Forma (curvatura)',
  punta: 'Punta',
  cuerpo: 'Cuerpo',
  union: 'Unión con el hilo',
}

export const FichaAguja = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  categoria: z.enum(CATEGORIAS),
  nombre: z.string().min(1),
  resumen: z.string().min(1),
  /** Para qué se usa, en frases cortas. */
  usos: z.array(z.string().min(1)),
  /** Ventajas, desventajas y cuidados, en frases cortas. */
  notas: z.array(z.string().min(1)),
  /** La aguja que se muestra en 3D para ilustrar esta ficha. */
  parametros: ParametrosAguja,
  revision: Revision,
  /** Ids de fuentes.json. */
  fuentes: z.array(z.string()).min(1),
})
export type FichaAguja = z.infer<typeof FichaAguja>

/** Una marca numerada sobre la foto de un envase. */
export const MarcaEnvase = z.object({
  /** Posición en porcentaje del ancho y del alto de la foto. */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  campo: z.string().min(1),
  /** Lo que dice el envase en ese lugar. */
  texto: z.string().min(1),
  explicacion: z.string().min(1),
})
export type MarcaEnvase = z.infer<typeof MarcaEnvase>

export const Envase = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  resumen: z.string().min(1),
  imagen: z.object({
    /** Nombre del archivo en Wikimedia Commons. */
    archivo: z.string().min(1),
    ancho: z.number().int().positive(),
    alto: z.number().int().positive(),
    autoria: z.string().min(1),
    licencia: z.string().min(1),
    licenciaUrl: z.url().nullable(),
    paginaUrl: z.url(),
  }),
  marcas: z.array(MarcaEnvase).min(1),
  /** La aguja que se lee en el envase, para verla en 3D. */
  aguja: ParametrosAguja.nullable(),
  revision: Revision,
})
export type Envase = z.infer<typeof Envase>
