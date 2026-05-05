import fs from 'fs';
import path from 'path';
import { createObjectCsvWriter } from 'csv-writer';

const FAQ_PATH = path.resolve('./knowledge_base/faq.json');
const INTERACTIONS_LOG = path.resolve('./metrics/interactions.jsonl');
const FEEDBACK_LOG = path.resolve('./metrics/feedback.jsonl');
const OUT_DIR = path.resolve('./migration');

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

function readJsonl(filePath) {
    if (!fs.existsSync(filePath)) return [];
    return fs.readFileSync(filePath, 'utf-8')
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line));
}

const faq = JSON.parse(fs.readFileSync(FAQ_PATH, 'utf-8'));
const interactions = readJsonl(INTERACTIONS_LOG);
const feedback = readJsonl(FEEDBACK_LOG);

// Mapeo camelCase (JSONL local) → snake_case (columnas del Sheet)
const interactionsRows = interactions.map(r => ({
    timestamp: r.timestamp || '',
    thread_ts: r.threadTs || '',
    channel_id: r.channelId || '',
    user_id: r.userId || '',
    outcome: r.outcome || '',
    tokens_in: r.tokensIn ?? '',
    tokens_out: r.tokensOut ?? '',
    reason: r.reason || '',
    error: r.error || '',
}));

const feedbackRows = feedback.map(r => ({
    timestamp: r.timestamp || '',
    feedback: r.feedback || '',
    user_id: r.userId || '',
    channel_id: r.channelId || '',
    thread_ts: r.threadTs || '',
    message_ts: r.messageTs || '',
    permalink: r.permalink || '',
}));

const faqWriter = createObjectCsvWriter({
    path: path.join(OUT_DIR, 'faq.csv'),
    header: [
        { id: 'id', title: 'id' },
        { id: 'topic', title: 'topic' },
        { id: 'question', title: 'question' },
        { id: 'answer', title: 'answer' },
    ],
});

const interactionsWriter = createObjectCsvWriter({
    path: path.join(OUT_DIR, 'interactions.csv'),
    header: [
        { id: 'timestamp', title: 'timestamp' },
        { id: 'thread_ts', title: 'thread_ts' },
        { id: 'channel_id', title: 'channel_id' },
        { id: 'user_id', title: 'user_id' },
        { id: 'outcome', title: 'outcome' },
        { id: 'tokens_in', title: 'tokens_in' },
        { id: 'tokens_out', title: 'tokens_out' },
        { id: 'reason', title: 'reason' },
        { id: 'error', title: 'error' },
    ],
});

const feedbackWriter = createObjectCsvWriter({
    path: path.join(OUT_DIR, 'feedback.csv'),
    header: [
        { id: 'timestamp', title: 'timestamp' },
        { id: 'feedback', title: 'feedback' },
        { id: 'user_id', title: 'user_id' },
        { id: 'channel_id', title: 'channel_id' },
        { id: 'thread_ts', title: 'thread_ts' },
        { id: 'message_ts', title: 'message_ts' },
        { id: 'permalink', title: 'permalink' },
    ],
});

await faqWriter.writeRecords(faq.entries);
await interactionsWriter.writeRecords(interactionsRows);
await feedbackWriter.writeRecords(feedbackRows);

console.log(`migration/faq.csv:          ${faq.entries.length} entradas + header`);
console.log(`migration/interactions.csv: ${interactionsRows.length} filas + header`);
console.log(`migration/feedback.csv:     ${feedbackRows.length} filas + header`);
console.log('');
console.log('Importá cada CSV a su tab correspondiente en el Sheet:');
console.log('  File → Import → Upload → Replace current sheet.');
