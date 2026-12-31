package com.stepparty.app.net

import io.grpc.Attributes
import io.grpc.EquivalentAddressGroup
import io.grpc.NameResolver
import io.grpc.NameResolverProvider
import io.grpc.Status
import okhttp3.Dns
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.URI
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

class HappyEyeballsDnsNameResolverProviderTest {

    private fun v4(ip: String, port: Int = 443): InetSocketAddress =
        InetSocketAddress(InetAddress.getByName(ip), port)

    private fun v6(ip: String, port: Int = 443): InetSocketAddress =
        InetSocketAddress(InetAddress.getByName(ip), port)

    @Test
    fun singleStackIpv6OnlyPassesThroughUntouched() {
        val groups = listOf(
            EquivalentAddressGroup(v6("2607:f8b0:4002:c10::5f")),
            EquivalentAddressGroup(v6("2607:f8b0:4002:c10::60")),
        )
        assertNull(HappyEyeballsDnsNameResolverProvider.findDualStackPair(groups))
    }

    @Test
    fun singleStackIpv4OnlyPassesThroughUntouched() {
        val groups = listOf(
            EquivalentAddressGroup(v4("74.125.21.95")),
            EquivalentAddressGroup(v4("74.125.21.96")),
        )
        assertNull(HappyEyeballsDnsNameResolverProvider.findDualStackPair(groups))
    }

    @Test
    fun dualStackReordersPreferredFamilyFirstAndKeepsFallback() {
        val attrV6 = Attributes.newBuilder().set(Attributes.Key.create<String>("k"), "v6").build()
        val attrV4 = Attributes.newBuilder().set(Attributes.Key.create<String>("k"), "v4").build()
        val groups = listOf(
            EquivalentAddressGroup(listOf(v6("2607:f8b0:4002:c10::5f")), attrV6),
            EquivalentAddressGroup(listOf(v4("74.125.21.95")), attrV4),
            EquivalentAddressGroup(listOf(v6("2607:f8b0:4002:c10::60")), attrV6),
        )

        val pair = HappyEyeballsDnsNameResolverProvider.findDualStackPair(groups)
        assertNotNull(pair)
        assertTrue(pair!!.first.address is Inet4Address)
        assertTrue(pair.second.address is Inet6Address)

        val v4First = HappyEyeballsDnsNameResolverProvider.reorderAddressGroups(
            groups,
            HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV4,
        )
        assertEquals(3, v4First.size)
        assertTrue((v4First[0].addresses[0] as InetSocketAddress).address is Inet4Address)
        assertEquals(attrV4, v4First[0].attributes)
        assertTrue((v4First[1].addresses[0] as InetSocketAddress).address is Inet6Address)
        assertTrue((v4First[2].addresses[0] as InetSocketAddress).address is Inet6Address)

        val v6First = HappyEyeballsDnsNameResolverProvider.reorderAddressGroups(
            groups,
            HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV6,
        )
        assertEquals(3, v6First.size)
        assertTrue((v6First[0].addresses[0] as InetSocketAddress).address is Inet6Address)
        assertTrue((v6First[1].addresses[0] as InetSocketAddress).address is Inet6Address)
        assertTrue((v6First[2].addresses[0] as InetSocketAddress).address is Inet4Address)
    }

    @Test
    fun resolverCachesWinnerPerNetworkAndInvalidatesOnNetworkChange() {
        val probeCalls = AtomicInteger(0)
        val currentNet = AtomicReference(100L)
        val fakeDelegate = object : NameResolverProvider() {
            override fun isAvailable(): Boolean = true
            override fun priority(): Int = 5
            override fun getDefaultScheme(): String = "dns"
            override fun newNameResolver(targetUri: URI, args: NameResolver.Args): NameResolver {
                return object : NameResolver() {
                    private var listener: Listener2? = null
                    override fun getServiceAuthority(): String = "firestore.googleapis.com:443"
                    override fun shutdown() {}
                    override fun start(listener: Listener2) {
                        this.listener = listener
                        emit()
                    }
                    override fun refresh() {
                        emit()
                    }
                    private fun emit() {
                        val res = ResolutionResult.newBuilder()
                            .setAddresses(
                                listOf(
                                    EquivalentAddressGroup(v6("2607:f8b0:4002:c10::5f")),
                                    EquivalentAddressGroup(v4("74.125.21.95")),
                                )
                            )
                            .build()
                        listener?.onResult(res)
                    }
                }
            }
        }

        val provider = HappyEyeballsDnsNameResolverProvider(
            delegate = fakeDelegate,
            networkKeyProvider = { currentNet.get() },
            probeRunner = { _, _ ->
                probeCalls.incrementAndGet()
                HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV4
            },
        )

        val resolver = provider.newNameResolver(
            URI.create("dns:///firestore.googleapis.com:443"),
            dummyArgs(),
        )
        assertNotNull(resolver)

        val firstLatch = CountDownLatch(1)
        val lastResult = AtomicReference<NameResolver.ResolutionResult>()
        resolver!!.start(object : NameResolver.Listener2() {
            override fun onResult(resolutionResult: NameResolver.ResolutionResult) {
                lastResult.set(resolutionResult)
                firstLatch.countDown()
            }
            override fun onError(error: Status) {}
        })

        assertTrue(firstLatch.await(2, TimeUnit.SECONDS))
        assertEquals(1, probeCalls.get())
        assertTrue(
            (lastResult.get().addresses[0].addresses[0] as InetSocketAddress).address is Inet4Address
        )

        // Second refresh on same network should hit cache (no extra probe).
        resolver.refresh()
        assertEquals(1, probeCalls.get())

        // Switching networks invalidates cache and triggers a fresh probe.
        currentNet.set(200L)
        provider.clearCache()
        val secondLatch = CountDownLatch(1)
        val resolver2 = provider.newNameResolver(
            URI.create("dns:///firestore.googleapis.com:443"),
            dummyArgs(),
        )!!
        resolver2.start(object : NameResolver.Listener2() {
            override fun onResult(resolutionResult: NameResolver.ResolutionResult) {
                secondLatch.countDown()
            }
            override fun onError(error: Status) {}
        })
        assertTrue(secondLatch.await(2, TimeUnit.SECONDS))
        assertEquals(2, probeCalls.get())
    }

    @Test
    fun okHttpDnsReordersDualStackCoalescesProbesAndPassesThroughSingleStack() {
        val probeCalls = AtomicInteger(0)
        val currentNet = AtomicReference(100L)
        val fakeDelegate = object : Dns {
            override fun lookup(hostname: String): List<InetAddress> = when (hostname) {
                "ipv6only.example" -> listOf(InetAddress.getByName("2606:50c0:8001::154"))
                else -> listOf(
                    InetAddress.getByName("2606:50c0:8001::154"),
                    InetAddress.getByName("2606:50c0:8002::154"),
                    InetAddress.getByName("185.199.109.133"),
                )
            }
        }
        val okDns = HappyEyeballsOkHttpDns(
            delegate = fakeDelegate,
            networkKeyProvider = { currentNet.get() },
            probeRunner = { _, _ ->
                probeCalls.incrementAndGet()
                HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV4
            },
        )

        // Single-stack IPv6-only passes through without probing.
        val v6Only = okDns.lookup("ipv6only.example")
        assertEquals(1, v6Only.size)
        assertTrue(v6Only[0] is Inet6Address)
        assertEquals(0, probeCalls.get())

        // Dual-stack places winning IPv4 first and keeps IPv6 fallback at end.
        val dual = okDns.lookup("raw.githubusercontent.com")
        assertEquals(3, dual.size)
        assertTrue(dual[0] is Inet4Address)
        assertTrue(dual[1] is Inet6Address)
        assertTrue(dual[2] is Inet6Address)
        assertEquals(1, probeCalls.get())

        // Second lookup hits cache on same network.
        val cached = okDns.lookup("raw.githubusercontent.com")
        assertTrue(cached[0] is Inet4Address)
        assertEquals(1, probeCalls.get())

        // Network change clears cache and re-probes.
        currentNet.set(200L)
        okDns.clearCache()
        okDns.lookup("raw.githubusercontent.com")
        assertEquals(2, probeCalls.get())
    }

    @Test
    fun networkPolicyModeMatchingAndOtaPolicyOverridesWorkAcrossOkHttpAndGrpc() {
        val policyRef = AtomicReference(
            NetworkPolicy(
                mode = IpFamilyMode.HAPPY_EYEBALLS,
                hostOverrides = mapOf(
                    "*.githubusercontent.com" to IpFamilyMode.IPV4_FIRST,
                    "strict.githubusercontent.com" to IpFamilyMode.IPV4_ONLY,
                    "system.example.com" to IpFamilyMode.SYSTEM,
                ),
                probeTimeoutMs = 1_200,
                cacheTtlMs = 30_000L,
            )
        )

        // Exact host overrides wildcard; wildcard overrides global mode.
        assertEquals(IpFamilyMode.IPV4_FIRST, policyRef.get().modeForHost("raw.githubusercontent.com"))
        assertEquals(IpFamilyMode.IPV4_ONLY, policyRef.get().modeForHost("strict.githubusercontent.com"))
        assertEquals(IpFamilyMode.SYSTEM, policyRef.get().modeForHost("system.example.com"))
        assertEquals(IpFamilyMode.HAPPY_EYEBALLS, policyRef.get().modeForHost("firestore.googleapis.com"))

        // OkHttp honors per-host modes without probing when non-Happy-Eyeballs.
        val probeCalls = AtomicInteger(0)
        val fakeDelegate = object : Dns {
            override fun lookup(hostname: String): List<InetAddress> = listOf(
                InetAddress.getByName("2606:50c0:8001::154"),
                InetAddress.getByName("185.199.109.133"),
            )
        }
        val okDns = HappyEyeballsOkHttpDns(
            delegate = fakeDelegate,
            networkKeyProvider = { 1L },
            probeRunner = { _, _ ->
                probeCalls.incrementAndGet()
                HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV6
            },
            policyProvider = { policyRef.get() },
        )

        // Wildcard IPV4_FIRST puts IPv4 first with 0 probes.
        val v4First = okDns.lookup("raw.githubusercontent.com")
        assertEquals(2, v4First.size)
        assertTrue(v4First[0] is Inet4Address)
        assertTrue(v4First[1] is Inet6Address)
        assertEquals(0, probeCalls.get())

        // Exact IPV4_ONLY filters out IPv6.
        val v4Only = okDns.lookup("strict.githubusercontent.com")
        assertEquals(1, v4Only.size)
        assertTrue(v4Only[0] is Inet4Address)
        assertEquals(0, probeCalls.get())

        // SYSTEM bypass keeps original OS order (IPv6 first) with 0 probes.
        val sysOrder = okDns.lookup("system.example.com")
        assertEquals(2, sysOrder.size)
        assertTrue(sysOrder[0] is Inet6Address)
        assertEquals(0, probeCalls.get())

        // Live policy switch to IPV6_FIRST takes effect immediately on next lookup.
        policyRef.set(NetworkPolicy(mode = IpFamilyMode.IPV6_FIRST))
        val v6First = okDns.lookup("raw.githubusercontent.com")
        assertTrue(v6First[0] is Inet6Address)
        assertTrue(v6First[1] is Inet4Address)
        assertEquals(0, probeCalls.get())
    }

    @Test
    fun networkPolicyJsonPatchClampingAndReset() {
        val base = NetworkPolicy.DEFAULT
        val patched = NetworkPolicy.fromJsonString(
            """{"mode":"ipv4_first","probeTimeoutMs":50,"cacheTtlMs":99999999,"hostOverrides":{"*.GitHubUserContent.com":"ipv4_only"}}""",
            base,
        )
        assertEquals(IpFamilyMode.IPV4_FIRST, patched.mode)
        assertEquals(250, patched.probeTimeoutMs)
        assertEquals(3_600_000L, patched.cacheTtlMs)
        assertEquals(IpFamilyMode.IPV4_ONLY, patched.modeForHost("raw.githubusercontent.com"))

        // Round-trip through toJsonString()
        val roundTripped = NetworkPolicy.fromJsonString(patched.toJsonString(), NetworkPolicy.DEFAULT)
        assertEquals(patched, roundTripped)

        val reset = NetworkPolicy.fromJsonString("""{"reset":true}""", patched)
        assertEquals(NetworkPolicy.DEFAULT, reset)
    }

    @Test
    fun otaFcmTemplatesResolveLocalizedPlaceholdersWithEnglishFallback() {
        val json = """
            {
              "postcard": {
                "zh": { "title": "✉️ {fromName} 寄來了明信片！", "body": "{preview}" },
                "en": { "title": "Postcard from {fromName}", "body": "Note: {preview}" }
              }
            }
        """.trimIndent()
        val zh = com.stepparty.app.notifications.PawPartyNotificationHelper.resolveOtaTemplate(
            json,
            "postcard",
            com.stepparty.app.ui.theme.AppLanguage.ZH,
            "Kappa",
            "新年快樂",
        )
        assertEquals("✉️ Kappa 寄來了明信片！" to "新年快樂", zh)

        // KO falls back to EN
        val ko = com.stepparty.app.notifications.PawPartyNotificationHelper.resolveOtaTemplate(
            json,
            "postcard",
            com.stepparty.app.ui.theme.AppLanguage.KO,
            "Kappa",
            "Happy New Year",
        )
        assertEquals("Postcard from Kappa" to "Note: Happy New Year", ko)

        // JsonNull body falls back to preview (never literal "null"); JsonNull title returns null
        val nullJson = """
            {
              "cheer": {
                "en": { "title": "👏 {fromName} cheered!", "body": null }
              },
              "broken": {
                "en": { "title": null, "body": "ignored" }
              }
            }
        """.trimIndent()
        val nullBody = com.stepparty.app.notifications.PawPartyNotificationHelper.resolveOtaTemplate(
            nullJson,
            "cheer",
            com.stepparty.app.ui.theme.AppLanguage.EN,
            "Kappa",
            "+0.1♥",
        )
        assertEquals("👏 Kappa cheered!" to "+0.1♥", nullBody)
        val nullTitle = com.stepparty.app.notifications.PawPartyNotificationHelper.resolveOtaTemplate(
            nullJson,
            "broken",
            com.stepparty.app.ui.theme.AppLanguage.EN,
            "Kappa",
            "fallback",
        )
        assertEquals(null, nullTitle)
    }

    @Test
    fun grpcHostOverridesStripPortFromTargetUri() {
        val v6First = listOf(
            EquivalentAddressGroup(InetSocketAddress(InetAddress.getByName("2607:f8b0:4005:80b::200a"), 443)),
            EquivalentAddressGroup(InetSocketAddress(InetAddress.getByName("142.250.190.74"), 443)),
        )
        val fakeDelegate = object : NameResolverProvider() {
            override fun isAvailable() = true
            override fun priority() = 5
            override fun getDefaultScheme() = "dns"
            override fun newNameResolver(targetUri: URI, args: NameResolver.Args): NameResolver {
                return object : NameResolver() {
                    override fun getServiceAuthority() = "firestore.googleapis.com:443"
                    override fun shutdown() {}
                    override fun start(listener: Listener2) {
                        listener.onResult(ResolutionResult.newBuilder().setAddresses(v6First).build())
                    }
                }
            }
        }
        val probeCalls = AtomicInteger(0)
        val policy = NetworkPolicy(
            mode = IpFamilyMode.HAPPY_EYEBALLS,
            hostOverrides = mapOf("*.googleapis.com" to IpFamilyMode.IPV4_ONLY),
        )
        val provider = HappyEyeballsDnsNameResolverProvider(
            delegate = fakeDelegate,
            networkKeyProvider = { 1L },
            probeRunner = { _, _ ->
                probeCalls.incrementAndGet()
                HappyEyeballsDnsNameResolverProvider.PreferredFamily.IPV6
            },
            policyProvider = { policy },
        )

        var delivered: List<EquivalentAddressGroup>? = null
        val resolver = provider.newNameResolver(URI.create("dns:///firestore.googleapis.com:443"), dummyArgs())!!
        resolver.start(object : NameResolver.Listener2() {
            override fun onResult(resolutionResult: NameResolver.ResolutionResult) {
                delivered = resolutionResult.addresses
            }
            override fun onError(error: Status) {}
        })

        // Wildcard *.googleapis.com -> IPV4_ONLY must match despite ":443" in URI, with 0 probes.
        assertEquals(0, probeCalls.get())
        assertEquals(1, delivered?.size)
        val addr = (delivered!![0].addresses[0] as InetSocketAddress).address
        assertTrue("Expected IPv4 address only", addr is Inet4Address)
        assertEquals("firestore.googleapis.com", HappyEyeballsDnsNameResolverProvider.stripPort("firestore.googleapis.com:443"))
        assertEquals("::1", HappyEyeballsDnsNameResolverProvider.stripPort("[::1]:443"))
    }

    private fun dummyArgs(): NameResolver.Args {
        val syncCtx = io.grpc.SynchronizationContext { _, _ -> }
        return NameResolver.Args.newBuilder()
            .setDefaultPort(443)
            .setProxyDetector { null }
            .setSynchronizationContext(syncCtx)
            .setServiceConfigParser(object : NameResolver.ServiceConfigParser() {
                override fun parseServiceConfig(rawServiceConfig: Map<String, *>): NameResolver.ConfigOrError =
                    NameResolver.ConfigOrError.fromConfig(emptyMap<String, Any>())
            })
            .build()
    }
}
