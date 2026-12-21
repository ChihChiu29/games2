package com.stepparty.app.ota

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OtaBundleManagerTest {
    @Test
    fun versionComparisonHandlesMajorMinorPatch() {
        assertTrue(OtaBundleManager.isNewerVersion("4.1", "4.0"))
        assertTrue(OtaBundleManager.isNewerVersion("4.10", "4.2"))
        assertTrue(OtaBundleManager.isNewerVersion("4.0.1", "4.0"))
        assertTrue(OtaBundleManager.isNewerVersion("v5.0", "4.99"))
        assertFalse(OtaBundleManager.isNewerVersion("4.0", "4.0"))
        assertFalse(OtaBundleManager.isNewerVersion("3.57", "4.0"))
    }

    @Test
    fun sha256HexMatchesStandardDigest() {
        assertEquals(
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
            OtaBundleManager.sha256Hex("hello".toByteArray(Charsets.UTF_8)),
        )
    }

    @Test
    fun parseManifestJsonParsesValidAndRejectsInvalid() {
        val valid = """
            {
              "bundleVersion": "4.1",
              "minNativeVersionCode": 67,
              "bundleUrl": "https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4/index.android.bundle",
              "sha256": "abc123",
              "changelogEn": "Instant OTA update!",
              "changelogZh": "免重新安裝更新！"
            }
        """.trimIndent()
        val parsed = OtaBundleManager.parseManifestJson(valid)
        assertNotNull(parsed)
        assertEquals("4.1", parsed!!.bundleVersion)
        assertEquals(67, parsed.minNativeVersionCode)
        assertEquals("abc123", parsed.sha256)

        assertNull(OtaBundleManager.parseManifestJson("""{"bundleVersion":""}"""))
        assertNull(OtaBundleManager.parseManifestJson("not json"))
    }
}
