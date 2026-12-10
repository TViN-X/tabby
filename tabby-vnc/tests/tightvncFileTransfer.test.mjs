import test from 'node:test'
import assert from 'node:assert/strict'
import { vncEncryptChallenge } from '../src/vncDes.ts'

test('vncEncryptChallenge produces deterministic 16-byte VNCAuth response', () => {
    const challenge = Buffer.from('0123456789abcdef0123456789abcdef', 'hex')
    const r1 = vncEncryptChallenge(challenge, 'secret12')
    const r2 = vncEncryptChallenge(challenge, 'secret12')
    assert.equal(r1.length, 16)
    assert.deepEqual(r1, r2)
    assert.notDeepEqual(r1, vncEncryptChallenge(challenge, 'other'))
})