# Game Design

## Game Description
- TetriStriKe (TSk) is a vertical shooting game mixed with tetris
- Player control an area of blocks that moves with WASD (desktop) and virtual control (mobile), which shoots on its own
- The goal is to survive and defeat formidable bosses one by one in a roguelike loop
- When the game starts, the player has a single 1x1 block, called the "core" which automatically shoots at a nearby enemy periodically
- Enemies all have fixed shooting angle when they are spawn (more on this), and a core has a fixed amount of HP that once reaches 0 or below, the game is over
- Enemies are tetris blocks, and one or more of its tiles are selected as the "shooting tile" which can shoot in a random direction *away* from its other tiles -- meaning it's never towards its own tiles. For example for a 2x2 block, a tile can only shoot within its 235-degree cone.
- When enemies are spawn, all its shooting angles are selected within the lower-180-degree area (shooting downwards-ish)
- When enemies are spawn, an HP is selected, and this HP value is used for all its tiles.
- The player has a "construct mode" key that when pressed, an "construction area" is created around the core and any enemy blocks that got in contact with player blocks (which starts with only the core) is "stick" to the player that forms the "player ship"
- The player has another two "rotate mode" keys that rotate all enemies within its construction zone (one for clockwise and one for counter clockwise, always in unit of 90 degress like tetris). When an enemy is rotated, its shooter tiles are rotated as well, meaning thier shoting directions are rotated
- When the enemy is attached to be part of the player ship, it continues to shoot in the direction before it was attached. The only exception is that the shooter tile never shoots in the direction that's already occupied by an *adjacent* tile. (It can still shoot at the player itself for example for a U-shaped ship, from left arm to right arm)
- When enemy is shot by player's ship, the tile that got the shot has HP decreased by the power of the shot. When a tile's HP reaches 0, it's destroyed. Once a tile is destroyed:
    - if the enemy is still "one piece" and has at least one shooting tile: it continues to behave like a normal enemy
    - if the enemy becomes "two or more pieces", then all the pieces that contains at least one shooting tile will continue behave like a normal enemy
    - the pieces that don't have shooting titles will behave like wreck -- it'll float towards the direction away from the last "explosion" that destroyed the tile that caused it to be wrech, and it'll drift and bounce until it's attached to an enemy, the player, or self-destructed after a while
- When two enemies touch / get in contact, they merge to become a single enemy
- Any enemy that can still move will try to move like galaxy or alien defender enemy ships -- shoot from up to down and try to chase player ship

## More on Shooting
- Shooting tiles can shoot with different types: machine gun, railgun, missle, etc.
- Shooting tites' shooting type and their damage are randomized when the enemy is generated
- When a bullet is causing damage, damage text is displayed on screen as float texts

## BOSS
- Bosses are powerful, formidable foes that's more carefully generated.
- They are generated as a "whole", with some algorithm that generates its shape, and with shooting titles and shooting patterns chosen in a way to produce "bullet hell"
- Boss has areas that's its "core", and unless the boss core got damaged, other pieces of boss body can be damaged, shot down, attach to player just like other enemies.

## Game Presentation
- The game uses seemingly naive "LCD" battle field that looks like tetris game, but with a much larger field
- Player, enemy all move in the LCD grid
- Several colors are used to help show info to the player:
    - tiles are green to purple, with green indicating "low HP" and purple means "very high HP"
    - player core has an easy to see color, maybe blue or yellow
    - boss cores have an easy to distinct color
    - shooting tiles have a thin "boundary" or red color to help player see
