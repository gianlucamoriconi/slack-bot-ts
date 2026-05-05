import fs from 'fs';
import path from 'path';
import { isSheetsConfigured, appendInteractionToSheets, appendFeedbackToSheets } from './sheetsClient.js';

const METRICS_DIR = path.resolve('./metrics');
const INTERACTIONS_LOG = path.join(METRICS_DIR, 'interactions.jsonl');
const FEEDBACK_LOG = path.join(METRICS_DIR, 'feedback.jsonl');

function ensureDir() {
    if (!fs.existsSync(METRICS_DIR)) fs.mkdirSync(METRICS_DIR, { recursive: true });
}

function appendToFile(filePath, record) {
    ensureDir();
    const line = JSON.stringify({ ...record, timestamp: new Date().toISOString() }) + '\n';
    fs.appendFileSync(filePath, line);
}

// Fire-and-forget: el logging no bloquea la respuesta del bot. Si Sheets falla, queda en JSONL local.
export function logInteraction(record) {
    appendToFile(INTERACTIONS_LOG, record);
    if (isSheetsConfigured()) {
        appendInteractionToSheets(record).catch(err => {
            console.error('Sheets append (interactions) falló:', err.message);
        });
    }
}

export function logFeedback(record) {
    appendToFile(FEEDBACK_LOG, record);
    if (isSheetsConfigured()) {
        appendFeedbackToSheets(record).catch(err => {
            console.error('Sheets append (feedback) falló:', err.message);
        });
    }
}
