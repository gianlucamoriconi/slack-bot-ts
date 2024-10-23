import { config } from 'dotenv';
import pkg from '@slack/bolt';
import { statsAccess } from './routes/statsAccessRoute.js';
import { itSupport } from './routes/itSupportRoute.js';
import { userMethods } from './users/getUserInfo.js';
import { security } from './routes/securityRoute.js';
const { App } = pkg;

config(); // Cargar las variables de entorno
const port = process.env.port || 3000;
const helpUserId = "U0143A872GP";  // Reemplaza con el ID del usuario que quieres mencionar

// Inicializamos el estado del bot como activo
let isBotActive = true;  // Si está en `true`, el bot escucha y responde, si es `false`, el bot no responderá.

// Lista de IDs de Slack de los usuarios autorizados para apagar/encender el bot
const authorizedUsers = ['U0143A872GP', 'D028H4ZLB0U', 'D04J7HM712A', 'D02EW3466F6'];  // Reemplaza con los IDs de Slack de los usuarios autorizados

// Inicializa el bot en modo Socket
const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_BOT_APP_LEVEL_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET, // Agrega el token de la aplicación (Socket Mode)
    socketMode: true, // Habilita Socket Mode
    port: port
});

// Función para verificar si el usuario está autorizado
function isAuthorizedUser(userId) {
    return authorizedUsers.includes(userId);
}

// Escucha los mensajes en Slack
app.message(async ({ message, say }) => {
    console.log({"Escuchamos un mensaje": message});

    // Ignora mensajes de bots
    if (message.subtype && message.subtype === 'bot_message') return;

    // Inicializar las variables para almacenar el texto del mensaje y el user_id
    let messageText = "";
    let userId = "";

    // Escenario 1: Verificar si el mensaje es de tipo "message_changed" (mensaje editado)
    if (message.subtype && message.subtype === 'message_changed') {
        messageText = message.message?.text ? message.message.text.toLowerCase() : "";
        userId = message.message?.user ? message.message.user : "";
    } 
    // Escenario 2: Verificar si es un mensaje normal (no editado)
    else if (typeof message.text === 'string') {
        messageText = message.text.toLowerCase();
        userId = message.user;  // El user_id en un mensaje normal está en `message.user`
    } else {
        console.log("Formato de message.text no reconocido.");
        return;
    }

    // Verificar que el user_id fue capturado
    if (!userId) {
        console.log("No se pudo capturar el user_id.");
        return;
    }

    // Verificar si el mensaje es para apagar o encender el bot
    if (messageText === '/ botoff' && isAuthorizedUser(userId)) {
        isBotActive = false;
        console.log(`El bot ha sido desactivado por el user ID ${userId}>`);
        return;
    }

    if (messageText === '/ boton' && isAuthorizedUser(userId)) {
        isBotActive = true;
        console.log(`El bot ha sido activado por el user ID ${userId}>`);
        return;
    }

    // Verificar si el bot está activo antes de continuar procesando mensajes
    if (!isBotActive) {
        console.log("El bot está desactivado y no procesará mensajes.");
        return;
    }

    // Lógica de procesamiento con messageText y userId
    console.log("Texto del mensaje procesado:", messageText);
    console.log("ID del usuario:", userId);

    // Establecemos el idioma del mensaje por el email del usuario que escribe
    const lang = await userMethods.getLanguageFromEmail(userId);
    console.log("Lang:", lang);

    // Rutas
    await statsAccess.route(messageText, lang, say, message);
    await itSupport.route(messageText, lang, say, message);
    await security.route(messageText, lang, say, message);

    console.log("Esperando próximo mensaje.");
});

// Manejar la interacción del botón
app.action('request_help', async ({ body, ack, say }) => {
    await ack(); // Confirmar la acción

    // Obtener donde se hizo clic en el botón
    const threadTs = body.actions[0].value;

    // Mencionar al usuario específico en el hilo
    await say({
        text: `<@${helpUserId}> precisan ayuda aquí.`,
        thread_ts: threadTs  // Responder en el hilo
    });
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