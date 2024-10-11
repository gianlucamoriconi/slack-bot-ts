import { WebClient } from '@slack/web-api'; // Importar el cliente de Web API para usar en la verificación
const client = new WebClient(process.env.SLACK_BOT_TOKEN); // Cliente para interactuar con la API de Slack

// Función para generar pares dinámicamente
export function generatePairs(keywords, tools) {
    const pairs = [];
    for (const keyword of keywords) {
        for (const tool of tools) {
            pairs.push([keyword, tool]);
        }
    }
    return pairs;
}

// Función para verificar si ambos términos de un par están en el mensaje
export function containsPair(message, pair) {
    const word1 = pair[0];
    const word2 = pair[1];

    // Crear una expresión regular para verificar si ambas palabras están en el mensaje sin importar el orden
    const regex = new RegExp(`\\b${word1}\\b.*\\b${word2}\\b|\\b${word2}\\b.*\\b${word1}\\b`, 'i');

    // Verificar si el mensaje contiene ambas palabras en cualquier orden
    return regex.test(message);
}

// Función para verificar si el bot ya ha enviado el mismo mensaje en el hilo
export async function alreadyAnswered(threadId, botmessage) {
    try {
        const result = await client.conversations.replies({
            token: process.env.SLACK_BOT_TOKEN, // Agrega el token explícitamente
            channel: threadId.channel,
            ts: threadId.ts 
        });

        // Revisar cada mensaje en el hilo
        for (const message of result.messages) {
            if (message.bot_id && message.text.includes(botmessage)) {
                console.log("Ya respondí aquí");
                return true;
            }
        }
        return false;
    } catch (error) {
        console.error('Error al verificar si el bot ya respondió:', error);
        return false;
    }
};