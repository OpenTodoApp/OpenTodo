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
    const val KEY_CHECKED_TASKS = "checkedTasks"
    const val KEY_REOPENED_TASKS = "reopenedTasks"
    const val KEY_PENDING_EDITS = "pendingEdits"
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
        val prunedReopened = pruneReopenedTasks(loadTaskEntries(sp, KEY_REOPENED_TASKS, now), parsed)
        val prunedEdits = prunePendingEdits(loadPendingEdits(sp, now), parsed)
        sp.edit().apply {
            if (json.isNullOrBlank()) remove(KEY_SNAPSHOT) else putString(KEY_SNAPSHOT, json)
            putString(KEY_PENDING_TASKS, encodePendingTasks(prunedTasks))
            putString(KEY_REOPENED_TASKS, encodeTaskEntries(prunedReopened))
            putString(KEY_PENDING_EDITS, encodePendingEdits(prunedEdits))
            putString(KEY_PENDING_HABITS, encodePendingHabits(prunedHabits))
        }.apply()
        refreshSurfaces(context)
    }

    /** All task ids currently treated as completed for Tiles, Complications, and open counts. */
    fun pendingTasks(context: Context, now: Long = System.currentTimeMillis()): Set<String> {
        val sp = prefs(context)
        return loadPendingTasks(sp, now).keys + loadTaskEntries(sp, KEY_CHECKED_TASKS, now).keys
    }

    /** Tasks dismissed on Refresh (hidden from lists until phone snapshot confirms removal). */
    fun dismissedTasks(context: Context, now: Long = System.currentTimeMillis()): Set<String> =
        loadPendingTasks(prefs(context), now).keys

    /** Tasks checked in the watch list and kept visible for undo until Refresh. */
    fun checkedTasks(context: Context, now: Long = System.currentTimeMillis()): Map<String, WearSnapshot.CheckedTaskEntry> =
        loadTaskEntries(prefs(context), KEY_CHECKED_TASKS, now)

    /** Tasks unticked after a phone push already dropped them; kept visible until reopen syncs. */
    fun reopenedTasks(context: Context, now: Long = System.currentTimeMillis()): Map<String, WearSnapshot.CheckedTaskEntry> =
        loadTaskEntries(prefs(context), KEY_REOPENED_TASKS, now)

    /** Optimistic local task edits awaiting phone confirmation. */
    fun pendingEdits(context: Context, now: Long = System.currentTimeMillis()): Map<String, WearSnapshot.TaskEdit> =
        loadPendingEdits(prefs(context), now).mapValues { it.value.first }

    fun markTaskCompleted(context: Context, taskId: String, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val map = loadPendingTasks(sp, now).toMutableMap()
        map[taskId] = now
        val reopened = loadTaskEntries(sp, KEY_REOPENED_TASKS, now).toMutableMap()
        reopened.remove(taskId)
        sp.edit()
            .putString(KEY_PENDING_TASKS, encodePendingTasks(map))
            .putString(KEY_REOPENED_TASKS, encodeTaskEntries(reopened))
            .apply()
        refreshSurfaces(context)
    }

    fun markTaskChecked(
        context: Context,
        task: WearSnapshot.TaskRow,
        listKey: String,
        index: Int,
        now: Long = System.currentTimeMillis(),
    ) {
        val sp = prefs(context)
        val checked = loadTaskEntries(sp, KEY_CHECKED_TASKS, now).toMutableMap()
        val existing = checked[task.id]
        val keys = (existing?.listKeys.orEmpty() + listKey)
        checked[task.id] = WearSnapshot.CheckedTaskEntry(
            task = task,
            listKeys = keys,
            index = existing?.index ?: index.coerceAtLeast(0),
            at = now,
        )
        val dismissed = loadPendingTasks(sp, now).toMutableMap().apply { remove(task.id) }
        val reopened = loadTaskEntries(sp, KEY_REOPENED_TASKS, now).toMutableMap().apply { remove(task.id) }
        sp.edit()
            .putString(KEY_CHECKED_TASKS, encodeTaskEntries(checked))
            .putString(KEY_PENDING_TASKS, encodePendingTasks(dismissed))
            .putString(KEY_REOPENED_TASKS, encodeTaskEntries(reopened))
            .apply()
        refreshSurfaces(context)
    }

    fun unmarkTaskChecked(context: Context, taskId: String, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val checked = loadTaskEntries(sp, KEY_CHECKED_TASKS, now).toMutableMap()
        val removed = checked.remove(taskId)
        val dismissed = loadPendingTasks(sp, now).toMutableMap().apply { remove(taskId) }
        val reopened = loadTaskEntries(sp, KEY_REOPENED_TASKS, now).toMutableMap()
        val snapIds = snapshot(context)?.allTaskIds().orEmpty()
        if (removed != null && taskId !in snapIds) {
            reopened[taskId] = removed.copy(at = now)
        } else {
            reopened.remove(taskId)
        }
        sp.edit()
            .putString(KEY_CHECKED_TASKS, encodeTaskEntries(checked))
            .putString(KEY_PENDING_TASKS, encodePendingTasks(dismissed))
            .putString(KEY_REOPENED_TASKS, encodeTaskEntries(reopened))
            .apply()
        refreshSurfaces(context)
    }

    /** Moves checked-but-kept tasks into dismissed so Refresh removes them immediately. */
    fun dismissCheckedOnRefresh(context: Context, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val checked = loadTaskEntries(sp, KEY_CHECKED_TASKS, now)
        if (checked.isEmpty()) return
        val dismissed = loadPendingTasks(sp, now).toMutableMap()
        for (id in checked.keys) dismissed[id] = now
        sp.edit()
            .putString(KEY_PENDING_TASKS, encodePendingTasks(dismissed))
            .remove(KEY_CHECKED_TASKS)
            .apply()
        refreshSurfaces(context)
    }

    fun savePendingEdit(context: Context, edit: WearSnapshot.TaskEdit, now: Long = System.currentTimeMillis()) {
        val sp = prefs(context)
        val edits = loadPendingEdits(sp, now).toMutableMap()
        edits[edit.taskId] = edit to now
        // Keep any checked/reopened snapshot copy in sync with the edit too.
        val snapToday = snapshot(context)?.today
        val checked = loadTaskEntries(sp, KEY_CHECKED_TASKS, now).toMutableMap()
        checked[edit.taskId]?.let { checked[edit.taskId] = it.copy(task = edit.applyTo(it.task, snapToday)) }
        val reopened = loadTaskEntries(sp, KEY_REOPENED_TASKS, now).toMutableMap()
        reopened[edit.taskId]?.let { reopened[edit.taskId] = it.copy(task = edit.applyTo(it.task, snapToday)) }
        sp.edit()
            .putString(KEY_PENDING_EDITS, encodePendingEdits(edits))
            .putString(KEY_CHECKED_TASKS, encodeTaskEntries(checked))
            .putString(KEY_REOPENED_TASKS, encodeTaskEntries(reopened))
            .apply()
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
        val stillPresent = published.allTaskIds()
        return pending.filterKeys { it in stillPresent }
    }

    private fun pruneReopenedTasks(
        reopened: Map<String, WearSnapshot.CheckedTaskEntry>,
        published: WearSnapshot?,
    ): Map<String, WearSnapshot.CheckedTaskEntry> {
        if (published == null) return emptyMap()
        val present = published.allTaskIds()
        return reopened.filterKeys { it !in present }
    }

    private fun loadTaskEntries(
        sp: SharedPreferences,
        key: String,
        now: Long,
    ): Map<String, WearSnapshot.CheckedTaskEntry> {
        val raw = sp.getString(key, null) ?: return emptyMap()
        val o = try { JSONObject(raw) } catch (e: Exception) { return emptyMap() }
        val out = LinkedHashMap<String, WearSnapshot.CheckedTaskEntry>()
        for (k in o.keys()) {
            val entry = WearSnapshot.parseCheckedEntry(o.optJSONObject(k)) ?: continue
            if (now - entry.at in 0 until WearSnapshot.PENDING_TTL_MS) out[k] = entry
        }
        return out
    }

    private fun encodeTaskEntries(map: Map<String, WearSnapshot.CheckedTaskEntry>): String = JSONObject().apply {
        map.forEach { (k, v) -> put(k, v.toJsonObject()) }
    }.toString()

    private fun loadPendingEdits(
        sp: SharedPreferences,
        now: Long,
    ): Map<String, Pair<WearSnapshot.TaskEdit, Long>> {
        val raw = sp.getString(KEY_PENDING_EDITS, null) ?: return emptyMap()
        val o = try { JSONObject(raw) } catch (e: Exception) { return emptyMap() }
        val out = LinkedHashMap<String, Pair<WearSnapshot.TaskEdit, Long>>()
        for (k in o.keys()) {
            val item = o.optJSONObject(k) ?: continue
            val at = item.optLong("at", 0L)
            val edit = WearSnapshot.parseTaskEdit(item.optJSONObject("edit")) ?: continue
            if (at > 0L && now - at in 0 until WearSnapshot.PENDING_TTL_MS) out[k] = edit to at
        }
        return out
    }

    private fun encodePendingEdits(map: Map<String, Pair<WearSnapshot.TaskEdit, Long>>): String = JSONObject().apply {
        map.forEach { (k, v) -> put(k, JSONObject().put("edit", v.first.toJsonObject()).put("at", v.second)) }
    }.toString()

    private fun prunePendingEdits(
        edits: Map<String, Pair<WearSnapshot.TaskEdit, Long>>,
        published: WearSnapshot?,
    ): Map<String, Pair<WearSnapshot.TaskEdit, Long>> {
        if (published == null) return emptyMap()
        return edits.filterValues { (_, at) -> published.updatedAt <= at }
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
