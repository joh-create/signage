# One-command local run (Windows PowerShell 5.1+). Starts MariaDB, builds the dashboard if needed,
# migrates + seeds the database, then runs the API which also serves the dashboard and the web player.
#
#   powershell -ExecutionPolicy Bypass -File .\run.ps1            # normal start
#   powershell -ExecutionPolicy Bypass -File .\run.ps1 -Rebuild   # rebuild the dashboard first
#
# Stop with Ctrl+C (the database keeps running in the background; it is reused next time).
param([switch]$Rebuild)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'backend'
$dashboard = Join-Path $root 'dashboard'

$nodeDir = 'C:\Program Files\nodejs'
if (Test-Path $nodeDir) { $env:Path = "$nodeDir;$env:Path" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 22+ is required: https://nodejs.org' }

function Read-DotEnv($path) {
  $vals = @{}
  if (Test-Path $path) {
    foreach ($line in Get-Content $path) {
      if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $vals[$Matches[1]] = $Matches[2].Trim() }
    }
  }
  return $vals
}

function Test-Port($port) {
  return [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}

function Invoke-Checked($what, [scriptblock]$block) {
  & $block
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

# ---------------------------------------------------------------- config
if (-not (Test-Path (Join-Path $backend '.env'))) {
  Copy-Item (Join-Path $backend '.env.example') (Join-Path $backend '.env')
  Write-Host 'Created backend\.env from .env.example - review DB_* and ADMIN_* settings.' -ForegroundColor Yellow
}
$envVals = Read-DotEnv (Join-Path $backend '.env')
$apiPort = if ($envVals['PORT']) { [int]$envVals['PORT'] } else { 4000 }
$dbPort = if ($envVals['DB_PORT']) { [int]$envVals['DB_PORT'] } else { 3306 }
$dbUser = if ($envVals['DB_USER']) { $envVals['DB_USER'] } else { 'signage' }
$dbPass = if ($envVals['DB_PASSWORD']) { $envVals['DB_PASSWORD'] } else { 'signage' }
$dbName = if ($envVals['DB_NAME']) { $envVals['DB_NAME'] } else { 'signage' }

if (Test-Port $apiPort) { throw "Port $apiPort is already in use (another API instance?). Stop it or change PORT in backend\.env." }

# ---------------------------------------------------------------- database (dedicated MariaDB instance)
$mariaBin = Get-ChildItem 'C:\Program Files' -Directory -Filter 'MariaDB*' -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending | Select-Object -First 1 | ForEach-Object { Join-Path $_.FullName 'bin' }
$dataDir = Join-Path $env:LOCALAPPDATA 'signage-mariadb\data'
$myIni = Join-Path $dataDir 'my.ini'

if (Test-Port $dbPort) {
  Write-Host "Database already listening on port $dbPort." -ForegroundColor DarkGray
} elseif ($mariaBin) {
  $fresh = -not (Test-Path $myIni)
  if ($fresh) {
    Write-Host "Initialising a new MariaDB data folder in $dataDir (port $dbPort)..."
    New-Item -ItemType Directory -Force (Split-Path $dataDir) | Out-Null
    Invoke-Checked 'mariadb-install-db' { & (Join-Path $mariaBin 'mariadb-install-db.exe') "--datadir=$dataDir" "--port=$dbPort" '--password=rootdev' | Out-Null }
  }
  Write-Host "Starting MariaDB on port $dbPort..."
  Start-Process -FilePath (Join-Path $mariaBin 'mysqld.exe') -ArgumentList "--defaults-file=`"$myIni`"" -WindowStyle Hidden
  $deadline = (Get-Date).AddSeconds(30)
  while (-not (Test-Port $dbPort)) {
    if ((Get-Date) -gt $deadline) { throw "MariaDB did not start on port $dbPort. Check $dataDir\*.err" }
    Start-Sleep -Milliseconds 500
  }
  if ($fresh) {
    $sql = "CREATE DATABASE IF NOT EXISTS $dbName CHARACTER SET utf8mb4; " +
      "CREATE USER IF NOT EXISTS '$dbUser'@'localhost' IDENTIFIED BY '$dbPass'; " +
      "CREATE USER IF NOT EXISTS '$dbUser'@'127.0.0.1' IDENTIFIED BY '$dbPass'; " +
      "GRANT ALL ON $dbName.* TO '$dbUser'@'localhost'; GRANT ALL ON $dbName.* TO '$dbUser'@'127.0.0.1';"
    Invoke-Checked 'create database' { & (Join-Path $mariaBin 'mariadb.exe') '--host=127.0.0.1' "--port=$dbPort" '--user=root' '--password=rootdev' -e $sql }
  }
} else {
  throw "Nothing is listening on port $dbPort and MariaDB is not installed. Install MariaDB or MySQL 8 and set DB_* in backend\.env."
}

# ---------------------------------------------------------------- dashboard build (served by the API)
if ($Rebuild -or -not (Test-Path (Join-Path $dashboard 'dist\index.html'))) {
  Write-Host 'Building the dashboard...'
  Push-Location $dashboard
  try {
    if (-not (Test-Path 'node_modules')) { Invoke-Checked 'npm install (dashboard)' { npm install --no-fund --no-audit } }
    $env:VITE_API_URL = '/api/v1' # same origin as the API
    Invoke-Checked 'dashboard build' { npm run build }
  } finally {
    Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
    Pop-Location
  }
}

# ---------------------------------------------------------------- API
Push-Location $backend
try {
  if (-not (Test-Path 'node_modules')) { Invoke-Checked 'npm install (backend)' { npm install --no-fund --no-audit } }
  Invoke-Checked 'migrations' { npm run --silent migrate }
  Invoke-Checked 'seed' { npm run --silent seed }

  $ip = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    Select-Object -First 1 | ForEach-Object { @($_.IPv4Address)[0].IPAddress }
  if (-not $ip) { $ip = 'localhost' }

  Write-Host ''
  Write-Host '  Signage is running' -ForegroundColor Green
  Write-Host "  Dashboard     http://localhost:$apiPort        (login: $($envVals['ADMIN_EMAIL']))"
  Write-Host "  Web player    http://${ip}:$apiPort/player     <- open this on any tablet on the same Wi-Fi"
  Write-Host "  API docs      http://localhost:$apiPort/docs"
  Write-Host "  Fake screen   cd backend; npm run fake-device"
  Write-Host ''
  Write-Host "  Tablet can't connect? Allow the port once in an *admin* PowerShell:" -ForegroundColor DarkGray
  Write-Host "    netsh advfirewall firewall add rule name=`"Signage $apiPort`" dir=in action=allow protocol=TCP localport=$apiPort profile=private" -ForegroundColor DarkGray
  Write-Host '  Ctrl+C to stop.' -ForegroundColor DarkGray
  Write-Host ''

  # No --watch: OneDrive sync touches files and would restart the server constantly.
  node --env-file=.env src/server.js
} finally {
  Pop-Location
}
