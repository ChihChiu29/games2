package com.stepparty.app.net

import android.content.Context
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import org.json.JSONObject
import java.util.Locale

/**
 * OTA-configurable IP family selection & probing policy shared across ALL native network stacks
 * (gRPC Firestore, React Native OkHttp / Fresco / JS fetch, and native OkHttp callers).
 *
 * Persisted in [SharedPreferences] so policies pushed by OTA JS take effect immediately AND on
 * subsequent cold boots before JS even loads (including OTA bundle downloads).
 */
enum class IpFamilyMode(val wireName: String) {
    /** Race IPv4 vs IPv6 in parallel on dual-stack; pass single-stack through untouched. */
    HAPPY_EYEBALLS("happy_eyeballs"),
    /** Put IPv4 first with IPv6 fallback (no TCP probe). */
    IPV4_FIRST("ipv4_first"),
    /** Put IPv6 first with IPv4 fallback (no TCP probe). */
    IPV6_FIRST("ipv6_first"),
    /** Return IPv4 only (falls back to original list on IPv6-only hosts unless strictFilter=true). */
    IPV4_ONLY("ipv4_only"),
    /** Return IPv6 only (falls back to original list on IPv4-only hosts unless strictFilter=true). */
    IPV6_ONLY("ipv6_only"),
    /** Bypass custom ordering and use Android system DNS order verbatim (kill-switch). */
    SYSTEM("system");

    companion object {
        fun fromWire(raw: String?): IpFamilyMode? {
            if (raw.isNullOrBlank()) return null
            val norm = raw.trim().lowercase(Locale.US)
            return entries.firstOrNull { it.wireName == norm }
        }
    }
}

data class NetworkPolicy(
    val mode: IpFamilyMode = IpFamilyMode.HAPPY_EYEBALLS,
    val hostOverrides: Map<String, IpFamilyMode> = emptyMap(),
    val probeTimeoutMs: Int = DEFAULT_PROBE_TIMEOUT_MS,
    val cacheTtlMs: Long = DEFAULT_CACHE_TTL_MS,
    val fallbackOnProbeFailure: String = FALLBACK_IPV4_FIRST,
    val strictFilter: Boolean = false,
    val okHttpConnectTimeoutMs: Long = DEFAULT_OKHTTP_CONNECT_TIMEOUT_MS,
) {
    /**
     * Resolves the effective [IpFamilyMode] for [hostname].
     * Precedence: exact host match > longest wildcard suffix match (`*.example.com` or `.example.com`) > [mode].
     */
    fun modeForHost(hostname: String): IpFamilyMode {
        val clean = hostname.trim().lowercase(Locale.US).trimEnd('.')
        if (clean.isEmpty() || hostOverrides.isEmpty()) return mode
        hostOverrides[clean]?.let { return it }

        var bestMatch: IpFamilyMode? = null
        var bestLen = -1
        for ((pattern, overrideMode) in hostOverrides) {
            val suffix = when {
                pattern.startsWith("*.") -> pattern.substring(1) // ".example.com"
                pattern.startsWith(".") -> pattern
                else -> continue
            }
            if (suffix.length > 1 && clean.endsWith(suffix) && suffix.length > bestLen) {
                bestLen = suffix.length
                bestMatch = overrideMode
            }
        }
        return bestMatch ?: mode
    }

    fun toJsonString(): String = buildJsonObject {
        put("mode", mode.wireName)
        put("probeTimeoutMs", probeTimeoutMs)
        put("cacheTtlMs", cacheTtlMs)
        put("fallbackOnProbeFailure", fallbackOnProbeFailure)
        put("strictFilter", strictFilter)
        put("okHttpConnectTimeoutMs", okHttpConnectTimeoutMs)
        put("hostOverrides", buildJsonObject {
            for ((host, m) in hostOverrides) {
                put(host, m.wireName)
            }
        })
    }.toString()

    fun toJson(): JSONObject = JSONObject(toJsonString())

    companion object {
        const val PREFS_NAME = "pawparty_network_policy"
        const val PREFS_KEY_JSON = "policy_json"

        const val DEFAULT_PROBE_TIMEOUT_MS = 2_500
        const val DEFAULT_CACHE_TTL_MS = 60_000L
        const val DEFAULT_OKHTTP_CONNECT_TIMEOUT_MS = 10_000L

        const val FALLBACK_IPV4_FIRST = "ipv4_first"
        const val FALLBACK_IPV6_FIRST = "ipv6_first"
        const val FALLBACK_SYSTEM = "system"

        val DEFAULT = NetworkPolicy()

        private val jsonParser = Json { ignoreUnknownKeys = true }

        /**
         * Pure-Kotlin JSON parser (works in both Android runtime and plain JVM unit tests).
         * Merges any omitted fields from [base]; pass `reset: true` to reset to [DEFAULT] first.
         */
        fun fromJsonString(raw: String?, base: NetworkPolicy = DEFAULT): NetworkPolicy {
            if (raw.isNullOrBlank()) return base
            val obj = runCatching { jsonParser.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return base
            return fromKotlinJson(obj, base)
        }

        fun fromJson(obj: JSONObject?, base: NetworkPolicy = DEFAULT): NetworkPolicy {
            if (obj == null) return base
            return fromJsonString(obj.toString(), base)
        }

        private fun fromKotlinJson(obj: JsonObject, base: NetworkPolicy): NetworkPolicy {
            val reset = obj["reset"]?.jsonPrimitive?.booleanOrNull == true
            val seed = if (reset) DEFAULT else base

            val mode = obj["mode"]?.jsonPrimitive?.contentOrNull?.let { IpFamilyMode.fromWire(it) } ?: seed.mode

            val probeTimeoutMs = obj["probeTimeoutMs"]?.jsonPrimitive?.intOrNull
                ?.coerceIn(250, 15_000) ?: seed.probeTimeoutMs

            val cacheTtlMs = obj["cacheTtlMs"]?.jsonPrimitive?.longOrNull
                ?.coerceIn(0L, 3_600_000L) ?: seed.cacheTtlMs

            val fallback = obj["fallbackOnProbeFailure"]?.jsonPrimitive?.contentOrNull?.let { rawFallback ->
                when (rawFallback.trim().lowercase(Locale.US)) {
                    FALLBACK_IPV4_FIRST -> FALLBACK_IPV4_FIRST
                    FALLBACK_IPV6_FIRST -> FALLBACK_IPV6_FIRST
                    FALLBACK_SYSTEM -> FALLBACK_SYSTEM
                    else -> seed.fallbackOnProbeFailure
                }
            } ?: seed.fallbackOnProbeFailure

            val strictFilter = obj["strictFilter"]?.jsonPrimitive?.booleanOrNull ?: seed.strictFilter

            val okHttpConnectTimeoutMs = obj["okHttpConnectTimeoutMs"]?.jsonPrimitive?.longOrNull
                ?.coerceIn(1_000L, 60_000L) ?: seed.okHttpConnectTimeoutMs

            val hostOverrides = if (obj.containsKey("hostOverrides")) {
                val rawOverrides = runCatching { obj["hostOverrides"]?.jsonObject }.getOrNull()
                if (rawOverrides == null) {
                    emptyMap()
                } else {
                    val map = LinkedHashMap<String, IpFamilyMode>()
                    for ((k, v) in rawOverrides) {
                        val cleanKey = k.trim().lowercase(Locale.US).trimEnd('.')
                        if (cleanKey.isEmpty()) continue
                        val parsed = runCatching { v.jsonPrimitive.contentOrNull }.getOrNull()
                            ?.let { IpFamilyMode.fromWire(it) }
                        if (parsed != null) {
                            map[cleanKey] = parsed
                        }
                    }
                    map
                }
            } else {
                seed.hostOverrides
            }

            return NetworkPolicy(
                mode = mode,
                hostOverrides = hostOverrides,
                probeTimeoutMs = probeTimeoutMs,
                cacheTtlMs = cacheTtlMs,
                fallbackOnProbeFailure = fallback,
                strictFilter = strictFilter,
                okHttpConnectTimeoutMs = okHttpConnectTimeoutMs,
            )
        }

        fun loadPersisted(context: Context): NetworkPolicy {
            return runCatching {
                val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val raw = prefs.getString(PREFS_KEY_JSON, null) ?: return DEFAULT
                fromJsonString(raw, DEFAULT)
            }.getOrDefault(DEFAULT)
        }

        fun savePersisted(context: Context, policy: NetworkPolicy) {
            runCatching {
                val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                prefs.edit().putString(PREFS_KEY_JSON, policy.toJsonString()).apply()
            }
        }
    }
}
