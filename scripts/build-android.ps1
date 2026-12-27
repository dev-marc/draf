<#
.SYNOPSIS
  Builds the signed Draf APK in a Docker container. Works in Windows PowerShell 5.1.
.DESCRIPTION
  Needs only Docker Desktop. Normally pass no parameters.
  See docker/android-build/README.md.
.PARAMETER CreateSigningKey
  Only for the very first build: creates the signing key and records its fingerprint.
.PARAMETER BuildNumber
  Only to install over a release or test build: the build number at the bottom of the app's settings.
.PARAMETER AppDir
  For testing: another app folder.
.PARAMETER OutputDir
  For testing: another output folder.
.PARAMETER SigningDir
  For testing: another signing folder. Requires -FingerprintFile.
.PARAMETER FingerprintFile
  For testing: another file with the recorded fingerprint. Requires -SigningDir.
#>
[CmdletBinding()]
param(
    [switch]$CreateSigningKey,
    [ValidateRange(1, 2100000000)][int]$BuildNumber = 3,
    [string]$AppDir,
    [string]$OutputDir,
    [string]$SigningDir,
    [string]$FingerprintFile
)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$image = 'draf-android-build'
# Otherwise a test key could end up in the real fingerprint file, or the real key in a test file.
if ([bool]$SigningDir -ne [bool]$FingerprintFile) { throw 'Use -SigningDir and -FingerprintFile together.' }
if (-not $AppDir) { $AppDir = Join-Path $root 'src\app' }
if (-not $OutputDir) { $OutputDir = Join-Path $root 'dist\android' }
if (-not $SigningDir) { $SigningDir = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.draf-signing' }
if (-not $FingerprintFile) { $FingerprintFile = Join-Path $root 'docker\android-build\signing-certificate.sha256' }

# .NET and Docker need absolute paths.
$resolve = { param($p) $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($p).TrimEnd('\') }
$AppDir = & $resolve $AppDir
$OutputDir = & $resolve $OutputDir
$SigningDir = & $resolve $SigningDir
$FingerprintFile = & $resolve $FingerprintFile

function Invoke-Docker {
    param([string]$What, [string[]]$Arguments)
    # Docker writes progress to stderr; with 'Stop', PowerShell 5.1 treats that as an error when output is redirected.
    $ErrorActionPreference = 'Continue'
    & docker @Arguments | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE). See the output above." }
}

function Get-KeyFingerprint {
    $ErrorActionPreference = 'Continue'
    $output = & docker run --rm --network none --mount "type=bind,source=$SigningDir,target=/signing,readonly" $image fingerprint.sh
    if ($LASTEXITCODE -ne 0 -or "$output" -cnotmatch '^[0-9a-f]{64}$') {
        throw "Could not read the key in $SigningDir. Do draf-release.p12 and password.txt belong together? If not, restore both from your backup."
    }
    "$output"
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker is not installed or not on PATH.' }
if (-not (Test-Path -LiteralPath (Join-Path $AppDir 'package.json'))) { throw "No app found in $AppDir." }
if (($SigningDir + '\').StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'The signing folder must be outside the repository.'
}

$readme = 'docker/android-build/README.md'
$keystore = Join-Path $SigningDir 'draf-release.p12'
$password = Join-Path $SigningDir 'password.txt'
# Present from the creation of the key until its fingerprint is recorded, so an interrupted first run can be finished.
$pending = Join-Path $SigningDir 'fingerprint-not-recorded-yet.txt'
$builtFingerprint = Join-Path $OutputDir 'certificate-sha256.txt'

# All decisions about the key are made here, before anything is created.
$recorded = $null
if (Test-Path -LiteralPath $FingerprintFile) {
    $recorded = [IO.File]::ReadAllText($FingerprintFile).Trim()
    if ($recorded -cnotmatch '^[0-9a-f]{64}$') {
        throw "$FingerprintFile does not contain a valid fingerprint. Restore it from git, or see 'If the fingerprint file is missing' in $readme. Nothing was changed."
    }
}
$hasKey = (Test-Path -LiteralPath $keystore) -and (Test-Path -LiteralPath $password)
$isPending = $hasKey -and (Test-Path -LiteralPath $pending)

if ((Test-Path -LiteralPath $SigningDir) -and -not $hasKey) {
    throw "$SigningDir must contain draf-release.p12 and password.txt. Restore them from your backup. Nothing was changed. If there never was a key, delete that folder and see 'First build' in $readme."
}
if ($CreateSigningKey -and $recorded) {
    if ($hasKey) { throw "A signing key is already recorded in $FingerprintFile. Run the script again without -CreateSigningKey. Nothing was changed." }
    throw "A signing key is already recorded in $FingerprintFile, so no new key is created. Restore the folder $SigningDir from your backup, then run without -CreateSigningKey. No backup? See 'If the key is lost' in $readme."
}
if ($CreateSigningKey -and $hasKey -and -not $isPending) {
    throw "$SigningDir already contains a key, so no new key is created. The file $FingerprintFile is missing. Restore it from git, or see 'If the fingerprint file is missing' in $readme."
}
if (-not $hasKey) {
    if ($recorded) {
        throw "The signing folder $SigningDir is missing. Restore it from your backup. Do not create a new key: that would force an uninstall, which deletes the runs on the phone. No backup? See 'If the key is lost' in $readme."
    }
    if (Test-Path -LiteralPath $builtFingerprint) {
        throw "An APK was signed before (see $builtFingerprint), but the signing folder $SigningDir and $FingerprintFile are missing. Restore the folder from your backup and the file from git. No backup? See 'If the key is lost' in $readme."
    }
    if (-not $CreateSigningKey) {
        throw "There is no signing key in $SigningDir and no recorded fingerprint in $FingerprintFile. Nothing was created. If you built Draf before, also on another PC, restore the folder from your backup and the file from git. Only if this is the very first build: run the script again with -CreateSigningKey."
    }
    if (-not (Test-Path -LiteralPath (Split-Path -Parent $FingerprintFile))) { throw "The folder of $FingerprintFile does not exist." }
} elseif ($isPending -and -not $recorded -and -not $CreateSigningKey) {
    throw "The first run was interrupted: the key in $SigningDir was created, but its fingerprint was not recorded. Run the script again with -CreateSigningKey to finish. The existing key is kept."
}

Write-Host '== Build image (the first time takes several minutes)'
Invoke-Docker 'Building the image' @('build', '--tag', $image, (Join-Path $root 'docker\android-build'))

if (-not $hasKey) {
    Write-Host '== Creating the signing key (once)'
    # Built in a temporary folder and then renamed, so a half-made key is never used.
    $newDir = "$SigningDir.new-" + [Guid]::NewGuid().ToString('N')
    try {
        New-Item -ItemType Directory -Path $newDir | Out-Null
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        [IO.File]::WriteAllText((Join-Path $newDir 'password.txt'), [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant())
        [IO.File]::WriteAllText((Join-Path $newDir (Split-Path -Leaf $pending)), 'The build script removes this file once the fingerprint of the key is recorded.')
        Invoke-Docker 'Creating the signing key' @('run', '--rm', '--network', 'none',
            '--mount', "type=bind,source=$newDir,target=/signing", $image, 'create-keystore.sh')
        # Fails if the folder has appeared in the meantime; it never overwrites.
        [IO.Directory]::Move($newDir, $SigningDir)
        $isPending = $true
    } finally {
        # Only left when something failed. Nothing was ever signed with this key.
        if (Test-Path -LiteralPath $newDir) { Remove-Item -LiteralPath $newDir -Recurse -Force }
    }
}

Write-Host '== Check signing key'
$fingerprint = Get-KeyFingerprint
if (-not $recorded) {
    if (-not $isPending) {
        throw "The file $FingerprintFile is missing, so the key in $SigningDir cannot be checked. Restore the file from git, or see 'If the fingerprint file is missing' in $readme. The fingerprint of the key in that folder is $fingerprint."
    }
    # Written next to the target and then renamed, so the file is never half-written. It never overwrites.
    $newFile = "$FingerprintFile.new-" + [Guid]::NewGuid().ToString('N')
    try {
        [IO.File]::WriteAllText($newFile, "$fingerprint`n")
        [IO.File]::Move($newFile, $FingerprintFile)
    } finally {
        if (Test-Path -LiteralPath $newFile) { Remove-Item -LiteralPath $newFile -Force }
    }
    $recorded = $fingerprint
    Write-Host "Fingerprint recorded in $FingerprintFile. COMMIT THIS FILE; it is not secret." -ForegroundColor Yellow
}
if ($fingerprint -cne $recorded) {
    throw "The key in $SigningDir is not the key recorded in $FingerprintFile (found $fingerprint, recorded $recorded). An APK signed with it cannot update the installed app. Restore the original signing folder from your backup."
}
if ($isPending) { Remove-Item -LiteralPath $pending -Force }

$staging = Join-Path ([IO.Path]::GetTempPath()) ('draf-apk-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $staging | Out-Null
try {
    Write-Host '== Build APK'
    Invoke-Docker 'Building the APK' @('run', '--rm', '--init',
        '--mount', "type=bind,source=$AppDir,target=/src,readonly",
        '--mount', "type=bind,source=$staging,target=/staging",
        '--mount', 'type=volume,source=draf-android-npm,target=/cache/npm',
        '--mount', 'type=volume,source=draf-android-gradle,target=/cache/gradle',
        '--env', 'DRAF_VERSION=local',
        '--env', "DRAF_BUILD=$BuildNumber",
        $image)

    Write-Host '== Sign and check APK'
    New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
    Invoke-Docker 'Signing the APK' @('run', '--rm', '--network', 'none',
        '--mount', "type=bind,source=$staging,target=/staging,readonly",
        '--mount', "type=bind,source=$SigningDir,target=/signing,readonly",
        '--mount', "type=bind,source=$OutputDir,target=/out",
        '--env', "EXPECTED_CERT=$recorded",
        '--env', 'EXPECTED_VERSION=local',
        '--env', "EXPECTED_BUILD=$BuildNumber",
        $image, 'sign.sh')
} finally {
    Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "APK ready: $(Join-Path $OutputDir 'draf.apk')" -ForegroundColor Green
Write-Host "App bundle for Google Play: $(Join-Path $OutputDir 'draf.aab')"
Write-Host "BACK UP THIS FOLDER: $SigningDir" -ForegroundColor Yellow
Write-Host 'Without that key, a new version cannot be installed over the old one, and uninstalling deletes the runs on the phone. Keep the backup private.'
