#!/usr/bin/env node
/**
 * Script de prueba para soporte de imágenes
 * Uso: node scripts/test-image.js
 */

import { config } from 'dotenv';
import { answerWithLLM } from '../ai/answerWithLLM.js';
import fs from 'fs';

config();

async function testImageSupport() {
    console.log('🖼️  PRUEBA DE SOPORTE DE IMÁGENES\n');

    try {
        // Crear una conversación de prueba con imagen
        const testImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='; // 1x1 pixel PNG
        const testImageDataUrl = `data:image/png;base64,${testImageBase64}`;

        const conversation = [{
            role: 'user',
            text: 'Esta es una imagen de prueba. ¿Puedes analizarla?',
            image: testImageDataUrl
        }];

        console.log('📤 Enviando imagen de prueba a Gemini...');
        const result = await answerWithLLM(conversation);

        console.log('✅ Respuesta recibida:');
        console.log('   Escalate:', result.escalate);
        console.log('   Answer:', result.answer?.substring(0, 100) + '...');
        console.log('   Usage:', result.usage);

    } catch (error) {
        console.error('❌ Error en prueba:', error.message);
        console.error('Stack:', error.stack);
    }
}

testImageSupport().catch(err => {
    console.error('Error fatal:', err);
    process.exit(1);
});
