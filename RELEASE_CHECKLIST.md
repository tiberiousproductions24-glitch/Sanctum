# Sanctum 0.4.0 release checklist

Owner steps for a public Android launch. Nothing in this list is done by committing a keystore or a Play Console password.

## Already in the repo

- App name: Sanctum
- Application id: `com.tiberiousproductions.sanctum`
- Version: `0.4.0` / versionCode `8`
- Icons: Android mipmaps and PWA icons
- Privacy policy: `PRIVACY.md` and `public/privacy.html`
- Release signing reads `android-signing/keystore.properties` when that file exists. The folder is gitignored.

## Build a signed release AAB

1. Create a upload keystore and keep it offline. Do not commit it.
2. Write `android-signing/keystore.properties`:

```
storeFile=/absolute/path/to/sanctum-upload.jks
storePassword=...
keyAlias=sanctum
keyPassword=...
```

3. From the repo root: `npm run android:bundle`
4. The AAB is `android/app/build/outputs/bundle/release/app-release.aab`.
5. Confirm the AAB is signed with the upload key before upload.

## Verify on an Android device

These cannot be closed from the cloud VM:

- Install the release build and confirm the launcher name is Sanctum and the icon is the Keystone S.
- Play pads, Follow Me Easy Play, Follow Voice with the microphone permission prompt, and Shout Band.
- Confirm Drill Sanctuary appears in Sounds, and an older session that used Drill Pulpit still loads.
- Run Timing Lab tap and loopback tests on the device.
- If Link is part of the launch, build `bridge/native/sanctum-link-relay` and confirm tempo follow on the device network.
- Confirm the privacy policy URL opens from the store listing.

## Google Play

1. Create the Play Console app: Sanctum, default language, app or game = app.
2. Complete the store listing: short and full description, screenshots, feature graphic, contact email, privacy policy URL.
3. Content rating questionnaire.
4. Data safety form: no account, no data shared with the developer; microphone used on device for Follow Voice and Timing Lab; local storage for projects and license.
5. Target audience and news apps declarations.
6. Upload the signed AAB to **closed testing** first. Add testers. Fix any device issues.
7. After closed testing, promote to production.
8. Keep the upload keystore and Play Console access with the owner.

## Do not ship

- Whoop Triggerz, Whoop Trigger, Whoop Triggerz Plus, or Hook Trigger as labels.
- A keystore, keystore password, or Play service-account JSON in the repository.
