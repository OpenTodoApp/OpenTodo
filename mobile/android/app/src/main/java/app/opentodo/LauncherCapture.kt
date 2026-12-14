package app.opentodo

import android.net.Uri
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellChannelErrorCode
import app.opentodo.contract.ShellQuickAddLine
import app.opentodo.contract.ShellQuickAddPreview
import app.opentodo.contract.ShellQuickAddToolId
import org.json.JSONObject

/** Ask the signed-in engine for one editable line. Null hands the original link back to the full app. */
internal fun prepareCapture(channel: SurfaceChannel, link: Uri, done: (String?) -> Unit) {
    val text = link.getQueryParameter("add").orEmpty()
    if (link.queryParameterNames.size == 1) return done(text)
    channel.intent("quick-add-preset", JSONObject().put("path", link.toString())) { answer ->
        when (answer) {
            is SurfaceChannel.Answer.Data -> {
                val draft = answer.data?.takeIf { it.optString("status") == "applied" }?.opt("text") as? String
                done(draft?.takeIf { it.length <= 4000 })
            }
            is SurfaceChannel.Answer.Failed -> {
                // Only an absent handler permits compatibility mode. Respect locks and rejected presets.
                if (answer.code != ShellChannelErrorCode.INVALID || answer.message != "unknown intent quick-add-preset") {
                    done(null)
                } else {
                    val empty = ShellQuickAddLine(text = "", route = "/")
                    channel.query("quick-add", empty.toJson()) { reply ->
                        val data = (reply as? SurfaceChannel.Answer.Data)?.data
                        val preview = try { data?.let(ShellQuickAddPreview::fromJson) } catch (_: ContractException) { null }
                        done(preview?.pickerDraft(link, text))
                    }
                }
            }
        }
    }
}

/** Older engines provide localized insertions through their own Quick Add tools, scoped to the current workspace. */
private fun ShellQuickAddPreview.pickerDraft(link: Uri, text: String): String? {
    if (locked || !parsing) return null
    val project = link.getQueryParameter("project")
    // A project offered by this engine identifies its destination. A workspace switch needs preset support.
    if (project == null && link.getQueryParameter("workspace") != null) return null
    fun option(tool: ShellQuickAddToolId, id: String) =
        tools.firstOrNull { it.id == tool }?.options?.firstOrNull { it.id == id }

    val parts = mutableListOf<String>()
    if (project != null) parts += option(ShellQuickAddToolId.PROJECT, project)?.insert ?: return null
    for (id in link.getQueryParameters("label").distinct()) {
        parts += option(ShellQuickAddToolId.LABEL, id)?.insert ?: return null
    }
    link.getQueryParameter("priority")?.let { parts += option(ShellQuickAddToolId.PRIORITY, "p$it")?.insert ?: return null }
    link.getQueryParameter("due")?.let { parts += option(ShellQuickAddToolId.DATE, it)?.line ?: return null }
    return (parts.joinToString(" ") { it.trim() } + " " + text).takeIf { it.length <= 4000 }
}
