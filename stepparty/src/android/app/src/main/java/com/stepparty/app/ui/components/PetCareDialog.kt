package com.stepparty.app.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.FoodItem
import com.stepparty.app.data.ForagedFoodDrop
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.PetHeartState
import com.stepparty.app.data.SkinRarity
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MintSecondary
import com.stepparty.app.ui.theme.MutedBrown
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt
import kotlin.random.Random

data class PetInspectTarget(
    val skinId: String,
    val displayName: String,
    val rarity: SkinRarity,
    val frame1Url: String?,
    val frame2Url: String?,
)

private data class FloatingHeartParticle(
    val id: Int,
    val emoji: String,
    val startX: Float,
)

@Composable
fun PetCareDialog(
    target: PetInspectTarget,
    heartState: PetHeartState,
    foodInventory: Map<String, Int>,
    isEquipped: Boolean,
    onPoke: () -> Unit,
    onFeedFood: (String) -> Unit,
    onEquip: () -> Unit,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    val scope = rememberCoroutineScope()
    val nowMs = System.currentTimeMillis()
    val currentHearts = heartState.effectiveHearts(nowMs)
    val boostPct = PetCareEngine.stepBoostPercent(currentHearts, target.rarity)

    val scaleX = remember { Animatable(1f) }
    val scaleY = remember { Animatable(1f) }
    val wiggle = remember { Animatable(0f) }

    var particleCounter by remember { mutableIntStateOf(0) }
    val particles = remember { mutableStateListOf<FloatingHeartParticle>() }
    var reactionText by remember { mutableStateOf<String?>(null) }
    var reactionTick by remember { mutableIntStateOf(0) }

    LaunchedEffect(reactionTick) {
        if (reactionTick > 0) {
            delay(1400L)
            reactionText = null
        }
    }

    val bgBrush = when (target.rarity) {
        SkinRarity.COMMON -> Brush.verticalGradient(listOf(Color(0xFFFFF8F2), Color.White))
        SkinRarity.RARE -> Brush.verticalGradient(listOf(Color(0xFFE6F3FF), Color.White))
        SkinRarity.EPIC -> Brush.verticalGradient(listOf(Color(0xFFF3E8FF), Color.White))
        SkinRarity.LEGEND -> Brush.verticalGradient(listOf(Color(0xFFFFF0B8), Color.White))
    }
    val accentColor = when (target.rarity) {
        SkinRarity.COMMON -> CoralPrimary
        SkinRarity.RARE -> Color(0xFF2B7CD3)
        SkinRarity.EPIC -> Color(0xFF8B3FD9)
        SkinRarity.LEGEND -> Color(0xFFD97706)
    }

    val fullHearts = currentHearts.toInt().coerceIn(0, 5)
    val heartIcons = buildString {
        repeat(fullHearts) { append("♥") }
        repeat(5 - fullHearts) { append("♡") }
    }
    val heartFormatted = String.format(Locale.US, "%.2f", currentHearts)

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(28.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .background(bgBrush)
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = target.displayName,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = accentColor,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(4.dp))
                val rarityLabel = when (target.rarity) {
                    SkinRarity.COMMON -> s.rarityCommon
                    SkinRarity.RARE -> "${s.rarityRare} ★"
                    SkinRarity.EPIC -> "${s.rarityEpic} ★★"
                    SkinRarity.LEGEND -> "${s.rarityLegend} ★★★"
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(accentColor.copy(alpha = 0.14f))
                        .border(1.dp, accentColor.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                        .padding(horizontal = 10.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = rarityLabel,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = accentColor,
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = s.petPokeHint,
                    fontSize = 12.sp,
                    color = MutedBrown,
                )

                Spacer(Modifier.height(10.dp))

                // Interactive poke area with cute speech bubble + squishy spring + rising hearts
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(175.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    if (reactionText != null) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color.White)
                                .border(1.2.dp, CoralPrimary.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
                                .padding(horizontal = 12.dp, vertical = 4.dp),
                        ) {
                            Text(
                                text = reactionText!!,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = EspressoText,
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .offset(y = 12.dp)
                            .graphicsLayer {
                                this.scaleX = scaleX.value
                                this.scaleY = scaleY.value
                                rotationZ = wiggle.value
                            }
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                            ) {
                                onPoke()
                                reactionTick++
                                reactionText = s.petPokeReactions.random()

                                // Spawn 2 floating cute hearts/sparkles (capped at 16 active particles)
                                val emojis = listOf("💖", "💕", "✨", "🎵", "💛")
                                repeat(2) {
                                    while (particles.size >= 16) particles.removeAt(0)
                                    val pid = ++particleCounter
                                    particles.add(
                                        FloatingHeartParticle(
                                            id = pid,
                                            emoji = emojis.random(),
                                            startX = Random.nextFloat() * 110f - 55f,
                                        ),
                                    )
                                }
                                // Squishy happy bounce + playful wiggle
                                scope.launch {
                                    scaleX.snapTo(1.22f)
                                    scaleY.snapTo(0.80f)
                                    launch {
                                        scaleX.animateTo(
                                            1f,
                                            spring(dampingRatio = 0.38f, stiffness = Spring.StiffnessMedium),
                                        )
                                    }
                                    launch {
                                        scaleY.animateTo(
                                            1f,
                                            spring(dampingRatio = 0.38f, stiffness = Spring.StiffnessMedium),
                                        )
                                    }
                                    launch {
                                        wiggle.snapTo(if (Random.nextBoolean()) 9f else -9f)
                                        wiggle.animateTo(
                                            0f,
                                            spring(dampingRatio = 0.35f, stiffness = Spring.StiffnessMediumLow),
                                        )
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        RunningSticker(
                            avatarType = "preset",
                            avatarId = target.skinId,
                            avatarBase64 = null,
                            avatarFrame1Url = target.frame1Url,
                            avatarFrame2Url = target.frame2Url,
                            size = 126.dp,
                            animate = true,
                            rarity = target.rarity,
                        )
                    }

                    // Rising floating hearts/sparkles overlay
                    particles.forEach { p ->
                        key(p.id) {
                            val rise = remember { Animatable(0f) }
                            LaunchedEffect(p.id) {
                                rise.animateTo(1f, tween(durationMillis = 850))
                                particles.removeAll { it.id == p.id }
                            }
                            val yOff = (-25f - rise.value * 95f).roundToInt()
                            val xOff = (p.startX + rise.value * 12f).roundToInt()
                            Text(
                                text = p.emoji,
                                fontSize = 20.sp,
                                modifier = Modifier
                                    .offset { IntOffset(xOff, yOff) }
                                    .alpha((1f - rise.value).coerceIn(0f, 1f)),
                            )
                        }
                    }
                }

                Spacer(Modifier.height(6.dp))

                // 5-Heart Meter Card
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White.copy(alpha = 0.92f))
                        .border(1.dp, Color(0xFFEBE2D9), RoundedCornerShape(16.dp))
                        .padding(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "$heartIcons  $heartFormatted / 5.0",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 14.sp,
                            color = CoralPrimary,
                        )
                        val boostBg = when {
                            boostPct > 0 -> MintSecondary.copy(alpha = 0.22f)
                            boostPct < 0 -> CoralPrimary.copy(alpha = 0.18f)
                            else -> Color(0xFFEDE6DF)
                        }
                        val boostFg = when {
                            boostPct > 0 -> Color(0xFF157A5C)
                            boostPct < 0 -> Color(0xFFC0452C)
                            else -> MutedBrown
                        }
                        val sign = if (boostPct > 0) "+" else ""
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(boostBg)
                                .padding(horizontal = 8.dp, vertical = 3.dp),
                        ) {
                            Text(
                                text = s.petPartyBoostLabel("$sign$boostPct%"),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = boostFg,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { (currentHearts / PetCareEngine.MAX_HEARTS).toFloat().coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(5.dp)),
                        color = CoralPrimary,
                        trackColor = Color(0xFFF0E6DD),
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = s.petCareRulesHint,
                        fontSize = 10.sp,
                        color = MutedBrown,
                        textAlign = TextAlign.Center,
                        lineHeight = 14.sp,
                    )
                }

                Spacer(Modifier.height(10.dp))

                // Feed a Snack row
                val ownedFoods = remember(foodInventory) {
                    FoodCatalog.all.mapNotNull { item ->
                        val cnt = foodInventory[item.id] ?: 0
                        if (cnt > 0) item to cnt else null
                    }
                }
                Column(modifier = Modifier.fillMaxWidth()) {
                    val canFeed = currentHearts < PetCareEngine.MAX_HEARTS - 1e-6
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = s.feedSnackHeader,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = EspressoText,
                        )
                        if (!canFeed) {
                            Text(
                                text = s.petMaxHeartsBadge,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CoralPrimary,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    if (ownedFoods.isEmpty()) {
                        Text(
                            text = s.noSnacksToFeedHint,
                            fontSize = 11.sp,
                            color = MutedBrown,
                        )
                    } else {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            ownedFoods.forEach { (food, cnt) ->
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier
                                        .alpha(if (canFeed) 1f else 0.45f)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Color.White)
                                        .border(1.dp, Color(0xFFE6DACF), RoundedCornerShape(12.dp))
                                        .clickable(enabled = canFeed) {
                                            onFeedFood(food.id)
                                            reactionTick++
                                            reactionText = s.fedReaction(food.emoji)
                                            repeat(2) {
                                                while (particles.size >= 16) particles.removeAt(0)
                                                val pid = ++particleCounter
                                                particles.add(
                                                    FloatingHeartParticle(
                                                        id = pid,
                                                        emoji = listOf(food.emoji, "💖", "✨").random(),
                                                        startX = Random.nextFloat() * 110f - 55f,
                                                    ),
                                                )
                                            }
                                            scope.launch {
                                                scaleX.snapTo(1.20f)
                                                scaleY.snapTo(0.84f)
                                                launch { scaleX.animateTo(1f, spring(dampingRatio = 0.4f)) }
                                                launch { scaleY.animateTo(1f, spring(dampingRatio = 0.4f)) }
                                            }
                                        }
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                ) {
                                    Text(text = "${food.emoji} ×$cnt", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                                    Text(
                                        text = "+${String.format(Locale.US, "%.1f", food.heartGain)}♥",
                                        fontSize = 10.sp,
                                        color = CoralPrimary,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(s.gachaCloseBtn)
                    }
                    Button(
                        onClick = {
                            onEquip()
                            onDismiss()
                        },
                        enabled = !isEquipped,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        Text(
                            text = if (isEquipped) s.petEquippedBadge else s.gachaEquipNowBtn,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ForageResultDialog(
    drops: List<ForagedFoodDrop>,
    petNameResolver: (String) -> String,
    petFrameResolver: (String) -> Pair<String?, String?> = { null to null },
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF5EB), Color.White)))
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = s.foragePopupTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(12.dp))
                drops.take(6).forEach { drop ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.White)
                            .border(1.dp, Color(0xFFEBE2D9), RoundedCornerShape(14.dp))
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        val (f1, f2) = petFrameResolver(drop.petId)
                        RunningSticker(
                            avatarType = "preset",
                            avatarId = drop.petId,
                            avatarBase64 = null,
                            avatarFrame1Url = f1,
                            avatarFrame2Url = f2,
                            size = 36.dp,
                            animate = true,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = s.forageFoundLine(
                                petNameResolver(drop.petId),
                                "${drop.food.emoji} ${drop.food.localizedName(s.language)}",
                            ),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = EspressoText,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
                if (drops.size > 6) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = s.forageMoreDrops(drops.size - 6),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = CoralPrimary,
                    )
                }
                Spacer(Modifier.height(14.dp))
                Button(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                ) {
                    Text(s.forageCollectBtn, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
