import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isAuthorizedUser, messageContainsMentionToAuthorizedUser } from './messageVerification.js';
import { authorizedUsers, subteams } from '../authorizedUsers/subteamsValidation.js';

const skipNoUsers = authorizedUsers.length === 0
    ? 'no hay usuarios autorizados configurados en db/subteamsMembers.json'
    : false;

const l3Id = subteams['l3-support-engineers']?.id;
const skipNoL3 = !l3Id ? 'subteam l3-support-engineers no configurado' : false;

describe('isAuthorizedUser', () => {
    test('retorna true para un user autorizado', { skip: skipNoUsers }, () => {
        assert.strictEqual(isAuthorizedUser(authorizedUsers[0]), true);
    });

    test('retorna false para un user no autorizado', () => {
        assert.strictEqual(isAuthorizedUser('UNOTAREALUSER12345'), false);
    });

    test('retorna false para userId vacío o undefined', () => {
        assert.strictEqual(isAuthorizedUser(''), false);
        assert.strictEqual(isAuthorizedUser(undefined), false);
    });
});

describe('messageContainsMentionToAuthorizedUser', () => {
    test('detecta mención <@USERID> a un user autorizado', { skip: skipNoUsers }, () => {
        const text = `cc <@${authorizedUsers[0]}>`;
        assert.strictEqual(messageContainsMentionToAuthorizedUser(text), true);
    });

    test('retorna false cuando se menciona a un user no autorizado', () => {
        assert.strictEqual(
            messageContainsMentionToAuthorizedUser('cc <@UNOTAREALUSER12345>'),
            false
        );
    });

    test('retorna false para texto sin menciones', () => {
        assert.strictEqual(messageContainsMentionToAuthorizedUser('hola mundo'), false);
    });

    test('detecta mención al subteam l3-support-engineers', { skip: skipNoL3 }, () => {
        const text = `cc <!subteam^${l3Id}>`;
        assert.strictEqual(messageContainsMentionToAuthorizedUser(text), true);
    });

    test('retorna false para mención a un subteam no autorizado', () => {
        const text = 'cc <!subteam^SUNKNOWN999>';
        assert.strictEqual(messageContainsMentionToAuthorizedUser(text), false);
    });
});
