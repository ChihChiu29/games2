import type { BiomeDef, CardDef, ClassDef, EnemyDef, EventDef, RelicDef } from './types';

export interface ContentRegistry {
  classes: Record<string, ClassDef>;
  cards: Record<string, CardDef>;
  relics: Record<string, RelicDef>;
  enemies: Record<string, EnemyDef>;
  events: Record<string, EventDef>;
  biomes: BiomeDef[];
}
