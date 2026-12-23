import { PrismaClient, QuizAccessMode, QuizReportMode, QuizPublicationStatus, QuizDifficulty } from '@prisma/client';

const prisma = new PrismaClient();

const COLORS = ['#6C5CE7', '#00B894', '#FDCB6E', '#E17055', '#0984E3', '#D63031'];
const SYMBOLS = ['circle', 'square', 'triangle', 'diamond'];
const OPTION_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];

function shapeMarkup(shape, color) {
  const fill = `fill="${color}"`;
  if (shape === 'circle') return `<circle cx="0" cy="0" r="25" ${fill}/>`;
  if (shape === 'square') return `<rect x="-23" y="-23" width="46" height="46" rx="6" ${fill}/>`;
  if (shape === 'triangle') return `<polygon points="0,-28 27,22 -27,22" ${fill}/>`;
  if (shape === 'diamond') return `<polygon points="0,-29 27,0 0,29 -27,0" ${fill}/>`;
  if (shape === 'L') return `<path d="M-22 -22 H2 V4 H24 V22 H-22 Z" ${fill}/>`;
  if (shape === 'T') return `<path d="M-25 -22 H25 V-2 H4 V24 H-4 V-2 H-25 Z" ${fill}/>`;
  return `<circle cx="0" cy="0" r="25" ${fill}/>`;
}

function normRotation(shape, rotation) {
  const r = ((Number(rotation || 0) % 360) + 360) % 360;
  if (shape === 'circle') return 0;
  if (shape === 'square' || shape === 'diamond') return r % 90;
  if (shape === 'triangle') return r % 120;
  return r;
}

function normalizeConfig(config) {
  const shape = config.shape || 'circle';
  const count = Math.max(1, Math.min(3, Number(config.count || 1)));
  const mirrorH = shape === 'L' || shape === 'T' ? Boolean(config.mirrorH) : false;
  const mirrorV = shape === 'L' || shape === 'T' ? Boolean(config.mirrorV) : false;
  return {
    shape,
    color: config.color || COLORS[0],
    count,
    rotation: normRotation(shape, config.rotation || 0),
    mirrorH,
    mirrorV,
  };
}

function configKey(config) {
  const c = normalizeConfig(config);
  return [c.shape, c.color, c.count, c.rotation, c.mirrorH ? 1 : 0, c.mirrorV ? 1 : 0].join('|');
}

function figureMarkup(config, cx = 0, cy = 0, scale = 1) {
  const c = normalizeConfig(config);
  const copies = [];
  const n = c.count;
  for (let i = 0; i < n; i++) {
    const offset = n === 1 ? 0 : (i - (n - 1) / 2) * (n === 2 ? 24 : 19);
    const innerScale = n === 1 ? 1 : n === 2 ? 0.68 : 0.52;
    copies.push(
      `<g transform="translate(${offset} 0) scale(${innerScale})">${shapeMarkup(c.shape, c.color)}</g>`,
    );
  }
  const sx = c.mirrorH ? -1 : 1;
  const sy = c.mirrorV ? -1 : 1;
  return `<g transform="translate(${cx} ${cy}) rotate(${c.rotation}) scale(${scale * sx} ${scale * sy})">${copies.join('')}</g>`;
}

function svgUri(width, height, content, background = '#F7F5FF') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" rx="26" fill="${background}"/>${content}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function optionImage(config) {
  return svgUri(140, 140, figureMarkup(config, 70, 70, 1.35), '#FFFFFF');
}

function matrixImage(cells, missingIndex) {
  const cell = 126;
  const gap = 10;
  const margin = 20;
  const size = margin * 2 + cell * 3 + gap * 2;
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3);
    const c = i % 3;
    const x = margin + c * (cell + gap);
    const y = margin + r * (cell + gap);
    parts.push(
      `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="18" fill="#FFFFFF" stroke="#E4E0FA" stroke-width="2"/>`,
    );
    if (i === missingIndex) {
      parts.push(
        `<text x="${x + cell / 2}" y="${y + cell / 2 + 17}" text-anchor="middle" font-size="50" font-weight="800" fill="#6C5CE7" font-family="Arial, sans-serif">?</text>`,
      );
    } else {
      parts.push(figureMarkup(cells[i], x + cell / 2, y + cell / 2, 1.15));
    }
  }
  return svgUri(size, size, parts.join(''));
}

function sequenceImage(frames) {
  const w = 720;
  const h = 164;
  const frameW = 120;
  const gap = 16;
  const startX = (w - frameW * 5 - gap * 4) / 2;
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const x = startX + i * (frameW + gap);
    const y = 22;
    parts.push(
      `<rect x="${x}" y="${y}" width="${frameW}" height="${frameW}" rx="18" fill="#FFFFFF" stroke="#E4E0FA" stroke-width="2"/>`,
    );
    if (i === 4) {
      parts.push(
        `<text x="${x + frameW / 2}" y="${y + frameW / 2 + 16}" text-anchor="middle" font-size="48" font-weight="800" fill="#6C5CE7" font-family="Arial, sans-serif">?</text>`,
      );
    } else {
      parts.push(figureMarkup(frames[i], x + frameW / 2, y + frameW / 2, 1.1));
    }
  }
  return svgUri(w, h, parts.join(''));
}

function spatialImage(base, operation) {
  const w = 400;
  const h = 150;
  const parts = [
    `<rect x="22" y="25" width="110" height="110" rx="18" fill="#FFFFFF" stroke="#E4E0FA" stroke-width="2"/>`,
    figureMarkup(base, 77, 80, 1.2),
    `<path d="M160 80 H320" stroke="#6C5CE7" stroke-width="6" stroke-linecap="round"/>`,
    `<polygon points="320,66 345,80 320,94" fill="#6C5CE7"/>`,
    `<rect x="270" y="25" width="110" height="110" rx="18" fill="#FFFFFF" stroke="#E4E0FA" stroke-width="2"/>`,
    `<text x="325" y="96" text-anchor="middle" font-size="46" font-weight="800" fill="#6C5CE7" font-family="Arial, sans-serif">?</text>`,
    `<text x="200" y="34" text-anchor="middle" font-size="19" font-weight="700" fill="#6C5CE7" font-family="Arial, sans-serif">${operation.icon}</text>`,
  ];
  return svgUri(w, h, parts.join(''));
}

function applyOperation(base, op) {
  return normalizeConfig({
    ...base,
    rotation: ((base.rotation || 0) + (op.rot || 0)) % 360,
    mirrorH: Boolean(base.mirrorH) !== Boolean(op.mirrorH),
    mirrorV: Boolean(base.mirrorV) !== Boolean(op.mirrorV),
  });
}

function pickDistractors(correct, candidates) {
  const seen = new Set([configKey(correct)]);
  const result = [];
  for (const candidate of candidates) {
    const key = configKey(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalizeConfig(candidate));
    if (result.length === 5) break;
  }
  let attempt = 0;
  while (result.length < 5) {
    attempt++;
    const shape = SYMBOLS[attempt % SYMBOLS.length];
    const candidate = normalizeConfig({
      ...correct,
      shape,
      color: COLORS[(attempt + 1) % COLORS.length],
      rotation: attempt * 90,
    });
    const key = configKey(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(candidate);
  }
  return result;
}

function buildOptions(correct, distractorPool, taskIndex) {
  const distractors = pickDistractors(correct, distractorPool);
  const correctPosition = taskIndex % OPTION_IDS.length;
  const ordered = [...distractors];
  ordered.splice(correctPosition, 0, correct);
  return {
    options: ordered.map((config, i) => ({
      id: OPTION_IDS[i],
      text: {},
      image: optionImage(config),
    })),
    correctOptionId: OPTION_IDS[correctPosition],
  };
}

const PROMPTS = {
  matrix: {
    ru: 'Выберите недостающую фигуру',
    en: 'Choose the missing figure',
    vi: 'Chọn hình còn thiếu',
  },
  sequence: {
    ru: 'Какая фигура должна быть следующей?',
    en: 'Which figure comes next?',
    vi: 'Hình nào sẽ tiếp theo?',
  },
};

function explanation(textRu, textEn, textVi) {
  return { ru: textRu, en: textEn, vi: textVi };
}

function makeMatrixTask(index) {
  const difficulty = index < 3 ? 1 : index < 7 ? 2 : 3;
  const cells = new Array(9).fill(null);
  let correct;
  let distractorPool;
  let expl;

  if (index < 4) {
    const rotation = [0, 0, 0, 0];
    const shapeOrder = [SYMBOLS[index % 3], SYMBOLS[(index + 1) % 3], SYMBOLS[(index + 2) % 3]];
    const colorOrder = [COLORS[(index + 1) % 6], COLORS[(index + 3) % 6], COLORS[(index + 5) % 6]];
    for (let pos = 0; pos < 8; pos++) {
      const r = Math.floor(pos / 3);
      const c = pos % 3;
      cells[pos] = { shape: shapeOrder[(r + c) % 3], color: colorOrder[r], count: 1, rotation: rotation[r] };
    }
    correct = normalizeConfig({ shape: shapeOrder[(2 + 2) % 3], color: colorOrder[2], count: 1 });
    distractorPool = [];
    for (const shape of ['circle', 'square', 'triangle', 'diamond']) {
      for (const color of colorOrder) {
        distractorPool.push({ shape, color, count: 1 });
      }
    }
    expl = explanation(
      'В каждой строке и каждом столбце встречаются три разные фигуры, а цвет определяется строкой. В правом нижнем углу не хватает фигуры, замыкающей строку и столбец.',
      'Each row and column contains all three shapes, and the row defines the color. The bottom-right cell needs the figure that completes its row and column.',
      'Mỗi hàng và mỗi cột đều có ba hình khác nhau, màu sắc được quy định theo hàng. Ô dưới cùng bên phải cần hình còn thiếu để hoàn thành hàng và cột.',
    );
  } else if (index < 7) {
    const shapes = [SYMBOLS[(index + 1) % 3], SYMBOLS[(index + 2) % 3], SYMBOLS[index % 3]];
    const colors = [COLORS[(index + 2) % 6], COLORS[(index + 4) % 6], COLORS[index % 6]];
    for (let pos = 0; pos < 8; pos++) {
      const r = Math.floor(pos / 3);
      const c = pos % 3;
      cells[pos] = normalizeConfig({ shape: shapes[r], color: colors[c], count: c + 1 });
    }
    correct = normalizeConfig({ shape: shapes[2], color: colors[2], count: 3 });
    distractorPool = [];
    for (const shape of shapes) {
      for (const color of colors) {
        for (const count of [1, 2, 3]) {
          distractorPool.push({ shape, color, count });
        }
      }
    }
    expl = explanation(
      'Количество фигур в строке увеличивается слева направо (1, 2, 3), форма зависит от строки, а цвет — от столбца.',
      'The number of figures increases across each row (1, 2, 3), the shape depends on the row, and the color depends on the column.',
      'Số lượng hình tăng dần theo hàng từ trái sang phải (1, 2, 3), hình dạng phụ thuộc vào hàng và màu sắc phụ thuộc vào cột.',
    );
  } else {
    const color = COLORS[index % 6];
    const baseRotation = (index - 7) * 90;
    for (let pos = 0; pos < 8; pos++) {
      const r = Math.floor(pos / 3);
      const c = pos % 3;
      cells[pos] = normalizeConfig({ shape: 'L', color, count: 1, rotation: baseRotation + (r + c) * 90 });
    }
    correct = normalizeConfig({ shape: 'L', color, count: 1, rotation: baseRotation + 4 * 90 });
    distractorPool = [];
    for (const shape of ['L', 'T']) {
      for (let r = 0; r < 4; r++) {
        for (const color2 of [color, COLORS[(index + 1) % 6]]) {
          distractorPool.push({ shape, color: color2, count: 1, rotation: r * 90 });
        }
      }
    }
    expl = explanation(
      'Фигура поворачивается на 90° при движении вправо или вниз. В правом нижнем углу должно получиться исходное положение фигуры.',
      'The figure rotates by 90° when moving right or down. The bottom-right cell should show the figure rotated through the full cycle.',
      'Hình xoay 90° khi di chuyển sang phải hoặc xuống dưới. Ô dưới cùng bên phải sẽ trở về vị trí ban đầu của hình.',
    );
  }

  const optionsData = buildOptions(correct, distractorPool, index);
  return {
    id: `matrix-${String(index + 1).padStart(2, '0')}`,
    category: 'matrices',
    difficulty,
    type: 'image_choice',
    prompt: PROMPTS.matrix,
    image: matrixImage(cells, 8),
    options: optionsData.options,
    correctOptionId: optionsData.correctOptionId,
    explanation: expl,
  };
}

function makeSequenceTask(index) {
  const difficulty = index < 3 ? 1 : index < 7 ? 2 : 3;
  const frames = [];
  let correct;
  let distractorPool;
  let expl;
  const kind = index % 3;

  if (kind === 0) {
    const shapes = ['circle', 'square', 'triangle'];
    const start = index % 3;
    const colors = [COLORS[(index + 1) % 6], COLORS[(index + 2) % 6], COLORS[(index + 3) % 6]];
    for (let i = 0; i < 4; i++) {
      frames.push(normalizeConfig({ shape: shapes[(start + i) % 3], color: colors[i % 3], count: 1 }));
    }
    correct = normalizeConfig({ shape: shapes[(start + 4) % 3], color: colors[4 % 3], count: 1 });
    distractorPool = [];
    for (const shape of shapes) {
      for (const color of colors) {
        distractorPool.push({ shape, color, count: 1, rotation: 0 });
      }
    }
    for (const shape of shapes) {
      distractorPool.push({ shape, color: colors[0], count: 2 });
    }
    expl = explanation(
      'Форма и цвет фигур меняются по кругу: каждая следующая фигура сдвигается на один шаг в заданной последовательности.',
      'The shape and color cycle: each next figure shifts one step in the sequence.',
      'Hình dạng và màu sắc thay đổi theo chu kỳ: mỗi hình tiếp theo dịch chuyển một bước trong dãy.',
    );
  } else if (kind === 1) {
    const color = COLORS[(index + 2) % 6];
    const start = (index * 90) % 360;
    for (let i = 0; i < 4; i++) {
      frames.push(normalizeConfig({ shape: 'L', color, count: 1, rotation: start + i * 90 }));
    }
    correct = normalizeConfig({ shape: 'L', color, count: 1, rotation: start + 4 * 90 });
    distractorPool = [];
    for (const shape of ['L', 'T']) {
      for (const rotation of [0, 90, 180, 270]) {
        for (const mirrorH of [false, true]) {
          if (shape === 'T' && mirrorH) continue;
          distractorPool.push({ shape, color: shape === 'L' ? color : COLORS[(index + 4) % 6], count: 1, rotation, mirrorH });
        }
      }
    }
    expl = explanation(
      'На каждом шаге фигура поворачивается на 90° по часовой стрелке. После четвёртого поворота она занимает исходное положение.',
      'At each step the figure rotates 90° clockwise. After four turns it returns to its starting position.',
      'Mỗi bước hình xoay 90° theo chiều kim đồng hồ. Sau bốn lần xoay, hình trở về vị trí ban đầu.',
    );
  } else {
    const shape = ['circle', 'square', 'triangle'][index % 3];
    const counts = [1, 2, 3, 1];
    const colors = [COLORS[index % 6], COLORS[(index + 2) % 6], COLORS[(index + 4) % 6]];
    for (let i = 0; i < 4; i++) {
      frames.push(normalizeConfig({ shape, color: colors[i % 3], count: counts[i] }));
    }
    correct = normalizeConfig({ shape, color: colors[1], count: 2 });
    distractorPool = [];
    for (const count of [1, 2, 3]) {
      for (const color of colors) {
        for (const s of ['circle', 'square', 'triangle', 'diamond']) {
          distractorPool.push({ shape: s, color, count });
        }
      }
    }
    expl = explanation(
      'Количество элементов повторяет цикл 1 → 2 → 3 → 1, поэтому следующим будет 2. Цвет также продолжает цикл из трёх оттенков.',
      'The number of elements cycles 1 → 2 → 3 → 1, so the next is 2. The color also continues its three-color cycle.',
      'Số lượng phần tử lặp theo chu kỳ 1 → 2 → 3 → 1, vì vậy tiếp theo là 2. Màu sắc cũng tiếp tục chu kỳ ba màu.',
    );
  }

  const optionsData = buildOptions(correct, distractorPool, index + 1);
  return {
    id: `sequence-${String(index + 1).padStart(2, '0')}`,
    category: 'sequences',
    difficulty,
    type: 'image_choice',
    prompt: PROMPTS.sequence,
    image: sequenceImage(frames),
    options: optionsData.options,
    correctOptionId: optionsData.correctOptionId,
    explanation: expl,
  };
}

const SPATIAL_OPS = [
  { key: 'rot90cw', rot: 90, icon: '90° ↻', ru: 'Поверните фигуру на 90° по часовой стрелке', en: 'Rotate the figure 90° clockwise', vi: 'Xoay hình 90° theo chiều kim đồng hồ' },
  { key: 'rot90ccw', rot: -90, icon: '90° ↺', ru: 'Поверните фигуру на 90° против часовой стрелки', en: 'Rotate the figure 90° counterclockwise', vi: 'Xoay hình 90° ngược chiều kim đồng hồ' },
  { key: 'rot180', rot: 180, icon: '180°', ru: 'Поверните фигуру на 180°', en: 'Rotate the figure 180°', vi: 'Xoay hình 180°' },
  { key: 'mirrorH', rot: 0, mirrorH: true, icon: '⇄', ru: 'Отразите фигуру по горизонтали', en: 'Reflect the figure horizontally', vi: 'Lật hình theo chiều ngang' },
  { key: 'mirrorV', rot: 0, mirrorV: true, icon: '⇅', ru: 'Отразите фигуру по вертикали', en: 'Reflect the figure vertically', vi: 'Lật hình theo chiều dọc' },
];

function makeSpatialTask(index) {
  const difficulty = index < 3 ? 1 : index < 7 ? 2 : 3;
  const op = SPATIAL_OPS[index % SPATIAL_OPS.length];
  const color = COLORS[(index + 2) % 6];
  const base = normalizeConfig({ shape: 'L', color, count: 1, rotation: 0, mirrorH: false, mirrorV: false });
  const correct = applyOperation(base, op);
  const distractorPool = [];
  for (const o of SPATIAL_OPS) {
    distractorPool.push(applyOperation(base, o));
  }
  for (let r = 0; r < 4; r++) {
    distractorPool.push(applyOperation(base, { rot: r * 90, mirrorH: true }));
    distractorPool.push(applyOperation(base, { rot: r * 90, mirrorV: true }));
  }
  distractorPool.push(normalizeConfig({ ...base, color: COLORS[(index + 4) % 6] }));
  const optionsData = buildOptions(correct, distractorPool, index + 2);
  return {
    id: `spatial-${String(index + 1).padStart(2, '0')}`,
    category: 'spatial',
    difficulty,
    type: 'image_choice',
    prompt: {
      ru: `${op.ru}. Выберите результат`,
      en: `${op.en}. Choose the result`,
      vi: `${op.vi}. Chọn kết quả`,
    },
    image: spatialImage(base, op),
    options: optionsData.options,
    correctOptionId: optionsData.correctOptionId,
    explanation: explanation(
      'Мысленно примените преобразование к исходной фигуре: учитывайте направление поворота или ось отражения.',
      'Mentally apply the transformation to the original figure: pay attention to the rotation direction or reflection axis.',
      'Hãy thực hiện phép biến đổi với hình ban đầu: chú ý chiều xoay hoặc trục đối xứng.',
    ),
  };
}

function buildTasks() {
  const tasks = [];
  for (let i = 0; i < 10; i++) {
    tasks.push(makeMatrixTask(i));
    tasks.push(makeSequenceTask(i));
    tasks.push(makeSpatialTask(i));
  }
  return tasks;
}

function buildInterpretations() {
  const make = (min, max, ruTitle, enTitle, viTitle, ruText, enText, viText, ruRecs, enRecs, viRecs) => ({
    min,
    max,
    title: { ru: ruTitle, en: enTitle, vi: viTitle },
    text: { ru: ruText, en: enText, vi: viText },
    recommendations: { ru: ruRecs, en: enRecs, vi: viRecs },
  });
  return [
    make(
      0, 11,
      'Начальный уровень',
      'Starting level',
      'Mức khởi đầu',
      'Вы решили часть заданий; это хороший старт для тренировки логического мышления. Результат пробный и не является оценкой интеллекта.',
      'You solved part of the tasks; this is a good starting point for practicing logical reasoning. This is a trial result, not an intelligence score.',
      'Bạn đã giải được một phần bài tập; đây là khởi đầu tốt để luyện tư duy logic. Kết quả chỉ mang tính thử nghiệm, không phải điểm trí tuệ.',
      ['Разберите пояснения к заданиям, где была ошибка', 'Потренируйтесь на визуальных последовательностях по 10–15 минут в день', 'Пройдите тест ещё раз после разбора решений'],
      ['Review the explanations for the questions you missed', 'Practice visual sequences for 10–15 minutes a day', 'Try the test again after reviewing the solutions'],
      ['Xem lại giải thích của các câu làm sai', 'Luyện các dãy hình ảnh 10–15 phút mỗi ngày', 'Làm lại bài kiểm tra sau khi xem lời giải'],
    ),
    make(
      12, 19,
      'Средний уровень',
      'Intermediate level',
      'Mức trung cấp',
      'Вы уверенно находите закономерности в части заданий и можете улучшить результат за счёт внимательности к деталям и тренировки пространственных преобразований.',
      'You confidently find patterns in many tasks and can improve by paying attention to detail and practicing spatial transformations.',
      'Bạn tự tin tìm ra quy luật ở nhiều câu và có thể cải thiện nhờ chú ý chi tiết và luyện các phép biến đổi không gian.',
      ['Обратите внимание на задания с поворотами и отражениями', 'Перед выбором ответа проверяйте два признака: форму и цвет', 'Попробуйте объяснить закономерность вслух'],
      ['Focus on rotation and reflection tasks', 'Before choosing an answer, check two features: shape and color', 'Try explaining the pattern out loud'],
      ['Tập trung vào các câu xoay và lật hình', 'Trước khi chọn đáp án, hãy kiểm tra hai đặc điểm: hình dạng và màu sắc', 'Thử giải thích quy luật thành lời'],
    ),
    make(
      20, 25,
      'Хороший уровень',
      'Good level',
      'Mức tốt',
      'Вы хорошо справляетесь с визуальными закономерностями и пространственными задачами. Продолжайте тренировать скорость и точность на незнакомых примерах.',
      'You handle visual patterns and spatial tasks well. Keep practicing speed and accuracy on unfamiliar examples.',
      'Bạn xử lý tốt các quy luật hình ảnh và bài toán không gian. Hãy tiếp tục luyện tốc độ và độ chính xác với các ví dụ mới.',
      ['Попробуйте решать похожие задачи на время', 'Разберите оставшиеся ошибки в пояснениях', 'Вернитесь к тесту через несколько дней и сравните результат'],
      ['Try solving similar tasks against the clock', 'Review any remaining mistakes in the explanations', 'Return in a few days and compare your result'],
      ['Thử giải các bài tương tự có tính giờ', 'Xem lại những lỗi còn lại trong phần giải thích', 'Quay lại sau vài ngày và so sánh kết quả'],
    ),
    make(
      26, 30,
      'Высокий результат',
      'High result',
      'Kết quả cao',
      'Вы отлично справились с заданиями на закономерности и пространственные преобразования. Это результат пробного прохождения; для выводов об IQ нужна отдельная валидизация.',
      'You did excellent on pattern and spatial transformation tasks. This is a trial result; conclusions about IQ require separate validation.',
      'Bạn đã làm rất tốt các bài về quy luật và biến đổi không gian. Đây là kết quả thử nghiệm; để kết luận về IQ cần kiểm định riêng.',
      ['Поддерживайте форму на новых типах логических задач', 'Поделитесь обратной связью о сложности заданий', 'Попробуйте пройти тест ещё раз для проверки стабильности'],
      ['Keep practicing with new types of logic tasks', 'Share feedback about the difficulty of the tasks', 'Try the test again to check consistency'],
      ['Tiếp tục luyện với các dạng bài tư duy mới', 'Chia sẻ phản hồi về độ khó của bài', 'Thử làm lại để kiểm tra tính ổn định'],
    ),
  ];
}

const QUIZ_META = {
  'Какой у тебя темперамент?': { categories: ['psychology', 'personality'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Интроверт или экстраверт?': { categories: ['psychology', 'personality'], difficulty: QuizDifficulty.EASY, estimatedMinutes: 7 },
  'Логик или творец?': { categories: ['psychology', 'logic'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Как ты отдыхаешь?': { categories: ['psychology', 'entertainment'], difficulty: QuizDifficulty.EASY, estimatedMinutes: 5 },
  'Насколько ты стрессоустойчив?': { categories: ['psychology', 'emotional_intelligence'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Угадай страну по флагу': { categories: ['geography', 'erudition'], difficulty: QuizDifficulty.EASY, estimatedMinutes: 5 },
  'Страны и столицы': { categories: ['geography', 'erudition'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Города и страны': { categories: ['geography', 'erudition'], difficulty: QuizDifficulty.EASY, estimatedMinutes: 5 },
  'Достопримечательности мира': { categories: ['geography', 'erudition'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'География: факты и рекорды': { categories: ['geography', 'erudition'], difficulty: QuizDifficulty.HARD, estimatedMinutes: 10 },
  'Наука вокруг нас': { categories: ['educational', 'erudition'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Космос и планеты': { categories: ['educational', 'erudition'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Общая эрудиция': { categories: ['erudition'], difficulty: QuizDifficulty.MEDIUM, estimatedMinutes: 10 },
  'Животные планеты': { categories: ['educational', 'erudition'], difficulty: QuizDifficulty.EASY, estimatedMinutes: 5 },
};

async function ensureIndex(collection, index) {
  try {
    await prisma.$runCommandRaw({ createIndexes: collection, indexes: [index] });
  } catch (error) {
    const message = String(error?.message || error);
    if (/already exists|IndexOptionsConflict|IndexKeySpecsConflict|IndexBuildAlreadyInProgress/i.test(message)) return;
    throw error;
  }
}

async function ensureIndexes() {
  const indexes = [
    ['beta_quiz_version', { key: { version: 1 }, name: 'beta_quiz_version_unique', unique: true }],
    ['beta_enrollment', { key: { user_id: 1 }, name: 'beta_enrollment_user_unique', unique: true }],
    ['beta_enrollment', { key: { campaign_code: 1 }, name: 'beta_enrollment_campaign_idx' }],
    ['beta_attempt', { key: { user_id: 1, attempt_number: 1 }, name: 'beta_attempt_user_number_unique', unique: true }],
    ['beta_attempt', { key: { status: 1 }, name: 'beta_attempt_status_idx' }],
    ['beta_report', { key: { attempt_id: 1 }, name: 'beta_report_attempt_unique', unique: true }],
    ['beta_report', { key: { user_id: 1 }, name: 'beta_report_user_idx' }],
    ['beta_analytics_event', { key: { event_name: 1, created_at: -1 }, name: 'beta_events_name_date_idx' }],
    ['payment_order', { key: { invoice_payload: 1 }, name: 'payment_order_payload_unique', unique: true }],
    ['payment_order', { key: { telegram_payment_charge_id: 1 }, name: 'payment_order_charge_unique', unique: true, sparse: true }],
    ['payment_order', { key: { user_id: 1, state: 1 }, name: 'payment_order_user_state_idx' }],
    ['entitlement', { key: { key: 1 }, name: 'entitlement_key_unique', unique: true }],
    ['entitlement', { key: { user_id: 1, product_type: 1, target_id: 1 }, name: 'entitlement_lookup_idx' }],
    ['leaderboard_profile', { key: { user_id: 1 }, name: 'leaderboard_profile_user_unique', unique: true }],
    ['quiz', { key: { is_public: 1, publication_status: 1, created_at: -1 }, name: 'quiz_catalog_idx' }],
  ];
  for (const [collection, index] of indexes) {
    await ensureIndex(collection, index);
  }
}

async function backfillQuizzes() {
  const quizzes = await prisma.quiz.findMany({ select: { id: true, title: true } });
  let updated = 0;
  await prisma.quizSession.updateMany({
    where: { quizVersion: null },
    data: { quizVersion: 1 },
  });
  for (const quiz of quizzes) {
    const meta = QUIZ_META[quiz.title] || {
      categories: ['entertainment'],
      difficulty: QuizDifficulty.MEDIUM,
      estimatedMinutes: 10,
    };
    await prisma.quiz.update({
      where: { id: quiz.id },
      data: {
        accessMode: QuizAccessMode.FREE,
        reportMode: QuizReportMode.FREE,
        publicationStatus: QuizPublicationStatus.PUBLISHED,
        version: 1,
        priceXtr: null,
        categories: meta.categories,
        difficulty: meta.difficulty,
        estimatedMinutes: meta.estimatedMinutes,
        languages: ['ru'],
      },
    });
    updated++;
  }
  return updated;
}

async function seedBetaVersion() {
  const tasks = buildTasks();
  const title = {
    ru: 'Тест логического мышления (beta)',
    en: 'Logical thinking test (beta)',
    vi: 'Bài kiểm tra tư duy logic (beta)',
  };
  const description = {
    ru: '30 визуальных заданий на закономерности, последовательности и пространственные преобразования. Ориентир по времени — 20–30 минут. Экспериментальный тест: не клиническая оценка и не официальный IQ-сертификат.',
    en: '30 visual tasks on patterns, sequences and spatial transformations. Estimated time: 20–30 minutes. Experimental test: not a clinical assessment and not an official IQ certificate.',
    vi: '30 bài tập hình ảnh về quy luật, dãy số và biến đổi không gian. Thời gian dự kiến: 20–30 phút. Bài kiểm tra thử nghiệm: không phải đánh giá lâm sàng và không phải chứng chỉ IQ chính thức.',
  };
  const interpretations = buildInterpretations();
  await prisma.betaQuizVersion.updateMany({
    where: { version: { not: 'demo-v1' } },
    data: { isActive: false },
  });
  await prisma.betaQuizVersion.upsert({
    where: { version: 'demo-v1' },
    update: {
      isActive: true,
      title,
      description,
      tasks,
      interpretations,
      timeLimitSeconds: 1800,
    },
    create: {
      version: 'demo-v1',
      isActive: true,
      title,
      description,
      tasks,
      interpretations,
      timeLimitSeconds: 1800,
    },
  });
  return tasks.length;
}

async function seedDefaults() {
  const existingSettings = await prisma.betaSettings.findUnique({ where: { id: 'default' } });
  if (!existingSettings) {
    await prisma.betaSettings.create({ data: { id: 'default', enrollmentEnabled: true } });
  }
  const existingQuota = await prisma.betaQuota.findUnique({ where: { id: 'beta' } });
  if (!existingQuota) {
    const capRaw = Number(process.env.BETA_CAP ?? 50);
    const cap = Number.isFinite(capRaw) && capRaw > 0 ? Math.floor(capRaw) : 50;
    await prisma.betaQuota.create({ data: { id: 'beta', cap, used: 0 } });
  }
}

async function main() {
  await ensureIndexes();
  const updatedQuizzes = await backfillQuizzes();
  const taskCount = await seedBetaVersion();
  await seedDefaults();
  console.log(JSON.stringify({ ok: true, updatedQuizzes, taskCount, version: 'demo-v1' }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
