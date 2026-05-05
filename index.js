import { app } from './config/botConfig.js';
import { isAuthorizedUser, messageContainsMentionToAuthorizedUser } from './utils/messageVerification.js';
import { userMethods } from './users/getUserInfo.js';
import { showMenu } from './slackInteractions/showMenu.js';
import { deletePreviousMessagesInThread } from './utils/deletePreviousMessagesInThread.js';
import { hasBotRepliedInThread } from './utils/hasBotRepliedInThread.js';

// Maneja el evento de mensajes
app.message(async ({ message, say }) => {
    console.log(message);
    if (message.subtype && ['bot_message', 'message_deleted', 'message_changed'].includes(message.subtype)) return;

    const threadId = message.thread_ts || message.ts; // Usa `thread_ts` si existe, sino usa `ts`
    const channelId = message.channel;
    const messageText = message.text?.toLowerCase() || "";
    const userId = message.user;

    // Si el mensaje es parte de un hilo, obtenemos el mensaje inicial
    let originalUserId = userId;
    if (message.thread_ts) {
        try {
            const result = await app.client.conversations.replies({
                channel: channelId,
                ts: message.thread_ts
            });
            // Obtiene el autor del mensaje inicial (primero en `messages`)
            originalUserId = result.messages[0]?.user || userId;
        } catch (error) {
            console.error('Error obteniendo el mensaje inicial del hilo:', error);
            return;
        }
    }

    // Verificar si el autor del mensaje inicial es un usuario autorizado
    if (isAuthorizedUser(originalUserId) || messageContainsMentionToAuthorizedUser(messageText)) return;
    
    // Verifica si el bot ya ha respondido en este hilo
    const alreadyReplied = await hasBotRepliedInThread(threadId, channelId, 'start');

    if (!alreadyReplied) {
        // Si no ha respondido, envía el mensaje de "start"
        const lang = await userMethods.getLanguageFromEmail(originalUserId);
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
    const channelId = body.channel.id;

    // Establecemos el idioma del mensaje por el email del usuario que interactúa
    const lang = await userMethods.getLanguageFromEmail(body.user.id);
    console.log(`Idioma detectado para la acción del usuario ${body.user.id}: ${lang}`);

    await deletePreviousMessagesInThread(channelId, threadTs);
    await showMenu(say, { ts: threadTs }, selectedOption, lang);
});

// Escuchar el evento de desconexión del servidor
app.client.on('disconnect', async () => {
    console.log('El bot ha sido desconectado. Intentando reconectar en 5 segundos...');
    setTimeout(async () => {
        try {
            await app.start();
            console.log('Bot reconectado con éxito.');
        } catch (error) {
            console.error('Error al intentar reconectar el bot:', error);
        }
    }, 5000); // Esperar 5 segundos antes de intentar reconectar
});

// Inicia la aplicación
(async () => {
    try {
        await app.start();
        console.log('Bot ejecutándose');
    } catch (error) {
        console.error('Error al iniciar el bot:', error);
        setTimeout(async () => {
            try {
                await app.start();
                console.log('Intento de reconexión exitoso.');
            } catch (reconnectError) {
                console.error('Error en el intento de reconexión:', reconnectError);
            }
        }, 5000);
    }
})();