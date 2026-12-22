package sts.amethystmod;

import com.badlogic.gdx.graphics.Color;
import com.badlogic.gdx.graphics.g2d.SpriteBatch;
import com.badlogic.gdx.math.MathUtils;
import com.evacipated.cardcrawl.modthespire.lib.SpireInitializer;
import com.megacrit.cardcrawl.cards.CardGroup;
import com.megacrit.cardcrawl.characters.AbstractPlayer;
import com.megacrit.cardcrawl.core.CardCrawlGame;
import com.megacrit.cardcrawl.core.Settings;
import com.megacrit.cardcrawl.dungeons.AbstractDungeon;
import com.megacrit.cardcrawl.helpers.FontHelper;
import com.megacrit.cardcrawl.helpers.Hitbox;
import com.megacrit.cardcrawl.helpers.ImageMaster;
import com.megacrit.cardcrawl.helpers.ModHelper;
import com.megacrit.cardcrawl.helpers.TipTracker;
import com.megacrit.cardcrawl.helpers.input.InputHelper;
import com.megacrit.cardcrawl.potions.PotionSlot;
import com.megacrit.cardcrawl.relics.AbstractRelic;
import com.megacrit.cardcrawl.rooms.AbstractRoom;
import com.megacrit.cardcrawl.rooms.CampfireUI;
import com.megacrit.cardcrawl.rooms.RestRoom;
import com.megacrit.cardcrawl.screens.charSelect.CharacterSelectScreen;
import com.megacrit.cardcrawl.screens.mainMenu.MainMenuPanelButton;
import com.megacrit.cardcrawl.screens.mainMenu.MenuPanelScreen;
import com.megacrit.cardcrawl.shop.ShopScreen;
import com.megacrit.cardcrawl.ui.buttons.ProceedButton;
import com.megacrit.cardcrawl.ui.campfire.AbstractCampfireOption;
import com.megacrit.cardcrawl.ui.campfire.SmithOption;
import com.megacrit.cardcrawl.ui.panels.TopPanel;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

/**
 * ModTheSpire mod for Slay the Amethyst (Android) & PC ModTheSpire:
 *   - Ascension Climb ("Ascension 0 to 20, nonstop.") with Diverse & Colorless toggles
 *   - All 4 characters & Play modes (Daily + Custom) unlocked (cards/relics untouched)
 *   - 5x Gold, 5 starting potion slots (+TopPanel floorX shift for 7 slots), 6 cards/turn
 *   - Unlimited flat 75g Shop Card Removal (SOLD OUT when 0 removable cards remain)
 *   - 3x Rest/Smith per Rest Site (Dream Catcher / Coffee Dripper / Smith cancel hardened)
 *   - All 11 FTUE tutorial popups disabled (persists across Reset Tutorials)
 */
@SpireInitializer
public final class AscensionClimbQoL {
    public static final String MOD_VERSION = "1.2.0";
    public static final String CLIMB_MOD_ID = "AscensionClimb";
    public static final String CLIMB_TITLE = "Ascension Climb";
    public static final String CLIMB_DESC = "Ascension 0 to 20, nonstop.";

    public static int goldMultiplier = 5;
    public static int startingPotionSlots = 5;
    public static int cardsPerTurn = 6;
    public static int campfireUses = 3;
    public static boolean unlimitedFlatPurge = true;
    public static boolean disableTutorial = true;

    private static final String[] FTUE_KEYS = new String[] {
        TipTracker.NO_FTUE_CHECK, TipTracker.COMBAT_TIP, TipTracker.BLOCK_TIP,
        TipTracker.POWER_TIP, TipTracker.M_POWER_TIP, TipTracker.ENERGY_USE_TIP,
        TipTracker.SHUFFLE_TIP, TipTracker.POTION_TIP, TipTracker.CARD_REWARD_TIP,
        TipTracker.INTENT_TIP, TipTracker.RELIC_TIP
    };

    // Campfire multi-use state
    private static int campfireUsesLeft = 0;
    private static int campfireUsesDone = 0;
    private static boolean campfirePendingReopen = false;
    private static int lastCampfireDeckSize = -1;
    private static final Set<Object> UPGRADED_SMITH_EFFECTS =
        Collections.newSetFromMap(new IdentityHashMap<Object, Boolean>());

    // Ascension Climb UI/run state
    public static boolean inAscensionClimbSelect = false;
    public static boolean climbDiverse = true;
    public static boolean climbColorless = true;
    private static boolean climbConfirmApplied = false;
    private static MainMenuPanelButton climbPanelBtn = null;
    private static Hitbox diverseHb = null;
    private static Hitbox colorlessHb = null;

    // Reflection caches
    private static boolean reflReady = false;
    private static Field fTopPanelPotionX;
    private static Field fTopPanelFloorX;
    private static Field fCampfireButtons;
    private static Field fCampfireTouchOption;
    private static Method mSmithUpdateUsability;
    private static Field fPanelHeader;
    private static Field fPanelDesc;
    private static Field fPanelPortrait;
    private static Field fPanelBg;
    private static Field fPanelHb;
    private static Field fPanelResult;
    private static Field fMenuScreen;
    private static Field fCharAnySelected;
    private static Field fCharAscUnlocked;
    private static Field fShopPurgeAvailable;

    public static void initialize() {
        ensureReflection();
    }

    private static void ensureReflection() {
        if (reflReady) return;
        reflReady = true;
        fTopPanelPotionX = getField(TopPanel.class, "potionX");
        fTopPanelFloorX = getField(TopPanel.class, "floorX");
        fCampfireButtons = getField(CampfireUI.class, "buttons");
        fCampfireTouchOption = getField(CampfireUI.class, "touchOption");
        mSmithUpdateUsability = getMethod(SmithOption.class, "updateUsability", boolean.class);
        fPanelHeader = getField(MainMenuPanelButton.class, "header");
        fPanelDesc = getField(MainMenuPanelButton.class, "description");
        fPanelPortrait = getField(MainMenuPanelButton.class, "portraitImg");
        fPanelBg = getField(MainMenuPanelButton.class, "panelImg");
        fPanelHb = getField(MainMenuPanelButton.class, "hb");
        fPanelResult = getField(MainMenuPanelButton.class, "result");
        fMenuScreen = getField(MenuPanelScreen.class, "screen");
        fCharAnySelected = getField(CharacterSelectScreen.class, "anySelected");
        fCharAscUnlocked = getField(CharacterSelectScreen.class, "isAscensionModeUnlocked");
        fShopPurgeAvailable = getField(ShopScreen.class, "purgeAvailable");
    }

    private static Field getField(Class<?> cls, String name) {
        try {
            Field f = cls.getDeclaredField(name);
            f.setAccessible(true);
            return f;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Method getMethod(Class<?> cls, String name, Class<?>... params) {
        try {
            Method m = cls.getDeclaredMethod(name, params);
            m.setAccessible(true);
            return m;
        } catch (Throwable ignored) {
            return null;
        }
    }

    // ---- 1. Gold, Potions, Draw, TopPanel floorX ----

    public static int scaleForPlayer(AbstractPlayer p, int amount) {
        if (amount <= 0) return amount;
        long scaled = (long) amount * (long) goldMultiplier;
        if (scaled > Integer.MAX_VALUE) scaled = Integer.MAX_VALUE;
        int res = (int) scaled;
        int curGold = (p != null && p.gold > 0) ? p.gold : 0;
        int curGained = (CardCrawlGame.goldGained > 0) ? CardCrawlGame.goldGained : 0;
        int maxRoom = Integer.MAX_VALUE - Math.max(curGold, curGained);
        if (maxRoom <= 0) return 0;
        return Math.min(res, maxRoom);
    }

    public static void onInitPlayer(AbstractPlayer p) {
        if (p == null) return;
        if (cardsPerTurn > 0) {
            p.masterHandSize = cardsPerTurn;
            p.gameHandSize = cardsPerTurn;
        }
        if (ModHelper.isModEnabled("Diverse") && p.masterMaxOrbs == 0) {
            p.masterMaxOrbs = 1;
        }
        if (p.potions != null) {
            int slots = startingPotionSlots;
            if (AbstractDungeon.ascensionLevel >= 11 && slots > 0) {
                slots -= 1;
            }
            p.potionSlots = slots;
            p.potions.clear();
            for (int i = 0; i < slots; i++) {
                p.potions.add(new PotionSlot(i));
            }
            p.adjustPotionPositions();
        }
    }

    public static void onTopPanelSetPlayerName(TopPanel topPanel) {
        ensureReflection();
        if (topPanel == null || fTopPanelPotionX == null || fTopPanelFloorX == null) return;
        try {
            float potionX = fTopPanelPotionX.getFloat(topPanel);
            int extra = Math.max(0, startingPotionSlots - 3);
            float off = Math.min(510.0f, 310.0f + extra * 68.0f);
            fTopPanelFloorX.setFloat(topPanel, potionX + off * Settings.scale);
        } catch (Throwable ignored) {
        }
    }

    // ---- 2. Shop Unlimited Flat 75g Removal ----

    public static boolean hasRemovablePurgeableCards() {
        if (AbstractDungeon.player != null && AbstractDungeon.player.masterDeck != null) {
            CardGroup purgeable = CardGroup.getGroupWithoutBottledCards(
                AbstractDungeon.player.masterDeck.getPurgeableCards());
            return purgeable != null && purgeable.size() > 0;
        }
        return true;
    }

    private static void clampPurgeCostAndRecompute() {
        if (ShopScreen.purgeCost > 75) {
            ShopScreen.purgeCost = 75;
        }
        ShopScreen.actualPurgeCost = ShopScreen.purgeCost;
        if (AbstractDungeon.player != null) {
            if (AbstractDungeon.player.hasRelic("Smiling Mask")) {
                ShopScreen.actualPurgeCost = 50;
            } else if (AbstractDungeon.player.hasRelic("The Courier")
                    && AbstractDungeon.player.hasRelic("Membership Card")) {
                ShopScreen.actualPurgeCost = MathUtils.round(ShopScreen.purgeCost * 0.8f * 0.5f);
            } else if (AbstractDungeon.player.hasRelic("The Courier")) {
                ShopScreen.actualPurgeCost = MathUtils.round(ShopScreen.purgeCost * 0.8f);
            } else if (AbstractDungeon.player.hasRelic("Membership Card")) {
                ShopScreen.actualPurgeCost = MathUtils.round(ShopScreen.purgeCost * 0.5f);
            }
        }
    }

    public static void onShopInit(ShopScreen shop) {
        if (shop == null || !unlimitedFlatPurge) return;
        clampPurgeCostAndRecompute();
        shop.purgeAvailable = hasRemovablePurgeableCards();
    }

    public static void onShopPurgeCardPostfix() {
        if (!unlimitedFlatPurge) return;
        clampPurgeCostAndRecompute();
    }

    public static void onShopUpdatePurgePostfix(ShopScreen shop, boolean wasAvailable) {
        if (shop == null || !unlimitedFlatPurge) return;
        if (wasAvailable && !shop.purgeAvailable) {
            shop.purgeAvailable = hasRemovablePurgeableCards();
        }
    }

    // ---- 3. 3x Campfire Rest/Smith ----

    public static void onCampfireInit() {
        campfireUsesLeft = campfireUses;
        campfireUsesDone = 0;
        campfirePendingReopen = false;
        lastCampfireDeckSize = -1;
        UPGRADED_SMITH_EFFECTS.clear();
    }

    @SuppressWarnings("unchecked")
    private static boolean refreshSmithAndCheckUsable(CampfireUI ui) {
        ensureReflection();
        if (ui == null || fCampfireButtons == null) return false;
        try {
            ArrayList<AbstractCampfireOption> buttons = (ArrayList<AbstractCampfireOption>) fCampfireButtons.get(ui);
            if (buttons == null) return false;
            if (AbstractDungeon.player != null && AbstractDungeon.player.masterDeck != null) {
                lastCampfireDeckSize = AbstractDungeon.player.masterDeck.size();
                CardGroup upg = AbstractDungeon.player.masterDeck.getUpgradableCards();
                boolean hasUpg = (upg != null && upg.size() > 0);
                for (AbstractCampfireOption opt : buttons) {
                    if (opt instanceof SmithOption) {
                        if (!hasUpg && opt.usable) {
                            opt.usable = false;
                            if (mSmithUpdateUsability != null) mSmithUpdateUsability.invoke(opt, false);
                        } else if (hasUpg && !opt.usable && !ModHelper.isModEnabled("Midas")) {
                            boolean allowed = true;
                            if (AbstractDungeon.player.relics != null) {
                                for (AbstractRelic r : AbstractDungeon.player.relics) {
                                    if (r != null && !r.canUseCampfireOption(opt)) {
                                        allowed = false;
                                        break;
                                    }
                                }
                            }
                            if (allowed) {
                                opt.usable = true;
                                if (mSmithUpdateUsability != null) mSmithUpdateUsability.invoke(opt, true);
                            }
                        }
                    }
                }
            }
            for (AbstractCampfireOption opt : buttons) {
                if (opt != null && opt.usable) return true;
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    public static void onCampfireActionComplete() {
        AbstractRoom room = AbstractDungeon.getCurrRoom();
        if (!(room instanceof RestRoom)) return;
        RestRoom rest = (RestRoom) room;
        CampfireUI ui = rest.campfireUI;
        if (ui == null) return;

        campfireUsesLeft -= 1;
        if (campfireUsesLeft <= 0) {
            refreshSmithAndCheckUsable(ui);
            campfireUsesLeft = 0;
            campfireUsesDone = 0;
            campfirePendingReopen = false;
            room.phase = AbstractRoom.RoomPhase.COMPLETE;
            return;
        }

        campfireUsesDone = 1;
        if (AbstractDungeon.isScreenUp) {
            campfirePendingReopen = true;
            room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
            return;
        }

        campfirePendingReopen = false;
        if (!refreshSmithAndCheckUsable(ui)) {
            campfireUsesLeft = 0;
            campfireUsesDone = 0;
            room.phase = AbstractRoom.RoomPhase.COMPLETE;
            return;
        }
        room.phase = AbstractRoom.RoomPhase.COMPLETE;
        ui.reopen();
    }

    public static void markSmithUpgraded(Object smithEffect) {
        if (smithEffect != null) UPGRADED_SMITH_EFFECTS.add(smithEffect);
    }

    public static boolean consumeSmithUpgraded(Object smithEffect) {
        return smithEffect != null && UPGRADED_SMITH_EFFECTS.remove(smithEffect);
    }

    public static void onCampfireUIUpdate(CampfireUI ui) {
        if (ui == null || campfireUsesLeft < 1 || campfireUsesDone == 0) return;
        ensureReflection();
        AbstractRoom room = AbstractDungeon.getCurrRoom();
        if (room == null) return;

        if (campfirePendingReopen) {
            if (AbstractDungeon.isScreenUp) {
                room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
                hideProceedButton();
                return;
            }
            campfirePendingReopen = false;
            if (refreshSmithAndCheckUsable(ui)) {
                ui.reopen();
            } else {
                campfireUsesLeft = 0;
                campfireUsesDone = 0;
            }
            room.phase = AbstractRoom.RoomPhase.COMPLETE;
            return;
        }

        Object touchOpt = null;
        try {
            if (fCampfireTouchOption != null) touchOpt = fCampfireTouchOption.get(ui);
        } catch (Throwable ignored) {
        }
        if (touchOpt != null || (!CampfireUI.hidden && ui.somethingSelected)) {
            room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
            hideProceedButton();
            return;
        }

        if (!CampfireUI.hidden && AbstractDungeon.player != null && AbstractDungeon.player.masterDeck != null) {
            int curSz = AbstractDungeon.player.masterDeck.size();
            if (curSz != lastCampfireDeckSize) {
                refreshSmithAndCheckUsable(ui);
            }
            room.phase = AbstractRoom.RoomPhase.COMPLETE;
        }
    }

    private static void hideProceedButton() {
        if (AbstractDungeon.overlayMenu != null && AbstractDungeon.overlayMenu.proceedButton != null) {
            AbstractDungeon.overlayMenu.proceedButton.hideInstantly();
        }
    }

    // ---- 4. Disable 11 FTUE Tutorials ----

    public static void onTipTrackerRefresh() {
        if (!disableTutorial || TipTracker.tips == null) return;
        for (String key : FTUE_KEYS) {
            TipTracker.tips.put(key, Boolean.TRUE);
        }
    }

    // ---- 5. Ascension Climb Mode (A0 -> A20, nonstop.) ----

    public static boolean isAscensionClimbActive() {
        return AbstractPlayer.customMods != null && AbstractPlayer.customMods.contains(CLIMB_MOD_ID);
    }

    public static void onMenuInitializePanels(MenuPanelScreen mps) {
        ensureReflection();
        if (mps == null || mps.panels == null) return;
        try {
            Object screenVal = (fMenuScreen != null) ? fMenuScreen.get(mps) : null;
            if (screenVal != MenuPanelScreen.PanelScreen.PLAY) return;

            float y = Settings.HEIGHT / 2.0f;
            float cx = Settings.WIDTH / 2.0f;
            float s = Settings.scale;

            // Ensure Daily & Custom are unlocked (if vanilla created locked panels, replace with unlocked)
            if (mps.panels.size() >= 3) {
                MainMenuPanelButton p0 = mps.panels.get(0);
                MainMenuPanelButton p1 = mps.panels.get(1);
                MainMenuPanelButton p2 = mps.panels.get(2);
                Object r1 = (fPanelResult != null) ? fPanelResult.get(p1) : null;
                Object r2 = (fPanelResult != null) ? fPanelResult.get(p2) : null;
                if (r1 != MainMenuPanelButton.PanelClickResult.PLAY_DAILY) {
                    p1 = new MainMenuPanelButton(
                        MainMenuPanelButton.PanelClickResult.PLAY_DAILY,
                        MainMenuPanelButton.PanelColor.BEIGE, cx, y);
                    mps.panels.set(1, p1);
                }
                if (r2 != MainMenuPanelButton.PanelClickResult.PLAY_CUSTOM) {
                    p2 = new MainMenuPanelButton(
                        MainMenuPanelButton.PanelClickResult.PLAY_CUSTOM,
                        MainMenuPanelButton.PanelColor.RED, cx, y);
                    mps.panels.set(2, p2);
                }

                // Reposition all 4 panels symmetrically
                float[] offsets = new float[] { -570.0f, -190.0f, 190.0f, 570.0f };
                movePanel(p0, cx + offsets[0] * s, y);
                movePanel(p1, cx + offsets[1] * s, y);
                movePanel(p2, cx + offsets[2] * s, y);

                MainMenuPanelButton climb = new MainMenuPanelButton(
                    MainMenuPanelButton.PanelClickResult.PLAY_NORMAL,
                    MainMenuPanelButton.PanelColor.RED,
                    cx + offsets[3] * s, y);
                if (fPanelHeader != null) fPanelHeader.set(climb, CLIMB_TITLE);
                if (fPanelDesc != null) fPanelDesc.set(climb, CLIMB_DESC);
                if (fPanelPortrait != null && ImageMaster.P_LOOP != null) fPanelPortrait.set(climb, ImageMaster.P_LOOP);
                if (fPanelBg != null && ImageMaster.MENU_PANEL_BG_RED != null) fPanelBg.set(climb, ImageMaster.MENU_PANEL_BG_RED);
                climbPanelBtn = climb;
                mps.panels.add(climb);
            }
        } catch (Throwable ignored) {
        }
    }

    private static void movePanel(MainMenuPanelButton btn, float x, float y) {
        if (btn == null || fPanelHb == null) return;
        try {
            Hitbox hb = (Hitbox) fPanelHb.get(btn);
            if (hb != null) hb.move(x, y);
        } catch (Throwable ignored) {
        }
    }

    public static void onPanelButtonClick(MainMenuPanelButton btn) {
        if (btn != null && btn == climbPanelBtn) {
            inAscensionClimbSelect = true;
            climbDiverse = true;
            climbColorless = true;
            climbConfirmApplied = false;
        } else {
            inAscensionClimbSelect = false;
            climbConfirmApplied = false;
            if (AbstractPlayer.customMods != null) {
                AbstractPlayer.customMods.remove(CLIMB_MOD_ID);
            }
        }
    }

    private static boolean isAnyCharSelected(CharacterSelectScreen screen) {
        ensureReflection();
        try {
            return fCharAnySelected != null && fCharAnySelected.getBoolean(screen);
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void ensureClimbHitboxes() {
        float s = Settings.scale;
        float w = 420.0f * s;
        float h = 72.0f * s;
        float cx = Settings.WIDTH - 320.0f * s;
        if (diverseHb == null) diverseHb = new Hitbox(w, h);
        else diverseHb.resize(w, h);
        if (colorlessHb == null) colorlessHb = new Hitbox(w, h);
        else colorlessHb.resize(w, h);
        diverseHb.move(cx, 610.0f * s);
        colorlessHb.move(cx, 520.0f * s);
    }

    public static void updateClimbOptions(CharacterSelectScreen screen) {
        if (!inAscensionClimbSelect || screen == null) return;
        ensureReflection();
        try {
            if (fCharAscUnlocked != null) fCharAscUnlocked.setBoolean(screen, false);
        } catch (Throwable ignored) {
        }
        screen.isAscensionMode = false;
        screen.ascensionLevel = 0;

        if (!isAnyCharSelected(screen)) return;
        ensureClimbHitboxes();

        diverseHb.update();
        if (diverseHb.hovered && InputHelper.justClickedLeft) {
            CardCrawlGame.sound.play("UI_CLICK_1");
            diverseHb.clickStarted = true;
        }
        if (diverseHb.clicked) {
            diverseHb.clicked = false;
            climbDiverse = !climbDiverse;
        }

        colorlessHb.update();
        if (colorlessHb.hovered && InputHelper.justClickedLeft) {
            CardCrawlGame.sound.play("UI_CLICK_1");
            colorlessHb.clickStarted = true;
        }
        if (colorlessHb.clicked) {
            colorlessHb.clicked = false;
            climbColorless = !climbColorless;
        }
    }

    private static void renderClimbCheckbox(SpriteBatch sb, Hitbox hb, String label, boolean checked) {
        float s = Settings.scale;
        float boxScale = 1.25f * s;
        float boxX = hb.x + 36.0f * s;
        float boxY = hb.cY;
        sb.setColor(Color.WHITE);
        sb.draw(ImageMaster.OPTION_TOGGLE, boxX - 32.0f, boxY - 32.0f, 32.0f, 32.0f, 64.0f, 64.0f, boxScale, boxScale, 0.0f, 0, 0, 64, 64, false, false);
        if (checked) {
            sb.draw(ImageMaster.OPTION_TOGGLE_ON, boxX - 32.0f, boxY - 32.0f, 32.0f, 32.0f, 64.0f, 64.0f, boxScale, boxScale, 0.0f, 0, 0, 64, 64, false, false);
        }
        Color textCol = hb.hovered ? Settings.GOLD_COLOR : Settings.CREAM_COLOR;
        FontHelper.renderFontLeft(sb, FontHelper.cardTitleFont, label, boxX + 44.0f * s, boxY, textCol);
        hb.render(sb);
    }

    public static void onCharSelectRender(CharacterSelectScreen screen, SpriteBatch sb) {
        if (!inAscensionClimbSelect || screen == null || sb == null) return;
        float s = Settings.scale;
        if (!isAnyCharSelected(screen)) {
            FontHelper.renderFontCentered(sb, FontHelper.cardTitleFont, "Ascension Climb (A0 -> A20)", Settings.WIDTH / 2.0f, Settings.HEIGHT - 70.0f * s, Settings.GOLD_COLOR, 1.125f);
            return;
        }
        ensureClimbHitboxes();
        float cx = Settings.WIDTH - 320.0f * s;
        FontHelper.renderFontCentered(sb, FontHelper.cardTitleFont, "Ascension Climb (A0 -> A20)", cx, 700.0f * s, Settings.GOLD_COLOR, 1.125f);
        renderClimbCheckbox(sb, diverseHb, "Diverse (All Cards)", climbDiverse);
        renderClimbCheckbox(sb, colorlessHb, "Colorless Cards", climbColorless);
    }

    public static void onCharSelectAfterUpdateButtons(CharacterSelectScreen screen) {
        if (CardCrawlGame.mainMenuScreen == null || !CardCrawlGame.mainMenuScreen.isFadingOut) {
            climbConfirmApplied = false;
            return;
        }
        if (climbConfirmApplied) return;
        climbConfirmApplied = true;

        if (inAscensionClimbSelect) {
            AbstractDungeon.isAscensionMode = false;
            AbstractDungeon.ascensionLevel = 0;
            Settings.isEndless = false;

            ArrayList<String> custom = new ArrayList<String>();
            ArrayList<String> mods = new ArrayList<String>();
            custom.add(CLIMB_MOD_ID);
            if (climbDiverse) {
                custom.add("Diverse");
                mods.add("Diverse");
            }
            if (climbColorless) {
                custom.add("Colorless Cards");
                mods.add("Colorless Cards");
            }
            AbstractPlayer.customMods = custom;
            ModHelper.setMods(mods);
            ModHelper.clearNulls();
        } else if (AbstractPlayer.customMods != null) {
            AbstractPlayer.customMods.remove(CLIMB_MOD_ID);
        }
    }

    public static boolean shouldLoopClimb() {
        return !Settings.isEndless && isAscensionClimbActive() && AbstractDungeon.ascensionLevel < 20;
    }

    public static void onGetDungeon(String key, AbstractPlayer p) {
        if (!"Exordium".equals(key)) return;
        if (!isAscensionClimbActive()) return;
        if (AbstractDungeon.floorNum > 0 && AbstractDungeon.ascensionLevel < 20) {
            AbstractDungeon.ascensionLevel += 1;
            AbstractDungeon.isAscensionMode = true;
            if (AbstractDungeon.topPanel != null) {
                AbstractDungeon.topPanel.setupAscensionMode();
            }
        }
    }

    public static void onLoadPlayerSave() {
        if (!isAscensionClimbActive()) return;
        ArrayList<String> mods = new ArrayList<String>();
        if (AbstractPlayer.customMods.contains("Diverse")) mods.add("Diverse");
        if (AbstractPlayer.customMods.contains("Colorless Cards")) mods.add("Colorless Cards");
        if (!mods.isEmpty()) {
            ModHelper.setMods(mods);
            ModHelper.clearNulls();
        }
    }
}
