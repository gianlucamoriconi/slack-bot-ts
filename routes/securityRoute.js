import { generatePairs, containsPair, alreadyAnswered } from '../utils/helpers.js';
import { automaticMessages } from '../utils/automaticMessages.js';

const keywords = ["acceder", "acceso", "acesso", "permiso", "permissões", "restaurar senha"];
const tools = ["amplitude", "asana", "slack", "gmail", "loom"];
const pairs = generatePairs(keywords, tools);
const defaultMessage = "Orientación a Security"; // Texto de respaldo obligatorio


async function sayMessage(say, message, lang, tool) {
    tool = tool.charAt(0).toUpperCase() + tool.slice(1); // Capitalizar la herramienta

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
                    text: automaticMessages[lang].security(tool)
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
            const tool = pair[1];
            await sayMessage(say, message, lang, tool);
            return;
        }
    }
    console.log('No se encontró ningún par coincidente para Security.');
}

export const security = { route, pairs };