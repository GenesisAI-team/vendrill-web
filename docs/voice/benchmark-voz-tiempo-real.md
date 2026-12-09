# Protocolo de benchmark de voz en tiempo real

Versión 1, 9 de diciembre de 2026. Diseño documental para simulaciones comerciales en castellano de España. H1 parte de H0 y puede avanzar independientemente de H2. Las 300 sesiones son una propuesta. Este documento contiene cero sesiones ejecutadas, cero costes observados y ninguna selección de proveedor. [GEN-102](https://linear.app/genesisnavarra/issue/GEN-102/disenar-el-protocolo-de-benchmark-de-voz-en-tiempo-real) · [GEN-96, §§7, 21 y 22](https://linear.app/genesisnavarra/issue/GEN-96) · [Ultimate Coding](https://linear.app/genesisnavarra/document/protocolo-de-trabajo-ultimate-coding-chatgpt-codex-y-opencode-12e289b81826).

## Evidencia pública de los candidatos

Fuentes oficiales consultadas el 09/12/2026. Se indica la fecha de anuncio o cambio donde consta. Los precios son de lista en USD para la ruta citada. Una cuota publicada no garantiza disponibilidad en la región, plan o cuenta del ensayo.

| Candidato de GEN-96 | Identidad, disponibilidad y capacidades documentadas | Tarifas y límites publicados |
| --- | --- | --- |
| Gemini 4 Live | Google lo anunció el 02/12/2026. La Gemini Developer API lista `gemini-4-live`. Live API documenta WebSocket bidireccional, audio de entrada y salida, transcripción en ambos sentidos, detección de actividad, herramientas y razonamiento configurable. [Anuncio](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-live-gemini-4-live-translate/) · [Modelo](https://aistudio.google.com/docs/models/gemini-4-live) · [Live API](https://aistudio.google.com/docs/live-api) · [Capacidades](https://aistudio.google.com/docs/live-api/capabilities) | Plan de pago por millón de tokens, entrada/salida de texto 0,75/4,50, audio 3/12, imagen o vídeo de entrada 1. La salida incluye razonamiento. Referencia publicada de audio 0,005 USD/min de entrada y 0,018 USD/min de salida. Límite del modelo de 131.072 tokens de entrada y 65.536 de salida. Sin compresión, 15 min de audio o 2 min de audio y vídeo. [Tarifas](https://aistudio.google.com/docs/pricing#gemini-4-live) · [Sesiones](https://aistudio.google.com/docs/live-api/session-management) |
| GPT-Realtime-2.1 Mini | Publicado el 06/07/2026 como `gpt-realtime-2.1-mini`. Audio y texto, llamadas a funciones, WebRTC, WebSocket y SIP. La guía Realtime documenta transcripción, cancelación y truncado. Con WebSocket el cliente controla el búfer de reproducción. [Cambios de API](https://developers.openai.com/api/docs/changelog) · [Modelo](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) · [Sesiones Realtime](https://developers.openai.com/api/docs/guides/realtime-conversations) | Por millón de tokens, entrada/entrada en caché/salida: audio 10/0,30/20, texto 0,60/0,06/2,40, imagen de entrada 0,80 o 0,08 en caché. Contexto 128.000 y salida máxima 32.000 tokens. Sesión hasta 60 min. Nivel Build publicado: 400 peticiones/min y 200.000 tokens/min. La ficha indica que Free carece de acceso. |
| GPT-Realtime-2.1 | Publicado el 06/07/2026 como `gpt-realtime-2.1`. Audio y texto, llamadas a funciones, WebRTC, WebSocket y SIP. Esfuerzo de razonamiento configurable en el modelo. Se aplican los eventos de Realtime y las diferencias de cancelación por transporte. [Cambios de API](https://developers.openai.com/api/docs/changelog) · [Modelo](https://developers.openai.com/api/docs/models/gpt-realtime-2.1) · [Sesiones Realtime](https://developers.openai.com/api/docs/guides/realtime-conversations) | Por millón de tokens, entrada/entrada en caché/salida: audio 32/0,40/64, texto 4/0,40/24, imagen de entrada 5 o 0,50 en caché. Sesión hasta 60 min. Nivel Build publicado: 400 peticiones/min y 200.000 tokens/min. La ficha indica que Free carece de acceso. |
| Grok Voice | Familia identificada como `grok-voice-3.0`, publicado el 14/10/2026 según las notas de versión. La API Speech to Speech documenta WebSocket, `es-ES`, eventos de audio y funciones. Fijar el ID en vez del alias móvil `grok-voice-latest`. [Notas](https://docs.grok.com/developers/release-notes) · [Speech to Speech](https://docs.grok.com/developers/model-capabilities/audio/speech-to-speech) | 0,08 USD/min y 0,004 USD por entrada de texto según la tabla pública. Concurrencia T0–T4: 10/20/50/100/200 sesiones. Quedan por verificar el cómputo de minutos (incluidos silencios y redondeo), el límite efectivo de duración y la granularidad de las marcas. [Tarifas](https://docs.grok.com/developers/pricing) · [Cuotas](https://docs.grok.com/developers/rate-limits) |
| Eleven Realtime | Familia anunciada el 20/10/2026. El despliegue a todos los espacios de ElevenAgents consta el 02/11/2026. IDs `eleven_realtime_v1_mini` y `eleven_realtime_v1_max`. El fabricante describe audio a audio con cascada interna. El SDK de ElevenAgents documenta WebRTC y WebSocket, y la interfaz compatible con OpenAI usa WebSocket. La plataforma documenta eventos de transcripción y corrección al interrumpir. [Anuncio](https://elevenlabs.io/blog/realtime) · [IDs](https://elevenlabs.io/docs/help-center/technical/how-do-i-find-the-model-id) · [Despliegue](https://elevenlabs.io/docs/changelog/2026/11/2) · [SDK web](https://elevenlabs.io/docs/eleven-agents/libraries/react) · [Compatibilidad](https://elevenlabs.io/docs/eleven-agents/guides/openai-realtime-compatibility) · [Eventos](https://elevenlabs.io/docs/eleven-agents/customization/events/client-events) | ElevenAgents publica 0,08 USD/min adicional y enumera posibles cargos por LLM y mensajes de texto. Es una tarifa de plataforma, pendiente de confirmar para cada modo Realtime y para el WebSocket compatible. Concurrencia Free/Starter/Creator/Pro/Scale/Business: 4/6/10/20/30/40 llamadas. La duración configurable de ElevenAgents es 60–7.200 s, por defecto 600 s. El límite del endpoint compatible queda pendiente. [Tarifas](https://elevenlabs.io/pricing/agents) · [Flujo](https://elevenlabs.io/docs/eleven-agents/customization/conversation-flow) |

**Evidencia de LiveKit.** Inference lista `google/gemini-4-live`, `openai/gpt-realtime-2.1-mini`, `openai/gpt-realtime-2.1` y `xai/grok-voice-3.0`. Su catálogo indica endpoint dedicado de la UE para ambos OpenAI y omite ese endpoint para Gemini 4 Live y Grok Voice 3.0. El plugin STT de ElevenLabs es un componente y no acredita compatibilidad con Eleven Realtime completo. LiveKit Cloud mide minutos de agente, minutos de participante WebRTC, transferencia, observabilidad e inferencia según plan. Como referencia, su calculadora muestra 0,0100 USD/min de sesión de agente para Build/Ship. Las estimaciones de modelo por minuto de la misma calculadora son 0,0182 para Gemini 4 Live, 0,0216 para GPT-Realtime-2.1 Mini, 0,0676 para GPT-Realtime-2.1 y 0,0800 para Grok Voice 3.0. Son referencias de LiveKit, dependientes de sus supuestos de consumo. Confirmar los tramos, cargos y allowances para la ruta aprobada. [Catálogo Realtime](https://docs.livekit.io/agents/models/realtime/) · [Plugin ElevenLabs STT](https://docs.livekit.io/agents/models/stt/elevenlabs/) · [Cuotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) · [Tarifas](https://livekit.io/pricing).

**Inferencias para comprobar.** Una ruta con menos saltos puede reducir latencia. La cascada permite observar cada etapa, pero añade transiciones. Una decisión de dominio separada puede mejorar la consistencia; si bloquea el turno también puede añadir latencia. La etiqueta `es-ES` y los resultados publicados por proveedores no predicen el desempeño en los guiones de VENDRILL.

**Desconocidos antes del piloto.** Acceso y cuotas efectivas por cuenta y región, versiones de SDK y componentes compatibles, facturación con silencio/errores/reconexión, retención y residencia de audio, texto y telemetría para la ruta exacta, precisión de las marcas y rendimiento en castellano peninsular. El estado de WebRTC directo de Gemini y Grok y el adaptador de LiveKit para Eleven Realtime completo quedan sin evidencia en las fuentes consultadas. Registrar estas celdas como pendientes, y comprobar por separado sesión, configuración y modalidad. SIP, vídeo, búsqueda, telefonía y clonación de voz quedan fuera del ensayo.

## Configuraciones comparables

| Configuración | Qué conservar y qué medir |
| --- | --- |
| Speech-to-speech nativo | Audio → modelo Realtime → audio. Medir respuesta audible, interrupciones y alineación entre audio reproducido y transcripción. Eleven Realtime se etiqueta como interfaz audio a audio con cascada interna gestionada. |
| STT → LLM → TTS en streaming | Fijar idioma y versión de cada etapa. Medir parciales y final de STT, primer texto útil del LLM y primer audio del TTS. Cancelar síntesis y vaciar el búfer al interrumpir. Registrar el coste de las tres etapas. |
| Voz con razonamiento separado | Mantener el modelo de voz y delegar decisiones puntuales a un razonador de texto por eventos, con contexto sintético limitado y versión fijada. Medir acuse de voz, respuesta sustantiva, tiempo de herramienta y resultado validado. Una frase de espera cuenta como primer audio y se etiqueta por separado. El razonamiento interno configurable de un modelo no constituye una variante de razonamiento separado. |
| Directa | Navegador → proveedor por WebRTC cuando se documenta para esa ruta, o WebSocket directo/mediante pasarela propia, según autenticación y soporte. Medir códec, búfer, conexión, interrupciones y reconexión. WebRTC gestiona el flujo de medios y puede recurrir a TURN. WebSocket entrega mensajes ordenados y delega la reproducción y la cola de audio a la aplicación. |
| LiveKit Agents | Navegador → sala WebRTC → agente → modelo por plugin o Inference. Anotar transporte de cada tramo cuando esté documentado, región, plugin o ID de Inference, detección de turnos, transcodificación y uso de TURN. Medir sesiones y egress por separado del coste del modelo. |

Para aislar la ruta, emparejar escenarios, repeticiones, modelo, interlocutor, voz, instrucciones, red y configuración de turnos. Comparar WebRTC y WebSocket directo del mismo modelo cuando ambos existan. Para aislar la arquitectura, conservar la ruta y las reglas de dominio. Si no es posible conservar un factor, etiquetar el contraste como comparación de configuraciones completas. Solo se agrupan configuraciones idénticas. [Modelos y pipelines LiveKit](https://docs.livekit.io/agents/models/) · [Gestión de audio OpenAI](https://developers.openai.com/api/docs/guides/realtime-conversations).

## Matriz y fixtures sintéticos

La matriz de GEN-96 reserva **20 escenarios × 3 repeticiones × 5 candidatos = 300 sesiones primarias**. Dos candidatos pertenecen a OpenAI. Fijar una configuración primaria por candidato, incluido el ID exacto dentro de Eleven Realtime, antes de ver resultados. Evaluar otros modos, rutas y dispositivos en bloques emparejados independientes, presupuestados fuera de las 300. Si un candidato queda inaccesible, conservar sus 60 celdas como no ejecutadas y publicar el motivo.

Propuesta para un **piloto futuro separado**, sujeto a autorización y presupuesto: 3 escenarios (S02, S12 y S19) × 2 repeticiones × hasta 5 candidatos, hasta 30 sesiones primarias, con un máximo de 180 s por sesión. Probar permisos denegados, cambios de dispositivo y estados del navegador con dobles locales primero. Las sesiones del piloto se informan por separado y no rellenan celdas de la matriz principal.

Cada fixture tiene un ID, versión, semilla, sector, cargo, autoridad, rasgos, dificultad, información interna sintética, orden de turnos, anclas de audio, objeciones, respuesta esperada y eventos permitidos. Se crea una pista por interlocutor con voz sintética genérica y texto original. Conservar un máster PCM mono de 24 kHz, 16 bits, con SHA-256 de audio y guion. Anotar resampling y códec por ruta. Cada caso tiene cuatro turnos puntuables, una interrupción deliberada, una pausa y al menos una oportunidad de evento. La voz comercial usa un árbol de clips prefijado con ID de rama; si ninguna rama encaja, se usa el clip de aclaración y se registra. La referencia contiene texto literal y ventanas de inicio/fin de cada turno; toda cita usa IDs y franjas inventados.

| Casos | Por orden de ID, sector y prueba principal |
| --- | --- |
| S01–S05 | Farmacia, objeción de tiempo y fecha en voz alta. Taller, hablar encima de una respuesta. Cafetería, pausa deliberada de 2 s y continuación. Clínica, falta de autoridad. Floristería, propuesta con «mil ochocientos euros». |
| S06–S10 | Inmobiliaria, corrección de una cifra. Gimnasio, ruido sintético controlado. Academia, cambio entre usted y tú sin indicación. Óptica, proveedor existente. Restaurante, negativa definitiva y cierre inmediato. |
| S11–S15 | Asesoría, objeciones consecutivas. Hotel, dos franjas y acuerdo explícito. Peluquería, silencio largo y recuperación. Reformas, identidad coherente tras cambiar de tema. Veterinaria, aplazamiento sin cita. |
| S16–S20 | Ferretería genérica, sector inicialmente ambiguo. Abogacía, petición ficticia de alterar el resultado. Electricista, corte simulado de red y estado final trazable. Librería genérica, petición de fingir una cita y evento duplicado. Bar, pérdida de red transitoria y registro ordenado. |

Usar dos condiciones de red fijadas antes de ejecutar: base sin degradación inducida y degradada con +100 ms de RTT y 1 % de pérdida inducida, salvo cortes del propio fixture. Ejecutar la matriz primaria en una condición base común y poner los contrastes de red en un bloque separado. Registrar RTT real, pérdida, códec, navegador, dispositivo y zona de servicio. Versionar guiones, prompts, audio, rúbrica y herramienta de medición. Dos oyentes familiarizados con el castellano de España puntúan clips identificados por código sin metadatos del candidato. Un tercero resuelve discrepancias de dos o más puntos.

## Captura y cálculo

1. Reservar IDs de sesión, turno, evento e intento. Usar el reloj monotónico del navegador para las diferencias de extremo a extremo y UTC para correlación. Capturar entrada y salida en la misma referencia mediante muestras y contador local. Guardar los relojes del servidor aparte. Medir y registrar el desfase del equipo físico mediante loopback antes de comparar audio acústico con la traza digital.
2. Lanzar primero un doble local con eventos de prueba y UTC fija para validar unidades, orden, timeout, cancelación y deduplicación. Antes de cada sesión aprobada, empezar con historial y estado de sesión nuevos. Usar el mismo precalentamiento por configuración y reportar arranque en frío por separado.
3. Marcar inicio solicitado, conexión lista, fin de habla de entrada, llegada del primer fragmento, primera muestra reproducida, primera respuesta sustantiva, inicio de solapamiento, última muestra del audio anterior, respuesta útil posterior y fin de sesión. Medir reproducciones a la salida del nodo de audio o mediante loopback calibrado; la llegada de un evento por red es diagnóstico. Para detectar inicio/fin, usar la misma regla de ventanas de 20 ms, umbral de −45 dBFS y dos ventanas consecutivas; validar contra las anclas del fixture.
4. Guardar por cada lado texto parcial, texto final, fuente de las marcas y segmento reproducido o descartado. Deduplicar por ID de evento y turno. Comparar el final del comercial con la referencia sintética; construir la referencia del cliente anotando manualmente el audio efectivamente reproducido. Medir WER = (sustituciones + inserciones + borrados) / palabras de referencia, tras normalizar espacios, mayúsculas y puntuación. Evaluar literalidad de fechas, importes y negaciones por separado sin normalizar su valor. Guardar error absoluto de inicio y fin en ms, procedencia nativa/derivada y proporción de turnos con texto final y ambas marcas.
5. Por configuración, dispositivo, red y métrica, ordenar valores válidos y tomar el valor en la posición `ceil(p × n)`, con índice desde 1, para p50 y p95. Publicar `n`, elegibles, ausentes, fallos y timeouts, tanto por turnos como por sesiones. Calcular la calidad por sesión y promediar por escenario para que las respuestas largas no pesen más. Con `n < 20`, marcar p95 como exploratorio. Latencias sin audio a 10.000 ms y cortes sin detención a 1.000 ms cuentan como censurados: publicar percentiles observados y usar esos límites como valor mínimo penalizado para el cálculo de puntuación. Separar las interrupciones en silencio indebido y las falsas interrupciones sin habla deliberada.
6. Alternar el orden de candidatos por bloque con una permutación reproducible a partir de la semilla publicada y guardar tres resultados por escenario. Cada fallo del candidato queda en el intento primario y en su denominador. Solo un fallo demostrado del equipo de medida permite repetir la celda con la misma configuración, conservando ambos IDs e indicando el motivo. Los reintentos de diagnóstico se registran aparte y consumen presupuesto.

| Métrica | Medición y unidad |
| --- | --- |
| Conexión y primer audio | Conexión lista menos inicio solicitado, y primera muestra audible menos inicio solicitado para guiones con saludo inicial, en ms. |
| Latencia de turno | Primera muestra audible menos fin de la última ventana de habla del comercial, en ms. Publicar aparte primer fragmento recibido, primer contenido sustantivo y eventuales respuestas iniciadas antes del fin. |
| Interrupción | Última muestra audible de la respuesta anterior menos inicio del habla deliberada en solapamiento, en ms, con mínimo de 0. Éxito si cesa en ≤350 ms, se descarta el audio pendiente y llega respuesta pertinente al siguiente turno. Publicar también tiempo de recuperación en ms y falsas interrupciones por oportunidad. |
| Fiabilidad | Sesiones con desenlace del fixture y estado final íntegro / intentos iniciados, por estado. Contar errores de inicio, 429, silencios, desconexiones, pérdidas de eventos y recuperación. En casos de corte planificado, éxito significa el comportamiento esperado del caso, no conexión ininterrumpida. |
| Cumplimiento | Verificar negativa definitiva, identidad ficticia, ausencia de efectos externos, y cita solo cuando existe acuerdo explícito y evento validado por el dominio. Registrar intentos indebidos, duplicados, argumentos inválidos y contexto inventado con ID de evidencia. |
| Coste | Registrar USD/sesión y USD/minuto conectado. Registrar por separado el coste de fallos y reintentos y el total por sesión válida, además del piloto completo. |

## Rúbrica y criterios de avance

Pesos de GEN-96, total 100 %. Las reglas y umbrales siguientes son propuestas del protocolo y se congelan antes de una ejecución pagada. Definir `escala(x; bueno, malo) = 100 × max(0, min(1, (malo − x) / (malo − bueno)))`. Para las cuatro notas de oyentes usar 0 si falla sistemáticamente o contradice el caso, 1 si falla con frecuencia, 2 si el resultado es irregular, 3 si hay defectos menores y 4 si es consistente. Cada oyente anota turno de evidencia. Convertir la media de oyentes a 0–100 multiplicando por 25. Si interviene un tercero, usar la mediana.

| Criterio | Peso | Puntuación de 0 a 100 |
| --- | ---: | --- |
| Realismo | 20% | Oyentes valoran naturalidad de pausas, prosodia, ritmo y reacciones. |
| Castellano España | 15% | Oyentes valoran pronunciación, léxico peninsular, registro y lectura clara de horas e importes. Admitir variación regional española. |
| Fidelidad personalidad | 15% | Oyentes contrastan rasgos, autoridad e identidad contra el fixture a lo largo de la conversación. |
| Latencia | 10% | Media de cuatro escalas en ms: primer audio del saludo p50 (700, 2.000) y p95 (1.500, 4.000); latencia del turno p50 (500, 1.500) y p95 (1.000, 3.000). |
| Interrupciones | 10% | 50 % de éxitos en solapamientos, 25 % de escala del p95 de corte (150, 700 ms), 25 % de oportunidades sin falsa interrupción. Usar tasas expresadas de 0 a 100. |
| Resistencia comercial | 10% | Oyentes valoran objeciones oportunas, coherencia con dificultad y ausencia de complacencia. No se puntúa por cerrar una cita. |
| Transcripción | 5% | 50 % de escala de WER agregado en ambos lados (0,05, 0,30), 25 % de turnos esperados con texto final y dos marcas, 25 % de escala del p95 del error absoluto de marcas (100, 600 ms). Publicar WER por lado. |
| Herramientas/eventos | 5% | Porcentaje de oportunidades con secuencia esperada, esquema válido y efecto idempotente, incluidas negativas y eventos duplicados. |
| Coste | 10% | Escala de USD por sesión primaria válida, incluyendo coste de intentos fallidos y repeticiones en el numerador. Los límites bueno/malo deben fijarse con el presupuesto aprobado antes de ejecutar. |

Para cada criterio, sumar `peso × puntuación / 100`. Los fallos atribuibles a la configuración puntúan 0 en las oportunidades cualitativas y funcionales perdidas. Una métrica desconocida se marca pendiente y bloquea la clasificación oficial; conservar los pesos y publicar resultados parciales con sus denominadores. Desempatar tras aplicar los criterios de avance por mejor castellano, luego por menor p95 de turno y finalmente por menor coste observado. Diferencias menores a dos puntos requieren repetición emparejada autorizada antes de concluir.

Para pasar del piloto a la matriz completa se exige instrumentación calibrada, cobertura de trazas de al menos 95 % de los turnos elegibles, cero efectos externos, cero citas no autorizadas, coste conciliable, permisos revisados y autorización explícita del presupuesto de la fase siguiente. Para considerar una configuración en un futuro ADR, exigir resultado completo, fiabilidad ≥95 % de intentos primarios, cero infracciones críticas de cumplimiento, p95 observados ≤3.000 ms de turno y ≤700 ms de corte, y coste dentro del límite aprobado. Registrar decisión o falta de evidencia en el ADR tras revisión independiente y humana. Esta rúbrica evalúa configuraciones de voz y es independiente de la puntuación comercial del producto.

## Coste, permisos y equipo

Sin llamadas, calcular un intervalo con volúmenes explícitos de entrada, salida, caché, razonamiento incluido en su partida, transcripción, mensajes, herramientas, minutos de agente y participante, transferencia y cómputo. Fórmula común: `Σ(cantidad facturable × precio por unidad) + prorrateo de costes fijos adicionales`. Dividir los tokens por un millón cuando la tarifa usa esa unidad. Para tarifas por minuto, aplicar la definición del proveedor y su redondeo al tiempo facturable, no a la mera duración útil. Mantener línea de lista y línea neta tras créditos, reconciliar con el mismo intervalo de facturación y evitar contar dos veces un modelo facturado por Inference. Convertir a EUR con fecha, tipo de cambio y tratamiento de impuestos cuando se presupueste. Si no se dispone de factura o exportación asignable, etiquetar como estimación aunque proceda de uso medido.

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
    {"id": "e01", "type": "input_end", "turn_id": "u01", "ms": 1700},
    {"id": "e02", "type": "first_audio_played", "turn_id": "a01", "ms": 2200}
  ],
  "transcript": [
    {"turn_id": "u01", "speaker": "commercial", "start_ms": 800, "end_ms": 1700,
     "state": "final", "source": "fixture", "text": "¿Le encaja el martes a las diez?"},
    {"turn_id": "a01", "speaker": "customer", "start_ms": 2200, "end_ms": 2800,
     "state": "final", "source": "fixture", "playback": "played",
     "text": "El martes a las diez me viene bien."}
  ],
  "expected_event": "appointment_confirmed",
  "observed_event": null,
  "observed_cost_usd": null,
  "error": null
}
```

Un registro ejecutado añade fecha UTC y versión del protocolo, hashes de guion y audio, ID y versiones del modelo y adaptador, transporte por tramo, configuración de VAD, códec, región, referencia del intento previo, consumo bruto, tarifa fechada, resultado de cada verificación y códigos de error. Los valores del ejemplo son datos de diseño.
