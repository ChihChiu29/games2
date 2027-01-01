import type { EventDef } from '../engine/types';

export const EVENTS: Record<string, EventDef> = {
  ashen_shrine: {
    id: 'ashen_shrine',
    title: 'Weeping Ashen Shrine',
    description: 'A cracked stone basin leaks pale flame. A whisper promises power to those who offer blood or memory.',
    glyph: '🕯',
    options: [
      { id: 'blood_for_souls', label: 'Offer Blood (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'temper_blade', label: 'Temper a Card', description: 'Choose a card in your deck to Upgrade for free.', effectKind: 'upgrade_random_card' },
      { id: 'pray_focus', label: 'Meditate on Insight', description: 'Permanently gain +1 Insight.', effectKind: 'gain_attribute_point', attribute: 'insight' },
    ],
  },
  cursed_reliquary: {
    id: 'cursed_reliquary',
    title: 'Cursed Reliquary',
    description: 'Inside a rusted iron cage sits a pulsing relic wrapped in hollowing chains.',
    glyph: '⛓',
    options: [
      { id: 'take_relic', label: 'Break the Chains', description: 'Gain a random Relic (or merge a duplicate!), but add a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'rest_shrine', label: 'Drink from the Ember Basin', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'leave', label: 'Walk Away', description: 'Leave the reliquary untouched.', effectKind: 'leave' },
    ],
  },
  neows_whisper: {
    id: 'neows_whisper',
    title: 'Whisper of the First Ash',
    description: 'Six pale eyes open in the dark stone wall. The primordial leviathan offers a blessing for the long climb.',
    glyph: '🐋',
    options: [
      { id: 'neow_vit', label: 'Embrace Vitality', description: 'Permanently gain +1 Vitality (+Max HP).', effectKind: 'gain_attribute_point', attribute: 'vitality' },
      { id: 'neow_upg', label: 'Sharpen Memory', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'neow_souls', label: 'Claim Drowned Souls', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
    ],
  },
  living_wall: {
    id: 'living_wall',
    title: 'The Whispering Masonry',
    description: 'Three carved faces shift along a damp corridor, offering to reshape your deck or body.',
    glyph: '🗿',
    options: [
      { id: 'grow', label: 'Grow (Upgrade)', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'fortify', label: 'Harden (+1 Endurance)', description: 'Permanently gain +1 Endurance.', effectKind: 'gain_attribute_point', attribute: 'endurance' },
      { id: 'leave', label: 'Pass Silently', description: 'Leave the faces behind.', effectKind: 'leave' },
    ],
  },
  golden_idol: {
    id: 'golden_idol',
    title: 'The Gilded Reliquary',
    description: 'Upon a pressure-plate pedestal gleams a heavy gilded reliquary humming with ancient Souls.',
    glyph: '🏆',
    options: [
      { id: 'grab_idol', label: 'Snatch the Reliquary (-20% HP)', description: 'Dodge the boulder (-20% HP) and claim 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'take_cursed', label: 'Pry Out the Gem Core', description: 'Claim a Relic, but suffer a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'leave', label: 'Leave It Be', description: 'Do not trigger the trap.', effectKind: 'leave' },
    ],
  },
  shining_light: {
    id: 'shining_light',
    title: 'Pillar of Pale Fire',
    description: 'A blinding shaft of warm ember light pierces the vault ceiling, beckoning you inside.',
    glyph: '☀',
    options: [
      { id: 'enter_light', label: 'Step Into the Light', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'bask_heal', label: 'Bask in Warmth', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'leave', label: 'Shield Your Eyes', description: 'Move on without entering.', effectKind: 'leave' },
    ],
  },
  scrap_ooze: {
    id: 'scrap_ooze',
    title: 'The Rusting Mire',
    description: 'A sluggish metallic slime digests old knight armor. Something valuable glints inside its core.',
    glyph: '🟢',
    options: [
      { id: 'reach_in', label: 'Reach Inside', description: 'Claim a Relic, but gain a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'scoop_souls', label: 'Siphon Soul Residue (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'leave', label: 'Step Around It', description: 'Leave the ooze alone.', effectKind: 'leave' },
    ],
  },
  sssserpent: {
    id: 'sssserpent',
    title: 'The Coiled Broker',
    description: 'A silver-tongued serpent coils around a ruined pillar, offering forbidden fortune.',
    glyph: '🐍',
    options: [
      { id: 'agree', label: 'Accept the Bargain', description: 'Gain a Relic, but add a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'luck_boon', label: 'Study Its Scales', description: 'Permanently gain +1 Luck.', effectKind: 'gain_attribute_point', attribute: 'luck' },
      { id: 'leave', label: 'Refuse', description: 'Walk past the serpent.', effectKind: 'leave' },
    ],
  },
  the_cleric: {
    id: 'the_cleric',
    title: 'The Hollow Cleric',
    description: 'A blue-robed cleric tends a small brazier, offering gentle benedictions to weary travelers.',
    glyph: '⛪',
    options: [
      { id: 'heal', label: 'Receive Healing', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'ward_blessing', label: 'Ask for Ward', description: 'Permanently gain +1 Ward.', effectKind: 'gain_attribute_point', attribute: 'ward' },
      { id: 'leave', label: 'Decline', description: 'Continue your journey.', effectKind: 'leave' },
    ],
  },
  forgotten_altar: {
    id: 'forgotten_altar',
    title: 'Desecrated Chancel',
    description: 'A bloodstained obsidian dais pulses with forgotten martial oaths.',
    glyph: '🩸',
    options: [
      { id: 'might_oath', label: 'Swear the Blood Oath', description: 'Permanently gain +1 Might.', effectKind: 'gain_attribute_point', attribute: 'might' },
      { id: 'sacrifice_hp', label: 'Shed Blood (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'leave', label: 'Desecrate Nothing', description: 'Depart quietly.', effectKind: 'leave' },
    ],
  },
  cursed_tome: {
    id: 'cursed_tome',
    title: 'The Chained Folio',
    description: 'An iron-bound grimoire lies open upon a lectern, its ink still wet with arcane secrets.',
    glyph: '📖',
    options: [
      { id: 'read_arcana', label: 'Read the First Chapter', description: 'Permanently gain +1 Arcana.', effectKind: 'gain_attribute_point', attribute: 'arcana' },
      { id: 'steal_relic', label: 'Claim the Bookplate Relic', description: 'Gain a Relic, but add a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'leave', label: 'Close the Tome', description: 'Leave its pages unread.', effectKind: 'leave' },
    ],
  },
  the_library: {
    id: 'the_library',
    title: 'The Sunken Library',
    description: 'Towering shelves of waterlogged scrolls stretch into darkness. A quiet reading lamp still burns.',
    glyph: '📚',
    options: [
      { id: 'study_focus', label: 'Meditate on Focus', description: 'Permanently gain +1 Focus.', effectKind: 'gain_attribute_point', attribute: 'focus' },
      { id: 'sleep', label: 'Rest Among the Stacks', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'upgrade', label: 'Annotate a Technique', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
    ],
  },
  vampires_coven: {
    id: 'vampires_coven',
    title: 'Crimson Coven',
    description: 'Pale figures in aristocratic rags raise chalices of ember-wine beneath a shattered archway.',
    glyph: '🍷',
    options: [
      { id: 'drink_blood', label: 'Share the Chalice (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'accept_gift', label: 'Accept a Crimson Relic', description: 'Gain a Relic, but add a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'leave', label: 'Refuse the Invitation', description: 'Step back into the mist.', effectKind: 'leave' },
    ],
  },
  mind_bloom: {
    id: 'mind_bloom',
    title: 'The Waking Dream',
    description: 'Your thoughts echo across the sanctum walls, crystallizing into vivid power.',
    glyph: '🌸',
    options: [
      { id: 'i_am_awake', label: 'Awaken the Past', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'i_am_rich', label: 'Claim the Hoard (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'i_am_healthy', label: 'Mend the Flesh', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
    ],
  },
  sensory_stone: {
    id: 'sensory_stone',
    title: 'The Memory Monolith',
    description: 'A smooth obsidian monolith hums with memories of Ashen Knight, Hollow Thief, Clockwork Relic, Blind Cantor, Ossuary Binder, and Gilded Sovereign.',
    glyph: '🔮',
    options: [
      { id: 'recall_insight', label: 'Recall Clarity', description: 'Permanently gain +1 Insight.', effectKind: 'gain_attribute_point', attribute: 'insight' },
      { id: 'recall_arcana', label: 'Recall Resonance', description: 'Permanently gain +1 Arcana.', effectKind: 'gain_attribute_point', attribute: 'arcana' },
      { id: 'recall_might', label: 'Recall Fury', description: 'Permanently gain +1 Might.', effectKind: 'gain_attribute_point', attribute: 'might' },
    ],
  },
  winding_halls: {
    id: 'winding_halls',
    title: 'The Paper Labyrinth',
    description: 'The corridors twist impossibly inward. Faint whispers urge you to press onward.',
    glyph: '🌀',
    options: [
      { id: 'embrace_madness', label: 'Embrace the Echo', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'retrace', label: 'Catch Your Breath', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'leave', label: 'Press Through', description: 'Continue down the hall.', effectKind: 'leave' },
    ],
  },
  tomb_red_mask: {
    id: 'tomb_red_mask',
    title: 'Crypt of the Crimson Visor',
    description: 'A velvet-draped sarcophagus bears the carved grin of the Crimson Visor.',
    glyph: '🎭',
    options: [
      { id: 'plunder', label: 'Plunder the Tomb', description: 'Gain a Relic, but add a Hollowing Curse.', effectKind: 'gain_relic_curse' },
      { id: 'pay_respects', label: 'Pay Respects', description: 'Permanently gain +1 Luck.', effectKind: 'gain_attribute_point', attribute: 'luck' },
      { id: 'leave', label: 'Leave the Tomb', description: 'Disturb nothing.', effectKind: 'leave' },
    ],
  },
  bonfire_phantom: {
    id: 'bonfire_phantom',
    title: 'Lingering Bonfire Phantom',
    description: 'A translucent knight kneels beside cold ashes, silently sharpening a notched blade.',
    glyph: '👻',
    options: [
      { id: 'spar', label: 'Spar With the Phantom', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
      { id: 'share_ember', label: 'Share an Ember', description: 'Permanently gain +1 Vitality.', effectKind: 'gain_attribute_point', attribute: 'vitality' },
      { id: 'leave', label: 'Bow and Depart', description: 'Leave the phantom in peace.', effectKind: 'leave' },
    ],
  },
  estus_well: {
    id: 'estus_well',
    title: 'Sunlit Ember Well',
    description: 'Golden liquid shimmers at the bottom of an ancient carved well, warm as hearth-fire.',
    glyph: '✨',
    options: [
      { id: 'drink_deep', label: 'Drink Deeply', description: 'Restore your HP to full and gain +12 Max HP.', effectKind: 'heal_full' },
      { id: 'temper_will', label: 'Focus Your Will', description: 'Permanently gain +1 Focus.', effectKind: 'gain_attribute_point', attribute: 'focus' },
      { id: 'leave', label: 'Move On', description: 'Save it for another traveler.', effectKind: 'leave' },
    ],
  },
  astral_orrery: {
    id: 'astral_orrery',
    title: 'Astral Orrery',
    description: 'Brass planetary rings spin slowly around a miniature captive star, showering golden dust.',
    glyph: '🌟',
    options: [
      { id: 'align_stars', label: 'Align the Spheres', description: 'Permanently gain +1 Endurance.', effectKind: 'gain_attribute_point', attribute: 'endurance' },
      { id: 'harvest_stardust', label: 'Harvest Stardust (-20% HP)', description: 'Lose 20% HP, gain 10× current level-up Souls.', effectKind: 'gain_souls_lose_hp', value: 650 },
      { id: 'upgrade_card', label: 'Infuse a Card', description: 'Choose a card in your deck to Upgrade.', effectKind: 'upgrade_random_card' },
    ],
  },
};
