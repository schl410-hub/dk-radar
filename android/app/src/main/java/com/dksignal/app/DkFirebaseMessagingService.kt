package com.dksignal.app

import android.content.Intent
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * FCM 수신 서비스
 *  · v3.67.35 — 서버가 data-only(FCM · android.priority HIGH)로 보내므로 앱이 켜져 있든
 *    백그라운드·종료 상태든 항상 onMessageReceived 가 먼저 실행됩니다.
 *    데이터(title · body · url · icon · image · tag · kind)를 받아 DkNotifications 로 직접 그립니다.
 *  · notification 블록만 있는 예외적인 메시지는 같은 모양으로 맞춰 DkNotifications 로 그립니다.
 */
class DkFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val prefs = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE)
        prefs.edit().putString(MainActivity.KEY_TOKEN, token).apply()
        // 앱이 보고 있으면 새 토큰을 웹앱에 다시 알려 /api/subscribe 를 갱신하게 합니다.
        try {
            sendBroadcast(Intent(MainActivity.ACTION_TOKEN_REFRESH).setPackage(packageName))
        } catch (_: Throwable) {}
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = HashMap<String, String>()
        for ((k, v) in message.data) {
            if (v.isNotEmpty()) data[k] = v
        }
        // notification 블록만 있고 data 가 비어 있는 예외적인 메시지도 같은 모양으로 맞춥니다.
        message.notification?.let { n ->
            if (data["title"].isNullOrEmpty()) data["title"] = n.title.orEmpty()
            if (data["body"].isNullOrEmpty()) data["body"] = n.body.orEmpty()
            n.imageUrl?.let { uri ->
                if (data["image"].isNullOrEmpty()) data["image"] = uri.toString()
            }
        }
        DkNotifications.show(applicationContext, data)
    }
}
