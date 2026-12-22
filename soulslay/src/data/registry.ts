import type { ContentRegistry } from '../engine/registry';
import { CARDS } from './cards';
import { CLASSES } from './classes';
import { BIOMES, ENEMIES } from './enemies';
import { EVENTS } from './events';
import { RELICS } from './relics';

export const CONTENT_REGISTRY: ContentRegistry = {
  classes: CLASSES,
  cards: CARDS,
  relics: RELICS,
  enemies: ENEMIES,
  events: EVENTS,
  biomes: BIOMES,
};
