package app.opentodo

import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellSystemBars

/**
 * The system bars the web app asks for (theme-engine D8, native-shells "System bars
 * follow the app's theme"): the colour of the status and navigation bars and whether
 * their icons must be light. The payload is `{"color":"#rrggbb","dark":true|false}`,
 * kept in the shared bridge fixture system-bars.json; anything else is ignored.
 */
data class SystemBars(val color: Int, val lightIcons: Boolean) {
    companion object {
        private const val MAX = 200

        /** The bars of a payload, or null for a malformed one (the shell then keeps its bars). */
        fun parse(json: String?): SystemBars? {
            if (json == null || json.length > MAX) return null
            val bars = try { ShellSystemBars.parse(json) } catch (e: ContractException) { return null }
            return SystemBars(0xFF000000.toInt() or bars.color.substring(1).toInt(16), bars.dark)
        }
    }
}
