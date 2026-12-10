export interface UltraVncInstallOptions {
    password: string
    port?: number
    localInstallerPath?: string
    installerUrl?: string
}

const DEFAULT_ULTRAVNC_URL = 'https://www.tightvnc.com/download/2.8.85/tightvnc-2.8.85-gpl-setup-64bit.msi'

function escapePsSingleQuotes (value: string): string {
    return value.replace(/'/g, "''")
}

function escapeShSingleQuotes (value: string): string {
    return value.replace(/'/g, "'\\''")
}

export function buildUltraVncInstallScript (options: UltraVncInstallOptions): string {
    const port = options.port && options.port > 0 ? options.port : 5900
    const safePassword = escapePsSingleQuotes(options.password)
    const safeLocal = options.localInstallerPath ? escapePsSingleQuotes(options.localInstallerPath.trim()) : ''
    const safeUrl = options.installerUrl ? escapePsSingleQuotes(options.installerUrl.trim()) : ''

    return [
        "$ErrorActionPreference = 'Stop'",
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        '$OutputEncoding = [System.Text.Encoding]::UTF8',
        '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12',
        `$VncPassword = '${safePassword}'`,
        `$VncPort = ${port}`,
        `$LocalInstaller = '${safeLocal}'`,
        `$CustomUrl = '${safeUrl}'`,
        '$TempDir = Join-Path $env:TEMP ("tabby-uvnc-" + [guid]::NewGuid().ToString("N"))',
        'New-Item -ItemType Directory -Force -Path $TempDir | Out-Null',
        'try {',
        '  $InstallerPath = Join-Path $TempDir "UltraVNC_Setup.exe"',
        '  $InfPath = Join-Path $TempDir "uvnc.inf"',
        '  if ($LocalInstaller -eq "__ENV__") { $LocalInstaller = $env:TABBY_UVNC_LOCAL_EXE }',
        '  if ($LocalInstaller) {',
        '    if (-not (Test-Path $LocalInstaller)) { throw "Локальный установщик UltraVNC не найден: $LocalInstaller" }',
        '    $InstallerPath = $LocalInstaller',
        '  } else {',
        `    if (-not $CustomUrl) { $CustomUrl = '${DEFAULT_ULTRAVNC_URL}' }`,
        '    if (Test-Path $CustomUrl) {',
        '      $InstallerPath = $CustomUrl',
        '    } else {',
        '      if ($CustomUrl -match "\\.msi($|\\?)") { $InstallerPath = Join-Path $TempDir "VNC_Setup.msi" } else { $InstallerPath = Join-Path $TempDir "VNC_Setup.exe" }',
        '      Write-Host "Downloading VNC installer from $CustomUrl..."',
        '      Invoke-WebRequest -Uri $CustomUrl -OutFile $InstallerPath -UseBasicParsing',
        '    }',
        '  }',
        '  if ($InstallerPath -match "\\.msi$") {',
        '    Write-Host "Installing TightVNC Server silently..."',
        '    $msiPass = $VncPassword.Replace(\'"\', \'""\')',
        '    $msiArgs = "/i `"$InstallerPath`" /quiet /norestart ADDLOCAL=Server SERVER_REGISTER_AS_SERVICE=1 SERVER_ADD_FIREWALL_EXCEPTION=1 SERVER_ALLOW_SAS=1 SET_USEVNCAUTHENTICATION=1 VALUE_OF_USEVNCAUTHENTICATION=1 SET_PASSWORD=1 VALUE_OF_PASSWORD=`"$msiPass`" SET_RFBPORT=1 VALUE_OF_RFBPORT=$VncPort SET_ALLOWLOOPBACK=1 VALUE_OF_ALLOWLOOPBACK=1"',
        '    $proc = Start-Process -FilePath "msiexec.exe" -ArgumentList $msiArgs -Wait -PassThru',
        '    if ($proc.ExitCode -notin @(0, 3010)) { throw "TightVNC MSI installer exited with code $($proc.ExitCode)" }',
        '    try {',
        '      if (-not (Get-NetFirewallRule -DisplayName "TightVNC Server" -ErrorAction SilentlyContinue)) {',
        '        New-NetFirewallRule -DisplayName "TightVNC Server" -Direction Inbound -Protocol TCP -LocalPort $VncPort -Action Allow | Out-Null',
        '      }',
        '    } catch {}',
        '    if (Get-Service -Name "tvnserver" -ErrorAction SilentlyContinue) {',
        '      Restart-Service -Name "tvnserver" -Force',
        '    }',
        '  } else {',
        '    $inf = @(',
        '      "[Setup]"',
        '      "Lang=en"',
        '      "Group=UltraVNC"',
        '      "NoIcons=1"',
        '      "SetupType=custom"',
        '      "Components=ultravnc_server"',
        '      "Tasks=installservice,startservice"',
        '    ) -join "`r`n"',
        '    Set-Content -Path $InfPath -Value $inf -Encoding ASCII',
        '    Write-Host "Installing UltraVNC Server silently..."',
        '    $proc = Start-Process -FilePath $InstallerPath -ArgumentList "/SP- /VERYSILENT /SUPPRESSMSGBOXES /NOCANCEL /NORESTART /LOADINF=`"$InfPath`"" -Wait -PassThru',
        '    if ($proc.ExitCode -ne 0) { throw "UltraVNC installer exited with code $($proc.ExitCode)" }',
        '    $uvncDir = @("C:\\Program Files\\uvnc bvba\\UltraVNC", "C:\\Program Files (x86)\\uvnc bvba\\UltraVNC") | Where-Object { Test-Path $_ } | Select-Object -First 1',
        '    if (-not $uvncDir) { throw "UltraVNC installation directory not found" }',
        '    $setpasswd = Join-Path $uvncDir "setpasswd.exe"',
        '    if (Test-Path $setpasswd) {',
        '      & $setpasswd $VncPassword | Out-Null',
        '    }',
        '    foreach ($iniPath in @((Join-Path $uvncDir "ultravnc.ini"), "C:\\ProgramData\\UltraVNC\\ultravnc.ini")) {',
        '      if (Test-Path $iniPath) {',
        '        $ini = Get-Content $iniPath -Raw',
        '        if ($ini -match "(?m)^PortNumber=" ) { $ini = $ini -replace "(?m)^PortNumber=.*$", "PortNumber=$VncPort" } else { $ini += "`r`nPortNumber=$VncPort`r`n" }',
        '        Set-Content -Path $iniPath -Value $ini -Encoding ASCII',
        '      }',
        '    }',
        '    try {',
        '      if (-not (Get-NetFirewallRule -DisplayName "UltraVNC Server" -ErrorAction SilentlyContinue)) {',
        '        New-NetFirewallRule -DisplayName "UltraVNC Server" -Direction Inbound -Protocol TCP -LocalPort $VncPort -Action Allow | Out-Null',
        '      }',
        '    } catch {}',
        '    if (Get-Service -Name "uvnc_service" -ErrorAction SilentlyContinue) {',
        '      Restart-Service -Name "uvnc_service" -Force',
        '    }',
        '  }',
        '  Write-Host "TABBY_VNC_INSTALL_OK"',
        '} finally {',
        '  Remove-Item -Recurse -Force $TempDir -ErrorAction SilentlyContinue',
        '}',
    ].join('\n')
}

export function buildOneShotPowerShellCommand (options: UltraVncInstallOptions): string {
    const script = buildUltraVncInstallScript(options)
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    return `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`
}

export function buildLinuxX11VncScript (password: string, port = 5900): string {
    const safePass = escapeShSingleQuotes(password)
    const rfbPort = port > 0 ? port : 5900
    return [
        'set -e',
        'if ! command -v x11vnc >/dev/null 2>&1; then',
        '  if command -v apt-get >/dev/null 2>&1; then sudo apt-get update && sudo apt-get install -y x11vnc;',
        '  elif command -v dnf >/dev/null 2>&1; then sudo dnf install -y x11vnc;',
        '  elif command -v pacman >/dev/null 2>&1; then sudo pacman -Sy --noconfirm x11vnc;',
        '  else echo "Unsupported package manager"; exit 1; fi',
        'fi',
        'mkdir -p ~/.vnc',
        `x11vnc -storepasswd '${safePass}' ~/.vnc/passwd`,
        `nohup x11vnc -display :0 -rfbauth ~/.vnc/passwd -rfbport ${rfbPort} -forever -shared -bg >/tmp/tabby-x11vnc.log 2>&1 || true`,
        'echo "TABBY_VNC_INSTALL_OK"',
    ].join('\n')
}
