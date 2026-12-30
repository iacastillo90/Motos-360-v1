/**
 * Motor de respuestas del asistente (tarea 5.2, docs/CHATBOT.md sección 3). Sin IA: botones, palabras
 * clave con tolerancia a tipeo, sinónimos configurables, el buscador del catálogo y el contenido del sitio.
 *
 * Es una función pura sobre los datos ya cargados (datos.ts): no lee ni escribe en la base. Así la usan
 * igual las rutas, el botón "Probar" del panel (5.5) y la evaluación de preguntas (5.6).
 *
 * Orden para el texto libre (se queda con el primero que responde):
 *   menú / saludo / despedida → hablar con una persona → pregunta frecuente → moto del cliente
 *   → motos 0 km → fuera de alcance conocido → productos → no entendido.
 * Gana lo más específico: una pregunta frecuente que cubre más palabras le gana a "hablar con una persona"
 * ("¿eres una persona?"), y algo fuera de alcance que cubre más le gana a la pregunta frecuente.
 */
import type { DatosAsistente } from './datos';
import { Armado, type EstadoChat, type Respuesta } from './respuestas/armado';
import { responderBoton } from './respuestas/botones';
import { responderTexto } from './respuestas/texto-libre';

export { estadoInicial, type EstadoChat, type Respuesta, type ResultadoMotor } from './respuestas/armado';
export { buscar } from './respuestas/buscar';
export { responderConversada, type SalidaConversada } from './respuestas/conversada';

export type Entrada = { tipo: 'texto'; texto: string } | { tipo: 'boton'; id: string };

/** Responde una entrada (botón o texto ya sin datos personales) sobre el estado de la conversación. */
export function responder(entrada: Entrada, estado: EstadoChat, d: DatosAsistente, numero = ''): Respuesta {
  const a = new Armado(d, { ...estado, vistos: [...estado.vistos] }, numero);
  return entrada.tipo === 'boton' ? responderBoton(entrada.id, a) : responderTexto(entrada.texto, a);
}
