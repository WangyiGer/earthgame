# 通过 GitHub Git Data API 把本地提交内容同步到远端分支。
# 背景：本机 git 缺少 git-remote-https / SSH 22 与 443 均不通，`git push` 不可用；
# gh CLI 已登录且 https://github.com 可达，因此改用 API 建 blob → tree → commit → 更新 ref。
# 用法：
#   pwsh -File scripts/sync/push-github-api.ps1 -Message "feat: xxx"            # 同步自上次同步点以来的改动
#   pwsh -File scripts/sync/push-github-api.ps1 -BaseRef dfcf370 -Message "..." # 指定本地基线提交
#   pwsh -File scripts/sync/push-github-api.ps1 -DryRun                          # 只列出将要同步的文件
param(
  [string]$Repo = "WangyiGer/earthgame",
  [string]$Branch = "main",
  [string]$BaseRef = "",
  [string]$Message = "",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root

$ghCandidates = @("gh", "D:\develop\GitHub CLI\bin\gh.exe")
$gh = $null
foreach ($c in $ghCandidates) {
  $cmd = Get-Command $c -ErrorAction SilentlyContinue
  if ($cmd) { $gh = $cmd.Source; break }
}
if (-not $gh) { throw "gh CLI not found; install GitHub CLI or fix the path in this script" }

$tmpDir = Join-Path $root ".tmp\ghsync"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-Json([string]$path, $obj, [int]$depth = 8) {
  [IO.File]::WriteAllText($path, ($obj | ConvertTo-Json -Depth $depth -Compress), $utf8)
}
function Gh-Api { param([string[]]$ApiArgs) (& $gh api @ApiArgs) }

if (-not $BaseRef) { $BaseRef = (git config --get earthgame.synced-local-ref) }
if (-not $BaseRef) { $BaseRef = "HEAD~1" }
$baseSha = (git rev-parse $BaseRef).Trim()
$headSha = (git rev-parse HEAD).Trim()
if (-not $Message) { $Message = "chore: sync local changes" }
if ($Message.Length -gt 2500) { throw "commit message too long for the API (>2500 chars)" }

$lines = git -c core.quotepath=false diff --name-status "$baseSha`..$headSha"
$changes = @()
foreach ($line in $lines) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $parts = $line -split "`t"
  $changes += [pscustomobject]@{ status = $parts[0].Trim(); path = $parts[1] }
}
if ($changes.Count -eq 0) { Write-Output "nothing to sync between $BaseRef and HEAD"; exit 0 }
Write-Output ("syncing {0} file(s): {1} -> {2}" -f $changes.Count, $baseSha.Substring(0, 7), $headSha.Substring(0, 7))
$changes | ForEach-Object { Write-Output ("  [{0}] {1}" -f $_.status, $_.path) }
if ($DryRun) { exit 0 }

$remoteSha = ((Gh-Api @("repos/$Repo/git/ref/heads/$Branch") -ErrorAction Stop) | ConvertFrom-Json).object.sha
$remoteSha = $remoteSha -replace "`r|`n", ""
$baseTree = ((Gh-Api @("repos/$Repo/commits/$remoteSha") | ConvertFrom-Json).commit.tree.sha) -replace "`r|`n", ""
Write-Output "remote $Branch = $($remoteSha.Substring(0, 7)), tree = $($baseTree.Substring(0, 10))"

$entries = New-Object System.Collections.ArrayList
$idx = 0
foreach ($c in $changes) {
  if ($c.status -eq "D") {
    [void]$entries.Add(@{ path = $c.path; mode = "100644"; type = "blob"; sha = $null })
    Write-Output ("  deleted {0}" -f $c.path)
    continue
  }
  if ($c.status -notin @("M", "A")) { throw "unsupported git status '$($c.status)' for $($c.path)" }
  $blobFile = Join-Path $tmpDir ("blob-$idx.bin")
  # 用 git cat-file + Start-Process 重定向取原始字节，避免 PowerShell 改写换行/编码
  $p = Start-Process -FilePath "git" -ArgumentList @("cat-file", "blob", "HEAD:$($c.path)") -RedirectStandardOutput $blobFile -NoNewWindow -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "git cat-file failed for $($c.path)" }
  $bytes = [IO.File]::ReadAllBytes($blobFile)
  Remove-Item -LiteralPath $blobFile -Force
  $b64 = [Convert]::ToBase64String($bytes)
  $bodyPath = Join-Path $tmpDir ("body-$idx.json")
  Write-Json $bodyPath @{ content = $b64; encoding = "base64" }
  $blob = (Gh-Api @("repos/$Repo/git/blobs", "--input", $bodyPath) | ConvertFrom-Json)
  Remove-Item -LiteralPath $bodyPath -Force
  $expected = (git rev-parse ("HEAD:" + $c.path)).Trim()
  if ($blob.sha -ne $expected) { throw "blob hash mismatch for $($c.path): $($blob.sha) != $expected" }
  [void]$entries.Add(@{ path = $c.path; mode = "100644"; type = "blob"; sha = $blob.sha })
  Write-Output ("  {0} {1} -> {2}" -f $c.status, $c.path, $blob.sha.Substring(0, 10))
  $idx++
}

$treePath = Join-Path $tmpDir "tree.json"
Write-Json $treePath @{ base_tree = $baseTree; tree = @($entries) }
$tree = (Gh-Api @("repos/$Repo/git/trees", "--input", $treePath) | ConvertFrom-Json)
Remove-Item -LiteralPath $treePath -Force

$commitPath = Join-Path $tmpDir "commit.json"
Write-Json $commitPath @{ message = $Message; tree = $tree.sha; parents = @($remoteSha) }
$commit = (Gh-Api @("repos/$Repo/git/commits", "--input", $commitPath) | ConvertFrom-Json)
Remove-Item -LiteralPath $commitPath -Force

$refPath = Join-Path $tmpDir "ref.json"
Write-Json $refPath @{ sha = $commit.sha; force = $false }
$ref = (Gh-Api @("--method", "PATCH", "repos/$Repo/git/refs/heads/$Branch", "--input", $refPath) | ConvertFrom-Json)
Remove-Item -LiteralPath $refPath -Force

git config earthgame.synced-local-ref $headSha
git config earthgame.synced-remote-ref $ref.object.sha
Write-Output ("synced: remote {0} = {1} (from local {2})" -f $Branch, $ref.object.sha, $headSha.Substring(0, 7))