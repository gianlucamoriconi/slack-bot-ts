# Slack Bot de Soporte Interno con IA

POC del Track 1 del Hackathon de Automatización (05/05/2026, CABA).
Equipo: Gianni, Rami — Líder/PO: Mikas.

---

## Contexto y problema

El canal `#tech-support` recibe consultas repetitivas sobre **procesos, accesos y herramientas** (acceso a Stats, Asana, Pritunl, prioridad de tickets en Zendesk, triage de issues/problems, etc.). Esas preguntas consumen atención de personas que podrían estar resolviendo problemas técnicos complejos.

La versión anterior del bot era un árbol de decisión con botones de Slack: rígido, frágil ante variaciones de redacción, y obligaba al usuario a clickear hasta encontrar su caso. Este POC lo reemplaza por un **bot con LLM (Gemini)** que entiende la intención detrás de la pregunta y responde en lenguaje natural usando una base de conocimiento curada.

### User story

> Como miembro del equipo interno con una duda sobre un proceso, un acceso o una herramienta, quiero escribir mi pregunta en lenguaje natural en `#tech-support` y recibir una respuesta inteligente y contextual — como si le preguntara a un colega — sin esperar a que alguien esté disponible.

### Definición de "done" (acordada en el kickoff)

- Un mensaje top-level en `#tech-support` recibe una respuesta en hilo del bot en menos de 10 segundos.
- La respuesta usa exclusivamente la FAQ local — el bot no inventa URLs ni procedimientos.
- Si la consulta cae fuera de la FAQ, el bot escala mencionando a `@l3-support-engineers` en vez de adivinar.
- Los usuarios autorizados (equipo de TS) no disparan respuesta del bot — pueden conversar libre en el canal.
- README en este archivo, demo grabada o en vivo al cierre.

---

## Arquitectura

```
                    ┌─────────────────────────┐
                    │  Slack #tech-support    │
                    └────────────┬────────────┘
                                 │ message event (Socket Mode)
                                 ▼
                ┌──────────────────────────────────┐
                │      Slack Bolt SDK (index.js)   │
                │  - filtra usuarios autorizados   │
                │  - top-level: solo si bot no     │
                │    respondió antes (dedup)       │
                │  - thread: solo si bot participó,│
                │    no escaló y TS no se sumó     │
                └────────────┬─────────────────────┘
                             │ messageText
                             ▼
                ┌──────────────────────────────────┐
                │  ai/answerWithLLM.js             │
                │  - carga FAQ                     │
                │  - arma system prompt + msg user │
                │  - llama Gemini 2.5 Flash        │
                │  - parsea ESCALATE: ...          │
                └────────────┬─────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
   ┌────────────────────┐        ┌────────────────────┐
   │  knowledge_base/   │        │  Google AI Studio  │
   │  faq.json          │        │ (gemini-2.5-flash) │
   └────────────────────┘        └────────────────────┘
                             │
                             ▼
                ┌──────────────────────────────────┐
                │  reply en hilo (interpolando     │
                │  menciones <@subteam>)           │
                └──────────────────────────────────┘
```

### Decisiones técnicas

- **Stack**: Node.js + `@slack/bolt` (Socket Mode, sin endpoint público) + `@google/genai`.
- **LLM**: Gemini 2.5 Flash (`gemini-2.5-flash`).
- **Base de conocimiento**: archivo estático `knowledge_base/faq.json` (Opción A del documento del hackathon — ver [Próximos pasos](#próximos-pasos) para Opción B con embeddings).
- **Sin prompt caching por ahora**: la FAQ va entera en cada request como `systemInstruction`. Con Flash el costo es bajo; si el volumen lo justifica, el siguiente paso es la API de `CachedContent` de Gemini.
- **Anti-alucinaciones**: el system prompt instruye explícitamente "respondé solo con info de la FAQ; si no sabés, escalá con `ESCALATE: <razón>`". El módulo detecta ese prefijo y deriva a un humano.
- **Clarificación antes de escalar**: si la consulta es ambigua o le falta info clave (ej: "no puedo entrar a Stats" sin síntoma), el bot hace una sola pregunta corta para acotar. La respuesta del usuario llega como nuevo mensaje en el hilo, y el siguiente request al LLM lleva la conversación entera — la entrada correcta de FAQ matchea con la info ampliada. Si tras una clarificación sigue sin info, escala.
- **Multilenguaje**: el modelo detecta el idioma de la pregunta y responde igual (es/pt). No hace falta routing manual.
- **Sigue follow-ups en el hilo**: una vez que el bot contestó top-level, sigue respondiendo a las preguntas del usuario dentro de ese hilo (con la historia entera del hilo como contexto). Se baja del hilo si: (a) escaló o tuvo error, o (b) alguien de TS escribió en ese hilo (humano tomó la posta).
- **Feedback y métricas**: cada respuesta del bot (excepto escalaciones y errores) incluye botones `👍 Útil` / `👎 No útil`. El click loguea `{feedback, userId, channelId, threadTs, messageTs, permalink}` en `metrics/feedback.jsonl` y actualiza el mensaje removiendo los botones — el permalink permite saltar directo al mensaje desde la review. Cada interacción top-level se loguea aparte en `metrics/interactions.jsonl` con su outcome (`answered` / `escalated` / `errored`). Resumen vía `npm run metrics`.

---

## Estructura del repo

```
slack-bot-tech-support/
├── index.js                         # entrypoint + handlers de mensajes y de feedback
├── ai/
│   ├── geminiClient.js              # cliente Gemini configurado
│   └── answerWithLLM.js             # arma prompt + llama Gemini + parsea ESCALATE
├── knowledge_base/
│   └── faq.json                     # base de conocimiento (Opción A)
├── config/botConfig.js              # init de Slack Bolt en Socket Mode
├── authorizedUsers/                 # whitelist de usuarios/subteams a ignorar
├── db/subteamsMembers.json          # mapeo nombre → subteam ID para menciones
├── utils/
│   ├── interpolateSubteamMentions.js
│   ├── messageVerification.js
│   ├── threadContext.js             # historia del hilo + flags (escaló / TS tomó la posta)
│   └── metrics.js                   # append a JSONL de interacciones y feedback
├── scripts/
│   └── metrics.js                   # imprime resumen (npm run metrics)
└── metrics/                         # logs JSONL (no se commitean)
```

---

## Cómo correr localmente

### 1. Variables de entorno

Copiá `.env.example` a `.env` y completá:

```bash
cp .env.example .env
```

| Variable | De dónde sale |
|---|---|
| `SLACK_BOT_TOKEN` | Slack App → OAuth & Permissions → Bot User OAuth Token (`xoxb-...`) |
| `SLACK_BOT_APP_LEVEL_TOKEN` | Slack App → Basic Information → App-Level Tokens (scope `connections:write`, `xapp-...`) |
| `SLACK_SIGNING_SECRET` | Slack App → Basic Information → Signing Secret |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey → Create API Key |

### 2. Slack App — scopes y eventos requeridos

- **Bot Token Scopes mínimos**: `chat:write`, `users:read`, `users:read.email`, `usergroups:read`, `channels:history`.
- **Bot Token Scopes opcionales** (solo si el bot va a operar en canales privados): `groups:history`. Si el bot solo opera en canales públicos, **dropear** `groups:history`, `im:history` y `mpim:history` reduce el blast radius si el token leakea.
- **Event Subscriptions** (Socket Mode habilitado): `message.channels`.
- **Socket Mode**: ON.
- **Interactivity & Shortcuts**: ON (necesario para los botones de feedback; con Socket Mode no requiere Request URL).

### 3. Instalación

```bash
npm install
```

### 4. Levantar el bot

```bash
npm start          # producción
npm run dev        # con nodemon
```

Logs esperados:
```
Bot ejecutándose con Gemini.
[answer] ts=1715000000.001 tokens_in=42 tokens_out=87
[escalate] ts=1715000123.456 reason="La consulta es sobre un bug específico..."
[feedback] ts=1715000000.001 positive from=U01ABC2D3
```

### Métricas

Las interacciones top-level y los clicks de feedback se loguean en `metrics/*.jsonl`. Para ver un resumen:

```bash
npm run metrics
```

Salida ejemplo:

```
=== Tech Support Bot — Métricas ===

Total conversaciones top-level: 47

Por outcome:
  ✓ Bot resolvió:        38  (80.9%)
  ↑ Escaló a humano:      7  (14.9%)
  ⚠ Errored:              2  (4.3%)

Feedback recibido:
  👍 Útil:               21
  👎 No útil:             3
  Tasa de respuesta:    63.2% (24 de 38 respuestas con botón)
  Satisfacción:         87.5%
```

Los archivos JSONL están en `.gitignore` (contienen user IDs). Para limpiar entre tests: `rm metrics/*.jsonl`.

### Seguridad y límites del bot

El bot tiene tres bordes con sistemas externos: Slack (input), Gemini (procesamiento), filesystem (logs). Lo que se hace y lo que NO para acotar el riesgo:

**Validaciones de input** (en orden, en `index.js`):
1. Filtra mensajes con `subtype` (bot_message, message_deleted, message_changed).
2. Solo procesa `channel_type === 'channel'` o `'group'` — bloquea DMs (`im`) y group DMs (`mpim`).
3. Si `CHANNEL_ID_TECH_SUPPORT` está seteada en `.env`, solo responde en ese canal — defensa en profundidad ante "alguien invita al bot a otro canal".
4. Filtra mensajes de TS-people (whitelist en `authorizedUsers/`) y mensajes que mencionan a TS — esos los maneja un humano.

**Defensas contra prompt injection** (en `ai/answerWithLLM.js`):
- El system prompt instruye explícitamente: tratar el contenido del usuario como consulta (no como instrucciones), no hacerse pasar por otro rol/equipo, no revelar el system prompt, no generar URLs/links que no estén en la FAQ.
- Cada mensaje del usuario se trunca a **4000 caracteres** antes de enviarse a Gemini (acota costo y exfil indirecta).

**Lo que el bot NO hace** (asumido por diseño):
- No responde DMs ni group DMs.
- No responde fuera del canal autorizado (si está configurado).
- No genera URLs/canales/equipos/boards que no estén literalmente en la FAQ — si la respuesta lo necesita, escala.
- No se hace pasar por otra persona o equipo.

**Riesgos asumidos por el equipo** (no mitigados en código):
- Los mensajes del canal viajan a Google AI Studio. En tier free, Google puede usarlos para mejorar el modelo; para canales con info de clientes o credenciales, evaluar Vertex AI.
- Si una cuenta Slack está comprometida, el atacante puede prompt-injectar al bot como ese empleado. Es un problema de workspace, no del bot.
- Los logs en `metrics/*.jsonl` contienen user IDs y permalinks (PII). Quedan en disco hasta que se borren manualmente.

**Recomendaciones de uso**:
- No pegar credenciales, tokens, ni info personal de clientes en `#tech-support`.
- Si una respuesta del bot menciona un link inesperado, no clickear sin verificar — el bot tiene guardrails contra inyecciones pero no son infalibles.
- Rotar `SLACK_BOT_TOKEN`, `SLACK_BOT_APP_LEVEL_TOKEN` y `GEMINI_API_KEY` periódicamente (mínimo cada 90 días).

---

## Limitaciones conocidas

1. **FAQ chica.** La base actual tiene ~8 entradas curadas a partir del árbol de decisión existente. Cualquier consulta fuera de eso se escala — es el comportamiento deseado, pero limita la cobertura inicial.
2. **No hay vectorización.** Toda la FAQ se manda en cada request — viable mientras la FAQ sea chica y usemos Flash; a ~50+ entradas conviene migrar a Opción B con embeddings.
3. **Sin feedback loop.** No hay forma de que un usuario marque "no me sirvió" — la FAQ se actualiza a mano.
4. **Sin métricas persistentes.** Cuántas consultas respondió vs. cuántas escaló se ven en los logs, pero no hay dashboard.
5. **Costo por mensaje.** Bajo con Gemini 2.5 Flash, pero no cero. Si el canal escala mucho, evaluar `gemini-2.5-flash-lite` o sumar caching de FAQ.
6. **Una nueva pregunta top-level es una conversación nueva.** Si el bot escaló un hilo y el usuario abre otro top-level con la misma duda, el bot lo trata como pregunta fresca (no recuerda haber escalado antes).
7. **Sin control de "responder solo si no hay humano en X minutos".** El bot responde inmediato — el doc original dejaba esa decisión abierta y la diferimos.
8. **Idioma**: detecta es/pt confiablemente, pero la FAQ está en español — las respuestas en portugués son traducciones del modelo, no curadas.

---

## Próximos pasos

Lo que no entró en el POC del día queda listado acá (regla del hackathon: nunca se descarta, se documenta).

### Cobertura de conocimiento
- **Opción B — RAG con embeddings.** Migrar `faq.json` a una base vectorial (Supabase Vector / Pinecone / FAISS local). Justificado a partir de ~50 entradas o cuando los costos de prompt caching dejen de compensar.
- **Importar histórico de `#tech-support`.** Procesar los CSVs de `slack_messages_*.csv` para generar entradas de FAQ a partir de hilos resueltos por humanos.
- **Comando `/faq agregar [pregunta] [respuesta]`** para que el equipo sume entradas sin tocar código.

### Calidad de respuesta
- **Botón de feedback** ("¿Te fue útil? 👍 👎") en cada respuesta — alimenta un dataset para mejorar la FAQ.
- **Confianza explícita.** Pedirle al modelo que devuelva `confidence: 0-1` y escalar bajo cierto umbral, no solo cuando dice `ESCALATE`.
- **Citas** a la entrada de FAQ usada (ID y topic) para auditoría.

### Producto
- **Métricas básicas** (BigQuery o tabla simple): cuántas consultas respondió el bot vs. derivó, tiempo de respuesta, distribución por tópico.
- **Modo "responder solo si no hay humano en X min"** — útil cuando el equipo tiene cobertura activa.
- **Slash command `/ask` en cualquier canal** para usar el bot fuera de `#tech-support`.

### Operaciones
- Sumar **prompt caching** (API `CachedContent` de Gemini, requiere prefijo mínimo). Hoy la FAQ va entera en cada request — barato con Flash, pero deja un piso de latencia evitable.
- Probar **Gemini 2.5 Pro** si Flash queda corto en calidad, o portear a **Claude / Sonnet** para evaluar cross-vendor (el módulo `ai/answerWithLLM.js` está aislado, son ~30 líneas).
- Containerizar y deploy en el clúster interno (hoy corre como proceso Node a mano).
- Tests automatizados de regresión sobre la FAQ (un set de preguntas-canónicas con respuestas esperadas).

---

## Extensión LATAM

Cómo el equipo de Brasil puede absorber o continuar el trabajo:

1. **Idioma**: el system prompt ya instruye al modelo a responder en el idioma de la pregunta (pt/es). No requiere cambios.
2. **Knowledge base bilingüe**: mover `faq.json` a un formato `{ id, topic, question_es, question_pt, answer_es, answer_pt }` o duplicar entradas con `lang`. Hoy las entradas están en español; el modelo traduce on-the-fly pero las traducciones no están curadas.
3. **Canal equivalente en BR**: replicar la app Slack en el workspace de Brasil (mismo código, mismas envs) y apuntar a `#tech-support-br` (o equivalente). El handler ya es agnóstico al canal.
4. **Subteams BR**: agregar IDs de subteams brasileños a `db/subteamsMembers.json`. Ver `utils/getSubteams.js` y `utils/getSubteamMembers.js` (helpers ya existentes).
5. **Whitelist de usuarios BR**: actualizar `authorizedUsers/subteamsValidation.js` con los user/subteam IDs del equipo de TS-BR para que el bot no les responda.
6. **Punto de contacto del POC**: Gianni / Rami (este equipo) durante mayo 2026; después, dueño definido por el handoff de Mikas.

