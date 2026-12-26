param(
  [Parameter(Mandatory = $true)][string] $PgCtl,
  [Parameter(Mandatory = $true)][string] $DataDirectory,
  [Parameter(Mandatory = $true)][string] $LogFile,
  [ValidateRange(1024, 65535)][int] $Port = 55432
)

$ErrorActionPreference = 'Stop'
$pgExecutable = (Resolve-Path -LiteralPath $PgCtl).Path
$pgDataDirectory = (Resolve-Path -LiteralPath $DataDirectory).Path
if (-not (Test-Path -LiteralPath (Join-Path $pgDataDirectory 'PG_VERSION') -PathType Leaf)) {
  throw 'Expected an existing PostgreSQL cluster; this helper never initializes data.'
}

# Windows paths cannot contain double quotes. Quote each path for the native
# argument parser; no command string is evaluated and no credentials are passed.
$pgArguments = @(
  '-D', ('"' + $pgDataDirectory + '"'),
  '-l', ('"' + $LogFile + '"'),
  '-o', ('"-h 127.0.0.1 -p ' + $Port + '"'),
  '-t', '180', 'start', '-w'
)
Start-Process -FilePath $pgExecutable -ArgumentList $pgArguments -WindowStyle Hidden | Out-Null
