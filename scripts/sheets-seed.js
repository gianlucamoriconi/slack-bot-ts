import fs from 'fs';
import path from 'path';
import { google } from 'googleapis';
import { config } from 'dotenv';

config();

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SERVICE_ACCOUNT_JSON = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

if (!SHEET_ID || !SERVICE_ACCOUNT_JSON) {
    console.error('Faltan GOOGLE_SHEET_ID o GOOGLE_SERVICE_ACCOUNT_JSON en .env');
    process.exit(1);
}

let credentials;
try {
    credentials = JSON.parse(SERVICE_ACCOUNT_JSON);
} catch (err) {
    console.error('GOOGLE_SERVICE_ACCOUNT_JSON no es JSON válido:', err.message);
    process.exit(1);
}

const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });

const FAQ_PATH = path.resolve('./knowledge_base/faq.json');
const faq = JSON.parse(fs.readFileSync(FAQ_PATH, 'utf-8'));

const FAQ_HEADER = ['id', 'topic', 'question', 'answer'];
const INTERACTIONS_HEADER = ['timestamp', 'thread_ts', 'channel_id', 'user_id', 'outcome', 'tokens_in', 'tokens_out', 'reason', 'error'];
const FEEDBACK_HEADER = ['timestamp', 'feedback', 'user_id', 'channel_id', 'thread_ts', 'message_ts', 'permalink'];

async function ensureTabs(wanted) {
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
    const existing = meta.data.sheets.map(s => s.properties.title);
    const missing = wanted.filter(t => !existing.includes(t));

    if (missing.length === 0) {
        console.log(`Tabs existentes: ${wanted.join(', ')} ✓`);
        return;
    }

    await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SHEET_ID,
        requestBody: {
            requests: missing.map(title => ({ addSheet: { properties: { title } } })),
        },
    });
    console.log(`Tabs creadas: ${missing.join(', ')}`);
}

async function writeRange(range, values) {
    await sheets.spreadsheets.values.update({
        spreadsheetId: SHEET_ID,
        range,
        valueInputOption: 'RAW',
        requestBody: { values },
    });
}

async function main() {
    console.log(`Sheet: ${SHEET_ID}`);
    console.log(`Service account: ${credentials.client_email}`);
    console.log('');

    await ensureTabs(['FAQ', 'Interactions', 'Feedback']);

    console.log('Subiendo FAQ...');
    const faqRows = [FAQ_HEADER, ...faq.entries.map(e => [e.id, e.topic, e.question, e.answer])];
    await writeRange(`FAQ!A1:D${faqRows.length}`, faqRows);
    console.log(`  FAQ: ${faq.entries.length} entradas (+ header) subidas.`);

    console.log('Inicializando headers en Interactions y Feedback...');
    await writeRange('Interactions!A1:I1', [INTERACTIONS_HEADER]);
    await writeRange('Feedback!A1:G1', [FEEDBACK_HEADER]);
    console.log('  Headers seteados.');

    console.log('');
    console.log('Listo. Verificá el Sheet:');
    console.log(`  https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`);
}

main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
});
