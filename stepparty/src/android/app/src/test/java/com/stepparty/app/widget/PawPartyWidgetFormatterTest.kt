package com.stepparty.app.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class PawPartyWidgetFormatterTest {
    @Test
    fun formatRankBadgeShowsMedalsAndRoom() {
        assertEquals("👑 #1 · WALKGROUP", PawPartyWidgetProvider.formatRankBadge(1, "WALKGROUP", isZh = false))
        assertEquals("🥈 #2 · WALKGROUP", PawPartyWidgetProvider.formatRankBadge(2, "WALKGROUP", isZh = true))
        assertEquals("🥉 #3", PawPartyWidgetProvider.formatRankBadge(3, "", isZh = false))
        assertEquals("#5 · ROOM1", PawPartyWidgetProvider.formatRankBadge(5, "ROOM1", isZh = false))
        assertEquals("🐾 Party · ROOM1", PawPartyWidgetProvider.formatRankBadge(0, "ROOM1", isZh = false))
        assertEquals("🐾 派對 · ROOM1", PawPartyWidgetProvider.formatRankBadge(0, "ROOM1", isZh = true))
    }

    @Test
    fun formatStepsLineFormatsEnAndZh() {
        assertEquals("👣 Today 4,210 · Week 28,450", PawPartyWidgetProvider.formatStepsLine(4210, 28450, isZh = false))
        assertEquals("👣 今日 4,210 · 本週 28,450", PawPartyWidgetProvider.formatStepsLine(4210, 28450, isZh = true))
        assertEquals("👣 Today 0 · Week 0", PawPartyWidgetProvider.formatStepsLine(-5, -1, isZh = false))
    }
}
