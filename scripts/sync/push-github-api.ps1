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
function Gh-Api {
  param([string[]]$ApiArgs)
  # 显式关闭原生命令 stderr 自动转终止错误，统一靠 $LASTEXITCODE 判定成败，杜绝「404 后仍打印 synced」假成功
  $prevNative = $PSNativeCommandUseErrorActionPreference
  $PSNativeCommandUseErrorActionPreference = $false
  try {
    $out = & $gh api @ApiArgs 2>&1
    $code = $LASTEXITCODE
  } finally {
    $PSNativeCommandUseErrorActionPreference = $prevNative
  }
  $text = ($out | ForEach-Object { $_.ToString() }) -join "`n"
  if ($code -ne 0) {
    $hint = ""
    if ($text -match "404") { $hint = " [hint] 若变更包含 .github/workflows/ 下文件，当前 gh token 缺少 workflow scope 时 GitHub 会返回掩蔽性 404；请执行 gh auth refresh -h github.com -s workflow 授权，或改用 GitHub OAuth 连接器单独推送 workflow 文件。" }
    throw "gh api failed (exit $code) [$($ApiArgs -join ' ')]: $text$hint"
  }
  return $text
}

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
  $blob = (Gh-Api @("--method", "POST", "repos/$Repo/git/blobs", "--input", $bodyPath) | ConvertFrom-Json)
  Remove-Item -LiteralPath $bodyPath -Force
  $expected = (git rev-parse ("HEAD:" + $c.path)).Trim()
  if ($blob.sha -ne $expected) { throw "blob hash mismatch for $($c.path): $($blob.sha) != $expected" }
  [void]$entries.Add(@{ path = $c.path; mode = "100644"; type = "blob"; sha = $blob.sha })
  Write-Output ("  {0} {1} -> {2}" -f $c.status, $c.path, $blob.sha.Substring(0, 10))
  $idx++
}

$treePath = Join-Path $tmpDir "tree.json"
Write-Json $treePath @{ base_tree = $baseTree; tree = @($entries) }
$tree = $null
for ($try = 1; $try -le 3; $try++) {
  try {
    $tree = (Gh-Api @("--method", "POST", "repos/$Repo/git/trees", "--input", $treePath) | ConvertFrom-Json)
    if ($tree -and $tree.sha) { break }
  } catch {
    if ($try -eq 3) { throw }
    Write-Output ("tree create attempt {0} failed, retrying in 3s: {1}" -f $try, $_.Exception.Message.Split("`n")[0])
    Start-Sleep -Seconds 3
  }
}
Remove-Item -LiteralPath $treePath -Force
if (-not $tree -or -not $tree.sha) { throw "failed to create remote git tree" }

$commitPath = Join-Path $tmpDir "commit.json"
Write-Json $commitPath @{ message = $Message; tree = $tree.sha; parents = @($remoteSha) }
$commit = (Gh-Api @("--method", "POST", "repos/$Repo/git/commits", "--input", $commitPath) | ConvertFrom-Json)
Remove-Item -LiteralPath $commitPath -Force
if (-not $commit -or -not $commit.sha) { throw "failed to create remote git commit" }

$refPath = Join-Path $tmpDir "ref.json"
Write-Json $refPath @{ sha = $commit.sha; force = $false }
$ref = (Gh-Api @("--method", "PATCH", "repos/$Repo/git/refs/heads/$Branch", "--input", $refPath) | ConvertFrom-Json)
Remove-Item -LiteralPath $refPath -Force
if (-not $ref -or $ref.object.sha -ne $commit.sha) { throw "remote ref update verification failed: expected $($commit.sha), got $($ref.object.sha)" }

git config earthgame.synced-local-ref $headSha
git config earthgame.synced-remote-ref $ref.object.sha
Write-Output ("synced: remote {0} = {1} (from local {2})" -f $Branch, $ref.object.sha, $headSha.Substring(0, 7))