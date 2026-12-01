/** Keep browser chrome in sync whichever preference changes first. The native
 * shell observes root attributes/background independently through its bridge. */
export function syncAppearanceChrome() {
  const root = document.documentElement;
  const seasonal = getComputedStyle(root).getPropertyValue('--shell-theme-color').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', seasonal || (root.dataset.colorScheme === 'dark' ? '#2a1a10' : '#365e73'));
}
