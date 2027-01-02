import dontWake from './games/dont_wake.js';
import crackIt from './games/crack_it.js';
import sliceCake from './games/slice_cake.js';
import snipYarn from './games/snip_yarn.js';
import squishBubble from './games/squish_bubble.js';
import boopSnoot from './games/boop_snoot.js';
import swatFly from './games/swat_fly.js';
import pourTea from './games/pour_tea.js';
import catchSun from './games/catch_sun.js';
import shakeOff from './games/shake_off.js';
import bossPancakeTower from './games/boss_pancake_tower.js';

export const coreToyboxPack = {
  id: 'core_toybox',
  chapterNumber: 1,
  chapterTitle: 'Drowsy Afternoon',
  storyId: 'chapter_1',
  title: 'Core Toybox',
  subtitle: 'Split-Pin Essentials',
  badge: 'FREE',
  free: true,
  accent: '#d95341',
  games: [
    dontWake,
    crackIt,
    sliceCake,
    snipYarn,
    squishBubble,
    boopSnoot,
    swatFly,
    pourTea,
    catchSun,
    shakeOff,
  ],
  boss: bossPancakeTower,
};
