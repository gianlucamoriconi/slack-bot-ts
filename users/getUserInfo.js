import { config } from 'dotenv';
import { WebClient } from '@slack/web-api';

config();
const token = process.env.SLACK_BOT_TOKEN;  // Token del bot
const client = new WebClient(token);

async function getUserEmail(userId) {
    try {
        // Obtener el perfil del usuario
        const result = await client.users.info({ user: userId });

        // Verificar si el correo electrónico está disponible
        const email = result.user.profile.email;
        
        if (email) {
            console.log(`El correo electrónico del usuario es: ${email}`);
            return email;
        } else {
            console.log('No se pudo obtener el correo electrónico del usuario.');
        }
    } catch (error) {
        console.error('Error al obtener el correo electrónico del usuario:', error);
    }
}

async function getLanguageFromEmail(user_id) {
    const email = await getUserEmail(user_id);

    if (email.includes("@nuvemshop.com.br")) {
        return "pt"; // Portugués
    } else if (email.includes("@tiendanube.com")) {
        return "es"; // Español
    } else {
        return null; // Dominio no reconocido
    }
}

export const userMethods = {
    getUserEmail,
    getLanguageFromEmail
}