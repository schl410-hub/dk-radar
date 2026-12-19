# 딮기 시그널 Android — 난독화는 켜지 않지만( minifyEnabled false ) 향후 켤 때를 위한 기본 규칙
-keep class com.dksignal.app.DkFirebaseMessagingService { *; }
-keep class com.dksignal.app.DkBridge { *; }
-keepclassmembers class com.dksignal.app.DkBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.google.firebase.messaging.** { *; }
