package com.kesar.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.concurrent.thread

class KesarPushService : Service() {
    @Volatile private var running = false
    @Volatile private var connection: HttpURLConnection? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val preferences = getSharedPreferences("kesar_push", MODE_PRIVATE)
        val topic = preferences.getString("topic", null)
        val secret = preferences.getString("secret", null)
        if (topic == null || secret == null) { stopSelf(); return START_NOT_STICKY }
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel("connection", "Notification connection", NotificationManager.IMPORTANCE_LOW))
            manager.createNotificationChannel(NotificationChannel("messages", "Messages", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = Intent(this, MainActivity::class.java).apply {
            setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("kesar_route", "notifications")
        }
        val pending = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val foreground: Notification = NotificationCompat.Builder(this, "connection")
            .setSmallIcon(R.drawable.ic_stat_kesar)
            .setContentTitle("Kesar notifications are on")
            .setContentText("Listening for new messages")
            .setOngoing(true).setContentIntent(pending).build()
        startForeground(18001, foreground)
        if (!running) {
            running = true
            thread(name = "kesar-notifications") { listen(topic, secret) }
        }
        return START_STICKY
    }

    private fun listen(topic: String, secret: String) {
        val preferences = getSharedPreferences("kesar_push", MODE_PRIVATE)
        val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        var cursor = preferences.getString("cursor", null) ?: formatter.format(Date())
        var lastId = preferences.getString("last_id", "") ?: ""
        var delayMs = 30000L
        while (running) {
            try {
                val request = URL("https://rffuhaclmrxhqhxlxkwe.supabase.co/functions/v1/poll-native-notifications").openConnection() as HttpURLConnection
                connection = request
                request.requestMethod = "POST"
                request.connectTimeout = 15000
                request.readTimeout = 15000
                request.doOutput = true
                request.setRequestProperty("Content-Type", "application/json")
                val body = JSONObject().put("topic", topic).put("secret", secret).put("since", cursor)
                request.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                if (request.responseCode == 200) {
                    val response = JSONObject(request.inputStream.bufferedReader().use { it.readText() })
                    val items = response.getJSONArray("items")
                    delayMs = if (items.length() > 0) 30000L else (delayMs * 3 / 2).coerceAtMost(300000L)
                    for (i in 0 until items.length()) {
                        val item = items.getJSONObject(i)
                        val timestamp = item.getString("created_at")
                        val id = item.getString("id")
                        if (lastId.isNotEmpty() && (timestamp < cursor || (timestamp == cursor && id <= lastId))) continue
                        showMessage(item)
                        cursor = timestamp
                        lastId = id
                        preferences.edit().putString("cursor", cursor).putString("last_id", lastId).apply()
                    }
                } else if (request.responseCode == 401 || request.responseCode == 403) {
                    stopSelf(); return
                } else { delayMs = (delayMs * 2).coerceAtMost(300000L) }
            } catch (_: Exception) { delayMs = (delayMs * 2).coerceAtMost(300000L) }
            finally { connection?.disconnect(); connection = null }
            if (running) try { Thread.sleep(delayMs + kotlin.random.Random.nextLong(0, 5001)) } catch (_: InterruptedException) { }
        }
    }

    private fun showMessage(payload: JSONObject) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val route = payload.optString("route", "inbox").takeIf { it.matches(Regex("^[a-z]+(?:/[a-z0-9_-]+){0,4}$")) } ?: "inbox"
        val text = payload.optString("title", "You have a new message.").take(160)
        val open = Intent(this, MainActivity::class.java).apply {
            setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("kesar_route", route)
        }
        val pending = PendingIntent.getActivity(this, route.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, "messages").setSmallIcon(R.drawable.ic_stat_kesar)
            .setContentTitle("Kesar").setContentText(text).setAutoCancel(true).setContentIntent(pending)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT).build()
        getSystemService(NotificationManager::class.java).notify(route.hashCode(), notification)
    }

    override fun onDestroy() {
        running = false
        connection?.disconnect()
        super.onDestroy()
    }

    override fun onTimeout(startId: Int, fgsType: Int) { stopSelf() }
}
