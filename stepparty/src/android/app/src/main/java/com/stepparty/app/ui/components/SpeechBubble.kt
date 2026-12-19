package com.stepparty.app.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stepparty.app.ui.theme.AppStrings
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import kotlinx.coroutines.delay

object RankMessages {
    fun forRank(rank: Int, totalPlayers: Int, strings: AppStrings, isLastPlace: Boolean = false): List<String> {
        if (totalPlayers <= 1) return strings.rankSolo
        return when {
            rank == 1 -> strings.rankFirst
            isLastPlace || rank == totalPlayers -> strings.rankLast
            rank == 2 -> strings.rankSecond
            rank == 3 -> strings.rankThird
            else -> strings.rankMiddle
        }
    }
}

/**
 * Cycles smoothly between:
 * (a) rank-based messages (e.g., "I'm awesome! ✨" / "我真厲害！✨")
 * (b) the player's up to 5 custom messages.
 */
@Composable
fun CyclingSpeechBubble(
    rank: Int,
    totalPlayers: Int,
    customMessages: List<String>,
    staggerKey: Int,
    modifier: Modifier = Modifier,
    isLastPlace: Boolean = false,
) {
    val strings = LocalStrings.current
    val pool = remember(rank, totalPlayers, isLastPlace, customMessages, strings.language) {
        val rankPool = RankMessages.forRank(rank, totalPlayers, strings, isLastPlace)
        val userPool = customMessages.map { it.trim() }.filter { it.isNotEmpty() }.take(5)
        if (userPool.isEmpty()) {
            rankPool
        } else {
            // Interleave rank messages and custom messages so both appear naturally
            val combined = mutableListOf<String>()
            val maxLen = maxOf(rankPool.size, userPool.size)
            for (i in 0 until maxLen) {
                if (i < rankPool.size) combined.add(rankPool[i])
                if (i < userPool.size) combined.add(userPool[i])
            }
            combined
        }
    }

    var idx by remember(pool) { mutableIntStateOf(staggerKey.mod(pool.size.coerceAtLeast(1))) }

    LaunchedEffect(pool, staggerKey) {
        if (pool.size <= 1) return@LaunchedEffect
        delay(staggerKey.mod(4) * 900L + 1200L)
        while (true) {
            delay(4200L)
            idx = (idx + 1) % pool.size
        }
    }

    val currentText = pool.getOrElse(idx) { "" }
    val shape = RoundedCornerShape(
        topStart = 14.dp,
        topEnd = 14.dp,
        bottomEnd = 14.dp,
        bottomStart = 4.dp,
    )

    Box(
        modifier = modifier
            .clip(shape)
            .background(Color(0xFFFFFDF9))
            .border(1.2.dp, Color(0xFFE7D6C8), shape)
            .padding(horizontal = 10.dp, vertical = 5.dp),
    ) {
        AnimatedContent(
            targetState = currentText,
            transitionSpec = { fadeIn() togetherWith fadeOut() },
            label = "bubble_text",
        ) { msg ->
            Text(
                text = msg,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = EspressoText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
