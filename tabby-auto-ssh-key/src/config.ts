import { ConfigProvider } from 'tabby-core'
import { SSHKeyAlgorithm } from './sshKeygen'

export interface ProfileKeyEntry {
    vaultUri: string
    publicKey: string
    fingerprint: string
    algorithm: SSHKeyAlgorithm
    createdAt: string
}

export interface AutoSSHKeyConfig {
    enabled: boolean
    algorithm: SSHKeyAlgorithm
    keyComment: string
    defaultKeyVaultUri: string | null
    defaultPublicKey: string | null
    defaultKeyFingerprint: string | null
    defaultKeyAlgorithm: SSHKeyAlgorithm | null
    profileKeys: Record<string, ProfileKeyEntry>
    excludedProfileIds: string[]
}

export class AutoSSHKeyConfigProvider extends ConfigProvider {
    defaults = {
        autoSshKey: {
            enabled: true,
            algorithm: 'ed25519',
            keyComment: 'tabby-auto-ssh-key',
            defaultKeyVaultUri: null,
            defaultPublicKey: null,
            defaultKeyFingerprint: null,
            defaultKeyAlgorithm: null,
            profileKeys: {},
            excludedProfileIds: [],
        } as AutoSSHKeyConfig,
    }
}
