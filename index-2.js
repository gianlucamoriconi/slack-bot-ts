import { config } from 'dotenv';
import { WebClient } from '@slack/web-api';

config(); // Cargar las variables de entorno

const slackBotToken = process.env.SLACK_BOT_TOKEN;
const channelId = 'C07QC5W5N9L'; // El ID del canal en el que deseas buscar mensajes

// Inicializa el cliente de Slack con el token del bot
const client = new WebClient(slackBotToken);

// Función para obtener mensajes de un canal específico
async function fetchChannelMessages(channelId) {
  try {
    const result = await client.conversations.history({
      channel: channelId,
      limit: 100, // Obtén hasta 100 mensajes más recientes (puedes ajustar este valor)
    });

    const messages = result.messages;

    // Filtrar o buscar en los mensajes
    const searchTerm = 'acceso'; // Por ejemplo, buscar la palabra "acceso" en los mensajes
    const foundMessages = messages.filter((message) =>
      message.text.toLowerCase().includes(searchTerm)
    );

    if (foundMessages.length === 0) {
      // Imprimir los mensajes encontrados
      foundMessages.forEach((msg, index) => {
        console.log(`Mensaje ${index + 1}:`, msg.text);
      });
    } else{
      return;
    }

  } catch (error) {
    console.error('Error al obtener mensajes:', error);
  }
}

// Llamar a la función para buscar mensajes en el canal
fetchChannelMessages(channelId);