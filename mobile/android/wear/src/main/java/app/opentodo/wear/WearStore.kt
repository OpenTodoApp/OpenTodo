package app.opentodo.wear

import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import org.json.JSONObject

/**
 * Local Wear OS storage for the phone's synced snapshot and short-lived optimistic completions /
 * habit toggles. Automatically notifies the Wear Tile and Watchface Complication on every update.
 */
object WearStore {
    const val PREFS_NAME = "opentodo-wear"
    const val KEY_SNAPSHOT = "snapshot"
    const val KEY_PENDING_TASKS = "pendingTasks"
    const val KEY_PENDING_HABITS = "pendingHabits"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun snapshot(context: Context): WearSnapshot? = WearSnapshot.parse(prefs(context).getString(KEY_SNAPSHOT, null))

    fun saveSnapshot(context: Context, json: String?) {
        val sp = prefs(context)
        val parsed = WearSnapshot.parse(json)
        val now = System.currentTimeMillis()
        val prunedTasks = prunePendingTasks(loadPendingTasks(sp, now), parsed)
        val prunedHabits = prunePendingHabits(loadPendingHabits(sp, now), parsed)
        sp.edit().apply {
            if (json.isNullOrBlank()) remove(KEY_SNAPSHOT) else putString(KEY_SNAPSHOT, json)
            putString(KEY_PENDING_TASKS, encodePendingTasks(prunedTasks))
            putString(KEY_PENDING_HABITS, encodePendingHabits(prunedHabits))
        }.apply()
        refreshSurfaces(context)
    }

    fun pendingTasks(context: Context, now: Long = System.currentTimeMillis()): Set<String> =
        loadPendingTasks(prefs(context), now).keys

    fun markTaskCompleted(context: Context, taskId: String, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val map = loadPendingTasks(sp, now).toMutableMap()
        map[taskId] = now
        sp.edit().putString(KEY_PENDING_TASKS, encodePendingTasks(map)).apply()
        refreshSurfaces(context)
    }

    fun pendingHabits(context: Context, now: Long = System.currentTimeMillis()): Map<String, Boolean> =
        loadPendingHabits(prefs(context), now).mapValues { it.value.first }

    fun markHabitToggled(context: Context, habitId: String, targetChecked: Boolean, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val map = loadPendingHabits(sp, now).toMutableMap()
        map[habitId] = targetChecked to now
        sp.edit().putString(KEY_PENDING_HABITS, encodePendingHabits(map)).apply()
        refreshSurfaces(context)
    }

    fun refreshSurfaces(context: Context) {
        val app = context.applicationContext
        try {
            TileService.getUpdater(app).requestUpdate(OpenTodoTileService::class.java)
        } catch (e: Exception) {
            // Tile updater unavailable on host: ignore.
        }
        try {
            ComplicationDataSourceUpdateRequester
                .create(app, ComponentName(app, OpenTodoComplicationService::class.java))
                .requestUpdateAll()
        } catch (e: Exception) {
            // Complication updater unavailable: ignore.
        }
    }

    private fun loadPendingTasks(sp: SharedPreferences, now: Long): Map<String, Long> {
        val raw = sp.getString(KEY_PENDING_TASKS, null) ?: return emptyMap()
        val o = try { JSONObject(raw) } catch (e: Exception) { return emptyMap() }
        val out = LinkedHashMap<String, Long>()
        for (k in o.keys()) {
            val at = o.optLong(k, 0L)
            if (at > 0L && now - at in 0 until WearSnapshot.PENDING_TTL_MS) out[k] = at
        }
        return out
    }

    private fun encodePendingTasks(map: Map<String, Long>): String = JSONObject().apply {
        map.forEach { (k, v) -> put(k, v) }
    }.toString()

    private fun prunePendingTasks(pending: Map<String, Long>, published: WearSnapshot?): Map<String, Long> {
        if (published == null) return emptyMap()
        val stillPresent = HashSet<String>().apply {
            published.tasks.forEach { add(it.id) }
            published.inboxTasks.forEach { add(it.id) }
            published.upcomingTasks.forEach { add(it.id) }
        }
        return pending.filterKeys { it in stillPresent }
    }

    private fun loadPendingHabits(sp: SharedPreferences, now: Long): Map<String, Pair<Boolean, Long>> {
        val raw = sp.getString(KEY_PENDING_HABITS, null) ?: return emptyMap()
        val o = try { JSONObject(raw) } catch (e: Exception) { return emptyMap() }
        val out = LinkedHashMap<String, Pair<Boolean, Long>>()
        for (k in o.keys()) {
            val item = o.optJSONObject(k) ?: continue
            val at = item.optLong("at", 0L)
            if (at > 0L && now - at in 0 until WearSnapshot.PENDING_TTL_MS) {
                out[k] = item.optBoolean("checked", false) to at
            }
        }
        return out
    }

    private fun encodePendingHabits(map: Map<String, Pair<Boolean, Long>>): String = JSONObject().apply {
        map.forEach { (k, v) -> put(k, JSONObject().put("checked", v.first).put("at", v.second)) }
    }.toString()

    private fun prunePendingHabits(pending: Map<String, Pair<Boolean, Long>>, published: WearSnapshot?): Map<String, Pair<Boolean, Long>> {
        if (published == null) return emptyMap()
        val byId = published.habits.associateBy { it.id }
        return pending.filter { (id, v) ->
            val h = byId[id] ?: return@filter false
            h.checked != v.first
        }
    }
}
