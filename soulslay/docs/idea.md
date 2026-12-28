# Soulslay -- Dark Soul x Slay the Spire
This is a game that's inspired by both Dark Soul and Slay the Spire. The core game play is card based like the Slay the Spire, but the progression is like Dark Soul, where souls, cards, and relics can be dropped enemies, and player can level up basic properties, which gives them benefits. 

## Description of the game

1. There is pre-generated map that looks like StS (places connected by links), except that it feels like a real map and player can choose where to go. Some places are "bonefire" that refill player health and make the battle sites ("minion") active again (they are inactive once beat), and some places have mini-boss, boss, shops, powerful cards, and one-time events (like increase property, pick one from many cards, etc. etc. -- they don't get re-actived).

2. Player has many attributes that can be leveled up, and they have various properties. For example maybe one of them can affect starting HP, one can control starting energy (this one needs to be VERY hard to increase), one that controls the chance to draw an extra card, one to reduce damage from certain types (like doom, poison, etc.), etc. etc.

3. Player's relics and cards are its "equipment". In particular, player is allowed to stock up to X relics and only allow to "equip" up to Y relics (Y can be increased during the game via some mechnism).

4. Minions can drop card rewards (or even relics) like StS with a low chance (can be affected by one attribute like "luck" in DS), and "souls" that can be used to level up and used in shop. Mini-bosses and bosses are powerful one-killed-then-gone enemies with rewards on high tier cards and relics.

5. Cards can be upgraded like StS, mostly once, with exception for some cards.

6. Relics can also be upgraded, but the only way to upgrade them is by getting multiple same relics. E.g. a relic can be "start the battle with +x extra energy", where x is 1 when relic level is 1, 2 when relic level is 5, etc.

## Top level tasks

1. Generate a gen_game_mechnism.md to fill in details on what are the elements of the game, how the game is basically played (its mechnism).

2. Generate a gen_player.md to fill in details on what attributes a player can have, and what's their effects. Also generate a few "classes" that affects the starting hand and attributes of the player (like dark souls).

3. Generate a gen_cards.md with a list of cards and their effects. Note that unlike StS where cards belong to different characters, here all of them are mixed, but this doesn't mean we don't have those diversities --  in fact, we should have a LOT of cards, more or less mirror the "diverse"+"colorless" mode of StS. We can start with mirroring exactly the cards from StS1 and StS2.

4. Generate a gen_relics.md with a list of relics, note that relics can be upgraded so we can't just mirror what StS does. This needs to be creative, but we can still draw inspiration from StS.

5. Generate a gen_map.md that has a plan on how to create the pre-generated map. Or, if you feel the game can generate a persistant map then let player to play it until they give up (like diablo 1), and it's manageable to have a good map generator, we can do that too.

## Extra considerations

1. We primarily target Android devices (with zero online features, all offline), but there is a chance we expand to more platforms so using a cross-platform game engines like Godot can be beneficial -- but please balance the complexity of the code, whether you can test it from linux, etc., then give your recommendation of what framework/architecture to use.

