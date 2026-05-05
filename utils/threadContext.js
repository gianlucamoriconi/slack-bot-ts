import { slackClient } from '../config/botConfig.js';
import { isBotEscalation } from './escalationDetection.js';

export async function getThreadContext(channelId, threadTs, { isAuthorized } = {}) {
    const empty = { botEngaged: false, hasEscalated: false, humanTookOver: false, conversation: [] };

    if (!channelId || !threadTs) return empty;

    try {
        const result = await slackClient.conversations.replies({
            channel: channelId,
            ts: threadTs,
        });

        const messages = (result.messages || []).filter(m => !m.subtype || m.subtype === 'thread_broadcast');

        const conversation = messages
            .map(m => ({
                role: m.bot_id ? 'model' : 'user',
                text: m.text || '',
            }))
            .filter(m => m.text.length > 0);

        const botMessages = messages.filter(m => m.bot_id);
        const botEngaged = botMessages.length > 0;
        const hasEscalated = botMessages.some(m => isBotEscalation(m.text));
        const humanTookOver = isAuthorized
            ? messages.some(m => !m.bot_id && m.user && isAuthorized(m.user))
            : false;

        return { botEngaged, hasEscalated, humanTookOver, conversation };
    } catch (error) {
        console.error('Error obteniendo contexto del hilo:', error);
        return empty;
    }
}
