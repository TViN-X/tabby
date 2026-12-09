import * as crypto from 'crypto'

export type SSHKeyAlgorithm = 'ed25519' | 'rsa4096'

export interface GeneratedSSHKeyPair {
    algorithm: SSHKeyAlgorithm
    privateKeyPem: string
    publicKey: string
    fingerprint: string
    comment: string
}

function writeUint32 (value: number): Buffer {
    const buf = Buffer.allocUnsafe(4)
    buf.writeUInt32BE(value >>> 0, 0)
    return buf
}

function writeBuffer (data: Buffer): Buffer {
    return Buffer.concat([writeUint32(data.length), data])
}

function writeString (str: string): Buffer {
    return writeBuffer(Buffer.from(str, 'utf8'))
}

function writeMpintFromBase64Url (b64url: string): Buffer {
    let buf = Buffer.from(b64url, 'base64url')
    // Strip leading zero bytes
    let offset = 0
    while (offset < buf.length && buf[offset] === 0) {
        offset++
    }
    buf = buf.subarray(offset)
    if (buf.length === 0) {
        return writeUint32(0)
    }
    // Prepend 0x00 if MSB is set so SSH mpint is positive
    if (buf[0] & 0x80) {
        buf = Buffer.concat([Buffer.from([0x00]), buf])
    }
    return writeBuffer(buf)
}

function wrapOpenSSHPrivateKey (pubBlob: Buffer, privateSection: Buffer): string {
    const checkInt = crypto.randomBytes(4).readUInt32BE(0)
    const header = Buffer.concat([
        writeUint32(checkInt),
        writeUint32(checkInt),
        privateSection,
    ])

    // Pad private section to 8-byte block boundary with 1, 2, 3, ...
    const blockSize = 8
    const rem = header.length % blockSize
    const padLen = rem === 0 ? 0 : blockSize - rem
    const pad = Buffer.allocUnsafe(padLen)
    for (let i = 0; i < padLen; i++) {
        pad[i] = i + 1
    }
    const paddedPrivate = Buffer.concat([header, pad])

    const fullBlob = Buffer.concat([
        Buffer.from('openssh-key-v1\0', 'ascii'),
        writeString('none'),
        writeString('none'),
        writeBuffer(Buffer.alloc(0)),
        writeUint32(1),
        writeBuffer(pubBlob),
        writeBuffer(paddedPrivate),
    ])

    const b64 = fullBlob.toString('base64')
    const lines = b64.match(/.{1,70}/g) ?? []
    return [
        '-----BEGIN OPENSSH PRIVATE KEY-----',
        ...lines,
        '-----END OPENSSH PRIVATE KEY-----',
        '',
    ].join('\n')
}

function computeFingerprint (pubBlob: Buffer): string {
    const hash = crypto.createHash('sha256').update(pubBlob).digest('base64').replace(/=+$/, '')
    return `SHA256:${hash}`
}

export function sanitizeKeyComment (comment: string): string {
    const cleaned = (comment || 'tabby-auto-ssh-key').replace(/[^A-Za-z0-9._@-]/g, '_')
    return cleaned.length > 0 ? cleaned : 'tabby-auto-ssh-key'
}

export function generateEd25519KeyPair (comment = 'tabby-auto-ssh-key'): GeneratedSSHKeyPair {
    const safeComment = sanitizeKeyComment(comment)
    const { publicKey: spkiDer, privateKey: pkcs8Der } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    })

    // Ed25519 SPKI DER ends with 32-byte raw public key; PKCS8 DER ends with 32-byte raw seed
    const pub32 = spkiDer.subarray(spkiDer.length - 32)
    const seed32 = pkcs8Der.subarray(pkcs8Der.length - 32)

    const pubBlob = Buffer.concat([
        writeString('ssh-ed25519'),
        writeBuffer(pub32),
    ])

    const privSection = Buffer.concat([
        writeString('ssh-ed25519'),
        writeBuffer(pub32),
        writeBuffer(Buffer.concat([seed32, pub32])),
        writeString(safeComment),
    ])

    return {
        algorithm: 'ed25519',
        privateKeyPem: wrapOpenSSHPrivateKey(pubBlob, privSection),
        publicKey: `ssh-ed25519 ${pubBlob.toString('base64')} ${safeComment}`,
        fingerprint: computeFingerprint(pubBlob),
        comment: safeComment,
    }
}

export function generateRsa4096KeyPair (comment = 'tabby-auto-ssh-key'): GeneratedSSHKeyPair {
    const safeComment = sanitizeKeyComment(comment)
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 4096,
    })

    const jwk = privateKey.export({ format: 'jwk' }) as {
        n: string
        e: string
        d: string
        p: string
        q: string
        qi: string
    }

    const eMpint = writeMpintFromBase64Url(jwk.e)
    const nMpint = writeMpintFromBase64Url(jwk.n)
    const dMpint = writeMpintFromBase64Url(jwk.d)
    const iqmpMpint = writeMpintFromBase64Url(jwk.qi)
    const pMpint = writeMpintFromBase64Url(jwk.p)
    const qMpint = writeMpintFromBase64Url(jwk.q)

    const pubBlob = Buffer.concat([
        writeString('ssh-rsa'),
        eMpint,
        nMpint,
    ])

    const privSection = Buffer.concat([
        writeString('ssh-rsa'),
        nMpint,
        eMpint,
        dMpint,
        iqmpMpint,
        pMpint,
        qMpint,
        writeString(safeComment),
    ])

    return {
        algorithm: 'rsa4096',
        privateKeyPem: wrapOpenSSHPrivateKey(pubBlob, privSection),
        publicKey: `ssh-rsa ${pubBlob.toString('base64')} ${safeComment}`,
        fingerprint: computeFingerprint(pubBlob),
        comment: safeComment,
    }
}

export function generateSSHKeyPair (algorithm: SSHKeyAlgorithm = 'ed25519', comment = 'tabby-auto-ssh-key'): GeneratedSSHKeyPair {
    if (algorithm === 'rsa4096') {
        return generateRsa4096KeyPair(comment)
    }
    return generateEd25519KeyPair(comment)
}

export function buildAuthorizedKeysCommand (publicKey: string): string {
    const trimmed = publicKey.trim()
    if (!trimmed || /['\r\n]/.test(trimmed)) {
        throw new Error('Invalid SSH public key format')
    }
    const parts = trimmed.split(/\s+/)
    if (parts.length < 2) {
        throw new Error('SSH public key must contain type and key data')
    }
    const keyBody = `${parts[0]} ${parts[1]}`
    if (/['\r\n]/.test(keyBody)) {
        throw new Error('Invalid SSH public key body')
    }

    return [
        'mkdir -p ~/.ssh',
        'chmod 700 ~/.ssh',
        'touch ~/.ssh/authorized_keys',
        'chmod 600 ~/.ssh/authorized_keys',
        `if grep -Fq -- '${keyBody}' ~/.ssh/authorized_keys; then echo 'TABBY_KEY_STATUS:ALREADY_EXISTS'; else [ ! -s ~/.ssh/authorized_keys ] || [ "$(tail -c 1 ~/.ssh/authorized_keys | wc -l)" -gt 0 ] || printf '\\n' >> ~/.ssh/authorized_keys; printf '%s\\n' '${trimmed}' >> ~/.ssh/authorized_keys && echo 'TABBY_KEY_STATUS:ADDED'; fi`,
        `echo 'TABBY_AUTO_SSH_KEY_DONE'`,
    ].join(' && ')
}
