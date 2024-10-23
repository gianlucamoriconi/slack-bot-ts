import { slackClient } from '../index.js';

export async function hasBotRepliedInThread(threadId, channelId, nodeId, decisionTree) {
    try {
        const result = await slackClient.conversations.replies({
            channel: channelId,
            ts: threadId
        });

        // Buscar si hay un mensaje del bot que contiene el texto del nodo actual
        for (const message of result.messages) {
            if (message.bot_id && message.text && message.text.includes(decisionTree[nodeId].message['es'])) {
                return true; // Si ya se envió un mensaje del nodo `start`, retornamos `true`
            }
        }
        return false;
    } catch (error) {
        console.error('Error al verificar si el bot ya respondió en el hilo:', error);
        return false; // En caso de error, asumimos que no se ha respondido
    }
};