<#
.SYNOPSIS
  Tests the watch app and builds "Draf PR" for a Wear OS watch, in a Docker container. Works in Windows PowerShell 5.1.
.DESCRIPTION
  Needs only Docker Desktop. The app gets the public test key, so no signing key is needed.
  See docker/android-build/README.md.
.PARAMETER BuildNumber
  Only to install over a build of a pull request: a number that is not lower.
#>
[CmdletBinding()]
param([ValidateRange(1, 2100000000)][int]$BuildNumber = 3)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$output = Join-Path $root 'dist\watch'
$image = 'draf-android-build'

function Invoke-Docker {
    param([string]$What, [string[]]$Arguments)
    # Docker writes progress to stderr; with 'Stop', PowerShell 5.1 treats that as an error when output is redirected.
    $ErrorActionPreference = 'Continue'
    & docker @Arguments | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE). See the output above." }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker is not installed or not on PATH.' }

Write-Host '== Build image (the first time takes several minutes)'
Invoke-Docker 'Building the image' @('build', '--tag', $image, (Join-Path $root 'docker\android-build'))

Write-Host '== Test and build the watch app'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$mounts = @()
# Only what the build needs. The rest of the project can have private files.
foreach ($path in 'src/watch', 'src/app/package-lock.json', 'tests/fixtures/synthetic') {
    $mounts += @('--mount', "type=bind,source=$(Join-Path $root $path),target=/repo/$path,readonly")
}
Invoke-Docker 'Building the watch app' (@('run', '--rm', '--init') + $mounts + @(
    '--mount', "type=bind,source=$output,target=/staging",
    '--mount', 'type=volume,source=draf-android-npm,target=/cache/npm',
    '--mount', 'type=volume,source=draf-android-gradle,target=/cache/gradle',
    '--env', 'DRAF_VERSION=local',
    '--env', "DRAF_BUILD=$BuildNumber",
    $image, 'build-watch.sh'))

Write-Host ''
Write-Host "APK ready: $(Join-Path $output 'draf-watch.apk')" -ForegroundColor Green
Write-Host "All screens: $(Join-Path $output 'screens')"
