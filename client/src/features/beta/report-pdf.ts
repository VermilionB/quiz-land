import i18n from '@/shared/config/i18n';
import type { TBetaReport } from './types';

const WIDTH = 1240;
const HEIGHT = 1754;
const MARGIN = 78;
const ACCENT = '#80f4d6';
const TEXT = '#f4f3ff';
const MUTED = '#b9b7d9';
const PANEL = '#202346';

function jpegBytes(dataUrl: string): Uint8Array {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function buildPdf(pages: Uint8Array[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let offset = 0;
  const push = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    offset += bytes.byteLength;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = offset;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageObjects = pages.map((_, index) => 3 + index * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(
    2,
    `<< /Type /Pages /Kids [${pageObjects.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  );

  pages.forEach((jpeg, index) => {
    const pageObj = 3 + index * 3;
    const imgObj = 4 + index * 3;
    const contentObj = 5 + index * 3;
    obj(
      pageObj,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>`,
    );
    offsets[imgObj] = offset;
    push(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${WIDTH} /Height ${HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    );
    push(jpeg);
    push('\nendstream\nendobj\n');
    const drawing = 'q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';
    obj(
      contentObj,
      `<< /Length ${encoder.encode(drawing).byteLength} >>\nstream\n${drawing}endstream`,
    );
  });

  const maxObj = 2 + pages.length * 3;
  const xref = offset;
  push(`xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= maxObj; n++) {
    push(`${String(offsets[n] || 0).padStart(10, '0')} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${maxObj + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export async function buildBetaReportPdf(
  report: TBetaReport,
  nickname?: string,
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  const pages: Uint8Array[] = [];
  let y = MARGIN;
  let pageNo = 0;

  const setFont = (size: number, weight: 400 | 600 | 700 | 800 = 400) => {
    ctx.font = `${weight} ${size}px Arial, "Segoe UI", "Noto Sans", sans-serif`;
  };

  const wrapLines = (value: string, maxWidth: number): string[] => {
    const words = value.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (let word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      while (ctx.measureText(word).width > maxWidth) {
        const chars = Array.from(word);
        let split = 1;
        while (
          split < chars.length &&
          ctx.measureText(chars.slice(0, split + 1).join('')).width <= maxWidth
        ) {
          split++;
        }
        lines.push(chars.slice(0, split).join(''));
        word = chars.slice(split).join('');
      }
      current = word;
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  };

  const drawFooter = () => {
    setFont(20, 600);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText(
      `QuizLand · ${i18n.t('beta.result.eyebrow')} · ${pageNo}`,
      MARGIN,
      HEIGHT - 42,
    );
  };

  const finalizePage = () => {
    drawFooter();
    pages.push(jpegBytes(canvas.toDataURL('image/jpeg', 0.92)));
  };

  const startPage = () => {
    if (pageNo > 0) finalizePage();
    pageNo++;
    const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, '#24265b');
    gradient.addColorStop(0.55, '#191a38');
    gradient.addColorStop(1, '#101525');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    y = MARGIN;
  };

  const ensureSpace = (height: number) => {
    if (y + height > HEIGHT - MARGIN - 46) startPage();
  };

  const drawText = (
    value: string,
    size: number,
    color = TEXT,
    weight: 400 | 600 | 700 | 800 = 400,
    x = MARGIN,
    align: CanvasTextAlign = 'left',
  ) => {
    setFont(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y + size);
    ctx.textAlign = 'left';
    y += size * 1.25;
  };

  const drawParagraph = (
    value: string,
    size = 27,
    color = TEXT,
    weight: 400 | 600 | 700 | 800 = 400,
    options: { lineHeight?: number; gapAfter?: number; maxWidth?: number } = {},
  ) => {
    if (!value) return;
    const lineHeight = options.lineHeight ?? Math.round(size * 1.42);
    const maxWidth = options.maxWidth ?? WIDTH - MARGIN * 2;
    setFont(size, weight);
    const lines = wrapLines(value, maxWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      setFont(size, weight);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(line, MARGIN, y + size);
      y += lineHeight;
    }
    y += options.gapAfter ?? 10;
  };

  const drawPanel = (height: number) => {
    ensureSpace(height);
    const top = y;
    ctx.fillStyle = PANEL;
    roundRectPath(ctx, MARGIN, top, WIDTH - MARGIN * 2, height, 28);
    ctx.fill();
    ctx.fillStyle = ACCENT;
    ctx.fillRect(MARGIN, top + 18, 8, height - 36);
    y = top + 30;
  };

  const drawImageFit = async (src: string, maxWidth: number, maxHeight: number) => {
    const image = await loadImage(src);
    if (!image) return;
    const w = image.naturalWidth || image.width || 1;
    const h = image.naturalHeight || image.height || 1;
    const scale = Math.min(maxWidth / w, maxHeight / h);
    const dw = Math.round(w * scale);
    const dh = Math.round(h * scale);
    ensureSpace(dh + 20);
    const x = MARGIN + (maxWidth - dw) / 2;
    ctx.fillStyle = '#f7f5ff';
    roundRectPath(ctx, x - 10, y - 8, dw + 20, dh + 16, 20);
    ctx.fill();
    ctx.drawImage(image, x, y, dw, dh);
    y += dh + 26;
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };
  const formatDate = (value: string | null) => {
    if (!value) return '—';
    try {
      return new Date(value).toLocaleString(i18n.language || 'ru');
    } catch {
      return value;
    }
  };

  startPage();
  drawText(
    i18n.t('beta.result.eyebrow').toUpperCase(),
    22,
    ACCENT,
    800,
  );
  drawText(report.title, 48, TEXT, 800);
  if (nickname?.trim()) {
    drawParagraph(
      i18n.t('beta.result.participant', { name: nickname.trim() }),
      24,
      ACCENT,
      600,
      { gapAfter: 4 },
    );
  }
  drawParagraph(
    `${i18n.t('beta.result.date', { date: formatDate(report.completedAt) })} · ${i18n.t('beta.result.version', { version: report.version })} · ${i18n.t('beta.result.reportId', { id: report.id })}`,
    20,
    MUTED,
    400,
    { gapAfter: 18 },
  );

  drawPanel(260);
  drawText(
    i18n.t('beta.result.score', { score: report.score, max: report.maxScore }),
    64,
    TEXT,
    800,
  );
  drawText(
    `${i18n.t('beta.result.percent', { percent: report.percentage })} · ${i18n.t('beta.result.timeSpent', { time: formatTime(report.timeSpentSeconds) })}`,
    26,
    ACCENT,
    600,
  );
  drawParagraph(report.description, 22, MUTED, 400, { gapAfter: 4 });
  y += 12;

  ensureSpace(120);
  drawText(i18n.t('beta.result.categories'), 30, ACCENT, 700);
  for (const category of report.categories) {
    ensureSpace(50);
    const label = i18n.t(`beta.category.${category.key}`, {
      defaultValue: category.key,
    });
    setFont(24, 600);
    ctx.fillStyle = TEXT;
    ctx.fillText(label, MARGIN, y + 24);
    ctx.fillStyle = '#34386a';
    roundRectPath(ctx, MARGIN + 300, y + 6, 560, 18, 9);
    ctx.fill();
    const ratio = category.total > 0 ? category.correct / category.total : 0;
    ctx.fillStyle = ACCENT;
    roundRectPath(
      ctx,
      MARGIN + 300,
      y + 6,
      Math.max(8, 560 * ratio),
      18,
      9,
    );
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'right';
    ctx.fillText(`${category.correct}/${category.total}`, WIDTH - MARGIN, y + 24);
    ctx.textAlign = 'left';
    y += 40;
  }
  y += 16;

  if (report.interpretation) {
    ensureSpace(130);
    drawText(i18n.t('beta.result.interpretation'), 32, ACCENT, 800);
    drawText(report.interpretation.title, 34, TEXT, 800);
    drawParagraph(report.interpretation.text, 25, TEXT, 400, { gapAfter: 12 });
    if (report.interpretation.recommendations.length) {
      drawText(i18n.t('beta.result.recommendations'), 26, ACCENT, 700);
      for (const rec of report.interpretation.recommendations) {
        drawParagraph(`• ${rec}`, 23, TEXT, 400, { gapAfter: 2 });
      }
    }
    y += 10;
  }

  drawParagraph(report.disclaimer, 20, MUTED, 400, { gapAfter: 10 });

  startPage();
  drawText(i18n.t('beta.result.review'), 40, TEXT, 800);
  drawParagraph(i18n.t('beta.result.reviewNote'), 21, MUTED, 400, {
    gapAfter: 16,
  });

  for (const question of report.questions) {
    ensureSpace(260);
    const categoryLabel = i18n.t(`beta.category.${question.category}`, {
      defaultValue: question.category,
    });
    drawText(
      `#${question.order} · ${categoryLabel}`,
      22,
      ACCENT,
      700,
    );
    drawParagraph(question.prompt, 27, TEXT, 700, { gapAfter: 6 });
    if (question.image) {
      await drawImageFit(question.image, 340, 250);
    }
    const letterOf = (id: string | null) => {
      if (!id) return i18n.t('beta.result.noAnswer');
      return i18n.t('beta.result.option', { letter: id });
    };
    const status = question.isCorrect
      ? i18n.t('beta.result.correct')
      : i18n.t('beta.result.wrong');
    drawParagraph(
      `${i18n.t('beta.result.yourAnswer')}: ${letterOf(question.selectedOptionId)} · ${i18n.t('beta.result.correctAnswer')}: ${letterOf(question.correctOptionId)} · ${status}`,
      22,
      question.isCorrect ? ACCENT : '#ff9fbc',
      600,
      { gapAfter: 4 },
    );
    drawParagraph(question.explanation, 22, TEXT, 400, { gapAfter: 22 });
    ensureSpace(2);
    ctx.fillStyle = 'rgba(216,214,255,.18)';
    ctx.fillRect(MARGIN, y, WIDTH - MARGIN * 2, 2);
    y += 24;
  }

  if (pageNo === 0) startPage();
  finalizePage();
  return new File([buildPdf(pages)], `quizland-beta-report-${report.id.slice(0, 8)}.pdf`, {
    type: 'application/pdf',
  });
}

export async function publishBetaReportPdf(
  report: TBetaReport,
  nickname?: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = await buildBetaReportPdf(report, nickname);
  const shareData = { files: [file], title: 'QuizLand' };
  try {
    if (navigator.share && navigator.canShare?.(shareData)) {
      await navigator.share(shareData);
      return 'shared';
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}
