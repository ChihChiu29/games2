package com.stepparty.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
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
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.data.RoomPlayer
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.ui.components.CyclingSpeechBubble
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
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
    errorMessage: String?,
    onSync: () -> Unit,
    onRequestHealthConnect: () -> Unit,
) {
    val numFmt = remember { NumberFormat.getNumberInstance(Locale.US) }

    // Live countdown ticker to Sunday 00:00 TW reset
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000L)
            nowMs = System.currentTimeMillis()
        }
    }

    val resetCountdown = remember(roomCurrent?.nextResetEpochMs, nowMs) {
        val target = roomCurrent?.nextResetEpochMs ?: return@remember ""
        val diffSec = ((target - nowMs) / 1000L).coerceAtLeast(0L)
        val days = diffSec / 86400
        val hours = (diffSec % 86400) / 3600
        val mins = (diffSec % 3600) / 60
        if (days > 0) "${days}天 ${hours}小時後歸零" else "${hours}小時 ${mins}分後歸零"
    }

    val players = roomCurrent?.players.orEmpty()
    val maxSteps = remember(players) {
        maxOf(10_000, players.maxOfOrNull { it.weeklySteps } ?: 10_000)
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

        // Header card
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "房間 ${profile.roomId}",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.ExtraBold,
                                color = EspressoText,
                            )
                            Spacer(Modifier.width(8.dp))
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(SoftPeachSurface)
                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                            ) {
                                Text(
                                    text = "${players.size} 人",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CoralPrimary,
                                )
                            }
                        }
                        if (roomCurrent != null) {
                            Text(
                                text = "本週 ${roomCurrent.weekStart} ~ ${roomCurrent.weekEnd} (台灣時間)",
                                fontSize = 12.sp,
                                color = MutedBrown,
                            )
                            if (resetCountdown.isNotEmpty()) {
                                Text(
                                    text = "⏰ 週日 00:00 重置 · $resetCountdown",
                                    fontSize = 11.sp,
                                    color = CoralPrimary,
                                    fontWeight = FontWeight.Medium,
                                )
                            }
                        }
                    }

                    IconButton(onClick = onSync, enabled = !isSyncing) {
                        if (isSyncing) {
                            CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.5.dp)
                        } else {
                            Icon(
                                Icons.Default.Refresh,
                                contentDescription = "同步步數",
                                tint = CoralPrimary,
                            )
                        }
                    }
                }

                if (stepSourceStatus == StepSourceStatus.HEALTH_CONNECT_NEEDS_PERMISSION) {
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = onRequestHealthConnect,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text("授權 Health Connect 讀取每日步數", fontWeight = FontWeight.Bold)
                    }
                } else {
                    Spacer(Modifier.height(6.dp))
                    val sourceLabel = when (stepSourceStatus) {
                        StepSourceStatus.HEALTH_CONNECT_READY -> "Health Connect 已連線"
                        StepSourceStatus.HARDWARE_SENSOR_FALLBACK -> "使用手機計步感測器"
                        else -> "未偵測到計步來源"
                    }
                    AssistChip(
                        onClick = onSync,
                        label = { Text(sourceLabel, fontSize = 11.sp) },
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

        if (players.isEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (isSyncing) "正在讀取房間資料..." else "目前房間還沒有資料，點右上角重新整理",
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
) {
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
                    text = if (isSelf) "${player.displayName} (你)" else player.displayName,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = EspressoText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "${numFmt.format(player.weeklySteps)} 步",
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 15.sp,
                    color = if (player.rank == 1) CoralPrimary else EspressoText,
                )
            }

            Spacer(Modifier.height(6.dp))

            // Speech bubble row
            CyclingSpeechBubble(
                rank = player.rank,
                totalPlayers = player.totalPlayers,
                customMessages = player.customMessages,
                staggerKey = staggerIndex + player.userId.hashCode(),
                isLastPlace = isLastPlace,
            )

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
                    size = spriteSize,
                    animate = true,
                    phaseOffsetMs = staggerIndex * 110,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .offset(x = runnerOffsetX, y = (-6).dp),
                )
            }
        }
    }
}
