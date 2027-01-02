using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using Godot;
using MegaCrit.Sts2.addons.mega_text;
using MegaCrit.Sts2.Core.Entities.Ascension;
using MegaCrit.Sts2.Core.Entities.Cards;
using MegaCrit.Sts2.Core.Entities.Players;
using MegaCrit.Sts2.Core.Logging;
using MegaCrit.Sts2.Core.Models;
using MegaCrit.Sts2.Core.Models.CardPools;
using MegaCrit.Sts2.Core.Models.Cards;
using MegaCrit.Sts2.Core.Multiplayer.Game.Lobby;
using MegaCrit.Sts2.Core.Nodes;
using MegaCrit.Sts2.Core.Nodes.CommonUi;
using MegaCrit.Sts2.Core.Nodes.GodotExtensions;
using MegaCrit.Sts2.Core.Nodes.Screens.CharacterSelect;
using MegaCrit.Sts2.Core.Nodes.Screens.MainMenu;
using MegaCrit.Sts2.Core.Random;
using MegaCrit.Sts2.Core.Runs;
using MegaCrit.Sts2.Core.Saves;

namespace AscensionClimbQoL
{
    public static class ClimbRuntime
    {
        public const int MaxAscension = 10;
        public const string ClimbTitle = "Ascension Climb";
        public const string ClimbDesc = "Ascension 0 to 10, nonstop.";
        public const string ClimbHeader = "Ascension Climb (A0 -> A10)";
        private const string ClimbButtonName = "AscensionClimbButton";
        private const string ClimbPanelName = "AscensionClimbOptionsPanel";

        public static bool ClimbSelected;
        public static bool Active;
        public static bool OptDiverse = true;
        public static bool OptColorless = true;

        private sealed class SavedClimbState
        {
            public string Seed { get; set; }
            public bool Active { get; set; }
            public bool Diverse { get; set; }
            public bool Colorless { get; set; }
        }

        private static string GetStatePath()
        {
            try
            {
                string dir = OS.GetUserDataDir();
                if (!string.IsNullOrEmpty(dir))
                    return Path.Combine(dir, "ascension_climb_state.json");
            }
            catch { }
            return null;
        }

        private static void PersistState(string seed)
        {
            string path = GetStatePath();
            if (path == null) return;
            try
            {
                if (!Active || string.IsNullOrEmpty(seed))
                {
                    if (File.Exists(path)) File.Delete(path);
                    return;
                }
                var data = new SavedClimbState
                {
                    Seed = seed,
                    Active = true,
                    Diverse = OptDiverse,
                    Colorless = OptColorless
                };
                File.WriteAllText(path, JsonSerializer.Serialize(data));
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] PersistState error: {ex.Message}");
            }
        }

        private static SavedClimbState LoadPersistedState()
        {
            string path = GetStatePath();
            if (path == null || !File.Exists(path)) return null;
            try
            {
                return JsonSerializer.Deserialize<SavedClimbState>(File.ReadAllText(path));
            }
            catch
            {
                return null;
            }
        }

        internal static T GetField<T>(object obj, string name) where T : class
        {
            if (obj == null) return null;
            for (var t = obj.GetType(); t != null; t = t.BaseType)
            {
                var f = t.GetField(name, BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.DeclaredOnly);
                if (f != null) return f.GetValue(obj) as T;
            }
            return null;
        }

        internal static void SetField(object obj, string name, object val)
        {
            if (obj == null) return;
            for (var t = obj.GetType(); t != null; t = t.BaseType)
            {
                var f = t.GetField(name, BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.DeclaredOnly);
                if (f != null) { f.SetValue(obj, val); return; }
            }
        }

        internal static T GetProp<T>(object obj, string name) where T : class
        {
            if (obj == null) return null;
            for (var t = obj.GetType(); t != null; t = t.BaseType)
            {
                var p = t.GetProperty(name, BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.DeclaredOnly);
                if (p != null) return p.GetValue(obj) as T;
            }
            return null;
        }

        internal static void SetProp(object obj, string name, object val)
        {
            if (obj == null) return;
            for (var t = obj.GetType(); t != null; t = t.BaseType)
            {
                var p = t.GetProperty(name, BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.DeclaredOnly);
                if (p != null) { p.SetValue(obj, val); return; }
            }
        }

        // ---- 1. Singleplayer Submenu: 4th Play panel ("Ascension Climb") + Daily/Custom unlocks ----

        public static void OnSingleplayerSubmenuReady(NSingleplayerSubmenu submenu)
        {
            try
            {
                var stdBtn = GetField<NSubmenuButton>(submenu, "_standardButton");
                var dailyBtn = GetField<NSubmenuButton>(submenu, "_dailyButton");
                var customBtn = GetField<NSubmenuButton>(submenu, "_customButton");
                if (customBtn == null) return;
                var parent = customBtn.GetParent();
                if (parent == null) return;
                if (parent.GetNodeOrNull<Node>(ClimbButtonName) != null) return;

                // Duplicate WITHOUT DuplicateFlags.Signals (1) so we don't inherit OpenCustomScreen!
                int dupFlags = (int)(Node.DuplicateFlags.Groups | Node.DuplicateFlags.Scripts | Node.DuplicateFlags.UseInstantiation);
                var climbBtn = customBtn.Duplicate(dupFlags) as NSubmenuButton;
                if (climbBtn == null) return;
                climbBtn.Name = ClimbButtonName;
                parent.AddChild(climbBtn);

                // Reposition all 4 buttons symmetrically (width 330, gap 40)
                if (stdBtn != null) { stdBtn.OffsetLeft = -720f; stdBtn.OffsetRight = -390f; }
                if (dailyBtn != null) { dailyBtn.OffsetLeft = -350f; dailyBtn.OffsetRight = -20f; }
                customBtn.OffsetLeft = 20f; customBtn.OffsetRight = 350f;
                climbBtn.OffsetLeft = 390f; climbBtn.OffsetRight = 720f;

                climbBtn.Connect(
                    NClickableControl.SignalName.Released,
                    Callable.From<NButton>(_ => OnAscensionClimbPressed(submenu)),
                    0u);

                ApplyClimbButtonLabels(climbBtn);
                climbBtn.SetEnabled(true);
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnSingleplayerSubmenuReady error: {ex}");
            }
        }

        public static void OnSingleplayerSubmenuRefresh(NSingleplayerSubmenu submenu)
        {
            try
            {
                // Unlock Daily & Custom modes from the start
                var dailyBtn = GetField<NSubmenuButton>(submenu, "_dailyButton");
                if (dailyBtn != null) dailyBtn.SetEnabled(true);
                var customBtn = GetField<NSubmenuButton>(submenu, "_customButton");
                if (customBtn != null) customBtn.SetEnabled(true);

                var parent = customBtn?.GetParent();
                var climbBtn = parent?.GetNodeOrNull<NSubmenuButton>(ClimbButtonName);
                if (climbBtn != null)
                {
                    climbBtn.SetEnabled(true);
                    ApplyClimbButtonLabels(climbBtn);
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnSingleplayerSubmenuRefresh error: {ex}");
            }
        }

        private static void ApplyClimbButtonLabels(NSubmenuButton btn)
        {
            var title = GetField<MegaLabel>(btn, "_title");
            if (title != null) title.SetTextAutoSize(ClimbTitle);
            var desc = GetField<MegaRichTextLabel>(btn, "_description");
            if (desc != null) desc.SetTextAutoSize(ClimbDesc);
        }

        public static void ClearClimbSelection()
        {
            ClimbSelected = false;
        }

        private static void OnAscensionClimbPressed(NSingleplayerSubmenu submenu)
        {
            try
            {
                ClimbSelected = true;
                OptDiverse = true;
                OptColorless = true;
                var stack = GetField<NSubmenuStack>(submenu, "_stack");
                if (stack == null) return;
                var charScreen = stack.GetSubmenuType<NCharacterSelectScreen>();
                charScreen.InitializeSingleplayer();
                stack.Push(charScreen);
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnAscensionClimbPressed error: {ex}");
            }
        }

        // ---- 2. Character Select Screen: A0 lock + Diverse & Colorless checkboxes ----

        public static void OnCharSelectOpened(NCharacterSelectScreen screen)
        {
            try
            {
                var ascPanel = GetField<NAscensionPanel>(screen, "_ascensionPanel");
                var panel = EnsureOptionsPanel(screen);

                if (ClimbSelected)
                {
                    OptDiverse = true;
                    OptColorless = true;
                    ForceAscensionZero(screen, ascPanel);
                    if (panel != null)
                    {
                        var cbDiv = panel.FindChild("CbDiverse", true, false) as CheckBox;
                        var cbCol = panel.FindChild("CbColorless", true, false) as CheckBox;
                        if (cbDiv != null) cbDiv.SetPressedNoSignal(true);
                        if (cbCol != null) cbCol.SetPressedNoSignal(true);
                        panel.Visible = true;
                    }
                }
                else
                {
                    if (panel != null) panel.Visible = false;
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnCharSelectOpened error: {ex}");
            }
        }

        public static void OnCharSelectCharacterSelected(NCharacterSelectScreen screen)
        {
            if (!ClimbSelected) return;
            try
            {
                var ascPanel = GetField<NAscensionPanel>(screen, "_ascensionPanel");
                ForceAscensionZero(screen, ascPanel);
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnCharSelectCharacterSelected error: {ex}");
            }
        }

        private static void ForceAscensionZero(NCharacterSelectScreen screen, NAscensionPanel ascPanel)
        {
            if (ascPanel != null)
            {
                ascPanel.SetAscensionLevel(0);
                ascPanel.Visible = false;
            }
            var lobby = screen.Lobby;
            if (lobby != null && lobby.Ascension != 0)
            {
                lobby.SyncAscensionChange(0);
            }
        }

        private static Control EnsureOptionsPanel(NCharacterSelectScreen screen)
        {
            var existing = screen.GetNodeOrNull<Control>(ClimbPanelName);
            if (existing != null) return existing;

            var panel = new PanelContainer();
            panel.Name = ClimbPanelName;
            panel.AnchorLeft = 0.5f;
            panel.AnchorRight = 0.5f;
            panel.AnchorTop = 1.0f;
            panel.AnchorBottom = 1.0f;
            panel.OffsetLeft = -230f;
            panel.OffsetRight = 230f;
            panel.OffsetTop = -205f;
            panel.OffsetBottom = -55f;

            var style = new StyleBoxFlat();
            style.BgColor = new Color(0.08f, 0.08f, 0.12f, 0.88f);
            style.BorderColor = new Color(0.88f, 0.72f, 0.28f, 0.9f);
            style.SetBorderWidthAll(2);
            style.SetCornerRadiusAll(8);
            style.SetContentMarginAll(12);
            panel.AddThemeStyleboxOverride("panel", style);

            var vbox = new VBoxContainer();
            vbox.AddThemeConstantOverride("separation", 6);
            panel.AddChild(vbox);

            var header = new Label();
            header.Text = ClimbHeader;
            header.HorizontalAlignment = HorizontalAlignment.Center;
            header.AddThemeColorOverride("font_color", new Color(0.98f, 0.84f, 0.35f, 1.0f));
            header.AddThemeFontSizeOverride("font_size", 24);
            vbox.AddChild(header);

            var cbDiv = new CheckBox();
            cbDiv.Name = "CbDiverse";
            cbDiv.Text = "Diverse (All Cards)";
            cbDiv.ButtonPressed = true;
            cbDiv.AddThemeFontSizeOverride("font_size", 20);
            cbDiv.Toggled += pressed => { OptDiverse = pressed; };
            vbox.AddChild(cbDiv);

            var cbCol = new CheckBox();
            cbCol.Name = "CbColorless";
            cbCol.Text = "Colorless Cards";
            cbCol.ButtonPressed = true;
            cbCol.AddThemeFontSizeOverride("font_size", 20);
            cbCol.Toggled += pressed => { OptColorless = pressed; };
            vbox.AddChild(cbCol);

            screen.AddChild(panel);
            return panel;
        }

        public static void OnBeforeStartSingleplayerRun(NCharacterSelectScreen screen)
        {
            try
            {
                if (ClimbSelected)
                {
                    var ascPanel = GetField<NAscensionPanel>(screen, "_ascensionPanel");
                    ForceAscensionZero(screen, ascPanel);
                    Active = true;
                    ClimbSelected = false;
                }
                else
                {
                    Active = false;
                    PersistState(null);
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnBeforeStartSingleplayerRun error: {ex}");
            }
        }

        // ---- 3. Run Setup & Save/Continue Persistence ----

        public static void OnSetUpNewSingleplayer(RunState state)
        {
            try
            {
                if (Active && state != null)
                {
                    PersistState(state.Rng?.StringSeed);
                }
                else
                {
                    Active = false;
                    PersistState(null);
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnSetUpNewSingleplayer error: {ex}");
            }
        }

        public static void OnSetUpSavedSingleplayer(RunState state)
        {
            try
            {
                ClimbSelected = false;
                Active = false;
                var saved = LoadPersistedState();
                if (saved != null && saved.Active && state?.Rng != null &&
                    string.Equals(saved.Seed, state.Rng.StringSeed, StringComparison.Ordinal))
                {
                    Active = true;
                    OptDiverse = saved.Diverse;
                    OptColorless = saved.Colorless;
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] OnSetUpSavedSingleplayer error: {ex}");
            }
        }

        // ---- 4. Diverse (All Cards) & Colorless Cards Card Pools ----

        public static CardCreationOptions ModifyCardRewardOptions(IRunState runState, Player player, CardCreationOptions options)
        {
            if (!Active || options == null) return options;
            try
            {
                int flags = (int)options.Flags;
                if ((flags & 16) != 0 || (flags & 128) == 0) return options;

                IEnumerable<CardPoolModel> pools = options.CardPools;
                bool changed = false;

                if (OptDiverse)
                {
                    pools = pools.Union(ModelDb.AllCharacters.Select(c => c.CardPool));
                    changed = true;
                }
                if (OptColorless)
                {
                    pools = pools.Union(new CardPoolModel[] { ModelDb.CardPool<ColorlessCardPool>() });
                    changed = true;
                }
                return changed ? options.WithCardPools(pools) : options;
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] ModifyCardRewardOptions error: {ex}");
                return options;
            }
        }

        public static IEnumerable<CardModel> ModifyMerchantCardPool(IRunState runState, Player player, IEnumerable<CardModel> options)
        {
            if (!Active || options == null || player == null || runState == null) return options;
            try
            {
                var arr = options.ToArray();
                var ownPool = player.Character?.CardPool;
                if (ownPool == null || !arr.Any(c => c != null && c.Pool == ownPool))
                    return arr;

                IEnumerable<CardModel> res = arr;
                if (OptDiverse)
                {
                    foreach (var ch in ModelDb.AllCharacters)
                    {
                        if (ch.CardPool != null && ch.CardPool != ownPool)
                        {
                            res = res.Concat(ch.CardPool.GetUnlockedCards(player.UnlockState, runState.CardMultiplayerConstraint));
                        }
                    }
                }
                if (OptColorless)
                {
                    var cp = ModelDb.CardPool<ColorlessCardPool>();
                    if (cp != null)
                    {
                        res = res.Concat(cp.GetUnlockedCards(player.UnlockState, runState.CardMultiplayerConstraint));
                    }
                }
                return res;
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] ModifyMerchantCardPool error: {ex}");
                return options;
            }
        }

        // ---- 5. Act 3 -> Act 1 Ascension Loop (A0 -> A10) ----

        public static bool TryAdvanceAscensionClimb(RunManager rm)
        {
            if (!Active || rm == null) return false;
            try
            {
                var state = GetProp<RunState>(rm, "State");
                if (state == null) return false;
                if (state.CurrentRoom != null && state.CurrentRoom.IsVictoryRoom) return false;
                if (state.AscensionLevel >= MaxAscension)
                {
                    Active = false;
                    PersistState(null);
                    return false;
                }

                int nextAsc = state.AscensionLevel + 1;
                SetField(state, "<AscensionLevel>k__BackingField", nextAsc);
                SetProp(rm, "AscensionManager", new AscensionManager(nextAsc));

                foreach (var player in state.Players)
                {
                    if (nextAsc == (int)AscensionLevel.TightBelt)
                    {
                        player.SubtractFromMaxPotionCount(1);
                    }
                    else if (nextAsc == (int)AscensionLevel.AscendersBane)
                    {
                        var bane = state.CreateCard<AscendersBane>(player);
                        bane.FloorAddedToDeck = state.TotalFloor;
                        player.Deck.AddInternal(bane, -1, false);
                    }
                }

                uint baseSeed = state.Rng != null ? (uint)state.Rng.Seed : 1u;
                var actRng = new Rng(baseSeed + (uint)(nextAsc * 7919));
                var newActs = ActModel.GetRandomList(actRng, state.UnlockState, false)
                    .Select(a => a.ToMutable())
                    .ToList();
                SetField(state, "<Acts>k__BackingField", (IReadOnlyList<ActModel>)newActs);
                // Clear per-ascension map point history so CurrentMapPointHistoryEntry & GetHistoryEntryFor
                // track the new A+1 acts instead of returning the stale previous Act 3 Boss entry.
                var mapHistory = GetField<System.Collections.IList>(state, "_mapPointHistory");
                mapHistory?.Clear();
                // Reset ActChangeSynchronizer._lastTransitioningActIndex so beating A+1 Act 1 Boss
                // (actIndex == 0) is not rejected by `actIndex <= _lastTransitioningActIndex` (2).
                if (rm.ActChangeSynchronizer != null)
                {
                    SetField(rm.ActChangeSynchronizer, "_lastTransitioningActIndex", -1);
                }
                var genRooms = rm.GetType().GetMethod("GenerateRooms", BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public, null, Type.EmptyTypes, null);
                if (genRooms != null)
                {
                    genRooms.Invoke(rm, null);
                }
                else
                {
                    foreach (var act in newActs)
                    {
                        act.GenerateRooms(actRng, state.UnlockState, false);
                    }
                }

                var topBar = NRun.Instance?.GlobalUi?.TopBar;
                if (topBar != null)
                {
                    var ascIcon = GetField<Control>(topBar, "_ascensionIcon");
                    if (ascIcon != null) ascIcon.Visible = true;
                    var ascLbl = GetField<MegaLabel>(topBar, "_ascensionLabel");
                    if (ascLbl != null) ascLbl.SetTextAutoSize(nextAsc.ToString());
                }

                PersistState(state.Rng?.StringSeed);
                return true;
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimb] TryAdvanceAscensionClimb error: {ex}");
                return false;
            }
        }
    }
}
