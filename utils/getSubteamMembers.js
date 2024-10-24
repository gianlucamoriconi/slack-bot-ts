import { WebClient } from '@slack/web-api';
import fs from 'fs';
import { config } from 'dotenv';
import path from 'path';

// Cargar las variables de entorno
config();

// Crear una instancia del cliente de Slack
const client = new WebClient(process.env.SLACK_BOT_TOKEN);

// Leer el archivo subteams.json para obtener los IDs de subteams
const allSubteams = JSON.parse(fs.readFileSync(path.resolve('db/subteams.json'), 'utf-8'));

// Definir los subequipos que nos interesan
const targetSubteams = [
    "tech-support-team",
    "l3-support-engineers",
    "ts-merchants",
    "ts-consumers-br",
    "ts-consumers-ar",
    "ts-ecosystem"
];

// Función para obtener los miembros de los subequipos de interés y guardarlos en un archivo JSON
async function getSubteamMembers() {
    try {
        const subteamsDict = {};

        // Recorrer los subequipos de interés y obtener sus miembros
        for (const subteamName of targetSubteams) {
            const subteamId = allSubteams[subteamName];

            if (!subteamId) {
                console.warn(`No se encontró el ID para el subequipo ${subteamName} en subteams.json`);
                continue;
            }

            // Llamar a la API de Slack para obtener los miembros de cada subteam
            const membersResult = await client.usergroups.users.list({
                usergroup: subteamId
            });

            if (membersResult.ok) {
                const members = membersResult.users || [];

                // Almacenar el ID y la lista de miembros en el diccionario
                subteamsDict[subteamName] = {
                    id: subteamId,
                    members: members
                };
            } else {
                console.error(`Error al obtener los miembros del subequipo ${subteamName}:`, membersResult.error);
            }
        }

        // Guardar los subteams con sus IDs y miembros en un archivo JSON
        fs.writeFileSync('db/subteamsMembers.json', JSON.stringify(subteamsDict, null, 2));
        console.log('Lista de subteams de interés y sus miembros guardada en db/subteamsMembers.json');
    } catch (error) {
        console.error('Error al obtener los miembros de los subequipos de interés:', error);
    }
}

// Ejecutar la función para obtener los subteams de interés y sus miembros
getSubteamMembers();
