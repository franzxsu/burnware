// PC: a small window with the map that stays on top of the game. Chrome and Edge can do it.
export const canFloat = 'documentPictureInPicture' in window;
/** Moves `node` into a floating window. onback runs when it comes home again. Gives the window, or null. */
export async function float(node, onback) {
  if (!canFloat) return null; const home = document.createComment('map'), w = await window.documentPictureInPicture.requestWindow({ width: 360, height: 430 });
  w.document.documentElement.lang = 'en'; w.document.title = document.title; w.document.body.className = 'floating';
  const style = w.document.createElement('style'); // the rules themselves: a link would load late, or not at all
  style.textContent = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText.replace(/url\("?(?!data:|https?:|\/)([^")]+)"?\)/g, (_, u) => `url("${new URL(u, s.href ?? location.href)}")`)); } catch { return []; } }).join('\n'); w.document.head.append(style);
  node.before(home); w.document.body.append(node); w.addEventListener('pagehide', () => { home.replaceWith(node); onback(); }, { once: true }); return w;
}
