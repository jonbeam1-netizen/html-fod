// Join codes and every sentence the player can get to read about the connection.
// Codes have no vowels (so no words, rude or not) and none of L, Q, V, which are easily mixed up with others.
export const CODE_LETTERS = 'BCDFGHJKMNPRSTWXYZ', CODE_LEN = 4;
const RUDE = /F[CK]K|FKN|KKK|SHT|C[NM]T|DCK|DKH|PSS|NGG|NGR|TWT|F[GJ][GT]|BTCH|BSTD|WTF|STF|JZZ|KMS|KYS|SS|NZ|HH|XXX|PRN|RPD|RPST/;
export function makeCode() {
  for (;;) {
    const r = crypto.getRandomValues(new Uint32Array(CODE_LEN)); let c = ''; for (const n of r) c += CODE_LETTERS[n % CODE_LETTERS.length];
    if (!RUDE.test(c)) return c;
  }
}
/** What somebody typed -> a clean code, or '' when it can not be one. */
export function cleanCode(t) { const c = String(t == null ? '' : t).toUpperCase().replace(/[^A-Z]/g, ''); return c.length === CODE_LEN && [...c].every((l) => CODE_LETTERS.includes(l)) ? c : ''; }

export const WORDS = {
  badCode: 'That is not a join code. It is 4 letters, like BRTK. Check it with your friend.',
  offline: 'You are not online. Check your internet and try again.',
  service: 'The join-code service does not answer. Check your internet, or try again in a minute.',
  notFound: 'No game with that code. Check the letters, and that your friend still has the game open.',
  full: 'That game is full: 4 players is the most.',
  held: 'That game is full for now: a place is kept for a friend who dropped out. Try again in a few minutes.',
  version: 'You and the host have different versions of the game. Both reload the page, then try again.',
  blocked: 'Found the game, but this network will not let you connect. Try other Wi-Fi or mobile data, on either side.',
  browser: 'This browser can not play online. Try Chrome, Edge, Firefox or Safari.',
  files: 'A game file did not load. Reload the page and try again.',
  noCode: 'Could not get a join code. Try again in a minute.',
  hostLeft: 'The host has left the game.',
  noReturn: 'The connection to the host is gone and did not come back.',
  replaced: 'This game was opened in another tab, so it stopped here.',
  left: 'Stopped.',
};
/** An error with a short reason (.code) and words for the player (.message). */
export function netError(code, extra) { const e = new Error(WORDS[code] || code); e.code = code; return Object.assign(e, extra); }
