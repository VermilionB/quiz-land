import i18n from '@/shared/config/i18n';

export type ResultCard = {
  quizTitle: string;
  resultTitle: string;
  stat: string;
  summary: string;
  note: string;
  accent: 'mint' | 'rose' | 'gold' | 'periwinkle';
  guestName?: string;
};
export type ExportFormat = 'png' | 'pdf';

const WIDTH = 1080;
const HEIGHT = 1350;
const palette = {
  mint: '#80f4d6', rose: '#ff9fbc', gold: '#ffdc87', periwinkle: '#bcb4ff',
};

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color = '#fff', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, value: string, width: number, max: number) {
  const words = [...value.replace(/\s+/gu, ' ').trim()].slice(0, 400).join('').split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (let word of words) {
    const pair = current ? current + ' ' + word : word;
    if (ctx.measureText(pair).width <= width) { current = pair; continue; }
    if (current) { lines.push(current); current = ''; }
    while (ctx.measureText(word).width > width) {
      const chars = Array.from(word);
      let split = 1;
      while (split + 1 < chars.length && ctx.measureText(chars.slice(0, split + 1).join('')).width <= width) split++;
      lines.push(chars.slice(0, split).join(''));
      word = chars.slice(split).join('');
    }
    current = word;
  }
  if (current) lines.push(current);
  if (lines.length > max) {
    lines.length = max;
    let last = Array.from(lines[max - 1]);
    while (last.length && ctx.measureText(last.join('') + '…').width > width) last.pop();
    lines[max - 1] = last.join('').trimEnd() + '…';
  }
  return lines;
}

function block(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, size: number, height: number, max: number, color: string, weight = 700) {
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  const lines = wrap(ctx, value, width, max);
  lines.forEach((line, i) => text(ctx, line, x, y + i * height, size, color, weight));
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  // Arc commands rather than roundRect keep the card usable in older WebViews.
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

export function drawResultCard(model: ResultCard, canvas = document.createElement('canvas')) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  const accent = palette[model.accent];
  const background = ctx.createLinearGradient(120, 0, 950, 1350);
  background.addColorStop(0, '#24265b');
  background.addColorStop(.52, '#191a38');
  background.addColorStop(1, '#101525');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.translate(865, 267);
  ctx.rotate(-.38);
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = 'rgba(213,208,255,' + (.19 - i * .027) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, 105 + i * 36, 43 + i * 18, .93, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  panel(ctx, 72, 69, 61, 61, 16, accent);
  ctx.fillStyle = '#171734';
  ctx.beginPath();
  ctx.moveTo(103, 80); ctx.lineTo(108, 94); ctx.lineTo(121, 100); ctx.lineTo(108, 105);
  ctx.lineTo(103, 119); ctx.lineTo(97, 105); ctx.lineTo(84, 100); ctx.lineTo(97, 94); ctx.closePath(); ctx.fill();
  text(ctx, 'QUIZLAND', 153, 112, 30, '#fff', 800);
  text(ctx, i18n.t('quizUi.myResult'), 73, 217, 25, accent, 800);
  block(ctx, model.quizTitle, 70, 295, 800, 56, 66, 2, '#ffffff', 800);

  panel(ctx, 70, 441, 940, 635, 40, '#202346');
  panel(ctx, 70, 491, 8, 534, 4, accent);
  panel(ctx, 112, 489, 84, 84, 42, accent);
  ctx.fillStyle = '#23244d';
  ctx.beginPath(); ctx.arc(154, 519, 13, 0, 2 * Math.PI); ctx.fill();
  ctx.beginPath(); ctx.ellipse(154, 548, 22, 13, 0, Math.PI, 2 * Math.PI); ctx.fill();
  text(ctx, model.guestName || i18n.t('quizUi.cardGuest'), 219, 524, 30, '#ffffff', 700);
  text(ctx, i18n.t('quizUi.cardAvatar'), 219, 555, 21, '#c6c8e9', 400);
  block(ctx, model.resultTitle, 110, 653, 832, 62, 71, 2, '#ffffff', 800);
  block(ctx, model.stat, 113, 809, 820, 38, 46, 2, accent, 700);
  block(ctx, model.summary, 113, 929, 820, 27, 37, 3, '#e6e7fb', 400);

  ctx.fillStyle = 'rgba(216,214,255,.25)';
  ctx.fillRect(72, 1160, 936, 2);
  block(ctx, model.note, 73, 1221, 930, 24, 36, 2, '#cfcee8', 500);
  text(ctx, i18n.t('quizUi.cardFooter'), 72, 1310, 20, accent, 800);
  return canvas;
}

const dataBytes = (data: string) => Uint8Array.from(atob(data.split(',')[1]), ch => ch.charCodeAt(0));

// PDF 1.4 with a single 1080×1350 JPEG. All text is already rendered on the
// card, so Cyrillic is visible independently of the recipient's PDF fonts.
export function cardPdf(jpeg: Uint8Array<ArrayBuffer>) {
  const chunks: Array<Uint8Array<ArrayBuffer>> = [];
  const offsets: number[] = [0];
  const encoder = new TextEncoder();
  let offset = 0;
  const push = (data: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    offset += bytes.byteLength;
  };
  const obj = (n: number, body: string) => { offsets[n] = offset; push(n + ' 0 obj\n' + body + '\nendobj\n'); };
  push('%PDF-1.4\n');
  push(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Card 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = offset;
  push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width 1080 /Height 1350 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
  push(jpeg);
  push('\nendstream\nendobj\n');
  const drawing = 'q\n551 0 0 688.75 22 76.625 cm\n/Card Do\nQ\n';
  obj(5, '<< /Length ' + drawing.length + ' >>\nstream\n' + drawing + 'endstream');
  const xref = offset;
  push('xref\n0 6\n0000000000 65535 f \n');
  for (const entry of offsets.slice(1)) push(String(entry).padStart(10, '0') + ' 00000 n \n');
  push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(chunks, { type: 'application/pdf' });
}

export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent || '');
}

function createResultFile(model: ResultCard, format: ExportFormat): File {
  const canvas = drawResultCard(model);
  const blob = format === 'pdf'
    ? cardPdf(dataBytes(canvas.toDataURL('image/jpeg', .94)))
    : new Blob([dataBytes(canvas.toDataURL('image/png'))], { type: 'image/png' });
  return new File([blob], 'quizland-result.' + format, { type: blob.type });
}

function triggerFileDownload(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function downloadResultCard(model: ResultCard, format: ExportFormat) {
  triggerFileDownload(createResultFile(model, format));
}

export async function publishResultCard(model: ResultCard, format: ExportFormat, shareText?: string) {
  const file = createResultFile(model, format);
  const shareData = { files: [file], title: 'Quizland', ...(shareText ? { text: shareText } : {}) };
  if (isMobileDevice() && navigator.share && navigator.canShare?.(shareData)) {
    try {
      await navigator.share(shareData);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  triggerFileDownload(file);
}
