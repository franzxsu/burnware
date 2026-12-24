// Cuts the piece around the small map out of a camera picture or a shared window.
const MOST = 108; // half width of the small map in the cut, in pixels. More detail than that doesn't help.
/** Which piece to cut: { sx, sy, size, w, k }. pose: middle x,y and S (from the finder), W x H: the whole picture, room: how much around it. */
export function piece(pose, W, H, room = 1.55) {
  const r = Math.sqrt(Math.abs(pose.S[0] * pose.S[3] - pose.S[1] * pose.S[2])), k = Math.max(1, r / MOST), size = Math.round(2 * r * room), w = Math.max(16, Math.round(size / k));
  return { sx: Math.round(pose.x - size / 2), sy: Math.round(pose.y - size / 2), size, w, k: size / w, W, H };
}
/** Draws that piece (source: video, canvas or VideoFrame) and gives the picture the finder wants. */
export function cut(pen, source, c, t) {
  // only the part that really exists may be drawn, some browsers draw nothing at all otherwise
  const x0 = Math.max(0, c.sx), y0 = Math.max(0, c.sy), x1 = Math.min(c.W, c.sx + c.size), y1 = Math.min(c.H, c.sy + c.size); pen.fillStyle = '#000'; pen.fillRect(0, 0, c.w, c.w); if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  pen.imageSmoothingQuality = 'high'; pen.drawImage(source, x0, y0, x1 - x0, y1 - y0, (x0 - c.sx) / c.k, (y0 - c.sy) / c.k, (x1 - x0) / c.k, (y1 - y0) / c.k);
  return { data: pen.getImageData(0, 0, c.w, c.w).data, w: c.w, h: c.w, ox: c.sx + (c.k - 1) / 2, oy: c.sy + (c.k - 1) / 2, k: c.k, t };
}
