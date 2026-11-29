package com.kesar.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.CalendarContract
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "KesarCalendar")
class KesarCalendarPlugin : Plugin() {
    @PluginMethod
    fun add(call: PluginCall) {
        val start = call.getDouble("start")?.toLong()
        if (start == null) { call.reject("Event time is unavailable."); return }
        val intent = Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, call.getString("title"))
            .putExtra(CalendarContract.Events.DESCRIPTION, call.getString("description"))
            .putExtra(CalendarContract.Events.EVENT_LOCATION, call.getString("location"))
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
        try { activity.startActivity(intent); call.resolve() }
        catch (_: ActivityNotFoundException) { call.reject("Install a calendar app to add this event."); }
    }
}
