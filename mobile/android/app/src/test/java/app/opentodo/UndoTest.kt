package app.opentodo

import app.opentodo.kit.Undo
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The undo toast's Undo (native-kit task 3.3): it posts the `undo` intent with the change's token, and hears the answer. */
class UndoTest {
    @Test
    fun undoPostsTheIntentWithTheToken() {
        val sent = mutableListOf<JSONObject>()
        val ch = SurfaceChannel { "m1" }.also { it.connect { json -> sent += JSONObject(json) } }
        var answer: SurfaceChannel.Answer? = null
        Undo.send(ch, "undo-7f3a") { answer = it }
        val m = sent.single()
        assertEquals(listOf(2L, "intent", "undo", "undo-7f3a"), listOf(m.getLong("v"), m.getString("kind"), m.getString("name"), m.getJSONObject("args").getString("token")))
        ch.receive("""{"v":2,"id":"m1","kind":"answer","data":{"status":"applied","message":"Restored"}}""")
        assertTrue(answer is SurfaceChannel.Answer.Data)
    }
}
