package com.stepparty.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.FoodItem
import com.stepparty.app.data.RoomPlayer
import com.stepparty.app.data.SocialEvent
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MutedBrown

/** Notification dialog shown when friends cheered for you (+0.1♥) or gifted you snacks! */
@Composable
fun SocialInboxDialog(
    events: List<SocialEvent>,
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
                    text = s.socialInboxTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(12.dp))
                events.take(8).forEach { ev ->
                    val emoji = if (ev.isCheer) "👏" else (FoodCatalog.byId(ev.foodId ?: "")?.emoji ?: "🎁")
                    val line = if (ev.isCheer) {
                        s.cheerReceivedLine(ev.fromDisplayName)
                    } else {
                        val food = FoodCatalog.byId(ev.foodId ?: "")
                        val snackLabel = if (food != null) "${food.emoji} ${food.localizedName(s.language)}" else "🎁"
                        s.snackGiftReceivedLine(ev.fromDisplayName, snackLabel)
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.White)
                            .border(1.dp, Color(0xFFEBE2D9), RoundedCornerShape(14.dp))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(text = emoji, fontSize = 22.sp)
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = line,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = EspressoText,
                            modifier = Modifier.weight(1f),
                        )
                    }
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

/** Dialog for gifting 1 owned snack from the Snacks Bag to any friend in the room. */
@Composable
fun GiftSnackDialog(
    food: FoodItem,
    ownedCount: Int,
    friends: List<RoomPlayer>,
    onSendGift: (toUserId: String, toDisplayName: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    var selectedFriendId by remember { mutableStateOf(friends.firstOrNull()?.userId) }
    val selectedFriend = friends.firstOrNull { it.userId == selectedFriendId } ?: friends.firstOrNull()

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
                    text = s.giftSnackTitle("${food.emoji} ${food.localizedName(s.language)}"),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "×$ownedCount",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = CoralPrimary,
                )
                Spacer(Modifier.height(12.dp))
                if (friends.isEmpty()) {
                    Text(
                        text = s.giftSnackNoFriendsHint,
                        fontSize = 13.sp,
                        color = MutedBrown,
                    )
                } else {
                    Text(
                        text = s.giftSnackChooseFriend,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = MutedBrown,
                        modifier = Modifier.align(Alignment.Start),
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        friends.forEach { friend ->
                            FilterChip(
                                selected = selectedFriend?.userId == friend.userId,
                                onClick = { selectedFriendId = friend.userId },
                                label = { Text(friend.displayName, fontSize = 12.sp) },
                            )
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
                        Text(s.cancelBtn)
                    }
                    Button(
                        enabled = selectedFriend != null && ownedCount > 0,
                        onClick = {
                            val target = selectedFriend ?: return@Button
                            onSendGift(target.userId, target.displayName)
                            onDismiss()
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        Text(s.giftSnackSendBtn, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
