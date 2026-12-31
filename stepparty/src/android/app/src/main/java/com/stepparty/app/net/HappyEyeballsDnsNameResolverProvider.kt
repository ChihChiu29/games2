package com.stepparty.app.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.util.Log
import com.facebook.react.modules.network.OkHttpClientProvider
import io.grpc.EquivalentAddressGroup
import io.grpc.NameResolver
import io.grpc.NameResolverProvider
import io.grpc.NameResolverRegistry
import io.grpc.Status
import okhttp3.Dns
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketAddress
import java.net.URI
import java.util.Locale
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * Unified, OTA-configurable Happy Eyeballs (RFC 8305-style) networking layer covering ALL 3
 * native stacks in PawParty:
 * 1. gRPC (`NameResolverRegistry` — Cloud Firestore)
 * 2. React Native `OkHttpClientProvider` (Fresco `<Image>` + JS `fetch()`)
 * 3. Shared native `OkHttpClient` (`sharedHttpClient(...)` — OTA downloads, APK updater,
 *    postcard exporter, widget cache, media bridge, push relay)
 *
 * All behavior (mode, per-host wildcard overrides, probe timeout, cache TTL, fallback order,
 * strict filtering, kill-switch to system DNS) is controlled by [NetworkPolicy], which OTA JS
 * can update live via `platformCall("net.setPolicy", ...)` and persists across cold boots.
 */
class HappyEyeballsDnsNameResolverProvider(
    private val delegate: NameResolverProvider,
    private val networkKeyProvider: () -> Long,
    private val probeRunner: (InetSocketAddress, InetSocketAddress) -> PreferredFamily? = { v4, v6 ->
        defaultRaceProbe(v4, v6, currentPolicy.get().probeTimeoutMs)
    },
    private val nowMs: () -> Long = System::currentTimeMillis,
    private val policyProvider: () -> NetworkPolicy = { currentPolicy.get() },
) : NameResolverProvider() {

    enum class PreferredFamily {
        IPV4,
        IPV6,
    }

    private data class CacheKey(val networkHandle: Long, val host: String, val port: Int)
    private data class CacheEntry(val family: PreferredFamily, val expiresAtMs: Long)

    private val preferenceCache = ConcurrentHashMap<CacheKey, CacheEntry>()

    override fun isAvailable(): Boolean = true

    /** Strictly higher than gRPC's built-in `DnsNameResolverProvider` (priority 5). */
    override fun priority(): Int = 6

    override fun getDefaultScheme(): String = SCHEME_DNS

    override fun getProducedSocketAddressTypes(): Collection<Class<out SocketAddress>> =
        delegate.producedSocketAddressTypes

    override fun newNameResolver(targetUri: URI, args: NameResolver.Args): NameResolver? {
        if (SCHEME_DNS != targetUri.scheme) return null
        val inner = delegate.newNameResolver(targetUri, args) ?: return null
        return HappyEyeballsNameResolver(inner, targetUri)
    }

    fun clearCache() {
        preferenceCache.clear()
    }

    internal fun cacheSnapshot(now: Long = nowMs()): JSONArray {
        val arr = JSONArray()
        for ((k, v) in preferenceCache) {
            val ttlLeft = v.expiresAtMs - now
            if (ttlLeft > 0) {
                arr.put(JSONObject().apply {
                    put("host", k.host)
                    put("port", k.port)
                    put("networkHandle", k.networkHandle)
                    put("family", v.family.name)
                    put("ttlRemainingMs", ttlLeft)
                })
            }
        }
        return arr
    }

    internal fun getCachedPreference(networkHandle: Long, host: String, port: Int): PreferredFamily? {
        val key = CacheKey(networkHandle, host, port)
        val entry = preferenceCache[key] ?: return null
        if (nowMs() > entry.expiresAtMs) {
            preferenceCache.remove(key, entry)
            return null
        }
        return entry.family
    }

    internal fun cachePreference(
        networkHandle: Long,
        host: String,
        port: Int,
        family: PreferredFamily,
        ttlMs: Long = policyProvider().cacheTtlMs,
    ) {
        if (ttlMs <= 0L) return
        preferenceCache[CacheKey(networkHandle, host, port)] = CacheEntry(
            family = family,
            expiresAtMs = nowMs() + ttlMs,
        )
    }

    private inner class HappyEyeballsNameResolver(
        private val inner: NameResolver,
        private val targetUri: URI,
    ) : NameResolver() {
        private val isShutdown = AtomicBoolean(false)

        override fun getServiceAuthority(): String = inner.serviceAuthority

        override fun refresh() {
            inner.refresh()
        }

        override fun shutdown() {
            isShutdown.set(true)
            inner.shutdown()
        }

        override fun start(listener: Listener2) {
            inner.start(object : Listener2() {
                override fun onResult(resolutionResult: ResolutionResult) {
                    if (isShutdown.get()) return
                    val groups = resolutionResult.addresses
                    val rawHost = targetUri.path?.removePrefix("/")?.ifBlank { inner.serviceAuthority }
                        ?: inner.serviceAuthority
                    val host = stripPort(rawHost)
                    val policy = policyProvider()
                    val mode = policy.modeForHost(host)

                    when (mode) {
                        IpFamilyMode.SYSTEM -> {
                            statSystemBypass.incrementAndGet()
                            listener.onResult(resolutionResult)
                            return
                        }
                        IpFamilyMode.IPV4_FIRST -> {
                            val reordered = reorderAddressGroups(groups, PreferredFamily.IPV4)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(reordered).build())
                            return
                        }
                        IpFamilyMode.IPV6_FIRST -> {
                            val reordered = reorderAddressGroups(groups, PreferredFamily.IPV6)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(reordered).build())
                            return
                        }
                        IpFamilyMode.IPV4_ONLY -> {
                            val filtered = filterAddressGroups(groups, PreferredFamily.IPV4, policy.strictFilter)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(filtered).build())
                            return
                        }
                        IpFamilyMode.IPV6_ONLY -> {
                            val filtered = filterAddressGroups(groups, PreferredFamily.IPV6, policy.strictFilter)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(filtered).build())
                            return
                        }
                        IpFamilyMode.HAPPY_EYEBALLS -> Unit
                    }

                    val dual = findDualStackPair(groups)
                    if (dual == null) {
                        listener.onResult(resolutionResult)
                        return
                    }

                    val (v4Addr, v6Addr) = dual
                    val port = v4Addr.port
                    val netKey = networkKeyProvider()

                    val cached = getCachedPreference(netKey, host, port)
                    if (cached != null) {
                        val reordered = reorderAddressGroups(groups, cached)
                        listener.onResult(resolutionResult.toBuilder().setAddresses(reordered).build())
                        return
                    }

                    probeExecutor.execute {
                        if (isShutdown.get()) return@execute
                        val startMs = nowMs()
                        val winner = runCatching { probeRunner(v4Addr, v6Addr) }.getOrNull()
                        if (isShutdown.get()) return@execute

                        if (winner != null) {
                            cachePreference(netKey, host, port, winner, policy.cacheTtlMs)
                            if (winner == PreferredFamily.IPV4) statIpv4Wins.incrementAndGet() else statIpv6Wins.incrementAndGet()
                            val elapsed = (nowMs() - startMs).coerceAtLeast(0L)
                            runCatching {
                                Log.i(TAG, "Happy Eyeballs [$host:$port] selected $winner in ${elapsed}ms")
                            }
                            val reordered = reorderAddressGroups(groups, winner)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(reordered).build())
                        } else {
                            statProbeFailures.incrementAndGet()
                            val fallback = when (policy.fallbackOnProbeFailure) {
                                NetworkPolicy.FALLBACK_IPV6_FIRST -> reorderAddressGroups(groups, PreferredFamily.IPV6)
                                NetworkPolicy.FALLBACK_SYSTEM -> groups
                                else -> reorderAddressGroups(groups, PreferredFamily.IPV4)
                            }
                            listener.onResult(resolutionResult.toBuilder().setAddresses(fallback).build())
                        }
                    }
                }

                override fun onError(error: Status) {
                    if (!isShutdown.get()) {
                        listener.onError(error)
                    }
                }
            })
        }
    }

    companion object {
        private const val TAG = "HappyEyeballsDns"
        private const val SCHEME_DNS = "dns"
        internal const val PROBE_TIMEOUT_MS = NetworkPolicy.DEFAULT_PROBE_TIMEOUT_MS
        internal const val CACHE_TTL_MS = NetworkPolicy.DEFAULT_CACHE_TTL_MS

        private val installed = AtomicBoolean(false)
        private val activeNetHandle = AtomicReference<Long>(0L)
        private val currentPolicy = AtomicReference<NetworkPolicy>(NetworkPolicy.DEFAULT)

        @Volatile
        private var grpcProviderRef: HappyEyeballsDnsNameResolverProvider? = null

        @Volatile
        private var okHttpDnsRef: HappyEyeballsOkHttpDns? = null

        @Volatile
        private var baseHttpClientRef: OkHttpClient? = null

        internal val statIpv4Wins = AtomicLong(0L)
        internal val statIpv6Wins = AtomicLong(0L)
        internal val statProbeFailures = AtomicLong(0L)
        internal val statSystemBypass = AtomicLong(0L)

        private val probeExecutor = Executors.newCachedThreadPool { r ->
            Thread(r, "pawparty-happy-eyeballs").apply { isDaemon = true }
        }

        private fun getOrCreateOkHttpDns(): HappyEyeballsOkHttpDns {
            okHttpDnsRef?.let { return it }
            return synchronized(this) {
                okHttpDnsRef ?: HappyEyeballsOkHttpDns(
                    networkKeyProvider = { activeNetHandle.get() },
                    policyProvider = { currentPolicy.get() },
                ).also { okHttpDnsRef = it }
            }
        }

        private fun getOrCreateBaseHttpClient(): OkHttpClient {
            baseHttpClientRef?.let { return it }
            return synchronized(this) {
                baseHttpClientRef ?: OkHttpClient.Builder()
                    .dns(getOrCreateOkHttpDns())
                    .connectTimeout(currentPolicy.get().okHttpConnectTimeoutMs, TimeUnit.MILLISECONDS)
                    .readTimeout(20_000L, TimeUnit.MILLISECONDS)
                    .writeTimeout(20_000L, TimeUnit.MILLISECONDS)
                    .build()
                    .also { baseHttpClientRef = it }
            }
        }

        /**
         * Returns a lightweight derived [OkHttpClient] sharing the app's single connection pool,
         * dispatcher, and OTA-configurable [HappyEyeballsOkHttpDns].
         */
        fun sharedHttpClient(
            connectTimeoutMs: Long = currentPolicy.get().okHttpConnectTimeoutMs,
            readTimeoutMs: Long = 20_000L,
            writeTimeoutMs: Long = 20_000L,
            followRedirects: Boolean = true,
        ): OkHttpClient {
            return getOrCreateBaseHttpClient().newBuilder()
                .connectTimeout(connectTimeoutMs, TimeUnit.MILLISECONDS)
                .readTimeout(readTimeoutMs, TimeUnit.MILLISECONDS)
                .writeTimeout(writeTimeoutMs, TimeUnit.MILLISECONDS)
                .followRedirects(followRedirects)
                .followSslRedirects(followRedirects)
                .build()
        }

        fun getPolicy(): NetworkPolicy = currentPolicy.get()

        /**
         * Applies and persists a new [NetworkPolicy] (partial JSON patch or `{ "reset": true }`)
         * from OTA JS, clearing all DNS caches so the new policy takes effect immediately.
         */
        fun updatePolicy(context: Context, patch: JSONObject): NetworkPolicy {
            val next = NetworkPolicy.fromJson(patch, currentPolicy.get())
            currentPolicy.set(next)
            NetworkPolicy.savePersisted(context, next)
            clearAllCaches()
            runCatching {
                Log.i(TAG, "Updated NetworkPolicy via OTA: ${next.toJson()}")
            }
            return next
        }

        fun clearAllCaches() {
            grpcProviderRef?.clearCache()
            okHttpDnsRef?.clearCache()
        }

        fun getDiagnosticsJson(): JSONObject = JSONObject().apply {
            val now = System.currentTimeMillis()
            put("installed", installed.get())
            put("activeNetworkHandle", activeNetHandle.get())
            put("policy", currentPolicy.get().toJson())
            put("stats", JSONObject().apply {
                put("ipv4Wins", statIpv4Wins.get())
                put("ipv6Wins", statIpv6Wins.get())
                put("probeFailures", statProbeFailures.get())
                put("systemBypass", statSystemBypass.get())
            })
            put("grpcCache", grpcProviderRef?.cacheSnapshot(now) ?: JSONArray())
            put("okHttpCache", okHttpDnsRef?.cacheSnapshot(now) ?: JSONArray())
        }

        /**
         * Installs the unified OTA-configurable networking layer into:
         * 1. gRPC's default [NameResolverRegistry] (Cloud Firestore),
         * 2. React Native's [OkHttpClientProvider] (Fresco `<Image>` + JS `fetch()`), and
         * 3. The shared native [OkHttpClient] used by all native HTTP callers.
         * Loads any OTA-persisted [NetworkPolicy] before any network requests run.
         * Safe to call multiple times; only installs once per process.
         */
        fun install(context: Context) {
            if (!installed.compareAndSet(false, true)) return
            runCatching {
                val appCtx = context.applicationContext
                val persisted = NetworkPolicy.loadPersisted(appCtx)
                currentPolicy.set(persisted)

                val cm = appCtx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                activeNetHandle.set(
                    runCatching { cm?.activeNetwork?.networkHandle ?: 0L }.getOrDefault(0L)
                )

                val okHttpDns = getOrCreateOkHttpDns()
                getOrCreateBaseHttpClient()

                OkHttpClientProvider.setOkHttpClientFactory {
                    val connectTimeout = currentPolicy.get().okHttpConnectTimeoutMs
                    OkHttpClientProvider.createClientBuilder()
                        .dns(okHttpDns)
                        .connectTimeout(connectTimeout, TimeUnit.MILLISECONDS)
                        .build()
                }
                Log.i(TAG, "Installed HappyEyeballsOkHttpDns into React Native OkHttpClientProvider (mode=${persisted.mode.wireName}, connectTimeout=${persisted.okHttpConnectTimeoutMs}ms)")

                val registry = NameResolverRegistry.getDefaultRegistry()
                val currentDelegate = registry.getProviderForScheme(SCHEME_DNS)
                val grpcProvider = if (
                    currentDelegate != null &&
                    currentDelegate !is HappyEyeballsDnsNameResolverProvider
                ) {
                    HappyEyeballsDnsNameResolverProvider(
                        delegate = currentDelegate,
                        networkKeyProvider = { activeNetHandle.get() },
                        policyProvider = { currentPolicy.get() },
                    ).also {
                        grpcProviderRef = it
                        registry.register(it)
                        Log.i(TAG, "Installed HappyEyeballsDnsNameResolverProvider (priority=6, delegate=${currentDelegate.javaClass.simpleName})")
                    }
                } else {
                    null
                }

                cm?.let { manager ->
                    runCatching {
                        manager.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                            override fun onAvailable(network: Network) {
                                activeNetHandle.set(network.networkHandle)
                                grpcProvider?.clearCache()
                                okHttpDns.clearCache()
                            }

                            override fun onLost(network: Network) {
                                activeNetHandle.set(0L)
                                grpcProvider?.clearCache()
                                okHttpDns.clearCache()
                            }

                            override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) {
                                activeNetHandle.set(network.networkHandle)
                                grpcProvider?.clearCache()
                                okHttpDns.clearCache()
                            }
                        })
                    }
                }
            }.onFailure { err ->
                installed.set(false)
                runCatching { Log.w(TAG, "Failed to install HappyEyeballsDns", err) }
            }
        }

        internal fun findDualStackPair(
            groups: List<EquivalentAddressGroup>,
        ): Pair<InetSocketAddress, InetSocketAddress>? {
            var firstV4: InetSocketAddress? = null
            var firstV6: InetSocketAddress? = null
            for (group in groups) {
                for (sa in group.addresses) {
                    val isa = sa as? InetSocketAddress ?: continue
                    val addr = isa.address ?: continue
                    if (firstV4 == null && addr is Inet4Address) {
                        firstV4 = isa
                    } else if (firstV6 == null && addr is Inet6Address) {
                        firstV6 = isa
                    }
                    if (firstV4 != null && firstV6 != null) {
                        return firstV4 to firstV6
                    }
                }
            }
            return null
        }

        internal fun reorderAddressGroups(
            groups: List<EquivalentAddressGroup>,
            preferred: PreferredFamily,
        ): List<EquivalentAddressGroup> {
            val primary = ArrayList<EquivalentAddressGroup>(groups.size)
            val secondary = ArrayList<EquivalentAddressGroup>(groups.size)

            for (group in groups) {
                val primaryAddrs = ArrayList<SocketAddress>()
                val secondaryAddrs = ArrayList<SocketAddress>()
                for (sa in group.addresses) {
                    val addr = (sa as? InetSocketAddress)?.address
                    val isPreferred = when (preferred) {
                        PreferredFamily.IPV4 -> addr is Inet4Address
                        PreferredFamily.IPV6 -> addr is Inet6Address
                    }
                    if (isPreferred) {
                        primaryAddrs.add(sa)
                    } else {
                        secondaryAddrs.add(sa)
                    }
                }
                if (primaryAddrs.isNotEmpty()) {
                    primary.add(EquivalentAddressGroup(primaryAddrs, group.attributes))
                }
                if (secondaryAddrs.isNotEmpty()) {
                    secondary.add(EquivalentAddressGroup(secondaryAddrs, group.attributes))
                }
            }

            return if (primary.isEmpty()) groups else (primary + secondary)
        }

        internal fun filterAddressGroups(
            groups: List<EquivalentAddressGroup>,
            only: PreferredFamily,
            strict: Boolean,
        ): List<EquivalentAddressGroup> {
            val matched = ArrayList<EquivalentAddressGroup>(groups.size)
            for (group in groups) {
                val addrs = group.addresses.filter { sa ->
                    val addr = (sa as? InetSocketAddress)?.address
                    when (only) {
                        PreferredFamily.IPV4 -> addr is Inet4Address
                        PreferredFamily.IPV6 -> addr is Inet6Address
                    }
                }
                if (addrs.isNotEmpty()) {
                    matched.add(EquivalentAddressGroup(addrs, group.attributes))
                }
            }
            return if (matched.isNotEmpty() || strict) matched else groups
        }

        internal fun stripPort(authorityOrHost: String): String {
            val s = authorityOrHost.trim()
            if (s.startsWith("[")) {
                val endBracket = s.indexOf(']')
                if (endBracket > 1) return s.substring(1, endBracket)
            }
            val firstColon = s.indexOf(':')
            val lastColon = s.lastIndexOf(':')
            return if (firstColon > 0 && firstColon == lastColon) {
                s.substring(0, firstColon)
            } else {
                s
            }
        }

        internal fun defaultRaceProbe(
            v4Addr: InetSocketAddress,
            v6Addr: InetSocketAddress,
            timeoutMs: Int = PROBE_TIMEOUT_MS,
        ): PreferredFamily? {
            val clampedTimeout = timeoutMs.coerceIn(250, 15_000)
            val winner = AtomicReference<PreferredFamily?>(null)
            val done = CountDownLatch(1)
            val finished = AtomicInteger(0)
            val v4Socket = Socket()
            val v6Socket = Socket()

            fun launchProbe(socket: Socket, otherSocket: Socket, addr: InetSocketAddress, family: PreferredFamily) {
                probeExecutor.execute {
                    try {
                        socket.connect(addr, clampedTimeout)
                        if (winner.compareAndSet(null, family)) {
                            done.countDown()
                            runCatching { otherSocket.close() }
                        }
                    } catch (_: Throwable) {
                        // Connect failed or was aborted because the other family already won.
                    } finally {
                        runCatching { socket.close() }
                        if (finished.incrementAndGet() >= 2) {
                            done.countDown()
                        }
                    }
                }
            }

            launchProbe(v4Socket, v6Socket, v4Addr, PreferredFamily.IPV4)
            launchProbe(v6Socket, v4Socket, v6Addr, PreferredFamily.IPV6)

            runCatching { done.await((clampedTimeout + 300).toLong(), TimeUnit.MILLISECONDS) }
            runCatching { v4Socket.close() }
            runCatching { v6Socket.close() }
            return winner.get()
        }
    }
}

/**
 * OTA-configurable Happy Eyeballs [okhttp3.Dns] wrapper shared by React Native's
 * [OkHttpClientProvider] (Fresco `<Image>` + JS `fetch()`) and all native OkHttp callers.
 */
class HappyEyeballsOkHttpDns(
    private val delegate: Dns = Dns.SYSTEM,
    private val networkKeyProvider: () -> Long,
    private val probeRunner: (InetSocketAddress, InetSocketAddress) -> HappyEyeballsDnsNameResolverProvider.PreferredFamily? = { v4, v6 ->
        HappyEyeballsDnsNameResolverProvider.defaultRaceProbe(
            v4,
            v6,
            HappyEyeballsDnsNameResolverProvider.getPolicy().probeTimeoutMs,
        )
    },
    private val nowMs: () -> Long = System::currentTimeMillis,
    private val policyProvider: () -> NetworkPolicy = { HappyEyeballsDnsNameResolverProvider.getPolicy() },
) : Dns {

    private data class HostKey(val networkHandle: Long, val host: String)
    private data class CacheEntry(
        val family: HappyEyeballsDnsNameResolverProvider.PreferredFamily,
        val expiresAtMs: Long,
    )

    private val preferenceCache = ConcurrentHashMap<HostKey, CacheEntry>()
    private val inFlightProbes = ConcurrentHashMap<HostKey, CompletableFuture<HappyEyeballsDnsNameResolverProvider.PreferredFamily?>>()

    fun clearCache() {
        preferenceCache.clear()
    }

    internal fun cacheSnapshot(now: Long = nowMs()): JSONArray {
        val arr = JSONArray()
        for ((k, v) in preferenceCache) {
            val ttlLeft = v.expiresAtMs - now
            if (ttlLeft > 0) {
                arr.put(JSONObject().apply {
                    put("host", k.host)
                    put("networkHandle", k.networkHandle)
                    put("family", v.family.name)
                    put("ttlRemainingMs", ttlLeft)
                })
            }
        }
        return arr
    }

    override fun lookup(hostname: String): List<InetAddress> {
        val addrs = delegate.lookup(hostname)
        if (addrs.isEmpty()) return addrs

        val policy = policyProvider()
        val mode = policy.modeForHost(hostname)
        if (mode == IpFamilyMode.SYSTEM) {
            HappyEyeballsDnsNameResolverProvider.statSystemBypass.incrementAndGet()
            return addrs
        }

        val v4 = addrs.filterIsInstance<Inet4Address>()
        val v6 = addrs.filterIsInstance<Inet6Address>()

        return when (mode) {
            IpFamilyMode.IPV4_FIRST -> if (v4.isEmpty()) addrs else v4 + v6
            IpFamilyMode.IPV6_FIRST -> if (v6.isEmpty()) addrs else v6 + v4
            IpFamilyMode.IPV4_ONLY -> if (v4.isNotEmpty() || policy.strictFilter) v4 else addrs
            IpFamilyMode.IPV6_ONLY -> if (v6.isNotEmpty() || policy.strictFilter) v6 else addrs
            IpFamilyMode.SYSTEM -> addrs
            IpFamilyMode.HAPPY_EYEBALLS -> {
                if (v4.isEmpty() || v6.isEmpty()) return addrs
                val key = HostKey(networkKeyProvider(), hostname.lowercase(Locale.US))
                val cached = preferenceCache[key]?.let { entry ->
                    if (nowMs() <= entry.expiresAtMs) {
                        entry.family
                    } else {
                        preferenceCache.remove(key, entry)
                        null
                    }
                }
                val winner = cached ?: coalesceProbe(key, v4.first(), v6.first(), policy)
                when (winner) {
                    HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV4 -> v4 + v6
                    HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV6 -> v6 + v4
                    null -> when (policy.fallbackOnProbeFailure) {
                        NetworkPolicy.FALLBACK_IPV4_FIRST -> v4 + v6
                        NetworkPolicy.FALLBACK_IPV6_FIRST -> v6 + v4
                        else -> addrs
                    }
                }
            }
        }
    }

    private fun coalesceProbe(
        key: HostKey,
        firstV4: Inet4Address,
        firstV6: Inet6Address,
        policy: NetworkPolicy,
    ): HappyEyeballsDnsNameResolverProvider.PreferredFamily? {
        val mine = CompletableFuture<HappyEyeballsDnsNameResolverProvider.PreferredFamily?>()
        val existing = inFlightProbes.putIfAbsent(key, mine)
        if (existing != null) {
            return runCatching {
                existing.get(
                    (policy.probeTimeoutMs + 500).toLong(),
                    TimeUnit.MILLISECONDS,
                )
            }.getOrNull()
        }
        return try {
            val res = probeRunner(
                InetSocketAddress(firstV4, 443),
                InetSocketAddress(firstV6, 443),
            )
            if (res != null) {
                if (res == HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV4) {
                    HappyEyeballsDnsNameResolverProvider.statIpv4Wins.incrementAndGet()
                } else {
                    HappyEyeballsDnsNameResolverProvider.statIpv6Wins.incrementAndGet()
                }
                if (policy.cacheTtlMs > 0L) {
                    preferenceCache[key] = CacheEntry(
                        res,
                        nowMs() + policy.cacheTtlMs,
                    )
                }
            } else {
                HappyEyeballsDnsNameResolverProvider.statProbeFailures.incrementAndGet()
            }
            mine.complete(res)
            res
        } catch (_: Throwable) {
            HappyEyeballsDnsNameResolverProvider.statProbeFailures.incrementAndGet()
            mine.complete(null)
            null
        } finally {
            inFlightProbes.remove(key, mine)
        }
    }
}
