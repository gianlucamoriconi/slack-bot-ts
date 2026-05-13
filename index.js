import fs from 'fs';
import path from 'path';
import { app } from './config/botConfig.js';
import { isAuthorizedUser, messageContainsMentionToAuthorizedUser } from './utils/messageVerification.js';
import { getThreadContext } from './utils/threadContext.js';
import { interpolateSubteamMentions } from './utils/interpolateSubteamMentions.js';
import { answerWithLLM } from './ai/answerWithLLM.js';
import { logInteraction, logFeedback } from './utils/metrics.js';
import { computeMetrics, formatSummary } from './utils/metricsSummary.js';
import { isSheetsConfigured } from './utils/sheetsClient.js';

const subteams = JSON.parse(fs.readFileSync(path.resolve('db/subteamsMembers.json'), 'utf-8'));

const ALLOWED_CHANNEL_ID = process.env.CHANNEL_ID_TECH_SUPPORT;
const ALLOWED_CHANNEL_TYPES = new Set(['channel', 'group']);

const ESCALATION_TEMPLATE = '<@l3-support-engineers> esta consulta necesita ayuda humana.';
const ERROR_TEMPLATE = '<@l3-support-engineers> tuve un problema procesando la consulta — pueden revisarla?';

function buildReply(body, userId, isFirstResponse) {
    return isFirstResponse ? `Hola, <@${userId}>!\n${body}` : body;
}

function feedbackBlocks(answerText) {
    return [
        { type: 'section', text: { type: 'mrkdwn', text: answerText } },
        {
            type: 'actions',
            block_id: 'feedback',
            elements: [
                { type: 'button', action_id: 'feedback_positive', text: { type: 'plain_text', text: '👍 Útil', emoji: true }, value: 'positive' },
                { type: 'button', action_id: 'feedback_negative', text: { type: 'plain_text', text: '👎 No útil', emoji: true }, value: 'negative' },
            ],
        },
    ];
}

app.message(async ({ message, say }) => {
    console.log(`[msg:received] channel=${message.channel} channel_type=${message.channel_type} user=${message.user} ts=${message.ts} thread_ts=${message.thread_ts || '-'} subtype=${message.subtype || '-'} text="${(message.text || '').slice(0, 80)}"`);

    if (message.subtype && ['bot_message', 'message_deleted', 'message_changed'].includes(message.subtype)) {
        console.log(`[msg:skip] subtype=${message.subtype}`);
        return;
    }

    // Solo procesamos canales públicos/privados — bloquea DMs y group DMs
    if (!ALLOWED_CHANNEL_TYPES.has(message.channel_type)) {
        console.log(`[msg:skip] channel_type='${message.channel_type}' no está en {channel,group}`);
        return;
    }

    // Si hay channel allowlist configurado, restringir al canal autorizado
    if (ALLOWED_CHANNEL_ID && message.channel !== ALLOWED_CHANNEL_ID) {
        console.log(`[msg:skip] channel ${message.channel} != ALLOWED_CHANNEL_ID ${ALLOWED_CHANNEL_ID}`);
        return;
    }

    const threadId = message.thread_ts || message.ts;
    const channelId = message.channel;
    const messageText = message.text || '';
    const userId = message.user;

    if (isAuthorizedUser(userId) || messageContainsMentionToAuthorizedUser(messageText.toLowerCase())) {
        console.log(`[msg:skip] user=${userId} es authorized o el texto menciona a TS`);
        return;
    }

    const ctx = await getThreadContext(channelId, threadId, { isAuthorized: isAuthorizedUser });
    console.log(`[msg:ctx] botEngaged=${ctx.botEngaged} hasEscalated=${ctx.hasEscalated} humanTookOver=${ctx.humanTookOver} convLen=${ctx.conversation.length}`);

    if (message.thread_ts) {
        if (!ctx.botEngaged) { console.log('[msg:skip] thread reply pero bot no participó'); return; }
        if (ctx.hasEscalated) { console.log('[msg:skip] thread ya escalado'); return; }
        if (ctx.humanTookOver) { console.log('[msg:skip] thread con TS adentro (humano tomó la posta)'); return; }
    } else {
        if (ctx.botEngaged) { console.log('[msg:skip] top-level dedup (ya respondimos antes)'); return; }
    }

    console.log(`[msg:processing] ts=${threadId} → llamando al LLM`);

    const isFirstResponse = !message.thread_ts;
    const baseLog = { threadTs: threadId, channelId, userId };

    try {
        const result = await answerWithLLM(ctx.conversation);

        if (result.escalate) {
            const body = interpolateSubteamMentions(ESCALATION_TEMPLATE, subteams);
            await say({ text: buildReply(body, userId, isFirstResponse), thread_ts: threadId });
            console.log(`[escalate] ts=${threadId} reason="${result.reason}"`);
            if (isFirstResponse) logInteraction({ ...baseLog, outcome: 'escalated', reason: result.reason });
            return;
        }

        const body = interpolateSubteamMentions(result.answer, subteams);
        const text = buildReply(body, userId, isFirstResponse);
        await say({ text, thread_ts: threadId, blocks: feedbackBlocks(text) });
        console.log(`[answer] ts=${threadId} tokens_in=${result.usage?.input ?? '?'} tokens_out=${result.usage?.output ?? '?'}`);
        if (isFirstResponse) {
            logInteraction({
                ...baseLog,
                outcome: 'answered',
                tokensIn: result.usage?.input ?? 0,
                tokensOut: result.usage?.output ?? 0,
            });
        }
    } catch (err) {
        console.error('Error en answerWithLLM:', err);
        const body = interpolateSubteamMentions(ERROR_TEMPLATE, subteams);
        await say({ text: buildReply(body, userId, isFirstResponse), thread_ts: threadId });
        if (isFirstResponse) logInteraction({ ...baseLog, outcome: 'errored', error: String(err.message || err) });
    }
});

app.action(/^feedback_(positive|negative)$/, async ({ body, ack, client }) => {
    await ack();
    const action = body.actions[0];
    const feedback = action.value;
    const userId = body.user.id;
    const channelId = body.channel.id;
    const messageTs = body.message.ts;
    const threadTs = body.message.thread_ts || messageTs;

    let permalink = null;
    try {
        const res = await client.chat.getPermalink({ channel: channelId, message_ts: messageTs });
        permalink = res.permalink;
    } catch (err) {
        console.error('No se pudo obtener el permalink del mensaje:', err);
    }

    logFeedback({ feedback, userId, channelId, threadTs, messageTs, permalink });
    console.log(`[feedback] ts=${threadTs} ${feedback} from=${userId} link=${permalink ?? '(sin link)'}`);

    const ackText = feedback === 'positive'
        ? '_Gracias por el feedback ✓_'
        : '_Gracias por el feedback. Vamos a revisar la respuesta._';

    const originalText = body.message.text || '';
    const newText = `${originalText}\n\n${ackText}`;

    try {
        await client.chat.update({
            channel: channelId,
            ts: messageTs,
            text: newText,
            blocks: [{ type: 'section', text: { type: 'mrkdwn', text: newText } }],
        });
    } catch (err) {
        console.error('Error actualizando mensaje con feedback:', err);
    }
});

async function findFileMessageThreadTs(client, channelId, file) {
    try {
        const shares = file?.shares;
        if (shares) {
            const privateShares = shares.private?.[channelId];
            const publicShares = shares.public?.[channelId];
            const shareList = privateShares || publicShares;
            if (Array.isArray(shareList) && shareList.length > 0) {
                return shareList[0].ts;
            }
        }

        const response = await client.conversations.history({ channel: channelId, limit: 50 });
        const message = response.messages?.find(msg => msg.files?.some(item => item.id === file.id));
        return message?.ts;
    } catch (err) {
        console.error('[file:thread] No se pudo buscar el mensaje del archivo:', err);
        return undefined;
    }
}

app.event('file_shared', async ({ event, client }) => {
    console.log(`[file:shared] file_id=${event.file_id} channel=${event.channel_id} user=${event.user_id}`);

    if (ALLOWED_CHANNEL_ID && event.channel_id !== ALLOWED_CHANNEL_ID) {
        console.log(`[file:skip] channel ${event.channel_id} != ALLOWED_CHANNEL_ID ${ALLOWED_CHANNEL_ID}`);
        return;
    }

    if (isAuthorizedUser(event.user_id)) {
        console.log(`[file:skip] user=${event.user_id} es authorized`);
        return;
    }

    let threadTs;
    try {
        const channelInfo = await client.conversations.info({ channel: event.channel_id });
        const channelType = channelInfo.channel?.is_channel ? 'channel'
            : channelInfo.channel?.is_group ? 'group'
            : channelInfo.channel?.is_im ? 'im'
            : channelInfo.channel?.is_mpim ? 'mpim'
            : 'unknown';
        if (!ALLOWED_CHANNEL_TYPES.has(channelType)) {
            console.log(`[file:skip] channel_type='${channelType}' no está en {channel,group}`);
            return;
        }

        // Obtener detalles del archivo
        const fileInfo = await client.files.info({ file: event.file_id });
        const file = fileInfo.file;

        // Solo procesar imágenes
        if (!file.mimetype?.startsWith('image/')) {
            console.log(`[file:skip] no es imagen: ${file.mimetype}`);
            return;
        }

        const channelId = event.channel_id;
        threadTs = await findFileMessageThreadTs(client, channelId, file);

        if (!threadTs) {
            console.log('[file:skip] No se encontró el mensaje original del archivo para responder en hilo. No envío mensaje top-level.');
            return;
        }

        // Descargar la imagen
        const imageResponse = await fetch(file.url_private, {
            headers: {
                'Authorization': `Bearer ${process.env.SLACK_BOT_TOKEN}`
            }
        });

        if (!imageResponse.ok) {
            console.error('[file:error] No se pudo descargar imagen:', imageResponse.status);
            return;
        }

        const imageBuffer = await imageResponse.arrayBuffer();
        const imageBase64 = Buffer.from(imageBuffer).toString('base64');
        const imageDataUrl = `data:${file.mimetype};base64,${imageBase64}`;

        // Crear contenido para Gemini con imagen + contexto
        const conversation = [{
            role: 'user',
            text: 'Analiza esta imagen y explica qué ves. Si es un error, captura de pantalla, o algo relacionado con procesos de Tiendanube/Nuvemshop, dame una explicación técnica.',
            image: imageDataUrl
        }];

        console.log(`[file:processing] Procesando imagen ${file.name} (${file.size} bytes) thread_ts=${threadTs}`);

        const result = await answerWithLLM(conversation);

        if (result.escalate) {
            const body = interpolateSubteamMentions(ESCALATION_TEMPLATE, subteams);
            await client.chat.postMessage({
                channel: channelId,
                text: buildReply(body, event.user_id, true),
                thread_ts: threadTs,
            });
            console.log(`[file:escalate] thread_ts=${threadTs} reason="${result.reason}"`);
        } else {
            const body = interpolateSubteamMentions(result.answer, subteams);
            const text = buildReply(body, event.user_id, true);
            await client.chat.postMessage({
                channel: channelId,
                text,
                thread_ts: threadTs,
                blocks: feedbackBlocks(text),
            });
            console.log(`[file:answer] thread_ts=${threadTs} tokens_in=${result.usage?.input ?? '?'} tokens_out=${result.usage?.output ?? '?'}`);
        }

    } catch (error) {
        console.error('[file:error] Error procesando archivo:', error);
        const body = interpolateSubteamMentions(ERROR_TEMPLATE, subteams);
        if (threadTs) {
            try {
                await client.chat.postMessage({
                    channel: event.channel_id,
                    text: buildReply(body, event.user_id, true),
                    thread_ts: threadTs,
                });
            } catch (postError) {
                console.error('[file:error] No se pudo enviar mensaje de error:', postError);
            }
        } else {
            console.log('[file:error] No se encontró thread_ts. No envío mensaje top-level.');
        }
    }
});

app.command('/ts-bot-metrics', async ({ command, ack, respond }) => {
    await ack();

    if (!isAuthorizedUser(command.user_id)) {
        await respond({
            response_type: 'ephemeral',
            text: 'Only the Tech Support team can view metrics.',
        });
        console.log(`[metrics:reject] user=${command.user_id}`);
        return;
    }

    try {
        const summary = formatSummary(computeMetrics());
        await respond({ response_type: 'ephemeral', text: summary });
        console.log(`[metrics:served] user=${command.user_id}`);
    } catch (err) {
        console.error('Error sirviendo /ts-bot-metrics:', err);
        await respond({
            response_type: 'ephemeral',
            text: `Could not read metrics: ${err.message}`,
        });
    }
});

app.client.on('disconnect', async () => {
    console.log('Bot desconectado, reintentando en 5s...');
    setTimeout(async () => {
        try {
            await app.start();
            console.log('Bot reconectado.');
        } catch (error) {
            console.error('Reconexión falló:', error);
        }
    }, 5000);
});

(async () => {
    try {
        await app.start();
        const storage = isSheetsConfigured()
            ? 'Sheets + JSONL local (fallback)'
            : 'JSONL local';
        console.log(`Bot ejecutándose con Gemini. Storage: ${storage}.`);
    } catch (error) {
        console.error('Error al iniciar el bot:', error);
        process.exit(1);
    }
})();
