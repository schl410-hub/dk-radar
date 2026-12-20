package com.dksignal.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject

/**
 * 딮기 시그널 안드로이드 앱
 *  · https://dk-signal.vercel.app/ 을 WebView 로 감쌉니다 (JS · DOM 저장소 · 당겨서 새로고침 · 뒤로가기 히스토리).
 *  · 외부 링크(SOOP · CHZZK · YouTube 등)는 외부 브라우저/앱으로 엽니다.
 *  · FCM 네이티브 푸시: 토큰을 웹앱에 브리지(window.DKAndroid)로 넘겨 웹앱의 알림 설정(prefs)과
 *    그대로 /api/subscribe 에 등록되게 하고, 알림은 DkNotifications 가 고우선순위 채널로 표시합니다.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        const val SITE_HOST = "dk-signal.vercel.app"
        const val SITE_URL = "https://dk-signal.vercel.app/"
        const val PREFS = "dk_signal_native"
        const val KEY_ASKED = "notif_permission_asked"
        const val KEY_TOKEN = "fcm_token_last"
        const val REQ_POST_NOTIFICATIONS = 1001
        const val ACTION_TOKEN_REFRESH = "com.dksignal.app.TOKEN_REFRESH"
        /* v1.0.2 — 페이지가 이 시간 안에 끝나지 않으면 한 번 새로고침하고, 그래도 막히면 [다시 시도] 화면을 띄웁니다. */
        const val PAGE_STALL_MS = 18000L
    }

    private lateinit var webView: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var progress: ProgressBar
    private lateinit var offlineView: LinearLayout
    private lateinit var retryBtn: Button
    private var bridge: DkBridge? = null

    /* v1.0.2 — 하얀 화면·진행률 멈춤 복구용 상태 (UI 스레드에서만 접근) */
    private val uiHandler = Handler(Looper.getMainLooper())
    private var pageLoading = false
    private var stallReloaded = false
    /* 타입을 명시해야 자기 자신을 postDelayed(this) 하는 재귀 추론 오류(Kotlin)가 나지 않습니다. */
    private val stallWatchdog: Runnable = Runnable {
        if (!pageLoading) return@Runnable
        if (!stallReloaded) {
            /* 새 버전 서비스 워커 설치·느린 회선 등으로 페이지가 18초 넘게 안 끝나면 한 번만 새로고침 */
            stallReloaded = true
            try { webView.reload() } catch (_: Throwable) {}
            uiHandler.postDelayed(stallWatchdog, PAGE_STALL_MS)
        } else {
            /* 한 번 새로고침해도 끝나지 않으면 진행률 바를 멈추고 [다시 시도] 화면으로 */
            pageLoading = false
            swipe.isRefreshing = false
            progress.visibility = View.GONE
            offlineView.visibility = View.VISIBLE
        }
    }

    @Volatile
    private var fcmToken: String = ""

    private fun beginLoadWatchdog() {
        pageLoading = true
        uiHandler.removeCallbacks(stallWatchdog)
        uiHandler.postDelayed(stallWatchdog, PAGE_STALL_MS)
    }

    private fun clearLoadWatchdog() {
        pageLoading = false
        uiHandler.removeCallbacks(stallWatchdog)
    }

    @Volatile
    private var permissionSnapshot: String = "default"

    private var firebaseAvailable = false

    private val tokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            fetchFcmToken(force = false)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DkNotifications.ensureChannel(this)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        swipe = findViewById(R.id.swipe)
        progress = findViewById(R.id.progress)
        offlineView = findViewById(R.id.offlineView)
        retryBtn = findViewById(R.id.retryBtn)

        permissionSnapshot = computePermissionState()

        setupWebView()
        setupSwipe()
        setupBack()
        setupFirebase()

        val deep = deepLinkFromIntent(intent)
        val initial = if (deep != null && isSiteUrl(deep)) deep else SITE_URL
        stallReloaded = false
        webView.loadUrl(initial)
        if (deep != null && !isSiteUrl(deep)) openExternal(deep)
        intent.removeExtra(DkNotifications.EXTRA_URL)

        // Android 13+ : 앱 시작 시 한 번 알림 권한을 요청합니다(한 번 물어본 뒤에는 앱 설정에서 다시 요청).
        ensureNotificationPermissionOnStart()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = deepLinkFromIntent(intent)
        intent.removeExtra(DkNotifications.EXTRA_URL)
        if (target == null) return
        if (isSiteUrl(target)) {
            /* v1.0.2 — 알림으로 새 화면을 열면 이전 로딩의 멈춤 판정을 초기화 */
            stallReloaded = false
            offlineView.visibility = View.GONE
            webView.loadUrl(target)
        } else openExternal(target)
    }

    override fun onDestroy() {
        uiHandler.removeCallbacks(stallWatchdog)
        super.onDestroy()
    }

    override fun onStart() {
        super.onStart()
        try {
            ContextCompat.registerReceiver(this, tokenReceiver, IntentFilter(ACTION_TOKEN_REFRESH), ContextCompat.RECEIVER_NOT_EXPORTED)
        } catch (_: Throwable) {}
        if (firebaseAvailable && fcmToken.isEmpty()) fetchFcmToken(force = false)
    }

    override fun onResume() {
        super.onResume()
        // 설정에서 알림 권한을 바꾸고 돌아온 경우를 반영
        updateNotificationPermission(dispatchAlways = false)
    }

    override fun onStop() {
        super.onStop()
        try { unregisterReceiver(tokenReceiver) } catch (_: Throwable) {}
    }

    /* ---------- WebView ---------- */
    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadsImagesAutomatically = true
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = true
            userAgentString = userAgentString + " DKSignalAndroid/" + BuildConfig.VERSION_NAME
        }
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        val b = DkBridge(this)
        bridge = b
        webView.addJavascriptInterface(b, "DKAndroid")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                return handleUri(uri)
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url.isNullOrEmpty()) return false
                return handleUri(Uri.parse(url))
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                progress.visibility = View.VISIBLE
                offlineView.visibility = View.GONE
                beginLoadWatchdog()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                clearLoadWatchdog()
                stallReloaded = false
                swipe.isRefreshing = false
                progress.visibility = View.GONE
                // 페이지가 준비되면 캐시된 FCM 토큰을 한 번 알려 줍니다(페이지 로드 전에 받은 토큰 보정).
                val t = fcmToken
                if (t.isNotEmpty()) dispatchToken(t)
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request?.isForMainFrame == true) {
                    clearLoadWatchdog()
                    swipe.isRefreshing = false
                    progress.visibility = View.GONE
                    offlineView.visibility = View.VISIBLE
                }
            }

            /* v1.0.2 — 본문(HTML)이 5xx 로 실패해 하얀 화면으로 남는 경우 [다시 시도] 화면으로 */
            override fun onReceivedHttpError(view: WebView?, request: WebResourceRequest?, errorResponse: WebResourceResponse?) {
                if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 500) {
                    clearLoadWatchdog()
                    swipe.isRefreshing = false
                    progress.visibility = View.GONE
                    offlineView.visibility = View.VISIBLE
                }
            }

            /* v1.0.2 — WebView 렌더러 프로세스가 메모리 부족 등으로 죽으면 화면이 영영 하얀 채로 남습니다.
             *  이 콜백을 처리(true)하지 않으면 앱 자체가 종료되므로, 죽은 WebView 를 걷어 내고 화면을 다시 만듭니다. */
            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                return try {
                    clearLoadWatchdog()
                    swipe.isRefreshing = false
                    progress.visibility = View.GONE
                    try {
                        (view?.parent as? ViewGroup)?.removeView(view)
                        view?.destroy()
                    } catch (_: Throwable) {}
                    recreate()
                    true
                } catch (_: Throwable) {
                    true
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }
        }
    }

    private fun setupSwipe() {
        swipe.setColorSchemeColors(ContextCompat.getColor(this, R.color.dk_mint))
        swipe.setOnRefreshListener {
            offlineView.visibility = View.GONE
            webView.reload()
        }
        retryBtn.setOnClickListener {
            offlineView.visibility = View.GONE
            webView.reload()
        }
    }

    private fun setupBack() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    private fun isSiteUrl(url: String): Boolean {
        return try {
            val host = Uri.parse(url).host?.lowercase() ?: return false
            host == SITE_HOST
        } catch (_: Throwable) { false }
    }

    /** WebView 안에서 열지 결정 — 같은 사이트만 WebView, 나머지는 외부 브라우저/앱으로 */
    private fun handleUri(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "http" || scheme == "https") {
            val host = uri.host?.lowercase() ?: ""
            if (host == SITE_HOST) return false
            return openExternal(uri.toString())
        }
        if (scheme == "intent") {
            try {
                val i = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                i.addCategory(Intent.CATEGORY_BROWSABLE)
                i.component = null
                startActivity(i)
            } catch (_: Throwable) {}
            return true
        }
        // mailto: · tg: 등 다른 앱 스킴
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: ActivityNotFoundException) {
            true
        } catch (_: Throwable) {
            true
        }
    }

    private fun openExternal(url: String): Boolean {
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            true
        } catch (_: ActivityNotFoundException) {
            // 외부 브라우저가 없는 기기에서는 WebView 로라도 엽니다.
            try { webView.loadUrl(url) } catch (_: Throwable) {}
            true
        } catch (_: Throwable) {
            true
        }
    }

    private fun deepLinkFromIntent(intent: Intent?): String? {
        val raw = intent?.getStringExtra(DkNotifications.EXTRA_URL)?.trim().orEmpty()
        if (raw.isEmpty()) return null
        return DkNotifications.resolveUrl(raw)
    }

    /* ---------- FCM 토큰 ---------- */
    private fun setupFirebase() {
        if (FirebaseApp.getApps(this).isEmpty()) {
            try { FirebaseApp.initializeApp(this) } catch (_: Throwable) {}
        }
        firebaseAvailable = FirebaseApp.getApps(this).isNotEmpty()
        if (!firebaseAvailable) {
            // google-services.json 없이 빌드된 APK — FCM 없이 WebView 앱만 동작합니다.
            return
        }
        fcmToken = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_TOKEN, "") ?: ""
        fetchFcmToken(force = false)
    }

    private fun fetchFcmToken(force: Boolean) {
        if (!firebaseAvailable) return
        val onToken: (String?) -> Unit = { token ->
            if (!token.isNullOrEmpty()) {
                fcmToken = token
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_TOKEN, token).apply()
                dispatchToken(token)
            }
        }
        try {
            if (force) {
                FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener { _ ->
                    try {
                        FirebaseMessaging.getInstance().token
                            .addOnSuccessListener { t -> onToken(t) }
                            .addOnFailureListener { }
                    } catch (_: Throwable) {}
                }
            } else {
                FirebaseMessaging.getInstance().token
                    .addOnSuccessListener { t -> onToken(t) }
                    .addOnFailureListener { }
            }
        } catch (_: Throwable) {
            // FCM 미설정 상태(서비스 계정/구글 설정 없음) — 조용히 넘어갑니다.
        }
    }

    private fun dispatchToken(token: String) {
        if (token.isEmpty()) return
        val quoted = JSONObject.quote(token)
        evaluateJs("window.onDkFcmToken && window.onDkFcmToken($quoted)")
    }

    private fun evaluateJs(script: String) {
        runOnUiThread {
            if (::webView.isInitialized) {
                try { webView.evaluateJavascript(script, null) } catch (_: Throwable) {}
            }
        }
    }

    /* ---------- 알림 권한 (Android 13+ POST_NOTIFICATIONS) ---------- */
    private fun computePermissionState(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return if (NotificationManagerCompat.from(this).areNotificationsEnabled()) "granted" else "denied"
        }
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (granted) return "granted"
        if (ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.POST_NOTIFICATIONS)) return "default"
        val asked = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(KEY_ASKED, false)
        return if (asked) "denied" else "default"
    }

    private fun ensureNotificationPermissionOnStart() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (granted || prefs.getBoolean(KEY_ASKED, false)) return
        prefs.edit().putBoolean(KEY_ASKED, true).apply()
        ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_POST_NOTIFICATIONS)
    }

    private fun updateNotificationPermission(dispatchAlways: Boolean) {
        val state = computePermissionState()
        val changed = state != permissionSnapshot
        permissionSnapshot = state
        if (changed || dispatchAlways) {
            val quoted = JSONObject.quote(state)
            evaluateJs("window.onDkNativePermission && window.onDkNativePermission($quoted)")
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_POST_NOTIFICATIONS) updateNotificationPermission(dispatchAlways = true)
    }

    /* ---------- DkBridge 에서 부르는 함수 (JS 브리지 스레드 → UI 스레드) ---------- */
    fun cachedFcmToken(): String = fcmToken

    fun permissionState(): String = permissionSnapshot

    fun requestFcmToken(refresh: Boolean) {
        runOnUiThread { fetchFcmToken(force = refresh) }
    }

    fun requestNotificationPermission() {
        runOnUiThread {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                updateNotificationPermission(dispatchAlways = true)
                return@runOnUiThread
            }
            val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                updateNotificationPermission(dispatchAlways = true)
                return@runOnUiThread
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(KEY_ASKED, true).apply()
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_POST_NOTIFICATIONS)
        }
    }
}
