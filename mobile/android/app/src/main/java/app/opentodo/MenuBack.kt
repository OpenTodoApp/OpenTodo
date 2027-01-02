package app.opentodo

/**
 * Back with a page from before `leaving` (drawer-follows-finger D2): asked before the app leaves, it opens
 * its menu. The next Back closes that menu and leaves, or the two would take turns and Back never leave.
 */
class MenuBack {
    private var opened = false
    private var gesture = false

    /** The page's answer to Back on the first screen: `true` where it opened its menu instead. */
    fun asked(held: Boolean) { opened = held }

    fun touchDown() { gesture = false }

    /** The touch is the system's Back gesture; it may still end like any other. */
    fun backStarted() { gesture = true }

    /** A finger did something in between: the menu is no longer just Back's. */
    fun touchUp() { if (!gesture) opened = false }

    /** Another page: a menu that opens there is not the one Back opened. */
    fun pageChanged() { opened = false }

    /** Back has closed the menu: whether the app leaves with it. */
    fun leaves(): Boolean = opened.also { opened = false }
}
