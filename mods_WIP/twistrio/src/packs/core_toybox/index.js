import dontWake from './games/dont_wake.js';
import crackIt from './games/crack_it.js';

export const coreToyboxPack = {
  id: 'core_toybox',
  title: 'Core Toybox',
  subtitle: 'Split-Pin Essentials',
  badge: 'FREE',
  free: true,
  accent: '#d95341',
  games: [dontWake, crackIt],
};
