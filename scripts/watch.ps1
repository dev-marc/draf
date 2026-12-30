<#
.SYNOPSIS
  Installs "Draf PR" on a Wear OS watch over Wi-Fi, and judges its recordings. Works in Windows PowerShell 5.1.
.DESCRIPTION
  Needs only Docker Desktop, and a watch with wireless debugging on. First run build-watch.ps1.
  See docker/android-build/README.md.
.PARAMETER Pair
  Once per watch: the address below "Pair new device" on the watch. Then type the code of the watch.
.PARAMETER Install
  The address on the main screen of wireless debugging. Installs dist\watch\draf-watch.apk and keeps the recordings.
.PARAMETER Check
  The same address. Shows for each recording whether GPS kept going. It never shows where you were.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory, ParameterSetName = 'pair')][string]$Pair,
    [Parameter(Mandatory, ParameterSetName = 'install')][string]$Install,
    [Parameter(Mandatory, ParameterSetName = 'check')][string]$Check
)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$action = $PSCmdlet.ParameterSetName
$address = "$Pair$Install$Check"
if ($address -notmatch '^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$') { throw 'Use the address of the watch with its port, such as 192.168.1.20:37123.' }
$output = Join-Path $root 'dist\watch'
if ($action -eq 'install' -and -not (Test-Path -LiteralPath (Join-Path $output 'draf-watch.apk'))) { throw 'First run .\scripts\build-watch.ps1.' }

$arguments = @('run', '--rm', '--init', '--env', 'HOME=/cache/adb', '--mount', 'type=volume,source=draf-android-adb,target=/cache/adb')
if ($action -eq 'pair') { $arguments += '-it' }
if ($action -eq 'install') { $arguments += @('--mount', "type=bind,source=$output,target=/out,readonly") }
if ($action -eq 'check') { $arguments += @('--mount', "type=bind,source=$(Join-Path $root 'scripts\watch-check.mjs'),target=/scripts/watch-check.mjs,readonly") }
$ErrorActionPreference = 'Continue'
& docker @arguments draf-android-build watch.sh $action $address
exit $LASTEXITCODE
