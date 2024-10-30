import fs from 'fs';
import path from 'path';
import { interpolateSubteamMentions } from '../utils/interpolateSubteamMentions.js';

// Muestra el menú en Slack
export async function showMenu(say, message, nodeId, lang = 'es') {
    // Cargar el árbol de decisiones desde un archivo JSON
    const decisionTree = JSON.parse(fs.readFileSync(path.resolve('./decisionTree/decisionTreeGeneral.json'), 'utf-8'));
    const subteams = JSON.parse(fs.readFileSync(path.resolve('db/subteamsMembers.json'), 'utf-8'));

    const node = decisionTree[nodeId];
    if (!node) {
        await say({ text: "Ha ocurrido un error. No puedo encontrar la información solicitada.", thread_ts: message.ts });
        return;
    }

    const interpolatedMessage = interpolateSubteamMentions(node.message[lang] || node.message['es'], subteams);
    const blocks = [
        {
            type: "section",
            text: { type: "mrkdwn", text: interpolatedMessage }
        }
    ];

    if (node.options && node.options.length > 0) {
        blocks.push({
            type: "actions",
            elements: node.options.map(option => ({
                type: "button",
                text: { type: "plain_text", text: option.text[lang] || option.text['es'] },
                action_id: `option_${option.next}`,
                value: message.ts
            }))
        });
    }

    console.log({message});
    await say({ text: interpolatedMessage, blocks: blocks, thread_ts: message.ts });
};