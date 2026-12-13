// What a visitor chose at the gate (language, sound). Kept in cookies, not in the browser's storage, so the server
// can draw the first screen the way they left it: no flash of the other language.
import { isLang, langFromHeader, type Lang } from "./i18n";

export const LANG_COOKIE = "wrapped-lang";
export const SOUND_COOKIE = "wrapped-sound";

/** `?lang=` on the link wins (a shared link opens in the sharer's language), then the last choice, then the browser's language. */
export function pickLang(query: unknown, cookie: string | undefined, acceptLanguage: string | null): Lang {
  if (isLang(query)) return query;
  if (isLang(cookie)) return cookie;
  return langFromHeader(acceptLanguage);
}

/** Call in the browser. A year, the whole site. */
export function savePref(name: string, value: string) {
  try {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // cookies switched off: the choice lasts for this visit
  }
}
