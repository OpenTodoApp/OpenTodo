package app.opentodo

/** Plain links the widgets and reminders open. Other addresses, including commands, need a page load. */
internal data class DetailLink(val route: String, val list: String? = null) {
    companion object {
        private const val ID = "[a-zA-Z0-9_-]{1,64}"
        private val detail = Regex("/(?:habits(?:/$ID)?|task/$ID)")
        private val task = Regex("""(/(?:today|inbox|upcoming|day/\d{4}-\d{2}-\d{2}|(?:project|views)/$ID)?)\?task=($ID)""")

        fun parse(path: String): DetailLink? {
            if (detail.matches(path)) return DetailLink(path)
            val (list, id) = task.matchEntire(path)?.destructured ?: return null
            return DetailLink("/task/$id", list)
        }
    }
}
