; Inno Setup script for the Windows installer.
; Build (after PyInstaller made build\dist\TrialOfTwenty):
;   iscc /DAppVersion=1.0.0 installer\windows.iss
; Output: build\installer\TrialOfTwenty-Setup-<version>.exe

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#define AppName "Trial of Twenty"
#define AppExe "TrialOfTwenty.exe"

[Setup]
AppId={{7E1F4C2A-5B3D-4E8F-9A61-2C0D7B9E3F14}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=Samir Syazwan
AppCopyright=Copyright (c) 2026 Samir Syazwan
DefaultDirName={autopf}\TrialOfTwenty
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\build\installer
OutputBaseFilename=TrialOfTwenty-Setup-{#AppVersion}
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
; Only the PyInstaller folder: no .env, no settings, no database, no tests.
Source: "..\build\dist\TrialOfTwenty\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "Play {#AppName} now"; Flags: nowait postinstall skipifsilent

[Code]
// Updating keeps the player's data (it lives in %APPDATA%\TrialOfTwenty, not here).
// Uninstalling asks whether to remove it too; the default answer is No.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DataDir := ExpandConstant('{userappdata}\TrialOfTwenty');
    if DirExists(DataDir) then
      if MsgBox('Also remove my data?' + #13#10 + #13#10 +
                'This deletes your accounts, games and settings (including your OpenAI key) in:' + #13#10 + DataDir,
                mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(DataDir, True, True, True);
  end;
end;
