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
    if (message.subtype && ['bot_message', 'message_deleted', 'message_changed'].includes(message.subtype)) return;

    // Solo procesamos canales públicos/privados — bloquea DMs y group DMs
    if (!ALLOWED_CHANNEL_TYPES.has(message.channel_type)) return;

    // Si hay channel allowlist configurado, restringir al canal autorizado
    if (ALLOWED_CHANNEL_ID && message.channel !== ALLOWED_CHANNEL_ID) return;

    const threadId = message.thread_ts || message.ts;
    const channelId = message.channel;
    const messageText = message.text || '';
    const userId = message.user;

    if (isAuthorizedUser(userId) || messageContainsMentionToAuthorizedUser(messageText.toLowerCase())) return;

    const ctx = await getThreadContext(channelId, threadId, { isAuthorized: isAuthorizedUser });

    if (message.thread_ts) {
        if (!ctx.botEngaged) return;
        if (ctx.hasEscalated) return;
        if (ctx.humanTookOver) return;
    } else {
        if (ctx.botEngaged) return;
    }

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
