import fs from 'fs';
import path from 'path';
import { slackClient } from '../config/botConfig.js';

export async function hasBotRepliedInThread(threadId, channelId, startNode) {
    
    if (!threadId || !channelId) {
        console.log("No se pudo verificar el hilo porque falta threadId o channelId.");
        return false;
    }

    try {
        const result = await slackClient.conversations.replies({
            channel: channelId,
            ts: threadId
        });

        const decisionTree = JSON.parse(fs.readFileSync(path.resolve('./decisionTree/decisionTreeGeneral.json'), 'utf-8'));

        if (result.messages) {
            const startMessage = decisionTree[startNode].message['es'] || decisionTree[startNode].message['pt'];
            // Recorre las respuestas del hilo y verifica si el bot ya respondió con el mensaje de inicio
            return result.messages.some(msg => msg.bot_id && msg.text.includes(startMessage));
        }

        return false;
    } catch (error) {
        console.error('Error al verificar si el bot ya respondió en el hilo:', error);
        return false;
    }
};