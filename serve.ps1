# Mini static server for local preview (loopback only, no admin needed)
$ErrorActionPreference = 'SilentlyContinue'
$port = 8321
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.md'   = 'text/markdown; charset=utf-8'
  '.txt'  = 'text/plain; charset=utf-8'
  '.jpg'  = 'image/jpeg'
  '.png'  = 'image/png'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.xml'  = 'application/xml; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
try {
  $listener.Start()
} catch {
  # Server already running: just open the pages and exit.
  Start-Process "http://localhost:$port/index.html"
  Start-Process "http://localhost:$port/%E5%86%99%E6%96%87%E7%AB%A0%E5%8A%A9%E6%89%8B.html"
  exit 0
}
Write-Host ("Serving {0} at http://localhost:{1}/  (Ctrl+C to stop)" -f $root, $port)
Start-Process "http://localhost:$port/index.html"
Start-Process "http://localhost:$port/%E5%86%99%E6%96%87%E7%AB%A0%E5%8A%A9%E6%89%8B.html"

while ($true) {
  $client = $listener.AcceptTcpClient()
  $stream = $client.GetStream()
  $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
  try {
    $requestLine = $reader.ReadLine()
    if (-not $requestLine) { $client.Close(); continue }
    $parts = $requestLine.Split(' ')
    if ($parts.Length -lt 2) { $client.Close(); continue }
    $rawPath = $parts[1]

    # consume remaining headers
    while ($true) {
      $line = $reader.ReadLine()
      if ($line -eq '' -or $null -eq $line) { break }
    }

    $urlPath = $rawPath.Split('?')[0]
    $urlPath = [Uri]::UnescapeDataString($urlPath)
    if ($urlPath -eq '/') { $urlPath = '/index.html' }
    $filePath = Join-Path $root ($urlPath.TrimStart('/') -replace '/', '\')

    # path traversal protection
    $fullRoot = [System.IO.Path]::GetFullPath($root)
    $fullFile = [System.IO.Path]::GetFullPath($filePath)
    if (-not $fullFile.StartsWith($fullRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
      $body = 'Forbidden'
      $resp = "HTTP/1.1 403 Forbidden`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n$body"
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($resp)
      $stream.Write($bytes, 0, $bytes.Length)
      $client.Close(); continue
    }

    if (Test-Path $filePath -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
      $ct = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $data = [System.IO.File]::ReadAllBytes($filePath)
      $header = "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($data.Length)`r`nConnection: close`r`nCache-Control: no-cache`r`n`r`n"
      $hbytes = [System.Text.Encoding]::ASCII.GetBytes($header)
      $stream.Write($hbytes, 0, $hbytes.Length)
      $stream.Write($data, 0, $data.Length)
    } else {
      $body = '404 Not Found'
      $resp = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n$body"
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($resp)
      $stream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    # ignore client errors
  } finally {
    $reader.Close()
    $client.Close()
  }
}
