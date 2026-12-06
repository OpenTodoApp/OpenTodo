package app.opentodo.wear

import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import org.json.JSONArray
import org.json.JSONObject

/**
 * Local Wear OS storage for the phone's synced snapshot, short-lived optimistic completions /
 * habit toggles, pinned custom views in the watch app, and per-slot Tile & Complication targets.
 * Automatically notifies all Wear Tiles and Watchface Complications on every update.
 */
object WearStore {
    const val PREFS_NAME = "opentodo-wear"
    const val KEY_SNAPSHOT = "snapshot"
    const val KEY_PENDING_TASKS = "pendingTasks"
    const val KEY_PENDING_HABITS = "pendingHabits"
    const val KEY_PINNED_VIEWS = "pinnedViews"
    private const val KEY_TILE_SLOT_PREFIX = "tileSlot:"
    private const val KEY_COMP_SLOT_PREFIX = "compSlot:"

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

    /** Custom views & projects pinned as extra pages in the watch app's HorizontalPager. */
    fun pinnedViews(context: Context): List<WearSnapshot.ViewTarget> {
        val raw = prefs(context).getString(KEY_PINNED_VIEWS, null) ?: return emptyList()
        val arr = try { JSONArray(raw) } catch (e: Exception) { return emptyList() }
        val out = ArrayList<WearSnapshot.ViewTarget>(arr.length())
        for (i in 0 until arr.length()) {
            WearSnapshot.ViewTarget.fromJsonObject(arr.optJSONObject(i))?.let { out += it }
        }
        return out
    }

    fun togglePinnedView(context: Context, target: WearSnapshot.ViewTarget): Boolean {
        val list = pinnedViews(context).toMutableList()
        val existingIdx = list.indexOfFirst { it.key == target.key }
        val pinned = if (existingIdx >= 0) {
            list.removeAt(existingIdx)
            false
        } else {
            list += target
            true
        }
        val arr = JSONArray()
        for (item in list.take(12)) arr.put(item.toJsonObject())
        prefs(context).edit().putString(KEY_PINNED_VIEWS, arr.toString()).apply()
        return pinned
    }

    /** Configured target for Custom View Tile slot (1 or 2). */
    fun tileTarget(context: Context, slot: Int): WearSnapshot.ViewTarget {
        val stored = WearSnapshot.ViewTarget.parse(prefs(context).getString("$KEY_TILE_SLOT_PREFIX$slot", null))
        if (stored != null) return stored
        val snap = snapshot(context)
        val custom = snap?.customTargets().orEmpty()
        return when {
            slot == 1 && custom.isNotEmpty() -> custom[0]
            slot == 2 && custom.size > 1 -> custom[1]
            slot == 1 -> WearSnapshot.ViewTarget.INBOX
            else -> WearSnapshot.ViewTarget.UPCOMING
        }
    }

    fun setTileTarget(context: Context, slot: Int, target: WearSnapshot.ViewTarget) {
        prefs(context).edit().putString("$KEY_TILE_SLOT_PREFIX$slot", target.toJsonObject().toString()).apply()
        refreshSurfaces(context)
    }

    /** Configured target for a specific Watchface Complication instanceId. */
    fun complicationTarget(context: Context, instanceId: Int): WearSnapshot.ViewTarget =
        WearSnapshot.ViewTarget.parse(prefs(context).getString("$KEY_COMP_SLOT_PREFIX$instanceId", null))
            ?: WearSnapshot.ViewTarget.TODAY

    fun setComplicationTarget(context: Context, instanceId: Int, target: WearSnapshot.ViewTarget) {
        prefs(context).edit().putString("$KEY_COMP_SLOT_PREFIX$instanceId", target.toJsonObject().toString()).apply()
        refreshSurfaces(context)
    }

    fun refreshSurfaces(context: Context) {
        val app = context.applicationContext
        val tileClasses = listOf(
            OpenTodoTileService::class.java,
            OpenTodoHabitsTileService::class.java,
            OpenTodoViewTileService::class.java,
            OpenTodoViewTile2Service::class.java,
        )
        for (cls in tileClasses) {
            try {
                TileService.getUpdater(app).requestUpdate(cls)
            } catch (e: Exception) {
                // Tile updater unavailable on host: ignore.
            }
        }
        val compClasses = listOf(
            OpenTodoComplicationService::class.java,
            QuickAddComplicationService::class.java,
        )
        for (cls in compClasses) {
            try {
                ComplicationDataSourceUpdateRequester
                    .create(app, ComponentName(app, cls))
                    .requestUpdateAll()
            } catch (e: Exception) {
                // Complication updater unavailable: ignore.
            }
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
            published.projects.forEach { p -> p.tasks.forEach { add(it.id) } }
            published.views.forEach { v -> v.tasks.forEach { add(it.id) } }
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
