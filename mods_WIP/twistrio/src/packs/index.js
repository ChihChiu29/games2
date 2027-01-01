import { coreToyboxPack } from './core_toybox/index.js';

// Locked DLC preview pack demonstrating the Google Play Billing pack shelf architecture
const dlcKitchenPreview = {
  id: 'dlc_kitchen',
  title: 'Kitchen Chaos',
  subtitle: '10 Culinary Twist Toys',
  badge: 'DLC · SOON',
  free: false,
  comingSoon: true,
  accent: '#2f7e79',
  games: [],
};

export const ALL_PACKS = [coreToyboxPack, dlcKitchenPreview];
