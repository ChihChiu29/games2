package com.stepparty.app.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stepparty.app.data.DailyHistoryResponse
import com.stepparty.app.data.DailyStepEntry
import com.stepparty.app.data.HistoryWeek
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.RoomHistoryResponse
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MintSecondary
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
import com.stepparty.app.ui.theme.SunnyGold
import java.text.NumberFormat
import java.util.Locale

@Composable
fun HistoryScreen(
    profile: LocalProfile,
    roomHistory: RoomHistoryResponse?,
    dailyHistory: DailyHistoryResponse?,
    selectedDays: Int,
    isLoading: Boolean,
    errorMessage: String?,
    onLoadRoomHistory: () -> Unit,
    onSelectChartDays: (Int) -> Unit,
) {
    val s = LocalStrings.current
    var selectedTab by remember { mutableIntStateOf(0) }
    val numFmt = remember { NumberFormat.getNumberInstance(Locale.US) }

    LaunchedEffect(selectedTab) {
        if (selectedTab == 0) {
            onLoadRoomHistory()
        } else {
            onSelectChartDays(selectedDays)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground),
    ) {
        TabRow(
            selectedTabIndex = selectedTab,
            containerColor = Color.White,
            contentColor = CoralPrimary,
        ) {
            Tab(
                selected = selectedTab == 0,
                onClick = { selectedTab = 0 },
                text = { Text(s.tabRoomHistory, fontWeight = FontWeight.Bold) },
            )
            Tab(
                selected = selectedTab == 1,
                onClick = { selectedTab = 1 },
                text = { Text(s.tabMyDailySteps, fontWeight = FontWeight.Bold) },
            )
        }

        if (!errorMessage.isNullOrBlank()) {
            Text(
                text = errorMessage,
                color = MaterialTheme.colorScheme.error,
                fontSize = 12.sp,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
            )
        }

        if (isLoading && ((selectedTab == 0 && roomHistory == null) || (selectedTab == 1 && dailyHistory == null))) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            return
        }

        if (selectedTab == 0) {
            RoomWeeklyHistoryTab(
                weeks = roomHistory?.weeks.orEmpty(),
                selfUserId = profile.userId,
                numFmt = numFmt,
            )
        } else {
            PersonalDailyChartTab(
                dailyHistory = dailyHistory,
                selectedDays = selectedDays,
                numFmt = numFmt,
                onSelectDays = onSelectChartDays,
            )
        }
    }
}

@Composable
private fun RoomWeeklyHistoryTab(
    weeks: List<HistoryWeek>,
    selfUserId: String,
    numFmt: NumberFormat,
) {
    val s = LocalStrings.current
    if (weeks.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(s.emptyRoomHistory, color = MutedBrown)
        }
        return
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        items(weeks, key = { it.weekStart }) { week ->
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = "${week.weekStart} ~ ${week.weekEnd}",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 15.sp,
                        color = EspressoText,
                    )
                    Spacer(Modifier.height(8.dp))
                    week.rankings.forEachIndexed { idx, entry ->
                        if (idx > 0) {
                            HorizontalDivider(
                                modifier = Modifier.padding(vertical = 6.dp),
                                color = Color(0xFFF3EAE2),
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            val badgeColor = when (entry.rank) {
                                1 -> SunnyGold
                                2 -> Color(0xFFB8C4D0)
                                3 -> Color(0xFFD9956A)
                                else -> Color(0xFFEAE0D6)
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(badgeColor)
                                    .padding(horizontal = 8.dp, vertical = 3.dp),
                            ) {
                                Text(
                                    text = "#${entry.rank}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = EspressoText,
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            RunningSticker(
                                avatarType = entry.avatarType,
                                avatarId = entry.avatarId,
                                avatarBase64 = entry.avatarBase64,
                                avatarFrame1Url = entry.avatarFrame1Url,
                                avatarFrame2Url = entry.avatarFrame2Url,
                                size = 34.dp,
                                animate = false,
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (entry.userId == selfUserId) s.youSuffix(entry.displayName) else entry.displayName,
                                fontWeight = if (entry.userId == selfUserId) FontWeight.Bold else FontWeight.Medium,
                                color = EspressoText,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                text = s.stepsCount(numFmt.format(entry.weeklySteps)),
                                fontWeight = FontWeight.Bold,
                                color = if (entry.rank == 1) CoralPrimary else EspressoText,
                            )
                        }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(16.dp)) }
    }
}

@Composable
private fun PersonalDailyChartTab(
    dailyHistory: DailyHistoryResponse?,
    selectedDays: Int,
    numFmt: NumberFormat,
    onSelectDays: (Int) -> Unit,
) {
    val s = LocalStrings.current
    val ranges = s.rangeLabels

    var tappedEntry by remember(dailyHistory) { mutableStateOf<DailyStepEntry?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
    ) {
        Text(
            text = s.personalDailySubtitle,
            fontSize = 13.sp,
            color = MutedBrown,
        )
        Spacer(Modifier.height(8.dp))

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            ranges.forEach { (days, label) ->
                FilterChip(
                    selected = selectedDays == days,
                    onClick = { onSelectDays(days) },
                    label = { Text(label, fontSize = 12.sp) },
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        if (dailyHistory == null) {
            Text(s.noStepData, color = MutedBrown)
            return
        }

        // Summary stats row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            StatCard(
                title = s.statTotalSteps,
                value = numFmt.format(dailyHistory.totalSteps),
                modifier = Modifier.weight(1f),
            )
            StatCard(
                title = s.statDailyAvg,
                value = numFmt.format(dailyHistory.avgSteps),
                modifier = Modifier.weight(1f),
            )
            StatCard(
                title = s.statBestDay,
                value = numFmt.format(dailyHistory.maxSteps),
                modifier = Modifier.weight(1f),
            )
        }

        Spacer(Modifier.height(12.dp))

        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "${dailyHistory.startDate} ~ ${dailyHistory.endDate}",
                        fontSize = 12.sp,
                        color = MutedBrown,
                        fontWeight = FontWeight.Medium,
                    )
                    if (tappedEntry != null) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(SoftPeachSurface)
                                .padding(horizontal = 8.dp, vertical = 3.dp),
                        ) {
                            Text(
                                text = "${tappedEntry!!.date}: ${s.stepsCount(numFmt.format(tappedEntry!!.steps))}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = CoralPrimary,
                            )
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))

                DailyStepsCanvasChart(
                    entries = dailyHistory.entries,
                    selectedEntry = tappedEntry,
                    onSelectEntry = { tappedEntry = it },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(220.dp),
                )

                Spacer(Modifier.height(6.dp))
                Text(
                    text = s.tapChartHint,
                    fontSize = 11.sp,
                    color = MutedBrown,
                )
            }
        }
    }
}

@Composable
private fun StatCard(title: String, value: String, modifier: Modifier = Modifier) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(text = title, fontSize = 11.sp, color = MutedBrown)
            Spacer(Modifier.height(4.dp))
            Text(
                text = value,
                fontSize = 15.sp,
                fontWeight = FontWeight.ExtraBold,
                color = EspressoText,
            )
        }
    }
}

@Composable
private fun DailyStepsCanvasChart(
    entries: List<DailyStepEntry>,
    selectedEntry: DailyStepEntry?,
    onSelectEntry: (DailyStepEntry) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (entries.isEmpty()) return
    val maxVal = maxOf(1000, entries.maxOf { it.steps }).toFloat()
    val useBarMode = entries.size <= 35

    Canvas(
        modifier = modifier.pointerInput(entries) {
            detectTapGestures { pos ->
                if (entries.isNotEmpty() && size.width > 0) {
                    val idx = ((pos.x / size.width) * entries.size)
                        .toInt()
                        .coerceIn(0, entries.lastIndex)
                    onSelectEntry(entries[idx])
                }
            }
        },
    ) {
        val w = size.width
        val h = size.height
        val topPad = 12f
        val bottomPad = 12f
        val chartH = h - topPad - bottomPad

        // Subtle horizontal guide lines
        for (i in 0..3) {
            val y = topPad + chartH * (i / 3f)
            drawLine(
                color = Color(0xFFF0E6DD),
                start = Offset(0f, y),
                end = Offset(w, y),
                strokeWidth = 1.5f,
            )
        }

        if (useBarMode) {
            val slotW = w / entries.size.toFloat()
            val barW = (slotW * 0.65f).coerceAtLeast(3f)
            entries.forEachIndexed { idx, entry ->
                val ratio = (entry.steps / maxVal).coerceIn(0f, 1f)
                val barH = (chartH * ratio).coerceAtLeast(if (entry.steps > 0) 4f else 1.5f)
                val left = idx * slotW + (slotW - barW) / 2f
                val top = topPad + chartH - barH
                val isSelected = selectedEntry?.date == entry.date
                drawRoundRect(
                    color = if (isSelected) CoralPrimary else MintSecondary,
                    topLeft = Offset(left, top),
                    size = Size(barW, barH),
                    cornerRadius = CornerRadius(6f, 6f),
                )
            }
        } else {
            // Smooth time-series line + filled area for 90..730 days
            val stepX = if (entries.size > 1) w / (entries.size - 1).toFloat() else w
            val linePath = Path()
            val fillPath = Path()
            entries.forEachIndexed { idx, entry ->
                val x = idx * stepX
                val y = topPad + chartH * (1f - (entry.steps / maxVal).coerceIn(0f, 1f))
                if (idx == 0) {
                    linePath.moveTo(x, y)
                    fillPath.moveTo(x, topPad + chartH)
                    fillPath.lineTo(x, y)
                } else {
                    linePath.lineTo(x, y)
                    fillPath.lineTo(x, y)
                }
            }
            fillPath.lineTo(w, topPad + chartH)
            fillPath.close()

            drawPath(path = fillPath, color = MintSecondary.copy(alpha = 0.22f))
            drawPath(
                path = linePath,
                color = MintSecondary,
                style = Stroke(width = 3.5f, cap = StrokeCap.Round),
            )

            // Highlight selected day
            if (selectedEntry != null) {
                val idx = entries.indexOfFirst { it.date == selectedEntry.date }
                if (idx >= 0) {
                    val x = idx * stepX
                    val y = topPad + chartH * (1f - (selectedEntry.steps / maxVal).coerceIn(0f, 1f))
                    drawLine(
                        color = CoralPrimary.copy(alpha = 0.45f),
                        start = Offset(x, topPad),
                        end = Offset(x, topPad + chartH),
                        strokeWidth = 2.5f,
                    )
                    drawCircle(color = CoralPrimary, radius = 7f, center = Offset(x, y))
                }
            }
        }
    }
}
