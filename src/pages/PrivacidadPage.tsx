import { Link } from 'react-router'
import PaginaLegal, { Correo, Externo, Puntos, Seccion } from '../components/PaginaLegal'

// Cada afirmación describe lo que hace el código. Si la web empieza a guardar o enviar algo, cambiar este texto.
export default function PrivacidadPage() {
  return (
    <PaginaLegal
      titulo="Política de privacidad"
      resumen={
        <p>
          SUTURAVIS no tiene cuentas, publicidad ni estadísticas de visitas. Tus fotos y videos se procesan en tu
          dispositivo y no se envían. Tu progreso se guarda solo en tu navegador y nosotros no podemos verlo.
        </p>
      }
    >
      <Seccion titulo="Quién es responsable">
        <p>
          SUTURAVIS es una web educativa producida por Dra.ItaLab, en Bolivia. Para cualquier consulta sobre privacidad,
          escribe a <Correo />.
        </p>
      </Seccion>

      <Seccion titulo="Qué se guarda en tu navegador">
        <p>Estos datos quedan en el dispositivo que usas. No los recibimos ni los copiamos a ningún servidor.</p>
        <Puntos>
          <li>
            <strong>Tu progreso:</strong> respuestas y aciertos en Reconócelo, y el resumen de tus prácticas, con fecha,
            criterios, errores y las notas que escribas. Nunca incluye el video ni la foto.
          </li>
          <li>
            <strong>Medición con foto:</strong> las medidas de las suturas de prueba que decidas guardar y el largo de la
            línea de control de tu hoja impresa.
          </li>
        </Puntos>
        <p>SUTURAVIS no crea cookies propias.</p>
      </Seccion>

      <Seccion titulo="Cámara, fotos y videos">
        <Puntos>
          <li>La cámara se enciende solo si tú la activas y das permiso en el navegador. No se usa el micrófono.</li>
          <li>El reconocimiento de manos funciona dentro de tu dispositivo. No identifica a las personas.</li>
          <li>
            Los videos que grabas o abres no se envían. Si cierras la página sin descargar una grabación, se pierde.
          </li>
          <li>Las fotos de envases y de suturas se leen en tu dispositivo, no se envían ni se guardan.</li>
        </Puntos>
        <p>
          Usa solo material de práctica. No grabes ni subas imágenes de pacientes, ni escribas datos suyos en las notas.
        </p>
      </Seccion>

      <Seccion titulo="Servicios de otras empresas">
        <p>
          Para mostrar la web, tu navegador se conecta con estos servicios. Como en cualquier visita a internet, reciben
          tu dirección IP y datos técnicos del navegador, y los tratan según sus propias políticas.
        </p>
        <Puntos>
          <li>
            <strong>GitHub Pages</strong> aloja la web y registra la dirección IP de los visitantes por seguridad.{' '}
            <Externo a="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
              Privacidad de GitHub
            </Externo>
          </li>
          <li>
            <strong>YouTube (Google)</strong> muestra los videos reales de algunas técnicas. Usamos su modo de privacidad
            mejorada, pero el reproductor se conecta con Google al cargarse en la página, y puede guardar datos en tu
            navegador. <Externo a="https://policies.google.com/privacy">Privacidad de Google</Externo>
          </li>
          <li>
            <strong>Wikimedia Commons</strong> entrega las fotos de la página de envases.{' '}
            <Externo a="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">Privacidad de Wikimedia</Externo>
          </li>
        </Puntos>
        <p>Los enlaces a otras páginas, como las fuentes de cada ficha, también siguen sus propias políticas.</p>
      </Seccion>

      <Seccion titulo="Cómo borrar tus datos">
        <Puntos>
          <li>
            El historial de quizzes y prácticas se borra en{' '}
            <Link to="/progreso" className="text-quirofano-600 underline">Mi progreso</Link>, con «Borrar mi historial».
          </li>
          <li>
            Las suturas de prueba se borran una por una en{' '}
            <Link to="/nudos-y-suturas/validacion" className="text-quirofano-600 underline">Foto contra regla</Link>.
          </li>
          <li>Para borrar todo de una vez, elimina los datos de este sitio en los ajustes de tu navegador.</li>
        </Puntos>
        <p>
          Como no tenemos copia, no podemos recuperar lo que borres. Si compartes el dispositivo, quien use el mismo
          navegador puede ver tu progreso.
        </p>
      </Seccion>

      <Seccion titulo="Si nos escribes">
        <p>
          El formulario de{' '}
          <Link to="/comentarios" className="text-quirofano-600 underline">Deja tus comentarios</Link> no envía ni guarda
          nada por su cuenta: prepara un correo que tú revisas y envías. El correo incluye lo que escribiste, la parte de la
          web que elegiste y la página que estabas viendo. Si eliges «Abrir en Gmail», el texto pasa a Gmail (Google) antes
          de que lo envíes.
        </p>
        <p>
          Al enviarlo, recibiremos tu dirección de correo y lo que nos cuentes. Lo usamos solo para responderte y mejorar la web, y no lo compartimos ni
          lo vendemos. Puedes pedirnos que lo corrijamos o lo borremos escribiendo a la misma dirección.
        </p>
      </Seccion>

      <Seccion titulo="Cambios en esta política">
        <p>
          Si la web empieza a usar datos de otra forma, actualizaremos esta página y su fecha antes de hacerlo. Lee también
          los <Link to="/terminos" className="text-quirofano-600 underline">términos de uso</Link>.
        </p>
      </Seccion>
    </PaginaLegal>
  )
}
