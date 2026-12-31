package com.stepparty.app.net

import io.grpc.Attributes
import io.grpc.EquivalentAddressGroup
import io.grpc.NameResolver
import io.grpc.NameResolverProvider
import io.grpc.Status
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
