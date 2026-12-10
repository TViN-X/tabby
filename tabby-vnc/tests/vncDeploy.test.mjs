import test from 'node:test'
import assert from 'node:assert/strict'
import {
    buildUltraVncInstallScript,
    buildOneShotPowerShellCommand,
    buildLinuxX11VncScript,
} from '../src/vncDeployScripts.ts'

test('buildUltraVncInstallScript escapes quotes and configures port and service', () => {
    const script = buildUltraVncInstallScript({
        password: "P@ss'123",
        port: 5901,
        installerUrl: 'https://example.com/uvnc.exe',
    })
    assert.ok(script.includes("$VncPassword = 'P@ss''123'"))
    assert.ok(script.includes('$VncPort = 5901'))
    assert.ok(script.includes('https://example.com/uvnc.exe'))
    assert.ok(script.includes('uvnc_service'))
    assert.ok(script.includes('TABBY_VNC_INSTALL_OK'))
})

test('buildOneShotPowerShellCommand encodes valid UTF-16LE base64', () => {
    const cmd = buildOneShotPowerShellCommand({ password: 'secret', port: 5900 })
    assert.ok(cmd.startsWith('powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand '))
    const b64 = cmd.split('-EncodedCommand ')[1]
    const decoded = Buffer.from(b64, 'base64').toString('utf16le')
    assert.ok(decoded.includes("$VncPassword = 'secret'"))
    assert.ok(decoded.includes('TABBY_VNC_INSTALL_OK'))
})

test('buildUltraVncInstallScript offline mode uses localInstallerPath without network calls', () => {
    const script = buildUltraVncInstallScript({
        password: 'secret',
        port: 5900,
        localInstallerPath: '__ENV__',
    })
    assert.ok(script.includes('TABBY_UVNC_LOCAL_EXE'))
    assert.ok(script.includes('msiexec.exe'))
    assert.ok(script.includes('VALUE_OF_PASSWORD'))
    assert.ok(script.includes('SET_ALLOWLOOPBACK=1'))
    assert.ok(script.includes('tvnserver'))
    assert.ok(!script.includes('api.github.com'))
})

test('buildLinuxX11VncScript escapes password and sets port', () => {
    const sh = buildLinuxX11VncScript("pa'ss", 5902)
    assert.ok(sh.includes("pa'\\''ss"))
    assert.ok(sh.includes('-rfbport 5902'))
    assert.ok(sh.includes('TABBY_VNC_INSTALL_OK'))
})
