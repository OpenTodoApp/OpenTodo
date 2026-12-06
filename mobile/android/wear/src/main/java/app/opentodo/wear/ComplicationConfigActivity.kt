package app.opentodo.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.SurfaceTransformation
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.lazy.rememberTransformationSpec
import androidx.wear.compose.material3.lazy.transformedHeight

/**
 * Per-slot Watchface Complication picker (wear-companion): lets users place multiple OpenTodo
 * complications on the same watchface, each pointing at Today, Habits, Inbox, Upcoming, any
 * Custom View, or any Project.
 */
class ComplicationConfigActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val instanceId = intent.getIntExtra(EXTRA_COMPLICATION_ID, -1)
        val current = if (instanceId >= 0) WearStore.complicationTarget(this, instanceId) else WearSnapshot.ViewTarget.TODAY
        val snapshot = WearStore.snapshot(this)
        val builtIns = listOf(
            WearSnapshot.ViewTarget.TODAY to getString(R.string.wear_today),
            WearSnapshot.ViewTarget.HABITS to getString(R.string.wear_habits),
            WearSnapshot.ViewTarget.INBOX to getString(R.string.wear_inbox),
            WearSnapshot.ViewTarget.UPCOMING to getString(R.string.wear_upcoming),
        )
        val custom = snapshot?.customTargets().orEmpty().map { t ->
            val prefix = if (t.kind == WearSnapshot.ViewTarget.KIND_VIEW) "★ " else "# "
            t to "$prefix${t.name}"
        }
        val allOptions = builtIns + custom

        setContent {
            MaterialTheme(colorScheme = WearExpressiveColors) {
                ComplicationPickerScreen(
                    selectedKey = current.key,
                    options = allOptions,
                    onPick = { chosen ->
                        if (instanceId >= 0) {
                            WearStore.setComplicationTarget(this, instanceId, chosen)
                        }
                        setResult(RESULT_OK)
                        finish()
                    },
                )
            }
        }
    }

    companion object {
        private const val EXTRA_COMPLICATION_ID = "android.support.wearable.complications.EXTRA_CONFIG_COMPLICATION_ID"
    }
}

@Composable
private fun ComplicationPickerScreen(
    selectedKey: String,
    options: List<Pair<WearSnapshot.ViewTarget, String>>,
    onPick: (WearSnapshot.ViewTarget) -> Unit,
) {
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()
    AppScaffold {
        ScreenScaffold(scrollState = listState) { contentPadding ->
            TransformingLazyColumn(
                state = listState,
                contentPadding = PaddingValues(
                    start = 12.dp,
                    end = 12.dp,
                    top = contentPadding.calculateTopPadding() + 4.dp,
                    bottom = contentPadding.calculateBottomPadding() + 28.dp,
                ),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(key = "header") {
                    ListHeader(
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.transformedHeight(this, spec),
                    ) {
                        Text(
                            text = stringResource(R.string.complication_pick_view),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                items(options, key = { it.first.key }) { (target, label) ->
                    val selected = target.key == selectedKey
                    if (selected) {
                        Button(
                            onClick = { onPick(target) },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary,
                                contentColor = MaterialTheme.colorScheme.onPrimary,
                            ),
                            transformation = SurfaceTransformation(spec),
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                        ) {
                            Text(
                                text = label,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(vertical = 2.dp),
                            )
                        }
                    } else {
                        FilledTonalButton(
                            onClick = { onPick(target) },
                            transformation = SurfaceTransformation(spec),
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                        ) {
                            Text(
                                text = label,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(vertical = 2.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}
