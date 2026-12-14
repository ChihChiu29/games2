package com.unciv.logic.map.mapunit

import com.unciv.logic.city.City
import com.unciv.logic.civilization.Civilization
import com.unciv.logic.civilization.MapUnitAction
import com.unciv.logic.civilization.NotificationCategory
import com.unciv.logic.map.tile.Tile
import com.unciv.models.UnitAction
import com.unciv.models.UnitActionType
import com.unciv.models.ruleset.Ruleset
import com.unciv.models.ruleset.unit.BaseUnit
import com.unciv.models.stats.Stats
import yairm210.purity.annotations.Readonly
import kotlin.math.roundToInt

enum class HeroSlot {
    WAR_1,
    WAR_2,
    CIVIC_1,
    CIVIC_2;

    @Readonly
    fun isWar(): Boolean = this == WAR_1 || this == WAR_2

    @Readonly
    fun isCivic(): Boolean = !isWar()

    @Readonly
    fun unitTemplateName(): String = when (this) {
        WAR_1 -> HistoricalHeroSystem.UNIT_WAR_1
        WAR_2 -> HistoricalHeroSystem.UNIT_WAR_2
        CIVIC_1 -> HistoricalHeroSystem.UNIT_CIVIC_1
        CIVIC_2 -> HistoricalHeroSystem.UNIT_CIVIC_2
    }

    @Readonly
    fun fallbackIconUnit(): String = when (this) {
        WAR_1 -> "Great General"
        WAR_2 -> "Knight"
        CIVIC_1 -> "Great Scientist"
        CIVIC_2 -> "Great Merchant"
    }

    @Readonly
    fun shortTag(): String = if (isWar()) "War Hero" else "Civic Hero"
}

/** Wild active skills exclusive to War Heroes (each War Hero gets 1 distinct active skill; scales with Era & Level). */
enum class WarActiveSkill(val cooldown: Int, val effectSummary: String) {
    CLEAVE(3, "Slashes ALL adjacent enemies for 18 (+3/lv) Era-scaled AoE damage"),
    COLOSSAL_STRIKE(4, "Deals 32 (+5/lv) Era-scaled strike damage to an adjacent enemy"),
    SWIFT_LEAP(3, "Jumps 2 tiles (+1 range at Lv 4 & Lv 8) without ending turn"),
    METEOR_BARRAGE(4, "Bombards up to 3 enemies/cities within 3 tiles for 16 (+3/lv) Era-scaled dmg"),
    SECOND_WIND(3, "Refreshes full movement (+1/+2 at Lv 5) and resets attack this turn"),
    RALLY(4, "Heals self & allies within 2 tiles for +15 (+3/lv) HP & +1 Move"),
    IRON_BASTION(3, "Heals +25 (+4/lv) HP, grants 1 Extra Life (if 0), 10 (+2/lv) adjacent AoE"),
    SIEGE_SHATTER(4, "Blasts an enemy city within 2 tiles for 28 (+8/Era, +6/lv) dmg (or 24 to unit)"),
    VAMPIRIC_SIPHON(3, "Drains 16 (+3/lv) Era-scaled HP from adjacent enemies and heals self"),
    EXECUTE(3, "Instantly slays enemy within 2 tiles at <= 25 (+4/lv) HP (else 22+4/lv dmg)"),
    EARTHSHAKER(3, "Deals 14 (+3/lv) Era-scaled AoE within 2 tiles & knocks enemies back 1 tile"),
    CALL_VANGUARD(6, "Summons an Era-appropriate allied melee unit on an adjacent tile"),
    RAIDERS_SPOILS(3, "Strikes enemy within 2 tiles for 22 (+4/lv) Era-scaled dmg & plunders Gold"),
    SCORCHED_EARTH(4, "Pillages enemy tiles within 2 hexes (+10 HP each) & burns foes for 14 (+3/lv)"),
    WARHORN_CHARGE(4, "Refreshes attack & +1 Move for up to 2 (+1 per 2 lv) allies within 2 tiles"),
    PIERCING_SHOT(3, "Snipes farthest enemy within 4 tiles for 26 (+4/lv) Era-scaled damage"),
    TACTICAL_CASCADE(4, "Chains across up to 4 enemies within 3 tiles (24/18/12/8 +3/lv Era-scaled)"),
    BLOOD_FRENZY(3, "Sacrifices 15 HP for 28 (+5/lv) Era-scaled dmg & resets attack +1 Move"),
    FIELD_HOSPITAL(4, "Heals most wounded ally within 3 tiles (+25 +5/lv HP) & self (+15 +3/lv HP)"),
    AMBUSH_STRIKE(3, "Teleports next to an enemy within 3 tiles, deals 22 (+4/lv) dmg & keeps +1 Move"),
    BROADSIDE(4, "Deals 16 (+3/lv) Era-scaled AoE within 2 tiles & pins enemies (0 Move)"),
    GIANTKILLER(4, "Deals 18% (+2%/lv) current HP + 12 (+3/lv) dmg to strongest enemy within 2 tiles"),
    CRUSHING_WAVE(3, "Deals 15 (+3/lv) Era-scaled AoE within 2 tiles & heals +8 (+1/lv) per hit"),
    IMMORTAL_SURGE(5, "Grants +1 Extra Life (if 0), heals +20 (+4/lv) HP & grants +2 Move")
}

/** Passive city-garrison skills exclusive to Civic Heroes (scales with Era & Level). */
enum class CivicPassiveSkill(val effectSummary: String) {
    SCIENCE("Garrison Passive: +10% (+2%/Era, +3%/lv) & +1 (+1/Era, +0.5/lv) Science"),
    PRODUCTION("Garrison Passive: +10% (+2%/Era, +3%/lv) & +1 (+1/Era, +0.5/lv) Production"),
    GOLD("Garrison Passive: +12% (+2%/Era, +3%/lv) & +2 (+1/Era, +1/lv) Gold"),
    CULTURE("Garrison Passive: +12% (+2%/Era, +3%/lv) & +1 (+1/Era, +0.5/lv) Culture"),
    FOOD("Garrison Passive: +10% (+2%/Era, +3%/lv) & +1 (+1/Era, +0.5/lv) Food"),
    FAITH("Garrison Passive: +12% (+2%/Era, +3%/lv) & +2 (+1/Era, +0.5/lv) Faith & +1 Culture")
}

data class HistoricalHeroDef(
    val name: String,
    val slot: HeroSlot,
    val skillTitle: String,
    val warSkill: WarActiveSkill? = null,
    val civicSkill: CivicPassiveSkill? = null
) {
    @Readonly
    fun description(): String = if (warSkill != null) {
        "War Hero | Active: $skillTitle (${warSkill.cooldown}t CD) - ${warSkill.effectSummary}"
    } else {
        "Civic Hero | $skillTitle - ${civicSkill?.effectSummary ?: ""}"
    }
}

object HistoricalHeroSystem {
    const val UNIT_WAR_1 = "Hero Vanguard"
    const val UNIT_WAR_2 = "Hero Striker"
    const val UNIT_CIVIC_1 = "Hero Scholar"
    const val UNIT_CIVIC_2 = "Hero Statesman"

    val ALL_HERO_UNIT_NAMES = setOf(UNIT_WAR_1, UNIT_WAR_2, UNIT_CIVIC_1, UNIT_CIVIC_2)

    private fun war1(name: String, skillTitle: String, skill: WarActiveSkill) =
        HistoricalHeroDef(name, HeroSlot.WAR_1, skillTitle, warSkill = skill)

    private fun war2(name: String, skillTitle: String, skill: WarActiveSkill) =
        HistoricalHeroDef(name, HeroSlot.WAR_2, skillTitle, warSkill = skill)

    private fun civ1(name: String, skillTitle: String, skill: CivicPassiveSkill) =
        HistoricalHeroDef(name, HeroSlot.CIVIC_1, skillTitle, civicSkill = skill)

    private fun civ2(name: String, skillTitle: String, skill: CivicPassiveSkill) =
        HistoricalHeroDef(name, HeroSlot.CIVIC_2, skillTitle, civicSkill = skill)

    /**
     * 4 authentic historical heroes per major civilization (2 War with distinct wild actives + 2 Civic with passives).
     */
    private val ROSTER: Map<String, List<HistoricalHeroDef>> = mapOf(
        "America" to listOf(
            war1("Ulysses S. Grant", "Unconditional Surge", WarActiveSkill.WARHORN_CHARGE),
            war2("George S. Patton", "Armored Blitz", WarActiveSkill.SECOND_WIND),
            civ1("Benjamin Franklin", "Inventor's Salon", CivicPassiveSkill.SCIENCE),
            civ2("Alexander Hamilton", "National Bank", CivicPassiveSkill.GOLD)
        ),
        "Arabia" to listOf(
            war1("Saladin", "Crescent Sanctuary", WarActiveSkill.FIELD_HOSPITAL),
            war2("Khalid ibn al-Walid", "Sword of Allah", WarActiveSkill.TACTICAL_CASCADE),
            civ1("Al-Khwarizmi", "House of Wisdom", CivicPassiveSkill.SCIENCE),
            civ2("Ibn Battuta", "Caravan Chronicle", CivicPassiveSkill.GOLD)
        ),
        "Austria" to listOf(
            war1("Eugene of Savoy", "Imperial Bastion", WarActiveSkill.IRON_BASTION),
            war2("Archduke Charles", "Danube Volley", WarActiveSkill.METEOR_BARRAGE),
            civ1("Gregor Mendel", "Abbey Genetics", CivicPassiveSkill.FOOD),
            civ2("Klemens von Metternich", "Vienna Salon", CivicPassiveSkill.CULTURE)
        ),
        "Aztecs" to listOf(
            war1("Cuauhtemoc", "Jaguar Siphon", WarActiveSkill.VAMPIRIC_SIPHON),
            war2("Tlacaelel", "Obsidian Frenzy", WarActiveSkill.BLOOD_FRENZY),
            civ1("Nezahualcoyotl", "Poet-King's Court", CivicPassiveSkill.CULTURE),
            civ2("Ahuitzotl", "Chinampa Harvest", CivicPassiveSkill.FOOD)
        ),
        "Babylon" to listOf(
            war1("Hammurabi", "Ziggurat Shatter", WarActiveSkill.SIEGE_SHATTER),
            war2("Sargon of Akkad", "First Conqueror", WarActiveSkill.CALL_VANGUARD),
            civ1("Kidinnu", "Star Tables", CivicPassiveSkill.SCIENCE),
            civ2("Enheduanna", "Hymns of Ur", CivicPassiveSkill.FAITH)
        ),
        "Byzantium" to listOf(
            war1("Belisarius", "Cataphract Rescue", WarActiveSkill.IMMORTAL_SURGE),
            war2("Basil II", "Bulgar-Slayer", WarActiveSkill.EXECUTE),
            civ1("Anna Komnene", "The Alexiad", CivicPassiveSkill.CULTURE),
            civ2("Justinian I", "Hagia Builder", CivicPassiveSkill.PRODUCTION)
        ),
        "Carthage" to listOf(
            war1("Hannibal Barca", "Alpine Ambush", WarActiveSkill.AMBUSH_STRIKE),
            war2("Hasdrubal Barca", "Elephant Quake", WarActiveSkill.EARTHSHAKER),
            civ1("Mago the Agronomist", "Punic Orchards", CivicPassiveSkill.FOOD),
            civ2("Hanno the Navigator", "Sea Trade Guild", CivicPassiveSkill.GOLD)
        ),
        "Celts" to listOf(
            war1("Vercingetorix", "Gallic Warcry", WarActiveSkill.RALLY),
            war2("Cu Chulainn", "Warp Spasm", WarActiveSkill.BLOOD_FRENZY),
            civ1("Taliesin", "Bardic Lore", CivicPassiveSkill.CULTURE),
            civ2("Brian Boru", "Sacred Grove", CivicPassiveSkill.FAITH)
        ),
        "China" to listOf(
            war1("Guan Yu", "Green Dragon Cleave", WarActiveSkill.CLEAVE),
            war2("Yue Fei", "Soaring Spear", WarActiveSkill.SWIFT_LEAP),
            civ1("Zhuge Liang", "Crouching Dragon", CivicPassiveSkill.SCIENCE),
            civ2("Cai Lun", "Paper Workshop", CivicPassiveSkill.PRODUCTION)
        ),
        "Denmark" to listOf(
            war1("Cnut the Great", "North Sea Raid", WarActiveSkill.RAIDERS_SPOILS),
            war2("Ragnar Lothbrok", "Berserker Cleave", WarActiveSkill.CRUSHING_WAVE),
            civ1("Tycho Brahe", "Uraniborg Observatory", CivicPassiveSkill.SCIENCE),
            civ2("Margaret I", "Kalmar Treasury", CivicPassiveSkill.GOLD)
        ),
        "Egypt" to listOf(
            war1("Thutmose III", "Megiddo Strike", WarActiveSkill.COLOSSAL_STRIKE),
            war2("Narmer", "Pharaoh's Wave", WarActiveSkill.CRUSHING_WAVE),
            civ1("Hypatia", "Great Library", CivicPassiveSkill.SCIENCE),
            civ2("Imhotep", "Pyramid Architect", CivicPassiveSkill.PRODUCTION)
        ),
        "England" to listOf(
            war1("Richard Lionheart", "Crusader's Might", WarActiveSkill.COLOSSAL_STRIKE),
            war2("Horatio Nelson", "Trafalgar Broadside", WarActiveSkill.BROADSIDE),
            civ1("Isaac Newton", "Principia", CivicPassiveSkill.SCIENCE),
            civ2("Isambard Kingdom Brunel", "Iron Foundry", CivicPassiveSkill.PRODUCTION)
        ),
        "Ethiopia" to listOf(
            war1("Ras Alula", "Highland Ambush", WarActiveSkill.AMBUSH_STRIKE),
            war2("Menelik II", "Adwa Rally", WarActiveSkill.RALLY),
            civ1("Zera Yacob", "Enlightened Inquiry", CivicPassiveSkill.FAITH),
            civ2("Ezana of Axum", "Stele Mason", CivicPassiveSkill.CULTURE)
        ),
        "France" to listOf(
            war1("Joan of Arc", "Orleans Banner", WarActiveSkill.RALLY),
            war2("Charles Martel", "The Hammer", WarActiveSkill.EARTHSHAKER),
            civ1("Louis Pasteur", "Medical Academy", CivicPassiveSkill.FOOD),
            civ2("Jean-Baptiste Colbert", "Royal Manufactory", CivicPassiveSkill.PRODUCTION)
        ),
        "Germany" to listOf(
            war1("Frederick Barbarossa", "Iron Siege", WarActiveSkill.SIEGE_SHATTER),
            war2("Arminius", "Teutoburg Trap", WarActiveSkill.AMBUSH_STRIKE),
            civ1("Johannes Gutenberg", "Printing Press", CivicPassiveSkill.SCIENCE),
            civ2("Carl Friedrich Gauss", "Royal Mint", CivicPassiveSkill.GOLD)
        ),
        "Greece" to listOf(
            war1("Leonidas", "Spartan Phalanx", WarActiveSkill.IRON_BASTION),
            war2("Achilles", "Wrath of Peleus", WarActiveSkill.COLOSSAL_STRIKE),
            civ1("Aristotle", "The Lyceum", CivicPassiveSkill.SCIENCE),
            civ2("Pericles", "Golden Parthenon", CivicPassiveSkill.CULTURE)
        ),
        "Inca" to listOf(
            war1("Tupac Yupanqui", "Andean Quake", WarActiveSkill.EARTHSHAKER),
            war2("Manco Inca", "Condor Leap", WarActiveSkill.SWIFT_LEAP),
            civ1("Garcilaso de la Vega", "Royal Commentaries", CivicPassiveSkill.CULTURE),
            civ2("Viracocha Inca", "Terrace Farms", CivicPassiveSkill.FOOD)
        ),
        "India" to listOf(
            war1("Chandragupta Maurya", "War Elephant Charge", WarActiveSkill.CRUSHING_WAVE),
            war2("Shivaji", "Maratha Lightning", WarActiveSkill.SWIFT_LEAP),
            civ1("Aryabhata", "Zero & Stars", CivicPassiveSkill.SCIENCE),
            civ2("Chanakya", "Arthashastra", CivicPassiveSkill.GOLD)
        ),
        "Iroquois" to listOf(
            war1("Joseph Brant", "Forest Volley", WarActiveSkill.PIERCING_SHOT),
            war2("Cornplanter", "Longhouse Guard", WarActiveSkill.FIELD_HOSPITAL),
            civ1("Deganawida", "Great Peacemaker", CivicPassiveSkill.FAITH),
            civ2("Jigonhsasee", "Three Sisters", CivicPassiveSkill.FOOD)
        ),
        "Japan" to listOf(
            war1("Sanada Yukimura", "Crimson Demon", WarActiveSkill.GIANTKILLER),
            war2("Miyamoto Musashi", "Dual-Blade Finish", WarActiveSkill.EXECUTE),
            civ1("Seki Takakazu", "Wasan Mathematics", CivicPassiveSkill.SCIENCE),
            civ2("Tokugawa Ieyasu", "Edo Shogunate", CivicPassiveSkill.PRODUCTION)
        ),
        "Korea" to listOf(
            war1("Yi Sun-sin", "Turtle Ship Barrage", WarActiveSkill.BROADSIDE),
            war2("Eulji Mundeok", "Salsu Flood", WarActiveSkill.TACTICAL_CASCADE),
            civ1("Jang Yeong-sil", "Celestial Globe", CivicPassiveSkill.SCIENCE),
            civ2("Jeong Yak-yong", "Hwaseong Crane", CivicPassiveSkill.PRODUCTION)
        ),
        "Mongolia" to listOf(
            war1("Subutai", "Steppe Blitz", WarActiveSkill.SECOND_WIND),
            war2("Jebe", "Arrow of the Khan", WarActiveSkill.PIERCING_SHOT),
            civ1("Yelu Chucai", "Imperial Chancellery", CivicPassiveSkill.GOLD),
            civ2("Kublai Khan", "Xanadu Court", CivicPassiveSkill.CULTURE)
        ),
        "Persia" to listOf(
            war1("Cyrus the Great", "Summon Immortals", WarActiveSkill.CALL_VANGUARD),
            war2("Surena", "Parthian Shot", WarActiveSkill.PIERCING_SHOT),
            civ1("Avicenna", "Canon of Medicine", CivicPassiveSkill.FOOD),
            civ2("Nizam al-Mulk", "Silk Road Vizier", CivicPassiveSkill.GOLD)
        ),
        "Polynesia" to listOf(
            war1("Kupe", "Oceanic Surge", WarActiveSkill.WARHORN_CHARGE),
            war2("Hongi Hika", "Haka Cleave", WarActiveSkill.CLEAVE),
            civ1("Tupaia", "Star Navigator", CivicPassiveSkill.SCIENCE),
            civ2("Queen Liliuokalani", "Island Heritage", CivicPassiveSkill.CULTURE)
        ),
        "Rome" to listOf(
            war1("Scipio Africanus", "Zama Maneuver", WarActiveSkill.TACTICAL_CASCADE),
            war2("Marcus Agrippa", "Legionary Storm", WarActiveSkill.METEOR_BARRAGE),
            civ1("Vitruvius", "De Architectura", CivicPassiveSkill.PRODUCTION),
            civ2("Cicero", "Roman Senate", CivicPassiveSkill.CULTURE)
        ),
        "Russia" to listOf(
            war1("Alexander Nevsky", "Ice Bastion", WarActiveSkill.IRON_BASTION),
            war2("Georgy Zhukov", "Katyusha Barrage", WarActiveSkill.METEOR_BARRAGE),
            civ1("Dmitri Mendeleev", "Periodic Table", CivicPassiveSkill.SCIENCE),
            civ2("Peter the Great", "Shipyard Reform", CivicPassiveSkill.PRODUCTION)
        ),
        "Siam" to listOf(
            war1("King Naresuan", "Royal Duelist", WarActiveSkill.GIANTKILLER),
            war2("King Taksin", "Chao Phraya Charge", WarActiveSkill.WARHORN_CHARGE),
            civ1("King Mongkut", "Royal Astronomer", CivicPassiveSkill.SCIENCE),
            civ2("King Chulalongkorn", "Golden Wat", CivicPassiveSkill.FAITH)
        ),
        "Songhai" to listOf(
            war1("Sunni Ali", "Niger Scorch", WarActiveSkill.SCORCHED_EARTH),
            war2("Askia Daoud", "Gold Coast Raid", WarActiveSkill.RAIDERS_SPOILS),
            civ1("Ahmad Baba", "Timbuktu Scrolls", CivicPassiveSkill.SCIENCE),
            civ2("Mahmud Kati", "Sankore Faith", CivicPassiveSkill.FAITH)
        ),
        "Spain" to listOf(
            war1("El Cid", "Tizona Execution", WarActiveSkill.EXECUTE),
            war2("Gonzalo de Cordoba", "Tercio Volley", WarActiveSkill.BROADSIDE),
            civ1("Santiago Ramon y Cajal", "Neural Atlas", CivicPassiveSkill.SCIENCE),
            civ2("Miguel de Cervantes", "Golden Age Prose", CivicPassiveSkill.CULTURE)
        ),
        "Sweden" to listOf(
            war1("Charles XII", "Carolean Blitz", WarActiveSkill.SECOND_WIND),
            war2("Lennart Torstensson", "Field Artillery", WarActiveSkill.SIEGE_SHATTER),
            civ1("Carl Linnaeus", "Botanical Garden", CivicPassiveSkill.FOOD),
            civ2("Alfred Nobel", "Industrial Prize", CivicPassiveSkill.PRODUCTION)
        ),
        "The Huns" to listOf(
            war1("Bleda", "Scourge Siphon", WarActiveSkill.VAMPIRIC_SIPHON),
            war2("Uldin", "Scorched Steppe", WarActiveSkill.SCORCHED_EARTH),
            civ1("Onegesius", "Tribute Collector", CivicPassiveSkill.GOLD),
            civ2("Rua", "War Forge", CivicPassiveSkill.PRODUCTION)
        ),
        "The Maya" to listOf(
            war1("K'inich Janaab Pakal", "Sun King's Wrath", WarActiveSkill.GIANTKILLER),
            war2("Lady Six Sky", "Star War Raid", WarActiveSkill.RAIDERS_SPOILS),
            civ1("Itzamnaaj Bahlam", "Long Count Temple", CivicPassiveSkill.FAITH),
            civ2("Jasaw Chan K'awiil", "Tikal Plaza", CivicPassiveSkill.CULTURE)
        ),
        "The Netherlands" to listOf(
            war1("Michiel de Ruyter", "Medway Broadside", WarActiveSkill.BROADSIDE),
            war2("Maurice of Nassau", "Pike & Shot", WarActiveSkill.IMMORTAL_SURGE),
            civ1("Christiaan Huygens", "Pendulum Science", CivicPassiveSkill.SCIENCE),
            civ2("Johan de Witt", "Amsterdam Exchange", CivicPassiveSkill.GOLD)
        ),
        "The Ottomans" to listOf(
            war1("Mehmed the Conqueror", "Great Bombard", WarActiveSkill.SIEGE_SHATTER),
            war2("Barbarossa Hayreddin", "Corsair Plunder", WarActiveSkill.RAIDERS_SPOILS),
            civ1("Taqi ad-Din", "Istanbul Observatory", CivicPassiveSkill.SCIENCE),
            civ2("Mimar Sinan", "Grand Architect", CivicPassiveSkill.PRODUCTION)
        )
    )

    private val FALLBACK_ROSTER = listOf(
        war1("Grand Marshal", "Whirlwind Cleave", WarActiveSkill.CLEAVE),
        war2("Shadow Commander", "Swift Leap", WarActiveSkill.SWIFT_LEAP),
        civ1("Grand Scholar", "Royal Academy", CivicPassiveSkill.SCIENCE),
        civ2("Master Architect", "Imperial Forge", CivicPassiveSkill.PRODUCTION)
    )

    @Readonly
    fun isHeroUnitName(name: String): Boolean = name in ALL_HERO_UNIT_NAMES

    @Readonly
    fun slotForUnitName(name: String): HeroSlot? = when (name) {
        UNIT_WAR_1 -> HeroSlot.WAR_1
        UNIT_WAR_2 -> HeroSlot.WAR_2
        UNIT_CIVIC_1 -> HeroSlot.CIVIC_1
        UNIT_CIVIC_2 -> HeroSlot.CIVIC_2
        else -> null
    }

    @Readonly
    fun getCivHeroes(civName: String): List<HistoricalHeroDef> = ROSTER[civName] ?: FALLBACK_ROSTER

    @Readonly
    fun getHeroDef(civName: String, unitName: String): HistoricalHeroDef? {
        val slot = slotForUnitName(unitName) ?: return null
        return getCivHeroes(civName).firstOrNull { it.slot == slot }
    }

    @Readonly
    fun getHeroDefForUnit(unit: MapUnit): HistoricalHeroDef? {
        val slot = unit.hero.getSlot() ?: return null
        return getCivHeroes(unit.civ.civName).firstOrNull { it.slot == slot }
    }

    @Readonly
    fun getConstructionDisplayName(civName: String, unitName: String): String? {
        val def = getHeroDef(civName, unitName) ?: return null
        return "${def.name} (${def.slot.shortTag()})"
    }

    @Readonly
    fun getConstructionDescription(civName: String, unitName: String): String? =
        getHeroDef(civName, unitName)?.description()

    /** Injects the 4 Wonder-cost Hero BaseUnit templates into a loaded Ruleset. */
    fun injectHeroUnits(ruleset: Ruleset) {
        if (ruleset.units.isEmpty() || ruleset.unitTypes.isEmpty()) return
        val meleeType = when {
            ruleset.unitTypes.containsKey("Sword") -> "Sword"
            ruleset.unitTypes.containsKey("Melee") -> "Melee"
            else -> ruleset.unitTypes.keys.first()
        }

        fun makeHero(name: String, cost: Int, move: Int, str: Int, desc: String): BaseUnit {
            val u = BaseUnit()
            u.name = name
            u.unitType = meleeType
            u.cost = cost
            u.movement = move
            u.strength = str
            u.uniques = arrayListOf("Cannot be purchased")
            u.civilopediaText = listOf(com.unciv.ui.screens.civilopediascreen.FormattedLine(desc))
            u.originRuleset = ruleset.name
            return u
        }

        if (!ruleset.units.containsKey(UNIT_WAR_1))
            ruleset.units[UNIT_WAR_1] = makeHero(UNIT_WAR_1, 160, 2, 14, "Unique Historical War Hero with a signature active skill.")
        if (!ruleset.units.containsKey(UNIT_WAR_2))
            ruleset.units[UNIT_WAR_2] = makeHero(UNIT_WAR_2, 160, 3, 14, "Unique Historical War Hero with a signature active skill.")
        if (!ruleset.units.containsKey(UNIT_CIVIC_1))
            ruleset.units[UNIT_CIVIC_1] = makeHero(UNIT_CIVIC_1, 150, 2, 10, "Unique Historical Civic Hero with a city-garrison passive skill.")
        if (!ruleset.units.containsKey(UNIT_CIVIC_2))
            ruleset.units[UNIT_CIVIC_2] = makeHero(UNIT_CIVIC_2, 150, 2, 10, "Unique Historical Civic Hero with a city-garrison passive skill.")
    }

    /** Initializes a newly constructed Hero unit with its civ's historical identity and marks it permanently summoned. */
    fun initializeSpawnedHero(unit: MapUnit) {
        val def = getHeroDef(unit.civ.civName, unit.name) ?: return
        unit.civ.summonedHeroes.add(unit.name)
        unit.hero.heroRole = def.slot.name
        unit.hero.heroName = def.name
        unit.hero.heroTier = 1
        unit.hero.level = 1
        unit.hero.noMaintenance = true
        unit.hero.skillCooldown = 0

        unit.civ.addNotification(
            "Hero [${def.name}] (${def.slot.shortTag()}) joined! Skill: ${def.skillTitle}",
            MapUnitAction(unit),
            NotificationCategory.Units,
            unit.name
        )
    }

    @Readonly
    fun getEraBaseStrength(unit: MapUnit): Int {
        val slot = unit.hero.getSlot() ?: return unit.baseUnit.strength
        val era = unit.civ.getEraNumber()
        return if (slot.isWar()) {
            when (era) {
                0 -> 14; 1 -> 20; 2 -> 28; 3 -> 38; 4 -> 52; 5 -> 68; 6 -> 86; else -> 105
            }
        } else {
            when (era) {
                0 -> 10; 1 -> 15; 2 -> 22; 3 -> 30; 4 -> 42; 5 -> 56; 6 -> 72; else -> 90
            }
        }
    }

    /** Flat city yield bonuses from a Civic Hero's single passive skill while garrisoned in [city] (scales with Era & Level). */
    @Readonly
    fun getGarrisonBaseBonus(city: City): Pair<String, Stats>? {
        val garrison = city.getCenterTile().militaryUnit ?: return null
        if (garrison.civ != city.civ) return null
        val def = getHeroDefForUnit(garrison) ?: return null
        val passive = def.civicSkill ?: return null
        val lv = (garrison.hero.level - 1).coerceAtLeast(0)
        val era = city.civ.getEraNumber()
        val label = "${def.name} (${def.skillTitle})"
        val stats = when (passive) {
            CivicPassiveSkill.SCIENCE -> Stats(science = 1f + era + lv * 0.5f)
            CivicPassiveSkill.PRODUCTION -> Stats(production = 1f + era + lv * 0.5f)
            CivicPassiveSkill.GOLD -> Stats(gold = 2f + era + lv)
            CivicPassiveSkill.CULTURE -> Stats(culture = 1f + era + lv * 0.5f)
            CivicPassiveSkill.FOOD -> Stats(food = 1f + era + lv * 0.5f)
            CivicPassiveSkill.FAITH -> Stats(faith = 2f + era + lv * 0.5f, culture = 1f + era * 0.5f + lv * 0.25f)
        }
        return label to stats
    }

    @Readonly
    fun getGarrisonPercentBonus(city: City): Pair<String, Stats>? {
        val garrison = city.getCenterTile().militaryUnit ?: return null
        if (garrison.civ != city.civ) return null
        val def = getHeroDefForUnit(garrison) ?: return null
        val passive = def.civicSkill ?: return null
        val lv = (garrison.hero.level - 1).coerceAtLeast(0)
        val era = city.civ.getEraNumber()
        val label = "${def.name} (${def.skillTitle})"
        val stats = when (passive) {
            CivicPassiveSkill.SCIENCE -> Stats(science = 10f + era * 2f + lv * 3f)
            CivicPassiveSkill.PRODUCTION -> Stats(production = 10f + era * 2f + lv * 3f)
            CivicPassiveSkill.GOLD -> Stats(gold = 12f + era * 2f + lv * 3f)
            CivicPassiveSkill.CULTURE -> Stats(culture = 12f + era * 2f + lv * 3f)
            CivicPassiveSkill.FOOD -> Stats(food = 10f + era * 2f + lv * 3f)
            CivicPassiveSkill.FAITH -> Stats(faith = 12f + era * 2f + lv * 3f)
        }
        return label to stats
    }

    /** Unlimited RPG XP & leveling for Historical Heroes. */
    fun addHeroXp(unit: MapUnit, amount: Int) {
        val slot = unit.hero.getSlot() ?: return
        if (unit.isDestroyed || amount <= 0) return

        unit.hero.heroXp += amount
        var leveled = false
        while (true) {
            val needed = 20 + unit.hero.level * 10
            if (unit.hero.heroXp < needed) break
            unit.hero.heroXp -= needed
            unit.hero.level++
            leveled = true
            if (slot.isWar()) {
                if (unit.hero.level % 2 == 0) unit.hero.bonusAttack += 2 else unit.hero.bonusDefense += 2
                if (unit.hero.level % 4 == 0 && unit.hero.bonusMovement < UnitHeroSystem.MAX_MOV_BONUS) {
                    unit.hero.bonusMovement++
                }
            } else {
                unit.hero.bonusAttack += 1
                unit.hero.bonusDefense += 1
            }
        }
        if (leveled) {
            unit.civ.addNotification(
                "Hero [${unit.hero.heroName}] reached Level ${unit.hero.level}!",
                MapUnitAction(unit),
                NotificationCategory.Units,
                unit.name
            )
        }
    }

    fun onStartTurn(unit: MapUnit) {
        val slot = unit.hero.getSlot() ?: return
        if (unit.hero.skillCooldown > 0) unit.hero.skillCooldown--

        if (slot.isCivic() && unit.hasTile() && unit.getTile().isCityCenter() && unit.getTile().getCity()?.civ == unit.civ) {
            addHeroXp(unit, 5)
        }
    }

    fun onHeroKill(unit: MapUnit) {
        if (!unit.hero.isHistoricalHero()) return
        addHeroXp(unit, 20)
    }

    private fun enemyUnitsInRange(unit: MapUnit, origin: Tile, range: Int): List<MapUnit> {
        val out = ArrayList<MapUnit>()
        for (t in origin.getTilesInDistance(range)) {
            if (t == origin) continue
            for (u in t.getUnits()) {
                if (!u.isDestroyed && u.civ != unit.civ && unit.civ.isAtWarWith(u.civ)) {
                    out.add(u)
                }
            }
        }
        return out
    }

    private fun enemyCitiesInRange(unit: MapUnit, origin: Tile, range: Int): List<City> {
        val out = ArrayList<City>()
        for (t in origin.getTilesInDistance(range)) {
            val c = t.getCity()
            if (c != null && t.isCityCenter() && c.civ != unit.civ && unit.civ.isAtWarWith(c.civ)) {
                out.add(c)
            }
        }
        return out
    }

    /**
     * Scales active skill damage by both Hero Level and Era-relative combat strength
     * so a Lv 1 hero feels like ~1-3 units of its era rather than dealing flat late-game nukes.
     */
    fun calcSkillDamage(caster: MapUnit, target: MapUnit, baseAtEqualStr: Int, perLevel: Int): Int {
        val lv = (caster.hero.level - 1).coerceAtLeast(0)
        val casterStr = (getEraBaseStrength(caster) + caster.hero.bonusAttack).coerceAtLeast(8)
        val targetBase = if (target.hero.isHistoricalHero()) {
            getEraBaseStrength(target) + target.hero.bonusDefense
        } else {
            maxOf(target.baseUnit.strength, target.baseUnit.rangedStrength) + target.hero.bonusDefense
        }.coerceAtLeast(8)
        val eraRatio = (casterStr.toFloat() / targetBase.toFloat()).coerceIn(0.55f, 1.85f)
        return ((baseAtEqualStr + lv * perLevel) * eraRatio).roundToInt().coerceAtLeast(5)
    }

    private fun dealSkillDamage(caster: MapUnit, target: MapUnit, damage: Int) {
        if (target.isDestroyed || damage <= 0) return
        target.takeDamage(damage)
        if (target.isDestroyed) {
            addHeroXp(caster, 20)
        }
    }

    private fun findLeapTarget(unit: MapUnit, origin: Tile): Tile? {
        val maxRange = when {
            unit.hero.level >= 8 -> 4
            unit.hero.level >= 4 -> 3
            else -> 2
        }
        val candidates = origin.getTilesInDistance(maxRange)
            .filter { it != origin && it.aerialDistanceTo(origin) in 2..maxRange && unit.movement.canMoveTo(it) }
            .toList()
        if (candidates.isEmpty()) return null
        val enemyNear = candidates.firstOrNull { t ->
            t.neighbors.any { n -> n.militaryUnit != null && unit.civ.isAtWarWith(n.militaryUnit!!.civ) }
        }
        return enemyNear ?: candidates.maxByOrNull { it.aerialDistanceTo(origin) }
    }

    private fun findAmbushTile(unit: MapUnit, origin: Tile): Pair<Tile, MapUnit>? {
        val maxRange = if (unit.hero.level >= 5) 4 else 3
        val enemies = enemyUnitsInRange(unit, origin, maxRange).sortedBy { it.getTile().aerialDistanceTo(origin) }
        for (enemy in enemies) {
            val adj = enemy.getTile().neighbors.firstOrNull { it != origin && unit.movement.canMoveTo(it) }
            if (adj != null) return adj to enemy
        }
        return null
    }

    private fun findSummonTile(unit: MapUnit, origin: Tile): Tile? =
        origin.neighbors.firstOrNull { it.isLand && !it.isImpassible() && it.militaryUnit == null && !it.isCityCenter() }

    /** Only War Heroes expose an Active Skill button (Civic Heroes are pure passive). */
    fun getHeroSkillActions(unit: MapUnit, tile: Tile): Sequence<UnitAction> = sequence {
        val def = getHeroDefForUnit(unit) ?: return@sequence
        val skill = def.warSkill ?: return@sequence
        val cd = unit.hero.skillCooldown
        val title = if (cd > 0) "${def.skillTitle} (${cd}t)" else def.skillTitle

        val canUseNow = cd == 0 && when (skill) {
            WarActiveSkill.CLEAVE, WarActiveSkill.COLOSSAL_STRIKE, WarActiveSkill.VAMPIRIC_SIPHON ->
                enemyUnitsInRange(unit, tile, 1).isNotEmpty()
            WarActiveSkill.BLOOD_FRENZY ->
                unit.health > 20 && enemyUnitsInRange(unit, tile, 1).isNotEmpty()
            WarActiveSkill.SWIFT_LEAP ->
                findLeapTarget(unit, tile) != null
            WarActiveSkill.METEOR_BARRAGE ->
                enemyUnitsInRange(unit, tile, 3).isNotEmpty() || enemyCitiesInRange(unit, tile, 3).isNotEmpty()
            WarActiveSkill.SIEGE_SHATTER ->
                enemyCitiesInRange(unit, tile, 2).isNotEmpty() || enemyUnitsInRange(unit, tile, 2).isNotEmpty()
            WarActiveSkill.EXECUTE, WarActiveSkill.EARTHSHAKER, WarActiveSkill.RAIDERS_SPOILS,
            WarActiveSkill.BROADSIDE, WarActiveSkill.GIANTKILLER, WarActiveSkill.CRUSHING_WAVE ->
                enemyUnitsInRange(unit, tile, 2).isNotEmpty()
            WarActiveSkill.SCORCHED_EARTH ->
                enemyUnitsInRange(unit, tile, 2).isNotEmpty() ||
                    tile.getTilesInDistance(2).any { it.improvement != null && !it.improvementIsPillaged && it.getOwner() != null && unit.civ.isAtWarWith(it.getOwner()!!) }
            WarActiveSkill.PIERCING_SHOT ->
                enemyUnitsInRange(unit, tile, 4).isNotEmpty()
            WarActiveSkill.TACTICAL_CASCADE ->
                enemyUnitsInRange(unit, tile, 3).isNotEmpty()
            WarActiveSkill.AMBUSH_STRIKE ->
                findAmbushTile(unit, tile) != null
            WarActiveSkill.CALL_VANGUARD ->
                findSummonTile(unit, tile) != null
            WarActiveSkill.SECOND_WIND, WarActiveSkill.RALLY, WarActiveSkill.IRON_BASTION,
            WarActiveSkill.WARHORN_CHARGE, WarActiveSkill.FIELD_HOSPITAL, WarActiveSkill.IMMORTAL_SURGE ->
                true
        }

        val action: (() -> Unit)? = if (!canUseNow) null else {
            { executeWarSkill(unit, def, skill) }
        }
        yield(UnitAction(UnitActionType.HeroSkill, title, action = action))
    }

    private fun executeWarSkill(unit: MapUnit, def: HistoricalHeroDef, skill: WarActiveSkill) {
        val tile = unit.getTile()
        val lv = (unit.hero.level - 1).coerceAtLeast(0)
        val era = unit.civ.getEraNumber()

        when (skill) {
            WarActiveSkill.CLEAVE -> {
                for (enemy in enemyUnitsInRange(unit, tile, 1)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 18, 3))
                }
            }
            WarActiveSkill.COLOSSAL_STRIKE -> {
                val target = enemyUnitsInRange(unit, tile, 1).maxByOrNull { it.health } ?: return
                dealSkillDamage(unit, target, calcSkillDamage(unit, target, 32, 5))
            }
            WarActiveSkill.SWIFT_LEAP -> {
                val dest = findLeapTarget(unit, tile) ?: return
                val savedMove = unit.currentMovement
                unit.removeFromTile()
                unit.putInTile(dest)
                unit.currentMovement = savedMove.coerceAtLeast(1f)
            }
            WarActiveSkill.METEOR_BARRAGE -> {
                var hits = 0
                for (enemy in enemyUnitsInRange(unit, tile, 3).take(3)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 16, 3))
                    hits++
                }
                if (hits < 3) {
                    val cityDmg = 16 + era * 5 + lv * 3
                    for (city in enemyCitiesInRange(unit, tile, 3).take(3 - hits)) {
                        city.health = (city.health - cityDmg).coerceAtLeast(1)
                    }
                }
            }
            WarActiveSkill.SECOND_WIND -> {
                val bonusMove = if (unit.hero.level >= 5) 2f else 1f
                unit.currentMovement = unit.getMaxMovement().toFloat() + bonusMove
                unit.attacksThisTurn = 0
            }
            WarActiveSkill.RALLY -> {
                val heal = 15 + lv * 3
                for (t in tile.getTilesInDistance(2)) {
                    for (ally in t.getUnits()) {
                        if (ally.civ == unit.civ) {
                            ally.healBy(heal)
                            ally.currentMovement += 1f
                        }
                    }
                }
            }
            WarActiveSkill.IRON_BASTION -> {
                unit.healBy(25 + lv * 4)
                if (unit.hero.extraLives < 1) unit.hero.extraLives = 1
                for (enemy in enemyUnitsInRange(unit, tile, 1)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 10, 2))
                }
            }
            WarActiveSkill.SIEGE_SHATTER -> {
                val city = enemyCitiesInRange(unit, tile, 2).firstOrNull()
                if (city != null) {
                    city.health = (city.health - (28 + era * 8 + lv * 6)).coerceAtLeast(1)
                } else {
                    val target = enemyUnitsInRange(unit, tile, 2).firstOrNull() ?: return
                    dealSkillDamage(unit, target, calcSkillDamage(unit, target, 24, 4))
                }
            }
            WarActiveSkill.VAMPIRIC_SIPHON -> {
                var totalHeal = 0
                for (enemy in enemyUnitsInRange(unit, tile, 1)) {
                    val dmg = calcSkillDamage(unit, enemy, 16, 3)
                    val actual = dmg.coerceAtMost(enemy.health)
                    dealSkillDamage(unit, enemy, dmg)
                    totalHeal += actual
                }
                if (totalHeal > 0) unit.healBy(totalHeal)
            }
            WarActiveSkill.EXECUTE -> {
                val threshold = (25 + lv * 4).coerceAtMost(75)
                val enemies = enemyUnitsInRange(unit, tile, 2)
                val wounded = enemies.firstOrNull { it.health <= threshold }
                if (wounded != null) {
                    dealSkillDamage(unit, wounded, 100)
                } else {
                    val target = enemies.minByOrNull { it.health } ?: return
                    dealSkillDamage(unit, target, calcSkillDamage(unit, target, 22, 4))
                }
            }
            WarActiveSkill.EARTHSHAKER -> {
                for (enemy in enemyUnitsInRange(unit, tile, 2)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 14, 3))
                    if (!enemy.isDestroyed) {
                        val curDist = enemy.getTile().aerialDistanceTo(tile)
                        val pushTile = enemy.getTile().neighbors.firstOrNull {
                            it.aerialDistanceTo(tile) > curDist && enemy.movement.canMoveTo(it)
                        }
                        if (pushTile != null) {
                            enemy.removeFromTile()
                            enemy.putInTile(pushTile)
                        }
                    }
                }
            }
            WarActiveSkill.CALL_VANGUARD -> {
                val spawnTile = findSummonTile(unit, tile) ?: return
                val ruleset = unit.civ.gameInfo.ruleset
                val candidates = listOf(
                    "Mechanized Infantry", "Infantry", "Great War Infantry", "Rifleman",
                    "Musketman", "Longswordsman", "Swordsman", "Pikeman", "Spearman", "Warrior"
                )
                val chosen = candidates.mapNotNull { ruleset.units[it] }.firstOrNull {
                    it.requiredTech == null || unit.civ.tech.isResearched(it.requiredTech!!)
                } ?: ruleset.units["Warrior"] ?: return
                unit.civ.units.placeUnitNearTile(spawnTile.position, chosen)
            }
            WarActiveSkill.RAIDERS_SPOILS -> {
                val target = enemyUnitsInRange(unit, tile, 2).firstOrNull() ?: return
                dealSkillDamage(unit, target, calcSkillDamage(unit, target, 22, 4))
                unit.civ.addGold(25 + era * 20 + lv * 8)
            }
            WarActiveSkill.SCORCHED_EARTH -> {
                for (t in tile.getTilesInDistance(2)) {
                    if (t.improvement != null && !t.improvementIsPillaged && t.getOwner() != null && unit.civ.isAtWarWith(t.getOwner()!!)) {
                        t.setPillaged()
                        unit.healBy(10)
                    }
                }
                for (enemy in enemyUnitsInRange(unit, tile, 2)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 14, 3))
                }
            }
            WarActiveSkill.WARHORN_CHARGE -> {
                val maxAllies = 2 + lv / 2
                var refreshed = 0
                for (t in tile.getTilesInDistance(2)) {
                    for (ally in t.getUnits()) {
                        if (ally.civ == unit.civ && ally != unit && refreshed < maxAllies) {
                            ally.currentMovement += 1f
                            ally.attacksThisTurn = 0
                            refreshed++
                        }
                    }
                }
                unit.currentMovement += 1f
            }
            WarActiveSkill.PIERCING_SHOT -> {
                val target = enemyUnitsInRange(unit, tile, 4).maxByOrNull { it.getTile().aerialDistanceTo(tile) } ?: return
                dealSkillDamage(unit, target, calcSkillDamage(unit, target, 26, 4))
            }
            WarActiveSkill.TACTICAL_CASCADE -> {
                val targets = enemyUnitsInRange(unit, tile, 3).sortedBy { it.getTile().aerialDistanceTo(tile) }.take(4)
                val baseDmgs = intArrayOf(24, 18, 12, 8)
                targets.forEachIndexed { idx, enemy ->
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, baseDmgs[idx], 3))
                }
            }
            WarActiveSkill.BLOOD_FRENZY -> {
                val target = enemyUnitsInRange(unit, tile, 1).firstOrNull() ?: return
                unit.health = (unit.health - 15).coerceAtLeast(1)
                dealSkillDamage(unit, target, calcSkillDamage(unit, target, 28, 5))
                unit.attacksThisTurn = 0
                unit.currentMovement += 1f
            }
            WarActiveSkill.FIELD_HOSPITAL -> {
                val wounded = tile.getTilesInDistance(3)
                    .flatMap { it.getUnits() }
                    .filter { it.civ == unit.civ && it != unit && it.health < 100 }
                    .minByOrNull { it.health }
                wounded?.healBy(25 + lv * 5)
                unit.healBy(15 + lv * 3)
            }
            WarActiveSkill.AMBUSH_STRIKE -> {
                val (dest, enemy) = findAmbushTile(unit, tile) ?: return
                unit.removeFromTile()
                unit.putInTile(dest)
                dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 22, 4))
                unit.currentMovement = unit.currentMovement.coerceAtLeast(1f)
            }
            WarActiveSkill.BROADSIDE -> {
                for (enemy in enemyUnitsInRange(unit, tile, 2)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 16, 3))
                    if (!enemy.isDestroyed) enemy.currentMovement = 0f
                }
            }
            WarActiveSkill.GIANTKILLER -> {
                val target = enemyUnitsInRange(unit, tile, 2).maxByOrNull { it.health } ?: return
                val pct = (0.18f + lv * 0.02f).coerceAtMost(0.45f)
                val dmg = (target.health * pct).roundToInt() + calcSkillDamage(unit, target, 12, 3)
                dealSkillDamage(unit, target, dmg)
            }
            WarActiveSkill.CRUSHING_WAVE -> {
                var hits = 0
                for (enemy in enemyUnitsInRange(unit, tile, 2)) {
                    dealSkillDamage(unit, enemy, calcSkillDamage(unit, enemy, 15, 3))
                    hits++
                }
                if (hits > 0) unit.healBy(hits * (8 + lv))
            }
            WarActiveSkill.IMMORTAL_SURGE -> {
                if (unit.hero.extraLives < 1) unit.hero.extraLives = 1
                unit.healBy(20 + lv * 4)
                unit.currentMovement += 2f
            }
        }

        unit.hero.skillCooldown = skill.cooldown
        addHeroXp(unit, 10)
        unit.civ.addNotification(
            "${def.name} used ${def.skillTitle}!",
            MapUnitAction(unit),
            NotificationCategory.Units,
            unit.name
        )
    }
}
