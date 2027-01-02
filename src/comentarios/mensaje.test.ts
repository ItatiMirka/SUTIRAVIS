import { describe, expect, it } from 'vitest'
import { CORREO_CONTACTO } from '../data/legal'
import { enlaceCorreo, enlaceGmail, paginaValida, parteDePagina, redactar, TODA_LA_WEB, type Comentario } from './mensaje'

const base: Comentario = {
  tipo: 'error',
  parte: 'Toda la web',
  mensaje: '  La aguja 3/8 & la "1/2" están al revés?\n¿Lo ven?  ',
  nombre: '',
  desde: '/agujas?id=a&b=1',
}

describe('comentarios', () => {
  it('conserva tildes, & y saltos de línea en los dos enlaces', () => {
    const { asunto, cuerpo } = redactar(base)
    const correo = new URL(enlaceCorreo(base))
    expect(correo.pathname).toBe(CORREO_CONTACTO)
    expect(correo.searchParams.get('subject')).toBe(asunto)
    expect(correo.searchParams.get('body')).toBe(cuerpo)
    const gmail = new URL(enlaceGmail(base))
    expect(gmail.searchParams.get('to')).toBe(CORREO_CONTACTO)
    expect(gmail.searchParams.get('body')).toBe(cuerpo)
    expect(cuerpo).toContain('Página: /agujas?id=a&b=1')
  })

  it('no agrega el nombre si no se escribió', () => {
    expect(redactar(base).cuerpo).not.toContain('Nombre:')
    expect(redactar({ ...base, nombre: 'Ana' }).cuerpo).toContain('Nombre: Ana')
  })

  it('reconoce la parte de la web por la página', () => {
    expect(parteDePagina('/progreso')).toBe('Mi progreso')
    expect(parteDePagina('/hilos/comparar')).not.toBe(TODA_LA_WEB)
    expect(parteDePagina('/')).toBe(TODA_LA_WEB)
    expect(parteDePagina(null)).toBe(TODA_LA_WEB)
  })

  it('rechaza direcciones que no son de esta web', () => {
    expect(paginaValida('/hilos?x=1')).toBe('/hilos?x=1')
    for (const mala of [null, '', '/', '//otra.com', 'https://otra.com', '/a\nb', '/' + 'a'.repeat(300)]) {
      expect(paginaValida(mala)).toBeNull()
    }
  })
})
