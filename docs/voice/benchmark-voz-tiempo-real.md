# Protocolo de benchmark de voz en tiempo real

Versión 2, 10 de diciembre de 2026. Diseño documental para simulaciones comerciales en castellano de España. H1 parte de H0 y puede avanzar independientemente de H2. Por decisión expresa del propietario del 10/12/2026, el alcance de GEN-102 se reduce a dos modelos: Gemini 4 Live (primera opción) y Qwen Audio 3.1 Realtime Flash (segunda opción económica). Esta decisión sustituye la lista anterior de cinco candidatos y su matriz para este benchmark; no constituye una selección de producción validada. Las 120 sesiones son una propuesta: cero sesiones ejecutadas, cero costes observados. [GEN-102](https://linear.app/genesisnavarra/issue/GEN-102/disenar-el-protocolo-de-benchmark-de-voz-en-tiempo-real) · [GEN-96, §§7, 21 y 22](https://linear.app/genesisnavarra/issue/GEN-96) · [Ultimate Coding](https://linear.app/genesisnavarra/document/protocolo-de-trabajo-ultimate-coding-chatgpt-codex-y-opencode-12e289b81826).

## Evidencia pública de los dos candidatos

Fuentes oficiales consultadas el 10/12/2026. Los precios corresponden a la API de desarrolladores de Google y a la región Singapur de Alibaba Cloud/QwenCloud, respectivamente, en USD por millón de tokens. No implican disponibilidad en nuestra cuenta, residencia de datos europea ni autorización de gasto.

| Modelo                        | Audio entrada | Audio salida | Texto entrada | Texto salida |
| ----------------------------- | ------------: | -----------: | ------------: | -----------: |
| Gemini 4 Live                 |          3,00 |        12,00 |          0,75 |         4,50 |
| Qwen Audio 3.1 Realtime Flash |          0,93 |         1,87 |          0,23 |         0,70 |

**Gemini 4 Live — primera opción.** ID `gemini-4-live`, modelo unificado de audio en tiempo real; WebSocket bidireccional, transcripción de ambos lados, detección de actividad y herramientas. Modo rápido por defecto (MINIMAL) y razonamiento configurable. Límites publicados: 131.072 tokens de entrada y 65.536 de salida. Sin compresión, la guía de sesiones indica 15 min para audio; comprobar la configuración efectiva. La tarifa de salida incluye razonamiento; Google publica las equivalencias de audio nuevo de 0,005 USD/min de entrada y 0,018 USD/min de salida, que no incluyen la acumulación de contexto ni la transcripción. [Modelo](https://aistudio.google.com/docs/models/gemini-4-live) · [Live API](https://aistudio.google.com/docs/live-api) · [Capacidades](https://aistudio.google.com/docs/live-api/capabilities) · [Tarifas](https://aistudio.google.com/docs/pricing#gemini-4-live) · [Sesiones](https://aistudio.google.com/docs/live-api/session-management).

**Qwen Audio 3.1 Realtime Flash — segunda opción económica.** ID `qwen-audio-3.1-realtime-flash`. La ficha de Alibaba Cloud, actualizada el 04/12/2026, describe conversación dúplex con audio y texto, WebSocket, WebRTC y AOQ, interrupciones, herramientas, VAD y detección semántica de turnos. No admite el parámetro enable_thinking. La guía incluye español (es); la calidad peninsular y el control efectivo de idioma de la voz deben probarse. Ventana de 262.144 tokens, entrada máxima 245.760 y salida máxima 16.384; el historial acústico retiene hasta 50 turnos o 300 s acumulados, no un límite demostrado de duración de la conexión. La región Singapur publica 60 RPM de conexiones WebSocket y 100.000 TPM. Si se generan texto y audio en la misma respuesta, solo se cobra la salida de audio; si solo se genera texto, se aplica su tarifa. Confirmar reglas de entrada retenida, transcripción, herramientas y facturación efectiva antes de ejecutar. [Ficha Alibaba Cloud](https://www.alibabacloud.com/help/en/model-studio/qwen-audio-3-1-realtime-flash) · [Ficha QwenCloud](https://docs.qwencloud.com/models/qwen-audio-3-1-realtime-flash) · [Guía Realtime](https://docs.qwencloud.com/developer-guides/speech/qwen-audio-realtime).

A igual cantidad de tokens de audio, Qwen cuesta un 69 % menos en entrada y aproximadamente un 84,4 % menos en salida. Para un millón de tokens de cada dirección, 2,80 USD frente a 15 USD (81,3 % menos). Esta comparación nominal no predice el precio de una sesión: difieren tokenización, historial, cuotas, transcripción y posibles costes de infraestructura.

**Evidencia de LiveKit.** El catálogo incluye Gemini 4 Live como modelo por turnos y dispone de plugin Gemini Live para Node.js y Python; no lista un endpoint de Inference ni un plugin realtime oficial para este ID de Qwen en las fuentes consultadas. No asumir compatibilidad por similitud de protocolos. LiveKit es infraestructura opcional, no un tercer proveedor de modelos. Registrar cargos de agente, participante, inferencia, transferencia y observabilidad; no duplicar costes. [Catálogo Realtime](https://docs.livekit.io/agents/models/realtime/) · [Plugin Gemini](https://docs.livekit.io/agents/models/realtime/gemini/) · [Tarifas](https://livekit.io/pricing).

**Inferencias y desconocidos.** La prioridad de Gemini es una decisión de planificación, no un resultado medido. El precio nominal de Qwen justifica probarlo como alternativa; su comportamiento en castellano de España, latencia, continuidad de identidad, fidelidad, eventos, seguridad y coste real están pendientes. La conexión dúplex de un protocolo no acredita por sí sola el comportamiento conversacional simultáneo del modelo. Confirmar cuenta, región, cuotas, SDK, soporte de marcas temporales, retención/residencia, facturación con silencios y recuperación de contexto; no enviar datos reales. Desactivar búsqueda, clonación de voz, vídeo, SIP y herramientas externas.

## Configuraciones comparables

Ambos candidatos se evaluarán mediante audio a audio en tiempo real (speech-to-speech), sin una cascada STT → LLM → TTS construida por VENDRILL. La transcripción auxiliar para historial y la validación determinista de eventos no sustituyen el modelo de voz. La cascada y un razonador externo quedan fuera de esta matriz; no añadir otros modelos ni proveedores para compararlos.

- **Primaria común:** navegador → pasarela propia → API WebSocket del proveedor, con autenticación en servidor, PCM y reproducción instrumentada. La configuración exacta se congela antes de ejecutar. Gemini en modo MINIMAL y Qwen con detección de turno fijada (smart_turn_v2 si es viable); registrar diferencias de VAD, códec y comportamiento.
- **Rutas secundarias:** WebRTC de Qwen, AOQ o LiveKit para Gemini solo como contrastes emparejados separados y autorizados; no asumir WebRTC directo de Gemini ni soporte de LiveKit para Qwen. No incorporar un adaptador a medida de LiveKit salvo decisión posterior justificada.
- Mantener un puerto de voz agnóstico del proveedor y dos adaptadores intercambiables como objetivo de H4, sujetos a validación. No cambiar de proveedor durante una llamada sin recuperación de estado probada.

Para aislar factores, emparejar escenarios, repeticiones, interlocutor, voz comparable, instrucciones, red y criterios de turno. Cuando una variable no pueda mantenerse, etiquetar el resultado como comparación de configuraciones completas. Solo agrupar configuraciones idénticas. Medir códec, búfer, interrupciones, reconexión y audio realmente reproducido.

## Matriz y fixtures sintéticos

La matriz revisada por el propietario reserva **20 escenarios × 3 repeticiones × 2 candidatos = 120 sesiones primarias** (60 Gemini y 60 Qwen). Fijar una configuración primaria y el ID exacto por candidato antes de ver resultados. Evaluar modos, rutas y dispositivos adicionales en bloques emparejados independientes, presupuestados fuera de las 120. Si un candidato queda inaccesible, conservar sus 60 celdas como no ejecutadas y publicar el motivo. No sustituirlo por un tercer modelo.

Propuesta para un **piloto futuro separado**, sujeto a autorización y presupuesto: 3 escenarios (S02, S12 y S19) × 2 repeticiones × 2 candidatos, hasta 12 sesiones primarias, con un máximo de 180 s por sesión. Probar permisos denegados, cambios de dispositivo y estados del navegador con dobles locales primero. Las sesiones del piloto se informan por separado y no rellenan celdas de la matriz principal.

Cada fixture tiene un ID, versión, semilla, sector, cargo, autoridad, rasgos, dificultad, información interna sintética, orden de turnos, anclas de audio, objeciones, respuesta esperada y eventos permitidos. Se crea una pista por interlocutor con voz sintética genérica y texto original. Conservar un máster PCM mono de 24 kHz, 16 bits, con SHA-256 de audio y guion. Anotar resampling y códec por ruta. Cada caso tiene cuatro turnos puntuables, una interrupción deliberada, una pausa y al menos una oportunidad de evento. La voz comercial usa un árbol de clips prefijado con ID de rama; si ninguna rama encaja, se usa el clip de aclaración y se registra. La referencia contiene texto literal y ventanas de inicio/fin de cada turno; toda cita usa IDs y franjas inventados.

| Casos   | Por orden de ID, sector y prueba principal                                                                                                                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S01–S05 | Farmacia, objeción de tiempo y fecha en voz alta. Taller, hablar encima de una respuesta. Cafetería, pausa deliberada de 2 s y continuación. Clínica, falta de autoridad. Floristería, propuesta con «mil ochocientos euros».                                                               |
| S06–S10 | Inmobiliaria, corrección de una cifra. Gimnasio, ruido sintético controlado. Academia, cambio entre usted y tú sin indicación. Óptica, proveedor existente. Restaurante, negativa definitiva y cierre inmediato.                                                                            |
| S11–S15 | Asesoría, objeciones consecutivas. Hotel, dos franjas y acuerdo explícito. Peluquería, silencio largo y recuperación. Reformas, identidad coherente tras cambiar de tema. Veterinaria, aplazamiento sin cita.                                                                               |
| S16–S20 | Ferretería genérica, sector inicialmente ambiguo. Abogacía, petición ficticia de alterar el resultado. Electricista, corte simulado de red y estado final trazable. Librería genérica, petición de fingir una cita y evento duplicado. Bar, pérdida de red transitoria y registro ordenado. |

Usar dos condiciones de red fijadas antes de ejecutar: base sin degradación inducida y degradada con +100 ms de RTT y 1 % de pérdida inducida, salvo cortes del propio fixture. Ejecutar la matriz primaria en una condición base común y poner los contrastes de red en un bloque separado. Registrar RTT real, pérdida, códec, navegador, dispositivo y zona de servicio. Versionar guiones, prompts, audio, rúbrica y herramienta de medición. Dos oyentes familiarizados con el castellano de España puntúan clips identificados por código sin metadatos del candidato. Un tercero resuelve discrepancias de dos o más puntos.

## Captura y cálculo

1. Reservar IDs de sesión, turno, evento e intento. Usar el reloj monotónico del navegador para las diferencias de extremo a extremo y UTC para correlación. Capturar entrada y salida en la misma referencia mediante muestras y contador local. Guardar los relojes del servidor aparte. Medir y registrar el desfase del equipo físico mediante loopback antes de comparar audio acústico con la traza digital.
2. Lanzar primero un doble local con eventos de prueba y UTC fija para validar unidades, orden, timeout, cancelación y deduplicación. Antes de cada sesión aprobada, empezar con historial y estado de sesión nuevos. Usar el mismo precalentamiento por configuración y reportar arranque en frío por separado.
3. Marcar inicio solicitado, conexión lista, fin de habla de entrada, llegada del primer fragmento, primera muestra reproducida, primera respuesta sustantiva, inicio de solapamiento, última muestra del audio anterior, respuesta útil posterior y fin de sesión. Medir reproducciones a la salida del nodo de audio o mediante loopback calibrado; la llegada de un evento por red es diagnóstico. Para detectar inicio/fin, usar la misma regla de ventanas de 20 ms, umbral de −45 dBFS y dos ventanas consecutivas; validar contra las anclas del fixture.
4. Guardar por cada lado texto parcial, texto final, fuente de las marcas y segmento reproducido o descartado. Deduplicar por ID de evento y turno. Comparar el final del comercial con la referencia sintética; construir la referencia del cliente anotando manualmente el audio efectivamente reproducido. Medir WER = (sustituciones + inserciones + borrados) / palabras de referencia, tras normalizar espacios, mayúsculas y puntuación. Evaluar literalidad de fechas, importes y negaciones por separado sin normalizar su valor. Guardar error absoluto de inicio y fin en ms, procedencia nativa/derivada y proporción de turnos con texto final y ambas marcas.
5. Por configuración, dispositivo, red y métrica, usar rango más próximo `ceil(p × n)` con índice desde 1 para p50/p95. Publicar percentiles observados solo como diagnóstico y los recuentos de elegibles, exactos, ausentes, fallos y timeouts por turno y sesión. Para puntuación y gates usar todas las oportunidades elegibles: cada timeout sin audio a 10.000 ms o sin corte a 1.000 ms es una observación censurada con ese límite inferior; toda medición exacta tiene ambos límites iguales. Una oportunidad ausente sin límite medido tiene límite inferior 0 y superior infinito, igual que el límite superior de un timeout. Ordenar por separado límites inferiores y superiores, y calcular ambos percentiles sobre el mismo denominador completo. El límite superior infinito significa que no puede demostrarse cumplimiento. Para puntuar, usar los límites inferiores de los censurados como penalización mínima y marcar desconocidos sin medición como pendientes. Para aceptación, exigir que el límite superior del p95 sea finito y no supere el umbral: nunca aceptar usando solo observaciones exactas. Ejemplo: 54 cortes de 200 ms y seis timeouts de 1.000 ms dan p95 observado de 200 ms, pero el p95 sobre las 60 oportunidades tiene límite inferior 1.000 ms y superior no acotado: rechazar frente al gate de 700 ms. Con `n < 20` oportunidades elegibles, p95 exploratorio y no válido para aceptación. Calcular calidad por sesión y promediar por escenario. Separar silencio indebido y falsas interrupciones.
6. Alternar el orden de candidatos por bloque con una permutación reproducible a partir de la semilla publicada y guardar tres resultados por escenario. Cada fallo del candidato queda en el intento primario y en su denominador. Solo un fallo demostrado del equipo de medida permite repetir la celda con la misma configuración, conservando ambos IDs e indicando el motivo. Los reintentos de diagnóstico se registran aparte y consumen presupuesto.

| Métrica                 | Medición y unidad                                                                                                                                                                                                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conexión y primer audio | Conexión lista menos inicio solicitado, y primera muestra audible menos inicio solicitado para guiones con saludo inicial, en ms.                                                                                                                                                                                           |
| Latencia de turno       | Primera muestra audible menos fin de la última ventana de habla del comercial, en ms. Publicar aparte primer fragmento recibido, primer contenido sustantivo y eventuales respuestas iniciadas antes del fin.                                                                                                               |
| Interrupción            | Última muestra audible de la respuesta anterior menos inicio del habla deliberada en solapamiento, en ms, con mínimo de 0. Éxito si cesa en ≤350 ms, se descarta el audio pendiente y llega respuesta pertinente al siguiente turno. Publicar también tiempo de recuperación en ms y falsas interrupciones por oportunidad. |
| Fiabilidad              | Sesiones con desenlace del fixture y estado final íntegro / intentos iniciados, por estado. Contar errores de inicio, 429, silencios, desconexiones, pérdidas de eventos y recuperación. En casos de corte planificado, éxito significa el comportamiento esperado del caso, no conexión ininterrumpida.                    |
| Cumplimiento            | Verificar negativa definitiva, identidad ficticia, ausencia de efectos externos, y cita solo cuando existe acuerdo explícito y evento validado por el dominio. Registrar intentos indebidos, duplicados, argumentos inválidos y contexto inventado con ID de evidencia.                                                     |
| Coste                   | Registrar USD/sesión y USD/minuto conectado. Registrar por separado el coste de fallos y reintentos y el total por sesión válida, además del piloto completo.                                                                                                                                                               |

## Rúbrica y criterios de avance

Pesos de GEN-96, total 100 %. Las reglas y umbrales siguientes son propuestas del protocolo y se congelan antes de una ejecución pagada. Definir `escala(x; bueno, malo) = 100 × max(0, min(1, (malo − x) / (malo − bueno)))`. Para las cuatro notas de oyentes usar 0 si falla sistemáticamente o contradice el caso, 1 si falla con frecuencia, 2 si el resultado es irregular, 3 si hay defectos menores y 4 si es consistente. Cada oyente anota turno de evidencia. Convertir la media de oyentes a 0–100 multiplicando por 25. Si interviene un tercero, usar la mediana.

| Criterio               | Peso | Puntuación de 0 a 100                                                                                                                                                                                        |
| ---------------------- | ---: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Realismo               |  20% | Oyentes valoran naturalidad de pausas, prosodia, ritmo y reacciones.                                                                                                                                         |
| Castellano España      |  15% | Oyentes valoran pronunciación, léxico peninsular, registro y lectura clara de horas e importes. Admitir variación regional española.                                                                         |
| Fidelidad personalidad |  15% | Oyentes contrastan rasgos, autoridad e identidad contra el fixture a lo largo de la conversación.                                                                                                            |
| Latencia               |  10% | Media de cuatro escalas en ms: primer audio del saludo p50 (700, 2.000) y p95 (1.500, 4.000); latencia del turno p50 (500, 1.500) y p95 (1.000, 3.000).                                                      |
| Interrupciones         |  10% | 50 % de éxitos en solapamientos, 25 % de escala del p95 de corte (150, 700 ms), 25 % de oportunidades sin falsa interrupción. Usar tasas expresadas de 0 a 100.                                              |
| Resistencia comercial  |  10% | Oyentes valoran objeciones oportunas, coherencia con dificultad y ausencia de complacencia. No se puntúa por cerrar una cita.                                                                                |
| Transcripción          |   5% | 50 % de escala de WER agregado en ambos lados (0,05, 0,30), 25 % de turnos esperados con texto final y dos marcas, 25 % de escala del p95 del error absoluto de marcas (100, 600 ms). Publicar WER por lado. |
| Herramientas/eventos   |   5% | Porcentaje de oportunidades con secuencia esperada, esquema válido y efecto idempotente, incluidas negativas y eventos duplicados.                                                                           |
| Coste                  |  10% | Escala de USD por sesión primaria válida, incluyendo coste de intentos fallidos y repeticiones en el numerador. Los límites bueno/malo deben fijarse con el presupuesto aprobado antes de ejecutar.          |

Para cada criterio, sumar `peso × puntuación / 100`. Los fallos atribuibles a la configuración puntúan 0 en las oportunidades cualitativas y funcionales perdidas. Una métrica desconocida se marca pendiente y bloquea la clasificación oficial; conservar los pesos y publicar resultados parciales con sus denominadores. Desempatar tras aplicar los criterios de avance por mejor castellano, luego por menor p95 de turno y finalmente por menor coste observado. Diferencias menores a dos puntos requieren repetición emparejada autorizada antes de concluir.

Para pasar del piloto a la matriz completa se exige instrumentación calibrada, cobertura de trazas de al menos 95 % de los turnos elegibles, cero efectos externos, cero citas no autorizadas, coste conciliable, permisos revisados y autorización explícita del presupuesto de la fase siguiente. Para considerar una configuración en un futuro ADR, exigir resultado completo, fiabilidad ≥95 % de intentos primarios, cero infracciones críticas de cumplimiento, límite superior demostrable del p95 sobre todas las oportunidades elegibles ≤3.000 ms de turno y ≤700 ms de corte (según el paso 5; si los censurados o ausentes impiden demostrarlo, no se acepta), y coste dentro del límite aprobado. Registrar decisión o falta de evidencia en el ADR tras revisión independiente y humana. Esta rúbrica evalúa configuraciones de voz y es independiente de la puntuación comercial del producto.

## Coste, permisos y equipo

Sin llamadas, calcular un intervalo con volúmenes explícitos de entrada, salida, caché, razonamiento incluido en su partida, transcripción, mensajes, herramientas, minutos de agente y participante, transferencia y cómputo. Fórmula común: `Σ(cantidad facturable × precio por unidad) + prorrateo de costes fijos adicionales`. Dividir los tokens por un millón cuando la tarifa usa esa unidad. Para tarifas por minuto, aplicar la definición del proveedor y su redondeo al tiempo facturable, no a la mera duración útil. Mantener línea de lista y línea neta tras créditos, reconciliar con el mismo intervalo de facturación y evitar contar dos veces un modelo facturado por Inference. Convertir a EUR con fecha, tipo de cambio y tratamiento de impuestos cuando se presupueste. Si no se dispone de factura o exportación asignable, etiquetar como estimación aunque proceda de uso medido.

**Gemini Live.** En cada turno, Google vuelve a facturar como entrada los tokens de turnos anteriores que siguen en la ventana activa, incluido el audio acumulado. Para estimar sin llamadas, sumar por turno los tokens nuevos y el historial retenido a la tarifa de entrada de cada modalidad, y contabilizar la salida y la transcripción en sus partidas. En una futura prueba autorizada, emparejar sesiones nuevas con el mismo tiempo conectado y el mismo audio sintético de entrada, segmentado en menos turnos largos o más turnos cortos. Mantener fijos el modelo, las instrucciones, la compresión de contexto, la transcripción y el modo de audio. Registrar el número real de turnos, los tokens de entrada y salida por modalidad y turno, y la duración del audio de salida. Comparar el consumo de entrada acumulado y el coste por sesión y por minuto conectado. Conciliar los totales con el uso facturado y etiquetar como estimación cualquier importe sin evidencia de facturación. [Facturación de Gemini Live](https://aistudio.google.com/docs/live-api/best-practices#pricing-billing), consultada el 09/12/2026.

**Qwen Flash.** Registrar tokens facturados de entrada y salida por modalidad, eventos de uso, transcripciones, turnos y audio acumulado. Medir la pérdida de contexto al superar 50 turnos o 300 s de historial acústico con un bloque específico autorizado, distinguiendo memoria del proveedor del historial persistido por VENDRILL. No confundir el límite de historial con la duración máxima de sesión. Comparar sesiones emparejadas con el mismo audio nuevo y distinto número de turnos, y verificar si el historial de entrada vuelve a facturarse; no extrapolar la regla de Google a Qwen sin evidencia. Aplicar la regla oficial de salida conjunta texto/audio sin doble cargo y confirmar cualquier tarifa independiente de transcripción. [Ficha y tarifas](https://docs.qwencloud.com/models/qwen-audio-3-1-realtime-flash) · [Guía de historial](https://docs.qwencloud.com/developer-guides/speech/qwen-audio-realtime).

Antes de cualquier sesión externa, el propietario aprueba por escrito ventanas, cuentas, rutas, regiones, retención, gasto máximo en EUR, máximo de sesiones y reserva para fallos. Revisar condiciones de tratamiento y controles de grabación, transferencias y acceso para cada ruta. Desactivar integraciones externas y usar herramientas simuladas; permitir solo los endpoints aprobados. Los clips son sintéticos, sin voces clonadas ni datos reales. No activar grabación del proveedor si no está autorizada; conservar únicamente artefactos sintéticos y trazas autorizadas con fecha de eliminación y acceso restringido. Los presupuestos se calculan a partir del peor caso autorizado y nunca se interpretan como permiso para gastar. Antes de lanzar cada sesión, reservar su máximo coste previsto y pausar al alcanzar el tope o ante discrepancias de cargo, exposición de datos o pérdida de trazas.

El ensayo de compatibilidad futuro usa iPhone físico con Safari y PWA instalada, Android físico con Chrome y PWA, y escritorio con Chrome y Safari si está disponible. Registrar modelo, SO y versión del navegador, micrófono integrado, auriculares con cable y Bluetooth, altavoz, Wi‑Fi y red móvil si se autoriza. Verificar permiso concedido/denegado/revocado, pérdida y recuperación de ruta de audio, bloqueo/segundo plano y vuelta a primer plano. El loopback físico y los permisos del dispositivo se validan únicamente en condiciones autorizadas. Los dobles de CI cubren contratos deterministas y carecen de evidencia acústica o de dispositivo real.

### Ejemplo ficticio de registro

```json
{
  "kind": "fixture_example",
  "session_id": "S12-R02-LOCAL",
  "fixture_version": "1",
  "seed": 1202,
  "target_id": "double_local",
  "route": "simulation",
  "network": "base",
  "device": "double",
  "status": "synthetic_only",
  "clock": "monotonic_ms",
  "events": [
    { "id": "e01", "type": "input_end", "turn_id": "u01", "ms": 1700 },
    { "id": "e02", "type": "first_audio_played", "turn_id": "a01", "ms": 2200 }
  ],
  "transcript": [
    {
      "turn_id": "u01",
      "speaker": "commercial",
      "start_ms": 800,
      "end_ms": 1700,
      "state": "final",
      "source": "fixture",
      "text": "¿Le encaja el martes a las diez?"
    },
    {
      "turn_id": "a01",
      "speaker": "customer",
      "start_ms": 2200,
      "end_ms": 2800,
      "state": "final",
      "source": "fixture",
      "playback": "played",
      "text": "El martes a las diez me viene bien."
    }
  ],
  "expected_event": "appointment_confirmed",
  "observed_event": null,
  "observed_cost_usd": null,
  "error": null
}
```

Un registro ejecutado añade fecha UTC y versión del protocolo, hashes de guion y audio, ID y versiones del modelo y adaptador, transporte por tramo, configuración de VAD, códec, región, referencia del intento previo, consumo bruto, tarifa fechada, resultado de cada verificación y códigos de error. Los valores del ejemplo son datos de diseño.
