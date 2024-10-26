import { WebClient } from '@slack/web-api';
import { config } from 'dotenv';

config();

// Crear una instancia del cliente de Slack
const client = new WebClient(process.env.SLACK_BOT_TOKEN);

// Función para eliminar los mensajes enviados por el bot que no sean parte de hilos
async function deleteBotDMs(channelId, limit = 20) {
    try {
        // Obtener los mensajes más recientes del canal
        const result = await client.conversations.history({
            channel: channelId,
            limit: limit,
        });

        if (result.ok && result.messages) {
            // Filtrar los mensajes que fueron enviados por el bot y que no sean parte de hilos
            const botMessages = result.messages.filter(msg => msg.bot_id && !msg.thread_ts);

            // Recorrer los mensajes del bot y eliminarlos
            for (const message of botMessages) {
                try {
                    await client.chat.delete({
                        channel: channelId,
                        ts: message.ts,
                    });
                    console.log(`Mensaje eliminado: ${message.ts}`);
                } catch (error) {
                    console.error(`Error al eliminar el mensaje ${message.ts}:`, error);
                }
            }
        } else {
            console.log('No se encontraron mensajes para eliminar o hubo un problema al obtener el historial.');
        }
    } catch (error) {
        console.error('Error al obtener los mensajes del canal:', error);
    }
}

// Ejecutar la función
const channelId = 'C6XBJD509'; // Reemplaza con el ID del canal donde deseas eliminar los mensajes
const limit = 10; // Establece el número de mensajes recientes a revisar (ajusta según tus necesidades)
deleteBotDMs(channelId, limit);
