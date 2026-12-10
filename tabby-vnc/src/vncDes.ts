// Standard FIPS 46-3 DES-ECB implementation for RFB VNCAuth (per-byte bit-reversed key).

const PC1 = [
    57, 49, 41, 33, 25, 17, 9,
    1, 58, 50, 42, 34, 26, 18,
    10, 2, 59, 51, 43, 35, 27,
    19, 11, 3, 60, 52, 44, 36,
    63, 55, 47, 39, 31, 23, 15,
    7, 62, 54, 46, 38, 30, 22,
    14, 6, 61, 53, 45, 37, 29,
    21, 13, 5, 28, 20, 12, 4,
]

const PC2 = [
    14, 17, 11, 24, 1, 5,
    3, 28, 15, 6, 21, 10,
    23, 19, 12, 4, 26, 8,
    16, 7, 27, 20, 13, 2,
    41, 52, 31, 37, 47, 55,
    30, 40, 51, 45, 33, 48,
    44, 49, 39, 56, 34, 53,
    46, 42, 50, 36, 29, 32,
]

const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1]

const IP = [
    58, 50, 42, 34, 26, 18, 10, 2,
    60, 52, 44, 36, 28, 20, 12, 4,
    62, 54, 46, 38, 30, 22, 14, 6,
    64, 56, 48, 40, 32, 24, 16, 8,
    57, 49, 41, 33, 25, 17, 9, 1,
    59, 51, 43, 35, 27, 19, 11, 3,
    61, 53, 45, 37, 29, 21, 13, 5,
    63, 55, 47, 39, 31, 23, 15, 7,
]

const FP = [
    40, 8, 48, 16, 56, 24, 64, 32,
    39, 7, 47, 15, 55, 23, 63, 31,
    38, 6, 46, 14, 54, 22, 62, 30,
    37, 5, 45, 13, 53, 21, 61, 29,
    36, 4, 44, 12, 52, 20, 60, 28,
    35, 3, 43, 11, 51, 19, 59, 27,
    34, 2, 42, 10, 50, 18, 58, 26,
    33, 1, 41, 9, 49, 17, 57, 25,
]

const E = [
    32, 1, 2, 3, 4, 5,
    4, 5, 6, 7, 8, 9,
    8, 9, 10, 11, 12, 13,
    12, 13, 14, 15, 16, 17,
    16, 17, 18, 19, 20, 21,
    20, 21, 22, 23, 24, 25,
    24, 25, 26, 27, 28, 29,
    28, 29, 30, 31, 32, 1,
]

const P = [
    16, 7, 20, 21, 29, 12, 28, 17,
    1, 15, 23, 26, 5, 18, 31, 10,
    2, 8, 24, 14, 32, 27, 3, 9,
    19, 13, 30, 6, 22, 11, 4, 25,
]

const SBOX = [
    [
        14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
        0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
        4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
        15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
    ],
    [
        15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
        3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
        0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
        13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
    ],
    [
        10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
        13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
        13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
        1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
    ],
    [
        7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
        13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
        10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
        3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
    ],
    [
        2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
        14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
        4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
        11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
    ],
    [
        12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
        10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
        9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
        4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
    ],
    [
        4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
        13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
        1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
        6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
    ],
    [
        13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
        1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
        7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
        2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
    ],
]

function getBit (buf: Uint8Array, pos1Based: number): number {
    const idx = pos1Based - 1
    return (buf[idx >> 3] >> (7 - (idx & 7))) & 1
}

function setBit (buf: Uint8Array, pos1Based: number, val: number): void {
    const idx = pos1Based - 1
    if (val) {
        buf[idx >> 3] |= (1 << (7 - (idx & 7)))
    } else {
        buf[idx >> 3] &= ~(1 << (7 - (idx & 7)))
    }
}

function permute (src: Uint8Array, table: number[], outLenBytes: number): Uint8Array {
    const out = new Uint8Array(outLenBytes)
    for (let i = 0; i < table.length; i++) {
        setBit(out, i + 1, getBit(src, table[i]))
    }
    return out
}

function leftShift28 (half: Uint8Array, shift: number): Uint8Array {
    let val = ((half[0] << 20) | (half[1] << 12) | (half[2] << 4) | (half[3] >> 4)) >>> 0
    val = ((val << shift) | (val >>> (28 - shift))) & 0x0fffffff
    return new Uint8Array([
        (val >>> 20) & 0xff,
        (val >>> 12) & 0xff,
        (val >>> 4) & 0xff,
        (val << 4) & 0xf0,
    ])
}

function generateSubkeys (key8: Uint8Array): Uint8Array[] {
    const cd = permute(key8, PC1, 7)
    let c = new Uint8Array([cd[0], cd[1], cd[2], cd[3] & 0xf0])
    let d = new Uint8Array([
        ((cd[3] & 0x0f) << 4) | (cd[4] >> 4),
        ((cd[4] & 0x0f) << 4) | (cd[5] >> 4),
        ((cd[5] & 0x0f) << 4) | (cd[6] >> 4),
        (cd[6] & 0x0f) << 4,
    ])

    const subkeys: Uint8Array[] = []
    for (let round = 0; round < 16; round++) {
        c = leftShift28(c, SHIFTS[round])
        d = leftShift28(d, SHIFTS[round])
        const combined = new Uint8Array(7)
        combined[0] = c[0]
        combined[1] = c[1]
        combined[2] = c[2]
        combined[3] = (c[3] & 0xf0) | (d[0] >> 4)
        combined[4] = ((d[0] & 0x0f) << 4) | (d[1] >> 4)
        combined[5] = ((d[1] & 0x0f) << 4) | (d[2] >> 4)
        combined[6] = ((d[2] & 0x0f) << 4) | (d[3] >> 4)
        subkeys.push(permute(combined, PC2, 6))
    }
    return subkeys
}

function desF (r: Uint8Array, k: Uint8Array): Uint8Array {
    const exp = permute(r, E, 6)
    for (let i = 0; i < 6; i++) {
        exp[i] ^= k[i]
    }
    const sOut = new Uint8Array(4)
    for (let box = 0; box < 8; box++) {
        const bitOffset = box * 6
        let b6 = 0
        for (let i = 0; i < 6; i++) {
            b6 = (b6 << 1) | getBit(exp, bitOffset + i + 1)
        }
        const row = ((b6 & 0x20) >> 4) | (b6 & 0x01)
        const col = (b6 >> 1) & 0x0f
        const val = SBOX[box][row * 16 + col]
        if (box % 2 === 0) {
            sOut[box >> 1] |= val << 4
        } else {
            sOut[box >> 1] |= val
        }
    }
    return permute(sOut, P, 4)
}

function desEncryptBlock (block8: Uint8Array, subkeys: Uint8Array[]): Uint8Array {
    const ip = permute(block8, IP, 8)
    let l = ip.slice(0, 4)
    let r = ip.slice(4, 8)
    for (let round = 0; round < 16; round++) {
        const f = desF(r, subkeys[round])
        const nextR = new Uint8Array(4)
        for (let i = 0; i < 4; i++) {
            nextR[i] = l[i] ^ f[i]
        }
        l = r
        r = nextR
    }
    const preOut = new Uint8Array(8)
    preOut.set(r, 0)
    preOut.set(l, 4)
    return permute(preOut, FP, 8)
}

function reverseByteBits (b: number): number {
    let res = 0
    for (let i = 0; i < 8; i++) {
        res = (res << 1) | ((b >> i) & 1)
    }
    return res
}

export function vncEncryptChallenge (challenge: Buffer, password: string): Buffer {
    const pwBytes = Buffer.from(password, 'latin1')
    const key = new Uint8Array(8)
    for (let i = 0; i < 8; i++) {
        key[i] = reverseByteBits(i < pwBytes.length ? pwBytes[i] : 0)
    }
    const subkeys = generateSubkeys(key)
    const out = Buffer.alloc(16)
    Buffer.from(desEncryptBlock(challenge.subarray(0, 8), subkeys)).copy(out, 0)
    Buffer.from(desEncryptBlock(challenge.subarray(8, 16), subkeys)).copy(out, 8)
    return out
}