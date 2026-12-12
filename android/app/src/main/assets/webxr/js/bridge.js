// [Owner: Alex] The only file that talks to Android (window.SonaNative, see SonaNativeBridge.kt).
// In a plain browser (laptop, Quest) it falls back to the same JSON seeds over HTTP.
const native = window.SonaNative;
const params = new URLSearchParams(location.search);

export const MEDIA_BASE = '../media/';

/** Returns {concert, settings}. */
export async function loadSession() {
  if (native) return JSON.parse(native.getSession());
  const [concerts, users] = await Promise.all(
    ['concerts', 'users'].map((name) => fetch(`../data/${name}.json`).then((r) => r.json())),
  );
  const id = params.get('concert');
  return {
    concert: id ? concerts.find((c) => c.id === id) : concerts[0],
    settings: (users.find((u) => u.signedIn) ?? users[0]).settings,
  };
}

/** Writes to hype_moments.json. Returns the id, or '' when Android rejected the moment. */
export function saveHype(moment) {
  if (native) return native.saveHype(JSON.stringify(moment));
  console.info('HYPE (browser preview, not stored)', moment);
  return `preview_${Date.now()}`;
}

export function vibrate(ms) {
  if (native) native.vibrate(ms);
  else navigator.vibrate?.(ms);
}

/** Both return false outside the app. */
export function openAftermovie() {
  native?.openAftermovie();
  return Boolean(native);
}

export function closePlayer() {
  native?.close();
  return Boolean(native);
}
