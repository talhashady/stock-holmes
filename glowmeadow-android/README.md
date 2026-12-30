# Glowmeadow for Android

This folder wraps the web game in `../glowmeadow` as an Android app with
[Capacitor](https://capacitorjs.com). The game code is not copied by hand:
`npm run sync` copies the latest web game into the app every time.

- App id: `com.glowmeadow.game` (change it in `capacitor.config.json` **before** the first Play Store upload; it can never change after that)
- Fonts are bundled from `fonts-cache/` (SIL Open Font License), so the app works offline.
- The phone's back button closes a window, then goes home, then exits (see "Android app" in `game.js`).

## Build

Needs Node.js 24+, JDK 21 and the Android SDK with platform 37 and build-tools 37.

```bash
npm install
npm run sync                      # copy ../glowmeadow into the app
cd android && ./gradlew assembleDebug   # test APK: app/build/outputs/apk/debug/app-debug.apk
```

Icons and splash screens are generated from the game art:

```bash
python3 scripts/make-icons.py
```

## Release (Play Store)

1. Create an upload key once and keep it safe (never commit it):
   `keytool -genkey -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Build a signed bundle in Android Studio (Build > Generate Signed App Bundle) or with Gradle signing config, giving `app-release.aab`.
3. Upload the `.aab` in Google Play Console.
