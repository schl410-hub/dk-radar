package com.dksignal.app

import android.webkit.JavascriptInterface

/**
 * WebView ↔ 네이티브 브리지 (웹앱에서는 window.DKAndroid)
 *  · getFcmToken()                  → 캐시된 FCM 토큰('' 이면 아직 없음)
 *  · requestFcmToken(refresh)       → 토큰 요청. 준비되면 window.onDkFcmToken(token) 을 호출합니다.
 *  · notificationPermission()       → 'granted' | 'denied' | 'default'
 *  · requestNotificationPermission()→ Android 13+ 알림 권한 요청. 결과는 window.onDkNativePermission(state)
 *  · isNativeApp() · getAppVersion()
 *
 * 웹앱(app.js)은 이 브리지를 감지하면 웹 PushManager 대신 FCM 토큰을
 * https://dk-signal.vercel.app/api/subscribe 에 { fcmToken, prefs, lang, ua } 로 등록합니다.
 */
class DkBridge(private val activity: MainActivity) {

    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun getFcmToken(): String = activity.cachedFcmToken()

    @JavascriptInterface
    fun requestFcmToken(refresh: Boolean) {
        activity.requestFcmToken(refresh)
    }

    @JavascriptInterface
    fun notificationPermission(): String = activity.permissionState()

    @JavascriptInterface
    fun requestNotificationPermission() {
        activity.requestNotificationPermission()
    }

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME
}
