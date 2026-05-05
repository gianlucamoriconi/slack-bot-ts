import { google } from 'googleapis';
import { config } from 'dotenv';

config();

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SERVICE_ACCOUNT_JSON = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

const FAQ_RANGE = 'FAQ!A2:D';
const FAQ_HEADER = ['id', 'topic', 'question', 'answer'];

const INTERACTIONS_RANGE = 'Interactions!A:I';
const INTERACTIONS_HEADER = ['timestamp', 'thread_ts', 'channel_id', 'user_id', 'outcome', 'tokens_in', 'tokens_out', 'reason', 'error'];

const FEEDBACK_RANGE = 'Feedback!A:G';
const FEEDBACK_HEADER = ['timestamp', 'feedback', 'user_id', 'channel_id', 'thread_ts', 'message_ts', 'permalink'];

let cachedClient = null;

function getClient() {
    if (cachedClient) return cachedClient;
    if (!SHEET_ID || !SERVICE_ACCOUNT_JSON) return null;

    let credentials;
    try {
        credentials = JSON.parse(SERVICE_ACCOUNT_JSON);
    } catch (err) {
        console.error('GOOGLE_SERVICE_ACCOUNT_JSON no es JSON válido:', err.message);
        return null;
    }

    const auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    cachedClient = google.sheets({ version: 'v4', auth });
    return cachedClient;
}

export function isSheetsConfigured() {
    return Boolean(SHEET_ID && SERVICE_ACCOUNT_JSON);
}

export async function readFaqFromSheets() {
    const client = getClient();
    if (!client) return null;

    const res = await client.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: FAQ_RANGE,
    });

    const rows = res.data.values || [];
    return rows
        .filter(row => row[0] && row[2] && row[3]) // id + question + answer requeridos
        .map(row => ({
            id: row[0],
            topic: row[1] || '',
            question: row[2],
            answer: row[3],
        }));
}

function rowFromInteraction(record) {
    return [
        new Date().toISOString(),
        record.threadTs || '',
        record.channelId || '',
        record.userId || '',
        record.outcome || '',
        record.tokensIn ?? '',
        record.tokensOut ?? '',
        record.reason || '',
        record.error || '',
    ];
}

function rowFromFeedback(record) {
    return [
        new Date().toISOString(),
        record.feedback || '',
        record.userId || '',
        record.channelId || '',
        record.threadTs || '',
        record.messageTs || '',
        record.permalink || '',
    ];
}

async function appendRow(range, row) {
    const client = getClient();
    if (!client) return false;

    await client.spreadsheets.values.append({
        spreadsheetId: SHEET_ID,
        range,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [row] },
    });
    return true;
}

export async function appendInteractionToSheets(record) {
    return appendRow(INTERACTIONS_RANGE, rowFromInteraction(record));
}

export async function appendFeedbackToSheets(record) {
    return appendRow(FEEDBACK_RANGE, rowFromFeedback(record));
}

export const HEADERS = {
    FAQ: FAQ_HEADER,
    INTERACTIONS: INTERACTIONS_HEADER,
    FEEDBACK: FEEDBACK_HEADER,
};
