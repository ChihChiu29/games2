using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Reflection.Emit;
using HarmonyLib;
using MegaCrit.Sts2.Core.Combat;
using MegaCrit.Sts2.Core.Entities.Merchant;
using MegaCrit.Sts2.Core.Entities.Players;
using MegaCrit.Sts2.Core.Entities.RestSite;
using MegaCrit.Sts2.Core.Hooks;
using MegaCrit.Sts2.Core.Logging;
using MegaCrit.Sts2.Core.Modding;
using MegaCrit.Sts2.Core.Models;
using MegaCrit.Sts2.Core.Nodes.GodotExtensions;
using MegaCrit.Sts2.Core.Nodes.Screens.CharacterSelect;
using MegaCrit.Sts2.Core.Nodes.Screens.MainMenu;
using MegaCrit.Sts2.Core.Nodes.Screens.Shops;
using MegaCrit.Sts2.Core.Runs;
using MegaCrit.Sts2.Core.Unlocks;

namespace AscensionClimbQoL
{
    [ModInitializer("Initialize")]
    public static class ModEntry
    {
        public const string ModVersion = "1.2.0";
        public const int GoldMultiplier = 5;
        public const int StartingPotionSlots = 5;
        public const int CardsPerTurn = 6;
        public const int CampfireUses = 3;

        private static bool _initialized;

        public static void Initialize()
        {
            if (_initialized) return;
            _initialized = true;
            try
            {
                var harmony = new Harmony("gamemods.AscensionClimbQoL");
                harmony.PatchAll(typeof(ModEntry).Assembly);
                Log.Info($"[AscensionClimbQoL] v{ModVersion} initialized (Harmony patches applied).");
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimbQoL] Failed to initialize: {ex}");
            }
        }
    }

    // ---- 1. 5x Gold ----
    [HarmonyPatch(typeof(Hook), nameof(Hook.ModifyGoldGained))]
    internal static class GoldPatch
    {
        private static void Postfix(ref decimal __result)
        {
            if (__result > 0m)
            {
                __result *= ModEntry.GoldMultiplier;
            }
        }
    }

    // ---- 2. 5 Starting Potion Slots ----
    [HarmonyPatch(typeof(Player), nameof(Player.CreateForNewRun), new[] { typeof(CharacterModel), typeof(UnlockState), typeof(ulong) })]
    internal static class PotionSlotsPatch
    {
        private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
        {
            var list = instructions.ToList();
            for (int i = 1; i + 2 < list.Count; i++)
            {
                if (list[i].opcode == OpCodes.Ldc_I4_3
                    && list[i - 1].operand is MethodInfo prevM && prevM.Name == "get_StartingGold"
                    && list[i + 2].operand is MethodInfo nextM && nextM.Name == "get_BaseOrbSlotCount")
                {
                    list[i] = new CodeInstruction(OpCodes.Ldc_I4, ModEntry.StartingPotionSlots);
                    break;
                }
            }
            return list;
        }
    }

    // ---- 3. 6 Cards Drawn Per Turn ----
    [HarmonyPatch]
    internal static class HandDrawPatch
    {
        private static MethodBase TargetMethod()
        {
            var sm = typeof(CombatManager)
                .GetNestedTypes(BindingFlags.NonPublic | BindingFlags.Public)
                .FirstOrDefault(t => t.Name.StartsWith("<SetupPlayerTurn>d__"));
            return sm?.GetMethod("MoveNext", BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public);
        }

        private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
        {
            var list = instructions.ToList();
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i].opcode == OpCodes.Ldc_I4_5)
                {
                    bool followedByHook = false;
                    for (int j = i + 1; j < list.Count && j <= i + 12; j++)
                    {
                        if (list[j].operand is MethodInfo mi && mi.Name == "ModifyHandDraw")
                        {
                            followedByHook = true;
                            break;
                        }
                    }
                    if (followedByHook)
                    {
                        list[i] = new CodeInstruction(OpCodes.Ldc_I4, ModEntry.CardsPerTurn);
                        break;
                    }
                }
            }
            return list;
        }
    }

    // ---- 4. Unlimited Flat-Price Shop Card Removal ----
    internal static class ShopRemovalHelpers
    {
        public static bool HasRemovableCards(MerchantCardRemovalEntry entry)
        {
            if (entry == null) return true;
            var player = ClimbRuntime.GetField<Player>(entry, "_player");
            var cards = player?.Deck?.Cards;
            if (cards == null) return true;
            for (int i = 0; i < cards.Count; i++)
            {
                var c = cards[i];
                if (c != null && c.IsRemovable) return true;
            }
            return false;
        }
    }

    [HarmonyPatch(typeof(MerchantCardRemovalEntry), "CalcCost")]
    internal static class ShopRemovalFlatCostPatch
    {
        private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
        {
            var list = instructions.ToList();
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i].opcode == OpCodes.Call && list[i].operand is MethodInfo mi && mi.Name == "get_PriceIncrease")
                {
                    list[i] = new CodeInstruction(OpCodes.Ldc_I4_0);
                    break;
                }
            }
            return list;
        }
    }

    [HarmonyPatch(typeof(MerchantCardRemovalEntry), MethodType.Constructor, new[] { typeof(Player) })]
    internal static class ShopRemovalCtorPatch
    {
        private static void Postfix(MerchantCardRemovalEntry __instance)
        {
            if (!ShopRemovalHelpers.HasRemovableCards(__instance))
            {
                ClimbRuntime.SetProp(__instance, "Used", true);
            }
        }
    }

    [HarmonyPatch(typeof(NMerchantCardRemoval), "OnCardRemovalUsed")]
    internal static class ShopRemovalUsedPatch
    {
        private static bool Prefix(NMerchantCardRemoval __instance)
        {
            var entry = ClimbRuntime.GetField<MerchantCardRemovalEntry>(__instance, "_removalEntry");
            if (entry == null) return true;
            entry.CalcCost();
            if (!ShopRemovalHelpers.HasRemovableCards(entry))
            {
                entry.SetUsed();
            }
            var upd = __instance.GetType().GetMethod("UpdateVisual", BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public);
            upd?.Invoke(__instance, null);
            return false;
        }
    }

    // ---- 5. 3x Rest Site Uses (Rest / Smith Mix) ----
    [HarmonyPatch(typeof(Hook), nameof(Hook.ShouldDisableRemainingRestSiteOptions))]
    internal static class RestSiteMultiUsePatch
    {
        private static void Postfix(IRunState runState, Player player, ref bool __result)
        {
            if (!__result || runState == null || player == null) return;
            try
            {
                var mph = runState.CurrentMapPointHistoryEntry;
                var pe = mph?.GetEntry(player.NetId);
                var choices = pe?.RestSiteChoices;
                if (choices == null || choices.Count < 1 || choices.Count >= ModEntry.CampfireUses) return;

                string last = choices[choices.Count - 1];
                if (last != "HEAL" && last != "SMITH") return;

                var sync = RunManager.Instance?.RestSiteSynchronizer;
                if (sync == null) return;
                var opts = sync.GetOptionsForPlayer(player) as List<RestSiteOption>;
                if (opts == null) return;

                for (int i = 0; i < opts.Count; i++)
                {
                    if (opts[i] != null && opts[i].OptionId == last)
                    {
                        // Duplicate chosen HEAL/SMITH right after itself; caller's RemoveAt drops the original slot
                        opts.Insert(i + 1, opts[i]);
                        __result = false;
                        return;
                    }
                }
            }
            catch (Exception ex)
            {
                Log.Error($"[AscensionClimbQoL] RestSiteMultiUsePatch error: {ex}");
            }
        }
    }

    // ---- 6. All 5 Characters Unlocked (Cards/Relics/Epochs Untouched) ----
    [HarmonyPatch(typeof(UnlockState), nameof(UnlockState.Characters), MethodType.Getter)]
    internal static class UnlockAllCharactersPatch
    {
        private static bool Prefix(ref IEnumerable<CharacterModel> __result)
        {
            __result = ModelDb.AllCharacters;
            return false;
        }
    }

    // ---- 7. Ascension Climb (A0 -> A10) & Daily/Custom Mode Unlocks ----
    [HarmonyPatch(typeof(NSingleplayerSubmenu), "_Ready")]
    internal static class SingleplayerReadyPatch
    {
        private static void Postfix(NSingleplayerSubmenu __instance) => ClimbRuntime.OnSingleplayerSubmenuReady(__instance);
    }

    [HarmonyPatch(typeof(NSingleplayerSubmenu), "RefreshButtons")]
    internal static class SingleplayerRefreshPatch
    {
        private static void Postfix(NSingleplayerSubmenu __instance) => ClimbRuntime.OnSingleplayerSubmenuRefresh(__instance);
    }

    [HarmonyPatch(typeof(NSingleplayerSubmenu), "OpenCharacterSelect", new[] { typeof(NButton) })]
    internal static class SingleplayerOpenCharPatch
    {
        private static void Prefix() => ClimbRuntime.ClearClimbSelection();
    }

    [HarmonyPatch(typeof(NSingleplayerSubmenu), "OpenDailyScreen", new[] { typeof(NButton) })]
    internal static class SingleplayerOpenDailyBtnPatch
    {
        private static void Prefix() => ClimbRuntime.ClearClimbSelection();
    }

    [HarmonyPatch(typeof(NSingleplayerSubmenu), "OpenDailyScreen", new Type[0])]
    internal static class SingleplayerOpenDailyNoArgPatch
    {
        private static void Prefix() => ClimbRuntime.ClearClimbSelection();
    }

    [HarmonyPatch(typeof(NSingleplayerSubmenu), "OpenCustomScreen", new[] { typeof(NButton) })]
    internal static class SingleplayerOpenCustomPatch
    {
        private static void Prefix() => ClimbRuntime.ClearClimbSelection();
    }

    [HarmonyPatch(typeof(NCharacterSelectScreen), "OnSubmenuOpened")]
    internal static class CharSelectOpenedPatch
    {
        private static void Postfix(NCharacterSelectScreen __instance) => ClimbRuntime.OnCharSelectOpened(__instance);
    }

    [HarmonyPatch(typeof(NCharacterSelectScreen), "SelectCharacter")]
    internal static class CharSelectSelectedPatch
    {
        private static void Postfix(NCharacterSelectScreen __instance) => ClimbRuntime.OnCharSelectCharacterSelected(__instance);
    }

    [HarmonyPatch(typeof(NCharacterSelectScreen), "StartNewSingleplayerRun")]
    internal static class CharSelectStartPatch
    {
        private static void Prefix(NCharacterSelectScreen __instance) => ClimbRuntime.OnBeforeStartSingleplayerRun(__instance);
    }

    [HarmonyPatch(typeof(RunManager), "SetUpNewSingleplayer")]
    internal static class RunSetUpNewPatch
    {
        private static void Prefix(RunState state) => ClimbRuntime.OnSetUpNewSingleplayer(state);
    }

    [HarmonyPatch(typeof(RunManager), "SetUpSavedSingleplayer")]
    internal static class RunSetUpSavedPatch
    {
        private static void Prefix(RunState state) => ClimbRuntime.OnSetUpSavedSingleplayer(state);
    }

    [HarmonyPatch(typeof(Hook), nameof(Hook.ModifyCardRewardCreationOptions))]
    internal static class CardRewardPoolPatch
    {
        private static void Postfix(IRunState runState, Player player, ref CardCreationOptions __result)
        {
            __result = ClimbRuntime.ModifyCardRewardOptions(runState, player, __result);
        }
    }

    [HarmonyPatch(typeof(Hook), nameof(Hook.ModifyMerchantCardPool))]
    internal static class MerchantCardPoolPatch
    {
        private static void Postfix(IRunState runState, Player player, ref IEnumerable<CardModel> __result)
        {
            __result = ClimbRuntime.ModifyMerchantCardPool(runState, player, __result);
        }
    }

    [HarmonyPatch(typeof(RunManager), nameof(RunManager.EnterNextAct))]
    internal static class EnterNextActLoopPatch
    {
        private static bool Prefix(RunManager __instance, ref System.Threading.Tasks.Task __result)
        {
            if (!ClimbRuntime.Active || __instance == null) return true;
            var state = ClimbRuntime.GetProp<RunState>(__instance, "State");
            if (state != null && state.CurrentActIndex >= state.Acts.Count - 1)
            {
                if (ClimbRuntime.TryAdvanceAscensionClimb(__instance))
                {
                    __result = __instance.EnterAct(0);
                    return false;
                }
            }
            return true;
        }
    }
}
