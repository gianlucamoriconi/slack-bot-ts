import { config } from 'dotenv';
import { App } from '@slack/bolt';

config(); // Cargar las variables de entorno

const slackBotToken = process.env.SLACK_BOT_TOKEN;
const slackAppToken = process.env.SLACK_APP_TOKEN;
const port = process.env.PORT || 3000;

// Inicializa el bot en modo Socket
const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN, // Agrega el token de la aplicación (Socket Mode)
  socketMode: true, // Habilita Socket Mode
});

// Palabras clave para las respuestas
const triggers = ["hola", "ayuda", "problema", "pregunta"];

app.message(async ({ message, say }) => {
  // Ignora mensajes de bots y mensajes vacíos
  if (message.subtype && message.subtype === 'bot_message') return;

  const messageText = message.text.toLowerCase();
  if (triggers.some(trigger => messageText.includes(trigger))) {
    await say({
      text: "¡Hola! Estoy aquí para ayudarte. ¿En qué puedo asistirte?",
      thread_ts: message.ts, // Responde en el hilo del mensaje
    });
  }
});

(async () => {
  await app.start();
  console.log('⚡️ Bot ejecutándose en Socket Mode');
})();
