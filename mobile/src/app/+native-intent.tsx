/**
 * Links that open the app pass through here before the router sees them.
 *
 * Google sign-in comes back as fiqigroup://auth#access_token=… (or
 * exp://…/--/auth in Expo Go). There is no "auth" screen: the sign-in screen
 * is already waiting for that link and finishes the sign-in itself, so the
 * router is told to stay where it is. If the app had been closed on the way
 * back, the sign-in is finished from the launch link and the app opens home.
 */
import * as Linking from 'expo-linking';

import { finishFromLink, isAuthReturn } from '@/lib/google';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (!isAuthReturn(path)) return path;
    if (!initial) return null;
    Linking.getInitialURL()
      .then((first) => (first && isAuthReturn(first) ? finishFromLink(first) : null))
      .catch(() => null);
    return '/';
  } catch {
    return path;
  }
}
