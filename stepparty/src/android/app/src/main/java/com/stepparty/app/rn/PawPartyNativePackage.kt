package com.stepparty.app.rn

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class PawPartyNativePackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(PawPartyNativeBridgeModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        listOf(
            PawSvgViewManager(),
            PawGradientViewManager(),
            PawBlurViewManager(),
            PawShaderViewManager(),
            PawSpriteViewManager(),
        )
}
