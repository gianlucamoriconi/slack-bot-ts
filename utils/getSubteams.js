import { WebClient } from '@slack/web-api';
import fs from 'fs';
import { config } from 'dotenv';
import path from 'path';

// Cargar las variables de entorno
config();

// Crear una instancia del cliente de Slack
const client = new WebClient(process.env.SLACK_BOT_TOKEN);

// Función para obtener la lista de subteams y sus miembros, y guardarlos en un archivo JSON
async function getSubteams() {
    try {
        // Llamar a la API de Slack para obtener los subteams (user groups)
        const result = await client.usergroups.list();

        if (result.ok) {
            const subteams = result.usergroups;

            // Crear un diccionario para almacenar los subteams con su ID y miembros
            const subteamsDict = {};

            // Recorrer los subteams y obtener sus miembros
            for (const subteam of subteams) {
                const subteamId = subteam.id;
                const subteamHandle = subteam.handle;

                // Llamar a la API de Slack para obtener los miembros de cada subteam
                const membersResult = await client.usergroups.users.list({
                    usergroup: subteamId
                });

                if (membersResult.ok) {
                    const members = membersResult.users || [];

                    // Almacenar el ID y la lista de miembros en el diccionario
                    subteamsDict[subteamHandle] = {
                        id: subteamId,
                        members: members
                    };
                } else {
                    console.error(`Error al obtener los miembros del subteam ${subteamHandle}:`, membersResult.error);
                }
            }

            // Guardar los subteams con sus IDs y miembros en un archivo JSON
            fs.writeFileSync('db/subteams.json', JSON.stringify(subteamsDict, null, 2));
            console.log('Lista de subteams y sus miembros guardada en subteams.json');
        } else {
            console.error('Error al obtener la lista de subteams:', result.error);
        }
    } catch (error) {
        console.error('Error al obtener los subteams y sus miembros:', error);
    }
}

// Ejecutar la función para obtener los subteams y sus miembros
getSubteams();