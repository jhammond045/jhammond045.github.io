// Burnt-in text of the surveillance recorder, drawn with a small bitmap font into a low-resolution texture.
import * as T from '../lib/three.module.js';
const F = { // 5 x 7 dots per character, one hex pair per row
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  A: '0E11111F111111', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', L: '1010101010101F', M: '111B1515111111', P: '1E11111E101010', R: '1E11111E141211', T: '1F040404040404', N: '11191513111111', O: '0E11111111110E', W: '1111111515150A', ':': '00040400040400', '/': '00010204081000', '.': '00000000000C0C', ' ': '00000000000000' };
const W = 480, H = 270, D = 2; let tex, cx, was = '';
export function osd(t) { // t = seconds in the recording; the wall clock of the camera runs with it
  if (!tex) { const c = document.createElement('canvas'); c.width = W; c.height = H; cx = c.getContext('2d'); tex = new T.CanvasTexture(c); tex.magFilter = T.NearestFilter; tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; }
  const s = 21 * 60 + 8 + Math.floor(t - 147), two = n => String(n).padStart(2, '0'), L = [['CAM 07  TREE', 26, 44], [`06/11/2287  19:${two(Math.floor(s / 60))}:${two(s % 60)}`, 26, 212], ['REC', 410, 44, Math.floor(t * 1.5) % 2]], k = JSON.stringify(L);
  if (k !== was) { was = k; cx.clearRect(0, 0, W, H); for (const [str, x0, y0, off] of L) { [...str].forEach((ch, i) => { const g = F[ch] || F[' ']; for (let r = 0; r < 7; r++) { const b = parseInt(g.substr(r * 2, 2), 16); for (let c = 0; c < 5; c++) if (b >> 4 - c & 1) { const x = x0 + (i * 6 + c) * D, y = y0 + r * D; cx.fillStyle = 'rgba(0,0,0,.55)'; cx.fillRect(x + 1, y + 1, D, D); cx.fillStyle = '#fff'; cx.fillRect(x, y, D, D); } } }); if (str === 'REC' && !off) { cx.beginPath(); cx.arc(x0 - 12, y0 + 7, 5, 0, 7); cx.fill(); } } tex.needsUpdate = true; }
  return tex; }
