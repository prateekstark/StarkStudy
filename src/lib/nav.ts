import type { Href, useRouter } from 'expo-router';

type Router = ReturnType<typeof useRouter>;

/**
 * Go back when there is history; otherwise replace with `fallback`.
 * Screens opened from a deep link, a web reload, or after their stack entry was
 * removed have nothing to pop, and a bare `router.back()` then throws the
 * "GO_BACK was not handled by any navigator" warning and leaves the user stuck.
 */
export function goBack(router: Router, fallback: Href = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
