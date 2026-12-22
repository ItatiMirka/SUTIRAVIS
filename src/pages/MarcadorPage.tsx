import { Link } from 'react-router'
import { HojaTarjetas } from '../medicion/Tarjeta'
import { CabeceraNudos } from './NudosPage'

export default function MarcadorPage() {
  return (
    <div className="space-y-6">
      <CabeceraNudos titulo="Tarjeta de medición">
        <p>Con esta tarjeta en la foto, la web sabe cuánto mide cada cosa. Se imprime una vez y se usa siempre.</p>
      </CabeceraNudos>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="space-y-4 text-sm text-slate-700">
          <a href={`${import.meta.env.BASE_URL}tarjeta-suturavis.pdf`} download className="inline-block rounded-full bg-quirofano-900 px-5 py-2.5 font-medium text-white hover:bg-quirofano-800">
            Descargar la tarjeta (PDF)
          </a>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Imprime la hoja al 100 % o «tamaño real», en papel carta o A4. No uses «ajustar a la página».</li>
            <li>Mide con tu regla la línea de arriba. Si no da 100 mm, anota cuánto da: al medir la foto se corrige.</li>
            <li>Pega la hoja sobre una cartulina o cartón fino para que quede plana.</li>
            <li>Recorta el contorno de la tarjeta y la ventana del centro.</li>
            <li>Apoya la tarjeta sobre la piel de práctica, con la sutura dentro de la ventana. La tarjeta tiene que quedar a la misma altura que la sutura: si queda más abajo, todo se mide más grande de lo que es.</li>
          </ol>
          <Link to="/nudos-y-suturas/medir" className="inline-block text-quirofano-600 underline">Ya la tengo: medir una sutura</Link>
        </div>
        <HojaTarjetas className="h-auto w-full max-w-sm rounded-xl border border-quirofano-100 shadow-sm" />
      </div>
    </div>
  )
}
