import i18n from '@/shared/config/i18n';
import { saveGeneratedFile } from '@/shared/utils/saveGeneratedFile';
import type { TBetaReport } from './types';

const WIDTH = 1240;
const HEIGHT = 1754;
const MARGIN = 72;
const CONTENT_WIDTH = WIDTH - MARGIN * 2;
const PAGE_BOTTOM = HEIGHT - MARGIN - 54;
const ACCENT = '#80f4d6';
const TEXT = '#f7f6ff';
const MUTED = '#c7c5e4';
const PINK = '#ff9fbc';
const CARD = '#1e2147';
const CARD_ALT = '#191c3f';
const CARD_BORDER = '#323667';
const FONT_FAMILY = 'Arial, "Segoe UI", "DejaVu Sans", sans-serif';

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
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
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
  let pageNo = 0;
  let cursorY = MARGIN;

  const setFont = (size: number, weight: 400 | 600 | 700 | 800 = 400) => {
    ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
  };

  const wrapLines = (value: string, maxWidth: number): string[] => {
    const normalized = String(value || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return [];
    const words = normalized.split(' ').filter(Boolean);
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
    return lines;
  };

  const layoutLines = (
    value: string,
    maxWidth: number,
    size: number,
    weight: 400 | 600 | 700 | 800 = 400,
  ): string[] => {
    setFont(size, weight);
    return wrapLines(value, maxWidth);
  };

  const drawLine = (
    value: string,
    x: number,
    top: number,
    size: number,
    color: string,
    weight: 400 | 600 | 700 | 800 = 400,
    align: CanvasTextAlign = 'left',
  ) => {
    setFont(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, top + size);
    ctx.textAlign = 'left';
  };

  const drawLines = (
    lines: string[],
    x: number,
    top: number,
    size: number,
    color: string,
    lineHeight: number,
    weight: 400 | 600 | 700 | 800 = 400,
  ): number => {
    let currentTop = top;
    setFont(size, weight);
    ctx.fillStyle = color;
    for (const line of lines) {
      setFont(size, weight);
      ctx.fillStyle = color;
      ctx.fillText(line, x, currentTop + size);
      currentTop += lineHeight;
    }
    return currentTop;
  };

  const drawFooter = () => {
    ctx.strokeStyle = 'rgba(199,197,228,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN, HEIGHT - 58);
    ctx.lineTo(WIDTH - MARGIN, HEIGHT - 58);
    ctx.stroke();
    drawLine('QuizLand', MARGIN, HEIGHT - 44, 18, ACCENT, 800);
    drawLine(
      i18n.t('beta.result.eyebrow'),
      MARGIN + 112,
      HEIGHT - 44,
      17,
      MUTED,
      400,
    );
    drawLine(String(pageNo), WIDTH - MARGIN, HEIGHT - 44, 17, MUTED, 600, 'right');
  };

  const finalizePage = () => {
    drawFooter();
    pages.push(jpegBytes(canvas.toDataURL('image/jpeg', 0.92)));
  };

  const startPage = () => {
    if (pageNo > 0) finalizePage();
    pageNo++;
    const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, '#222552');
    gradient.addColorStop(0.55, '#181a3a');
    gradient.addColorStop(1, '#101426');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const glow = ctx.createRadialGradient(WIDTH - 120, 80, 10, WIDTH - 120, 80, 430);
    glow.addColorStop(0, 'rgba(128,244,214,0.14)');
    glow.addColorStop(1, 'rgba(128,244,214,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, 560);
    cursorY = MARGIN;
  };

  const remainingHeight = () => PAGE_BOTTOM - cursorY;

  const ensureSpace = (height: number) => {
    if (height > remainingHeight()) startPage();
  };

  const drawCard = (
    height: number,
    drawContent: (contentX: number, contentWidth: number, top: number) => void,
    options: { accent?: string; fill?: string; inset?: number } = {},
  ) => {
    ensureSpace(height);
    const top = cursorY;
    const inset = options.inset ?? 44;
    ctx.fillStyle = options.fill || CARD;
    roundRectPath(ctx, MARGIN, top, CONTENT_WIDTH, height, 26);
    ctx.fill();
    ctx.strokeStyle = CARD_BORDER;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (options.accent) {
      ctx.fillStyle = options.accent;
      roundRectPath(ctx, MARGIN + 17, top + 24, 6, height - 48, 3);
      ctx.fill();
    }
    const contentX = MARGIN + inset + (options.accent ? 18 : 0);
    const contentWidth = CONTENT_WIDTH - inset * 2 - (options.accent ? 18 : 0);
    drawContent(contentX, contentWidth, top);
    cursorY = top + height + 24;
  };

  const drawCardTitle = (
    title: string,
    contentX: number,
    contentWidth: number,
    top: number,
    size = 27,
  ) => {
    drawLine(title, contentX, top, size, ACCENT, 800);
    const ruleY = top + size + 16;
    ctx.strokeStyle = 'rgba(128,244,214,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(contentX, ruleY);
    ctx.lineTo(contentX + contentWidth, ruleY);
    ctx.stroke();
    return ruleY + 18;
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

  // ---------- Page 1: summary ----------
  startPage();

  // Brand badge + eyebrow
  ctx.fillStyle = ACCENT;
  roundRectPath(ctx, MARGIN, cursorY + 2, 16, 16, 5);
  ctx.fill();
  drawLine('QUIZLAND', MARGIN + 28, cursorY - 1, 18, ACCENT, 800);
  drawLine(
    i18n.t('beta.result.eyebrow').toUpperCase(),
    WIDTH - MARGIN,
    cursorY - 1,
    17,
    MUTED,
    700,
    'right',
  );
  cursorY += 38;

  const titleLines = layoutLines(report.title, CONTENT_WIDTH, 46, 800);
  for (const line of titleLines) {
    drawLine(line, MARGIN, cursorY, 46, TEXT, 800);
    cursorY += 56;
  }
  cursorY += 4;

  if (nickname?.trim()) {
    drawLine(
      i18n.t('beta.result.participant', { name: nickname.trim() }),
      MARGIN,
      cursorY,
      24,
      ACCENT,
      700,
    );
    cursorY += 34;
  }

  const metaText = `${i18n.t('beta.result.date', { date: formatDate(report.completedAt) })}  ·  ${i18n.t('beta.result.version', { version: report.version })}  ·  ${i18n.t('beta.result.reportId', { id: report.id })}`;
  const metaLines = layoutLines(metaText, CONTENT_WIDTH, 18, 400);
  cursorY = drawLines(metaLines, MARGIN, cursorY, 18, MUTED, 26, 400);
  cursorY += 22;

  // Score card
  const descSize = 21;
  const descLineHeight = 31;
  const descLines = layoutLines(report.description || '', 880, descSize, 400);
  const scoreCardHeight =
    34 + 82 + 14 + 34 + (descLines.length ? 16 + descLines.length * descLineHeight : 0) + 30;
  drawCard(
    scoreCardHeight,
    (contentX, contentWidth, top) => {
      let cy = top + 32;
      drawLine(
        i18n.t('beta.result.score', {
          score: report.score,
          max: report.maxScore,
        }),
        contentX,
        cy,
        68,
        TEXT,
        800,
      );
      cy += 86;
      drawLine(
        `${i18n.t('beta.result.percent', { percent: report.percentage })}  ·  ${i18n.t('beta.result.timeSpent', { time: formatTime(report.timeSpentSeconds) })}`,
        contentX,
        cy,
        25,
        ACCENT,
        700,
      );
      cy += 40;
      if (descLines.length) {
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(contentX, cy, contentWidth, 2);
        cy += 16;
        drawLines(descLines, contentX, cy, descSize, MUTED, descLineHeight, 400);
      }
    },
    { accent: ACCENT },
  );

  // Categories card
  const categoryRows = report.categories || [];
  const categoriesHeight = 34 + 27 + 28 + Math.max(1, categoryRows.length) * 46 + 26;
  drawCard(categoriesHeight, (contentX, contentWidth, top) => {
    let cy = drawCardTitle(
      i18n.t('beta.result.categories'),
      contentX,
      contentWidth,
      top + 30,
      25,
    );
    if (!categoryRows.length) {
      drawLine('—', contentX, cy, 22, MUTED, 400);
      return;
    }
    const barOffset = 270;
    const barWidth = Math.max(100, contentWidth - barOffset - 80);
    for (const category of categoryRows) {
      const label = i18n.t(`beta.category.${category.key}`, {
        defaultValue: category.key,
      });
      drawLine(label, contentX, cy + 5, 22, TEXT, 600);
      const barX = contentX + barOffset;
      const barY = cy + 12;
      ctx.fillStyle = '#34386a';
      roundRectPath(ctx, barX, barY, barWidth, 16, 8);
      ctx.fill();
      const ratio = category.total > 0 ? category.correct / category.total : 0;
      ctx.fillStyle = ACCENT;
      roundRectPath(ctx, barX, barY, Math.max(10, barWidth * ratio), 16, 8);
      ctx.fill();
      drawLine(
        `${category.correct}/${category.total}`,
        contentX + contentWidth,
        cy + 5,
        22,
        TEXT,
        700,
        'right',
      );
      cy += 46;
    }
  });

  // Interpretation + recommendations card
  if (report.interpretation) {
    const interpSize = 23;
    const interpLH = 34;
    const interpLines = layoutLines(
      report.interpretation.text || '',
      CONTENT_WIDTH - 130,
      interpSize,
      400,
    );
    const recSize = 21;
    const recLH = 31;
    const recLines = report.interpretation.recommendations.map((rec) => ({
      text: rec,
      lines: layoutLines(`•  ${rec}`, CONTENT_WIDTH - 130, recSize, 400),
    }));
    const interpTitleLines = layoutLines(
      report.interpretation.title || '',
      CONTENT_WIDTH - 130,
      31,
      800,
    );
    const height =
      30 +
      25 +
      28 +
      interpTitleLines.length * 39 +
      8 +
      interpLines.length * interpLH +
      (recLines.length ? 20 + 26 + 16 + recLines.reduce((sum, item) => sum + item.lines.length * recLH, 0) : 0) +
      30;

    if (height <= PAGE_BOTTOM - MARGIN) {
      drawCard(height, (contentX, contentWidth, top) => {
        let cy = drawCardTitle(
          i18n.t('beta.result.interpretation'),
          contentX,
          contentWidth,
          top + 30,
          25,
        );
        cy = drawLines(interpTitleLines, contentX, cy, 31, TEXT, 39, 800);
        cy += 8;
        cy = drawLines(interpLines, contentX, cy, interpSize, TEXT, interpLH, 400);
        if (recLines.length) {
          cy += 18;
          drawLine(
            i18n.t('beta.result.recommendations'),
            contentX,
            cy,
            23,
            ACCENT,
            700,
          );
          cy += 40;
          for (const rec of recLines) {
            cy = drawLines(rec.lines, contentX, cy, recSize, TEXT, recLH, 400);
            cy += 2;
          }
        }
      });
    } else {
      // Large interpretation: text card + recommendations card on separate pages if needed.
      drawCard(
        30 + 25 + 28 + interpTitleLines.length * 39 + 8 + interpLines.length * interpLH + 30,
        (contentX, contentWidth, top) => {
          let cy = drawCardTitle(
            i18n.t('beta.result.interpretation'),
            contentX,
            contentWidth,
            top + 30,
            25,
          );
          cy = drawLines(interpTitleLines, contentX, cy, 31, TEXT, 39, 800);
          cy += 8;
          drawLines(interpLines, contentX, cy, interpSize, TEXT, interpLH, 400);
        },
      );
      if (recLines.length) {
        const recHeight =
          30 + 25 + 28 + 16 + recLines.reduce((sum, item) => sum + item.lines.length * recLH, 0) + 30;
        drawCard(recHeight, (contentX, contentWidth, top) => {
          const cy = drawCardTitle(
            i18n.t('beta.result.recommendations'),
            contentX,
            contentWidth,
            top + 30,
            25,
          );
          let ry = cy + 6;
          for (const rec of recLines) {
            ry = drawLines(rec.lines, contentX, ry, recSize, TEXT, recLH, 400);
            ry += 2;
          }
        });
      }
    }
  }

  // Disclaimer card
  const disclaimerLines = layoutLines(report.disclaimer || '', CONTENT_WIDTH - 88, 18, 400);
  const disclaimerHeight = 26 + disclaimerLines.length * 26 + 24;
  drawCard(
    disclaimerHeight,
    (contentX, _contentWidth, top) => {
      const cy = top + 24;
      drawLines(disclaimerLines, contentX, cy, 18, MUTED, 26, 400);
    },
    { fill: CARD_ALT, inset: 30 },
  );

  // ---------- Review pages ----------
  startPage();
  const reviewTitleLines = layoutLines(
    i18n.t('beta.result.review'),
    CONTENT_WIDTH,
    38,
    800,
  );
  for (const line of reviewTitleLines) {
    drawLine(line, MARGIN, cursorY, 38, TEXT, 800);
    cursorY += 46;
  }
  const noteLines = layoutLines(
    i18n.t('beta.result.reviewNote'),
    CONTENT_WIDTH,
    19,
    400,
  );
  cursorY = drawLines(noteLines, MARGIN, cursorY, 19, MUTED, 27, 400);
  cursorY += 20;

  const contentInset = 42;
  const cardContentWidth = CONTENT_WIDTH - contentInset * 2 - 18;

  for (const question of report.questions) {
    const categoryLabel = i18n.t(`beta.category.${question.category}`, {
      defaultValue: question.category,
    });
    const promptLines = layoutLines(question.prompt, cardContentWidth, 25, 700);
    const explanationLines = layoutLines(
      question.explanation || '',
      cardContentWidth,
      21,
      400,
    );
    const letterOf = (id: string | null) => {
      if (!id) return i18n.t('beta.result.noAnswer');
      return i18n.t('beta.result.option', { letter: id });
    };
    const statusText = question.isCorrect
      ? i18n.t('beta.result.correct')
      : i18n.t('beta.result.wrong');
    const answerLines = layoutLines(
      `${i18n.t('beta.result.yourAnswer')}: ${letterOf(question.selectedOptionId)}  ·  ${i18n.t('beta.result.correctAnswer')}: ${letterOf(question.correctOptionId)}  ·  ${statusText}`,
      cardContentWidth,
      19,
      600,
    );

    let image: HTMLImageElement | null = null;
    let imageW = 0;
    let imageH = 0;
    if (question.image) {
      image = await loadImage(question.image);
      if (image) {
        const iw = image.naturalWidth || image.width || 1;
        const ih = image.naturalHeight || image.height || 1;
        const maxW = Math.min(300, cardContentWidth);
        const maxH = 170;
        const scale = Math.min(maxW / iw, maxH / ih);
        imageW = Math.round(iw * scale);
        imageH = Math.round(ih * scale);
      }
    }

    let cardHeight = 28 + 26 + 10 + promptLines.length * 34;
    if (image) {
      cardHeight += 10 + imageH + 16;
    }
    cardHeight += answerLines.length * 28 + 10 + explanationLines.length * 31 + 26;
    const maxCardHeight = PAGE_BOTTOM - MARGIN - 10;
    if (cardHeight > maxCardHeight) {
      // Extremely long card: allow it to start on a fresh page; content sizes are bounded.
      ensureSpace(maxCardHeight);
    } else {
      ensureSpace(cardHeight);
    }

    drawCard(
      cardHeight,
      (contentX, _contentWidth, top) => {
        let cy = top + 26;
        drawLine(
          `#${question.order}  ·  ${categoryLabel}`,
          contentX,
          cy,
          20,
          ACCENT,
          700,
        );
        cy += 34;
        cy = drawLines(promptLines, contentX, cy, 25, TEXT, 34, 700);
        if (image) {
          cy += 8;
          ctx.fillStyle = '#f7f5ff';
          roundRectPath(ctx, contentX - 8, cy - 8, imageW + 16, imageH + 16, 16);
          ctx.fill();
          ctx.drawImage(image as HTMLImageElement, contentX, cy, imageW, imageH);
          cy += imageH + 20;
        }
        cy = drawLines(
          answerLines,
          contentX,
          cy,
          19,
          question.isCorrect ? ACCENT : PINK,
          28,
          600,
        );
        cy += 10;
        drawLines(explanationLines, contentX, cy, 21, TEXT, 31, 400);
      },
      { accent: question.isCorrect ? ACCENT : PINK },
    );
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
): Promise<'telegram' | 'downloaded'> {
  const file = await buildBetaReportPdf(report, nickname);
  return saveGeneratedFile(file);
}
