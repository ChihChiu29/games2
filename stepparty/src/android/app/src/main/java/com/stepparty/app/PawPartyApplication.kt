package com.stepparty.app

import android.app.Application
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.shell.MainReactPackage
import com.facebook.react.soloader.OpenSourceMergedSoMapping
import com.facebook.soloader.SoLoader
import com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider
import com.stepparty.app.ota.OtaBundleManager
import com.stepparty.app.rn.PawPartyNativePackage

/**
 * PawParty v4 Application shell: initializes React Native + Hermes and resolves
 * either a verified OTA JS bundle from [OtaBundleManager] or the APK's built-in
 * `assets://index.android.bundle`.
 */
class PawPartyApplication : Application(), ReactApplication {

    override val reactNativeHost: ReactNativeHost = object : ReactNativeHost(this) {
        override fun getUseDeveloperSupport(): Boolean = false

        override fun getPackages(): List<ReactPackage> = listOf(
            MainReactPackage(),
            PawPartyNativePackage(),
        )

        override fun getJSMainModuleName(): String = "index"

        override fun getBundleAssetName(): String = "index.android.bundle"

        override fun getJSBundleFile(): String? =
            OtaBundleManager.resolveJsBundleFilePath(this@PawPartyApplication)
    }

    override fun onCreate() {
        super.onCreate()
        HappyEyeballsDnsNameResolverProvider.install(this)
        SoLoader.init(this, OpenSourceMergedSoMapping)
    }
}
