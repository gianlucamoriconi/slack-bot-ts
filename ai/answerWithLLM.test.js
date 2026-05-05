import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseLlmResponse } from './answerWithLLM.js';

describe('parseLlmResponse', () => {
    test('detecta ESCALATE: con razón', () => {
        const result = parseLlmResponse('ESCALATE: la pregunta no está cubierta');
        assert.deepStrictEqual(result, {
            escalate: true,
            reason: 'la pregunta no está cubierta',
        });
    });

    test('detecta ESCALATE sin colon', () => {
        const result = parseLlmResponse('ESCALATE no tengo info para esto');
        assert.strictEqual(result.escalate, true);
        assert.strictEqual(result.reason, 'no tengo info para esto');
    });

    test('case-insensitive (minúsculas)', () => {
        const result = parseLlmResponse('escalate: en minúsculas');
        assert.strictEqual(result.escalate, true);
    });

    test('respuesta normal va a answer con escalate=false', () => {
        const text = 'Para resetear tu contraseña andá a https://stats.tiendanube.com/resetPassword';
        const result = parseLlmResponse(text);
        assert.deepStrictEqual(result, {
            escalate: false,
            answer: text,
        });
    });

    test('hace trim del input', () => {
        const result = parseLlmResponse('   hola mundo   ');
        assert.strictEqual(result.answer, 'hola mundo');
    });

    test('null y undefined dan answer vacío sin escalar', () => {
        assert.deepStrictEqual(parseLlmResponse(undefined), { escalate: false, answer: '' });
        assert.deepStrictEqual(parseLlmResponse(null), { escalate: false, answer: '' });
    });

    test('texto que solo CONTIENE "ESCALATE" en el medio NO escala', () => {
        // El prefijo es estricto: la línea tiene que ARRANCAR con ESCALATE.
        const result = parseLlmResponse('No hace falta que ESCALATE: el bot puede manejarlo');
        assert.strictEqual(result.escalate, false);
    });
});
