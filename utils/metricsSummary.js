import fs from 'fs';
import path from 'path';

const INTERACTIONS_LOG = path.resolve('./metrics/interactions.jsonl');
const FEEDBACK_LOG = path.resolve('./metrics/feedback.jsonl');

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

export function computeMetrics() {
    const interactions = readJsonl(INTERACTIONS_LOG);
    const feedback = readJsonl(FEEDBACK_LOG);

    const outcomes = interactions.reduce((acc, i) => {
        acc[i.outcome] = (acc[i.outcome] || 0) + 1;
        return acc;
    }, {});

    const fbByType = feedback.reduce((acc, f) => {
        acc[f.feedback] = (acc[f.feedback] || 0) + 1;
        return acc;
    }, {});

    return {
        answered: outcomes.answered || 0,
        escalated: outcomes.escalated || 0,
        errored: outcomes.errored || 0,
        positive: fbByType.positive || 0,
        negative: fbByType.negative || 0,
        tokensIn: interactions.reduce((s, i) => s + (i.tokensIn || 0), 0),
        tokensOut: interactions.reduce((s, i) => s + (i.tokensOut || 0), 0),
    };
}

export function formatSummary(m) {
    const total = m.answered + m.escalated + m.errored;
    const totalFeedback = m.positive + m.negative;

    const lines = [];
    lines.push('*Tech Support Bot — Metrics*');
    lines.push('');
    lines.push(`Total top-level conversations: *${total}*`);
    lines.push('');
    lines.push('*By outcome:*');
    lines.push(`• ✓ Resolved by bot: ${m.answered} (${pct(m.answered, total)})`);
    lines.push(`• ↑ Escalated to human: ${m.escalated} (${pct(m.escalated, total)})`);
    lines.push(`• ⚠ Errored: ${m.errored} (${pct(m.errored, total)})`);
    lines.push('');
    lines.push('*Feedback received:*');
    lines.push(`• 👍 Helpful: ${m.positive}`);
    lines.push(`• 👎 Not helpful: ${m.negative}`);
    lines.push(`• Response rate: ${pct(totalFeedback, m.answered)} (${totalFeedback} of ${m.answered} answered turns)`);
    if (totalFeedback > 0) {
        lines.push(`• Satisfaction: ${pct(m.positive, totalFeedback)}`);
    }
    lines.push('');
    lines.push('*Tokens used (Gemini):*');
    lines.push(`• Input: ${m.tokensIn.toLocaleString()}`);
    lines.push(`• Output: ${m.tokensOut.toLocaleString()}`);

    return lines.join('\n');
}
