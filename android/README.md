# 📱 딮기 시그널 Android (`dk-radar/android`)

[딮기 시그널](https://dk-signal.vercel.app/)을 안드로이드 WebView 앱으로 감싸고 **FCM 네이티브 푸시**를 붙인 경량 앱(패키지 `com.dksignal.app`)입니다.
기존 웹 푸시(`web-push`)는 그대로 두고, APK에서는 FCM 토큰을 웹앱의 알림 설정(`prefs`)과 함께 `https://dk-signal.vercel.app/api/subscribe`에 등록합니다.

## 구성

| 경로 | 설명 |
| --- | --- |
| `app/src/main/java/com/dksignal/app/MainActivity.kt` | WebView(JS·DOM 저장소·당겨서 새로고침·뒤로가기 히스토리·외부 링크 외부 브라우저로 열기) + FCM 토큰·알림 권한 |
| `DkBridge.kt` | 웹앱 JS 브리지 `window.DKAndroid` (`getFcmToken` · `requestFcmToken` · `notificationPermission` · `requestNotificationPermission`) |
| `DkFirebaseMessagingService.kt` | FCM 수신 — `onMessageReceived`에서 데이터(`title`·`body`·`url`·`image`·`tag`·`kind`)를 받아 네이티브 알림으로 표시, `onNewToken` 처리 |
| `DkNotifications.kt` | 채널 `dk_signal_alerts`(IMPORTANCE_HIGH) · `NotificationCompat`(빅픽처·딥링크 클릭) |
| `app/src/main/res/mipmap-*` | `dk-radar/icons/icon-512.png` · `icon-maskable-512.png` 기반 런처 아이콘(적응형 포함) |
| `app/src/main/res/drawable-*/ic_stat_dk.png` | `dk-radar/icons/badge-96.png` 기반 알림 스몰 아이콘(흰색 실루엣) |
| `../.github/workflows/build-apk.yml` | APK 빌드 CI — `android/**` 변경 푸시 · 태그 `apk-v*` · 수동 실행 (Artifact `dk-signal.apk` · 태그/수동 시 GitHub Releases 첨부) |

## 웹앱과의 동작 (이미 구현됨 · `work/dk-radar`)

- 앱이 `window.DKAndroid`를 주입하면 `app.js`가 웹 `PushManager` 대신 `DKAndroid.getFcmToken()`으로 FCM 토큰을 받아
  `POST /api/subscribe`에 `{ fcmToken, prefs, lang, ua }`로 등록합니다. → 선수별 알림·언어·스포일러 방지 설정이 웹과 100% 같습니다.
- 알림을 누르면 `url`(예: `./?tab=solo&player=doran` 또는 외부 링크)로 이동합니다.
- 서버(`dk-radar`)는 `FIREBASE_SERVICE_ACCOUNT_JSON` 환경변수가 있으면 FCM HTTP v1 API로 발송하고,
  404·UNREGISTERED 토큰은 웹 푸시 410과 똑같이 자동 정리합니다. 환경변수가 없으면 조용히 `not_configured`(웹 푸시 무영향).

## Firebase 연결 (아직 남은 단계)

1. <https://console.firebase.google.com/> 에서 수아 님 구글 계정으로 **프로젝트 추가** → 앱 추가에서 **Android**
   - Android 패키지 이름: `com.dksignal.app`
   - 앱 이름: `딮기 시그널`
2. **`google-services.json` 다운로드** → 이 저장소의 `app/google-services.json` 에 넣습니다. (`.gitignore`에 등록돼 있어 커밋되지 않습니다.)
   - GitHub Actions 빌드용: 시크릿 `GOOGLE_SERVICES_JSON_BASE64` 에 파일을 base64로 넣기 (`base64 -w0 < app/google-services.json`)
3. **Cloud Messaging API (V1)** 사용 설정 확인 (Firebase 콘솔 → 프로젝트 설정 → Cloud Messaging)
4. **서비스 계정 키** → 프로젝트 설정 → **서비스 계정** → *새 비공개 키 생성* → JSON 다운로드
   - Vercel `dk-radar` 프로젝트 환경변수 **`FIREBASE_SERVICE_ACCOUNT_JSON`** 에 JSON **전문** 붙여넣기 (그대로 한 줄로)
   - 저장 후 `dk-radar` 재배포 (`vercel --prod` 또는 GitHub 푸시)
5. `app/google-services.json`과 서비스 계정 키가 둘 다 있으면 `main` 푸시/수동 실행만으로 FCM까지 동작하는 APK가 빌드됩니다.

> `app/google-services.json` 없이도 빌드는 성공합니다(WebView만 동작, FCM 비활성 — `build.gradle`이 플러그인을 조건부로 적용).

## 릴리스 서명 (팬 배포용 · 키스토어가 있으면 자동 release 서명)

키스토어가 없으면 release 빌드는 **debug 서명으로 폴백**합니다. 팬 배포는 아래처럼 고정 키스토어를 만드세요.

```bash
keytool -genkeypair -v -keystore dk-signal-release.jks -alias dksignal \
  -keyalg RSA -keysize 2048 -validity 10000 -storepass '<비밀번호>' -keypass '<비밀번호>' \
  -dname "CN=DK Signal, OU=Fan, O=DK Signal, L=Korea, C=KR"
base64 -w0 dk-signal-release.jks > dk-signal-release.jks.b64
```

> 현재 팬 배포용 키스토어는 `keytool` 대신 `openssl`로 만든 **PKCS12(`dk-signal-release.p12`, alias `dksignal`)** 이며, `build.gradle`이 `storeType 'pkcs12'`를 기본으로 사용합니다. 다른 포맷의 키스토어를 쓰려면 `DK_KEYSTORE_TYPE`(또는 `keystore.properties`의 `storeType`)으로 지정하세요.

GitHub 저장소 **Settings → Secrets and variables → Actions** 에 등록:

| 시크릿 | 값 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `dk-signal-release.jks.b64` 내용 |
| `ANDROID_KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
| `ANDROID_KEY_ALIAS` | `dksignal` |
| `ANDROID_KEY_PASSWORD` | 키 비밀번호 |
| `GOOGLE_SERVICES_JSON_BASE64` | `app/google-services.json` 의 base64 (FCM 켤 때) |

로컬에서는 환경변수(`DK_KEYSTORE_FILE` · `DK_KEYSTORE_PASSWORD` · `DK_KEY_ALIAS` · `DK_KEY_PASSWORD`) 또는 루트 `keystore.properties`(`storeFile` · `storePassword` · `keyAlias` · `keyPassword`)로 같은 설정을 씁니다. (선택: `DK_KEYSTORE_TYPE` · `storeType`, 기본값 `pkcs12`)

## 빌드 · 배포

```bash
# 로컬 (JDK 17 + Android SDK 필요)
./gradlew assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease        # 서명 환경변수가 있으면 release 서명, 없으면 debug 서명 폴백
# 버전 지정
./gradlew assembleRelease -PdkVersionName=1.0.0 -PdkVersionCode=1
```

- **GitHub Actions** (`schl410-hub/dk-radar` 의 `build-apk.yml`): `android/**` 또는 워크플로가 바뀐 `main` 푸시 · 태그 `apk-v*` 푸시 · 수동 실행(`workflow_dispatch`) → 항상 Artifact **`dk-signal-apk-<buildType>`** 안에 `dk-signal.apk` 업로드 (웹 코드만 바뀐 푸시에서는 돌지 않습니다).
- **팬 배포용 GitHub Release**: 태그 `apk-v1.0.0` 푸시(또는 수동 실행에서 `create_release=true`) →
  `https://github.com/schl410-hub/dk-radar/releases/latest` 에 `dk-signal.apk` 첨부
  - `dk-radar` 는 공개 저장소라 누구나 받을 수 있고, 앱의 "업데이트" 안내나 GitHub Releases 링크를 팬용 다운로드 주소로 그대로 쓸 수 있습니다.
- `.vercelignore` 로 `android/` · `.github/` 를 Vercel 웹 배포에서 제외해 웹사이트에는 전혀 영향이 없습니다.

## 알림 동작 메모

- 앱이 **켜져 있을 때**: `DkFirebaseMessagingService.onMessageReceived` → `NotificationCompat` (빅픽처 `image` 있으면 표시, `url` 클릭 딥링크, `tag` 로 같은 알림 교체)
- 앱이 **백그라운드/종료 상태**: 서버가 함께 보내는 `notification` 블록을 Google Play 서비스가 같은 채널 `dk_signal_alerts`(IMPORTANCE_HIGH)로 표시
- Android 13+ `POST_NOTIFICATIONS`: 앱 첫 시작 시 한 번 요청, 알림 설정에서 토글/진단 시 다시 요청
