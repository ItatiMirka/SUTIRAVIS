import { z } from 'zod'
import { FichaAguja } from './schema'
import agujasJson from './agujas.json'

// El contenido se valida al cargar: un dato mal escrito rompe la
// compilación y las pruebas, en vez de llegar a los estudiantes.
export const agujas = z.array(FichaAguja).parse(agujasJson)
