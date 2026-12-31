package com.stepparty.app.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.util.Log
import io.grpc.EquivalentAddressGroup
import io.grpc.NameResolver
import io.grpc.NameResolverProvider
import io.grpc.NameResolverRegistry
import io.grpc.Status
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketAddress
import java.net.URI
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * Happy Eyeballs (RFC 8305-style) gRPC [NameResolverProvider] wrapper for `"dns"`.
 *
 * Why this exists:
 * Android's Firestore SDK uses `grpc-okhttp`, which resolves DNS via `DnsNameResolver` and
 * attempts addresses sequentially without Happy Eyeballs. On dual-stack Wi-Fi networks where
 * IPv6 is advertised by the router/extender but silently blackholed upstream (100% packet loss,
 * no ICMPv6 reject), gRPC hangs in `SYN-SENT` on the IPv6 address until Firestore's ~20-30s
 * channel watchdog calls `shutdownNow()`, then retries IPv6 in an infinite offline loop.
 *
 * How this fixes it permanently (and safely for IPv6-only cellular networks):
 * - If DNS returns only IPv4 or only IPv6 (e.g., IPv6-only 5G/NAT64), addresses are passed
 *   through untouched with zero overhead.
 * - If DNS returns BOTH IPv4 and IPv6, we race one TCP connect to each family in parallel
 *   (2.5s timeout), cache the winning family per active Android [Network] (60s TTL, cleared
 *   immediately on network changes), and place the winning family's addresses first so gRPC
 *   connects immediately while still keeping the other family as fallback.
 */
class HappyEyeballsDnsNameResolverProvider(
    private val delegate: NameResolverProvider,
    private val networkKeyProvider: () -> Long,
    private val probeRunner: (InetSocketAddress, InetSocketAddress) -> PreferredFamily? = ::defaultRaceProbe,
    private val nowMs: () -> Long = System::currentTimeMillis,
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

    internal fun getCachedPreference(networkHandle: Long, host: String, port: Int): PreferredFamily? {
        val key = CacheKey(networkHandle, host, port)
        val entry = preferenceCache[key] ?: return null
        if (nowMs() > entry.expiresAtMs) {
            preferenceCache.remove(key, entry)
            return null
        }
        return entry.family
    }

    internal fun cachePreference(networkHandle: Long, host: String, port: Int, family: PreferredFamily) {
        preferenceCache[CacheKey(networkHandle, host, port)] = CacheEntry(
            family = family,
            expiresAtMs = nowMs() + CACHE_TTL_MS,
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
                    val dual = findDualStackPair(groups)
                    if (dual == null) {
                        listener.onResult(resolutionResult)
                        return
                    }

                    val (v4Addr, v6Addr) = dual
                    val host = targetUri.path?.removePrefix("/")?.ifBlank { inner.serviceAuthority }
                        ?: inner.serviceAuthority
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
                            cachePreference(netKey, host, port, winner)
                            val elapsed = (nowMs() - startMs).coerceAtLeast(0L)
                            runCatching {
                                Log.i(TAG, "Happy Eyeballs [$host:$port] selected $winner in ${elapsed}ms")
                            }
                            val reordered = reorderAddressGroups(groups, winner)
                            listener.onResult(resolutionResult.toBuilder().setAddresses(reordered).build())
                        } else {
                            // Both probes failed (e.g. genuinely offline) — do not cache; pass IPv4-first
                            // so recovery attempts don't stall on blackholed IPv6 first.
                            val fallback = reorderAddressGroups(groups, PreferredFamily.IPV4)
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
        private const val PROBE_TIMEOUT_MS = 2_500
        private const val CACHE_TTL_MS = 60_000L

        private val installed = AtomicBoolean(false)

        private val probeExecutor = Executors.newCachedThreadPool { r ->
            Thread(r, "pawparty-happy-eyeballs").apply { isDaemon = true }
        }

        /**
         * Installs the Happy Eyeballs DNS resolver into gRPC's default [NameResolverRegistry].
         * Safe to call multiple times; only installs once per process.
         */
        fun install(context: Context) {
            if (!installed.compareAndSet(false, true)) return
            runCatching {
                val registry = NameResolverRegistry.getDefaultRegistry()
                val currentDelegate = registry.getProviderForScheme(SCHEME_DNS)
                if (currentDelegate == null || currentDelegate is HappyEyeballsDnsNameResolverProvider) {
                    return
                }

                val appCtx = context.applicationContext
                val cm = appCtx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                val activeNetHandle = AtomicReference<Long>(
                    runCatching { cm?.activeNetwork?.networkHandle ?: 0L }.getOrDefault(0L)
                )

                val provider = HappyEyeballsDnsNameResolverProvider(
                    delegate = currentDelegate,
                    networkKeyProvider = { activeNetHandle.get() },
                )

                cm?.let { manager ->
                    runCatching {
                        manager.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                            override fun onAvailable(network: Network) {
                                activeNetHandle.set(network.networkHandle)
                                provider.clearCache()
                            }

                            override fun onLost(network: Network) {
                                activeNetHandle.set(0L)
                                provider.clearCache()
                            }

                            override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) {
                                activeNetHandle.set(network.networkHandle)
                                provider.clearCache()
                            }
                        })
                    }
                }

                registry.register(provider)
                Log.i(TAG, "Installed HappyEyeballsDnsNameResolverProvider (priority=6, delegate=${currentDelegate.javaClass.simpleName})")
            }.onFailure { err ->
                installed.set(false)
                runCatching { Log.w(TAG, "Failed to install HappyEyeballsDnsNameResolverProvider", err) }
            }
        }

        /**
         * Returns the first `(Inet4Address, Inet6Address)` socket-address pair found across
         * [groups], or `null` if the resolution result is single-stack (IPv4-only or IPv6-only).
         */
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

        /**
         * Reorders [groups] so all addresses matching [preferred] come first while preserving
         * each [EquivalentAddressGroup]'s [io.grpc.Attributes] and keeping non-preferred addresses
         * as fallback at the end.
         */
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

        /**
         * Races a TCP connect to [v4Addr] and [v6Addr] in parallel and returns whichever family
         * establishes a connection first, immediately closing the losing socket so no threads or
         * file descriptors hang in `SYN-SENT`.
         */
        internal fun defaultRaceProbe(
            v4Addr: InetSocketAddress,
            v6Addr: InetSocketAddress,
        ): PreferredFamily? {
            val winner = AtomicReference<PreferredFamily?>(null)
            val done = CountDownLatch(1)
            val finished = AtomicInteger(0)
            val v4Socket = Socket()
            val v6Socket = Socket()

            fun launchProbe(socket: Socket, otherSocket: Socket, addr: InetSocketAddress, family: PreferredFamily) {
                probeExecutor.execute {
                    try {
                        socket.connect(addr, PROBE_TIMEOUT_MS)
                        if (winner.compareAndSet(null, family)) {
                            done.countDown()
                            // Abort the losing socket immediately so it doesn't sit in SYN-SENT.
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

            runCatching { done.await((PROBE_TIMEOUT_MS + 300).toLong(), TimeUnit.MILLISECONDS) }
            runCatching { v4Socket.close() }
            runCatching { v6Socket.close() }
            return winner.get()
        }
    }
}
