/**
 * Lightweight tactile feedback for Android Chrome PWA.
 * Silently no-ops on desktop / unsupported browsers.
 */
export const haptics = {
  tick: () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(8)
    }
  },
  tap: () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(14)
    }
  },
  pop: () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([12, 28, 18])
    }
  },
}
