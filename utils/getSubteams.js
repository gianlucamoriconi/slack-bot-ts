import { WebClient } from '@slack/web-api';
import fs from 'fs';
import { config } from 'dotenv';

// Cargar las variables de entorno
config();

// Crear una instancia del cliente de Slack
const client = new WebClient(process.env.SLACK_BOT_TOKEN);

// Función para obtener la lista de subteams y guardarlos en un archivo JSON
async function getSubteams() {
    try {
        // Llamar a la API de Slack para obtener los subteams (user groups)
        const result = await client.usergroups.list();

        if (result.ok) {
            const subteams = result.usergroups;

            // Crear un diccionario para almacenar los subteams con el nombre como clave
            const subteamsDict = {};

            // Recorrer los subteams y guardar los IDs con el nombre como clave
            subteams.forEach(subteam => {
                subteamsDict[subteam.handle] = subteam.id;
            });

            // Guardar los subteams en un archivo JSON
            fs.writeFileSync('subteams.json', JSON.stringify(subteamsDict, null, 2));
            console.log('Lista de subteams guardada en subteams.json');
        } else {
            console.error('Error al obtener la lista de subteams:', result.error);
        }
    } catch (error) {
        console.error('Error al obtener los subteams:', error);
    }
}

// Ejecutar la función para obtener los subteams
getSubteams();