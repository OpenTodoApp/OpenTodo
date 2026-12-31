package app.opentodo.kit

import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellDensity
import app.opentodo.contract.ShellRadius
import app.opentodo.contract.ShellTheme
import app.opentodo.contract.ShellThemeSide
import app.opentodo.contract.ShellTypeface
import org.json.JSONObject

/** Where the last theme is kept between launches, so a cold start draws it before the engine is ready. */
interface ThemeStore {
    fun load(): String?
    fun save(json: String)
}

/**
 * The colours of one side (native-kit D2): the roles the web app sent, over the generated
 * OpenTodo table for any it left out. Values are ARGB.
 */
class Roles internal constructor(private val sent: Map<String, Long>, private val table: Map<String, Long>) {
    /** The colour of [role] (`canvas`, `textStrong`, `accent`, ...); a name not in the table is a programming error. */
    operator fun get(role: String): Long = sent[role] ?: table[role] ?: throw IllegalArgumentException("not a role: $role")
}

/**
 * The account's theme for the native surfaces: the last `theme` event, kept in [store], and
 * the side the surfaces draw. With no event yet, OpenTodo Light and Dark with the default shape.
 */
class KitTheme(private val store: ThemeStore) {
    /** The last theme the web app sent, or null before the first one on this device. */
    var current: ShellTheme? = store.load()?.let(::read)
        private set

    private val listeners = mutableListOf<() -> Unit>()

    /** Calls [fn] after each new theme, until the returned function is called. */
    fun onChange(fn: () -> Unit): () -> Unit {
        val entry = { fn() }
        listeners += entry
        return { listeners.remove(entry) }
    }

    /** A `theme` event's data. A repeat of the current id or a wrong payload changes nothing; returns true on a change. */
    fun receive(data: JSONObject?): Boolean {
        val json = data?.toString() ?: return false
        val t = read(json) ?: return false
        if (t.id == current?.id) return false
        current = t
        store.save(json)
        listeners.toList().forEach { it() }
        return true
    }

    /** Whether the surfaces draw the dark side: the account's forced side, else the system's. */
    fun isDark(systemDark: Boolean): Boolean = when (current?.side) {
        ShellThemeSide.DARK -> true
        ShellThemeSide.LIGHT -> false
        null -> systemDark
    }

    fun roles(systemDark: Boolean): Roles {
        val dark = isDark(systemDark)
        val sent = current?.let { if (dark) it.dark else it.light }.orEmpty()
        return Roles(sent.mapNotNull { (k, v) -> argb(v)?.let { k to it } }.toMap(), if (dark) FallbackRoles.DARK else FallbackRoles.LIGHT)
    }

    val radius: ShellRadius
        get() = current?.radius ?: DEFAULT_RADIUS

    val density: ShellDensity
        get() = current?.density ?: ShellDensity.COMFORTABLE

    val typeface: ShellTypeface
        get() = current?.typeface ?: ShellTypeface.INTER

    /** The device's text size from Settings → Appearance, within 85 % to 200 % like the web app's; null follows the system's font scale. */
    val textScale: Float?
        get() = current?.textScale?.takeIf { it.isFinite() && it > 0 }?.coerceIn(0.85, 2.0)?.toFloat()

    /** Settings → Appearance → Priority circles (#4109): filled unless the page says Outline. */
    val priorityFilled: Boolean
        get() = current?.priorityOutline != true

    companion object {
        val DEFAULT_RADIUS = ShellRadius(
            chip = Tokens.Radius.CHIP.toDouble(),
            control = Tokens.Radius.CONTROL.toDouble(),
            card = Tokens.Radius.CARD.toDouble(),
            surface = Tokens.Radius.SURFACE.toDouble(),
            popover = Tokens.Radius.POPOVER.toDouble(),
            phoneCard = Tokens.Radius.PHONE_CARD.toDouble(),
        )

        private fun read(json: String): ShellTheme? = try {
            ShellTheme.parse(json)
        } catch (_: ContractException) {
            null
        }

        /** `#rrggbb` or `#rrggbbaa` as ARGB; null for anything else. */
        fun argb(hex: String): Long? {
            if (!hex.startsWith('#') || (hex.length != 7 && hex.length != 9)) return null
            val rgb = hex.substring(1, 7).toLongOrNull(16) ?: return null
            val a = if (hex.length == 9) hex.substring(7).toLongOrNull(16) ?: return null else 0xFFL
            return (a shl 24) or rgb
        }
    }
}
