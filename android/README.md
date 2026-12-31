# Gym Portal for Android

The Trusted Web Activity opens [the gym sign-in page](https://gym.algions.com/login) in the device's browser. The installed app label stays Gym Portal. Inside the app, the name comes from the gym settings. A network connection is required.

## Release

Use JDK 17, Gradle 8.11.1 and Android SDK 35. Set ANDROID_HOME to the SDK folder. From the repository root run `gradle -p android :app:assembleRelease`. For a signed build set GYM_STORE to a private PKCS12 keystore path and GYM_SIGNING_PASSWORD to its password in the build process. The signing alias is `gym`. Both variables belong only on the build machine. Without a keystore the release is unsigned.

The signed file is `android/app/build/outputs/apk/release/app-release.apk`. Verify it with `apksigner verify --print-certs` and compare the SHA-256 certificate fingerprint to `frontend/public/.well-known/assetlinks.json`. The public file must be served at [the site association URL](https://gym.algions.com/.well-known/assetlinks.json). A browser toolbar may remain visible until verification succeeds.

Keep an encrypted backup of your signing key and its password. Use the same key for upgrades and increase versionCode. If using Play App Signing, add the Play app signing certificate fingerprint to the association file before distributing that release. Never put a keystore or signing password in the repository.

## Browser installation

Use Profile → Install app. On iPhone, open the site in Safari, choose Share and Add to Home Screen.
