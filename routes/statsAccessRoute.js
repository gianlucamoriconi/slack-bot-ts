import { generatePairs, containsPair, alreadyAnswered } from '../utils/helpers.js';
import { automaticMessages } from '../utils/automaticMessages.js';

// Definir las palabras clave principales y las herramientas
const keywords = ["acceso", "accesso", "acesso", "permissões", "permiso", "acceder", "reset", "login"];
const tools = ["2fa", "stats"];
const pairs = generatePairs(keywords, tools);
const defaultMessage = "Ayuda con el acceso a Stats" //Texto de respaldo obligatorio, también utilizado como identificador para saber si enviamos el mensaje

async function sayMessage(say, message, automaticMessages) {
    const threadId = {
        channel: message.channel,
        ts: message.thread_ts || message.ts
    };

    if (await alreadyAnswered(threadId, defaultMessage)){
        return;
    }

    await say({
        text: defaultMessage,
        blocks: [
            {
                type: "section",
                text: {
                    type: "mrkdwn",
                    text: automaticMessages.statsAccess
                }
            },
            {
                type: "actions",
                elements: [
                    {
                        type: "button",
                        text: {
                            type: "plain_text",
                            text: "Help"
                        },
                        action_id: "request_help",
                        value: message.ts
                    }
                ]
            }
        ],
        thread_ts: message.ts
    });
}

async function route(messageText, lang, say, message) {
    for (const pair of pairs) {
        if (containsPair(messageText, pair)) {
            await sayMessage(say, message, automaticMessages[lang]);
            return;
        }
    }
    console.log('No se encontró ningún par coincidente Stats.');
}

export const statsAccess = { route, pairs };
