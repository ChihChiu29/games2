package sts;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.Input;
import com.badlogic.gdx.graphics.Camera;
import com.badlogic.gdx.graphics.Color;
import com.badlogic.gdx.graphics.Texture;
import com.badlogic.gdx.graphics.g2d.SpriteBatch;
import com.badlogic.gdx.math.Vector2;
import com.badlogic.gdx.utils.viewport.FitViewport;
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
import com.megacrit.cardcrawl.ui.campfire.AbstractCampfireOption;
import com.megacrit.cardcrawl.ui.campfire.SmithOption;
import com.megacrit.cardcrawl.vfx.campfire.CampfireSmithEffect;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.PrintWriter;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;

public final class GoldMod {
    public static final String MOD_VERSION = "1.22";
    private static volatile double multiplier = 5.0;
    private static volatile int startingPotionSlots = 5;
    private static volatile int cardsPerTurn = 6;
    private static volatile int campfireUses = 3;
    private static volatile boolean unlimitedFlatPurge = true;
    private static volatile boolean disableTutorial = true;
    private static volatile int campfireUsesLeft = 0;
    private static volatile int campfireUsesDone = 0;
    private static volatile boolean campfirePendingReopen = false;
    private static volatile int lastCampfireDeckSize = -1;
    private static boolean initialized = false;
    private static final Vector2 TMP_MOUSE = new Vector2();
    private static final Vector2 TMP_CURSOR = new Vector2();
    private static Field campfireButtonsField;
    public static final String CLIMB_MOD_ID = "AscensionClimb";
    private static volatile MainMenuPanelButton climbPanelButton = null;
    private static volatile boolean inAscensionClimbSelect = false;
    private static volatile boolean climbDiverse = true;
    private static volatile boolean climbColorless = true;
    private static volatile boolean climbConfirmApplied = false;
    private static Hitbox diverseHb = null;
    private static Hitbox colorlessHb = null;
    private static Field menuScreenField;
    private static Field btnHeaderField;
    private static Field btnDescField;
    private static Field btnPortraitField;
    private static Field btnPanelImgField;
    private static Field charAnySelectedField;
    private static Field charAscUnlockedField;
    private static Method charUpdateAscToggleMethod;
    private static final Set<CampfireSmithEffect> UPGRADED_SMITH_EFFECTS =
        Collections.synchronizedSet(Collections.newSetFromMap(new WeakHashMap<CampfireSmithEffect, Boolean>()));

    private static final String[] FTUE_KEYS = new String[] {
        "NO_FTUE", "COMBAT_TIP", "BLOCK TIP", "POWER_TIP", "M_POWER_TIP",
        "ENERGY_USE_TIP", "SHUFFLE_TIP", "POTION_TIP", "CARD_REWARD_TIP",
        "INTENT_TIP", "RELIC_TIP"
    };

    private static String stripInlineComment(String val) {
        int h = val.indexOf('#');
        int s = val.indexOf(';');
        int cut = -1;
        if (h >= 0 && s >= 0) {
            cut = Math.min(h, s);
        } else if (h >= 0) {
            cut = h;
        } else if (s >= 0) {
            cut = s;
        }
        return (cut >= 0 ? val.substring(0, cut) : val).trim();
    }

    private static synchronized void init() {
        if (initialized) return;
        initialized = true;

        try {
            Field f = CampfireUI.class.getDeclaredField("buttons");
            f.setAccessible(true);
            campfireButtonsField = f;
        } catch (Throwable ignored) {
        }

        File ini = findConfigFile();
        String source = "default";
        if (ini != null && ini.isFile()) {
            source = ini.getAbsolutePath();
            try (BufferedReader br = new BufferedReader(new FileReader(ini))) {
                String line;
                while ((line = br.readLine()) != null) {
                    try {
                        line = line.trim();
                        if (line.isEmpty() || line.startsWith("#") || line.startsWith(";") || line.startsWith("[")) {
                            continue;
                        }
                        int eq = line.indexOf('=');
                        if (eq <= 0) continue;
                        String key = line.substring(0, eq).trim();
                        String val = stripInlineComment(line.substring(eq + 1));
                        if (val.isEmpty()) continue;
                        if ("gold_multiplier".equalsIgnoreCase(key)) {
                            double parsed = Double.parseDouble(val);
                            if (parsed > 0.0 && parsed <= 1000.0) {
                                multiplier = parsed;
                            }
                        } else if ("starting_potion_slots".equalsIgnoreCase(key)) {
                            int parsed = Integer.parseInt(val);
                            if (parsed >= 0 && parsed <= 12) {
                                startingPotionSlots = parsed;
                            }
                        } else if ("cards_per_turn".equalsIgnoreCase(key)) {
                            int parsed = Integer.parseInt(val);
                            if (parsed >= 1 && parsed <= 10) {
                                cardsPerTurn = parsed;
                            }
                        } else if ("campfire_uses".equalsIgnoreCase(key)) {
                            int parsed = Integer.parseInt(val);
                            if (parsed >= 1 && parsed <= 10) {
                                campfireUses = parsed;
                            }
                        } else if ("unlimited_flat_purge".equalsIgnoreCase(key)) {
                            if ("true".equalsIgnoreCase(val) || "1".equals(val)) {
                                unlimitedFlatPurge = true;
                            } else if ("false".equalsIgnoreCase(val) || "0".equals(val)) {
                                unlimitedFlatPurge = false;
                            }
                        } else if ("disable_tutorial".equalsIgnoreCase(key)) {
                            if ("true".equalsIgnoreCase(val) || "1".equals(val)) {
                                disableTutorial = true;
                            } else if ("false".equalsIgnoreCase(val) || "0".equals(val)) {
                                disableTutorial = false;
                            }
                        }
                    } catch (Throwable ignoredLine) {
                    }
                }
            } catch (Throwable ignored) {
            }
        }

        try {
            File logFile = (ini != null && ini.getParentFile() != null)
                ? new File(ini.getParentFile(), "sts_cheat.log")
                : new File("sts_cheat.log");
            try (PrintWriter pw = new PrintWriter(new FileWriter(logFile, true))) {
                pw.println("[StS Mod v" + MOD_VERSION + "] gold_multiplier=" + multiplier
                    + ", starting_potion_slots=" + startingPotionSlots
                    + ", cards_per_turn=" + cardsPerTurn
                    + ", campfire_uses=" + campfireUses
                    + ", unlimited_flat_purge=" + unlimitedFlatPurge
                    + ", disable_tutorial=" + disableTutorial
                    + " (from " + source + ")");
            }
        } catch (Throwable ignored) {
        }
    }

    private static File findConfigFile() {
        String[] names = new String[] { "sts_cheat.ini", "sts_gold.ini" };
        for (String name : names) {
            File cwd = new File(name);
            if (cwd.isFile()) return cwd;
        }
        try {
            File loc = new File(GoldMod.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            File dir = loc.isDirectory() ? loc : loc.getParentFile();
            if (dir != null) {
                for (String name : names) {
                    File f = new File(dir, name);
                    if (f.isFile()) return f;
                }
            }
        } catch (Throwable ignored) {
        }
        return new File("sts_cheat.ini");
    }

    public static int scale(int amount) {
        if (!initialized) init();
        if (amount <= 0) return amount;
        long scaled = Math.round((double) amount * multiplier);
        if (scaled < 1L) return 1;
        if (scaled > Integer.MAX_VALUE) return Integer.MAX_VALUE;
        return (int) scaled;
    }

    public static int scaleForPlayer(AbstractPlayer p, int amount) {
        int scaled = scale(amount);
        if (scaled <= 0) return scaled;
        int curGold = (p != null && p.gold > 0) ? p.gold : 0;
        int curGained = (CardCrawlGame.goldGained > 0) ? CardCrawlGame.goldGained : 0;
        int maxRoom = Integer.MAX_VALUE - Math.max(curGold, curGained);
        if (maxRoom <= 0) return 0;
        return Math.min(scaled, maxRoom);
    }

    public static void onInitPlayer(AbstractPlayer p) {
        if (!initialized) init();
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

    public static float computeFloorX(float potionX) {
        if (!initialized) init();
        int extra = Math.max(0, startingPotionSlots - 3);
        float off = Math.min(510.0f, 310.0f + extra * 68.0f);
        return potionX + off * Settings.scale;
    }

    private static boolean hasRemovablePurgeableCards() {
        if (AbstractDungeon.player != null && AbstractDungeon.player.masterDeck != null) {
            CardGroup purgeable = CardGroup.getGroupWithoutBottledCards(
                AbstractDungeon.player.masterDeck.getPurgeableCards());
            return (purgeable != null && purgeable.size() > 0);
        }
        return true;
    }

    public static void onShopInit(ShopScreen shop) {
        if (!initialized) init();
        if (shop == null) return;
        if (unlimitedFlatPurge) {
            if (ShopScreen.purgeCost > 75) {
                ShopScreen.purgeCost = 75;
            }
            shop.purgeAvailable = hasRemovablePurgeableCards();
        } else {
            shop.purgeAvailable = true;
        }
    }

    public static int onPurgeCost(int currentPurgeCost) {
        if (!initialized) init();
        return unlimitedFlatPurge ? Math.min(currentPurgeCost, 75) : (currentPurgeCost + 25);
    }

    public static void onPurgeDone() {
        if (!initialized) init();
        if (AbstractDungeon.shopScreen == null) return;
        if (!unlimitedFlatPurge) {
            AbstractDungeon.shopScreen.purgeAvailable = false;
            return;
        }
        AbstractDungeon.shopScreen.purgeAvailable = hasRemovablePurgeableCards();
    }

    public static void onCampfireInit() {
        if (!initialized) init();
        CampfireUI.hidden = false;
        campfireUsesLeft = campfireUses;
        campfireUsesDone = 0;
        campfirePendingReopen = false;
        lastCampfireDeckSize = -1;
        UPGRADED_SMITH_EFFECTS.clear();
    }

    public static void onCampfireSleepStart() {
        if (!initialized) init();
        if (campfireUsesLeft <= 1) {
            AbstractRoom room = AbstractDungeon.getCurrRoom();
            if (room instanceof RestRoom) {
                ((RestRoom) room).cutFireSound();
            }
        }
    }

    @SuppressWarnings("unchecked")
    private static boolean refreshCampfireButtons(CampfireUI ui) {
        if (ui == null || campfireButtonsField == null) return true;
        try {
            ArrayList<AbstractCampfireOption> buttons =
                (ArrayList<AbstractCampfireOption>) campfireButtonsField.get(ui);
            if (buttons == null) return true;
            boolean hasUpgradable = true;
            if (AbstractDungeon.player != null && AbstractDungeon.player.masterDeck != null) {
                CardGroup upg = AbstractDungeon.player.masterDeck.getUpgradableCards();
                hasUpgradable = (upg != null && upg.size() > 0);
            }
            boolean midas = false;
            try {
                midas = ModHelper.isModEnabled("Midas");
            } catch (Throwable ignoredMidas) {
            }
            boolean anyUsable = false;
            for (AbstractCampfireOption opt : buttons) {
                if (opt == null) continue;
                if (opt instanceof SmithOption) {
                    boolean canSmith = hasUpgradable && !midas;
                    if (canSmith && AbstractDungeon.player != null && AbstractDungeon.player.relics != null) {
                        for (AbstractRelic r : AbstractDungeon.player.relics) {
                            if (r != null && !r.canUseCampfireOption(opt)) {
                                canSmith = false;
                                break;
                            }
                        }
                    }
                    if (!canSmith && opt.usable) {
                        opt.usable = false;
                        ((SmithOption) opt).updateUsability(false);
                    } else if (canSmith && !opt.usable) {
                        opt.usable = true;
                        ((SmithOption) opt).updateUsability(true);
                    }
                }
                if (opt.usable) {
                    anyUsable = true;
                }
            }
            return anyUsable;
        } catch (Throwable ignored) {
            return true;
        }
    }

    public static void onCampfireComplete() {
        if (!initialized) init();
        AbstractRoom room = AbstractDungeon.getCurrRoom();
        if (room == null) return;
        CampfireUI ui = (room instanceof RestRoom) ? ((RestRoom) room).campfireUI : null;
        int remaining = --campfireUsesLeft;
        if (remaining > 0 && ui != null) {
            if (AbstractDungeon.isScreenUp) {
                // Defer reopening CampfireUI (e.g. Dream Catcher CardRewardScreen) until the overlay screen closes
                campfireUsesDone = 1;
                campfirePendingReopen = true;
                room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
                return;
            }
            if (refreshCampfireButtons(ui)) {
                campfireUsesDone = 1;
                campfirePendingReopen = false;
                room.phase = AbstractRoom.RoomPhase.COMPLETE;
                ui.reopen();
                return;
            }
        } else {
            refreshCampfireButtons(ui);
        }
        campfireUsesLeft = 0;
        campfireUsesDone = 0;
        campfirePendingReopen = false;
        room.phase = AbstractRoom.RoomPhase.COMPLETE;
    }

    public static void onCampfireSmithUpgraded(CampfireSmithEffect eff) {
        if (eff != null) {
            UPGRADED_SMITH_EFFECTS.add(eff);
        }
        AbstractRoom room = AbstractDungeon.getCurrRoom();
        if (room instanceof RestRoom) {
            ((RestRoom) room).fadeIn();
        }
    }

    public static void onCampfireSmithComplete(CampfireSmithEffect eff) {
        if (eff == null || !UPGRADED_SMITH_EFFECTS.remove(eff)) {
            return;
        }
        onCampfireComplete();
        if (campfireUsesLeft <= 0) {
            AbstractRoom room = AbstractDungeon.getCurrRoom();
            if (room instanceof RestRoom) {
                ((RestRoom) room).cutFireSound();
            }
        }
    }

    public static void onCampfireUpdate(CampfireUI ui) {
        if (ui == null || campfireUsesLeft <= 0 || campfireUsesDone <= 0) return;
        AbstractRoom room = AbstractDungeon.getCurrRoom();
        if (room == null) return;
        if (campfirePendingReopen) {
            if (AbstractDungeon.isScreenUp) {
                room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
                return;
            }
            campfirePendingReopen = false;
            if (refreshCampfireButtons(ui)) {
                room.phase = AbstractRoom.RoomPhase.COMPLETE;
                ui.reopen();
            } else {
                campfireUsesLeft = 0;
                campfireUsesDone = 0;
                room.phase = AbstractRoom.RoomPhase.COMPLETE;
                if (room instanceof RestRoom) {
                    ((RestRoom) room).cutFireSound();
                }
            }
            return;
        }
        if (ui.touchOption != null || (!CampfireUI.hidden && ui.somethingSelected)) {
            room.phase = AbstractRoom.RoomPhase.INCOMPLETE;
            if (AbstractDungeon.overlayMenu != null && AbstractDungeon.overlayMenu.proceedButton != null) {
                AbstractDungeon.overlayMenu.proceedButton.hideInstantly();
            }
        } else if (!CampfireUI.hidden && !ui.somethingSelected) {
            if (AbstractDungeon.player != null
                    && AbstractDungeon.player.masterDeck != null
                    && AbstractDungeon.player.masterDeck.group != null) {
                int curSz = AbstractDungeon.player.masterDeck.group.size();
                if (curSz != lastCampfireDeckSize) {
                    lastCampfireDeckSize = curSz;
                    refreshCampfireButtons(ui);
                }
            }
            room.phase = AbstractRoom.RoomPhase.COMPLETE;
        }
    }

    public static void onTipTrackerRefresh() {
        if (!initialized) init();
        if (!disableTutorial) return;
        if (TipTracker.tips != null) {
            for (String key : FTUE_KEYS) {
                TipTracker.tips.put(key, Boolean.TRUE);
            }
        }
        TipTracker.energyUseCounter = 9;
        TipTracker.relicCounter = 99;
    }

    public static void onResize(int width, int height) {
        if (width <= 0 || height <= 0) return;
        Settings.M_W = width;
        Settings.M_H = height;
        FitViewport vp = CardCrawlGame.viewport;
        if (vp != null) {
            float ww = (float) Settings.WIDTH;
            float wh = (float) Settings.HEIGHT;
            if (ww > 0f && wh > 0f) {
                if (vp.getWorldWidth() != ww || vp.getWorldHeight() != wh) {
                    vp.setWorldSize(ww, wh);
                }
                Camera cam = vp.getCamera();
                if (cam != null) {
                    cam.position.set(ww / 2.0f, wh / 2.0f, 0.0f);
                }
            }
            vp.update(width, height, true);
        }
    }

    public static void fixMouse() {
        FitViewport vp = CardCrawlGame.viewport;
        if (vp == null || Gdx.input == null) return;
        int sw = vp.getScreenWidth();
        int sh = vp.getScreenHeight();
        if (sw <= 0 || sh <= 0) return;
        if (sw == Settings.WIDTH && sh == Settings.HEIGHT
                && vp.getScreenX() == 0 && vp.getScreenY() == 0) {
            return;
        }
        TMP_MOUSE.set((float) Gdx.input.getX(), (float) Gdx.input.getY());
        vp.unproject(TMP_MOUSE);
        int x = Math.round(TMP_MOUSE.x);
        int y = Math.round(TMP_MOUSE.y);
        if (x < 0) x = 0;
        if (x > Settings.WIDTH) x = Settings.WIDTH;
        if (y < 0) y = 0;
        if (y > Settings.HEIGHT) y = Settings.HEIGHT;
        InputHelper.mX = x;
        InputHelper.mY = y;
    }

    public static void setCursorPosition(Input input, int vx, int vy) {
        if (input == null) return;
        int px = vx;
        int py = vy;
        FitViewport vp = CardCrawlGame.viewport;
        if (vp != null && Gdx.graphics != null) {
            int sw = vp.getScreenWidth();
            int sh = vp.getScreenHeight();
            int gh = Gdx.graphics.getHeight();
            if (sw > 0 && sh > 0 && gh > 0
                    && (sw != Settings.WIDTH || sh != Settings.HEIGHT
                        || vp.getScreenX() != 0 || vp.getScreenY() != 0)) {
                TMP_CURSOR.set((float) vx, (float) (Settings.HEIGHT - vy));
                vp.project(TMP_CURSOR);
                px = Math.round(TMP_CURSOR.x);
                py = gh - 1 - Math.round(TMP_CURSOR.y);
            }
        }
        input.setCursorPosition(px, py);
    }

    // ==================== Ascension Climb Mode (A0 -> A20, no Blights) ====================

    private static void ensureClimbReflection() {
        if (menuScreenField != null) return;
        try {
            menuScreenField = MenuPanelScreen.class.getDeclaredField("screen");
            menuScreenField.setAccessible(true);
            btnHeaderField = MainMenuPanelButton.class.getDeclaredField("header");
            btnHeaderField.setAccessible(true);
            btnDescField = MainMenuPanelButton.class.getDeclaredField("description");
            btnDescField.setAccessible(true);
            btnPortraitField = MainMenuPanelButton.class.getDeclaredField("portraitImg");
            btnPortraitField.setAccessible(true);
            btnPanelImgField = MainMenuPanelButton.class.getDeclaredField("panelImg");
            btnPanelImgField.setAccessible(true);
            charAnySelectedField = CharacterSelectScreen.class.getDeclaredField("anySelected");
            charAnySelectedField.setAccessible(true);
            charAscUnlockedField = CharacterSelectScreen.class.getDeclaredField("isAscensionModeUnlocked");
            charAscUnlockedField.setAccessible(true);
            charUpdateAscToggleMethod = CharacterSelectScreen.class.getDeclaredMethod("updateAscensionToggle");
            charUpdateAscToggleMethod.setAccessible(true);
        } catch (Throwable ignored) {
        }
    }

    public static boolean isAscensionClimbActive() {
        if (Settings.isDailyRun || Settings.isTrial) return false;
        return AbstractPlayer.customMods != null && AbstractPlayer.customMods.contains(CLIMB_MOD_ID);
    }

    public static boolean isEndlessOrClimbLoop() {
        if (Settings.isEndless) return true;
        return isAscensionClimbActive() && AbstractDungeon.ascensionLevel < 20;
    }

    public static boolean isEndlessOrClimbBeyond() {
        if (Settings.isEndless) return true;
        return isAscensionClimbActive()
            && AbstractDungeon.ascensionLevel < 20
            && (CardCrawlGame.dungeon instanceof com.megacrit.cardcrawl.dungeons.TheBeyond);
    }

    public static void onMenuPanelsInit(MenuPanelScreen screen) {
        if (!initialized) init();
        if (screen == null || screen.panels == null) return;
        ensureClimbReflection();
        try {
            Object cur = menuScreenField != null ? menuScreenField.get(screen) : null;
            if (cur != MenuPanelScreen.PanelScreen.PLAY) return;
            if (screen.panels.size() != 3) return;

            float cx = Settings.WIDTH / 2.0f;
            float s = Settings.scale;
            float panelY = screen.panels.get(0).hb.cY;
            float[] xs = new float[] {
                cx - 660.0f * s,
                cx - 220.0f * s,
                cx + 220.0f * s,
                cx + 660.0f * s
            };
            for (int i = 0; i < 3; i++) {
                screen.panels.get(i).hb.move(xs[i], panelY);
            }
            // Unlock Daily Climb and Custom Mode panels from the start
            if (screen.panels.get(1).pColor == MainMenuPanelButton.PanelColor.GRAY) {
                screen.panels.set(1, new MainMenuPanelButton(
                    MainMenuPanelButton.PanelClickResult.PLAY_DAILY,
                    MainMenuPanelButton.PanelColor.BEIGE,
                    xs[1], panelY
                ));
            }
            if (screen.panels.get(2).pColor == MainMenuPanelButton.PanelColor.GRAY) {
                screen.panels.set(2, new MainMenuPanelButton(
                    MainMenuPanelButton.PanelClickResult.PLAY_CUSTOM,
                    MainMenuPanelButton.PanelColor.RED,
                    xs[2], panelY
                ));
            }
            MainMenuPanelButton btn = new MainMenuPanelButton(
                MainMenuPanelButton.PanelClickResult.PLAY_NORMAL,
                MainMenuPanelButton.PanelColor.RED,
                xs[3],
                panelY
            );
            if (btnHeaderField != null) btnHeaderField.set(btn, "Ascension Climb");
            if (btnDescField != null) {
                btnDescField.set(btn, "Ascension 0 to 20, nonstop.");
            }
            if (btnPortraitField != null && ImageMaster.P_LOOP != null) {
                btnPortraitField.set(btn, ImageMaster.P_LOOP);
            }
            if (btnPanelImgField != null && ImageMaster.MENU_PANEL_BG_RED != null) {
                btnPanelImgField.set(btn, ImageMaster.MENU_PANEL_BG_RED);
            }
            climbPanelButton = btn;
            screen.panels.add(btn);
        } catch (Throwable ignored) {
        }
    }

    public static void onMenuPanelButtonClick(MainMenuPanelButton btn) {
        if (!initialized) init();
        climbConfirmApplied = false;
        if (btn != null && btn == climbPanelButton) {
            inAscensionClimbSelect = true;
            climbDiverse = true;
            climbColorless = true;
        } else {
            inAscensionClimbSelect = false;
            if (AbstractPlayer.customMods != null) {
                AbstractPlayer.customMods.remove(CLIMB_MOD_ID);
            }
        }
    }

    private static void ensureClimbHitboxes() {
        float s = Settings.scale;
        float w = 420.0f * s;
        float h = 72.0f * s;
        float cx = Settings.WIDTH - 320.0f * s;
        if (diverseHb == null) {
            diverseHb = new Hitbox(w, h);
        } else {
            diverseHb.resize(w, h);
        }
        if (colorlessHb == null) {
            colorlessHb = new Hitbox(w, h);
        } else {
            colorlessHb.resize(w, h);
        }
        diverseHb.move(cx, 610.0f * s);
        colorlessHb.move(cx, 520.0f * s);
    }

    private static boolean isAnyCharSelected(CharacterSelectScreen screen) {
        ensureClimbReflection();
        try {
            return charAnySelectedField != null && charAnySelectedField.getBoolean(screen);
        } catch (Throwable ignored) {
            return false;
        }
    }

    public static void updateAscensionOrClimb(CharacterSelectScreen screen) {
        if (screen == null) return;
        ensureClimbReflection();
        if (!inAscensionClimbSelect) {
            try {
                if (charUpdateAscToggleMethod != null) {
                    charUpdateAscToggleMethod.invoke(screen);
                }
            } catch (Throwable ignored) {
            }
            return;
        }
        try {
            if (charAscUnlockedField != null) {
                charAscUnlockedField.setBoolean(screen, false);
            }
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
        sb.draw(
            ImageMaster.OPTION_TOGGLE,
            boxX - 32.0f, boxY - 32.0f,
            32.0f, 32.0f, 64.0f, 64.0f,
            boxScale, boxScale, 0.0f, 0, 0, 64, 64, false, false
        );
        if (checked) {
            sb.draw(
                ImageMaster.OPTION_TOGGLE_ON,
                boxX - 32.0f, boxY - 32.0f,
                32.0f, 32.0f, 64.0f, 64.0f,
                boxScale, boxScale, 0.0f, 0, 0, 64, 64, false, false
            );
        }
        Color textCol = hb.hovered ? Settings.GOLD_COLOR : Settings.CREAM_COLOR;
        FontHelper.renderFontLeft(sb, FontHelper.cardTitleFont, label, boxX + 44.0f * s, boxY, textCol);
        hb.render(sb);
    }

    public static void onCharSelectRender(CharacterSelectScreen screen, SpriteBatch sb) {
        if (!inAscensionClimbSelect || screen == null || sb == null) return;
        float s = Settings.scale;
        if (!isAnyCharSelected(screen)) {
            FontHelper.renderFontCentered(
                sb, FontHelper.cardTitleFont,
                "Ascension Climb (A0 -> A20)",
                Settings.WIDTH / 2.0f, Settings.HEIGHT - 70.0f * s, Settings.GOLD_COLOR, 1.125f
            );
            return;
        }
        ensureClimbHitboxes();
        float cx = Settings.WIDTH - 320.0f * s;
        FontHelper.renderFontCentered(
            sb, FontHelper.cardTitleFont,
            "Ascension Climb (A0 -> A20)",
            cx, 700.0f * s, Settings.GOLD_COLOR, 1.125f
        );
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
            logLine("[StS Mod v" + MOD_VERSION + "] Started Ascension Climb (A0 -> A20, diverse=" + climbDiverse + ", colorless=" + climbColorless + ")");
        } else if (AbstractPlayer.customMods != null) {
            AbstractPlayer.customMods.remove(CLIMB_MOD_ID);
        }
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
            logLine("[StS Mod v" + MOD_VERSION + "] Ascension Climb: advancing to Ascension " + AbstractDungeon.ascensionLevel);
        }
    }

    public static void onLoadPlayerSave() {
        if (!isAscensionClimbActive()) return;
        ArrayList<String> mods = new ArrayList<String>();
        if (AbstractPlayer.customMods.contains("Diverse")) {
            mods.add("Diverse");
        }
        if (AbstractPlayer.customMods.contains("Colorless Cards")) {
            mods.add("Colorless Cards");
        }
        if (!mods.isEmpty()) {
            ModHelper.setMods(mods);
            ModHelper.clearNulls();
        }
        logLine("[StS Mod v" + MOD_VERSION + "] Resumed Ascension Climb at Ascension " + AbstractDungeon.ascensionLevel + " (mods=" + mods + ")");
    }

    private static void logLine(String msg) {
        try (PrintWriter pw = new PrintWriter(new FileWriter("sts_cheat.log", true))) {
            pw.println(msg);
        } catch (Throwable ignored) {
        }
    }
}
