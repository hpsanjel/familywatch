; Inno Setup Script for FamilyWatch Windows Agent
; Build publish output first via: .\publish-win-x64.ps1

#define MyAppName "FamilyWatch Agent"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "FamilyWatch"
#define MyAppExeName "FamilyWatch.Agent.exe"

[Setup]
AppId={{7B6F1B8A-8F34-4D2B-A961-9A2F8B413C01}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\FamilyWatch
DefaultGroupName=FamilyWatch
AllowNoIcons=yes
OutputDir=output
OutputBaseFilename=FamilyWatch-Agent-Setup-{#MyAppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "autostart"; Description: "Start FamilyWatch transparently when signing in to Windows"; GroupDescription: "Startup"

[Files]
Source: "publish\win-x64\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "FamilyWatchAgent"; ValueData: """{app}\{#MyAppExeName}"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
