import { slackClient } from '../config/botConfig.js';
import { config } from 'dotenv';

config();
const botUserId = process.env.BOT_USER_ID;

export async function deletePreviousMessagesInThread(channel, threadTs) {
    if (!channel || !threadTs) {
        console.error("Faltan parámetros: `channel` o `threadTs` no definidos");
        return;
    }

    try {
        const result = await slackClient.conversations.replies({
            channel: channel,
            ts: threadTs
        });

        const botMessages = result.messages.filter(
            message => message.user === botUserId
        );

        console.log({botMessages});
        for (let i = 0; i < botMessages.length; i++) {
            await slackClient.chat.delete({
                channel: channel,
                ts: botMessages[i].ts
            });
        }
    } catch (error) {
        console.error("Error eliminando mensajes previos en el hilo:", error);
        return;
    }
};
