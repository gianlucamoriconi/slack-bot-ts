import fs from 'fs';
import path from 'path';

// Cargar subteams desde archivo JSON
const subteams = JSON.parse(fs.readFileSync(path.resolve('db/subteamsMembers.json'), 'utf-8'));

// Crear un objeto con los usuarios autorizados basado en subteams
const authorizedUsersGroups = {
    techSupportTeam: subteams['tech-support-team']?.members || [],
    l3SupportEngineers: subteams['l3-support-engineers']?.members || [],
    tsMerchants: subteams['ts-merchants']?.members || [],
    tsConsumersBR: subteams['ts-consumers-br']?.members || [],
    tsConsumersAR: subteams['ts-consumers-ar']?.members || [],
    tsEcosystem: subteams['ts-ecosystem']?.members || []
};

// Combinar todos los usuarios autorizados en una sola lista
export const authorizedUsers = [
    ...authorizedUsersGroups.techSupportTeam,
    ...authorizedUsersGroups.l3SupportEngineers,
    ...authorizedUsersGroups.tsMerchants,
    ...authorizedUsersGroups.tsConsumersBR,
    ...authorizedUsersGroups.tsConsumersAR,
    ...authorizedUsersGroups.tsEcosystem
];

export { subteams };