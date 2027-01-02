import { Link } from 'react-router'
import PaginaLegal, { Correo, Puntos, Seccion } from '../components/PaginaLegal'

export default function TerminosPage() {
  return (
    <PaginaLegal
      titulo="Términos de uso"
      resumen={
        <p>
          SUTURAVIS es material de estudio gratuito. No es una guía para atender pacientes y no reemplaza la formación
          supervisada. Al usar la web aceptas estos términos.
        </p>
      }
    >
      <Seccion titulo="Para qué sirve">
        <p>
          SUTURAVIS, producida por Dra.ItaLab, ayuda a estudiantes y profesionales del área de salud a aprender sobre
          agujas, hilos, instrumental, nudos y suturas. Se usa sin registro y sin pago.
        </p>
      </Seccion>

      <Seccion titulo="No es consejo médico">
        <Puntos>
          <li>
            El contenido es educativo. No reemplaza el criterio clínico, los protocolos de tu institución ni las
            indicaciones del fabricante.
          </li>
          <li>
            El evaluador de sutura muestra opciones para estudiar casos. No lo uses para decidir el tratamiento de una
            persona.
          </li>
          <li>
            Usar la web no crea una relación entre médico y paciente. Si tienes una herida o un problema de salud, acude a
            un servicio de salud.
          </li>
          <li>Ver o practicar una técnica aquí no certifica que estés en condiciones de realizarla en una persona.</li>
        </Puntos>
      </Seccion>

      <Seccion titulo="Estado del contenido">
        <p>
          Cada ficha indica si fue revisada o si es un borrador pendiente de revisión clínica. Los modelos y animaciones
          3D simplifican la realidad para enseñar. Puede haber errores: contrasta la información con tus docentes y con las
          fuentes citadas.
        </p>
      </Seccion>

      <Seccion titulo="Práctica con cámara y mediciones">
        <Puntos>
          <li>Practica solo con simuladores o material de práctica, nunca con personas ni animales vivos.</li>
          <li>Manipula agujas e instrumentos cortantes con cuidado y deséchalos en un recipiente adecuado.</li>
          <li>
            La guía de manos, la lectura de envases y las medidas por foto son automáticas y pueden fallar. No las uses para
            identificar un material que vas a emplear en un paciente.
          </li>
          <li>Si en tu video o foto aparece otra persona, pide su permiso antes de grabarla o compartirla.</li>
        </Puntos>
      </Seccion>

      <Seccion titulo="Cómo puedes usar el material">
        <Puntos>
          <li>Puedes usarlo para estudiar y mostrarlo en clase, citando «SUTURAVIS, de Dra.ItaLab».</li>
          <li>
            Para venderlo, publicarlo como propio o copiarlo en otra web o producto, necesitas permiso escrito. Pídelo a{' '}
            <Correo />.
          </li>
          <li>
            Las fotos de Wikimedia Commons, los videos de YouTube y los componentes de otros autores conservan su autoría y
            su propia licencia.
          </li>
          <li>
            Las marcas que aparecen pertenecen a sus dueños. Se muestran con fines educativos y no implican relación ni
            respaldo.
          </li>
        </Puntos>
      </Seccion>

      <Seccion titulo="Uso correcto de la web">
        <p>No intentes dañar la web, interrumpir su funcionamiento ni usarla para algo ilegal o que perjudique a otras personas.</p>
      </Seccion>

      <Seccion titulo="Disponibilidad y responsabilidad">
        <p>
          La web se ofrece tal como está. Podemos cambiarla o dejar de ofrecerla, y no garantizamos que funcione siempre ni
          en todos los dispositivos. En la medida en que la ley lo permita, Dra.ItaLab no responde por daños derivados de
          usar el contenido fuera de su fin educativo ni por la pérdida del progreso guardado en tu navegador.
        </p>
      </Seccion>

      <Seccion titulo="Cambios, ley aplicable y contacto">
        <p>
          Si cambiamos estos términos, publicaremos aquí la nueva versión con su fecha. Se rigen por las leyes del Estado
          Plurinacional de Bolivia. Para dudas o para avisar de un error, escribe a <Correo />. Lee también la{' '}
          <Link to="/privacidad" className="text-quirofano-600 underline">política de privacidad</Link>.
        </p>
      </Seccion>
    </PaginaLegal>
  )
}
