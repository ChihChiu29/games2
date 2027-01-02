export function vibrateTick(strength = 'light') {
  if (typeof window !== 'undefined' && window.FlickDominationNative?.vibrateTick) {
    window.FlickDominationNative.vibrateTick(strength);
    return;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const ms = strength === 'heavy' ? 28 : strength === 'medium' ? 18 : 10;
    navigator.vibrate(ms);
  }
}
