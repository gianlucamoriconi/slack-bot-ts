import { GoogleGenAI } from '@google/genai';
import { config } from 'dotenv';

config();

if (!process.env.GEMINI_API_KEY) {
    console.warn('GEMINI_API_KEY no está seteada — las respuestas del LLM van a fallar.');
}

export const genai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const GEMINI_MODEL = 'gemini-2.5-flash';
