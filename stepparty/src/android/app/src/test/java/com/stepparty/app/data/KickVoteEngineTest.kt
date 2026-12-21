package com.stepparty.app.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class KickVoteEngineTest {
    @Test
    fun requiresAtLeastThreeVotesToKick() {
        assertFalse(KickVoteEngine.shouldKick(0))
        assertFalse(KickVoteEngine.shouldKick(1))
        assertFalse(KickVoteEngine.shouldKick(2))
        assertTrue(KickVoteEngine.shouldKick(3))
        assertTrue(KickVoteEngine.shouldKick(5))
    }
}
