package com.dksignal.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.net.HttpURLConnection
import java.net.URL

/**
 * 딮기 시그널 네이티브 알림
 *  · 채널 dk_signal_alerts · IMPORTANCE_HIGH (소리·진동·잠금화면 공개)
 *  · FCM 데이터(title · body · url · icon · image · tag · kind · lang)를 받아 NotificationCompat 으로 그립니다.
 *  · v3.67.35 — 서버가 data-only(FCM) 로 보내서 앱이 백그라운드·종료 상태여도 onMessageReceived 가 직접 그립니다.
 *    · icon  → 오른쪽 큰 아이콘(setLargeIcon) : 챔피언 초상화 썸네일(웹 푸시 icon 과 같은 역할)
 *    · image → 펼쳤을 때 큰 사진(BigPictureStyle) · icon 이 없으면 큰 아이콘도 image 를 정사각 크롭해 대신
 *    · 둘 다 없으면 본문이 길어도 잘리지 않는 BigTextStyle.
 *  · 알림을 누르면 url 로 딥링크(MainActivity 가 받아 WebView 또는 외부 브라우저로 엽니다).
 *  · v1.0.2 — 새벽 절전 직후 깨어난 기기에서 이미지 다운로드가 2초 타임아웃으로 끊겨 썸네일이 빠지던 문제:
 *    · 챔피언 아이콘(./assets/champ/icon/… · https://dk-signal.vercel.app/assets/champ/icon/…)은
 *      APK 에 내장된 assets/champ/icon/{파일명} 에서 먼저 읽습니다(네트워크·오프라인과 무관 · 100% 표시).
 *    · 네트워크 다운로드는 connectTimeout 5초 · readTimeout 6초로 늘리고, 실패하면 250ms 뒤 1회 재시도합니다.
 */
object DkNotifications {
    const val CHANNEL_ID = "dk_signal_alerts"
    const val CHANNEL_NAME = "딮기 시그널 알림"
    const val CHANNEL_DESC = "솔로랭크·인게임·공식 경기·라이브·공지 알림"
    const val SITE_URL = "https://dk-signal.vercel.app/"
    const val EXTRA_URL = "url"

    private const val IMAGE_MAX_BYTES = 2 * 1024 * 1024
    private const val LARGE_ICON_MAX_PX = 256
    private const val BIG_PICTURE_MAX_PX = 1024
    /* v1.0.2 — 절전 직후 느린 회선에서도 썸네일을 받도록 늘린 타임아웃 + 1회 재시도 */
    private const val CONNECT_TIMEOUT_MS = 5000
    private const val READ_TIMEOUT_MS = 6000
    private const val RETRY_DELAY_MS = 250L

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (mgr.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = CHANNEL_DESC
            enableVibration(true)
            vibrationPattern = longArrayOf(200, 100, 200)
            enableLights(true)
            lightColor = 0xFF88DBE1.toInt()
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setShowBadge(true)
        }
        mgr.createNotificationChannel(channel)
    }

    fun resolveUrl(raw: String?): String {
        val s = (raw ?: "").trim()
        if (s.isEmpty() || s == "./" || s == "/") return SITE_URL
        if (s.startsWith("http://") || s.startsWith("https://")) return s
        if (s.startsWith("./")) return SITE_URL + s.substring(2)
        if (s.startsWith("/")) return SITE_URL.trimEnd('/') + s
        return SITE_URL + s
    }

    fun show(context: Context, data: Map<String, String>) {
        ensureChannel(context)
        val title = data["title"]?.takeIf { it.isNotBlank() } ?: "딮기 시그널"
        val body = data["body"].orEmpty()
        val url = resolveUrl(data["url"])
        val iconRaw = data["icon"]?.trim().orEmpty()
        val imageRaw = data["image"]?.trim().orEmpty()
        val tag = data["tag"]?.trim().orEmpty()
        val kind = data["kind"]?.trim().orEmpty()

        /* icon(웹 푸시 오른쪽 썸네일) → setLargeIcon · image(펼친 큰 사진) → BigPictureStyle
         * v1.0.2 — 챔피언 아이콘은 APK 내장 에셋을 먼저 읽고(즉시·오프라인 안전), 없을 때만 네트워크로 받습니다. */
        val iconBitmap: Bitmap? = if (iconRaw.isNotEmpty()) {
            localChampIcon(context, iconRaw, LARGE_ICON_MAX_PX)
                ?: downloadBitmap(resolveUrl(iconRaw), LARGE_ICON_MAX_PX)
        } else null
        val imageBitmap: Bitmap? = if (imageRaw.isNotEmpty()) downloadBitmap(resolveUrl(imageRaw), BIG_PICTURE_MAX_PX) else null

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_URL, url)
        }
        val id = (if (tag.isNotEmpty()) tag else (kind.ifEmpty { "dk" } + "-" + System.currentTimeMillis())).hashCode()
        val pending = PendingIntent.getActivity(
            context,
            id,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val style: NotificationCompat.Style = if (imageBitmap != null) {
            val big = NotificationCompat.BigPictureStyle()
                .bigPicture(imageBitmap)
                .setBigContentTitle(title)
                .setSummaryText(body)
            /* icon 썸네일이 없으면 펼쳤을 때 큰 사진이 작은 아이콘으로 또 그려지지 않게 */
            if (iconBitmap == null) big.bigLargeIcon(null as Bitmap?)
            big
        } else {
            NotificationCompat.BigTextStyle().bigText(body)
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_dk)
            .setColor(ContextCompat.getColor(context, R.color.dk_mint))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(style)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(pending)
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setOnlyAlertOnce(false)

        /* 오른쪽 큰 아이콘(썸네일): icon 우선 · 없으면 큰 사진(image)을 정사각 크롭해 대신 */
        val largeIcon = iconBitmap ?: imageBitmap?.let { centerCrop(it) }
        if (largeIcon != null) builder.setLargeIcon(largeIcon)

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            builder.setDefaults(NotificationCompat.DEFAULT_ALL)
            builder.setVibrate(longArrayOf(200, 100, 200))
        }

        val notification = builder.build()
        notification.flags = notification.flags or Notification.FLAG_AUTO_CANCEL
        try {
            val nm = NotificationManagerCompat.from(context)
            if (tag.isNotEmpty()) nm.notify(tag, id, notification) else nm.notify(id, notification)
        } catch (_: SecurityException) {
            // Android 13+ 에서 알림 권한이 꺼져 있으면 조용히 넘어갑니다(권한은 앱 설정에서 안내).
        }
    }

    /**
     * v1.0.2 — APK 에 내장된 챔피언 아이콘(assets/champ/icon/{파일명})에서 바로 읽습니다.
     *  iconRaw 가 './assets/champ/icon/Taliyah.png' 또는 'https://dk-signal.vercel.app/assets/champ/icon/Taliyah.png'
     *  형태일 때 동작합니다. 내장 목록에 없는 신챔피언(Data Dragon URL)이면 null 을 돌려 네트워크 다운로드로 넘어갑니다.
     */
    private fun localChampIcon(context: Context, raw: String, maxPx: Int): Bitmap? {
        val marker = "assets/champ/icon/"
        val at = raw.indexOf(marker)
        if (at < 0) return null
        var name = raw.substring(at + marker.length)
        val q = name.indexOf('?'); if (q >= 0) name = name.substring(0, q)
        val h = name.indexOf('#'); if (h >= 0) name = name.substring(0, h)
        name = try { Uri.decode(name) } catch (_: Throwable) { name }
        if (name.isEmpty() || name.contains('/') || name.contains("..")) return null
        return try {
            context.assets.open("champ/icon/$name").use { input ->
                val bmp = BitmapFactory.decodeStream(input) ?: return null
                scaleDown(bmp, maxPx)
            }
        } catch (_: Throwable) {
            null
        }
    }

    /** 알림 이미지 다운로드 — 실패하면 250ms 뒤 1회 재시도, 그래도 실패하면 null(본문만 표시). maxPx 를 넘으면 비율을 지켜 줄입니다. */
    private fun downloadBitmap(url: String, maxPx: Int): Bitmap? {
        val first = downloadBitmapOnce(url, maxPx)
        if (first != null) return first
        try { Thread.sleep(RETRY_DELAY_MS) } catch (_: InterruptedException) { return null }
        return downloadBitmapOnce(url, maxPx)
    }

    private fun downloadBitmapOnce(url: String, maxPx: Int): Bitmap? {
        var conn: HttpURLConnection? = null
        return try {
            val u = URL(url)
            if (u.protocol != "https" && u.protocol != "http") return null
            val c = (u.openConnection() as HttpURLConnection).apply {
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                instanceFollowRedirects = true
                setRequestProperty("Accept", "image/*")
            }
            conn = c
            if (c.responseCode !in 200..299) return null
            val input = c.inputStream
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(16 * 1024)
            var total = 0
            try {
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > IMAGE_MAX_BYTES) break
                    out.write(buf, 0, n)
                }
            } finally {
                try { input.close() } catch (_: Throwable) {}
            }
            val bytes = out.toByteArray()
            if (bytes.isEmpty() || bytes.size > IMAGE_MAX_BYTES) return null
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
            scaleDown(bmp, maxPx)
        } catch (_: Throwable) {
            null
        } finally {
            try { conn?.disconnect() } catch (_: Throwable) {}
        }
    }

    /** maxPx 보다 크면 비율을 지켜 줄입니다(작으면 그대로). */
    private fun scaleDown(bmp: Bitmap, maxPx: Int): Bitmap {
        if (maxPx <= 0) return bmp
        val w = bmp.width
        val h = bmp.height
        val maxDim = if (w > h) w else h
        if (maxDim <= maxPx) return bmp
        val ratio = maxPx.toFloat() / maxDim.toFloat()
        val nw = (w * ratio).toInt().coerceAtLeast(1)
        val nh = (h * ratio).toInt().coerceAtLeast(1)
        if (nw == w && nh == h) return bmp
        return Bitmap.createScaledBitmap(bmp, nw, nh, true)
    }

    /** 가운데 정사각형으로 잘라냅니다(아이콘이 없을 때 스플래시를 썸네일로 쓸 때). */
    private fun centerCrop(bmp: Bitmap): Bitmap {
        val s = minOf(bmp.width, bmp.height)
        if (s <= 0) return bmp
        val x = (bmp.width - s) / 2
        val y = (bmp.height - s) / 2
        if (x == 0 && y == 0 && bmp.width == s && bmp.height == s) return bmp
        return Bitmap.createBitmap(bmp, x, y, s, s)
    }
}
