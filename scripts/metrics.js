import fs from 'fs';
import path from 'path';

const INTERACTIONS = path.resolve('./metrics/interactions.jsonl');
const FEEDBACK = path.resolve('./metrics/feedback.jsonl');

function readJsonl(filePath) {
    if (!fs.existsSync(filePath)) return [];
    return fs.readFileSync(filePath, 'utf-8')
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line));
}

function pct(n, total) {
    return total === 0 ? '0.0%' : `${((n / total) * 100).toFixed(1)}%`;
}

const interactions = readJsonl(INTERACTIONS);
const feedback = readJsonl(FEEDBACK);

const outcomes = interactions.reduce((acc, i) => {
    acc[i.outcome] = (acc[i.outcome] || 0) + 1;
    return acc;
}, {});

const fbByType = feedback.reduce((acc, f) => {
    acc[f.feedback] = (acc[f.feedback] || 0) + 1;
    return acc;
}, {});

const answered = outcomes.answered || 0;
const escalated = outcomes.escalated || 0;
const errored = outcomes.errored || 0;
const total = answered + escalated + errored;
const positive = fbByType.positive || 0;
const negative = fbByType.negative || 0;
const totalFeedback = positive + negative;

const tokensIn = interactions.reduce((s, i) => s + (i.tokensIn || 0), 0);
const tokensOut = interactions.reduce((s, i) => s + (i.tokensOut || 0), 0);

console.log('=== Tech Support Bot — Métricas ===');
console.log('');
console.log(`Total conversaciones top-level: ${total}`);
console.log('');
console.log('Por outcome:');
console.log(`  ✓ Bot resolvió:      ${String(answered).padStart(4)}  (${pct(answered, total)})`);
console.log(`  ↑ Escaló a humano:   ${String(escalated).padStart(4)}  (${pct(escalated, total)})`);
console.log(`  ⚠ Errored:           ${String(errored).padStart(4)}  (${pct(errored, total)})`);
console.log('');
console.log('Feedback recibido:');
console.log(`  👍 Útil:             ${String(positive).padStart(4)}`);
console.log(`  👎 No útil:          ${String(negative).padStart(4)}`);
console.log(`  Tasa de respuesta:   ${pct(totalFeedback, answered)} (${totalFeedback} de ${answered} respuestas con botón)`);
if (totalFeedback > 0) {
    console.log(`  Satisfacción:        ${pct(positive, totalFeedback)}`);
}
console.log('');
console.log('Tokens consumidos (Gemini):');
console.log(`  Input:  ${tokensIn.toLocaleString()}`);
console.log(`  Output: ${tokensOut.toLocaleString()}`);
