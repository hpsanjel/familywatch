param(
    [string]$Configuration = "Release",
    [string]$Runtime = "win-x64",
    [string]$OutputDir = "$PSScriptRoot\publish\win-x64"
)

$ErrorActionPreference = "Stop"
$agentProj = Join-Path $PSScriptRoot "..\FamilyWatch.Agent\FamilyWatch.Agent.csproj"

Write-Host "Publishing FamilyWatch.Agent ($Configuration, $Runtime)..."
dotnet publish $agentProj `
    -c $Configuration `
    -r $Runtime `
    --self-contained true `
    -p:PublishSingleFile=true `
    -p:IncludeNativeLibrariesForSelfExtract=true `
    -o $OutputDir

Write-Host "Published executable at: $OutputDir\FamilyWatch.Agent.exe"
