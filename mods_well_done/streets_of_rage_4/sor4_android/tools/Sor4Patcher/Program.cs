// Sor4Patcher: Mono.Cecil IL patcher for Streets of Rage 4 (Android APK v1.4.17, SOR4.dll).
// Clones BeatThemAll.Gameplay.Sor4RoguelikeMod directly into SOR4.dll (zero new assembly refs)
// and injects all v1.5 roguelike hooks + Arcade Mode unlock/fast-transitions + all hidden character unlocks.

using Mono.Cecil;
using Mono.Cecil.Cil;
using Mono.Cecil.Rocks;

static class Sor4Patcher
{
    static ModuleDefinition M;
    static TypeDefinition ModType;

    static void Fail(string msg) => throw new Exception("PATCH ASSERTION FAILED: " + msg);

    static TypeDefinition T(string fullName)
    {
        foreach (var t in M.GetTypes())
            if (t.FullName == fullName) return t;
        throw new Exception("Type not found in SOR4.dll: " + fullName);
    }

    static MethodDefinition Meth(TypeDefinition t, string name, int paramCount = -1)
    {
        var matches = t.Methods.Where(m => m.Name == name && (paramCount < 0 || m.Parameters.Count == paramCount)).ToList();
        if (matches.Count != 1)
            throw new Exception($"Expected 1 method {t.FullName}::{name}/{paramCount}, found {matches.Count}");
        return matches[0];
    }

    static MethodDefinition ModMeth(string name) => Meth(ModType, name);

    static int Main(string[] args)
    {
        if (args.Length != 3)
        {
            Console.Error.WriteLine("Usage: Sor4Patcher <in SOR4.dll> <Sor4ModLib.dll> <out SOR4.dll>");
            return 1;
        }
        string inDll = Path.GetFullPath(args[0]);
        string modDll = Path.GetFullPath(args[1]);
        string outDll = Path.GetFullPath(args[2]);

        var resolver = new DefaultAssemblyResolver();
        resolver.AddSearchDirectory(Path.GetDirectoryName(inDll));
        resolver.AddSearchDirectory(Path.GetDirectoryName(modDll));

        M = ModuleDefinition.ReadModule(inDll, new ReaderParameters
        {
            ReadingMode = ReadingMode.Immediate,
            AssemblyResolver = resolver,
        });

        using var S = ModuleDefinition.ReadModule(modDll, new ReaderParameters
        {
            ReadingMode = ReadingMode.Immediate,
            AssemblyResolver = resolver,
        });

        // 1. Clone Sor4RoguelikeMod into SOR4.dll
        ModType = CloneModType(S);
        Console.WriteLine($"  [0] Cloned {ModType.FullName} ({ModType.Fields.Count} fields, {ModType.Methods.Count} methods) into SOR4.dll");

        // 2. Apply all gameplay, unlock, and QoL hooks
        PatchGameStateUpdate();
        PatchActivableOnActivate();
        PatchSpawnPickup();
        PatchCrateDestroy();
        PatchSpawnNpc();
        PatchEntityDied();
        PatchComboValidate();
        PatchArcadeUnlock();
        PatchHiddenCharacterUnlocks();
        PatchDifficultyScaling();
        PatchPreserveBonusesBetweenStages();

        M.Write(outDll);
        Console.WriteLine($"[Sor4Patcher] Successfully wrote {outDll}");
        return 0;
    }

    // ---------------------------------------------------------------- Type / Member Cloning
    static TypeDefinition CloneModType(ModuleDefinition srcMod)
    {
        var srcType = srcMod.GetTypes().Single(t => t.FullName == "BeatThemAll.Gameplay.Sor4RoguelikeMod");
        if (M.GetTypes().Any(t => t.FullName == srcType.FullName))
            Fail("SOR4.dll already contains Sor4RoguelikeMod!");

        var dstType = new TypeDefinition(
            srcType.Namespace,
            srcType.Name,
            srcType.Attributes,
            MapType(srcType.BaseType, null));
        M.Types.Add(dstType);

        var fieldMap = new Dictionary<FieldDefinition, FieldDefinition>();
        foreach (var sf in srcType.Fields)
        {
            var df = new FieldDefinition(sf.Name, sf.Attributes, MapType(sf.FieldType, dstType));
            if (sf.HasConstant) df.Constant = sf.Constant;
            dstType.Fields.Add(df);
            fieldMap[sf] = df;
        }

        var methodMap = new Dictionary<MethodDefinition, MethodDefinition>();
        foreach (var sm in srcType.Methods)
        {
            var dm = new MethodDefinition(sm.Name, sm.Attributes, MapType(sm.ReturnType, dstType));
            foreach (var sp in sm.Parameters)
            {
                var dp = new ParameterDefinition(sp.Name, sp.Attributes, MapType(sp.ParameterType, dstType));
                if (sp.HasConstant) dp.Constant = sp.Constant;
                dm.Parameters.Add(dp);
            }
            dstType.Methods.Add(dm);
            methodMap[sm] = dm;
        }

        foreach (var sm in srcType.Methods)
        {
            if (!sm.HasBody) continue;
            var dm = methodMap[sm];
            dm.Body.InitLocals = sm.Body.InitLocals;
            dm.Body.MaxStackSize = sm.Body.MaxStackSize;

            var varMap = new Dictionary<VariableDefinition, VariableDefinition>();
            foreach (var sv in sm.Body.Variables)
            {
                var dv = new VariableDefinition(MapType(sv.VariableType, dstType));
                dm.Body.Variables.Add(dv);
                varMap[sv] = dv;
            }

            var insMap = new Dictionary<Instruction, Instruction>();
            var il = dm.Body.GetILProcessor();
            foreach (var si in sm.Body.Instructions)
            {
                Instruction di = si.Operand switch
                {
                    null => il.Create(si.OpCode),
                    Instruction => il.Create(OpCodes.Nop), // patched in second pass
                    Instruction[] => il.Create(OpCodes.Nop),
                    VariableDefinition v => il.Create(si.OpCode, varMap[v]),
                    ParameterDefinition p => il.Create(si.OpCode, dm.Parameters[p.Index]),
                    FieldReference f => il.Create(si.OpCode, MapField(f, dstType, fieldMap)),
                    MethodReference m => il.Create(si.OpCode, MapMethod(m, dstType, methodMap)),
                    TypeReference t => il.Create(si.OpCode, MapType(t, dstType)),
                    string s => il.Create(si.OpCode, s),
                    int i => il.Create(si.OpCode, i),
                    long l => il.Create(si.OpCode, l),
                    float f => il.Create(si.OpCode, f),
                    double d => il.Create(si.OpCode, d),
                    sbyte sb => il.Create(si.OpCode, sb),
                    byte b => il.Create(si.OpCode, b),
                    _ => throw new NotSupportedException($"Unsupported operand type: {si.Operand.GetType()} in {sm.Name}")
                };
                insMap[si] = di;
                il.Append(di);
            }

            // Second pass: wire branch targets
            foreach (var si in sm.Body.Instructions)
            {
                if (si.Operand is Instruction target)
                {
                    var di = insMap[si];
                    di.OpCode = si.OpCode;
                    di.Operand = insMap[target];
                }
                else if (si.Operand is Instruction[] targets)
                {
                    var di = insMap[si];
                    di.OpCode = si.OpCode;
                    di.Operand = targets.Select(t => insMap[t]).ToArray();
                }
            }

            foreach (var seh in sm.Body.ExceptionHandlers)
            {
                dm.Body.ExceptionHandlers.Add(new ExceptionHandler(seh.HandlerType)
                {
                    TryStart = seh.TryStart != null ? insMap[seh.TryStart] : null,
                    TryEnd = seh.TryEnd != null ? insMap[seh.TryEnd] : null,
                    FilterStart = seh.FilterStart != null ? insMap[seh.FilterStart] : null,
                    HandlerStart = seh.HandlerStart != null ? insMap[seh.HandlerStart] : null,
                    HandlerEnd = seh.HandlerEnd != null ? insMap[seh.HandlerEnd] : null,
                    CatchType = seh.CatchType != null ? MapType(seh.CatchType, dstType) : null,
                });
            }

            dm.Body.OptimizeMacros();
        }

        return dstType;
    }

    static IMetadataScope MapScope(IMetadataScope scope)
    {
        if (scope is AssemblyNameReference anr)
        {
            var existing = M.AssemblyReferences.FirstOrDefault(r => r.Name == anr.Name);
            if (existing != null) return existing;
            throw new Exception($"Unexpected external assembly reference from Sor4ModLib: {anr.FullName}");
        }
        return M;
    }

    static TypeReference MapType(TypeReference tr, TypeDefinition dstModType)
    {
        if (tr == null) return null;
        if (tr is ArrayType at) return new ArrayType(MapType(at.ElementType, dstModType), at.Rank);
        if (tr is ByReferenceType brt) return new ByReferenceType(MapType(brt.ElementType, dstModType));
        if (tr is PointerType pt) return new PointerType(MapType(pt.ElementType, dstModType));
        if (tr is GenericInstanceType git)
        {
            var ngit = new GenericInstanceType(MapType(git.ElementType, dstModType));
            foreach (var ga in git.GenericArguments)
                ngit.GenericArguments.Add(MapType(ga, dstModType));
            return ngit;
        }
        if (tr is GenericParameter gp) return gp;

        if (dstModType != null && tr.FullName == dstModType.FullName)
            return dstModType;

        if (tr.Scope?.Name == "SOR4")
            return T(tr.FullName);

        // External type (e.g. System.Private.CoreLib)
        var scope = MapScope(tr.Scope);
        if (tr.IsNested)
        {
            var decl = MapType(tr.DeclaringType, dstModType);
            return new TypeReference(tr.Namespace, tr.Name, M, scope, tr.IsValueType) { DeclaringType = decl };
        }
        return new TypeReference(tr.Namespace, tr.Name, M, scope, tr.IsValueType);
    }

    static FieldReference MapField(FieldReference fr, TypeDefinition dstModType, Dictionary<FieldDefinition, FieldDefinition> fieldMap)
    {
        if (fr is FieldDefinition fd && fieldMap.TryGetValue(fd, out var mapped))
            return mapped;

        var decl = MapType(fr.DeclaringType, dstModType);
        if (decl is TypeDefinition td)
        {
            var f = td.Fields.FirstOrDefault(x => x.Name == fr.Name);
            if (f != null) return f;
        }
        return new FieldReference(fr.Name, MapType(fr.FieldType, dstModType), decl);
    }

    static MethodReference MapMethod(MethodReference mr, TypeDefinition dstModType, Dictionary<MethodDefinition, MethodDefinition> methodMap)
    {
        if (mr is MethodDefinition md && methodMap.TryGetValue(md, out var mapped))
            return mapped;

        if (mr is GenericInstanceMethod gim)
        {
            var elem = MapMethod(gim.ElementMethod, dstModType, methodMap);
            var ngim = new GenericInstanceMethod(elem);
            foreach (var ga in gim.GenericArguments)
                ngim.GenericArguments.Add(MapType(ga, dstModType));
            return ngim;
        }

        var decl = MapType(mr.DeclaringType, dstModType);
        if (decl is TypeDefinition td)
        {
            var match = td.Methods.FirstOrDefault(x =>
                x.Name == mr.Name &&
                x.Parameters.Count == mr.Parameters.Count &&
                x.Parameters.Select((p, i) => p.ParameterType.FullName == MapType(mr.Parameters[i].ParameterType, dstModType).FullName).All(b => b));
            if (match != null) return match;
        }

        var nr = new MethodReference(mr.Name, MapType(mr.ReturnType, dstModType), decl)
        {
            HasThis = mr.HasThis,
            ExplicitThis = mr.ExplicitThis,
            CallingConvention = mr.CallingConvention,
        };
        foreach (var gp in mr.GenericParameters)
            nr.GenericParameters.Add(new GenericParameter(gp.Name, nr));
        foreach (var p in mr.Parameters)
            nr.Parameters.Add(new ParameterDefinition(MapType(p.ParameterType, dstModType)));
        return nr;
    }

    // ---------------------------------------------------------------- 1. GameState.update()
    static void PatchGameStateUpdate()
    {
        var m = Meth(T("BeatThemAll.Gameplay.GameState"), "update", 0);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();

        var lsUpdate = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Callvirt &&
            i.Operand is MethodReference r &&
            r.DeclaringType.FullName == "BeatThemAll.Gameplay.LevelState" &&
            r.Name == "update");
        if (lsUpdate == null) Fail("GameState.update: LevelState.update() call not found");

        var getLevelState = Meth(T("BeatThemAll.Gameplay.game"), "get_LevelState", 0);
        var hook = ModMeth("OnGameplayTick");

        var i1 = il.Create(OpCodes.Ldarg_0);
        var i2 = il.Create(OpCodes.Call, getLevelState);
        var i3 = il.Create(OpCodes.Call, hook);
        il.InsertAfter(lsUpdate, i3);
        il.InsertAfter(lsUpdate, i2);
        il.InsertAfter(lsUpdate, i1);
        m.Body.OptimizeMacros();
        Console.WriteLine("  [1] GameState.update: injected Sor4RoguelikeMod.OnGameplayTick(this, game.LevelState)");
    }

    // ---------------------------------------------------------------- 2. ActivableInstance.on_activate(Character)
    static void PatchActivableOnActivate()
    {
        var m = Meth(T("BeatThemAll.Gameplay.ActivableInstance"), "on_activate", 1);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();

        // Find: call bool game::get_IsSurvival(); brtrue <label>; ret
        var getSurv = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Call &&
            i.Operand is MethodReference r &&
            r.DeclaringType.FullName == "BeatThemAll.Gameplay.game" &&
            r.Name == "get_IsSurvival");
        if (getSurv == null) Fail("ActivableInstance.on_activate: get_IsSurvival not found");

        var brTrue = getSurv.Next;
        var retIns = brTrue?.Next;
        if (brTrue == null || (brTrue.OpCode != OpCodes.Brtrue && brTrue.OpCode != OpCodes.Brtrue_S) || retIns?.OpCode != OpCodes.Ret)
            Fail($"ActivableInstance.on_activate: unexpected pattern after get_IsSurvival: {brTrue} / {retIns}");

        // Find stfld LevelState::survivalTransitionTimer -> jump target is instruction right after it
        var stTimer = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Stfld &&
            i.Operand is FieldReference f &&
            f.Name == "survivalTransitionTimer");
        if (stTimer == null || stTimer.Next == null)
            Fail("ActivableInstance.on_activate: survivalTransitionTimer stfld not found");

        var afterSurv = stTimer.Next;
        var hook = ModMeth("OnNonSurvivalBonusActivated");

        // Replace `ret` with: call OnNonSurvivalBonusActivated(); pop; br afterSurv
        retIns.OpCode = OpCodes.Call;
        retIns.Operand = hook;
        var popIns = il.Create(OpCodes.Pop);
        var brAfter = il.Create(OpCodes.Br, afterSurv);
        il.InsertAfter(retIns, brAfter);
        il.InsertAfter(retIns, popIns);

        m.Body.OptimizeMacros();
        Console.WriteLine("  [2] ActivableInstance.on_activate: non-Survival Bonus TV calls OnNonSurvivalBonusActivated and destroys sibling TVs");
    }

    // ---------------------------------------------------------------- 3. Elemental Stacking
    static void PatchElementalStacking()
    {
        var m = Meth(T("BeatThemAll.Gameplay.ActivableInstance"), "apply_bonus_effects", 1);
        m.Body.SimplifyMacros();

        // Locate ldfld customElementalStacking -> walk backwards to `call Survival game::get_SurvivalGameMode()` + `brfalse`
        var ldCustom = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Ldfld &&
            i.Operand is FieldReference f &&
            f.Name == "customElementalStacking");
        if (ldCustom == null) Fail("apply_bonus_effects: customElementalStacking not found");

        // Find the `brtrue` right after `ldfld customElementalStacking` (which jumps past the removal loop!)
        var brSkip = ldCustom.Next;
        if (brSkip == null || (brSkip.OpCode != OpCodes.Brtrue && brSkip.OpCode != OpCodes.Brtrue_S))
            Fail($"apply_bonus_effects: expected brtrue after customElementalStacking, got {brSkip}");
        var skipTarget = (Instruction)brSkip.Operand;

        // Walk back to `call get_SurvivalGameMode` before ldCustom
        Instruction getSurvMode = null;
        for (var cur = ldCustom.Previous; cur != null; cur = cur.Previous)
        {
            if (cur.OpCode == OpCodes.Call && cur.Operand is MethodReference r && r.Name == "get_SurvivalGameMode")
            {
                // Make sure this is the first one in the condition (followed by brfalse)
                if (cur.Next != null && (cur.Next.OpCode == OpCodes.Brfalse || cur.Next.OpCode == OpCodes.Brfalse_S))
                {
                    getSurvMode = cur;
                    break;
                }
            }
        }
        if (getSurvMode == null) Fail("apply_bonus_effects: get_SurvivalGameMode + brfalse not found");

        // Replace `brfalse` right after `get_SurvivalGameMode` with `pop; br skipTarget` (always skip removal loop!)
        var il = m.Body.GetILProcessor();
        var brFalse = getSurvMode.Next;
        brFalse.OpCode = OpCodes.Pop;
        brFalse.Operand = null;
        il.InsertAfter(brFalse, il.Create(OpCodes.Br, skipTarget));

        m.Body.OptimizeMacros();
        Console.WriteLine("  [3] ActivableInstance.apply_bonus_effects: bypassed elemental replacement loop (Elemental Stacking ON)");
    }

    // ---------------------------------------------------------------- 4. LevelState.spawn_pickup
    static void PatchSpawnPickup()
    {
        var m = T("BeatThemAll.Gameplay.LevelState").Methods
            .Single(x => x.Name == "spawn_pickup" && x.Parameters.Count == 3);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();
        var first = m.Body.Instructions[0];
        var refParam = m.Parameters[0];
        var valType = ((ByReferenceType)refParam.ParameterType).ElementType;
        var localRef = new VariableDefinition(valType);
        m.Body.Variables.Add(localRef);

        // Redirect all existing reads of ref pickupDataRef to localRef so caller's field is NEVER mutated!
        foreach (var ins in m.Body.Instructions)
        {
            if (ins.OpCode == OpCodes.Ldarg && ins.Operand == refParam)
            {
                ins.OpCode = OpCodes.Ldloca;
                ins.Operand = localRef;
            }
        }

        var hook = ModMeth("MaybeSwapWeapon");
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, refParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldobj, valType));
        il.InsertBefore(first, il.Create(OpCodes.Stloc, localRef));
        il.InsertBefore(first, il.Create(OpCodes.Ldloca, localRef));
        il.InsertBefore(first, il.Create(OpCodes.Call, hook));
        m.Body.OptimizeMacros();
        Console.WriteLine("  [4] LevelState.spawn_pickup: injected non-mutating MaybeSwapWeapon(ref localRef)");
    }

    // ---------------------------------------------------------------- 5. DestroyableObjectInstance.do_destroy
    static void PatchCrateDestroy()
    {
        var m = Meth(T("BeatThemAll.Gameplay.DestroyableObjectInstance"), "do_destroy", 1);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();

        var spawnCall = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Callvirt &&
            i.Operand is MethodReference r &&
            r.DeclaringType.FullName == "BeatThemAll.Gameplay.LevelState" &&
            r.Name == "spawn_pickup");
        if (spawnCall == null) Fail("DestroyableObjectInstance.do_destroy: spawn_pickup call not found");

        var after = spawnCall.Next;
        if (after == null || after.OpCode != OpCodes.Pop)
            Fail($"DestroyableObjectInstance.do_destroy: expected pop after spawn_pickup, got {after}");

        var getLevelState = Meth(T("BeatThemAll.Gameplay.game"), "get_LevelState", 0);
        var getPos = Meth(T("BeatThemAll.Gameplay.PhysicalObjectBase"), "get_Position", 0);
        var hook = ModMeth("OnCrateDropped");

        var i1 = il.Create(OpCodes.Call, getLevelState);
        var i2 = il.Create(OpCodes.Ldarg_0);
        var i3 = il.Create(OpCodes.Call, getPos);
        var i4 = il.Create(OpCodes.Call, hook);
        il.InsertAfter(after, i4);
        il.InsertAfter(after, i3);
        il.InsertAfter(after, i2);
        il.InsertAfter(after, i1);
        m.Body.OptimizeMacros();
        Console.WriteLine("  [5] DestroyableObjectInstance.do_destroy: injected OnCrateDropped(game.LevelState, Position)");
    }

    // ---------------------------------------------------------------- 6. LevelState.spawn_npc
    static void PatchSpawnNpc()
    {
        var m = T("BeatThemAll.Gameplay.LevelState").Methods
            .Single(x => x.Name == "spawn_npc" && x.Parameters.Count == 8);
        var spawnerParam = m.Parameters.Single(p => p.Name == "spawnerId");
        var timelineParam = m.Parameters.Single(p => p.Name == "timelineId");
        var btParam = m.Parameters.Single(p => p.Name == "btStartAssetPath");
        var stanceParam = m.Parameters.Single(p => p.Name == "startStanceId");
        var teamParam = m.Parameters.Single(p => p.Name == "forceTeamId");
        var lifeParam = m.Parameters.Single(p => p.Name == "overrideMaxLife");
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();
        var first = m.Body.Instructions[0];
        var refParam = m.Parameters[0];
        var valType = ((ByReferenceType)refParam.ParameterType).ElementType;
        var localRef = new VariableDefinition(valType);
        m.Body.Variables.Add(localRef);

        // Redirect all existing reads of ref characterDataRef to localRef so cached LevelData spawners are NEVER mutated!
        foreach (var ins in m.Body.Instructions)
        {
            if (ins.OpCode == OpCodes.Ldarg && ins.Operand == refParam)
            {
                ins.OpCode = OpCodes.Ldloca;
                ins.Operand = localRef;
            }
        }

        var hook = ModMeth("MaybeSwapEnemy");

        il.InsertBefore(first, il.Create(OpCodes.Ldarg, refParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldobj, valType));
        il.InsertBefore(first, il.Create(OpCodes.Stloc, localRef));
        il.InsertBefore(first, il.Create(OpCodes.Ldloca, localRef));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, spawnerParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, timelineParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, btParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, stanceParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, teamParam));
        il.InsertBefore(first, il.Create(OpCodes.Ldarg, lifeParam));
        il.InsertBefore(first, il.Create(OpCodes.Call, hook));
        m.Body.OptimizeMacros();
        Console.WriteLine("  [6] LevelState.spawn_npc: injected non-mutating MaybeSwapEnemy(ref localRef, spawnerId, timelineId, btStartAssetPath, startStanceId, forceTeamId, overrideMaxLife)");
    }

    // ---------------------------------------------------------------- 7. PhysicalObjectBase.life_substract
    static void PatchEntityDied()
    {
        var m = Meth(T("BeatThemAll.Gameplay.PhysicalObjectBase"), "life_substract", 3);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();

        var onDie = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Callvirt &&
            i.Operand is MethodReference r &&
            r.Name == "on_die");
        if (onDie == null) Fail("PhysicalObjectBase.life_substract: on_die() call not found");

        var hook = ModMeth("OnEntityDied");
        var i1 = il.Create(OpCodes.Ldarg_0);
        var i2 = il.Create(OpCodes.Call, hook);
        il.InsertAfter(onDie, i2);
        il.InsertAfter(onDie, i1);
        m.Body.OptimizeMacros();
        Console.WriteLine("  [7] PhysicalObjectBase.life_substract: injected OnEntityDied(this) after on_die()");
    }

    // ---------------------------------------------------------------- 8. GameState.combo_validate
    static void PatchComboValidate()
    {
        var m = Meth(T("BeatThemAll.Gameplay.GameState"), "combo_validate", 0);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();
        var first = m.Body.Instructions[0];
        var hook = ModMeth("OnComboValidated");

        il.InsertBefore(first, il.Create(OpCodes.Ldarg_0));
        il.InsertBefore(first, il.Create(OpCodes.Call, hook));
        m.Body.OptimizeMacros();
        Console.WriteLine("  [8] GameState.combo_validate: injected OnComboValidated(this)");
    }

    // ---------------------------------------------------------------- 9. Arcade Mode Unlock
    static void PatchArcadeUnlock()
    {
        ReplaceWithConstBool(Meth(T("BeatThemAll.MetaGame.GameCondition/CampaignAllStagesFinished"), "internal_evaluate", 0), true);
        ReplaceWithConstBool(Meth(T("BeatThemAll.MetaGame.GameCondition/StoryStageFinished"), "internal_evaluate", 0), true);
        Console.WriteLine("  [9] CampaignAllStagesFinished & StoryStageFinished: always return true (Arcade Mode unlocked)");
    }

    // ---------------------------------------------------------------- 10. Arcade Mode Fast Transitions
    static void PatchArcadeFastTransitions()
    {
        var ccType = T("BeatThemAll.MetaGame.GameMode/ChallengeOrCampaign");
        var modeField = ccType.Fields.Single(f => f.Name == "mode");
        var toGameplay = Meth(ccType, "transition_to_gameplay", 0);

        // 10a: In on_next(), skip introCutscene/introVideo/stageStartCutscene when mode == arcade (1)
        // Find `ldfld bool MetaGameConfigData::demoMode` inside case StateEnum.loading
        var onNext = Meth(ccType, "on_next", 0);
        onNext.Body.SimplifyMacros();
        var il = onNext.Body.GetILProcessor();

        var demoField = onNext.Body.Instructions.FirstOrDefault(i =>
            i.OpCode == OpCodes.Ldfld &&
            i.Operand is FieldReference f &&
            f.Name == "demoMode");
        if (demoField == null) Fail("ChallengeOrCampaign.on_next: demoMode ldfld not found");

        // The instruction right after `ldfld demoMode` is `brfalse <notDemoLabel>`
        var brNotDemo = demoField.Next;
        if (brNotDemo == null || (brNotDemo.OpCode != OpCodes.Brfalse && brNotDemo.OpCode != OpCodes.Brfalse_S))
            Fail($"ChallengeOrCampaign.on_next: expected brfalse after demoMode, got {brNotDemo}");

        // The instruction right after brNotDemo is `ldarg.0; call transition_to_gameplay; ret`!
        var demoTrueStart = brNotDemo.Next;
        var notDemoStart = (Instruction)brNotDemo.Operand;

        // At notDemoStart: if (this.mode == ModeEnum.arcade (1)) goto demoTrueStart (which calls transition_to_gameplay()!)
        // Wait: verify ModeEnum.arcade == 1
        var modeEnum = ccType.NestedTypes.Single(t => t.Name == "ModeEnum");
        int arcadeVal = Convert.ToInt32(modeEnum.Fields.Single(f => f.Name == "arcade").Constant);
        if (arcadeVal != 2) Fail($"Unexpected ModeEnum.arcade value: {arcadeVal}");

        // Insert check right before notDemoStart (and redirect brNotDemo to our new check)
        var chkStart = il.Create(OpCodes.Ldarg_0);
        il.InsertBefore(notDemoStart, chkStart);
        il.InsertBefore(notDemoStart, il.Create(OpCodes.Ldfld, modeField));
        il.InsertBefore(notDemoStart, il.Create(OpCodes.Ldc_I4, arcadeVal));
        il.InsertBefore(notDemoStart, il.Create(OpCodes.Beq, demoTrueStart));
        brNotDemo.Operand = chkStart;

        // 10b: In on_next(), skip endCutsceneArray when mode == arcade
        var endCutField = onNext.Body.Instructions.FirstOrDefault(i =>
            i.OpCode == OpCodes.Ldfld &&
            i.Operand is FieldReference f &&
            f.Name == "endCutsceneArray");
        if (endCutField == null) Fail("ChallengeOrCampaign.on_next: endCutsceneArray not found");

        // Pattern: ldarg.0; call get_CurrentStage; ldfld endCutsceneArray; call is_empty; brtrue <skipEndCutscene>
        var isEmptyCall = endCutField.Next;
        var brSkipEnd = isEmptyCall?.Next;
        if (brSkipEnd == null || (brSkipEnd.OpCode != OpCodes.Brtrue && brSkipEnd.OpCode != OpCodes.Brtrue_S))
            Fail($"ChallengeOrCampaign.on_next: expected brtrue after endCutsceneArray.is_empty, got {brSkipEnd}");
        var skipEndTarget = (Instruction)brSkipEnd.Operand;

        // Insert right after brSkipEnd: if (this.mode == arcadeVal) goto skipEndTarget
        var afterBrSkip = brSkipEnd.Next;
        il.InsertBefore(afterBrSkip, il.Create(OpCodes.Ldarg_0));
        il.InsertBefore(afterBrSkip, il.Create(OpCodes.Ldfld, modeField));
        il.InsertBefore(afterBrSkip, il.Create(OpCodes.Ldc_I4, arcadeVal));
        il.InsertBefore(afterBrSkip, il.Create(OpCodes.Beq, skipEndTarget));

        // 10c: In on_next(), skip interLevelVideo (stage.lastLevelIntroVideo) when mode == arcade
        var interVidField = onNext.Body.Instructions.FirstOrDefault(i =>
            i.OpCode == OpCodes.Ldfld &&
            i.Operand is FieldReference f &&
            f.Name == "lastLevelIntroVideo");
        if (interVidField == null) Fail("ChallengeOrCampaign.on_next: lastLevelIntroVideo not found");

        // Pattern: ldloc stage; ldfld lastLevelIntroVideo; call is_not_null_or_empty; brfalse <elseLevelInc>
        var brSkipInter = interVidField.Next?.Next;
        if (brSkipInter == null || (brSkipInter.OpCode != OpCodes.Brfalse && brSkipInter.OpCode != OpCodes.Brfalse_S))
            Fail($"ChallengeOrCampaign.on_next: expected brfalse after lastLevelIntroVideo.is_not_null_or_empty, got {brSkipInter}");
        var elseLevelInc = (Instruction)brSkipInter.Operand;
        var afterBrInter = brSkipInter.Next;
        il.InsertBefore(afterBrInter, il.Create(OpCodes.Ldarg_0));
        il.InsertBefore(afterBrInter, il.Create(OpCodes.Ldfld, modeField));
        il.InsertBefore(afterBrInter, il.Create(OpCodes.Ldc_I4, arcadeVal));
        il.InsertBefore(afterBrInter, il.Create(OpCodes.Beq, elseLevelInc));

        onNext.Body.OptimizeMacros();

        // 10d: In stage_end_transition(), skip campaignEndVideo when mode == arcade
        var stageEnd = Meth(ccType, "stage_end_transition", 0);
        stageEnd.Body.SimplifyMacros();
        var seIl = stageEnd.Body.GetILProcessor();
        var vidExistsCall = stageEnd.Body.Instructions.FirstOrDefault(i =>
            i.OpCode == OpCodes.Call && i.Operand is MethodReference r && r.Name == "video_exists");
        if (vidExistsCall == null) Fail("ChallengeOrCampaign.stage_end_transition: video_exists call not found");
        var brShowVid = vidExistsCall.Next;
        if (brShowVid == null || (brShowVid.OpCode != OpCodes.Brtrue && brShowVid.OpCode != OpCodes.Brtrue_S))
            Fail($"ChallengeOrCampaign.stage_end_transition: expected brtrue after video_exists, got {brShowVid}");
        var quitStart = brShowVid.Next;
        var showVidStart = (Instruction)brShowVid.Operand;
        // Redirect brShowVid to check: if (this.mode == arcade) goto quitStart; else goto showVidStart
        var chkEnd = seIl.Create(OpCodes.Ldarg_0);
        seIl.InsertBefore(showVidStart, chkEnd);
        seIl.InsertBefore(showVidStart, seIl.Create(OpCodes.Ldfld, modeField));
        seIl.InsertBefore(showVidStart, seIl.Create(OpCodes.Ldc_I4, arcadeVal));
        seIl.InsertBefore(showVidStart, seIl.Create(OpCodes.Beq, quitStart));
        brShowVid.Operand = chkEnd;
        stageEnd.Body.OptimizeMacros();

        // 10e: In transition_to_intro_video(), return false in Arcade Mode (skips stage1_intro.mp4 .. stage12_intro.mp4 story animations!)
        //      (NOTE: Do NOT touch FunctionData+launch_cutscene — that is the Star Move police-car animation!)
        var toIntroVid = Meth(ccType, "transition_to_intro_video", 0);
        toIntroVid.Body.SimplifyMacros();
        var ivIl = toIntroVid.Body.GetILProcessor();
        var ivFirst = toIntroVid.Body.Instructions[0];
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Ldarg_0));
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Ldfld, modeField));
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Ldc_I4, arcadeVal));
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Bne_Un, ivFirst));
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Ldc_I4_0));
        ivIl.InsertBefore(ivFirst, ivIl.Create(OpCodes.Ret));
        toIntroVid.Body.OptimizeMacros();

        // 10f: In transition_to_stage_start_cutscene(), jump straight to LoadingScreen (the `tierId > 0` branch) in Arcade Mode
        var toStageStart = Meth(ccType, "transition_to_stage_start_cutscene", 0);
        toStageStart.Body.SimplifyMacros();
        var ssIl = toStageStart.Body.GetILProcessor();
        var newLoading = toStageStart.Body.Instructions.FirstOrDefault(i =>
            i.OpCode == OpCodes.Newobj &&
            i.Operand is MethodReference r &&
            r.DeclaringType.Name == "LoadingScreen");
        if (newLoading == null) Fail("ChallengeOrCampaign.transition_to_stage_start_cutscene: new LoadingScreen() not found");
        // Walk back to `ldarg.0; ldc.i4.0; stfld state` right before `new LoadingScreen()`
        var stState = newLoading;
        while (stState != null && !(stState.OpCode == OpCodes.Stfld && stState.Operand is FieldReference sf && sf.Name == "state"))
            stState = stState.Previous;
        if (stState == null || stState.Previous == null || stState.Previous.Previous == null)
            Fail("ChallengeOrCampaign.transition_to_stage_start_cutscene: state = StateEnum.loading not found");
        var loadingBranchStart = stState.Previous.Previous;
        var ssFirst = toStageStart.Body.Instructions[0];
        ssIl.InsertBefore(ssFirst, ssIl.Create(OpCodes.Ldarg_0));
        ssIl.InsertBefore(ssFirst, ssIl.Create(OpCodes.Ldfld, modeField));
        ssIl.InsertBefore(ssFirst, ssIl.Create(OpCodes.Ldc_I4, arcadeVal));
        ssIl.InsertBefore(ssFirst, ssIl.Create(OpCodes.Beq, loadingBranchStart));
        toStageStart.Body.OptimizeMacros();

        Console.WriteLine($"  [10] Arcade Mode (mode=={arcadeVal}): skipped ALL story videos/cutscenes (stage1..12_intro, stageStart, intro/end, interLevel, campaignEnd); Star Move animations preserved!");
    }

    // ---------------------------------------------------------------- 11. Unlock All Hidden Characters
    static void PatchHiddenCharacterUnlocks()
    {
        ReplaceWithConstBool(Meth(T("BeatThemAll.MetaGame.CharacterSelectionScreen"), "is_character_unlocked", 5), true);
        ReplaceWithConstBool(Meth(T("BeatThemAll.MetaGame.SaveGame"), "is_roo_unlocked", 0), true);
        ReplaceWithConstBool(Meth(T("BeatThemAll.MetaGame.MetaGameConfigData/PlayableCharacter"), "get_IsStoryLocked", 0), false);
        Console.WriteLine("  [11] CharacterSelectionScreen.is_character_unlocked, SaveGame.is_roo_unlocked, PlayableCharacter.IsStoryLocked: ALL hidden characters unlocked!");
    }

    // ---------------------------------------------------------------- 12. Stage Difficulty Scaling (HP & Damage)
    static void PatchDifficultyScaling()
    {
        var charType = T("BeatThemAll.Gameplay.Character");

        // 12a: Character.get_MaxLife() -> wrap every `ret` with ScaleEnemyMaxLife(this, value)
        var getMaxLife = Meth(charType, "get_MaxLife", 0);
        WrapFixReturns(getMaxLife, ModMeth("ScaleEnemyMaxLife"));

        // 12b: Character.get_player_damage_taken_multiplier(bool) -> wrap every `ret` with ScalePlayerDamageTaken(this, value)
        var getDmgMult = Meth(charType, "get_player_damage_taken_multiplier", 1);
        WrapFixReturns(getDmgMult, ModMeth("ScalePlayerDamageTaken"));

        Console.WriteLine("  [12] Character.get_MaxLife & get_player_damage_taken_multiplier: gentle stage scaling (+6%/+10% HP, +3% dmg/stage)");
    }

    static void WrapFixReturns(MethodDefinition m, MethodDefinition hook)
    {
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();
        var tmp = new VariableDefinition(m.ReturnType);
        m.Body.Variables.Add(tmp);

        var rets = m.Body.Instructions.Where(i => i.OpCode == OpCodes.Ret).ToList();
        if (rets.Count == 0) Fail($"{m.Name}: no ret found");

        foreach (var ret in rets)
        {
            // Redirect any branch targeting `ret` to our first inserted instruction (stloc tmp)
            var st = il.Create(OpCodes.Stloc, tmp);
            foreach (var ins in m.Body.Instructions)
            {
                if (ins.Operand == ret) ins.Operand = st;
                else if (ins.Operand is Instruction[] arr)
                {
                    for (int k = 0; k < arr.Length; k++)
                        if (arr[k] == ret) arr[k] = st;
                }
            }
            il.InsertBefore(ret, st);
            il.InsertBefore(ret, il.Create(OpCodes.Ldarg_0));
            il.InsertBefore(ret, il.Create(OpCodes.Ldloc, tmp));
            il.InsertBefore(ret, il.Create(OpCodes.Call, hook));
        }
        m.Body.OptimizeMacros();
    }

    // ---------------------------------------------------------------- 13. Preserve Perks Between Arcade Stages
    static void PatchPreserveBonusesBetweenStages()
    {
        var m = Meth(T("BeatThemAll.MetaGame.MetaGameGlobalState"), "reset_for_stage_start", 1);
        m.Body.SimplifyMacros();
        var il = m.Body.GetILProcessor();

        // Locate: stfld int32[] BeatThemAll.Gameplay.PlayerState_s::bonusIdArray
        var stBonus = m.Body.Instructions.SingleOrDefault(i =>
            i.OpCode == OpCodes.Stfld &&
            i.Operand is FieldReference f &&
            f.Name == "bonusIdArray");
        if (stBonus == null) Fail("MetaGameGlobalState.reset_for_stage_start: stfld bonusIdArray not found");

        // Pattern: ldarg.0; ldfld playerArray; ldloc i; ldelema PlayerState_s; ldnull; stfld bonusIdArray
        var ldNull = stBonus.Previous;
        var ldelema = ldNull?.Previous;
        if (ldNull?.OpCode != OpCodes.Ldnull || ldelema?.OpCode != OpCodes.Ldelema)
            Fail($"reset_for_stage_start: unexpected pattern before stfld bonusIdArray: {ldelema} / {ldNull}");

        // Replace `ldnull; stfld bonusIdArray` with:
        //   if (ShouldPreserveBonusesOnStageStart()) { pop (PlayerState_s&); } else { ldnull; stfld bonusIdArray; }
        var afterSt = stBonus.Next;
        var doClear = il.Create(OpCodes.Ldnull);
        var chk = il.Create(OpCodes.Call, ModMeth("ShouldPreserveBonusesOnStageStart"));
        il.InsertBefore(ldNull, chk);
        il.InsertBefore(ldNull, il.Create(OpCodes.Brfalse, doClear));
        il.InsertBefore(ldNull, il.Create(OpCodes.Pop)); // pop &playerArray[i]
        il.InsertBefore(ldNull, il.Create(OpCodes.Br, afterSt));
        il.InsertBefore(ldNull, doClear);
        il.Remove(ldNull);

        m.Body.OptimizeMacros();
        Console.WriteLine("  [13] MetaGameGlobalState.reset_for_stage_start: preserves bonusIdArray across Arcade stages (stageId > 0)!");
    }

    static void ReplaceWithConstBool(MethodDefinition m, bool value)
    {
        m.Body.ExceptionHandlers.Clear();
        m.Body.Variables.Clear();
        m.Body.Instructions.Clear();
        var il = m.Body.GetILProcessor();
        il.Append(il.Create(value ? OpCodes.Ldc_I4_1 : OpCodes.Ldc_I4_0));
        il.Append(il.Create(OpCodes.Ret));
        m.Body.OptimizeMacros();
    }
}
