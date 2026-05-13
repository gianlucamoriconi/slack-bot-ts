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
                                 │ message / file_shared events
                                 │ (Socket Mode)
                                 ▼
                ┌──────────────────────────────────┐
                │      Slack Bolt SDK (index.js)   │
                │  - filtros: canal, channel_type, │
                │    authorized user (mismos en    │
                │    texto y en file_shared)       │
                │  - top-level: solo si bot no     │
                │    respondió antes (dedup)       │
                │  - thread: solo si bot participó,│
                │    no escaló y TS no se sumó     │
                │  - imagen: descarga + base64     │
                └────────────┬─────────────────────┘
                             │ text (+ optional image)
                             ▼
                ┌──────────────────────────────────┐
                │  ai/answerWithLLM.js             │
                │  - carga FAQ (en inglés)         │
                │  - arma system prompt + msg user │
                │  - llama Gemini 2.5 Flash        │
                │    (multimodal: texto + imagen)  │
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
- **Multilenguaje**: la FAQ está escrita en inglés como idioma "fuente" (más fácil mantener una sola versión curada). El modelo detecta el idioma del usuario (es/pt/en), traduce el contenido relevante al armar la respuesta, y mantiene URLs, nombres de canales (#tech-support), workflows (*Stats*, *Help with Issue*) y boards de Jira sin traducir. No hay routing manual.
- **Soporte de imágenes**: además de texto, el bot procesa imágenes subidas al canal (capturas de errores, pantallas del admin, etc.). El evento `file_shared` dispara el handler, descarga el archivo con el bot token, lo manda en base64 a Gemini junto con un prompt para que lo analice contra la FAQ.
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
│   ├── metrics.js                   # append a JSONL + dual-write a Sheets
│   ├── metricsSummary.js            # computeMetrics + formatSummary (compartido CLI/Slack)
│   └── sheetsClient.js              # cliente Google Sheets (FAQ + Interactions + Feedback)
├── scripts/
│   ├── metrics.js                   # imprime resumen (npm run metrics)
│   └── sheets-seed.js               # migra faq.json al Sheet (npm run sheets:seed)
├── metrics/                         # logs JSONL (no se commitean)
├── slack-app-manifest.yaml          # config completa de la Slack App (importable en api.slack.com)
└── migration/                       # CSVs exportados desde JSONL/FAQ (para importar a Sheets a mano)
```

---

## Cómo correr localmente

### Checklist mínimo para que el bot responda en `#tech-support`

- [ ] Slack App creada (lo más rápido: importar [`slack-app-manifest.yaml`](slack-app-manifest.yaml))
- [ ] App-Level Token generado (`xapp-...`) y app instalada en el workspace
- [ ] Bot invitado al canal: `/invite @nombre-del-bot` en `#tech-support`
- [ ] `db/subteamsMembers.json` actualizado con los user IDs autorizados (whitelist de TS)
- [ ] `.env` completo con las 4 variables obligatorias (3 tokens de Slack + `GEMINI_API_KEY`) y `CHANNEL_ID_TECH_SUPPORT`
- [ ] `npm install && npm start`

Lo que sigue es el detalle de cada paso.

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
| `GOOGLE_SHEET_ID` | ID del Sheet (de la URL: `docs.google.com/spreadsheets/d/{ID}/edit`). Opcional — sin esto, FAQ y métricas viven solo en disco. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Contenido del JSON del service account de Google Cloud (todo en una línea, con comillas simples afuera). Opcional. |

### 2. Crear y configurar la Slack App

**Camino rápido (recomendado): importar el manifest**

El repo incluye [`slack-app-manifest.yaml`](slack-app-manifest.yaml) con toda la config (scopes, slash commands, events, Socket Mode, Interactivity) ya definida. Para usarlo:

1. Andá a https://api.slack.com/apps.
2. *Create New App* → *From an app manifest*.
3. Seleccioná tu workspace → *Next*.
4. Pegá el contenido del archivo YAML → *Next* → *Create*.

Eso te crea la app con todo configurado en un solo paso.

**Pasos manuales adicionales** (no se pueden meter en el manifest):

a. **Generar el App-Level Token**. *Basic Information* → *App-Level Tokens* → *Generate Token and Scopes*. Name: `socket-mode`. Scope: `connections:write`. Generate. Te da un token `xapp-...` → eso es `SLACK_BOT_APP_LEVEL_TOKEN`.

b. **Instalar la app en el workspace**. *Install App* → *Install to Workspace*. Aprobá los scopes. El Bot User OAuth Token (`xoxb-...`) que te muestra es `SLACK_BOT_TOKEN`.

c. **Copiar el Signing Secret**. *Basic Information* → *App Credentials* → `Signing Secret`. Ese es `SLACK_SIGNING_SECRET`.

**Camino manual** (sin manifest):

Si preferís configurarlo a mano (o necesitás ajustar algo después de importar):

- **Bot Token Scopes mínimos**: `chat:write`, `users:read`, `users:read.email`, `usergroups:read`, `channels:history`, `groups:history`, `files:read`, `commands`. `groups:history` es necesario porque `#tech-support` es un canal **privado** (sin él, `app.message` no recibe los eventos de texto del canal); `files:read` es necesario para descargar las imágenes que los usuarios suben.
- **Si el bot solo va a operar en canales públicos** podés dropear `groups:history` para acotar el blast radius si el token leakea. También `im:history` y `mpim:history` (no incluidos arriba) se pueden dejar fuera salvo que quieras DMs.
- **Event Subscriptions** (Socket Mode habilitado): `message.channels`, `message.groups` (canales privados como `#tech-support`), `file_created`, `file_shared` (para imágenes).
- **Slash Commands**: registrar `/ts-bot-metrics` (descripción: *"Show bot activity summary"*; usage hint vacío). Con Socket Mode no requiere Request URL — Slack rutea el comando por la WebSocket existente.
- **Socket Mode**: ON.
- **Interactivity & Shortcuts**: ON (necesario para los botones de feedback y el slash command; con Socket Mode no requiere Request URL).
- Después agregar scopes o comandos: *Install App* → *Reinstall to Workspace* para que Slack los active.

### 3. Instalación

```bash
npm install
```

### 4. Levantar el bot

```bash
npm start          # producción
npm run dev        # con nodemon
```

### 5. Invitar el bot al canal

Una vez levantado el bot, hay que **agregarlo al canal donde tiene que escuchar** (típicamente `#tech-support`). Slack solo le manda eventos de canales donde el bot es miembro. Tres formas de hacerlo:

- **Desde el canal**: tipear `/invite @nombre-del-bot` en `#tech-support`. La forma más rápida.
- **Por menú**: click en el nombre del canal (arriba) → pestaña *Integrations* → *Add apps* → seleccionar la app del bot → *Add*.
- **Por miembros**: click en el nombre del canal → *Members* → *Add people* → buscar el bot user → *Add*.

Si la app no aparece en el autocompletar de `/invite`, fijate que esté instalada en el workspace (Slack App settings → *Install App*).

### 6. Datos manuales del workspace

Hay dos pedazos de información que **no vienen del manifest ni se autodescubren** — los tenés que conseguir vos del workspace y configurar a mano. Si no, el bot va a funcionar mal o de manera insegura.

**a. `CHANNEL_ID_TECH_SUPPORT` en `.env`** — ID del canal donde el bot escucha.

Cómo obtenerlo: en Slack click en el nombre del canal (header) → al final del modal aparece *"Channel ID"* → copiar (formato `C0XXXXXXXX`). Pegarlo en `.env` como `CHANNEL_ID_TECH_SUPPORT=C0XXXXXXXX`.

Sin esta variable seteada, **el bot responde en cualquier canal donde lo invites** — riesgo si alguien lo agrega por error a un canal sensible. Con la variable seteada, el bot ignora mensajes de cualquier canal que no sea ese ID. Defensa en profundidad.

**b. `db/subteamsMembers.json`** — whitelist de TS team.

Este archivo mapea los subteams de Slack (`tech-support-team`, `l3-support-engineers`, `ts-merchants`, `ts-consumers-ar`, `ts-consumers-br`, `ts-ecosystem`) a sus IDs y a la lista de user IDs miembros. Lo consume [authorizedUsers/subteamsValidation.js](authorizedUsers/subteamsValidation.js) para construir la whitelist `authorizedUsers`. Esa lista define quién:

- Puede ejecutar `/ts-bot-metrics`.
- "Toma la posta" en hilos (cuando uno de ellos escribe, el bot deja de responder en ese hilo).
- No dispara al bot al escribir en `#tech-support` (los TS no necesitan ayuda del bot).

Para refrescarlo cuando cambien los miembros de los subteams en Slack, hay scripts incluidos:

```bash
npm run getSubteams        # genera db/subteams.json — mapeo de nombres a IDs de subteam
npm run getSubteamMembers  # genera db/subteamsMembers.json — incluye los user IDs por team
```

Ambos requieren que `.env` tenga el `SLACK_BOT_TOKEN` ya configurado y la app instalada con scope `usergroups:read` (incluido en el manifest). Después de regenerar el archivo, **reiniciá el bot** para que tome los nuevos miembros — no hay refresco automático.

> ⚠️ Si el repo se clona en otro workspace (por ej. el handoff a Brasil), los user IDs de `subteamsMembers.json` **no aplican** — son IDs específicos del workspace de Tiendanube. Hay que correr los dos scripts en el workspace nuevo para regenerarlos antes del primer arranque.

Logs esperados:
```
Bot ejecutándose con Gemini.
[answer] ts=1715000000.001 tokens_in=42 tokens_out=87
[escalate] ts=1715000123.456 reason="La consulta es sobre un bug específico..."
[feedback] ts=1715000000.001 positive from=U01ABC2D3
```

### Externalizar FAQ y métricas a Google Sheets (opcional)

Por defecto la FAQ vive en `knowledge_base/faq.json` (en el repo) y las métricas en `metrics/*.jsonl` (locales al server). Para que el equipo entero pueda editar la FAQ sin tocar código y ver métricas en vivo, se puede mover todo a un Google Sheet privado.

**Setup en Google Cloud + Drive (una vez)**:

1. **Crear/usar un Google Cloud project** en https://console.cloud.google.com.
2. **Habilitar la Google Sheets API**: APIs & Services → Library → buscar "Google Sheets API" → Enable.
3. **Crear un service account**: IAM & Admin → Service Accounts → Create. Nombre sugerido: `slack-bot-tech-support`. No requiere roles a nivel project.
4. **Generar la JSON key**: click en el service account → Keys → Add Key → Create new key → JSON. Te baja un archivo.
5. **Crear el Sheet** en Google Drive (vacío). Anotá el ID que sale en la URL.
6. **Compartir el Sheet** con:
   - El email del service account (`client_email` en el JSON), permiso *Editor* — el bot escribe métricas.
   - TS team (Gianni, Rami, Mikas, etc.), permiso *Editor* — editan la FAQ.
   - Opcional: leads o resto del equipo como *Viewer* para que vean métricas.
7. **Setear envs** en `.env`:
   ```
   GOOGLE_SHEET_ID=...
   GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
   ```
8. **Migrar la FAQ actual al Sheet**:
   ```bash
   npm run sheets:seed
   ```
   Crea las tabs `FAQ`, `Interactions`, `Feedback` si no existen, sube las 12 entradas del `faq.json` con headers, e inicializa las tabs de métricas.

**Comportamiento del bot con Sheets activo**:

- Lee la FAQ desde la tab `FAQ` al startup (con cache en memoria). Si Sheets falla o está vacío, fallback automático a `knowledge_base/faq.json` local.
- Cada interacción top-level se appendea a la tab `Interactions` (fire-and-forget). Si Sheets falla, queda en `metrics/interactions.jsonl` local.
- Cada feedback (👍/👎) se appendea a la tab `Feedback` con permalink. Si falla, queda en `metrics/feedback.jsonl`.

**Cuándo NO usarlo**: si el bot procesa volumen alto (>60 mensajes/min sostenido), los rate limits de Sheets API empiezan a importar. En ese escenario conviene mover métricas a un store dedicado (BigQuery, Datadog) y dejar Sheets solo para FAQ.

### Métricas

Las interacciones top-level y los clicks de feedback se loguean en `metrics/*.jsonl` (y opcionalmente en Sheets, ver sección anterior). Hay dos formas de ver el resumen:

**Desde Slack (cualquier autorizado, en cualquier canal o en DM con el bot)**:

```
/ts-bot-metrics
```

Devuelve un mensaje ephemeral (solo lo ve quien lo pidió) con outcomes, satisfacción y tokens consumidos. Usuarios fuera de la whitelist `authorizedUsers` reciben un mensaje de rechazo.

**Desde la consola del server (CLI)**:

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

El handler de imágenes (`app.event('file_shared')`) aplica los mismos filtros (canal autorizado, channel_type vía `conversations.info`, y usuario autorizado) antes de procesar el archivo — política consistente entre texto e imagen.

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

1. **FAQ chica.** La base actual tiene 12 entradas curadas a partir del árbol de decisión existente. Cualquier consulta fuera de eso se escala — es el comportamiento deseado, pero limita la cobertura inicial.
2. **No hay vectorización.** Toda la FAQ se manda en cada request — viable mientras la FAQ sea chica y usemos Flash; a ~50+ entradas conviene migrar a Opción B con embeddings.
3. **Costo por mensaje.** Bajo con Gemini 2.5 Flash, pero no cero. Si el canal escala mucho, evaluar `gemini-2.5-flash-lite` o sumar caching de FAQ.
4. **Una nueva pregunta top-level es una conversación nueva.** Si el bot escaló un hilo y el usuario abre otro top-level con la misma duda, el bot lo trata como pregunta fresca (no recuerda haber escalado antes).
5. **Sin control de "responder solo si no hay humano en X minutos".** El bot responde inmediato — el doc original dejaba esa decisión abierta y la diferimos.
6. **Calidad de traducción no curada.** La FAQ está en inglés (idioma fuente); las respuestas en es/pt son traducciones on-the-fly del modelo. Para entradas críticas donde la traducción importa, evaluar curar versiones por idioma (ver Extensión LATAM).

---

## Funcionalidades

### 🤖 Respuestas Automáticas
- Responde consultas sobre procesos, accesos y herramientas usando la base de conocimiento
- Soporte para mensajes de texto e **imágenes**
- Reintento automático ante errores temporales de Gemini

### 🖼️ Soporte de Imágenes
El bot puede analizar imágenes subidas al canal:
- Capturas de pantalla de errores
- Interfaces de Tiendanube/Nuvemshop
- Mensajes de error técnicos

**Cómo usar:**
1. Sube una imagen al canal
2. El bot la analizará automáticamente
3. Recibirás una explicación técnica basada en la FAQ

**Nota:** Solo procesa imágenes (PNG, JPG, etc.), ignora otros tipos de archivos.

### 📊 Métricas y Feedback
- Comando `/ts-bot-metrics` para ver estadísticas del bot
- Sistema de feedback con botones 👍/👎 en cada respuesta
- Logs detallados de interacciones y errores

### 🔄 Reintentos Inteligentes
- Si Gemini tiene un pico de demanda (error 503), el bot espera 5 segundos y reintenta automáticamente
- Solo un reintento para no demorar demasiado
- Si falla nuevamente, escala al equipo humano

---

## Próximos pasos

Lo que no entró en el POC del día queda listado acá (regla del hackathon: nunca se descarta, se documenta).

### Cobertura de conocimiento
- **Opción B — RAG con embeddings.** Migrar `faq.json` a una base vectorial (Supabase Vector / Pinecone / FAISS local). Justificado a partir de ~50 entradas o cuando los costos de prompt caching dejen de compensar.
- **Importar histórico de `#tech-support`.** Procesar los CSVs de `slack_messages_*.csv` para generar entradas de FAQ a partir de hilos resueltos por humanos.
- **Comando `/faq agregar [pregunta] [respuesta]`** para que el equipo sume entradas sin tocar código.

### Calidad de respuesta
- **Confianza explícita.** Pedirle al modelo que devuelva `confidence: 0-1` y escalar bajo cierto umbral, no solo cuando dice `ESCALATE`.
- **Citas** a la entrada de FAQ usada (ID y topic) para auditoría.
- **Dashboard sobre el feedback existente.** Hoy el feedback 👍/👎 se loguea en `metrics/feedback.jsonl` (y opcionalmente Sheets); falta una vista agregada por entrada de FAQ para detectar entradas con baja satisfacción.

### Producto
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

1. **Idioma**: el system prompt ya instruye al modelo a detectar el idioma del usuario (es/pt/en) y responder igual, manteniendo URLs, nombres de canales y workflows sin traducir. No requiere cambios.
2. **Knowledge base curada por idioma** (si hace falta): hoy la FAQ está en inglés "fuente" y el modelo traduce al vuelo según el idioma del usuario. Si en alguna entrada crítica la traducción no es buena, podemos pasar a un formato `{ id, topic, question_es, question_pt, question_en, answer_es, answer_pt, answer_en }` o duplicar entradas con campo `lang`, y curar solo las versiones que importen.
3. **Canal equivalente en BR**: replicar la app Slack en el workspace de Brasil (mismo código, mismas envs) y apuntar a `#tech-support-br` (o equivalente). El handler ya es agnóstico al canal.
4. **Subteams BR**: agregar IDs de subteams brasileños a `db/subteamsMembers.json`. Ver `utils/getSubteams.js` y `utils/getSubteamMembers.js` (helpers ya existentes).
5. **Whitelist de usuarios BR**: actualizar `authorizedUsers/subteamsValidation.js` con los user/subteam IDs del equipo de TS-BR para que el bot no les responda.
6. **Punto de contacto del POC**: Gianni / Rami (este equipo) durante mayo 2026; después, dueño definido por el handoff de Mikas.

