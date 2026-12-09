import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// Load the built UMD bundle with minimal Tabby externals mocked
function loadBuiltKeygen () {
    const Module = require('node:module')
    const origLoad = Module._load
    const stub = new Proxy({}, {
        get: (_t, prop) => {
            if (prop === '__esModule') return true
            if (prop === 'default') return class {}
            if (['Injectable', 'Component', 'NgModule', 'Inject'].includes(String(prop))) {
                return () => (target) => target
            }
            return class {}
        },
    })
    Module._load = function (request, parent, isMain) {
        if (
            request.startsWith('@angular/') ||
            request.startsWith('@ng-bootstrap/') ||
            request.startsWith('tabby-') ||
            request === 'rxjs' ||
            request === 'rxjs/operators'
        ) {
            return stub
        }
        return origLoad.call(this, request, parent, isMain)
    }
    try {
        return require('../dist/index.js')
    } finally {
        Module._load = origLoad
    }
}

const {
    generateEd25519KeyPair,
    generateRsa4096KeyPair,
    buildAuthorizedKeysCommand,
    classifySSHAuthBadge,
} = loadBuiltKeygen()

function hasSshKeygen () {
    try {
        execFileSync('ssh-keygen', ['-V'], { stdio: 'ignore' })
        return true
    } catch {
        return false
    }
}

test('generateEd25519KeyPair produces valid OpenSSH key pair', () => {
    const kp = generateEd25519KeyPair('test@tabby')
    assert.equal(kp.algorithm, 'ed25519')
    assert.ok(kp.privateKeyPem.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----'))
    assert.ok(kp.publicKey.startsWith('ssh-ed25519 '))
    assert.ok(kp.publicKey.endsWith(' test@tabby'))
    assert.ok(kp.fingerprint.startsWith('SHA256:'))

    if (hasSshKeygen()) {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tabby-key-'))
        const privPath = path.join(tmpDir, 'id_ed25519')
        fs.writeFileSync(privPath, kp.privateKeyPem, { mode: 0o600 })
        try {
            const derivedPub = execFileSync('ssh-keygen', ['-y', '-f', privPath], { encoding: 'utf8' }).trim()
            assert.equal(derivedPub, kp.publicKey.replace(/ test@tabby$/, ''))

            const fpOut = execFileSync('ssh-keygen', ['-l', '-f', privPath], { encoding: 'utf8' }).trim()
            assert.ok(fpOut.includes(kp.fingerprint), `Expected ${fpOut} to include ${kp.fingerprint}`)
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    }
})

test('generateRsa4096KeyPair produces valid OpenSSH key pair', () => {
    const kp = generateRsa4096KeyPair('rsa@tabby')
    assert.equal(kp.algorithm, 'rsa4096')
    assert.ok(kp.privateKeyPem.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----'))
    assert.ok(kp.publicKey.startsWith('ssh-rsa '))
    assert.ok(kp.publicKey.endsWith(' rsa@tabby'))
    assert.ok(kp.fingerprint.startsWith('SHA256:'))

    if (hasSshKeygen()) {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tabby-key-'))
        const privPath = path.join(tmpDir, 'id_rsa')
        fs.writeFileSync(privPath, kp.privateKeyPem, { mode: 0o600 })
        try {
            const derivedPub = execFileSync('ssh-keygen', ['-y', '-f', privPath], { encoding: 'utf8' }).trim()
            assert.equal(derivedPub, kp.publicKey.replace(/ rsa@tabby$/, ''))

            const fpOut = execFileSync('ssh-keygen', ['-l', '-f', privPath], { encoding: 'utf8' }).trim()
            assert.ok(fpOut.includes(kp.fingerprint), `Expected ${fpOut} to include ${kp.fingerprint}`)
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    }
})

test('buildAuthorizedKeysCommand builds safe POSIX command and rejects quotes', () => {
    const cmd = buildAuthorizedKeysCommand('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKey user@host')
    assert.ok(cmd.includes('mkdir -p ~/.ssh'))
    assert.ok(cmd.includes('TABBY_KEY_STATUS:ADDED'))
    assert.ok(cmd.includes('TABBY_KEY_STATUS:ALREADY_EXISTS'))
    assert.ok(cmd.includes('TABBY_AUTO_SSH_KEY_DONE'))

    assert.throws(() => buildAuthorizedKeysCommand("ssh-ed25519 AAAAC3 'bad'"))
})

test('classifySSHAuthBadge returns expected badge for each SSH auth config', () => {
    assert.equal(classifySSHAuthBadge(null), null)
    assert.equal(classifySSHAuthBadge({ type: 'local', options: {} }), null)
    assert.deepEqual(
        classifySSHAuthBadge({ type: 'ssh', options: { privateKeys: ['vault://123'], auth: null } }),
        { label: 'key', kind: 'key', title: 'SSH-ключ' },
    )
    assert.deepEqual(
        classifySSHAuthBadge({ type: 'ssh', options: { privateKeys: [], auth: 'publicKey' } }),
        { label: 'key', kind: 'key', title: 'SSH-ключ' },
    )
    assert.deepEqual(
        classifySSHAuthBadge({ type: 'ssh', options: { privateKeys: [], auth: 'agent' } }),
        { label: 'agent', kind: 'agent', title: 'SSH Agent' },
    )
    assert.deepEqual(
        classifySSHAuthBadge({ type: 'ssh', options: { privateKeys: [], auth: 'keyboardInteractive' } }),
        { label: 'kbi', kind: 'kbi', title: 'Keyboard-interactive' },
    )
    assert.deepEqual(
        classifySSHAuthBadge({ type: 'ssh', options: { privateKeys: [], auth: null } }),
        { label: 'pass', kind: 'pass', title: 'Пароль / без ключа' },
    )
})
