import { generatePairs, containsPair, alreadyAnswered } from '../utils/helpers.js';
import { automaticMessages } from '../utils/automaticMessages.js';

// Definir las palabras clave principales y las herramientas
const keywords = [
    "acceso", "accesso", "acesso", "permissões", "permiso", "acceder", "reset", "login", 
    "não loga", "logar", "e-mail não existe", "email não existe"
];
const tools = ["word", "excel", "power point", "powerpoint", "paquete de office", "pacote de office", "pacote office"];
const pairs = generatePairs(keywords, tools);
const defaultMessage = "Orientación a IT Support"; // Texto de respaldo obligatorio

async function sayMessage(say, message, lang, tool) {
    tool = tool.charAt(0).toUpperCase() + tool.slice(1); // Capitalizar la herramienta

    let automaticMessage = automaticMessages[lang].itSupport(tool); // Usar los mensajes centralizados

    const threadId = {
        channel: message.channel,
        ts: message.thread_ts || message.ts
    };

    // Verificar si ya se respondió en el hilo
    if (await alreadyAnswered(threadId, defaultMessage)) {
        console.log("Ya respondí en este hilo con ese mensaje");
        return;
    }

    // Enviar el mensaje con el botón
    await say({
        text: defaultMessage,
        blocks: [
            {
                type: "section",
                text: {
                    type: "mrkdwn",
                    text: automaticMessage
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

    console.log("Respondí un mensaje");
}

async function route(messageText, lang, say, message) {
    for (const pair of pairs) {
        if (containsPair(messageText, pair)) {
            const tool = pair[1]; // Herramienta detectada
            await sayMessage(say, message, lang, tool); // Enviar mensaje con la herramienta detectada
            return;
        }
    }
    console.log('No se encontró ningún par coincidente para IT Support.');
}

export const itSupport = { route, pairs };