import { authorizedUsers, subteams } from '../authorizedUsers/subteamsValidation.js';

// Verifica si el usuario está en la lista de autorizados
export function isAuthorizedUser(userId) {
    return authorizedUsers.includes(userId);
}

// Verifica si el mensaje contiene una mención a un usuario o subteam autorizado
export function messageContainsMentionToAuthorizedUser(messageText) {
    if (!authorizedUsers || authorizedUsers.length === 0) return false;

    const containsUserMention = authorizedUsers.some(userId => messageText.includes(`<@${userId}>`));

    const authorizedSubteams = [
        subteams['tech-support-team']?.id,
        subteams['l3-support-engineers']?.id,
        subteams['ts-merchants']?.id,
        subteams['ts-consumers-br']?.id,
        subteams['ts-consumers-ar']?.id,
        subteams['ts-ecosystem']?.id
    ].filter(Boolean);

    console.log(authorizedSubteams);

    const containsSubteamMention = authorizedSubteams.some(subteamId => messageText.includes(`<!subteam^${subteamId}>`));

    return containsUserMention || containsSubteamMention;
}