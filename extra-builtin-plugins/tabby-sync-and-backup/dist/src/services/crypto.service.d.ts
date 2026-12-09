export type EncryptionStatus = 'unencrypted' | 'encrypted_matches' | 'encrypted_different' | 'encrypted_unknown';
export declare class CryptoService {
    /**
     * Check if a raw string starts with the encrypted magic marker
     */
    static isEncrypted(rawContent: string): boolean;
    /**
     * Encrypt arbitrary string with a master password using AES-256-GCM
     */
    static encrypt(plaintext: string, password: string): string;
    /**
     * Decrypt encrypted container with master password
     */
    static decrypt(encryptedPayload: string, password: string): string;
    /**
     * Check if a password can decrypt the payload without decrypting the full ciphertext.
     * Extremely fast (takes < 0.5ms) using the 16-byte verifier block.
     */
    static checkPassword(encryptedPayload: string, password?: string): EncryptionStatus;
    /**
     * Re-encrypt an encrypted payload with a new password
     */
    static reEncrypt(encryptedPayload: string, oldPassword: string, newPassword: string): string;
    private static parseContainer;
}
