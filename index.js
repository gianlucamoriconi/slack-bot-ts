import { config } from 'dotenv';
import pkg from '@slack/bolt';
import fs from 'fs';
import path from 'path';
import { userMethods } from './users/getUserInfo.js';
import { interpolateSubteamMentions } from './utils/interpolateSubteamMentions.js';
import { hasBotRepliedInThread } from './utils/hasBotRepliedInThread.js';
const { App } = pkg;

config(); 
const port = process.env.port || 3000;
const helpUserId = "U0143A872GP"; //Gianni 
let isBotActive = true;
const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_BOT_APP_LEVEL_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    socketMode: true,
    port: port
});

export const slackClient = app.client;


// Cargar el árbol de decisiones desde un archivo JSON
const decisionTree = JSON.parse(fs.readFileSync(path.resolve('./decisionTree/decisionTreeGeneral.json'), 'utf-8'));

// Cargar subteams desde el archivo JSON
const subteams = JSON.parse(fs.readFileSync(path.resolve('db/subteamsMembers.json'), 'utf-8'));

// Crear un objeto más intuitivo para los usuarios autorizados, con soporte para varios grupos
const authorizedUsersGroups = {
    techSupportTeam: subteams['tech-support-team']?.members || [],
    l3SupportEngineers: subteams['l3-support-engineers']?.members || [],
    tsMerchants: subteams['ts-merchants']?.members || [],
    tsConsumersBR: subteams['ts-consumers-br']?.members || [],
    tsConsumersAR: subteams['ts-consumers-ar']?.members || [],
    tsEcosystem: subteams['ts-ecosystem']?.members || []
};

// Combinar todos los usuarios autorizados en una sola lista
const authorizedUsers = [
    ...authorizedUsersGroups.techSupportTeam,
    ...authorizedUsersGroups.l3SupportEngineers,
    ...authorizedUsersGroups.tsMerchants,
    ...authorizedUsersGroups.tsConsumersBR,
    ...authorizedUsersGroups.tsConsumersAR,
    ...authorizedUsersGroups.tsEcosystem
];

// const authorizedUsers = ['U0143A872GP', 'D028H4ZLB0U', 'D04J7HM712A', 'D02EW3466F6', 'U8P47LNLF', 'U83H492AX', 'U02L00RUR9U', 'U01AGCUUDQX', 'U05STFZTSSD', 'U014HL1GQQH', 'U01LPQT5H9Q'];

// Función para verificar si el usuario está autorizado
function isAuthorizedUser(userId) {
    try {
        return authorizedUsers.includes(userId);
    } catch (error) {
        console.log(error);
        return false; // Si hay un error, retornar false para no bloquear la lógica.
    }
}

// Función para verificar si el mensaje contiene una mención a un usuario autorizado
function messageContainsMentionToAuthorizedUser(messageText) {
    if (!authorizedUsers || authorizedUsers.length === 0) {
        console.error("No hay usuarios autorizados definidos.");
        return false;
    }

    return authorizedUsers.some(userId => messageText.includes(`<@${userId}>`));
}

async function showMenu(say, message, nodeId, lang = 'es') {
    const node = decisionTree[nodeId];

    if (!node) {
        await say({
            text: "Ha ocurrido un error. No puedo encontrar la información solicitada.",
            thread_ts: message.ts
        });
        return;
    }

    // Interpolar las menciones de subteams en el mensaje
    const interpolatedMessage = interpolateSubteamMentions(node.message[lang] || node.message['es'], subteams);

    const blocks = [
        {
            type: "section",
            text: {
                type: "mrkdwn",
                text: interpolatedMessage
            }
        }
    ];

    // Si hay opciones, agruparlas en un bloque de tipo actions
    if (node.options && node.options.length > 0) {
        blocks.push({
            type: "actions",
            elements: node.options.map(option => ({
                type: "button",
                text: {
                    type: "plain_text",
                    text: option.text[lang] || option.text['es']
                },
                action_id: `option_${option.next}`,
                value: message.ts
            }))
        });
    }

    await say({
        text: interpolatedMessage,
        blocks: blocks,
        thread_ts: message.ts
    });
}


// Escucha los mensajes en Slack
app.message(async ({ message, say }) => {
    console.log({ "Escuchamos un mensaje": message });

    // Ignorar mensajes de bots, eliminados o editados para evitar respuestas innecesarias en el canal
    if (message.subtype && ['bot_message', 'message_deleted', 'message_changed'].includes(message.subtype)) {
        console.log("Mensaje ignorado por ser de un bot, eliminado o editado.");
        return;
    }
    
    let messageText = "";
    let userId = "";

    if (message.subtype && message.subtype === 'message_changed') {
        messageText = message.message?.text ? message.message.text.toLowerCase() : "";
        userId = message.message?.user ? message.message.user : "";
    } else if (typeof message.text === 'string') {
        messageText = message.text.toLowerCase();
        userId = message.user;
    } else {
        console.log("Formato de message.text no reconocido.");
        return;
    }

    if (!userId) {
        console.log("No se pudo capturar el user_id.");
        return;
    }

    // Ignorar los mensajes de los usuarios autorizados
    if (isAuthorizedUser(userId)) {
        console.log(`Mensaje ignorado de un usuario autorizado: ${userId}`);
        return;
    }

    // Verificar si el mensaje contiene una mención a un usuario autorizado
    if (messageContainsMentionToAuthorizedUser(messageText)) {
        console.log("El mensaje contiene una mención a un miembro autorizado, no se enviará el mensaje de inicio.");
        return;
    }

    // Verificar si el bot está activo antes de continuar procesando mensajes
    if (!isBotActive) {
        console.log("El bot está desactivado y no procesará mensajes.");
        return;
    }

    // Verificar si el mensaje es parte de un hilo
    if (message.thread_ts) {
        console.log("El mensaje es parte de un hilo, no se enviará el mensaje de inicio.");
        return;
    }

    // Establecemos el idioma del mensaje por el email del usuario que escribe
    const lang = await userMethods.getLanguageFromEmail(userId);
    
    const threadId = message.ts; // Cambiar a message.ts ya que no es parte de un hilo
    const channelId = message.channel;

    // Verificar si el bot ya ha respondido en este hilo antes de enviar el mensaje de inicio
    const alreadyReplied = await hasBotRepliedInThread(threadId, channelId, decisionTree, 'start');

    if (!alreadyReplied) {
        await showMenu(say, message, 'start', lang);
    } else {
        console.log("El bot ya respondió en este hilo, no se enviará el mensaje de inicio nuevamente.");
    }
});



// Manejo de las interacciones con los botones del menú
app.action(/option_.+/, async ({ body, ack, say }) => {
    await ack();

    const actionId = body.actions[0].action_id;
    const selectedOption = actionId.replace('option_', '');
    const threadTs = body.actions[0].value;

    // Establecemos el idioma del mensaje por el email del usuario que interactúa
    const lang = await userMethods.getLanguageFromEmail(body.user.id);
    console.log(`Idioma detectado para la acción del usuario ${body.user.id}: ${lang}`);

    await showMenu(say, { ts: threadTs }, selectedOption, lang);
});

// Escuchar el evento de desconexión del servidor
app.client.on('disconnect', async () => {
    console.log('El bot ha sido desconectado. Reintentando la conexión...');
    try {
        await app.start();
        console.log('Bot reconectado con éxito.');
    } catch (error) {
        console.error('Error al reconectar el bot:', error);
    }
});

// Iniciar el bot
(async () => {
    try {
        await app.start();
        console.log('Bot ejecutándose');
    } catch (error) {
        console.error('Error al iniciar el bot:', error);
    }
})();