import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  enlaceCorreo, enlaceGmail, MAX_MENSAJE, paginaValida, PARTES, parteDePagina, redactar, TIPOS, type Comentario, type Tipo,
} from '../comentarios/mensaje'
import { Correo } from '../components/PaginaLegal'
import { CORREO_CONTACTO } from '../data/legal'

type Aviso = 'correo' | 'gmail' | 'copiado' | 'sin-copiar' | null

const campo = 'w-full rounded-xl border border-quirofano-200 bg-white p-3 text-base text-slate-800'
const secundario = 'rounded-full px-5 py-2.5 text-sm font-medium text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50'

// La web no tiene servidor: el comentario sale desde el correo de quien escribe. Si algún día se envía
// o se guarda de otra forma, cambiar también la política de privacidad.
export default function ComentariosPage() {
  const [q] = useSearchParams()
  const desde = paginaValida(q.get('desde'))
  const [tipo, setTipo] = useState<Tipo>('mejora')
  const [parte, setParte] = useState(() => parteDePagina(desde))
  const [mensaje, setMensaje] = useState('')
  const [nombre, setNombre] = useState('')
  const [falta, setFalta] = useState(false)
  const [aviso, setAviso] = useState<Aviso>(null)
  const cuadro = useRef<HTMLTextAreaElement>(null)

  // Se llega desde el pie: sin esto, la página se abriría por el final.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const comentario: Comentario = { tipo, parte, mensaje, nombre, desde }

  function listo(): boolean {
    if (mensaje.trim()) return true
    setFalta(true)
    setAviso(null)
    cuadro.current?.focus()
    return false
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!listo()) return
    window.location.href = enlaceCorreo(comentario)
    setAviso('correo')
  }

  function abrirGmail() {
    if (!listo()) return
    window.open(enlaceGmail(comentario), '_blank', 'noopener,noreferrer')
    setAviso('gmail')
  }

  async function copiar() {
    if (!listo()) return
    try {
      await navigator.clipboard.writeText(redactar(comentario).cuerpo)
      setAviso('copiado')
    } catch {
      setAviso('sin-copiar')
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold text-quirofano-900">Deja tus comentarios</h1>
        <p className="text-slate-700">
          Pide una mejora, comparte una idea o avisa si viste un error. Tu comentario llega por correo a Dra.ItaLab.
        </p>
      </header>

      <form onSubmit={enviar} noValidate className="space-y-6 rounded-2xl border border-quirofano-100 bg-white p-5 sm:p-6">
        <fieldset>
          <legend className="mb-2 font-medium text-quirofano-900">¿Qué quieres hacer?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TIPOS.map((t) => (
              <label
                key={t.id}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-quirofano-200 px-3 py-3 text-sm text-quirofano-900 has-checked:border-quirofano-600 has-checked:bg-quirofano-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-quirofano-600"
              >
                <input type="radio" name="tipo" value={t.id} checked={tipo === t.id} onChange={() => setTipo(t.id)} className="h-4 w-4 accent-quirofano-600" />
                {t.texto}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="parte" className="mb-2 block font-medium text-quirofano-900">¿Sobre qué parte de la web?</label>
          <select id="parte" value={parte} onChange={(e) => setParte(e.target.value)} className={campo}>
            {PARTES.map((p) => <option key={p}>{p}</option>)}
          </select>
          {desde && <p className="mt-1 text-sm break-all text-acero">Incluiremos la página que estabas viendo: {desde}</p>}
        </div>

        <div>
          <label htmlFor="mensaje" className="mb-2 block font-medium text-quirofano-900">Tu comentario</label>
          <p id="ayuda-mensaje" className="mb-2 text-sm text-acero">{TIPOS.find((t) => t.id === tipo)!.ejemplo}</p>
          <textarea
            id="mensaje"
            ref={cuadro}
            value={mensaje}
            onChange={(e) => { setMensaje(e.target.value); setFalta(false); setAviso(null) }}
            rows={6}
            maxLength={MAX_MENSAJE}
            required
            aria-invalid={falta}
            aria-describedby={falta ? 'falta-mensaje ayuda-mensaje' : 'ayuda-mensaje'}
            className={campo}
          />
          <div className="mt-1 flex justify-between gap-4 text-sm">
            <p id="falta-mensaje" role="alert" className="text-red-700">{falta && 'Escribe tu comentario para poder enviarlo.'}</p>
            <p className="shrink-0 text-acero">{mensaje.length} de {MAX_MENSAJE}</p>
          </div>
        </div>

        <div>
          <label htmlFor="nombre" className="mb-2 block font-medium text-quirofano-900">Tu nombre (opcional)</label>
          <input id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="name" className={campo} />
        </div>

        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            Se abrirá tu correo con el mensaje ya escrito. Revísalo y pulsa Enviar allí.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="rounded-full bg-quirofano-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800">
              Enviar por correo
            </button>
            <button type="button" onClick={abrirGmail} className={secundario}>Abrir en Gmail</button>
            <button type="button" onClick={() => void copiar()} className={secundario}>Copiar mensaje</button>
          </div>
          <div role="status" className="text-sm text-quirofano-900">
            {aviso === 'correo' && (
              <p>Falta pulsar Enviar en tu correo. Si no se abrió nada, usa «Abrir en Gmail» o copia el mensaje.</p>
            )}
            {aviso === 'gmail' && <p>Falta pulsar Enviar en Gmail. Si no se abrió la pestaña, copia el mensaje.</p>}
            {aviso === 'copiado' && <p>Mensaje copiado. Pégalo en un correo para {CORREO_CONTACTO}.</p>}
            {aviso === 'sin-copiar' && (
              <p>Tu navegador no dejó copiar. Selecciona el texto de tu comentario y envíalo a {CORREO_CONTACTO}.</p>
            )}
          </div>
        </div>
      </form>

      <p className="text-sm text-slate-700">
        También puedes escribir directamente a <Correo />. No incluyas datos ni fotos de pacientes. Usamos tu mensaje
        solo para responderte y mejorar la web:{' '}
        <Link to="/privacidad" target="_blank" className="text-quirofano-600 underline">política de privacidad</Link>.
      </p>
    </div>
  )
}
