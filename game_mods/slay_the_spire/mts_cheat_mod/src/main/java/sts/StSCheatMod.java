package sts;

import com.badlogic.gdx.graphics.Camera;
import com.badlogic.gdx.math.Matrix4;
import com.badlogic.gdx.math.Rectangle;
import com.badlogic.gdx.scenes.scene2d.utils.ScissorStack;
import com.evacipated.cardcrawl.modthespire.lib.ByRef;
import com.evacipated.cardcrawl.modthespire.lib.SpireInitializer;
import com.evacipated.cardcrawl.modthespire.lib.SpirePatch;
import com.evacipated.cardcrawl.modthespire.lib.SpirePostfixPatch;
import com.evacipated.cardcrawl.modthespire.lib.SpirePrefixPatch;
import com.evacipated.cardcrawl.modthespire.lib.SpireReturn;
import com.megacrit.cardcrawl.characters.AbstractPlayer;
import com.megacrit.cardcrawl.core.CardCrawlGame;
import com.megacrit.cardcrawl.helpers.input.InputHelper;
import com.megacrit.cardcrawl.ui.panels.TopPanel;

@SpireInitializer
public class StSCheatMod {
    public static void initialize() {
        GoldMod.init();
    }

    @SpirePatch(clz = AbstractPlayer.class, method = "gainGold")
    public static class GainGoldPatch {
        @SpirePrefixPatch
        public static void Prefix(AbstractPlayer __instance, @ByRef int[] amount) {
            amount[0] = GoldMod.scale(amount[0]);
        }
    }

    @SpirePatch(clz = AbstractPlayer.class, method = "initializeClass")
    public static class InitClassPatch {
        @SpirePostfixPatch
        public static void Postfix(AbstractPlayer __instance) {
            GoldMod.onInitPlayer(__instance);
        }
    }

    @SpirePatch(clz = TopPanel.class, method = "setPlayerName")
    public static class TopPanelFloorXPatch {
        @SpirePostfixPatch
        public static void Postfix(TopPanel __instance) {
            GoldMod.onTopPanelSetPlayerName(__instance);
        }
    }

    @SpirePatch(clz = CardCrawlGame.class, method = "resize")
    public static class ResizePatch {
        @SpirePostfixPatch
        public static void Postfix(CardCrawlGame __instance, int width, int height) {
            GoldMod.onResize(width, height);
        }
    }

    @SpirePatch(clz = InputHelper.class, method = "updateFirst")
    public static class MousePatch {
        @SpirePostfixPatch
        public static void Postfix() {
            GoldMod.fixMouse();
        }
    }

    @SpirePatch(
        clz = ScissorStack.class,
        method = "calculateScissors",
        paramtypez = { Camera.class, Matrix4.class, Rectangle.class, Rectangle.class }
    )
    public static class ScissorViewportPatch {
        @SpirePrefixPatch
        public static SpireReturn<Void> Prefix(
                Camera camera, Matrix4 batchTransform, Rectangle area, Rectangle scissor) {
            if (GoldMod.calculateScissorsForViewport(camera, batchTransform, area, scissor)) {
                return SpireReturn.Return(null);
            }
            return SpireReturn.Continue();
        }
    }

    @SpirePatch(
        cls = "com.megacrit.cardcrawl.desktop.DesktopLauncher",
        method = "loadSettings",
        optional = true
    )
    public static class ResizableWindowPatch {
        @SpirePostfixPatch
        public static void Postfix(Object config) {
            try {
                config.getClass().getField("resizable").setBoolean(config, true);
            } catch (Throwable ignored) {
            }
        }
    }
}
