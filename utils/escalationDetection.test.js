import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isBotEscalation } from './escalationDetection.js';

describe('isBotEscalation', () => {
    test('detecta el template de escalación', () => {
        const text = '<!subteam^S123> esta consulta necesita ayuda humana.';
        assert.strictEqual(isBotEscalation(text), true);
    });

    test('detecta el template de error', () => {
        const text = '<!subteam^S123> tuve un problema procesando la consulta — pueden revisarla?';
        assert.strictEqual(isBotEscalation(text), true);
    });

    test('detecta el marker aunque haya texto adicional alrededor', () => {
        const text = 'Hola, @Juan!\n<!subteam^S1> esta consulta necesita ayuda humana.';
        assert.strictEqual(isBotEscalation(text), true);
    });

    test('retorna false para una respuesta normal del bot', () => {
        const text = 'Tech Support gestiona los accesos a Stats. Iniciá el workflow Stats.';
        assert.strictEqual(isBotEscalation(text), false);
    });

    test('retorna false para texto vacío, null o undefined', () => {
        assert.strictEqual(isBotEscalation(''), false);
        assert.strictEqual(isBotEscalation(null), false);
        assert.strictEqual(isBotEscalation(undefined), false);
    });

    test('case-sensitive: variaciones en mayúsculas no matchean', () => {
        // El marker es minúsculas; documenta el contrato actual.
        const text = 'Esta Consulta Necesita Ayuda Humana';
        assert.strictEqual(isBotEscalation(text), false);
    });
});
