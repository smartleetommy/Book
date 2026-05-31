$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Sdk = Join-Path $Root ".tools\android-apk-tools\android-sdk"
$Jdk = Join-Path $Root ".tools\android-apk-tools\jdk17\jdk-17.0.19+10"

if (-not (Test-Path $Jdk)) {
  throw "JDK not found at $Jdk. Install JDK 17 or restore the local .tools directory."
}

if (-not (Test-Path $Sdk)) {
  throw "Android SDK not found at $Sdk. Install Android SDK or restore the local .tools directory."
}

$env:JAVA_HOME = $Jdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$env:Path = "$Jdk\bin;$Sdk\cmdline-tools\latest\bin;$Sdk\platform-tools;$env:Path"

Push-Location $Root
try {
  npm run android:sync
  Push-Location (Join-Path $Root "android")
  try {
    .\gradlew.bat assembleDebug
  } finally {
    Pop-Location
  }
} finally {
  Pop-Location
}
