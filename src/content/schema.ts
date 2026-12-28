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
  tipo: z.enum(['asociacion', 'guia', 'revision', 'libro', 'norma', 'docencia', 'fabricante']),
  fecha: z.string().min(4),
  url: z.url(),
})
export type Fuente = z.infer<typeof Fuente>

export const NOMBRE_TIPO_FUENTE: Record<Fuente['tipo'], string> = {
  asociacion: 'Colegio o asociación profesional',
  guia: 'Guía de práctica clínica',
  revision: 'Artículo o revisión científica',
  libro: 'Libro de texto',
  norma: 'Norma técnica',
  docencia: 'Material docente (universidad o plataforma educativa)',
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

/** Una foto con licencia libre de Wikimedia Commons, con su atribución. */
export const ImagenCommons = z.object({
  /** Nombre del archivo en Wikimedia Commons. */
  archivo: z.string().min(1),
  ancho: z.number().int().positive(),
  alto: z.number().int().positive(),
  autoria: z.string().min(1),
  licencia: z.string().min(1),
  licenciaUrl: z.url().nullable(),
  paginaUrl: z.url(),
})
export type ImagenCommons = z.infer<typeof ImagenCommons>

export const Envase = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  resumen: z.string().min(1),
  imagen: ImagenCommons,
  marcas: z.array(MarcaEnvase).min(1),
  /** La aguja que se lee en el envase, para verla en 3D. */
  aguja: ParametrosAguja.nullable(),
  revision: Revision,
})
export type Envase = z.infer<typeof Envase>

// ─── Módulo 2: hilos ────────────────────────────────────────────────────────

export const ESTRUCTURAS = ['monofilamento', 'trenzado', 'torcido'] as const
export const Estructura = z.enum(ESTRUCTURAS)
export type Estructura = z.infer<typeof Estructura>

export const NOMBRE_ESTRUCTURA: Record<Estructura, string> = {
  monofilamento: 'Monofilamento',
  trenzado: 'Multifilamento trenzado',
  torcido: 'Torcido (hebras de colágeno)',
}

/** Escala cualitativa, tal como la describen las fuentes. */
export const Nivel = z.enum(['minima', 'baja', 'media', 'alta'])
export type Nivel = z.infer<typeof Nivel>
export const NOMBRE_NIVEL: Record<Nivel, string> = { minima: 'Mínima', baja: 'Baja', media: 'Media', alta: 'Alta' }

/** Un intervalo de días; un solo valor se escribe con min = max. */
export const Dias = z
  .object({ min: z.number().positive(), max: z.number().positive() })
  .refine((d) => d.min <= d.max, { message: 'min debe ser menor o igual que max' })
export type Dias = z.infer<typeof Dias>

export const FichaHilo = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    nombre: z.string().min(1),
    /** Marcas de ejemplo, para reconocerlo en el envase. */
    marcas: z.array(z.string()),
    resumen: z.string().min(1),
    composicion: z.string().min(1),
    origen: z.enum(['natural', 'sintetico']),
    absorbible: z.boolean(),
    estructura: Estructura,
    /** Color habitual del hilo, para el 3D. */
    color: z.object({ nombre: z.string().min(1), hex: z.string().regex(/^#[0-9a-f]{6}$/) }),
    /** Cómo desaparece del tejido (o qué le pasa si no se absorbe). */
    degradacion: z.enum(['proteolisis', 'hidrolisis', 'encapsulacion']),
    /** Días hasta perder la mitad de la resistencia; null si se expresa en años. */
    mitadFuerzaDias: Dias.nullable(),
    /** Días hasta perder toda la resistencia (absorbibles). */
    sinFuerzaDias: Dias.nullable(),
    /** Días hasta que la masa se absorbe por completo (absorbibles). */
    absorcionDias: Dias.nullable(),
    /** Texto de resistencia cuando no cabe en días, p. ej. «más de 10 años». */
    resistenciaTexto: z.string().nullable(),
    reaccionTisular: Nivel,
    seguridadNudo: Nivel.nullable(),
    memoria: Nivel.nullable(),
    manejo: z.string().min(1),
    usos: z.array(z.string().min(1)).min(1),
    notas: z.array(z.string().min(1)),
    revision: Revision,
    fuentes: z.array(z.string()).min(1),
  })
  .refine((h) => h.absorbible === (h.absorcionDias !== null), {
    message: 'Un hilo absorbible necesita tiempo de absorción, y uno no absorbible no lo tiene.',
  })
  .refine((h) => h.mitadFuerzaDias !== null || h.resistenciaTexto !== null, {
    message: 'Falta la resistencia: en días o en texto.',
  })
export type FichaHilo = z.infer<typeof FichaHilo>

// ─── Módulo 3: evaluador ────────────────────────────────────────────────────

export const CAPAS = ['piel', 'dermis_profunda', 'galea', 'aponeurosis', 'musculo', 'mucosa'] as const
export const Capa = z.enum(CAPAS)
export type Capa = z.infer<typeof Capa>
export const NOMBRE_CAPA: Record<Capa, string> = {
  piel: 'Piel',
  dermis_profunda: 'Dermis profunda (plano subcutáneo)',
  galea: 'Galea aponeurótica',
  aponeurosis: 'Aponeurosis (fascia)',
  musculo: 'Músculo',
  mucosa: 'Mucosa',
}

export const ESTADOS = ['limpia', 'contaminada'] as const
export const EstadoHerida = z.enum(ESTADOS)
export type EstadoHerida = z.infer<typeof EstadoHerida>
export const NOMBRE_ESTADO: Record<EstadoHerida, string> = {
  limpia: 'Limpia',
  contaminada: 'Contaminada o con alto riesgo de infección',
}

export const TENSIONES = ['baja', 'alta'] as const
export const Tension = z.enum(TENSIONES)
export type Tension = z.infer<typeof Tension>
export const NOMBRE_TENSION: Record<Tension, string> = {
  baja: 'Sin tensión importante',
  alta: 'Con tensión (bordes que se separan, zona de movimiento)',
}

export const Region = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  grupo: z.string().min(1),
})
export type Region = z.infer<typeof Region>

/** Una opción de sutura que devuelve el evaluador. */
export const OpcionSutura = z.object({
  hilo: z.string(),
  calibres: z.array(z.string().regex(/^(\d-0|\d)$/)).min(1),
  tecnica: z.string().min(1),
  aguja: ParametrosAguja,
  /** Ficha de aguja (módulo 1) que explica esta aguja. */
  fichaAguja: z.string(),
  motivo: z.string().min(1),
})
export type OpcionSutura = z.infer<typeof OpcionSutura>

/** Un material que no conviene en este plano, con el porqué. */
export const Evitar = z.object({
  hilo: z.string(),
  motivo: z.string().min(1),
})

export const Escenario = z.object({
  region: z.string(),
  capa: Capa,
  opciones: z.array(OpcionSutura).min(1),
  evitar: z.array(Evitar),
  /** Cuándo se retiran los puntos (solo piel con hilo no absorbible). */
  retiro: z.string().nullable(),
  notas: z.array(z.string().min(1)),
  revision: Revision,
  fuentes: z.array(z.string()).min(1),
})
export type Escenario = z.infer<typeof Escenario>

/** Qué hilos alcanza una regla, por sus propiedades o por su id. */
export const FiltroHilo = z.object({
  absorbible: z.boolean().optional(),
  estructura: z.array(Estructura).optional(),
  /** Hilos que pierden la mitad de su fuerza en esta cantidad de días o menos. */
  mitadFuerzaHastaDias: z.number().optional(),
  ids: z.array(z.string()).optional(),
})
export type FiltroHilo = z.infer<typeof FiltroHilo>

export const Regla = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  si: z.object({
    estado: z.array(EstadoHerida).optional(),
    tension: z.array(Tension).optional(),
    capa: z.array(Capa).optional(),
    region: z.array(z.string()).optional(),
  }),
  /**
   * descartar: la opción sale de la lista (una contraindicación no resta puntos, descarta).
   * advertir: la opción queda, al final y con la advertencia.
   * aviso: un consejo general para la herida, sin tocar las opciones.
   */
  efecto: z.enum(['descartar', 'advertir', 'aviso']),
  filtro: FiltroHilo.nullable(),
  texto: z.string().min(1),
  revision: Revision,
  fuentes: z.array(z.string()).min(1),
}).refine((r) => (r.efecto === 'aviso') === (r.filtro === null), {
  message: 'Las reglas que descartan o advierten necesitan un filtro; los avisos no.',
})
export type Regla = z.infer<typeof Regla>

export const Evaluador = z.object({
  regiones: z.array(Region).min(1),
  escenarios: z.array(Escenario).min(1),
  reglas: z.array(Regla),
})
export type Evaluador = z.infer<typeof Evaluador>

/** Un caso de prueba: entrada y lo que el evaluador debe responder. */
export const CasoPrueba = z.object({
  id: z.string(),
  entrada: z.object({ region: z.string(), capa: Capa, estado: EstadoHerida, tension: Tension }),
  esperado: z.object({
    incluye: z.array(z.string()),
    excluye: z.array(z.string()),
    advertidos: z.array(z.string()).optional(),
    reglas: z.array(z.string()),
  }),
})
export type CasoPrueba = z.infer<typeof CasoPrueba>

// ─── Módulo 4: instrumental ─────────────────────────────────────────────────

export const GRUPOS_INSTRUMENTO = ['portaagujas', 'pinza_diseccion', 'tijera', 'bisturi', 'hemostatica', 'pinza_prension', 'pinza_campo', 'separador', 'autoestatico', 'forceps_dental', 'elevador', 'hueso', 'cureta', 'exploracion', 'restauracion', 'endodoncia', 'anestesia', 'aspiracion', 'abrebocas', 'especulo', 'uterino', 'obstetrico', 'vascular', 'disector', 'acceso', 'optica', 'laparoscopica', 'electrocirugia', 'grapado', 'sonda', 'drenaje', 'via_aerea', 'injerto'] as const
export const GrupoInstrumento = z.enum(GRUPOS_INSTRUMENTO)
export type GrupoInstrumento = z.infer<typeof GrupoInstrumento>
export const NOMBRE_GRUPO_INSTRUMENTO: Record<GrupoInstrumento, string> = {
  portaagujas: 'Portaagujas',
  pinza_diseccion: 'Pinzas de disección',
  tijera: 'Tijeras',
  bisturi: 'Bisturí',
  hemostatica: 'Pinzas hemostáticas',
  pinza_prension: 'Pinzas de prensión',
  pinza_campo: 'Pinzas de campo y de gasa',
  separador: 'Separadores manuales',
  autoestatico: 'Separadores autoestáticos',
  forceps_dental: 'Fórceps de extracción',
  elevador: 'Elevadores (botadores)',
  hueso: 'Periostio y hueso',
  cureta: 'Curetas y raspadores',
  exploracion: 'Exploración y medición',
  restauracion: 'Operatoria dental',
  endodoncia: 'Endodoncia',
  anestesia: 'Anestesia dental',
  aspiracion: 'Aspiración',
  abrebocas: 'Abrebocas',
  especulo: 'Espéculos y espejos',
  uterino: 'Cuello y cavidad uterina',
  obstetrico: 'Obstetricia',
  vascular: 'Instrumental vascular',
  disector: 'Disectores y ganchos',
  acceso: 'Acceso laparoscópico',
  optica: 'Ópticas y endoscopios',
  laparoscopica: 'Pinzas y tijeras laparoscópicas',
  electrocirugia: 'Electrocirugía',
  grapado: 'Grapas y clips',
  sonda: 'Sondas, catéteres y dilatadores urinarios',
  drenaje: 'Drenajes y sondas',
  via_aerea: 'Vía aérea',
  injerto: 'Injerto de piel y contorno corporal',
}

/** Clasificación clásica del instrumental por su función en el tiempo quirúrgico. */
export const FUNCIONES = ['dieresis', 'hemostasia', 'prension', 'separacion', 'sintesis', 'auxiliar', 'exploracion', 'anestesia', 'exodoncia', 'raspado', 'restauracion', 'dilatacion', 'acceso', 'drenaje', 'via_aerea'] as const
export const Funcion = z.enum(FUNCIONES)
export type Funcion = z.infer<typeof Funcion>
export const NOMBRE_FUNCION: Record<Funcion, string> = {
  dieresis: 'Diéresis (corte)',
  hemostasia: 'Hemostasia',
  prension: 'Prensión (sujeción)',
  separacion: 'Separación',
  sintesis: 'Síntesis (sutura)',
  auxiliar: 'Auxiliares (campo, gasas y aspiración)',
  exploracion: 'Exploración',
  anestesia: 'Anestesia dental',
  exodoncia: 'Exodoncia (extracción)',
  raspado: 'Raspado y legrado',
  restauracion: 'Operatoria y endodoncia',
  dilatacion: 'Dilatación',
  acceso: 'Acceso laparoscópico',
  drenaje: 'Drenaje',
  via_aerea: 'Vía aérea',
}
export const TEXTO_FUNCION: Record<Funcion, string> = {
  dieresis: 'Cortan o dividen los tejidos: bisturí, tijeras e instrumentos para periostio y hueso.',
  hemostasia: 'Detienen el sangrado: pinzan el vaso antes de ligarlo o coagularlo.',
  prension: 'Toman y sostienen tejidos sin cortarlos.',
  separacion: 'Apartan los bordes y los órganos para ver el campo.',
  sintesis: 'Unen los tejidos: portaagujas y lo que ayuda a suturar.',
  auxiliar: 'Fijan los campos, sostienen gasas, aspiran o mantienen la boca abierta.',
  exploracion: 'Permiten ver, palpar y medir: dientes, oído, nariz, laringe, cuello uterino, abdomen, vejiga y ano.',
  anestesia: 'Llevan el anestésico local al tejido.',
  exodoncia: 'Aflojan el diente o la raíz y lo retiran del alvéolo.',
  raspado: 'Retiran cálculo, tejido de granulación, dentina cariada, hueso enfermo o restos de la cavidad uterina.',
  restauracion: 'Preparan el conducto y colocan, compactan y dan forma al material.',
  dilatacion: 'Ensanchan un conducto natural de a poco, para poder pasar otro instrumento.',
  acceso: 'Atraviesan la pared del abdomen para llenarlo de gas y dejar entrar la óptica y las pinzas.',
  drenaje: 'Dejan salir orina, sangre, aire o secreciones, o despejan un conducto o un vaso.',
  via_aerea: 'Mantienen abierto el paso del aire o permiten llegar a la laringe y la tráquea.',
}

export const ESPECIALIDADES = [
  'basico',
  'cirugia_general',
  'ginecologia',
  'traumatologia',
  'neurocirugia',
  'oftalmologia',
  'plastica',
  'otorrinolaringologia',
  'toracica_vascular',
  'laparoscopia',
  'urologia',
  'anestesiologia',
  'odontologia',
] as const
export const Especialidad = z.enum(ESPECIALIDADES)
export type Especialidad = z.infer<typeof Especialidad>
export const NOMBRE_ESPECIALIDAD: Record<Especialidad, string> = {
  basico: 'Caja básica (todas las carreras)',
  cirugia_general: 'Cirugía general',
  ginecologia: 'Ginecología y obstetricia',
  traumatologia: 'Traumatología y ortopedia',
  neurocirugia: 'Neurocirugía',
  oftalmologia: 'Oftalmología y oculoplástica',
  plastica: 'Cirugía plástica',
  otorrinolaringologia: 'Otorrinolaringología',
  toracica_vascular: 'Cirugía de tórax y vascular',
  laparoscopia: 'Laparoscopia',
  urologia: 'Urología',
  anestesiologia: 'Anestesia y vía aérea',
  odontologia: 'Odontología y cirugía maxilofacial',
}

export const HOJAS_BISTURI = ['10', '11', '12', '15', '20', '21', '22', '23', '24'] as const
export const HojaBisturi = z.enum(HOJAS_BISTURI)
export type HojaBisturi = z.infer<typeof HojaBisturi>

/** Formas de mandíbula de los instrumentos con anillas. */
export const MANDIBULAS = [
  'portaagujas',
  'hemostatica',
  'tijera',
  'allis',
  'babcock',
  'campo',
  'esponja',
  'intestinal',
  'rastrillo',
  'gelpi',
  'abrebocas',
  'tenaculo',
  'reduccion',
  'satinsky',
  'angulo-recto',
  'magill',
  'randall',
  'anillo',
  'disectora',
  'quitagrapas',
  'pennington',
  'verbrugge',
] as const

/** Extremos de trabajo de los instrumentos con mango. */
export const EXTREMOS_MANGO = [
  'espejo',
  'explorador',
  'sonda',
  'hoz',
  'gracey',
  'excavador',
  'condensador',
  'brunidor',
  'espatula',
  'tallador',
  'perio-punta',
  'perio-ancha',
  'cuchara',
  'lima-hueso',
  'elevador-recto',
  'elevador-bandera',
  'elevador-apical',
  'lima-k',
  'histerometro',
  'cureta-asa',
  'dilatador',
  'osteotomo',
  'cobb',
  'penfield',
  'gancho-nervio',
  'gancho-muscular',
  'gancho-traqueal',
  'gancho-piel',
  'gancho-doble',
  'desmarres',
  'freer-romo',
  'freer-filo',
  'espejo-laringeo',
  'sinskey',
  'cureta-adenoides',
] as const
export type ExtremoMango = (typeof EXTREMOS_MANGO)[number]

/**
 * Medidas y rasgos con los que el generador construye cada instrumento en 3D.
 * Hay veinticinco familias de forma; dentro de cada una, los parámetros distinguen
 * un instrumento de otro (largo, mandíbula, curva, puntas…).
 */
export const ModeloInstrumento = z.discriminatedUnion('tipo', [
  z.object({
    /** Dos ramas con anillas que se cruzan en una articulación (portaagujas, tijeras, hemostáticas). */
    tipo: z.literal('anillas'),
    largoMm: z.number().min(80).max(300),
    mandibula: z.enum(MANDIBULAS),
    largoMandibulaMm: z.number().min(8).max(150),
    curva: z.boolean(),
    cremallera: z.boolean(),
    /** Portaagujas con tijera entre la articulación y las mandíbulas (Olsen-Hegar). */
    tijeraIncluida: z.boolean().default(false),
    /** Solo tijeras: forma de cada punta. vendaje: botón romo en la hoja de abajo, más larga (Lister); gancho: muesca para levantar el punto (Spencer). */
    puntas: z.enum(['roma-roma', 'aguda-roma', 'aguda-aguda', 'vendaje', 'gancho']).nullable().default(null),
    /** Hemostáticas: estrías a través de toda la mandíbula, solo en la parte distal, o a lo largo (Carmalt). */
    estrias: z.enum(['completas', 'distales', 'longitudinales']).nullable().default(null),
    /** Diente 1 × 2 en la punta de las mandíbulas (Kocher). */
    dientePunta: z.boolean().default(false),
    /** Solo tijeras: hojas dobladas respecto de los mangos (Potts, episiotomía). */
    anguloGrados: z.number().min(0).max(75).default(0),
  }),
  z.object({
    /** Dos hojas de resorte unidas atrás, con traba y mandíbulas finas (Castroviejo). */
    tipo: z.literal('resorte'),
    largoMm: z.number().min(60).max(250),
    largoMandibulaMm: z.number().min(4).max(30),
    curva: z.boolean(),
    traba: z.boolean(),
    /** Las mandíbulas son hojas de tijera (Westcott). */
    tijera: z.boolean().default(false),
  }),
  z.object({
    /** Pinza de disección: dos ramas unidas atrás que se cierran al apretarlas. */
    tipo: z.literal('pinza'),
    largoMm: z.number().min(80).max(300),
    puntas: z.enum(['lisas', 'dientes', 'atraumaticas', 'multidientes', 'rusa']),
    /** acodada: puntas finas en ángulo (algodonera); bayoneta: ramas en dos niveles; colibri: puntas curvas como un pico; mcpherson: puntas finas en ángulo, con plataforma para el hilo; utrata: puntas largas con un ganchito cada una. */
    estilo: z.enum(['estandar', 'adson', 'acodada', 'bayoneta', 'colibri', 'mcpherson', 'utrata']),
  }),
  z.object({
    tipo: z.literal('bisturi'),
    mango: z.enum(['3', '4']),
    largoMm: z.number().min(100).max(200),
    /** Hoja que se muestra montada al abrir la ficha. */
    hoja: HojaBisturi,
    /** Hojas que entran en este mango. */
    hojasCompatibles: z.array(HojaBisturi).min(1),
  }).refine((m) => m.hojasCompatibles.includes(m.hoja), { message: 'La hoja mostrada debe ser compatible con el mango.' }),
  z.object({
    /**
     * Separador manual. doble: lámina con una valva en cada extremo (Farabeuf, Army-Navy, Senn);
     * mango: mango con una valva en ángulo (Langenbeck, Richardson); curva: cinta curvada (Deaver);
     * cinta: lámina recta que se dobla a mano (maleable); minnesota: lámina ancha con los extremos
     * curvados; austin: lámina en ángulo recto con un extremo bifurcado; hohmann: palanca con pico; harrington: mango plano con una valva ancha en forma de corazón.
     */
    tipo: z.literal('separador'),
    forma: z.enum(['doble', 'mango', 'curva', 'cinta', 'minnesota', 'austin', 'hohmann', 'harrington']).default('doble'),
    largoMm: z.number().min(60).max(350),
    anchoMm: z.number().min(5).max(80),
    valvaCortaMm: z.number().min(5).max(60),
    valvaLargaMm: z.number().min(5).max(90),
    /** Rastrillo en lugar de una valva: tres púas en el extremo corto (Senn) o cuatro al final del mango (Volkmann). */
    rastrillo: z.boolean().default(false),
    /** Ventanas del cuerpo, en los de dos extremos. */
    ventanas: z.number().int().min(1).max(5).default(1),
  }),
  z.object({
    /** Mango con un extremo de trabajo en una punta o en las dos (dentales, curetas, disectores, ganchos). */
    tipo: z.literal('mango'),
    largoMm: z.number().min(25).max(320),
    /** fino: como un lápiz; grueso: hueco y más ancho; plano: aplanado; pera: mango de elevador; t: barra en T; lima: mango corto de plástico; varilla: barra lisa; cincel: cuerpo macizo que se golpea; largo: cabo largo y moleteado. */
    mango: z.enum(['fino', 'grueso', 'plano', 'pera', 't', 'lima', 'varilla', 'cincel', 'largo']),
    extremos: z.array(z.enum(EXTREMOS_MANGO)).min(1).max(2),
  }),
  z.object({
    /** Dos ramas cruzadas sin anillas: fórceps de extracción, gubias y cizallas. Las «-doble» son de doble acción. */
    tipo: z.literal('forceps'),
    largoMm: z.number().min(120).max(300),
    pico: z.enum(['superior', 'inferior', 'molar-superior', 'cuerno', 'raices', 'gubia', 'gubia-doble', 'cizalla-doble']),
  }),
  z.object({
    /** Jeringa dental de cartucho, con émbolo y arpón. */
    tipo: z.literal('jeringa'),
    largoMm: z.number().min(120).max(220),
  }),
  z.object({
    /** Cánula de aspiración. */
    tipo: z.literal('canula'),
    forma: z.enum(['yankauer', 'frazier', 'poole', 'liposuccion']),
    largoMm: z.number().min(120).max(360),
  }),
  z.object({
    /** Bloque de goma para mantener la boca abierta. */
    tipo: z.literal('bloque'),
    largoMm: z.number().min(25).max(60),
  }),
  z.object({
    /** Espéculo de dos valvas que se separan: vaginal (Graves) o nasal. */
    tipo: z.literal('especulo'),
    forma: z.enum(['graves', 'nasal']),
    largoMm: z.number().min(100).max(200),
  }),
  z.object({
    /** Espéculo ótico: un cono hueco. */
    tipo: z.literal('cono'),
    largoMm: z.number().min(25).max(60),
  }),
  z.object({
    /** Instrumento de vástago largo que se acciona con mangos en ángulo: Kerrison, Blakesley y pinza de cocodrilo (Noyes). */
    tipo: z.literal('pistola'),
    forma: z.enum(['kerrison', 'blakesley', 'cocodrilo']),
    largoMm: z.number().min(120).max(300),
  }),
  z.object({
    /** Fórceps obstétrico de dos ramas que se cruzan, con cucharas fenestradas. */
    tipo: z.literal('obstetrico'),
    largoMm: z.number().min(280).max(420),
  }),
  z.object({
    /** Separador autoestático de marco: abdominal (Balfour, O’Sullivan-O’Connor) o costal (Finochietto). */
    tipo: z.literal('marco'),
    forma: z.enum(['balfour', 'finochietto', 'osullivan']),
    largoMm: z.number().min(120).max(320),
  }),
  z.object({
    /** Piezas pequeñas de resorte: blefaróstato de alambre y clamp bulldog. */
    tipo: z.literal('muelle'),
    forma: z.enum(['blefarostato', 'bulldog']),
    largoMm: z.number().min(25).max(80),
  }),
  z.object({
    tipo: z.literal('martillo'),
    largoMm: z.number().min(150).max(300),
  }),
  z.object({
    /** Sierra de alambre con dos mangos (Gigli). `largoMm` es el ancho con que se dibuja. */
    tipo: z.literal('sierra'),
    largoMm: z.number().min(150).max(320),
  }),
  z.object({
    /** Vástago largo y fino que entra por un trocar, con la punta que cambia según el instrumento. */
    tipo: z.literal('laparoscopico'),
    punta: z.enum(['maryland', 'agarre', 'tijera', 'gancho', 'clips', 'portaagujas']),
    largoMm: z.number().min(300).max(520),
  }),
  z.object({
    /** Para entrar y mirar: aguja de Veress, trocar, laparoscopio y cistoscopio. */
    tipo: z.literal('endoscopia'),
    forma: z.enum(['veress', 'trocar', 'laparoscopio', 'cistoscopio']),
    largoMm: z.number().min(100).max(450),
  }),
  z.object({
    /** Sondas de la uretra. En las flexibles, `largoMm` es el ancho con que se dibujan. */
    tipo: z.literal('sonda'),
    forma: z.enum(['foley', 'recta', 'van-buren']),
    largoMm: z.number().min(200).max(420),
  }),
  z.object({
    /** Laringoscopio y cánulas para la vía aérea. `largoMm` es el ancho con que se dibujan. */
    tipo: z.literal('via-aerea'),
    forma: z.enum(['macintosh', 'miller', 'guedel', 'traqueostomia']),
    largoMm: z.number().min(50).max(200),
  }),
  z.object({
    /** Piezas con forma propia: grapadora de piel, lápiz de electrobisturí, anoscopio, cuchillo de Humby y calibre. */
    tipo: z.literal('aparato'),
    forma: z.enum(['grapadora', 'electrobisturi', 'anoscopio', 'humby', 'calibre']),
    largoMm: z.number().min(60).max(340),
  }),
  z.object({
    /** Tubos blandos, drenajes y catéteres. `largoMm` es el ancho con que se dibujan. */
    tipo: z.literal('tubo'),
    forma: z.enum(['penrose', 'jackson-pratt', 'nasogastrica', 'torax', 'endotraqueal', 'mascarilla-laringea', 'nasofaringea', 'tiemann', 'doble-j', 'fogarty']),
    largoMm: z.number().min(100).max(360),
  }),
  z.object({
    /** Piezas con forma propia de varias especialidades: Mathieu, berbiquí, diapasón, Pinard, dique de goma… */
    tipo: z.literal('pieza'),
    forma: z.enum(['mathieu', 'hudson', 'diapason', 'pinard', 'clamp-umbilical', 'sims', 'amniotomo', 'ameu', 'grapa-dique', 'portagrapas', 'perforador-dique', 'tofflemire']),
    largoMm: z.number().min(20).max(380),
  }),
])
export type ModeloInstrumento = z.infer<typeof ModeloInstrumento>

/** Una parte del instrumento, señalada en el 3D en el punto `ancla`. */
export const ParteInstrumento = z.object({
  ancla: z.string().min(1),
  nombre: z.string().min(1),
  descripcion: z.string().min(1),
})

export const DEDOS = ['pulgar', 'indice', 'medio', 'anular', 'menique', 'palma'] as const
export const Dedo = z.enum(DEDOS)
export type Dedo = z.infer<typeof Dedo>
export const NOMBRE_DEDO: Record<Dedo, string> = {
  pulgar: 'Pulgar',
  indice: 'Índice',
  medio: 'Medio',
  anular: 'Anular',
  menique: 'Meñique',
  palma: 'Palma (eminencia tenar)',
}

/** Una forma de tomar el instrumento: dónde va cada dedo y cómo se usa. */
export const Toma = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  cuando: z.string().min(1),
  dedos: z.array(z.object({ dedo: Dedo, ancla: z.string().min(1) })).min(1),
  pasos: z.array(z.string().min(1)).min(1),
})
export type Toma = z.infer<typeof Toma>

export const FichaInstrumento = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  grupo: GrupoInstrumento,
  funcion: Funcion,
  especialidades: z.array(Especialidad).min(1),
  nombre: z.string().min(1),
  otrosNombres: z.array(z.string()),
  resumen: z.string().min(1),
  /** Largo habitual, como texto (p. ej. «14 a 16 cm»). */
  medidas: z.string().min(1),
  partes: z.array(ParteInstrumento).min(2),
  usos: z.array(z.string().min(1)).min(1),
  tomas: z.array(Toma).min(1),
  errores: z.array(z.string().min(1)),
  notas: z.array(z.string().min(1)),
  modelo: ModeloInstrumento,
  /** Fotografía real del instrumento, para verla al lado del 3D. */
  foto: ImagenCommons.nullable().default(null),
  revision: Revision,
  fuentes: z.array(z.string()).min(1),
})
export type FichaInstrumento = z.infer<typeof FichaInstrumento>

// ─── Módulo 5: nudos y suturas ─────────────────────────────────────────────

export const PasoTecnica = z.object({
  /** El mismo id que usa el guion de la animación (src/nudos/guiones.ts). */
  id: z.string().regex(/^[a-z0-9-]+$/),
  titulo: z.string().min(1),
  texto: z.string().min(1),
})
export type PasoTecnica = z.infer<typeof PasoTecnica>

export const ErrorFrecuente = z.object({
  error: z.string().min(1),
  consecuencia: z.string().min(1),
  prevencion: z.string().min(1),
})
export type ErrorFrecuente = z.infer<typeof ErrorFrecuente>

/** Un video de YouTube (solo el id), que la web muestra incrustado sin copiarlo. */
export const VideoYouTube = z.object({
  youtube: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  titulo: z.string().min(1),
})

/** Video real de la técnica, para verlo al lado de la animación. */
export const VideoReal = VideoYouTube.extend({
  idioma: z.enum(['en', 'es']).default('en'),
  /** Id de fuentes.json: quién publica el video. */
  fuente: z.string(),
  /** Diferencias entre el video y la animación que conviene advertir. */
  nota: z.string().optional(),
  /** Videos de errores frecuentes de la misma fuente. */
  errores: z.array(VideoYouTube).default([]),
})
export type VideoReal = z.infer<typeof VideoReal>

export const FichaTecnica = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  otrosNombres: z.array(z.string()).default([]),
  tipo: z.enum(['nudo', 'mano', 'sutura', 'boca', 'intestino', 'organo', 'pared']),
  nivel: z.enum(['basico', 'avanzado']),
  /** Es un error que se muestra para reconocerlo: no se practica. */
  esError: z.boolean().default(false),
  resumen: z.string().min(1),
  indicaciones: z.array(z.string().min(1)).min(1),
  ventajas: z.array(z.string().min(1)),
  desventajas: z.array(z.string().min(1)),
  /** Material de la animación, como ejemplo (no es una indicación). */
  material: z.string().min(1),
  /** Ids de hilos.json relacionados. */
  hilos: z.array(z.string()).default([]),
  pasos: z.array(PasoTecnica).min(3),
  errores: z.array(ErrorFrecuente).min(3),
  videoReal: VideoReal.nullable().default(null),
  revision: Revision,
  fuentes: z.array(z.string()).min(1),
})
export type FichaTecnica = z.infer<typeof FichaTecnica>

export const NOMBRE_TIPO_TECNICA: Record<FichaTecnica['tipo'], string> = {
  nudo: 'Nudos con portaagujas',
  mano: 'Nudos a mano',
  sutura: 'Suturas de piel',
  boca: 'Boca y encía',
  intestino: 'Intestino',
  organo: 'Hígado y vasos',
  pared: 'Aponeurosis y tendón',
}

// ─── Módulo 5: práctica con cámara ─────────────────────────────────────────

/** Un criterio de la autoevaluación. Vale para las técnicas que aparecen en `pasos`. */
export const CriterioRubrica = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  ayuda: z.string().min(1),
  /** Técnica → paso donde se mira (los mismos ids que tecnicas.json). */
  pasos: z.record(z.string(), z.string()),
  fuentes: z.array(z.string()).min(1),
})
export type CriterioRubrica = z.infer<typeof CriterioRubrica>

export const Rubrica = z.object({ revision: Revision, criterios: z.array(CriterioRubrica).min(1) })
export type Rubrica = z.infer<typeof Rubrica>

// ─── Lectura del envase por foto ───────────────────────────────────────────

/** Palabras con las que se reconoce el hilo en el texto de un envase, en mayúsculas y sin tildes. */
const TextosEnvase = z.array(z.string().regex(/^[A-Z0-9 .&-]+$/)).min(1)
export const LexicoEnvases = z.object({
  revision: Revision,
  /** Van primero las marcas más específicas: «VICRYL RAPIDE» antes que «VICRYL». */
  marcas: z.array(
    z
      .object({
        nombre: z.string().min(1),
        textos: TextosEnvase,
        /** Ficha de hilos.json; null si todavía no hay ficha, y entonces se describe en `material`. */
        hilo: z.string().nullable(),
        material: z.string().min(1).optional(),
      })
      .refine((m) => (m.hilo === null) === (m.material !== undefined), {
        message: 'Una marca lleva la ficha del hilo o, si no existe, su material.',
      }),
  ),
  materiales: z.array(z.object({ textos: TextosEnvase, hilo: z.string() })),
  fabricantes: z.array(z.object({ nombre: z.string().min(1), textos: TextosEnvase })),
})
export type LexicoEnvases = z.infer<typeof LexicoEnvases>
