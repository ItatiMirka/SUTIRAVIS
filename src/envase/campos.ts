import type { Campo } from './interpretar'

interface TextoCampo {
  nombre: string
  /** Qué significa el dato. */
  explicacion: string
  /** Cómo encontrarlo en el envase cuando la foto no alcanza. */
  buscar: string
  unidad?: string
}

export const TEXTO_CAMPO: Record<Campo, TextoCampo> = {
  marca: {
    nombre: 'Marca del hilo',
    explicacion: 'Nombre comercial que el fabricante da al hilo.',
    buscar: 'Suele ser la palabra más grande, muchas veces con ® o ™.',
  },
  hilo: {
    nombre: 'Material',
    explicacion: 'De qué está hecho el hilo. De esto depende si se absorbe, cuánto sostiene y cómo se maneja.',
    buscar: 'Está cerca de la marca, a menudo en inglés: «silk» es seda, «polyglactin 910» es poliglactina 910.',
  },
  fabricante: {
    nombre: 'Fabricante',
    explicacion: 'La empresa que lo produce. Los códigos de aguja solo valen dentro de cada fabricante.',
    buscar: 'Búscalo junto al dibujo de una fábrica o al pie del envase.',
  },
  usp: {
    nombre: 'Calibre USP',
    explicacion: 'Grosor del hilo según la Farmacopea de los Estados Unidos. Cuantos más ceros, más fino: 3-0 es más fino que 2-0.',
    buscar: 'Es un número grande con guion o barra, como 3-0 o 3/0, a veces junto a «USP».',
  },
  metrico: {
    nombre: 'Calibre métrico',
    explicacion: 'Diámetro mínimo del hilo en décimas de milímetro: 2 significa 0,20 mm.',
    buscar: 'Está junto a «Ph. Eur.», «EP» o «metric».',
  },
  largoHilo: {
    nombre: 'Largo del hilo',
    explicacion: 'Largo total del hilo, sin contar la aguja.',
    buscar: 'Es el número que va seguido de «cm».',
    unidad: 'cm',
  },
  codigoAguja: {
    nombre: 'Código de la aguja',
    explicacion: 'Nombre que el fabricante da a ese modelo de aguja. No sirve para comparar marcas entre sí.',
    buscar: 'Son letras y un número, como SH-1, cerca del dibujo de la aguja.',
  },
  largoAguja: {
    nombre: 'Largo de la aguja',
    explicacion: 'Se mide sobre la curva, de la punta al extremo donde se une el hilo.',
    buscar: 'Es el número que va seguido de «mm».',
    unidad: 'mm',
  },
  curvatura: {
    nombre: 'Curvatura',
    explicacion: 'Qué parte de un círculo forma la aguja. Una de 1/2 círculo gira en menos espacio que una de 3/8.',
    buscar: 'Es una fracción (1/2, 3/8) junto al largo de la aguja. El dibujo de la aguja también la muestra.',
  },
  punta: {
    nombre: 'Punta',
    explicacion: 'Cómo atraviesa el tejido: la cónica lo separa y la cortante lo corta.',
    buscar: 'Mira el símbolo junto al dibujo de la aguja: un círculo es cónica y un triángulo es cortante. La web no lee símbolos, solo texto: elígela tú en la lista.',
  },
  referencia: {
    nombre: 'Referencia (REF)',
    explicacion: 'Código de catálogo. Identifica la combinación exacta de hilo, calibre, aguja y largo.',
    buscar: 'Está junto a la palabra REF, casi siempre dentro de un recuadro.',
  },
  lote: {
    nombre: 'Lote (LOT)',
    explicacion: 'Permite rastrear el producto si hay un problema o un retiro del mercado.',
    buscar: 'Está junto a la palabra LOT.',
  },
  fabricacion: {
    nombre: 'Fecha de fabricación',
    explicacion: 'Cuándo se produjo. No todos los envases la traen.',
    buscar: 'Está junto al dibujo de una fábrica o a «Mfg».',
  },
  caducidad: {
    nombre: 'Fecha de caducidad',
    explicacion: 'No se usa después de esa fecha. Si solo dice el mes, vale hasta su último día.',
    buscar: 'Está junto al reloj de arena o a «Exp».',
  },
  esterilizacion: {
    nombre: 'Esterilización',
    explicacion: 'Cómo se esterilizó: EO es óxido de etileno y R es radiación. Solo vale si el envase está cerrado y entero.',
    buscar: 'Está en un recuadro que empieza con «STERILE».',
  },
}

export const GRUPOS_CAMPOS: { titulo: string; campos: Campo[] }[] = [
  { titulo: 'El hilo', campos: ['marca', 'hilo', 'usp', 'metrico', 'largoHilo'] },
  { titulo: 'La aguja', campos: ['codigoAguja', 'largoAguja', 'curvatura', 'punta'] },
  { titulo: 'El producto', campos: ['caducidad', 'fabricacion', 'lote', 'referencia', 'esterilizacion', 'fabricante'] },
]
