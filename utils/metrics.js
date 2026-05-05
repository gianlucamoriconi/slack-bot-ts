import fs from 'fs';
import path from 'path';

const METRICS_DIR = path.resolve('./metrics');
const INTERACTIONS_LOG = path.join(METRICS_DIR, 'interactions.jsonl');
const FEEDBACK_LOG = path.join(METRICS_DIR, 'feedback.jsonl');

function ensureDir() {
    if (!fs.existsSync(METRICS_DIR)) fs.mkdirSync(METRICS_DIR, { recursive: true });
}

function append(filePath, record) {
    ensureDir();
    const line = JSON.stringify({ ...record, timestamp: new Date().toISOString() }) + '\n';
    fs.appendFileSync(filePath, line);
}

export function logInteraction(record) {
    append(INTERACTIONS_LOG, record);
}

export function logFeedback(record) {
    append(FEEDBACK_LOG, record);
}
