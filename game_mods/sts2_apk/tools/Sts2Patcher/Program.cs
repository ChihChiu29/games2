// Sts2Patcher: Mono.Cecil-based IL patcher for Slay the Spire 2 (sts2.dll, Android APK v0.111.0).
//
// Usage: Sts2Patcher <in sts2.dll> <out sts2.dll> <goldMult> <potionSlots> <cardsPerTurn> <campfireUses>
//
// Patches (every original instruction is asserted before modification):
//   1. Hook.ModifyGoldGained                -> result *= goldMult
//   2. Player.CreateForNewRun               -> starting potion slots (ldc.i4.3 -> potionSlots)
//   3. CombatManager.<SetupPlayerTurn>      -> base hand draw (ldc.i4.5 -> cardsPerTurn)
//   4. MerchantCardRemovalEntry.CalcCost    -> flat price (PriceIncrease * removalsUsed -> 0)
//      NMerchantCardRemoval.OnCardRemovalUsed -> SetUsed() only when no removable cards remain
//      MerchantCardRemovalEntry..ctor      -> SOLD OUT on shop entry when no removable cards remain
//   5. RestSiteSynchronizer.<ChooseOption>  -> HEAL/SMITH stay available until campfireUses choices were made
using Mono.Cecil;
using Mono.Cecil.Cil;
using Mono.Cecil.Rocks;

static class P
{
    static ModuleDefinition M;

    static void Fail(string msg) => throw new Exception("PATCH ASSERTION FAILED: " + msg);

    static TypeDefinition T(string fullName) =>
        M.GetType(fullName) ?? M.GetTypes().FirstOrDefault(t => t.FullName == fullName) ?? throw new Exception("type not found: " + fullName);

    static MethodDefinition Meth(TypeDefinition t, string name, int paramCount = -1) =>
        t.Methods.SingleOrDefault(m => m.Name == name && (paramCount < 0 || m.Parameters.Count == paramCount))
        ?? throw new Exception($"method not found: {t.FullName}::{name}/{paramCount}");

    static MethodReference Ref(string fullName) =>
        M.GetMemberReferences().OfType<MethodReference>().FirstOrDefault(r => r.FullName == fullName)
        ?? throw new Exception("member reference not found: " + fullName);

    static void Begin(MethodDefinition m) => m.Body.SimplifyMacros();
    static void End(MethodDefinition m) => m.Body.OptimizeMacros();

    static int Main(string[] a)
    {
        string inPath = a[0], outPath = a[1];
        int gold = int.Parse(a[2]), potions = int.Parse(a[3]), draw = int.Parse(a[4]), uses = int.Parse(a[5]);
        if (gold < 1 || gold > 127 || potions < 1 || potions > 8 || draw < 1 || draw > 8 || uses < 1 || uses > 10)
            Fail("argument out of range");

        var resolver = new DefaultAssemblyResolver();
        resolver.AddSearchDirectory(Path.GetDirectoryName(Path.GetFullPath(inPath)));
        M = ModuleDefinition.ReadModule(inPath, new ReaderParameters { ReadingMode = ReadingMode.Immediate, AssemblyResolver = resolver });

        PatchGold(gold);
        PatchPotions(potions);
        PatchDraw(draw);
        PatchShop();
        PatchRestSite(uses);

        M.Write(outPath);
        Console.WriteLine($"[Sts2Patcher] wrote {outPath}: gold x{gold}, potions {potions}, draw {draw}, campfire uses {uses}, unlimited flat removal");
        return 0;
    }

    // ---------------------------------------------------------------- 1. gold
    static void PatchGold(int mult)
    {
        var m = Meth(T("MegaCrit.Sts2.Core.Hooks.Hook"), "ModifyGoldGained");
        var ins = m.Body.Instructions;
        var rets = ins.Where(i => i.OpCode == OpCodes.Ret).ToList();
        if (rets.Count != 1 || rets[0] != ins[^1]) Fail("ModifyGoldGained: expected single trailing ret");
        if (ins[^2].OpCode.Code != Code.Ldloc_0) Fail("ModifyGoldGained: expected ldloc.0 before ret");
        if (ins.Any(i => i.OpCode == OpCodes.Ldc_I4_S && i.Next?.Operand is MethodReference r && r.Name == "op_Implicit" && i.Next.Next?.Operand is MethodReference r2 && r2.Name == "op_Multiply"))
            Fail("ModifyGoldGained: already patched");
        var il = m.Body.GetILProcessor();
        Begin(m);
        var ret = rets[0];
        il.InsertBefore(ret, il.Create(OpCodes.Ldc_I4, mult));
        il.InsertBefore(ret, il.Create(OpCodes.Call, Ref("System.Decimal System.Decimal::op_Implicit(System.Int32)")));
        il.InsertBefore(ret, il.Create(OpCodes.Call, Ref("System.Decimal System.Decimal::op_Multiply(System.Decimal,System.Decimal)")));
        End(m);
        Console.WriteLine($"  [1] Hook.ModifyGoldGained: result *= {mult}");
    }

    // ---------------------------------------------------------------- 2. potion slots
    static void PatchPotions(int potions)
    {
        var m = T("MegaCrit.Sts2.Core.Entities.Players.Player").Methods
            .Single(x => x.Name == "CreateForNewRun" && x.Parameters.Count == 3);
        var i = m.Body.Instructions.SingleOrDefault(x => x.Offset == 0x1A) ?? throw new Exception("CreateForNewRun IL_001a missing");
        if (i.OpCode != OpCodes.Ldc_I4_3) Fail($"CreateForNewRun IL_001a expected ldc.i4.3, got {i}");
        if (!(i.Previous.Operand is MethodReference p && p.Name == "get_StartingGold")) Fail("CreateForNewRun: ldc.i4.3 not after get_StartingGold");
        if (!(i.Next.Next.Operand is MethodReference q && q.Name == "get_BaseOrbSlotCount")) Fail("CreateForNewRun: ldc.i4.3 not before get_BaseOrbSlotCount");
        i.OpCode = OpCodes.Ldc_I4; i.Operand = potions;
        m.Body.OptimizeMacros();
        Console.WriteLine($"  [2] Player.CreateForNewRun: starting potion slots 3 -> {potions}");
    }

    // ---------------------------------------------------------------- 3. hand draw
    static void PatchDraw(int draw)
    {
        var m = (MethodDefinition)M.LookupToken(0x0600B3D0);
        if (m.Name != "MoveNext" || m.DeclaringType.Name != "<SetupPlayerTurn>d__102" || m.DeclaringType.DeclaringType.Name != "CombatManager")
            Fail("draw: token 0x0600B3D0 is not CombatManager/<SetupPlayerTurn>d__102::MoveNext");
        var i = m.Body.Instructions.SingleOrDefault(x => x.Offset == 0x1E9) ?? throw new Exception("SetupPlayerTurn IL_01e9 missing");
        if (i.OpCode != OpCodes.Ldc_I4_5) Fail($"SetupPlayerTurn IL_01e9 expected ldc.i4.5, got {i}");
        bool sawHook = false;
        for (var j = i.Next; j != null && j.Offset < i.Offset + 32; j = j.Next)
            if (j.Operand is MethodReference r && r.Name == "ModifyHandDraw") { sawHook = true; break; }
        if (!sawHook) Fail("SetupPlayerTurn: ldc.i4.5 is not followed by Hook.ModifyHandDraw");
        i.OpCode = OpCodes.Ldc_I4; i.Operand = draw;
        m.Body.OptimizeMacros();
        Console.WriteLine($"  [3] CombatManager.SetupPlayerTurn: base hand draw 5 -> {draw}");
    }

    // ---------------------------------------------------------------- 4. shop removal
    static void PatchShop()
    {
        var entry = T("MegaCrit.Sts2.Core.Entities.Merchant.MerchantCardRemovalEntry");
        var baseEntry = T("MegaCrit.Sts2.Core.Entities.Merchant.MerchantEntry");
        var player = T("MegaCrit.Sts2.Core.Entities.Players.Player");
        var cardPileT = T("MegaCrit.Sts2.Core.Entities.Cards.CardPile");
        var cardModel = T("MegaCrit.Sts2.Core.Models.CardModel");

        var fPlayer = baseEntry.Fields.Single(f => f.Name == "_player");
        var getDeck = player.Properties.Single(p => p.Name == "Deck").GetMethod;
        if (getDeck.ReturnType.FullName != cardPileT.FullName) Fail("Player.Deck is not CardPile");
        var getCards = cardPileT.Properties.Single(p => p.Name == "Cards").GetMethod;
        var getRemovable = cardModel.Properties.Single(p => p.Name == "IsRemovable").GetMethod;
        var setUsed = entry.Properties.Single(p => p.Name == "Used").SetMethod;
        var setUsedPublic = Meth(entry, "SetUsed", 0);
        var calcCost = Meth(entry, "CalcCost", 0);
        var cntRef = Ref("System.Int32 System.Collections.Generic.IReadOnlyCollection`1<MegaCrit.Sts2.Core.Models.CardModel>::get_Count()");
        var itemRef = Ref("!0 System.Collections.Generic.IReadOnlyList`1<MegaCrit.Sts2.Core.Models.CardModel>::get_Item(System.Int32)");

        // 4a. CalcCost: replace `call get_PriceIncrease` with `ldc.i4.0` -> _cost = BaseCost + 0 * removalsUsed
        var cc = calcCost.Body.Instructions;
        var inc = cc.SingleOrDefault(x => x.OpCode == OpCodes.Call && x.Operand is MethodReference r && r.Name == "get_PriceIncrease")
                  ?? throw new Exception("CalcCost: get_PriceIncrease call not found (already patched?)");
        if (!(inc.Previous.Operand is MethodReference b && b.Name == "get_BaseCost")) Fail("CalcCost layout changed");
        if (cc.Count(x => x.OpCode == OpCodes.Mul) != 1 || cc.Count(x => x.OpCode == OpCodes.Add) != 1) Fail("CalcCost: expected one mul + one add");
        inc.OpCode = OpCodes.Ldc_I4_0; inc.Operand = null;
        Console.WriteLine("  [4a] MerchantCardRemovalEntry.CalcCost: flat BaseCost (no +PriceIncrease per removal)");

        // 4b. new private instance bool ModHasRemovableCards()
        var hasRem = new MethodDefinition("ModHasRemovableCards", MethodAttributes.Private | MethodAttributes.HideBySig, M.TypeSystem.Boolean);
        entry.Methods.Add(hasRem);
        var hb = hasRem.Body; hb.InitLocals = true;
        var vCards = new VariableDefinition(getCards.ReturnType); hb.Variables.Add(vCards);
        var vN = new VariableDefinition(M.TypeSystem.Int32); hb.Variables.Add(vN);
        var vI = new VariableDefinition(M.TypeSystem.Int32); hb.Variables.Add(vI);
        var vPile = new VariableDefinition(cardPileT); hb.Variables.Add(vPile);
        {
            var il = hb.GetILProcessor();
            var retTrue = il.Create(OpCodes.Ldc_I4_1);
            var retFalse = il.Create(OpCodes.Ldc_I4_0);
            var loopHead = il.Create(OpCodes.Ldloc, vI);
            var next = il.Create(OpCodes.Ldloc, vI);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ldfld, fPlayer); il.Emit(OpCodes.Brfalse, retTrue);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ldfld, fPlayer); il.Emit(OpCodes.Callvirt, getDeck); il.Emit(OpCodes.Stloc, vPile);
            il.Emit(OpCodes.Ldloc, vPile); il.Emit(OpCodes.Brfalse, retTrue);
            il.Emit(OpCodes.Ldloc, vPile); il.Emit(OpCodes.Callvirt, getCards); il.Emit(OpCodes.Stloc, vCards);
            il.Emit(OpCodes.Ldloc, vCards); il.Emit(OpCodes.Brfalse, retTrue);
            il.Emit(OpCodes.Ldloc, vCards); il.Emit(OpCodes.Callvirt, cntRef); il.Emit(OpCodes.Stloc, vN);
            il.Emit(OpCodes.Ldc_I4_0); il.Emit(OpCodes.Stloc, vI);
            il.Append(loopHead); il.Emit(OpCodes.Ldloc, vN); il.Emit(OpCodes.Bge, retFalse);
            il.Emit(OpCodes.Ldloc, vCards); il.Emit(OpCodes.Ldloc, vI); il.Emit(OpCodes.Callvirt, itemRef);
            il.Emit(OpCodes.Dup); var skipNull = il.Create(OpCodes.Pop);
            il.Emit(OpCodes.Brfalse, skipNull);
            il.Emit(OpCodes.Callvirt, getRemovable); il.Emit(OpCodes.Brtrue, retTrue);
            il.Emit(OpCodes.Br, next);
            il.Append(skipNull);
            il.Append(next); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Add); il.Emit(OpCodes.Stloc, vI); il.Emit(OpCodes.Br, loopHead);
            il.Append(retTrue); il.Emit(OpCodes.Ret);
            il.Append(retFalse); il.Emit(OpCodes.Ret);
            hb.OptimizeMacros();
        }

        // 4c. new public instance void ModAfterRemovalUsed(): CalcCost(); if (!ModHasRemovableCards()) Used = true;
        var after = new MethodDefinition("ModAfterRemovalUsed", MethodAttributes.Public | MethodAttributes.HideBySig, M.TypeSystem.Void);
        entry.Methods.Add(after);
        {
            var il = after.Body.GetILProcessor();
            var ret = il.Create(OpCodes.Ret);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Callvirt, calcCost);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Call, hasRem); il.Emit(OpCodes.Brtrue, ret);
            il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Call, setUsed);
            il.Append(ret);
            after.Body.OptimizeMacros();
        }

        // 4d. NMerchantCardRemoval.OnCardRemovalUsed: callvirt SetUsed() -> callvirt ModAfterRemovalUsed()
        var onUsed = Meth(T("MegaCrit.Sts2.Core.Nodes.Screens.Shops.NMerchantCardRemoval"), "OnCardRemovalUsed", 0);
        var setCalls = onUsed.Body.Instructions.Where(x => x.OpCode == OpCodes.Callvirt && x.Operand is MethodReference r && r.Name == "SetUsed").ToList();
        if (setCalls.Count != 1 || onUsed.Body.Instructions.Count != 6) Fail("NMerchantCardRemoval.OnCardRemovalUsed layout changed");
        setCalls[0].Operand = after;
        Console.WriteLine("  [4b] NMerchantCardRemoval.OnCardRemovalUsed: SOLD OUT only when no removable cards remain");

        // 4e. ctor: after CalcCost(), `if (!ModHasRemovableCards()) Used = true;` (SOLD OUT on shop entry)
        var ctor = entry.Methods.Single(x => x.IsConstructor && !x.IsStatic && x.Parameters.Count == 1);
        var ci = ctor.Body.Instructions;
        if (ci.Count != 6 || ci[^1].OpCode != OpCodes.Ret || !(ci[^2].Operand is MethodReference cr && cr.Name == "CalcCost")) Fail("MerchantCardRemovalEntry..ctor layout changed");
        {
            var il = ctor.Body.GetILProcessor();
            var ret = ci[^1];
            il.InsertBefore(ret, il.Create(OpCodes.Ldarg_0));
            il.InsertBefore(ret, il.Create(OpCodes.Call, hasRem));
            il.InsertBefore(ret, il.Create(OpCodes.Brtrue, ret));
            il.InsertBefore(ret, il.Create(OpCodes.Ldarg_0));
            il.InsertBefore(ret, il.Create(OpCodes.Ldc_I4_1));
            il.InsertBefore(ret, il.Create(OpCodes.Call, setUsed));
            ctor.Body.OptimizeMacros();
        }
        _ = setUsedPublic;
        Console.WriteLine("  [4c] MerchantCardRemovalEntry..ctor: SOLD OUT on shop entry when deck has no removable cards");
    }

    // ---------------------------------------------------------------- 5. rest site
    static void PatchRestSite(int uses)
    {
        var sync = T("MegaCrit.Sts2.Core.Multiplayer.Game.RestSiteSynchronizer");
        var sm = sync.NestedTypes.Single(t => t.Name.StartsWith("<ChooseOption>d__"));
        var moveNext = Meth(sm, "MoveNext", 0);
        var hookT = T("MegaCrit.Sts2.Core.Hooks.Hook");
        var vanilla = Meth(hookT, "ShouldDisableRemainingRestSiteOptions", 2);

        var sites = moveNext.Body.Instructions.Where(x => x.OpCode == OpCodes.Call && x.Operand is MethodReference r && r.FullName == vanilla.FullName).ToList();
        if (sites.Count != 1) Fail($"ChooseOption: expected 1 ShouldDisableRemainingRestSiteOptions call, found {sites.Count}");
        if (sites[0].Next.OpCode.Code != Code.Brfalse_S && sites[0].Next.OpCode.Code != Code.Brfalse) Fail("ChooseOption: call not followed by brfalse");

        var runStateT = T("MegaCrit.Sts2.Core.Runs.IRunState");
        var playerT = T("MegaCrit.Sts2.Core.Entities.Players.Player");
        var mphT = T("MegaCrit.Sts2.Core.Runs.History.MapPointHistoryEntry");
        var pmphT = T("MegaCrit.Sts2.Core.Runs.PlayerMapPointHistoryEntry");
        var runMgrT = T("MegaCrit.Sts2.Core.Runs.RunManager");
        var optT = T("MegaCrit.Sts2.Core.Entities.RestSite.RestSiteOption");

        var getCur = runStateT.Properties.Single(p => p.Name == "CurrentMapPointHistoryEntry").GetMethod;
        var getNetId = playerT.Properties.Single(p => p.Name == "NetId").GetMethod;
        var getEntry = mphT.Methods.Single(m => m.Name == "GetEntry" && m.Parameters.Count == 1 && m.Parameters[0].ParameterType.FullName == "System.UInt64");
        if (getEntry.ReturnType.FullName != pmphT.FullName) Fail("MapPointHistoryEntry.GetEntry return type changed");
        var getChoices = pmphT.Properties.Single(p => p.Name == "RestSiteChoices").GetMethod;
        var getInst = runMgrT.Properties.Single(p => p.Name == "Instance").GetMethod;
        var getSync = runMgrT.Properties.Single(p => p.Name == "RestSiteSynchronizer").GetMethod;
        var getOpts = sync.Methods.Single(m => m.Name == "GetOptionsForPlayer" && m.Parameters.Count == 1 && m.Parameters[0].ParameterType.FullName == playerT.FullName);
        var getOptId = optT.Properties.Single(p => p.Name == "OptionId").GetMethod;
        var strEq = Ref("System.Boolean System.String::op_Equality(System.String,System.String)");
        var lsCount = Ref("System.Int32 System.Collections.Generic.List`1<System.String>::get_Count()");
        var lsItem = Ref("!0 System.Collections.Generic.List`1<System.String>::get_Item(System.Int32)");
        var loCount = Ref("System.Int32 System.Collections.Generic.List`1<MegaCrit.Sts2.Core.Entities.RestSite.RestSiteOption>::get_Count()");
        var loItem = Ref("!0 System.Collections.Generic.List`1<MegaCrit.Sts2.Core.Entities.RestSite.RestSiteOption>::get_Item(System.Int32)");
        var loRemoveAt = Ref("System.Void System.Collections.Generic.List`1<MegaCrit.Sts2.Core.Entities.RestSite.RestSiteOption>::RemoveAt(System.Int32)");
        var loType = loItem.DeclaringType; // GenericInstanceType List<RestSiteOption>
        var loInsert = new MethodReference("Insert", M.TypeSystem.Void, loType) { HasThis = true };
        loInsert.Parameters.Add(new ParameterDefinition(M.TypeSystem.Int32));
        loInsert.Parameters.Add(new ParameterDefinition(loItem.ReturnType)); // !0
        _ = loRemoveAt;

        var h = new MethodDefinition("ModShouldDisableRemainingRestSiteOptions",
            MethodAttributes.Private | MethodAttributes.Static | MethodAttributes.HideBySig, M.TypeSystem.Boolean);
        h.Parameters.Add(new ParameterDefinition("runState", ParameterAttributes.None, runStateT));
        h.Parameters.Add(new ParameterDefinition("player", ParameterAttributes.None, playerT));
        sync.Methods.Add(h);
        var b = h.Body; b.InitLocals = true;
        var vVan = new VariableDefinition(M.TypeSystem.Boolean); b.Variables.Add(vVan);
        var vMph = new VariableDefinition(mphT); b.Variables.Add(vMph);
        var vPe = new VariableDefinition(pmphT); b.Variables.Add(vPe);
        var vCh = new VariableDefinition(getChoices.ReturnType); b.Variables.Add(vCh);
        var vN = new VariableDefinition(M.TypeSystem.Int32); b.Variables.Add(vN);
        var vLast = new VariableDefinition(M.TypeSystem.String); b.Variables.Add(vLast);
        var vList = new VariableDefinition(loType); b.Variables.Add(vList);
        var vI = new VariableDefinition(M.TypeSystem.Int32); b.Variables.Add(vI);
        var vRm = new VariableDefinition(runMgrT); b.Variables.Add(vRm);
        var vSy = new VariableDefinition(sync); b.Variables.Add(vSy);

        var il = b.GetILProcessor();
        var RET = il.Create(OpCodes.Ldloc, vVan);
        var OK = il.Create(OpCodes.Call, getInst);
        var LOOP = il.Create(OpCodes.Ldloc, vI);
        var NEXT = il.Create(OpCodes.Ldloc, vI);

        il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Ldarg_1); il.Emit(OpCodes.Call, vanilla); il.Emit(OpCodes.Stloc, vVan);
        il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldarg_1); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldarg_0); il.Emit(OpCodes.Callvirt, getCur); il.Emit(OpCodes.Stloc, vMph);
        il.Emit(OpCodes.Ldloc, vMph); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldloc, vMph); il.Emit(OpCodes.Ldarg_1); il.Emit(OpCodes.Callvirt, getNetId); il.Emit(OpCodes.Callvirt, getEntry); il.Emit(OpCodes.Stloc, vPe);
        il.Emit(OpCodes.Ldloc, vPe); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldloc, vPe); il.Emit(OpCodes.Callvirt, getChoices); il.Emit(OpCodes.Stloc, vCh);
        il.Emit(OpCodes.Ldloc, vCh); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldloc, vCh); il.Emit(OpCodes.Callvirt, lsCount); il.Emit(OpCodes.Stloc, vN);
        il.Emit(OpCodes.Ldloc, vN); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Blt, RET);
        il.Emit(OpCodes.Ldloc, vN); il.Emit(OpCodes.Ldc_I4, uses); il.Emit(OpCodes.Bge, RET);
        il.Emit(OpCodes.Ldloc, vCh); il.Emit(OpCodes.Ldloc, vN); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Sub); il.Emit(OpCodes.Callvirt, lsItem); il.Emit(OpCodes.Stloc, vLast);
        il.Emit(OpCodes.Ldloc, vLast); il.Emit(OpCodes.Ldstr, "HEAL"); il.Emit(OpCodes.Call, strEq); il.Emit(OpCodes.Brtrue, OK);
        il.Emit(OpCodes.Ldloc, vLast); il.Emit(OpCodes.Ldstr, "SMITH"); il.Emit(OpCodes.Call, strEq); il.Emit(OpCodes.Brfalse, RET);
        il.Append(OK); il.Emit(OpCodes.Stloc, vRm);
        il.Emit(OpCodes.Ldloc, vRm); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldloc, vRm); il.Emit(OpCodes.Callvirt, getSync); il.Emit(OpCodes.Stloc, vSy);
        il.Emit(OpCodes.Ldloc, vSy); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldloc, vSy); il.Emit(OpCodes.Ldarg_1); il.Emit(OpCodes.Callvirt, getOpts); il.Emit(OpCodes.Isinst, loType); il.Emit(OpCodes.Stloc, vList);
        il.Emit(OpCodes.Ldloc, vList); il.Emit(OpCodes.Brfalse, RET);
        il.Emit(OpCodes.Ldc_I4_0); il.Emit(OpCodes.Stloc, vI);
        il.Append(LOOP); il.Emit(OpCodes.Ldloc, vList); il.Emit(OpCodes.Callvirt, loCount); il.Emit(OpCodes.Bge, RET);
        il.Emit(OpCodes.Ldloc, vList); il.Emit(OpCodes.Ldloc, vI); il.Emit(OpCodes.Callvirt, loItem);
        il.Emit(OpCodes.Callvirt, getOptId); il.Emit(OpCodes.Ldloc, vLast); il.Emit(OpCodes.Call, strEq); il.Emit(OpCodes.Brfalse, NEXT);
        // keep the chosen HEAL/SMITH: duplicate it right after itself; the caller's RemoveAt(optionIndex) drops the original slot
        il.Emit(OpCodes.Ldloc, vList); il.Emit(OpCodes.Ldloc, vI); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Add);
        il.Emit(OpCodes.Ldloc, vList); il.Emit(OpCodes.Ldloc, vI); il.Emit(OpCodes.Callvirt, loItem);
        il.Emit(OpCodes.Callvirt, loInsert);
        il.Emit(OpCodes.Ldc_I4_0); il.Emit(OpCodes.Ret);
        il.Append(NEXT); il.Emit(OpCodes.Ldc_I4_1); il.Emit(OpCodes.Add); il.Emit(OpCodes.Stloc, vI); il.Emit(OpCodes.Br, LOOP);
        il.Append(RET); il.Emit(OpCodes.Ret);
        b.OptimizeMacros();

        sites[0].Operand = h;
        Console.WriteLine($"  [5] RestSiteSynchronizer.ChooseOption: HEAL/SMITH reusable until {uses} rest site choices");
    }
}
