const ESCALATION_MARKERS = [
    'esta consulta necesita ayuda humana',
    'tuve un problema procesando la consulta',
];

export function isBotEscalation(text) {
    if (!text) return false;
    return ESCALATION_MARKERS.some(m => text.includes(m));
}
