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
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Colors
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.Vignette
import androidx.wear.compose.material.VignettePosition

private val OledBlack = Color(0xFF000000)
private val CardSurface = Color(0xFF16191F)
private val CardBorder = Color(0xFF262B35)
private val TextPrimary = Color(0xFFF0F2F5)
private val TextMuted = Color(0xFF9AA3B2)
private val AccentBlue = Color(0xFF6A9BFF)
private val AccentSolid = Color(0xFF2F6FEB)
private val OverdueRed = Color(0xFFFF7A73)
private val Priority1 = Color(0xFFF87171)
private val Priority2 = Color(0xFFFB923C)
private val Priority3 = Color(0xFF60A5FA)
private val Priority4 = Color(0xFF7B8494)

/**
 * OpenTodo Wear OS companion app (wear-companion): OLED-first Compose UI with Today tasks,
 * one-tap optimistic completion, RemoteInput voice/keyboard Quick Add, and Habits check-in.
 */
class MainActivity : ComponentActivity() {
    private val voiceAdd = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val spoken = RemoteInput.getResultsFromIntent(result.data)?.getCharSequence(EXTRA_VOICE_TEXT)?.toString()?.trim()
        if (!spoken.isNullOrEmpty()) {
            WatchMessenger.sendAdd(this, spoken)
            Toast.makeText(this, R.string.wear_added, Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WatchMessenger.pullCachedSnapshot(this)
        if (intent?.getBooleanExtra(EXTRA_START_VOICE_ADD, false) == true) {
            launchVoiceAdd()
        }

        setContent {
            OpenTodoWearTheme {
                WearApp(
                    onAddTask = { launchVoiceAdd() },
                    onRefresh = {
                        WatchMessenger.requestRefresh(this)
                        Toast.makeText(this, R.string.wear_refreshing, Toast.LENGTH_SHORT).show()
                    },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra(EXTRA_START_VOICE_ADD, false)) {
            launchVoiceAdd()
        }
    }

    override fun onResume() {
        super.onResume()
        WatchMessenger.pullCachedSnapshot(this)
    }

    private fun launchVoiceAdd() {
        val remoteInput = RemoteInput.Builder(EXTRA_VOICE_TEXT)
            .setLabel(getString(R.string.wear_add_prompt))
            .build()
        val intent = Intent("android.support.wearable.input.action.REMOTE_INPUT").apply {
            putExtra("android.support.wearable.input.extra.TITLE", getString(R.string.wear_add_task))
            putExtra("android.support.wearable.input.extra.REMOTE_INPUTS", arrayOf(remoteInput))
        }
        try {
            voiceAdd.launch(intent)
        } catch (e: Exception) {
            // Fallback for older/non-standard Wear input providers: standard recognizer intent.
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

    private val speechAdd = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val spoken = result.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (!spoken.isNullOrEmpty()) {
            WatchMessenger.sendAdd(this, spoken)
            Toast.makeText(this, R.string.wear_added, Toast.LENGTH_SHORT).show()
        }
    }

    companion object {
        const val EXTRA_START_VOICE_ADD = "app.opentodo.wear.START_VOICE_ADD"
        private const val EXTRA_VOICE_TEXT = "voice_text"
    }
}

@Composable
private fun OpenTodoWearTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colors = Colors(
            primary = AccentBlue,
            primaryVariant = AccentSolid,
            secondary = AccentBlue,
            background = OledBlack,
            surface = CardSurface,
            error = OverdueRed,
            onPrimary = Color.Black,
            onBackground = TextPrimary,
            onSurface = TextPrimary,
            onSurfaceVariant = TextMuted,
        ),
        content = content,
    )
}

@Composable
private fun WearApp(
    onAddTask: () -> Unit,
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
    val pendingTasks = remember(revision) { WearStore.pendingTasks(context) }
    val pendingHabits = remember(revision) { WearStore.pendingHabits(context) }
    val tasks = remember(snapshot, pendingTasks) { snapshot?.visibleTasks(pendingTasks).orEmpty() }
    val habits = remember(snapshot, pendingHabits) { snapshot?.effectiveHabits(pendingHabits).orEmpty() }
    val openCount = remember(snapshot, pendingTasks) { snapshot?.visibleCount(pendingTasks) ?: 0 }

    val pageCount = if (habits.isNotEmpty()) 2 else 1
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { pageCount })

    Box(
        Modifier
            .fillMaxSize()
            .background(OledBlack),
    ) {
        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
            when (page) {
                0 -> TodayPage(
                    snapshot = snapshot,
                    tasks = tasks,
                    openCount = openCount,
                    onAddTask = onAddTask,
                    onRefresh = onRefresh,
                )
                else -> HabitsPage(
                    habits = habits,
                    canCheck = snapshot?.canCheckHabits == true,
                    onRefresh = onRefresh,
                )
            }
        }
        if (pageCount > 1) {
            Row(
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                for (i in 0 until pageCount) {
                    val active = pagerState.currentPage == i
                    Box(
                        Modifier
                            .size(if (active) 6.dp else 4.dp)
                            .clip(CircleShape)
                            .background(if (active) AccentBlue else Color(0xFF454C59)),
                    )
                }
            }
        }
    }
}

@Composable
private fun TodayPage(
    snapshot: WearSnapshot?,
    tasks: List<WearSnapshot.TaskRow>,
    openCount: Int,
    onAddTask: () -> Unit,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val listState = rememberScalingLazyListState()

    Scaffold(
        timeText = { TimeText() },
        vignette = { Vignette(vignettePosition = VignettePosition.TopAndBottom) },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) },
    ) {
        ScalingLazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = listState,
            contentPadding = PaddingValues(top = 28.dp, bottom = 36.dp, start = 10.dp, end = 10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            item(key = "header") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                    modifier = Modifier.padding(bottom = 2.dp),
                ) {
                    Text(
                        text = stringResource(R.string.wear_today),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextPrimary,
                    )
                    if (snapshot != null) {
                        Spacer(Modifier.width(6.dp))
                        Box(
                            Modifier
                                .clip(CircleShape)
                                .background(AccentSolid.copy(alpha = 0.28f))
                                .padding(horizontal = 7.dp, vertical = 1.dp),
                        ) {
                            Text(
                                text = openCount.toString(),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = AccentBlue,
                            )
                        }
                    }
                }
            }

            item(key = "add") {
                AddTaskPill(onClick = {
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onAddTask()
                })
            }

            when {
                snapshot == null -> {
                    item(key = "empty-phone") {
                        StatusCard(stringResource(R.string.wear_open_phone))
                    }
                }
                snapshot.locked -> {
                    item(key = "locked") {
                        StatusCard(stringResource(R.string.wear_locked))
                    }
                }
                tasks.isEmpty() -> {
                    item(key = "clear") {
                        StatusCard(stringResource(R.string.wear_empty))
                    }
                }
                else -> {
                    items(tasks, key = { it.id }) { task ->
                        TaskCard(
                            task = task,
                            canComplete = snapshot.canComplete,
                            onComplete = {
                                view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                                WatchMessenger.sendComplete(context, task.id, task.date)
                            },
                        )
                    }
                }
            }

            item(key = "footer") {
                RefreshFooter(
                    updatedAt = snapshot?.updatedAt,
                    onRefresh = {
                        view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                        onRefresh()
                    },
                )
            }
        }
    }
}

@Composable
private fun HabitsPage(
    habits: List<WearSnapshot.HabitRow>,
    canCheck: Boolean,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val listState = rememberScalingLazyListState()
    val done = habits.count { it.checked }

    Scaffold(
        timeText = { TimeText() },
        vignette = { Vignette(vignettePosition = VignettePosition.TopAndBottom) },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) },
    ) {
        ScalingLazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = listState,
            contentPadding = PaddingValues(top = 28.dp, bottom = 36.dp, start = 10.dp, end = 10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            item(key = "habits-header") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                    modifier = Modifier.padding(bottom = 2.dp),
                ) {
                    Text(
                        text = stringResource(R.string.wear_habits),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextPrimary,
                    )
                    Spacer(Modifier.width(6.dp))
                    Box(
                        Modifier
                            .clip(CircleShape)
                            .background(AccentSolid.copy(alpha = 0.28f))
                            .padding(horizontal = 7.dp, vertical = 1.dp),
                    ) {
                        Text(
                            text = "$done/${habits.size}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = AccentBlue,
                        )
                    }
                }
            }

            if (habits.isEmpty()) {
                item(key = "habits-empty") {
                    StatusCard(stringResource(R.string.wear_habits_empty))
                }
            } else {
                items(habits, key = { it.id }) { habit ->
                    HabitCard(
                        habit = habit,
                        enabled = canCheck,
                        onToggle = {
                            view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                            WatchMessenger.sendHabitToggle(context, habit.id, !habit.checked)
                        },
                    )
                }
            }

            item(key = "habits-refresh") {
                RefreshFooter(updatedAt = null, onRefresh = onRefresh)
            }
        }
    }
}

@Composable
private fun AddTaskPill(onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(CircleShape)
            .background(AccentSolid)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        Canvas(Modifier.size(14.dp)) {
            val s = Stroke(width = 2.2.dp.toPx(), cap = StrokeCap.Round)
            drawLine(Color.White, Offset(size.width / 2f, 1.dp.toPx()), Offset(size.width / 2f, size.height - 1.dp.toPx()), s.width, StrokeCap.Round)
            drawLine(Color.White, Offset(1.dp.toPx(), size.height / 2f), Offset(size.width - 1.dp.toPx(), size.height / 2f), s.width, StrokeCap.Round)
        }
        Spacer(Modifier.width(7.dp))
        Text(
            text = stringResource(R.string.wear_add_task),
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color.White,
        )
    }
}

@Composable
private fun TaskCard(
    task: WearSnapshot.TaskRow,
    canComplete: Boolean,
    onComplete: () -> Unit,
) {
    val circleColor = when (task.priority) {
        1 -> Priority1
        2 -> Priority2
        3 -> Priority3
        else -> Priority4
    }
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(CardSurface)
            .border(1.dp, CardBorder, shape)
            .clickable(enabled = canComplete, onClick = onComplete)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(20.dp)) {
            val r = size.minDimension / 2f - 1.5.dp.toPx()
            if (task.priority in 1..2) {
                drawCircle(color = circleColor.copy(alpha = 0.18f), radius = r)
            }
            drawCircle(color = circleColor, radius = r, style = Stroke(width = 2.dp.toPx()))
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = task.title ?: stringResource(R.string.wear_untitled),
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = TextPrimary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            val meta = buildList {
                if (task.overdue) add(task.date ?: stringResource(R.string.wear_overdue))
                if (!task.time.isNullOrEmpty()) add(task.time)
                if (!task.project.isNullOrEmpty()) add(task.project)
            }
            if (meta.isNotEmpty()) {
                Spacer(Modifier.height(1.dp))
                Text(
                    text = meta.joinToString(" · "),
                    fontSize = 11.sp,
                    color = if (task.overdue) OverdueRed else TextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun HabitCard(
    habit: WearSnapshot.HabitRow,
    enabled: Boolean,
    onToggle: () -> Unit,
) {
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(CardSurface)
            .border(1.dp, if (habit.checked) AccentBlue.copy(alpha = 0.45f) else CardBorder, shape)
            .clickable(enabled = enabled, onClick = onToggle)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(22.dp)) {
            val r = size.minDimension / 2f - 1.5.dp.toPx()
            if (habit.checked) {
                drawCircle(color = AccentBlue, radius = r)
                val check = Path().apply {
                    moveTo(size.width * 0.28f, size.height * 0.52f)
                    lineTo(size.width * 0.44f, size.height * 0.68f)
                    lineTo(size.width * 0.74f, size.height * 0.34f)
                }
                drawPath(check, Color.Black, style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            } else {
                drawCircle(color = AccentBlue, radius = r, style = Stroke(2.dp.toPx()))
            }
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = habit.title ?: stringResource(R.string.wear_habits),
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = TextPrimary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = stringResource(R.string.wear_streak, habit.streak),
                fontSize = 11.sp,
                color = AccentBlue,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun StatusCard(message: String) {
    val shape = RoundedCornerShape(18.dp)
    Box(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(CardSurface)
            .padding(horizontal = 14.dp, vertical = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = message,
            fontSize = 12.sp,
            color = TextMuted,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun RefreshFooter(updatedAt: Long?, onRefresh: () -> Unit) {
    val context = LocalContext.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.padding(top = 4.dp),
    ) {
        Box(
            Modifier
                .clip(CircleShape)
                .background(CardSurface)
                .border(1.dp, CardBorder, CircleShape)
                .clickable(onClick = onRefresh)
                .padding(horizontal = 14.dp, vertical = 7.dp),
        ) {
            Text(
                text = stringResource(R.string.wear_refresh),
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = TextMuted,
            )
        }
        if (updatedAt != null && updatedAt > 0L) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = stringResource(R.string.wear_updated, DateFormat.getTimeFormat(context).format(updatedAt)),
                fontSize = 10.sp,
                color = Color(0xFF6C7484),
            )
        }
    }
}
