$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Target = Join-Path $Root ".env"
if (Test-Path $Target) {
    Write-Host "File .env already exists. Nothing changed."
    exit 0
}
function New-Hex([int]$Length) {
    $Random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $Bytes = New-Object byte[] $Length
        $Random.GetBytes($Bytes)
        return ([BitConverter]::ToString($Bytes)).Replace("-", "").ToLowerInvariant()
    } finally { $Random.Dispose() }
}
$Template = [System.IO.File]::ReadAllText((Join-Path $Root ".env.example"))
$Content = $Template -replace '(?m)^JWT_SECRET=.*$', ("JWT_SECRET=" + (New-Hex 48))
$Content = $Content -replace '(?m)^POSTGRES_PASSWORD=.*$', ("POSTGRES_PASSWORD=" + (New-Hex 24))
$Stream = [System.IO.File]::Open($Target,[System.IO.FileMode]::CreateNew)
try {
    $Writer = New-Object System.IO.StreamWriter $Stream
    try { $Writer.Write($Content) } finally { $Writer.Dispose() }
} finally { $Stream.Dispose() }
Write-Host "Created .env"
