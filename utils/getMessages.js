// --start y --end:
// --start=YYYY-MM-DD: Fecha de inicio del intervalo.
// --end=YYYY-MM-DD: Fecha de fin del intervalo.
// Example: npm run getMessages -- --start=2024-10-10 --end=2024-10-17

import { WebClient } from '@slack/web-api';
import { createObjectCsvWriter } from 'csv-writer';
import { config } from 'dotenv';
import fs from 'fs';
config(); // Cargar las variables de entorno

const client = new WebClient(process.env.SLACK_BOT_TOKEN);

// Función para generar un nombre de archivo con la fecha y hora actual
function generateCsvFileName(baseName = 'slack_messages') {
    const now = new Date();
    const dateString = now.toISOString().replace(/:/g, '-').replace('T', '_').split('.')[0]; // Formato: yyyy-mm-dd_hh-mm-ss
    let fileName = `${baseName}_${dateString}.csv`;

    // Verificar si el archivo ya existe
    let suffix = 1;
    while (fs.existsSync(fileName)) {
        fileName = `${baseName}_${dateString}_${suffix}.csv`;
        suffix++;
    }

    return fileName;
}

// Función para convertir una fecha a un timestamp Unix
function dateToTimestamp(dateString) {
    return Math.floor(new Date(dateString).getTime() / 1000);
}

// Función para obtener el historial de mensajes y sus threads
async function getMessagesFromChannel(channelId, startDate, endDate) {
    try {
        const oldest = dateToTimestamp(startDate);
        const latest = dateToTimestamp(endDate);

        let allMessages = [];
        let hasMore = true;
        let cursor;

        // Bucle para obtener todos los mensajes usando paginación
        while (hasMore) {
            const result = await client.conversations.history({
                channel: channelId,
                oldest: oldest.toString(),
                latest: latest.toString(),
                limit: 200,
                cursor: cursor
            });

            // Agregar mensajes recuperados a la lista
            allMessages = allMessages.concat(result.messages);
            hasMore = result.has_more;
            cursor = result.response_metadata?.next_cursor;
        }

        // Mapear los mensajes y sus hilos
        const messageSet = new Set();
        const threadMessages = [];

        for (const message of allMessages) {
            // Identificar si el mensaje ya fue agregado (para evitar duplicados)
            const messageKey = `${message.ts}_${message.user}`;
            if (messageSet.has(messageKey)) continue;
            messageSet.add(messageKey);

            // Si el mensaje es el principal de un hilo, obtener sus respuestas
            if (message.thread_ts && message.ts === message.thread_ts) {
                const threadResult = await client.conversations.replies({
                    channel: channelId,
                    ts: message.thread_ts,
                    limit: 200
                });

                // Agregar cada respuesta del hilo al arreglo
                for (const threadMsg of threadResult.messages) {
                    const threadKey = `${threadMsg.ts}_${threadMsg.user}`;
                    if (!messageSet.has(threadKey)) {
                        messageSet.add(threadKey);
                        threadMessages.push({
                            user: threadMsg.user || 'Unknown',
                            text: threadMsg.text,
                            timestamp: new Date(parseFloat(threadMsg.ts) * 1000).toISOString(),
                            thread_id: message.thread_ts
                        });
                    }
                }
            }

            // Agregar el mensaje principal a la lista con su propio thread_id
            threadMessages.push({
                user: message.user || 'Unknown',
                text: message.text,
                timestamp: new Date(parseFloat(message.ts) * 1000).toISOString(),
                thread_id: message.thread_ts || message.ts
            });
        }

        // Generar un nombre de archivo único
        const fileName = generateCsvFileName();

        // Configuración de CSV con el nombre generado
        const csvWriter = createObjectCsvWriter({
            path: fileName,
            header: [
                { id: 'user', title: 'User' },
                { id: 'text', title: 'Message' },
                { id: 'timestamp', title: 'Timestamp' },
                { id: 'thread_id', title: 'Thread ID' }
            ]
        });

        // Escribir los mensajes en un archivo CSV
        await csvWriter.writeRecords(threadMessages);
        console.log(`Se han guardado ${threadMessages.length} mensajes en el archivo ${fileName}.`);
    } catch (error) {
        console.error('Error al obtener el historial de mensajes:', error);
    }
}

// Obtener las fechas desde los argumentos de la línea de comandos
const args = process.argv.slice(2);
const startArg = args.find(arg => arg.startsWith('--start='));
const endArg = args.find(arg => arg.startsWith('--end='));
const startDate = startArg ? startArg.split('=')[1] : null;
const endDate = endArg ? endArg.split('=')[1] : null;

// Validar que se proporcionen ambas fechas
if (!startDate || !endDate) {
    console.error('Por favor, proporciona fechas de inicio y fin con las flags --start y --end, por ejemplo: --start=2024-10-10 --end=2024-10-17');
    process.exit(1);
}

// ID del canal desde el que deseas obtener los mensajes
const channelId = process.env.CHANNLEL_TECH_SUPPORT; // Reemplaza con el ID de tu canal de Slack

// Llamar a la función con las fechas especificadas
getMessagesFromChannel(channelId, startDate, endDate);
