package com.stepparty.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.MusicOff
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stepparty.app.BuildConfig
import com.stepparty.app.data.CoopGoalEngine
import com.stepparty.app.data.KickVoteEngine
import com.stepparty.app.data.KickVoteSummary
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.data.RoomPlayer
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.ui.components.CyclingSpeechBubble
import com.stepparty.app.ui.components.PostcardMiniThumbnail
import com.stepparty.app.ui.components.PostcardViewerDialog
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LanguageToggleChip
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MintSecondary
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
import com.stepparty.app.ui.theme.SunnyGold
import com.stepparty.app.ui.theme.TrackBg
import kotlinx.coroutines.delay
import java.text.NumberFormat
import java.util.Locale

@Composable
fun PlayScreen(
    profile: LocalProfile,
    roomCurrent: RoomCurrentResponse?,
    stepSourceStatus: StepSourceStatus,
    isSyncing: Boolean,
    infoMessage: String? = null,
    errorMessage: String?,
    onSync: () -> Unit,
    onRequestHealthConnect: () -> Unit,
    onToggleLanguage: () -> Unit,
    bgmEnabled: Boolean = true,
    onToggleBgm: () -> Unit = {},
    cheeredTodayIds: Set<String> = emptySet(),
    onCheerFriend: (userId: String, displayName: String) -> Unit = { _, _ -> },
    coopClaimedThisWeek: Boolean = false,
    kickVotesByTarget: Map<String, KickVoteSummary> = emptyMap(),
    onVoteKick: (userId: String, displayName: String) -> Unit = { _, _ -> },
) {
    val s = LocalStrings.current
    val numFmt = remember { NumberFormat.getNumberInstance(Locale.US) }
    var viewingShowoff by remember { mutableStateOf<Postcard?>(null) }
    var confirmKickTarget by remember { mutableStateOf<RoomPlayer?>(null) }

    if (confirmKickTarget != null) {
        val target = confirmKickTarget!!
        val summary = kickVotesByTarget[target.userId]
        val curCount = summary?.voteCount ?: 0
        val alreadyVoted = summary?.votedByMe == true
        AlertDialog(
            onDismissRequest = { confirmKickTarget = null },
            title = {
                Text(
                    text = if (alreadyVoted) s.kickWithdrawTitle(target.displayName) else s.kickConfirmTitle(target.displayName),
                    fontWeight = FontWeight.ExtraBold,
                )
            },
            text = {
                Text(
                    text = if (alreadyVoted) {
                        s.kickWithdrawBody(target.displayName, curCount, KickVoteEngine.KICK_VOTE_THRESHOLD)
                    } else {
                        s.kickConfirmBody(target.displayName, curCount, KickVoteEngine.KICK_VOTE_THRESHOLD)
                    },
                    fontSize = 14.sp,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        confirmKickTarget = null
                        onVoteKick(target.userId, target.displayName)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (alreadyVoted) MutedBrown else MaterialTheme.colorScheme.error,
                    ),
                ) {
                    Text(
                        text = if (alreadyVoted) s.kickWithdrawBtn else s.kickConfirmBtn,
                        fontWeight = FontWeight.Bold,
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmKickTarget = null }) {
                    Text(s.cancelBtn)
                }
            },
        )
    }

    if (viewingShowoff != null) {
        PostcardViewerDialog(
            postcard = viewingShowoff!!,
            canToggleShowoff = false,
            isPinnedShowoff = false,
            onToggleShowoff = {},
            onDismiss = { viewingShowoff = null },
        )
    }

    // Live countdown ticker to Sunday 00:00 TW reset
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000L)
            nowMs = System.currentTimeMillis()
        }
    }

    val resetCountdown = remember(roomCurrent?.nextResetEpochMs, nowMs, s.language) {
        val target = roomCurrent?.nextResetEpochMs ?: return@remember ""
        val diffSec = ((target - nowMs) / 1000L).coerceAtLeast(0L)
        val days = diffSec / 86400
        val hours = (diffSec % 86400) / 3600
        val mins = (diffSec % 3600) / 60
        if (days > 0) s.resetCountdownDays(days, hours) else s.resetCountdownHours(hours, mins)
    }

    val players = roomCurrent?.players.orEmpty()
    val maxSteps = remember(players) {
        val leader = players.maxOfOrNull { it.weeklySteps } ?: 0
        // Leave ~20% headroom on the right so the #1 runner's bar doesn't slam into the edge
        maxOf(10_000, (leader * 1.25f).toInt())
    }
    val maxRank = remember(players) {
        players.maxOfOrNull { it.rank } ?: 1
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground)
            .padding(horizontal = 14.dp),
    ) {
        Spacer(Modifier.height(10.dp))

        // Top App Brand Bar: PawParty + version pill on left; music, language & sync controls on right
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(CircleShape)
                    .background(
                        Brush.linearGradient(listOf(CoralPrimary, SunnyGold)),
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Text(text = "🐾", fontSize = 17.sp)
            }
            Spacer(Modifier.width(8.dp))
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = s.appTitle,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Spacer(Modifier.width(6.dp))
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(9.dp))
                        .background(SoftPeachSurface)
                        .border(1.dp, Color(0xFFFFD4BC), RoundedCornerShape(9.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = "v${BuildConfig.VERSION_NAME}",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CoralPrimary,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }
            Spacer(Modifier.width(6.dp))
            IconButton(
                onClick = onToggleBgm,
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .border(1.dp, Color(0xFFFFE0CE), CircleShape),
            ) {
                Icon(
                    imageVector = if (bgmEnabled) Icons.Default.MusicNote else Icons.Default.MusicOff,
                    contentDescription = if (bgmEnabled) "Mute Music" else "Play Music",
                    tint = if (bgmEnabled) CoralPrimary else MutedBrown,
                    modifier = Modifier.size(18.dp),
                )
            }
            Spacer(Modifier.width(4.dp))
            LanguageToggleChip(onToggle = onToggleLanguage)
            Spacer(Modifier.width(4.dp))
            IconButton(
                onClick = onSync,
                enabled = !isSyncing,
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .border(1.dp, Color(0xFFFFE0CE), CircleShape),
            ) {
                if (isSyncing) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                } else {
                    Icon(
                        Icons.Default.Refresh,
                        contentDescription = s.syncContentDesc,
                        tint = CoralPrimary,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Header card (warm sunrise gradient + soft border + pill info chips)
        Card(
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, Color(0xFFFFDEC9), RoundedCornerShape(24.dp)),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.linearGradient(
                            colors = listOf(
                                Color(0xFFFFEFE5),
                                Color(0xFFFFF8F2),
                                Color(0xFFF2FBF7),
                            ),
                        ),
                    )
                    .padding(horizontal = 15.dp, vertical = 13.dp),
            ) {
                // Room title row (full width now that controls sit in the top brand bar)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(text = "🏃", fontSize = 18.sp)
                    Spacer(Modifier.width(7.dp))
                    Text(
                        text = s.roomTitle(profile.roomId),
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = EspressoText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                }

                // Clean pill chips row: member count + week date range
                Spacer(Modifier.height(9.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White.copy(alpha = 0.9f))
                            .border(1.dp, Color(0xFFFFD8C2), RoundedCornerShape(10.dp))
                            .padding(horizontal = 8.dp, vertical = 3.dp),
                    ) {
                        Text(
                            text = "👥 ${s.memberCount(players.size)}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = CoralPrimary,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                    if (roomCurrent != null) {
                        Box(
                            modifier = Modifier
                                .weight(1f, fill = false)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.White.copy(alpha = 0.9f))
                                .border(1.dp, Color(0xFFEAE0D6), RoundedCornerShape(10.dp))
                                .padding(horizontal = 8.dp, vertical = 3.dp),
                        ) {
                            Text(
                                text = "📅 ${s.thisWeekRange(roomCurrent.weekStart, roomCurrent.weekEnd)}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = MutedBrown,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                if (roomCurrent != null && resetCountdown.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFFFE7D9).copy(alpha = 0.75f))
                            .padding(horizontal = 9.dp, vertical = 3.dp),
                    ) {
                        Text(
                            text = "⏳ ${s.resetPrefix(resetCountdown)}",
                            fontSize = 11.sp,
                            color = CoralPrimary,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                if (stepSourceStatus == StepSourceStatus.HEALTH_CONNECT_NEEDS_PERMISSION) {
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = onRequestHealthConnect,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(s.authorizeHealthConnectBtn, fontWeight = FontWeight.Bold)
                    }
                } else {
                    Spacer(Modifier.height(6.dp))
                    val sourceLabel = when (stepSourceStatus) {
                        StepSourceStatus.HEALTH_CONNECT_READY -> s.sourceHealthConnectReady
                        StepSourceStatus.HARDWARE_SENSOR_FALLBACK -> s.sourceHardwareSensor
                        else -> s.sourceUnavailable
                    }
                    AssistChip(
                        onClick = onSync,
                        label = { Text(sourceLabel, fontSize = 11.sp) },
                    )
                }

                if (!infoMessage.isNullOrBlank()) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = infoMessage,
                        color = Color(0xFF1F8A68),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }

                if (!errorMessage.isNullOrBlank()) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = errorMessage,
                        color = MaterialTheme.colorScheme.error,
                        fontSize = 12.sp,
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Shared Weekly Room Co-op Goal Card
        if (roomCurrent != null && players.isNotEmpty()) {
            val coopTotal = remember(players) { CoopGoalEngine.totalRawSteps(players) }
            val coopTarget = remember(players.size) { CoopGoalEngine.targetStepsForRoom(players.size) }
            val coopProgress = remember(players) { CoopGoalEngine.progressFraction(players) }
            val coopReached = coopTotal >= coopTarget
            val coopPct = (coopProgress * 100f).toInt().coerceIn(0, 100)
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(
                        1.dp,
                        if (coopReached || coopClaimedThisWeek) MintSecondary else Color(0xFFFFE0CE),
                        RoundedCornerShape(18.dp),
                    ),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.horizontalGradient(
                                if (coopReached || coopClaimedThisWeek) {
                                    listOf(Color(0xFFEDF9F4), Color(0xFFFFFDF8))
                                } else {
                                    listOf(Color(0xFFFFF8F2), Color(0xFFFFFBF7))
                                },
                            ),
                        )
                        .padding(horizontal = 13.dp, vertical = 10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = s.coopGoalTitle,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = EspressoText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        Spacer(Modifier.width(6.dp))
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(
                                    if (coopClaimedThisWeek || coopReached) MintSecondary.copy(alpha = 0.22f)
                                    else SoftPeachSurface,
                                )
                                .padding(horizontal = 7.dp, vertical = 2.dp),
                        ) {
                            Text(
                                text = when {
                                    coopClaimedThisWeek -> s.coopGoalClaimedChip
                                    coopReached -> s.coopGoalReachedChip
                                    else -> s.coopGoalRewardChip
                                },
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (coopClaimedThisWeek || coopReached) Color(0xFF157A5C) else CoralPrimary,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { coopProgress },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(5.dp)),
                        color = if (coopReached || coopClaimedThisWeek) MintSecondary else SunnyGold,
                        trackColor = Color(0xFFF0E6DD),
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = s.coopGoalProgressText(numFmt.format(coopTotal), numFmt.format(coopTarget), coopPct),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedBrown,
                    )
                }
            }
            Spacer(Modifier.height(10.dp))
        }

        if (players.isEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (isSyncing) s.loadingRoomData else s.emptyRoomData,
                    color = MutedBrown,
                )
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                itemsIndexed(players, key = { _, p -> p.userId }) { index, player ->
                    PlayerRaceLaneCard(
                        player = player,
                        isSelf = player.userId == profile.userId,
                        isLastPlace = players.size > 1 && player.rank == maxRank && player.rank > 1,
                        maxSteps = maxSteps,
                        staggerIndex = index,
                        numFmt = numFmt,
                        cheeredToday = player.userId in cheeredTodayIds,
                        onCheer = { onCheerFriend(player.userId, player.displayName) },
                        kickVoteSummary = if (player.userId == profile.userId) null else kickVotesByTarget[player.userId],
                        onVoteKickClick = { confirmKickTarget = player },
                        onInspectShowoff = { viewingShowoff = it },
                    )
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}

@Composable
private fun PlayerRaceLaneCard(
    player: RoomPlayer,
    isSelf: Boolean,
    isLastPlace: Boolean,
    maxSteps: Int,
    staggerIndex: Int,
    numFmt: NumberFormat,
    cheeredToday: Boolean = false,
    onCheer: () -> Unit = {},
    kickVoteSummary: KickVoteSummary? = null,
    onVoteKickClick: () -> Unit = {},
    onInspectShowoff: (Postcard) -> Unit = {},
) {
    val s = LocalStrings.current
    val progress = (player.weeklySteps.toFloat() / maxSteps.toFloat()).coerceIn(0f, 1f)

    val rankBg = when (player.rank) {
        1 -> SunnyGold
        2 -> Color(0xFFB8C4D0)
        3 -> Color(0xFFD9956A)
        else -> Color(0xFFEAE0D6)
    }
    val rankLabel = when (player.rank) {
        1 -> "👑 #1"
        2 -> "🥈 #2"
        3 -> "🥉 #3"
        else -> "#${player.rank}"
    }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelf) Color(0xFFFFFBF7) else Color.White,
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = if (isSelf) 3.dp else 1.5.dp),
        modifier = Modifier
            .fillMaxWidth()
            .then(
                if (isSelf) Modifier.border(1.8.dp, CoralPrimary.copy(alpha = 0.65f), RoundedCornerShape(20.dp))
                else Modifier,
            ),
    ) {
        Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
            // Top row: Rank badge + Name + Cycling speech bubble + Steps
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(rankBg)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                ) {
                    Text(
                        text = rankLabel,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = EspressoText,
                    )
                }
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (isSelf) s.youSuffix(player.displayName) else player.displayName,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = EspressoText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(6.dp))
                Column(horizontalAlignment = Alignment.End) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Text(
                            text = numFmt.format(player.weeklySteps),
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp,
                            color = if (player.rank == 1) CoralPrimary else EspressoText,
                            maxLines = 1,
                            softWrap = false,
                        )
                        if (player.petBoostPercent != 0) {
                            val isPos = player.petBoostPercent > 0
                            val sign = if (isPos) "+" else ""
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isPos) MintSecondary.copy(alpha = 0.22f) else CoralPrimary.copy(alpha = 0.16f))
                                    .padding(horizontal = 6.dp, vertical = 1.dp),
                            ) {
                                Text(
                                    text = "$sign${player.petBoostPercent}%",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = if (isPos) Color(0xFF157A5C) else Color(0xFFC0452C),
                                    maxLines = 1,
                                    softWrap = false,
                                )
                            }
                        }
                    }
                    Text(
                        text = "👣 ${s.stepsCount(numFmt.format(player.rawWeeklySteps))}",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedBrown,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }

            Spacer(Modifier.height(6.dp))

            // Speech bubble row + once-per-day Cheer button for friends
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(modifier = Modifier.weight(1f)) {
                    CyclingSpeechBubble(
                        rank = player.rank,
                        totalPlayers = player.totalPlayers,
                        customMessages = player.customMessages,
                        staggerKey = staggerIndex + player.userId.hashCode(),
                        isLastPlace = isLastPlace,
                    )
                }
                if (!isSelf) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (cheeredToday) Color(0xFFEDF6F1) else SoftPeachSurface)
                                .border(
                                    1.dp,
                                    if (cheeredToday) MintSecondary else CoralPrimary.copy(alpha = 0.65f),
                                    RoundedCornerShape(12.dp),
                                )
                                .clickable(enabled = !cheeredToday, onClick = onCheer)
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                        ) {
                            Text(
                                text = if (cheeredToday) s.cheeredBadge else s.cheerBtn,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (cheeredToday) Color(0xFF157A5C) else CoralPrimary,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                        val voteCount = kickVoteSummary?.voteCount ?: 0
                        val votedByMe = kickVoteSummary?.votedByMe == true
                        val kickLabel = when {
                            votedByMe -> s.kickVotedCountBtn(voteCount, KickVoteEngine.KICK_VOTE_THRESHOLD)
                            voteCount > 0 -> s.kickVoteCountBtn(voteCount, KickVoteEngine.KICK_VOTE_THRESHOLD)
                            else -> s.kickVoteBtn
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(
                                    when {
                                        votedByMe -> Color(0xFFFDECEC)
                                        voteCount > 0 -> Color(0xFFFFF3E6)
                                        else -> Color(0xFFF5F1ED)
                                    },
                                )
                                .border(
                                    1.dp,
                                    when {
                                        votedByMe -> Color(0xFFD9534F)
                                        voteCount > 0 -> Color(0xFFE69A5C)
                                        else -> Color(0xFFE0D6CD)
                                    },
                                    RoundedCornerShape(12.dp),
                                )
                                .clickable(onClick = onVoteKickClick)
                                .padding(horizontal = 6.dp, vertical = 4.dp),
                        ) {
                            Text(
                                text = kickLabel,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = when {
                                    votedByMe -> Color(0xFFC0392B)
                                    voteCount > 0 -> Color(0xFFB55D1C)
                                    else -> MutedBrown
                                },
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            // Graphical Race Track with animated running sticker
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(68.dp),
                contentAlignment = Alignment.BottomStart,
            ) {
                val trackWidth = maxWidth
                val spriteSize = 58.dp
                val usableWidth = (trackWidth - spriteSize - 16.dp).coerceAtLeast(0.dp)
                val runnerOffsetX = usableWidth * progress

                // Pastel track bar
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(16.dp)
                        .align(Alignment.BottomCenter)
                        .clip(RoundedCornerShape(8.dp))
                        .background(TrackBg),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(fraction = progress.coerceAtLeast(0.04f))
                            .height(16.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(
                                Brush.horizontalGradient(
                                    colors = if (player.rank == 1) {
                                        listOf(SunnyGold, CoralPrimary)
                                    } else {
                                        listOf(MintSecondary.copy(alpha = 0.7f), MintSecondary)
                                    },
                                ),
                            ),
                    )
                }

                // Finish flag at right end
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(bottom = 18.dp, end = 2.dp)
                        .size(22.dp)
                        .clip(CircleShape)
                        .background(SoftPeachSurface),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Default.Flag,
                        contentDescription = null,
                        tint = CoralPrimary,
                        modifier = Modifier.size(14.dp),
                    )
                }

                // Animated running character positioned along progress
                RunningSticker(
                    avatarType = player.avatarType,
                    avatarId = player.avatarId,
                    avatarBase64 = player.avatarBase64,
                    avatarFrame1Url = player.avatarFrame1Url,
                    avatarFrame2Url = player.avatarFrame2Url,
                    size = spriteSize,
                    animate = true,
                    phaseOffsetMs = staggerIndex * 110,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .offset(x = runnerOffsetX, y = (-6).dp),
                )
            }

            // Up to 3 tappable mini Showoff Postcard thumbnails under the race track
            if (player.showoffPostcards.isNotEmpty()) {
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(text = "📌", fontSize = 11.sp)
                    player.showoffPostcards.take(3).forEach { pc ->
                        PostcardMiniThumbnail(
                            postcard = pc,
                            onClick = { onInspectShowoff(pc) },
                        )
                    }
                }
            }
        }
    }
}
