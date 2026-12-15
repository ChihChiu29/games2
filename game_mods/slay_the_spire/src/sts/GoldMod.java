package sts;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.Input;
import com.badlogic.gdx.graphics.Camera;
import com.badlogic.gdx.math.Vector2;
import com.badlogic.gdx.utils.viewport.FitViewport;
import com.megacrit.cardcrawl.cards.CardGroup;
import com.megacrit.cardcrawl.characters.AbstractPlayer;
import com.megacrit.cardcrawl.core.CardCrawlGame;
import com.megacrit.cardcrawl.core.Settings;
import com.megacrit.cardcrawl.dungeons.AbstractDungeon;
import com.megacrit.cardcrawl.helpers.ModHelper;
import com.megacrit.cardcrawl.helpers.TipTracker;
import com.megacrit.cardcrawl.helpers.input.InputHelper;
import com.megacrit.cardcrawl.potions.PotionSlot;
import com.megacrit.cardcrawl.relics.AbstractRelic;
import com.megacrit.cardcrawl.rooms.AbstractRoom;
import com.megacrit.cardcrawl.rooms.CampfireUI;
import com.megacrit.cardcrawl.rooms.RestRoom;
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
import java.util.ArrayList;
import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;

public final class GoldMod {
    public static final String MOD_VERSION = "1.9";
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
            if (ww > 0f && wh > 0f && (vp.getWorldWidth() != ww || vp.getWorldHeight() != wh)) {
                vp.setWorldSize(ww, wh);
                Camera cam = vp.getCamera();
                if (cam != null) {
                    cam.position.set(ww / 2.0f, wh / 2.0f, 0.0f);
                }
            }
            vp.update(width, height, false);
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
}
