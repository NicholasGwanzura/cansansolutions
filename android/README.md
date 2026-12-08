# Cansan Admin (Android)

Native Android shell (Kotlin, single Activity) around the live admin panel at
`https://cansansolutions.shop/admin`. It adds blob/PDF/CSV downloads with Open/Share,
`window.print()` via the Android print framework, file uploads, pull-to-refresh and an
offline screen. Package `shop.cansansolutions.admin`, minSdk 24, targetSdk 35.

## Build

Requires JDK 17 and the Android SDK (platform 35, build-tools 35.0.0).

```sh
export JAVA_HOME=$(brew --prefix openjdk@17)/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew assembleRelease
cp app/build/outputs/apk/release/app-release.apk dist/CansanAdmin-2.0.0.apk
```

## Install

```sh
adb install -r dist/CansanAdmin-2.0.0.apk
```

Or copy the APK to the phone and open it (allow "install unknown apps" for your file manager).

## Signing keystore

`keystore/cansan-release.jks` and `keystore.properties` (passwords) sign the release build.
Both are gitignored and **must be backed up securely and never committed**. Losing them means
future updates cannot be installed over existing installs.

## v2.0.0 changelog

- Security: JS bridge via `addWebMessageListener` (origin-locked; legacy fallback checks page host), filename sanitising + extension allow-list (pdf, csv, xlsx, png, jpg, jpeg, txt) with MIME derived natively, stricter external URL handling, no third-party cookies, no content access, FileProvider limited to `Download/`.
- Downloads: chunked (256 KB) blob transfer, deferred `revokeObjectURL`, single write to MediaStore Downloads with unique names, one "Saved to Downloads" dialog, stale temp cleanup.
- PDFs open in a native in-app viewer (PdfRenderer, pinch-zoom, Share / Print / Open with); other files keep the Open / Share / Close dialog.
- Behaviour: back closes error view first, 5xx main-frame errors show an error screen, smarter pull-to-refresh, fixed text zoom, algorithmic dark mode off, white splash (4 s max), camera option for image uploads, strings moved to `strings.xml`.
- versionCode 2 / 2.0.0, UA suffix `CansanAdminApp/2.0`.
