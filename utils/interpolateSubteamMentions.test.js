import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { interpolateSubteamMentions } from './interpolateSubteamMentions.js';

describe('interpolateSubteamMentions', () => {
    test('reemplaza una mención conocida con <!subteam^ID>', () => {
        const subteams = { 'l3-team': { id: 'S123' } };
        const result = interpolateSubteamMentions('hola <@l3-team>', subteams);
        assert.strictEqual(result, 'hola <!subteam^S123>');
    });

    test('deja menciones desconocidas intactas', () => {
        const subteams = { other: { id: 'S1' } };
        const result = interpolateSubteamMentions('cc <@unknown-team>', subteams);
        assert.strictEqual(result, 'cc <@unknown-team>');
    });

    test('reemplaza múltiples menciones en un mismo mensaje', () => {
        const subteams = { a: { id: 'SA' }, b: { id: 'SB' } };
        const result = interpolateSubteamMentions('<@a> y <@b>', subteams);
        assert.strictEqual(result, '<!subteam^SA> y <!subteam^SB>');
    });

    test('texto sin menciones queda intacto', () => {
        const result = interpolateSubteamMentions('texto plano sin menciones', {});
        assert.strictEqual(result, 'texto plano sin menciones');
    });

    test('subteams vacío deja todas las menciones intactas', () => {
        const result = interpolateSubteamMentions('<@a-team>', {});
        assert.strictEqual(result, '<@a-team>');
    });

    test('mezcla de menciones conocidas y desconocidas', () => {
        const subteams = { known: { id: 'SK' } };
        const result = interpolateSubteamMentions('<@known> y <@unknown>', subteams);
        assert.strictEqual(result, '<!subteam^SK> y <@unknown>');
    });
});
