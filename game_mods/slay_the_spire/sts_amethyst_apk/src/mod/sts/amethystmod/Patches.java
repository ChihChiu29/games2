package sts.amethystmod;

import com.badlogic.gdx.graphics.g2d.SpriteBatch;
import com.evacipated.cardcrawl.modthespire.lib.ByRef;
import com.evacipated.cardcrawl.modthespire.lib.SpirePatch;
import com.evacipated.cardcrawl.modthespire.lib.SpirePostfixPatch;
import com.evacipated.cardcrawl.modthespire.lib.SpirePrefixPatch;
import com.evacipated.cardcrawl.modthespire.lib.SpireReturn;
import com.megacrit.cardcrawl.cards.AbstractCard;
import com.megacrit.cardcrawl.characters.AbstractPlayer;
import com.megacrit.cardcrawl.core.CardCrawlGame;
import com.megacrit.cardcrawl.core.EnergyManager;
import com.megacrit.cardcrawl.core.Settings;
import com.megacrit.cardcrawl.dungeons.AbstractDungeon;
import com.megacrit.cardcrawl.helpers.TipTracker;
import com.megacrit.cardcrawl.rooms.CampfireUI;
import com.megacrit.cardcrawl.rooms.TreasureRoomBoss;
import com.megacrit.cardcrawl.screens.CharSelectInfo;
import com.megacrit.cardcrawl.screens.charSelect.CharacterSelectScreen;
import com.megacrit.cardcrawl.screens.mainMenu.MainMenuPanelButton;
import com.megacrit.cardcrawl.screens.mainMenu.MenuPanelScreen;
import com.megacrit.cardcrawl.shop.ShopScreen;
import com.megacrit.cardcrawl.ui.buttons.ProceedButton;
import com.megacrit.cardcrawl.ui.panels.TopPanel;
import com.megacrit.cardcrawl.unlock.UnlockTracker;
import com.megacrit.cardcrawl.vfx.campfire.CampfireSleepEffect;
import com.megacrit.cardcrawl.vfx.campfire.CampfireSmithEffect;

import java.util.ArrayList;

public final class Patches {

    @SpirePatch(clz = AbstractPlayer.class, method = "gainGold")
    public static class GoldPatch {
        @SpirePrefixPatch
        public static void prefix(AbstractPlayer __instance, @ByRef int[] amount) {
            amount[0] = AscensionClimbQoL.scaleForPlayer(__instance, amount[0]);
        }
    }

    @SpirePatch(clz = AbstractPlayer.class, method = "initializeClass")
    public static class InitPlayerPatch {
        @SpirePostfixPatch
        public static void postfix(
            AbstractPlayer __instance,
            String imgUrl, String shoulder2ImgUrl, String shouldImgUrl, String corpseImgUrl,
            CharSelectInfo info, float hb_x, float hb_y, float hb_w, float hb_h, EnergyManager energy
        ) {
            AscensionClimbQoL.onInitPlayer(__instance);
        }
    }

    @SpirePatch(clz = TopPanel.class, method = "setPlayerName")
    public static class TopPanelFloorXPatch {
        @SpirePostfixPatch
        public static void postfix(TopPanel __instance) {
            AscensionClimbQoL.onTopPanelSetPlayerName(__instance);
        }
    }

    @SpirePatch(clz = ShopScreen.class, method = "init")
    public static class ShopInitPatch {
        @SpirePostfixPatch
        public static void postfix(ShopScreen __instance, ArrayList<AbstractCard> coloredCards, ArrayList<AbstractCard> colorlessCards) {
            AscensionClimbQoL.onShopInit(__instance);
        }
    }

    @SpirePatch(clz = ShopScreen.class, method = "purgeCard")
    public static class ShopPurgeCostPatch {
        @SpirePostfixPatch
        public static void postfix() {
            AscensionClimbQoL.onShopPurgeCardPostfix();
        }
    }

    @SpirePatch(clz = ShopScreen.class, method = "updatePurge")
    public static class ShopUpdatePurgePatch {
        private static boolean wasAvail = false;

        @SpirePrefixPatch
        public static void prefix(ShopScreen __instance) {
            wasAvail = __instance.purgeAvailable;
        }

        @SpirePostfixPatch
        public static void postfix(ShopScreen __instance) {
            AscensionClimbQoL.onShopUpdatePurgePostfix(__instance, wasAvail);
        }
    }

    @SpirePatch(clz = CampfireUI.class, method = SpirePatch.CONSTRUCTOR)
    public static class CampfireInitPatch {
        @SpirePostfixPatch
        public static void postfix(CampfireUI __instance) {
            AscensionClimbQoL.onCampfireInit();
        }
    }

    @SpirePatch(clz = CampfireUI.class, method = "update")
    public static class CampfireUpdatePatch {
        @SpirePostfixPatch
        public static void postfix(CampfireUI __instance) {
            AscensionClimbQoL.onCampfireUIUpdate(__instance);
        }
    }

    @SpirePatch(clz = CampfireSleepEffect.class, method = "update")
    public static class CampfireSleepUpdatePatch {
        private static boolean wasDone = false;

        @SpirePrefixPatch
        public static void prefix(CampfireSleepEffect __instance) {
            wasDone = __instance.isDone;
        }

        @SpirePostfixPatch
        public static void postfix(CampfireSleepEffect __instance) {
            if (!wasDone && __instance.isDone) {
                AscensionClimbQoL.onCampfireActionComplete();
            }
        }
    }

    @SpirePatch(clz = CampfireSmithEffect.class, method = "update")
    public static class CampfireSmithUpdatePatch {
        private static boolean wasDone = false;

        @SpirePrefixPatch
        public static void prefix(CampfireSmithEffect __instance) {
            wasDone = __instance.isDone;
            if (!AbstractDungeon.isScreenUp && AbstractDungeon.gridSelectScreen != null &&
                !AbstractDungeon.gridSelectScreen.selectedCards.isEmpty()) {
                AscensionClimbQoL.markSmithUpgraded(__instance);
            }
        }

        @SpirePostfixPatch
        public static void postfix(CampfireSmithEffect __instance) {
            if (!wasDone && __instance.isDone) {
                if (AscensionClimbQoL.consumeSmithUpgraded(__instance)) {
                    AscensionClimbQoL.onCampfireActionComplete();
                }
            }
        }
    }

    @SpirePatch(clz = TipTracker.class, method = "refresh")
    public static class TipRefreshPatch {
        @SpirePostfixPatch
        public static void postfix() {
            AscensionClimbQoL.onTipTrackerRefresh();
        }
    }

    @SpirePatch(clz = TipTracker.class, method = "reset")
    public static class TipResetPatch {
        @SpirePostfixPatch
        public static void postfix() {
            TipTracker.refresh();
        }
    }

    @SpirePatch(clz = UnlockTracker.class, method = "isCharacterLocked")
    public static class UnlockCharPatch {
        @SpirePrefixPatch
        public static SpireReturn<Boolean> prefix(String key) {
            return SpireReturn.Return(Boolean.FALSE);
        }
    }

    @SpirePatch(clz = MenuPanelScreen.class, method = "initializePanels")
    public static class MenuPanelsPatch {
        @SpirePostfixPatch
        public static void postfix(MenuPanelScreen __instance) {
            AscensionClimbQoL.onMenuInitializePanels(__instance);
        }
    }

    @SpirePatch(clz = MainMenuPanelButton.class, method = "buttonEffect")
    public static class PanelButtonClickPatch {
        @SpirePrefixPatch
        public static void prefix(MainMenuPanelButton __instance) {
            AscensionClimbQoL.onPanelButtonClick(__instance);
        }
    }

    @SpirePatch(clz = CharacterSelectScreen.class, method = "updateAscensionToggle")
    public static class CharSelectAscPatch {
        @SpirePrefixPatch
        public static SpireReturn<Void> prefix(CharacterSelectScreen __instance) {
            if (AscensionClimbQoL.inAscensionClimbSelect) {
                AscensionClimbQoL.updateClimbOptions(__instance);
                return SpireReturn.Return(null);
            }
            return SpireReturn.Continue();
        }
    }

    @SpirePatch(clz = CharacterSelectScreen.class, method = "updateButtons")
    public static class CharSelectButtonsPatch {
        @SpirePostfixPatch
        public static void postfix(CharacterSelectScreen __instance) {
            AscensionClimbQoL.onCharSelectAfterUpdateButtons(__instance);
        }
    }

    @SpirePatch(clz = CharacterSelectScreen.class, method = "render")
    public static class CharSelectRenderPatch {
        @SpirePostfixPatch
        public static void postfix(CharacterSelectScreen __instance, SpriteBatch sb) {
            AscensionClimbQoL.onCharSelectRender(__instance, sb);
        }
    }

    @SpirePatch(clz = com.megacrit.cardcrawl.rooms.AbstractRoom.class, method = "update")
    public static class AbstractRoomEndlessPatch {
        private static boolean pushedEndless = false;

        @SpirePrefixPatch
        public static void prefix(com.megacrit.cardcrawl.rooms.AbstractRoom __instance) {
            pushedEndless = false;
            if (AscensionClimbQoL.shouldLoopClimb()
                    && (CardCrawlGame.dungeon instanceof com.megacrit.cardcrawl.dungeons.TheBeyond)) {
                Settings.isEndless = true;
                pushedEndless = true;
            }
        }

        @SpirePostfixPatch
        public static void postfix(com.megacrit.cardcrawl.rooms.AbstractRoom __instance) {
            if (pushedEndless) {
                Settings.isEndless = false;
                pushedEndless = false;
            }
        }
    }

    @SpirePatch(clz = ProceedButton.class, method = "update")
    public static class ProceedEndlessPatch {
        private static boolean pushedEndless = false;

        @SpirePrefixPatch
        public static void prefix(ProceedButton __instance) {
            pushedEndless = false;
            if (AscensionClimbQoL.shouldLoopClimb()) {
                Settings.isEndless = true;
                pushedEndless = true;
            }
        }

        @SpirePostfixPatch
        public static void postfix(ProceedButton __instance) {
            if (pushedEndless) {
                Settings.isEndless = false;
                pushedEndless = false;
            }
        }
    }

    @SpirePatch(clz = TreasureRoomBoss.class, method = "getNextDungeonName")
    public static class BossNextDungeonEndlessPatch {
        private static boolean pushedEndless = false;

        @SpirePrefixPatch
        public static void prefix(TreasureRoomBoss __instance) {
            pushedEndless = false;
            if (AscensionClimbQoL.shouldLoopClimb()) {
                Settings.isEndless = true;
                pushedEndless = true;
            }
        }

        @SpirePostfixPatch
        public static String postfix(String __result, TreasureRoomBoss __instance) {
            if (pushedEndless) {
                Settings.isEndless = false;
                pushedEndless = false;
            }
            return __result;
        }
    }

    @SpirePatch(clz = CardCrawlGame.class, method = "getDungeon", paramtypez = { String.class, AbstractPlayer.class })
    public static class GetDungeonPatch {
        @SpirePrefixPatch
        public static void prefix(CardCrawlGame __instance, String key, AbstractPlayer p) {
            AscensionClimbQoL.onGetDungeon(key, p);
        }
    }

    @SpirePatch(clz = CardCrawlGame.class, method = "loadPlayerSave")
    public static class LoadSavePatch {
        @SpirePostfixPatch
        public static void postfix(CardCrawlGame __instance, AbstractPlayer p) {
            AscensionClimbQoL.onLoadPlayerSave();
        }
    }
}
