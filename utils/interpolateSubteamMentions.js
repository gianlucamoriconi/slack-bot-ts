export function interpolateSubteamMentions(message, subteams) {
    // Usar una expresión regular para encontrar todas las menciones del tipo <@nombre_del_grupo>
    return message.replace(/<@([^>]+)>/g, (match, subteamName) => {
        // Obtener el ID del subteam desde el JSON cargado
        const subteamId = subteams[subteamName]?.id;
        // Si encontramos el subteamId, devolvemos el formato correcto, si no, devolvemos el texto original
        return subteamId ? `<!subteam^${subteamId}>` : match;
    });
}