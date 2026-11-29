package com.kesar.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.security.SecureRandom
import androidx.core.content.ContextCompat

@CapacitorPlugin(name = "KesarPush", permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])])
class KesarPushPlugin : Plugin() {
    private val prefs get() = context.getSharedPreferences("kesar_push", 0)

    @PluginMethod
    fun enable(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "permissionResult")
        } else register(call)
    }

    @PermissionCallback
    private fun permissionResult(call: PluginCall) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) register(call)
        else call.reject("Allow notifications in Android settings.")
    }

    private fun randomKey(): String {
        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun register(call: PluginCall) {
        val user = call.getString("user")
        if (user.isNullOrBlank()) { call.reject("Missing account."); return }
        if (prefs.getString("user", null) != user || prefs.getString("mode", null) != "integrated") {
            prefs.edit().clear().putString("user", user).putString("topic", "kesar-" + randomKey())
                .putString("secret", randomKey()).putString("mode", "integrated").apply()
        }
        try {
            ContextCompat.startForegroundService(context, Intent(context, KesarPushService::class.java))
            call.resolve()
        } catch (error: Exception) {
            call.reject("Could not start the notification connection.", error)
        }
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val user = call.getString("user")
        val result = JSObject()
        val topic = prefs.getString("topic", null)
        val secret = prefs.getString("secret", null)
        if (prefs.getString("user", null) == user && prefs.getString("mode", null) == "integrated" && topic != null && secret != null) {
            result.put("status", "ready")
            result.put("endpoint", "kesar-native://" + topic)
            result.put("p256dh", "kesar-integrated-native-v1-key")
            result.put("auth", secret)
        } else result.put("status", "off")
        call.resolve(result)
    }

    @PluginMethod
    fun disable(call: PluginCall) {
        val user = call.getString("user")
        if (prefs.getString("user", null) == user) {
            context.stopService(Intent(context, KesarPushService::class.java))
            prefs.edit().clear().apply()
        }
        call.resolve()
    }

    @PluginMethod
    fun pendingRoute(call: PluginCall) {
        val route = activity.intent?.getStringExtra("kesar_route")
        activity.intent?.removeExtra("kesar_route")
        call.resolve(JSObject().put("route", route))
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        val route = intent.getStringExtra("kesar_route") ?: return
        intent.removeExtra("kesar_route")
        notifyListeners("notificationTap", JSObject().put("route", route), true)
    }
}
