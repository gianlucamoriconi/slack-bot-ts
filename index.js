import { app } from './config/botConfig.js';
import { isAuthorizedUser, messageContainsMentionToAuthorizedUser } from './utils/messageVerification.js';
import { userMethods } from './users/getUserInfo.js';
import { showMenu } from './slackInteractions/showMenu.js';
import { deletePreviousMessagesInThread } from './utils/deletePreviousMessagesInThread.js';

// Maneja el evento de mensajes
app.message(async ({ message, say }) => {
    if (message.subtype && ['bot_message', 'message_deleted', 'message_changed'].includes(message.subtype)) return;

    const messageText = message.text?.toLowerCase() || "";
    const userId = message.user;

    if (!userId || isAuthorizedUser(userId) || messageContainsMentionToAuthorizedUser(messageText)) return;

    const lang = await userMethods.getLanguageFromEmail(userId);
    await showMenu(say, message, 'start', lang);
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
    console.log('El bot ha sido desconectado. Reintentando la conexión...');
    try {
        await app.start();
        console.log('Bot reconectado con éxito.');
    } catch (error) {
        console.error('Error al reconectar el bot:', error);
    }
});

// Inicia la aplicación
(async () => {
    await app.start();
    console.log('Bot ejecutándose');
})();