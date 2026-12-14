package com.unciv.logic.map.mapunit

import com.unciv.logic.battle.MapUnitCombatant
import com.unciv.logic.map.mapunit.actions.UnitActions
import com.unciv.models.UnitActionType
import com.unciv.testing.GdxTestRunner
import com.unciv.testing.TestGame
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(GdxTestRunner::class)
class HistoricalHeroSystemTest {

    private lateinit var testGame: TestGame

    @Before
    fun setup() {
        testGame = TestGame()
        testGame.makeHexagonalMap(4)
    }

    @Test
    fun `every major civ has 2 war heroes with distinct active skills and 2 civic heroes with passive skills`() {
        val majorCivs = testGame.ruleset.nations.values.filter { it.isMajorCiv }
        assertTrue("Expected major civs in ruleset", majorCivs.size >= 18)
        val allSkillTitles = HashSet<String>()
        for (nation in majorCivs) {
            val heroes = HistoricalHeroSystem.getCivHeroes(nation.name)
            assertEquals("Civ ${nation.name} should have 4 heroes", 4, heroes.size)
            val warHeroes = heroes.filter { it.slot.isWar() }
            val civicHeroes = heroes.filter { it.slot.isCivic() }
            assertEquals(2, warHeroes.size)
            assertEquals(2, civicHeroes.size)
            // Every War Hero has ONLY an active skill, and the 2 War Heroes in a civ have distinct mechanics
            assertTrue(warHeroes.all { it.warSkill != null && it.civicSkill == null })
            assertNotEquals(warHeroes[0].warSkill, warHeroes[1].warSkill)
            // Every Civic Hero has ONLY a passive skill
            assertTrue(civicHeroes.all { it.civicSkill != null && it.warSkill == null })
            // Every War Hero across all 34 civs has a unique skill title
            for (w in warHeroes) {
                assertTrue("Duplicate war skill title: ${w.skillTitle}", allSkillTitles.add(w.skillTitle))
            }
        }
    }

    @Test
    fun `heroes are buildable only once per civ and stay permanently gone on death`() {
        val china = testGame.addCiv(nation = testGame.ruleset.nations["China"]!!)
        val city = testGame.addCity(china, testGame.getTile(0, 0))

        val vanguard = testGame.ruleset.units[HistoricalHeroSystem.UNIT_WAR_1]!!
        assertTrue(vanguard.isBuildable(city.cityConstructions))
        assertTrue(city.cityConstructions.completeConstruction(vanguard))

        val spawned = china.units.getCivUnits().first { it.name == HistoricalHeroSystem.UNIT_WAR_1 }
        assertEquals("Guan Yu", spawned.displayName())
        assertFalse(vanguard.isBuildable(city.cityConstructions))
        spawned.destroy()
        assertFalse("Dead hero must stay permanently gone", vanguard.isBuildable(city.cityConstructions))
    }

    @Test
    fun `civic hero has passive garrison bonus only and no active skill button`() {
        val china = testGame.addCiv(nation = testGame.ruleset.nations["China"]!!)
        val city = testGame.addCity(china, testGame.getTile(0, 0))
        city.cityStats.update()
        val scienceBefore = city.cityStats.currentCityStats.science

        val scholar = testGame.addUnit(HistoricalHeroSystem.UNIT_CIVIC_1, china, testGame.getTile(0, 0))
        HistoricalHeroSystem.initializeSpawnedHero(scholar)
        assertEquals("Zhuge Liang", scholar.displayName())

        city.cityStats.update()
        val scienceLv1 = city.cityStats.currentCityStats.science
        assertTrue("Expected Lv1 Civic Hero to boost science modestly", scienceLv1 > scienceBefore + 1f)
        // Leveling up increases the passive garrison bonus further
        HistoricalHeroSystem.addHeroXp(scholar, 300)
        city.cityStats.update()
        assertTrue("Expected leveled Civic Hero to boost science more than Lv1", city.cityStats.currentCityStats.science > scienceLv1)
        // Civic heroes have ONLY passive skill (no HeroSkill action button)
        assertTrue(UnitActions.getUnitActions(scholar, UnitActionType.HeroSkill).toList().isEmpty())
    }

    @Test
    fun `war skill damage scales with both hero level and era-relative target strength`() {
        val china = testGame.addCiv(nation = testGame.ruleset.nations["China"]!!)
        val rome = testGame.addCiv(nation = testGame.ruleset.nations["Rome"]!!)
        val guanYu = testGame.addUnit(HistoricalHeroSystem.UNIT_WAR_1, china, testGame.getTile(0, 0))
        HistoricalHeroSystem.initializeSpawnedHero(guanYu)
        val ancientEnemy = testGame.addUnit("Warrior", rome, testGame.getTile(1, 0))
        val modernEnemy = testGame.addUnit("Infantry", rome, testGame.getTile(0, 1))

        val dmgLv1VsAncient = HistoricalHeroSystem.calcSkillDamage(guanYu, ancientEnemy, 18, 3)
        val dmgLv1VsModern = HistoricalHeroSystem.calcSkillDamage(guanYu, modernEnemy, 18, 3)
        assertTrue("Lv1 AoE vs Warrior should be moderate (got $dmgLv1VsAncient)", dmgLv1VsAncient in 18..40)
        assertTrue("Ancient Lv1 hero should deal less skill dmg vs Modern Infantry", dmgLv1VsModern < dmgLv1VsAncient)

        HistoricalHeroSystem.addHeroXp(guanYu, 500)
        val dmgHighLvVsAncient = HistoricalHeroSystem.calcSkillDamage(guanYu, ancientEnemy, 18, 3)
        assertTrue("Leveled hero should deal more skill dmg", dmgHighLvVsAncient > dmgLv1VsAncient + 15)
    }

    @Test
    fun `war heroes execute distinct wild active skills (AoE Cleave and Swift Leap)`() {
        val china = testGame.addCiv(nation = testGame.ruleset.nations["China"]!!)
        val rome = testGame.addCiv(nation = testGame.ruleset.nations["Rome"]!!)
        china.diplomacyFunctions.makeCivilizationsMeet(rome)
        china.getDiplomacyManager(rome)!!.declareWar()

        // Guan Yu: Green Dragon Cleave (AoE damage to ALL adjacent enemies)
        val guanYu = testGame.addUnit(HistoricalHeroSystem.UNIT_WAR_1, china, testGame.getTile(0, 0))
        HistoricalHeroSystem.initializeSpawnedHero(guanYu)
        val enemy1 = testGame.addUnit("Warrior", rome, testGame.getTile(1, 0))
        val enemy2 = testGame.addUnit("Warrior", rome, testGame.getTile(0, 1))

        assertTrue(UnitActions.invokeUnitAction(guanYu, UnitActionType.HeroSkill))
        assertTrue("Expected enemy1 damaged by Cleave", enemy1.health < 100)
        assertTrue("Expected enemy2 damaged by Cleave", enemy2.health < 100)
        assertEquals(WarActiveSkill.CLEAVE.cooldown, guanYu.hero.skillCooldown)

        // Yue Fei: Swift Leap (jumps without ending turn) + unlimited leveling
        val origin = testGame.getTile(-2, 0)
        val yueFei = testGame.addUnit(HistoricalHeroSystem.UNIT_WAR_2, china, origin)
        HistoricalHeroSystem.initializeSpawnedHero(yueFei)
        assertTrue(UnitActions.invokeUnitAction(yueFei, UnitActionType.HeroSkill))
        assertNotEquals(origin, yueFei.getTile())
        assertTrue(yueFei.currentMovement >= 1f)

        val strLv1 = MapUnitCombatant(yueFei).getAttackingStrength()
        HistoricalHeroSystem.addHeroXp(yueFei, 500)
        assertTrue(yueFei.hero.level >= 5)
        assertTrue(MapUnitCombatant(yueFei).getAttackingStrength() > strLv1)
    }
}
