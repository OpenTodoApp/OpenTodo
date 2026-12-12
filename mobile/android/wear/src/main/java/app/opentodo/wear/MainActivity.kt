package app.opentodo.wear

import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.text.format.DateFormat
import android.view.HapticFeedbackConstants
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.itemsIndexed
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.foundation.pager.HorizontalPager
import androidx.wear.compose.foundation.pager.rememberPagerState
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.Card
import androidx.wear.compose.material3.CardDefaults
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.EdgeButton
import androidx.wear.compose.material3.EdgeButtonSize
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.HorizontalPagerScaffold
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.SurfaceTransformation
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.lazy.rememberTransformationSpec
import androidx.wear.compose.material3.lazy.transformedHeight

// Expressive Material 3 dark tonal palette tuned for OLED Wear OS displays.
internal val WearExpressiveColors = ColorScheme(
    primary = Color(0xFF93B8FF),
    primaryDim = Color(0xFF6A9BFF),
    primaryContainer = Color(0xFF1D3F8A),
    onPrimary = Color(0xFF072152),
    onPrimaryContainer = Color(0xFFDCE6FF),
    secondary = Color(0xFFB5C7EE),
    secondaryDim = Color(0xFF97ACDA),
    secondaryContainer = Color(0xFF242F45),
    onSecondary = Color(0xFF1C2942),
    onSecondaryContainer = Color(0xFFDCE5FA),
    tertiary = Color(0xFF8BD8C5),
    tertiaryDim = Color(0xFF6BC2AD),
    tertiaryContainer = Color(0xFF15473C),
    onTertiary = Color(0xFF05332A),
    onTertiaryContainer = Color(0xFFC2F5E8),
    surfaceContainerLow = Color(0xFF12151C),
    surfaceContainer = Color(0xFF1A1F29),
    surfaceContainerHigh = Color(0xFF242B38),
    onSurface = Color(0xFFF1F4FA),
    onSurfaceVariant = Color(0xFFA0AAC0),
    outline = Color(0xFF566075),
    outlineVariant = Color(0xFF2D3545),
    background = Color(0xFF000000),
    onBackground = Color(0xFFF1F4FA),
    error = Color(0xFFFFB4AB),
    errorDim = Color(0xFFFF897D),
    errorContainer = Color(0xFF5B1B1D),
    onError = Color(0xFF540008),
    onErrorContainer = Color(0xFFFFDAD6),
)

private val Priority1 = Color(0xFFFF7B7B)
private val Priority2 = Color(0xFFFFA552)
private val Priority3 = Color(0xFF79AEFF)
private val Priority4 = Color(0xFF8792A8)

/**
 * OpenTodo Wear OS companion app (wear-companion): Material 3 Expressive Compose UI with
 * [AppScaffold], [HorizontalPagerScaffold], [TransformingLazyColumn] morphing cards, bezel-hugging
 * [EdgeButton] voice capture, Today / Habits / Inbox / Upcoming views, and optimistic sync.
 */
class MainActivity : ComponentActivity() {
    private var composerOpen by mutableStateOf(false)
    private var composerTitle by mutableStateOf("")
    private var editingTask by mutableStateOf<WearSnapshot.TaskRow?>(null)
    private var requestedTargetKey by mutableStateOf<String?>(null)

    private val voiceAdd = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val spoken = RemoteInput.getResultsFromIntent(result.data)?.getCharSequence(EXTRA_VOICE_TEXT)?.toString()?.trim()
        if (!spoken.isNullOrEmpty()) {
            composerTitle = spoken
            composerOpen = true
        }
    }

    private val speechAdd = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val spoken = result.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (!spoken.isNullOrEmpty()) {
            composerTitle = spoken
            composerOpen = true
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WatchMessenger.pullCachedSnapshot(this)
        handleLaunchIntent(intent)

        setContent {
            MaterialTheme(colorScheme = WearExpressiveColors) {
                if (composerOpen) {
                    val snapshot = WearStore.snapshot(this)
                    val currentEdit = editingTask
                    TaskComposerScreen(
                        title = composerTitle,
                        snapshot = snapshot,
                        editingTask = currentEdit,
                        onEditTitle = { launchVoiceAdd(isEdit = currentEdit != null) },
                        onCancel = {
                            composerOpen = false
                            composerTitle = ""
                            editingTask = null
                        },
                        onCreate = { composedLine, workspaceId, projectId ->
                            WatchMessenger.sendAdd(this, composedLine, workspaceId, projectId)
                            Toast.makeText(this, R.string.wear_added, Toast.LENGTH_SHORT).show()
                            composerOpen = false
                            composerTitle = ""
                            editingTask = null
                        },
                        onSaveEdit = { edit ->
                            WatchMessenger.sendEdit(this, edit)
                            Toast.makeText(this, R.string.wear_saved, Toast.LENGTH_SHORT).show()
                            composerOpen = false
                            composerTitle = ""
                            editingTask = null
                        },
                    )
                } else {
                    WearExpressiveApp(
                        requestedTargetKey = requestedTargetKey,
                        onTargetConsumed = { requestedTargetKey = null },
                        onAddTask = {
                            editingTask = null
                            composerTitle = ""
                            composerOpen = true
                        },
                        onEditTask = { task ->
                            editingTask = task
                            composerTitle = task.title.orEmpty()
                            composerOpen = true
                        },
                        onRefresh = {
                            WatchMessenger.requestRefresh(this)
                            Toast.makeText(this, R.string.wear_refreshing, Toast.LENGTH_SHORT).show()
                        },
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleLaunchIntent(intent)
    }

    private fun handleLaunchIntent(intent: Intent?) {
        if (intent == null) return
        val target = intent.getStringExtra(EXTRA_TARGET_KEY)
        if (!target.isNullOrBlank()) requestedTargetKey = target
        if (intent.getBooleanExtra(EXTRA_START_VOICE_ADD, false)) {
            editingTask = null
            composerTitle = ""
            composerOpen = true
        }
    }

    override fun onResume() {
        super.onResume()
        WatchMessenger.pullCachedSnapshot(this)
    }

    private fun launchVoiceAdd(isEdit: Boolean = false) {
        val titleRes = if (isEdit) R.string.wear_edit_task else R.string.wear_add_task
        val remoteInput = RemoteInput.Builder(EXTRA_VOICE_TEXT)
            .setLabel(getString(R.string.wear_add_prompt))
            .build()
        val intent = Intent("android.support.wearable.input.action.REMOTE_INPUT").apply {
            putExtra("android.support.wearable.input.extra.TITLE", getString(titleRes))
            putExtra("android.support.wearable.input.extra.REMOTE_INPUTS", arrayOf(remoteInput))
        }
        try {
            voiceAdd.launch(intent)
        } catch (e: Exception) {
            val speech = Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM,
                )
                putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, getString(R.string.wear_add_prompt))
            }
            try {
                speechAdd.launch(speech)
            } catch (e2: Exception) {
                Toast.makeText(this, R.string.wear_open_phone, Toast.LENGTH_SHORT).show()
            }
        }
    }

    companion object {
        const val EXTRA_START_VOICE_ADD = "app.opentodo.wear.START_VOICE_ADD"
        const val EXTRA_TARGET_KEY = "app.opentodo.wear.TARGET_KEY"
        private const val EXTRA_VOICE_TEXT = "voice_text"
    }
}

private sealed interface WatchPage {
    val targetKey: String
    data object Today : WatchPage { override val targetKey = WearSnapshot.ViewTarget.TODAY.key }
    data object Habits : WatchPage { override val targetKey = WearSnapshot.ViewTarget.HABITS.key }
    data object Inbox : WatchPage { override val targetKey = WearSnapshot.ViewTarget.INBOX.key }
    data object Upcoming : WatchPage { override val targetKey = WearSnapshot.ViewTarget.UPCOMING.key }
    data class Custom(val target: WearSnapshot.ViewTarget) : WatchPage { override val targetKey = target.key }
    data object Manage : WatchPage { override val targetKey = "manage:" }
}

@Composable
private fun WearExpressiveApp(
    requestedTargetKey: String?,
    onTargetConsumed: () -> Unit,
    onAddTask: () -> Unit,
    onEditTask: (WearSnapshot.TaskRow) -> Unit,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val sp = remember { context.applicationContext.getSharedPreferences(WearStore.PREFS_NAME, Context.MODE_PRIVATE) }
    var revision by remember { mutableIntStateOf(0) }
    DisposableEffect(sp) {
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> revision++ }
        sp.registerOnSharedPreferenceChangeListener(listener)
        onDispose { sp.unregisterOnSharedPreferenceChangeListener(listener) }
    }

    val snapshot = remember(revision) { WearStore.snapshot(context) }
    val checkedTasks = remember(revision) { WearStore.checkedTasks(context) }
    val dismissedTasks = remember(revision) { WearStore.dismissedTasks(context) }
    val reopenedTasks = remember(revision) { WearStore.reopenedTasks(context) }
    val pendingEdits = remember(revision) { WearStore.pendingEdits(context) }
    val pendingHabits = remember(revision) { WearStore.pendingHabits(context) }
    val pinnedViews = remember(revision) { WearStore.pinnedViews(context) }

    val todayKey = WearSnapshot.ViewTarget.TODAY.key
    val inboxKey = WearSnapshot.ViewTarget.INBOX.key
    val upcomingKey = WearSnapshot.ViewTarget.UPCOMING.key

    val todayTasks = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits) {
        snapshot?.displayTasks(snapshot.tasks, todayKey, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits).orEmpty()
    }
    val todayCount = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks) {
        snapshot?.displayCount(snapshot.count, snapshot.tasks, todayKey, checkedTasks, dismissedTasks, reopenedTasks) ?: 0
    }
    val habits = remember(snapshot, pendingHabits) { snapshot?.effectiveHabits(pendingHabits).orEmpty() }
    val inboxTasks = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits) {
        snapshot?.displayTasks(snapshot.inboxTasks, inboxKey, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits).orEmpty()
    }
    val inboxCount = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks) {
        snapshot?.displayCount(snapshot.inboxCount, snapshot.inboxTasks, inboxKey, checkedTasks, dismissedTasks, reopenedTasks) ?: 0
    }
    val upcomingTasks = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits) {
        snapshot?.displayTasks(snapshot.upcomingTasks, upcomingKey, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits).orEmpty()
    }
    val upcomingCount = remember(snapshot, checkedTasks, dismissedTasks, reopenedTasks) {
        snapshot?.displayCount(snapshot.upcomingCount, snapshot.upcomingTasks, upcomingKey, checkedTasks, dismissedTasks, reopenedTasks) ?: 0
    }

    val pages = remember(
        habits.isNotEmpty(),
        inboxCount > 0 || inboxTasks.isNotEmpty(),
        upcomingCount > 0 || upcomingTasks.isNotEmpty(),
        pinnedViews,
        snapshot?.customTargets()?.isNotEmpty() == true,
    ) {
        buildList {
            add(WatchPage.Today)
            if (habits.isNotEmpty()) add(WatchPage.Habits)
            if (inboxCount > 0 || inboxTasks.isNotEmpty()) add(WatchPage.Inbox)
            if (upcomingCount > 0 || upcomingTasks.isNotEmpty()) add(WatchPage.Upcoming)
            for (pv in pinnedViews) add(WatchPage.Custom(pv))
            add(WatchPage.Manage)
        }
    }
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { pages.size })

    LaunchedEffect(requestedTargetKey, pages) {
        val key = requestedTargetKey ?: return@LaunchedEffect
        val idx = pages.indexOfFirst { it.targetKey == key }
        if (idx >= 0) pagerState.scrollToPage(idx)
        onTargetConsumed()
    }

    AppScaffold {
        HorizontalPagerScaffold(pagerState = pagerState) {
            HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { idx ->
                when (val page = pages.getOrElse(idx) { WatchPage.Today }) {
                    WatchPage.Today -> TaskListScreen(
                        listKey = todayKey,
                        title = stringResource(R.string.wear_today),
                        count = todayCount,
                        emptyMessage = stringResource(R.string.wear_empty),
                        snapshot = snapshot,
                        tasks = todayTasks,
                        accentTint = MaterialTheme.colorScheme.primary,
                        badgeContainer = MaterialTheme.colorScheme.primaryContainer,
                        badgeContent = MaterialTheme.colorScheme.onPrimaryContainer,
                        onAddTask = onAddTask,
                        onEditTask = onEditTask,
                        onRefresh = onRefresh,
                    )
                    WatchPage.Habits -> HabitsScreen(
                        habits = habits,
                        canCheck = snapshot?.canCheckHabits == true,
                        updatedAt = snapshot?.updatedAt,
                        onRefresh = onRefresh,
                    )
                    WatchPage.Inbox -> TaskListScreen(
                        listKey = inboxKey,
                        title = stringResource(R.string.wear_inbox),
                        count = inboxCount,
                        emptyMessage = stringResource(R.string.wear_inbox_empty),
                        snapshot = snapshot,
                        tasks = inboxTasks,
                        accentTint = MaterialTheme.colorScheme.secondary,
                        badgeContainer = MaterialTheme.colorScheme.secondaryContainer,
                        badgeContent = MaterialTheme.colorScheme.onSecondaryContainer,
                        onAddTask = onAddTask,
                        onEditTask = onEditTask,
                        onRefresh = onRefresh,
                    )
                    WatchPage.Upcoming -> TaskListScreen(
                        listKey = upcomingKey,
                        title = stringResource(R.string.wear_upcoming),
                        count = upcomingCount,
                        emptyMessage = stringResource(R.string.wear_upcoming_empty),
                        snapshot = snapshot,
                        tasks = upcomingTasks,
                        accentTint = MaterialTheme.colorScheme.tertiary,
                        badgeContainer = MaterialTheme.colorScheme.tertiaryContainer,
                        badgeContent = MaterialTheme.colorScheme.onTertiaryContainer,
                        onAddTask = onAddTask,
                        onEditTask = onEditTask,
                        onRefresh = onRefresh,
                    )
                    is WatchPage.Custom -> {
                        val baseRows = when (page.target.kind) {
                            WearSnapshot.ViewTarget.KIND_PROJECT -> snapshot?.projects?.firstOrNull { it.id == page.target.id }?.tasks.orEmpty()
                            WearSnapshot.ViewTarget.KIND_VIEW -> snapshot?.views?.firstOrNull { it.id == page.target.id }?.tasks.orEmpty()
                            else -> emptyList()
                        }
                        val baseCount = when (page.target.kind) {
                            WearSnapshot.ViewTarget.KIND_PROJECT -> snapshot?.projects?.firstOrNull { it.id == page.target.id }?.count ?: 0
                            WearSnapshot.ViewTarget.KIND_VIEW -> snapshot?.views?.firstOrNull { it.id == page.target.id }?.count ?: 0
                            else -> 0
                        }
                        val title = when (page.target.kind) {
                            WearSnapshot.ViewTarget.KIND_PROJECT -> snapshot?.projects?.firstOrNull { it.id == page.target.id }?.name
                            WearSnapshot.ViewTarget.KIND_VIEW -> snapshot?.views?.firstOrNull { it.id == page.target.id }?.name
                            else -> null
                        } ?: page.target.name.ifEmpty { stringResource(R.string.wear_views) }
                        val customKey = page.target.key
                        val customItems = snapshot?.displayTasks(baseRows, customKey, checkedTasks, dismissedTasks, reopenedTasks, pendingEdits).orEmpty()
                        val customCount = snapshot?.displayCount(baseCount, baseRows, customKey, checkedTasks, dismissedTasks, reopenedTasks) ?: 0
                        TaskListScreen(
                            listKey = customKey,
                            title = title,
                            count = customCount,
                            emptyMessage = stringResource(R.string.wear_empty),
                            snapshot = snapshot,
                            tasks = customItems,
                            accentTint = MaterialTheme.colorScheme.secondary,
                            badgeContainer = MaterialTheme.colorScheme.secondaryContainer,
                            badgeContent = MaterialTheme.colorScheme.onSecondaryContainer,
                            onAddTask = onAddTask,
                            onEditTask = onEditTask,
                            onRefresh = onRefresh,
                        )
                    }
                    WatchPage.Manage -> ViewsAndTilesScreen(
                        snapshot = snapshot,
                        pinnedViews = pinnedViews,
                        revision = revision,
                        onRefresh = onRefresh,
                    )
                }
            }
        }
    }
}

@Composable
private fun TaskListScreen(
    listKey: String,
    title: String,
    count: Int,
    emptyMessage: String,
    snapshot: WearSnapshot?,
    tasks: List<WearSnapshot.DisplayTask>,
    accentTint: Color,
    badgeContainer: Color,
    badgeContent: Color,
    onAddTask: () -> Unit,
    onEditTask: (WearSnapshot.TaskRow) -> Unit,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()

    ScreenScaffold(
        scrollState = listState,
        contentPadding = PaddingValues(top = 26.dp, bottom = 58.dp, start = 8.dp, end = 8.dp),
        edgeButton = {
            EdgeButton(
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onAddTask()
                },
                buttonSize = EdgeButtonSize.Small,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                ),
                modifier = Modifier.scrollable(
                    state = listState,
                    orientation = Orientation.Vertical,
                    reverseDirection = true,
                ),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PlusIcon(MaterialTheme.colorScheme.onPrimary, sizeDp = 14f)
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = stringResource(R.string.wear_add_task),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        },
    ) { contentPadding ->
        TransformingLazyColumn(
            state = listState,
            contentPadding = contentPadding,
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "header") {
                ListHeader(
                    modifier = Modifier
                        .fillMaxWidth()
                        .transformedHeight(this, spec),
                    transformation = SurfaceTransformation(spec),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        if (snapshot != null) {
                            Spacer(Modifier.width(7.dp))
                            Box(
                                Modifier
                                    .clip(CircleShape)
                                    .background(badgeContainer)
                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                            ) {
                                Text(
                                    text = count.toString(),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = badgeContent,
                                    maxLines = 1,
                                    softWrap = false,
                                )
                            }
                        }
                    }
                }
            }

            item(key = "quick-add") {
                Button(
                    onClick = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        onAddTask()
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .transformedHeight(this, spec),
                    transformation = SurfaceTransformation(spec),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        PlusIcon(MaterialTheme.colorScheme.onPrimary, sizeDp = 14f)
                        Spacer(Modifier.width(7.dp))
                        Text(
                            text = stringResource(R.string.wear_add_task),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }

            when {
                snapshot == null -> {
                    item(key = "no-phone") {
                        ExpressiveStatusCard(
                            message = stringResource(R.string.wear_open_phone),
                            accent = accentTint,
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                            transformation = SurfaceTransformation(spec),
                        )
                    }
                }
                snapshot.locked -> {
                    item(key = "locked") {
                        ExpressiveStatusCard(
                            message = stringResource(R.string.wear_locked),
                            accent = accentTint,
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                            transformation = SurfaceTransformation(spec),
                        )
                    }
                }
                tasks.isEmpty() -> {
                    item(key = "empty") {
                        ExpressiveStatusCard(
                            message = emptyMessage,
                            accent = accentTint,
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                            transformation = SurfaceTransformation(spec),
                        )
                    }
                }
                else -> {
                    itemsIndexed(tasks, key = { _, item -> item.task.id }) { index, item ->
                        ExpressiveTaskCard(
                            task = item.task,
                            checked = item.checked,
                            canComplete = snapshot.canComplete,
                            modifier = Modifier
                                .fillMaxWidth()
                                .transformedHeight(this, spec),
                            transformation = SurfaceTransformation(spec),
                            onToggleComplete = {
                                if (item.checked) {
                                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                    WatchMessenger.sendUncomplete(context, item.task.id)
                                } else {
                                    view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                                    WatchMessenger.sendCompleteInList(context, item.task, listKey, index)
                                }
                            },
                            onEdit = {
                                view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                                onEditTask(item.task)
                            },
                        )
                    }
                }
            }

            item(key = "refresh") {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp)
                        .transformedHeight(this, spec),
                ) {
                    FilledTonalButton(
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            onRefresh()
                        },
                        transformation = SurfaceTransformation(spec),
                    ) {
                        Text(
                            text = stringResource(R.string.wear_refresh),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    val updatedAt = snapshot?.updatedAt
                    if (updatedAt != null && updatedAt > 0L) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = stringResource(R.string.wear_updated, DateFormat.getTimeFormat(context).format(updatedAt)),
                            fontSize = 10.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HabitsScreen(
    habits: List<WearSnapshot.HabitRow>,
    canCheck: Boolean,
    updatedAt: Long?,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()
    val done = habits.count { it.checked }
    val progress = if (habits.isEmpty()) 0f else done.toFloat() / habits.size.toFloat()

    ScreenScaffold(
        scrollState = listState,
        contentPadding = PaddingValues(top = 26.dp, bottom = 58.dp, start = 8.dp, end = 8.dp),
        edgeButton = {
            EdgeButton(
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onRefresh()
                },
                buttonSize = EdgeButtonSize.Small,
                colors = ButtonDefaults.filledTonalButtonColors(),
                modifier = Modifier.scrollable(
                    state = listState,
                    orientation = Orientation.Vertical,
                    reverseDirection = true,
                ),
            ) {
                Text(
                    text = stringResource(R.string.wear_refresh),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        },
    ) { contentPadding ->
        TransformingLazyColumn(
            state = listState,
            contentPadding = contentPadding,
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "habits-header") {
                ListHeader(
                    modifier = Modifier
                        .fillMaxWidth()
                        .transformedHeight(this, spec),
                    transformation = SurfaceTransformation(spec),
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = stringResource(R.string.wear_habits),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(4.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.tertiaryContainer)
                                .padding(horizontal = 9.dp, vertical = 3.dp),
                        ) {
                            ProgressRing(
                                progress = progress,
                                track = MaterialTheme.colorScheme.surfaceContainerHigh,
                                active = MaterialTheme.colorScheme.tertiary,
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = "$done/${habits.size}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onTertiaryContainer,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }
                }
            }

            items(habits, key = { it.id }) { habit ->
                ExpressiveHabitCard(
                    habit = habit,
                    enabled = canCheck,
                    modifier = Modifier
                        .fillMaxWidth()
                        .transformedHeight(this, spec),
                    transformation = SurfaceTransformation(spec),
                    onToggle = {
                        view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                        WatchMessenger.sendHabitToggle(context, habit.id, !habit.checked)
                    },
                )
            }

            if (updatedAt != null && updatedAt > 0L) {
                item(key = "habits-updated") {
                    Text(
                        text = stringResource(R.string.wear_updated, DateFormat.getTimeFormat(context).format(updatedAt)),
                        fontSize = 10.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 4.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun ExpressiveTaskCard(
    task: WearSnapshot.TaskRow,
    checked: Boolean,
    canComplete: Boolean,
    modifier: Modifier,
    transformation: SurfaceTransformation,
    onToggleComplete: () -> Unit,
    onEdit: () -> Unit,
) {
    val circleColor = when (task.priority) {
        1 -> Priority1
        2 -> Priority2
        3 -> Priority3
        else -> Priority4
    }
    val container = when {
        checked -> MaterialTheme.colorScheme.surfaceContainerLow
        task.overdue -> MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.45f)
        else -> MaterialTheme.colorScheme.surfaceContainer
    }
    val checkAccent = MaterialTheme.colorScheme.primary
    val checkMarkColor = MaterialTheme.colorScheme.onPrimary
    val titleColor = if (checked) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface

    Card(
        onClick = onEdit,
        enabled = true,
        modifier = modifier,
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(
            containerColor = container,
            contentColor = titleColor,
        ),
        contentPadding = PaddingValues(start = 4.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
        transformation = transformation,
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 42.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .clickable(enabled = canComplete, onClick = onToggleComplete),
                ) {
                    Canvas(Modifier.size(22.dp)) {
                        val r = size.minDimension / 2f - 1.5.dp.toPx()
                        if (checked) {
                            drawCircle(color = checkAccent, radius = r)
                            val p = Path().apply {
                                moveTo(size.width * 0.28f, size.height * 0.52f)
                                lineTo(size.width * 0.44f, size.height * 0.68f)
                                lineTo(size.width * 0.74f, size.height * 0.34f)
                            }
                            drawPath(
                                p,
                                checkMarkColor,
                                style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
                            )
                        } else {
                            if (task.priority in 1..2) {
                                drawCircle(color = circleColor.copy(alpha = 0.22f), radius = r)
                            }
                            drawCircle(color = circleColor, radius = r, style = Stroke(width = 2.2.dp.toPx()))
                        }
                    }
                }
                Spacer(Modifier.width(4.dp))
                Column(
                    Modifier
                        .weight(1f)
                        .padding(vertical = 4.dp),
                ) {
                    Text(
                        text = task.title ?: stringResource(R.string.wear_untitled),
                        fontSize = 14.sp,
                        lineHeight = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = titleColor,
                        textDecoration = if (checked) TextDecoration.LineThrough else TextDecoration.None,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val meta = buildList {
                        if (task.overdue && !checked) add(task.date ?: stringResource(R.string.wear_overdue))
                        else if (!task.date.isNullOrEmpty()) add(task.date)
                        if (!task.time.isNullOrEmpty()) add(task.time)
                        if (!task.project.isNullOrEmpty()) add(task.project)
                    }
                    if (meta.isNotEmpty()) {
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = meta.joinToString(" · "),
                            fontSize = 11.sp,
                            fontWeight = if (task.overdue && !checked) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (task.overdue && !checked) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ExpressiveHabitCard(
    habit: WearSnapshot.HabitRow,
    enabled: Boolean,
    modifier: Modifier,
    transformation: SurfaceTransformation,
    onToggle: () -> Unit,
) {
    val active = habit.checked
    val bg = if (active) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.surfaceContainer
    val titleColor = if (active) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSurface
    val accent = MaterialTheme.colorScheme.tertiary
    val checkColor = MaterialTheme.colorScheme.onTertiary

    Card(
        onClick = onToggle,
        enabled = enabled,
        modifier = modifier,
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = bg, contentColor = titleColor),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
        transformation = transformation,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 2.dp),
        ) {
            Canvas(Modifier.size(24.dp)) {
                val r = size.minDimension / 2f - 1.5.dp.toPx()
                if (active) {
                    drawCircle(color = accent, radius = r)
                    val p = Path().apply {
                        moveTo(size.width * 0.28f, size.height * 0.52f)
                        lineTo(size.width * 0.44f, size.height * 0.68f)
                        lineTo(size.width * 0.74f, size.height * 0.34f)
                    }
                    drawPath(p, checkColor, style = Stroke(2.4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                } else {
                    drawCircle(color = accent, radius = r, style = Stroke(2.2.dp.toPx()))
                }
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = habit.title ?: stringResource(R.string.wear_habits),
                    fontSize = 14.sp,
                    lineHeight = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = titleColor,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = stringResource(R.string.wear_streak, habit.streak),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = accent,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun ExpressiveStatusCard(
    message: String,
    accent: Color,
    modifier: Modifier,
    transformation: SurfaceTransformation,
) {
    Card(
        onClick = {},
        enabled = false,
        modifier = modifier,
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
        ),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp),
        transformation = transformation,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(
                Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(accent),
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = message,
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun PlusIcon(tint: Color, sizeDp: Float) {
    Canvas(Modifier.size(sizeDp.dp)) {
        val w = 2.2.dp.toPx()
        drawLine(tint, Offset(size.width / 2f, 1.dp.toPx()), Offset(size.width / 2f, size.height - 1.dp.toPx()), w, StrokeCap.Round)
        drawLine(tint, Offset(1.dp.toPx(), size.height / 2f), Offset(size.width - 1.dp.toPx(), size.height / 2f), w, StrokeCap.Round)
    }
}

@Composable
private fun ProgressRing(progress: Float, track: Color, active: Color) {
    Canvas(Modifier.size(16.dp)) {
        val stroke = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round)
        val pad = 1.5.dp.toPx()
        val sz = Size(size.width - pad * 2, size.height - pad * 2)
        drawArc(track, 0f, 360f, false, Offset(pad, pad), sz, style = stroke)
        if (progress > 0f) {
            drawArc(active, -90f, 360f * progress.coerceIn(0f, 1f), false, Offset(pad, pad), sz, style = stroke)
        }
    }
}

private enum class ComposerSubmenu { NONE, DATE, PRIORITY, WORKSPACE, PROJECT, LABELS }

/**
 * Shared Expressive Task Composer for both Create (`editingTask == null`) and Edit (`editingTask != null`):
 * Main screen shows Title + compact rows for Date, Priority, Workspace, Project, and Labels plus
 * the curved Save EdgeButton so minimal scrolling is needed; each row opens a dedicated submenu.
 */
@Composable
private fun TaskComposerScreen(
    title: String,
    snapshot: WearSnapshot?,
    editingTask: WearSnapshot.TaskRow? = null,
    onEditTitle: () -> Unit,
    onCancel: () -> Unit,
    onCreate: (String, String?, String?) -> Unit,
    onSaveEdit: (WearSnapshot.TaskEdit) -> Unit,
) {
    val isEdit = editingTask != null
    val view = LocalView.current
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()

    val workspaces = remember(snapshot) { snapshot?.workspaces.orEmpty() }
    val allProjects = remember(snapshot) { snapshot?.projects.orEmpty() }
    val allLabels = remember(snapshot) { snapshot?.labels.orEmpty() }
    val defaultWsId = remember(snapshot) { snapshot?.defaultWorkspaceId() }

    val todayIso = remember(snapshot?.today) { WearSnapshot.resolveDateToken("today", snapshot?.today) }
    val tomorrowIso = remember(snapshot?.today) { WearSnapshot.resolveDateToken("tomorrow", snapshot?.today) }
    val nextWeekIso = remember(snapshot?.today) { WearSnapshot.resolveDateToken("next week", snapshot?.today) }

    val initialDueToken = remember(editingTask?.id, editingTask?.date, todayIso, tomorrowIso, nextWeekIso) {
        when (val d = editingTask?.date) {
            null -> null
            todayIso -> "today"
            tomorrowIso -> "tomorrow"
            nextWeekIso -> "next week"
            else -> d
        }
    }
    val initialProject = remember(editingTask?.id, editingTask?.projectId, editingTask?.project, allProjects) {
        if (editingTask == null) null
        else allProjects.firstOrNull { editingTask.projectId != null && it.id == editingTask.projectId }
            ?: allProjects.firstOrNull { editingTask.project != null && it.name == editingTask.project }
    }
    val initialWsId = remember(editingTask?.id, editingTask?.workspaceId, initialProject, defaultWsId) {
        editingTask?.workspaceId ?: initialProject?.workspaceId ?: defaultWsId
    }
    val initialLabelIds = remember(editingTask?.id, editingTask?.labels, allLabels) {
        if (editingTask == null || editingTask.labels.isEmpty()) emptySet()
        else editingTask.labels.mapNotNull { raw ->
            allLabels.firstOrNull { it.id == raw || it.name == raw }?.id
        }.toSet()
    }

    var submenu by remember(editingTask?.id) { mutableStateOf(ComposerSubmenu.NONE) }
    var dueToken by remember(editingTask?.id, initialDueToken) { mutableStateOf(initialDueToken) }
    var priority by remember(editingTask?.id) { mutableIntStateOf(editingTask?.priority ?: 4) }
    var workspaceId by remember(editingTask?.id, initialWsId) { mutableStateOf(initialWsId) }
    var projectId by remember(editingTask?.id, initialProject) { mutableStateOf(initialProject?.id ?: editingTask?.projectId) }
    var projectName by remember(editingTask?.id, initialProject) { mutableStateOf(initialProject?.name ?: editingTask?.project) }
    var selectedLabelIds by remember(editingTask?.id, initialLabelIds) { mutableStateOf(initialLabelIds) }

    val visibleProjects = remember(allProjects, workspaceId) {
        if (workspaceId == null) allProjects else allProjects.filter { it.workspaceId == null || it.workspaceId == workspaceId }
    }
    val visibleLabels = remember(allLabels, workspaceId) {
        if (workspaceId == null) allLabels else allLabels.filter { it.workspaceId == null || it.workspaceId == workspaceId }
    }
    val selectedLabelNames = remember(selectedLabelIds, allLabels) {
        allLabels.filter { it.id in selectedLabelIds }.map { it.name }
    }

    // Native Wear OS swipe-right / back navigation closes the active submenu or the composer.
    BackHandler(enabled = true) {
        if (submenu != ComposerSubmenu.NONE) {
            submenu = ComposerSubmenu.NONE
        } else {
            onCancel()
        }
    }

    val inboxLabel = stringResource(R.string.wear_inbox)
    val todayLabel = stringResource(R.string.wear_today)
    val tomorrowLabel = stringResource(R.string.wear_add_tomorrow)
    val nextWeekLabel = stringResource(R.string.wear_add_next_week)
    val noDateLabel = stringResource(R.string.wear_add_no_date)
    val noPrioLabel = stringResource(R.string.wear_add_no_priority)
    val noneLabel = stringResource(R.string.wear_add_none)

    fun dueDisplay(token: String?): String? = when (token) {
        null -> null
        "today" -> todayLabel
        "tomorrow" -> tomorrowLabel
        "next week" -> nextWeekLabel
        else -> token
    }

    fun prioColor(p: Int): Color = when (p) {
        1 -> Priority1
        2 -> Priority2
        3 -> Priority3
        else -> Priority4
    }

    fun prioLabel(p: Int): String = snapshot?.priorityLabel(p, noPrioLabel) ?: if (p == 4) noPrioLabel else "P$p"
    fun prioShort(p: Int): String = snapshot?.priorityShortLabel(p, noPrioLabel) ?: if (p == 4) noPrioLabel else "P$p"

    when (submenu) {
        ComposerSubmenu.DATE -> {
            val standardTokens = setOf(null, "today", "tomorrow", "next week")
            val customToken = dueToken?.takeIf { it !in standardTokens }
            val dateChoices = buildList {
                if (customToken != null) add(customToken to customToken)
                add(null to noDateLabel)
                add("today" to todayLabel)
                add("tomorrow" to tomorrowLabel)
                add("next week" to nextWeekLabel)
            }
            ComposerPickerSubmenu(
                header = stringResource(R.string.wear_add_date),
                onBack = { submenu = ComposerSubmenu.NONE },
            ) { subSpec ->
                items(dateChoices, key = { "date-${it.first ?: "none"}" }) { (token, label) ->
                    OptionChip(
                        label = label,
                        selected = dueToken == token,
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            dueToken = token
                            submenu = ComposerSubmenu.NONE
                        },
                    )
                }
            }
            return
        }

        ComposerSubmenu.PRIORITY -> {
            // Ordered from P1 down to P4, respecting custom account priority labels.
            val prios = listOf(1, 2, 3, 4)
            ComposerPickerSubmenu(
                header = stringResource(R.string.wear_add_priority),
                onBack = { submenu = ComposerSubmenu.NONE },
            ) { subSpec ->
                items(prios, key = { "prio-$it" }) { p ->
                    OptionChip(
                        label = prioLabel(p),
                        selected = priority == p,
                        dotColor = prioColor(p),
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            priority = p
                            submenu = ComposerSubmenu.NONE
                        },
                    )
                }
            }
            return
        }

        ComposerSubmenu.WORKSPACE -> {
            ComposerPickerSubmenu(
                header = stringResource(R.string.wear_add_workspace),
                onBack = { submenu = ComposerSubmenu.NONE },
            ) { subSpec ->
                items(workspaces, key = { "ws-${it.id}" }) { ws ->
                    OptionChip(
                        label = ws.name,
                        selected = workspaceId == ws.id,
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            workspaceId = ws.id
                            val projStillValid = projectName != null && allProjects.any {
                                (it.id == projectId || it.name == projectName) &&
                                    (it.workspaceId == null || it.workspaceId == ws.id)
                            }
                            if (!projStillValid) {
                                projectId = null
                                projectName = null
                            }
                            selectedLabelIds = selectedLabelIds.filter { selId ->
                                allLabels.any { it.id == selId && (it.workspaceId == null || it.workspaceId == ws.id) }
                            }.toSet()
                            submenu = ComposerSubmenu.NONE
                        },
                    )
                }
            }
            return
        }

        ComposerSubmenu.PROJECT -> {
            ComposerPickerSubmenu(
                header = stringResource(R.string.wear_add_project),
                onBack = { submenu = ComposerSubmenu.NONE },
            ) { subSpec ->
                item(key = "proj-inbox") {
                    OptionChip(
                        label = inboxLabel,
                        selected = projectId == null && projectName == null,
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            projectId = null
                            projectName = null
                            submenu = ComposerSubmenu.NONE
                        },
                    )
                }
                items(visibleProjects, key = { "proj-${it.id}" }) { proj ->
                    OptionChip(
                        label = "# ${proj.name}",
                        selected = (projectId != null && projectId == proj.id) || (projectId == null && projectName == proj.name),
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            projectId = proj.id
                            projectName = proj.name
                            if (proj.workspaceId != null) workspaceId = proj.workspaceId
                            submenu = ComposerSubmenu.NONE
                        },
                    )
                }
            }
            return
        }

        ComposerSubmenu.LABELS -> {
            ComposerPickerSubmenu(
                header = stringResource(R.string.wear_add_labels),
                doneLabel = stringResource(R.string.wear_done),
                onBack = { submenu = ComposerSubmenu.NONE },
            ) { subSpec ->
                items(visibleLabels, key = { "lbl-${it.id}" }) { lbl ->
                    val active = lbl.id in selectedLabelIds
                    OptionChip(
                        label = (if (active) "✓ @" else "@") + lbl.name,
                        selected = active,
                        transformation = SurfaceTransformation(subSpec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, subSpec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            selectedLabelIds = if (active) selectedLabelIds - lbl.id else selectedLabelIds + lbl.id
                        },
                    )
                }
            }
            return
        }

        ComposerSubmenu.NONE -> Unit
    }

    val dueText = dueDisplay(dueToken)
    val isDefaultInbox = !isEdit && dueToken == null && priority == 4 && projectName == null && selectedLabelIds.isEmpty()
    val summary = remember(dueText, priority, projectName, selectedLabelNames, inboxLabel, snapshot) {
        buildList {
            if (projectName != null) add("#$projectName") else add(inboxLabel)
            if (dueText != null) add(dueText)
            if (priority in 1..3) add(prioShort(priority))
            if (selectedLabelNames.isNotEmpty()) add(selectedLabelNames.joinToString(" ") { "@$it" })
        }.joinToString(" · ")
    }

    AppScaffold {
        ScreenScaffold(
            scrollState = listState,
            contentPadding = PaddingValues(top = 24.dp, bottom = 58.dp, start = 10.dp, end = 10.dp),
            edgeButton = {
                EdgeButton(
                    onClick = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        if (title.isBlank()) {
                            onEditTitle()
                        } else if (editingTask != null) {
                            val resolvedDate = WearSnapshot.resolveDateToken(dueToken, snapshot?.today)
                            onSaveEdit(
                                WearSnapshot.TaskEdit(
                                    taskId = editingTask.id,
                                    title = title.trim(),
                                    dueDate = resolvedDate,
                                    dueTime = if (resolvedDate != null) editingTask.time else null,
                                    priority = priority,
                                    projectId = projectId,
                                    projectName = projectName,
                                    workspaceId = if (projectId == null) workspaceId else null,
                                    labelIds = selectedLabelIds.toList(),
                                    changedFields = buildSet {
                                        if (title.trim() != editingTask.title) add("title")
                                        if (priority != editingTask.priority) add("priority")
                                        if (dueToken != initialDueToken) add("due")
                                        if (projectId != (initialProject?.id ?: editingTask.projectId) || workspaceId != initialWsId) {
                                            add("project_id")
                                            add("workspace_id")
                                        }
                                        if (selectedLabelIds != initialLabelIds) add("labels")
                                    },
                                ),
                            )
                        } else {
                            val line = WearSnapshot.composeQuickAddText(
                                title = title,
                                dueToken = dueToken,
                                priority = priority,
                                projectName = if (snapshot?.canChooseAddDestination == true) null else projectName,
                                labels = selectedLabelNames,
                            )
                            if (line.isNotEmpty()) {
                                if (snapshot?.canChooseAddDestination == true) onCreate(line, workspaceId, projectId)
                                else onCreate(line, null, null)
                            }
                        }
                    },
                    buttonSize = EdgeButtonSize.Small,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.scrollable(
                        state = listState,
                        orientation = Orientation.Vertical,
                        reverseDirection = true,
                    ),
                ) {
                    Text(
                        text = when {
                            isEdit -> stringResource(R.string.wear_save)
                            isDefaultInbox -> stringResource(R.string.wear_add_to_inbox)
                            else -> stringResource(R.string.wear_add_save)
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                    )
                }
            },
        ) { contentPadding ->
            TransformingLazyColumn(
                state = listState,
                contentPadding = contentPadding,
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(key = "composer-header") {
                    ListHeader(
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.transformedHeight(this, spec),
                    ) {
                        Text(
                            text = if (isEdit) stringResource(R.string.wear_edit_task) else "+ " + stringResource(R.string.wear_add_task),
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground,
                        )
                    }
                }

                // Speak / Type title card (always first, above the fold)
                item(key = "composer-title") {
                    Card(
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            onEditTitle()
                        },
                        shape = RoundedCornerShape(22.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (title.isBlank()) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
                            contentColor = if (title.isBlank()) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
                        ),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier
                            .fillMaxWidth()
                            .transformedHeight(this, spec),
                    ) {
                        Column(Modifier.fillMaxWidth()) {
                            Text(
                                text = title.ifBlank { stringResource(R.string.wear_add_title_hint) },
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 3,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = summary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (title.isBlank()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                // Compact submenu rows (minimal scrolling!)
                item(key = "row-date") {
                    SubmenuTriggerRow(
                        label = stringResource(R.string.wear_add_date),
                        value = dueText ?: noDateLabel,
                        active = dueToken != null,
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                        onClick = { submenu = ComposerSubmenu.DATE },
                    )
                }

                item(key = "row-prio") {
                    SubmenuTriggerRow(
                        label = stringResource(R.string.wear_add_priority),
                        value = prioLabel(priority),
                        active = priority in 1..3,
                        dotColor = prioColor(priority),
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                        onClick = { submenu = ComposerSubmenu.PRIORITY },
                    )
                }

                if (workspaces.size > 1 && (editingTask != null || snapshot?.canChooseAddDestination == true)) {
                    item(key = "row-ws") {
                        val wsName = workspaces.firstOrNull { it.id == workspaceId }?.name ?: workspaces.first().name
                        SubmenuTriggerRow(
                            label = stringResource(R.string.wear_add_workspace),
                            value = wsName,
                            active = workspaceId != null && workspaceId != defaultWsId,
                            transformation = SurfaceTransformation(spec),
                            modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                            onClick = { submenu = ComposerSubmenu.WORKSPACE },
                        )
                    }
                }

                if (visibleProjects.isNotEmpty()) {
                    item(key = "row-proj") {
                        SubmenuTriggerRow(
                            label = stringResource(R.string.wear_add_project),
                            value = projectName?.let { "# $it" } ?: inboxLabel,
                            active = projectName != null,
                            transformation = SurfaceTransformation(spec),
                            modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                            onClick = { submenu = ComposerSubmenu.PROJECT },
                        )
                    }
                }

                if (visibleLabels.isNotEmpty()) {
                    item(key = "row-labels") {
                        val lblText = if (selectedLabelNames.isEmpty()) noneLabel else selectedLabelNames.joinToString(", ") { "@$it" }
                        SubmenuTriggerRow(
                            label = stringResource(R.string.wear_add_labels),
                            value = lblText,
                            active = selectedLabelNames.isNotEmpty(),
                            transformation = SurfaceTransformation(spec),
                            modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                            onClick = { submenu = ComposerSubmenu.LABELS },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SubmenuTriggerRow(
    label: String,
    value: String,
    active: Boolean,
    dotColor: Color? = null,
    transformation: SurfaceTransformation,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val view = LocalView.current
    Card(
        onClick = {
            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
            onClick()
        },
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (active) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceContainer,
            contentColor = if (active) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurface,
        ),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
        transformation = transformation,
        modifier = modifier,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (dotColor != null) {
                Box(Modifier.size(9.dp).clip(CircleShape).background(dotColor))
                Spacer(Modifier.width(8.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(
                    text = label,
                    fontSize = 10.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                )
                Text(
                    text = value,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.width(6.dp))
            Text(
                text = "›",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ComposerPickerSubmenu(
    header: String,
    doneLabel: String? = null,
    onBack: () -> Unit,
    content: androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope.(androidx.wear.compose.material3.lazy.TransformationSpec) -> Unit,
) {
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()
    AppScaffold {
        ScreenScaffold(
            scrollState = listState,
            contentPadding = PaddingValues(
                top = 24.dp,
                bottom = if (doneLabel != null) 58.dp else 28.dp,
                start = 10.dp,
                end = 10.dp,
            ),
            edgeButton = {
                if (doneLabel != null) {
                    EdgeButton(
                        onClick = onBack,
                        buttonSize = EdgeButtonSize.Small,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                        modifier = Modifier.scrollable(
                            state = listState,
                            orientation = Orientation.Vertical,
                            reverseDirection = true,
                        ),
                    ) {
                        Text(
                            text = doneLabel,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            },
        ) { contentPadding ->
            TransformingLazyColumn(
                state = listState,
                contentPadding = contentPadding,
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(key = "sub-header") {
                    ListHeader(
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.transformedHeight(this, spec),
                    ) {
                        Text(
                            text = header,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                content(spec)
            }
        }
    }
}

@Composable
private fun SectionLabel(text: String, transformation: SurfaceTransformation, modifier: Modifier) {
    ListHeader(transformation = transformation, modifier = modifier) {
        Text(
            text = text,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

@Composable
private fun OptionChip(
    label: String,
    selected: Boolean,
    dotColor: Color? = null,
    transformation: SurfaceTransformation,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    if (selected) {
        Button(
            onClick = onClick,
            colors = ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
            ),
            transformation = transformation,
            modifier = modifier,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (dotColor != null) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(dotColor))
                    Spacer(Modifier.width(8.dp))
                }
                Text(text = label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    } else {
        FilledTonalButton(
            onClick = onClick,
            transformation = transformation,
            modifier = modifier,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (dotColor != null) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(dotColor))
                    Spacer(Modifier.width(8.dp))
                }
                Text(text = label, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/**
 * Views & Tiles manager page at the end of the watch app's pager:
 * pin/unpin Custom Views & Projects into the watch app, and choose which views appear on
 * Custom View Tile 1 and Custom View Tile 2.
 */
@Composable
private fun ViewsAndTilesScreen(
    snapshot: WearSnapshot?,
    pinnedViews: List<WearSnapshot.ViewTarget>,
    revision: Int,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val listState = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()

    val customTargets = remember(snapshot) { snapshot?.customTargets().orEmpty() }
    val pinnedKeys = remember(pinnedViews) { pinnedViews.map { it.key }.toSet() }
    val allTileChoices = remember(snapshot) {
        buildList {
            add(WearSnapshot.ViewTarget.TODAY)
            add(WearSnapshot.ViewTarget.INBOX)
            add(WearSnapshot.ViewTarget.UPCOMING)
            add(WearSnapshot.ViewTarget.HABITS)
            addAll(snapshot?.customTargets().orEmpty())
        }
    }
    val tile1 = remember(revision, snapshot) { WearStore.tileTarget(context, 1) }
    val tile2 = remember(revision, snapshot) { WearStore.tileTarget(context, 2) }

    val todayLabel = stringResource(R.string.wear_today)
    val inboxLabel = stringResource(R.string.wear_inbox)
    val upcomingLabel = stringResource(R.string.wear_upcoming)
    val habitsLabel = stringResource(R.string.wear_habits)
    fun labelOf(t: WearSnapshot.ViewTarget): String = when (t.kind) {
        WearSnapshot.ViewTarget.KIND_TODAY -> todayLabel
        WearSnapshot.ViewTarget.KIND_INBOX -> inboxLabel
        WearSnapshot.ViewTarget.KIND_UPCOMING -> upcomingLabel
        WearSnapshot.ViewTarget.KIND_HABITS -> habitsLabel
        WearSnapshot.ViewTarget.KIND_VIEW -> "★ ${t.name}"
        else -> "# ${t.name}"
    }

    ScreenScaffold(
        scrollState = listState,
        contentPadding = PaddingValues(top = 26.dp, bottom = 58.dp, start = 10.dp, end = 10.dp),
        edgeButton = {
            EdgeButton(
                onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onRefresh()
                },
                buttonSize = EdgeButtonSize.Small,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                ),
                modifier = Modifier.scrollable(
                    state = listState,
                    orientation = Orientation.Vertical,
                    reverseDirection = true,
                ),
            ) {
                Text(text = stringResource(R.string.wear_refresh), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        },
    ) { contentPadding ->
        TransformingLazyColumn(
            state = listState,
            contentPadding = contentPadding,
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "manage-header") {
                ListHeader(
                    transformation = SurfaceTransformation(spec),
                    modifier = Modifier.transformedHeight(this, spec),
                ) {
                    Text(
                        text = stringResource(R.string.wear_views_tiles),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }

            item(key = "tile-slot-1") {
                val curIdx = allTileChoices.indexOfFirst { it.key == tile1.key }.coerceAtLeast(0)
                FilledTonalButton(
                    onClick = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        val next = allTileChoices[(curIdx + 1) % allTileChoices.size]
                        WearStore.setTileTarget(context, 1, next)
                    },
                    transformation = SurfaceTransformation(spec),
                    modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                ) {
                    Column(Modifier.fillMaxWidth()) {
                        Text(text = stringResource(R.string.wear_tile_slot_1), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(text = labelOf(tile1), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }

            item(key = "tile-slot-2") {
                val curIdx = allTileChoices.indexOfFirst { it.key == tile2.key }.coerceAtLeast(0)
                FilledTonalButton(
                    onClick = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        val next = allTileChoices[(curIdx + 1) % allTileChoices.size]
                        WearStore.setTileTarget(context, 2, next)
                    },
                    transformation = SurfaceTransformation(spec),
                    modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                ) {
                    Column(Modifier.fillMaxWidth()) {
                        Text(text = stringResource(R.string.wear_tile_slot_2), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(text = labelOf(tile2), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }

            item(key = "pin-section") {
                SectionLabel(stringResource(R.string.wear_pin_views), SurfaceTransformation(spec), Modifier.transformedHeight(this, spec))
            }

            if (customTargets.isEmpty()) {
                item(key = "pin-empty") {
                    ExpressiveStatusCard(
                        message = stringResource(R.string.wear_no_custom_views),
                        accent = MaterialTheme.colorScheme.secondary,
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                    )
                }
            } else {
                items(customTargets, key = { "pin-${it.key}" }) { target ->
                    val pinned = target.key in pinnedKeys
                    OptionChip(
                        label = (if (pinned) "✓ " else "") + labelOf(target),
                        selected = pinned,
                        transformation = SurfaceTransformation(spec),
                        modifier = Modifier.fillMaxWidth().transformedHeight(this, spec),
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                            WearStore.togglePinnedView(context, target)
                        },
                    )
                }
            }
        }
    }
}
