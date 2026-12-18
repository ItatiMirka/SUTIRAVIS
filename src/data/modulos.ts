export interface Modulo {
  ruta: string
  numero: number
  titulo: string
  descripcion: string
  pieza3d: string
  fase: string
  disponible: boolean
}

/** Los cinco módulos de SUTURAVIS, en el orden del plan de desarrollo. */
export const MODULOS: Modulo[] = [
  {
    ruta: 'agujas',
    numero: 1,
    titulo: 'Agujas y envases',
    descripcion: 'Curvatura, punta, sección y unión. Aprende a reconocer la aguja leyendo su envase.',
    pieza3d: 'Cada aguja en 3D, generada a partir de sus medidas.',
    fase: 'Fase 1',
    disponible: true,
  },
  {
    ruta: 'hilos',
    numero: 2,
    titulo: 'Hilos',
    descripcion: 'Material, estructura, absorción, resistencia e indicaciones. Compara 2 o 3 hilos.',
    pieza3d: 'Vista ampliada de monofilamento frente a trenzado.',
    fase: 'Fase 2',
    disponible: true,
  },
  {
    ruta: 'evaluador',
    numero: 3,
    titulo: 'Evaluador de sutura',
    descripcion: 'Elige el tejido, la profundidad y el estado de la herida. Recibe opciones de material, calibre y aguja con su justificación.',
    pieza3d: 'Enlaza a la aguja 3D y a la técnica sugerida.',
    fase: 'Fase 2',
    disponible: true,
  },
  {
    ruta: 'instrumental',
    numero: 4,
    titulo: 'Instrumental',
    descripcion: 'Partes, uso, forma correcta de tomarlo e indicaciones de cada instrumento.',
    pieza3d: 'Cada instrumento en 3D, con apertura y cierre animados y dónde va cada dedo.',
    fase: 'Fase 3',
    disponible: true,
  },
  {
    ruta: 'nudos-y-suturas',
    numero: 5,
    titulo: 'Nudos y suturas',
    descripcion: 'Técnica paso a paso, errores frecuentes e indicaciones. Después, práctica con cámara.',
    pieza3d: 'Animaciones 3D que puedes pausar, girar y recorrer paso a paso.',
    fase: 'Fase 4',
    disponible: false,
  },
]
