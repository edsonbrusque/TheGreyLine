#!/usr/bin/env pwsh
#
# deploy.ps1 - Build The Grey Line and publish it to edsonbrusque.com/thegreyline.
#
#   Usage:  pwsh ./deploy.ps1 [-SkipTests] [-SkipBuild] [-Preview]
#
# -Preview publishes to /thegreyline/preview instead, leaving the live page
# alone. The next normal deploy replaces the whole /thegreyline folder, so it
# also removes the preview.
#
# Pipeline: test -> build -> package -> subdir swap on the server ->
# mirror into the local docroot copy -> verify over HTTPS.
#
# Server-specific settings (SSH host, server docroot, local docroot copy) come
# from deploy.local.ps1, which is gitignored: copy deploy.local.example.ps1.
#
# Two things to know:
#   1. The site is a SUBPATH of edsonbrusque.com, whose docroot holds other
#      apps too - so this deploys into one subdir only. (The build itself
#      needs no subpath setting: vite.config.js uses relative asset URLs.)
#   2. The local docroot copy is the source of truth for the assembled site;
#      a whole-docroot deploy comes from there, so the build is mirrored into
#      it or the app would silently vanish.
#
# Requires: the Windows OpenSSH client, with $VpsAlias defined in ~/.ssh/config.

[CmdletBinding()]
param(
    [switch]$SkipTests,
    [switch]$SkipBuild,
    [switch]$Preview
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# --- Configuration -------------------------------------------------------
$Domain    = 'edsonbrusque.com'
$SubPath   = if ($Preview) { 'thegreyline/preview' } else { 'thegreyline' }
$RepoRoot  = $PSScriptRoot
$DistDir   = Join-Path $RepoRoot 'dist'
$Tarball   = Join-Path $env:TEMP 'thegreyline.tgz'
$RemoteTgz = '/tmp/thegreyline.tgz'

# $VpsAlias, $Docroot and $MirrorRoot: kept out of the repository.
$LocalConfig = Join-Path $RepoRoot 'deploy.local.ps1'
if (-not (Test-Path $LocalConfig)) {
    throw 'deploy.local.ps1 not found. Copy deploy.local.example.ps1 to deploy.local.ps1 and fill it in.'
}
. $LocalConfig
foreach ($name in 'VpsAlias', 'Docroot', 'MirrorRoot') {
    $value = Get-Variable -Name $name -ValueOnly -ErrorAction SilentlyContinue
    if ([string]::IsNullOrWhiteSpace($value)) {
        throw "deploy.local.ps1 must set `$$name."
    }
}
$Mirror = Join-Path $MirrorRoot $SubPath

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

Push-Location $RepoRoot
try {
    # 1. Tests ------------------------------------------------------------
    if (-not $SkipTests) {
        Step 'Running test suite'
        npm test
        if ($LASTEXITCODE -ne 0) { throw 'Tests failed - aborting deploy.' }
    }
    else {
        Write-Host '(skipping tests)' -ForegroundColor Yellow
    }

    # 2. Build -------------------------------------------------------------
    if (-not $SkipBuild) {
        Step 'Building'
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    }

    if (-not (Test-Path (Join-Path $DistDir 'index.html'))) {
        throw "dist/index.html not found - nothing to deploy."
    }

    # 3. Package ----------------------------------------------------------
    Step 'Packaging dist/'
    tar -czf $Tarball -C $DistDir .          # Windows bsdtar handles C:\ paths
    if ($LASTEXITCODE -ne 0) { throw 'tar failed.' }

    # 4. Upload + subdir swap on the server -------------------------------
    Step "Deploying to ${VpsAlias}:$Docroot/$SubPath"
    scp -q $Tarball "${VpsAlias}:$RemoteTgz"
    if ($LASTEXITCODE -ne 0) { throw 'scp failed.' }

    # Server-side: unpack into a staging dir, fix ownership/perms to match the
    # docroot (root:root, 755 dirs / 644 files), then swap it into place: the
    # old folder is removed and the staged one renamed in, a sub-second gap.
    # Only bash sees the destructive ops. The ${SUB:?} guard makes a blank
    # subpath abort rather than rm -rf the whole docroot. The staging dir is
    # a hidden sibling of the target (.thegreyline_stage, or
    # thegreyline/.preview_stage), so the rename stays within one folder.
    $remote = @(
        'set -e',
        "DOCROOT='$Docroot'",
        "SUB='$SubPath'",
        "TGZ='$RemoteTgz'",
        ': "${SUB:?subpath is empty}"',
        'TARGET="$DOCROOT/$SUB"',
        'STAGE="$(dirname "$TARGET")/.$(basename "$TARGET")_stage"',
        'mkdir -p "$(dirname "$TARGET")"',
        'rm -rf "$STAGE"',
        'mkdir -p "$STAGE"',
        'tar -xzf "$TGZ" -C "$STAGE"',
        'chown -R root:root "$STAGE"',
        'find "$STAGE" -type d -exec chmod 755 {} +',
        'find "$STAGE" -type f -exec chmod 644 {} +',
        'rm -rf "$TARGET"',
        'mv "$STAGE" "$TARGET"',
        'rm -f "$TGZ"',
        'echo "deployed:"; ls -la "$TARGET"'
    ) -join '; '
    ssh $VpsAlias $remote
    if ($LASTEXITCODE -ne 0) { throw 'Remote deploy failed.' }

    # 5. Mirror into the local docroot copy -------------------------------
    # Recreate the folder so stale content-hashed assets from previous builds
    # don't linger. This is a local copy, not the live site, so the brief
    # empty window is harmless.
    Step "Mirroring into $Mirror"
    if (Test-Path $Mirror) { Remove-Item $Mirror -Recurse -Force }
    New-Item -ItemType Directory -Path $Mirror -Force | Out-Null
    Copy-Item -Path (Join-Path $DistDir '*') -Destination $Mirror -Recurse -Force

    # 6. Verify over public HTTPS -----------------------------------------
    Step 'Verifying over HTTPS'
    $url  = "https://$Domain/$SubPath/"
    $page = Invoke-WebRequest -Uri $url -UseBasicParsing
    if ($page.StatusCode -ne 200) { throw "Page returned HTTP $($page.StatusCode)." }
    # Fetch the script the served page loads, resolved against the page URL as
    # a browser resolves it, to prove the assets resolve under the subpath (a
    # root-based "/assets/..." reference would 404 here, as it would for users).
    if ($page.Content -notmatch '<script[^>]+src="([^"]+\.js)"') {
        throw "The page at $url loads no script - not the app's index.html?"
    }
    $assetUrl = [Uri]::new([Uri]$url, $Matches[1]).AbsoluteUri
    $asset = Invoke-WebRequest -Uri $assetUrl -UseBasicParsing
    if ($asset.StatusCode -ne 200) { throw "JS asset $assetUrl returned HTTP $($asset.StatusCode)." }

    Write-Host ''
    Write-Host "Deployed and verified: $url" -ForegroundColor Green
}
finally {
    if (Test-Path $Tarball) { Remove-Item $Tarball -Force }
    Pop-Location
}

# Reaching here means every step succeeded; make that an unambiguous exit 0
# (a throw above runs the finally block, then aborts with a nonzero status).
exit 0
