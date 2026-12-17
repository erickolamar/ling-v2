import { Image } from 'react-native';

/**
 * Image du bilan du jour, à partager ou à imprimer.
 * Couleurs du logo seulement : marine, or, crème.
 */
export type ReportCardModel = {
  date: string;
  percentLabel: string;
  pointsLabel: string;
  ratio: number;
  closed: boolean;
  tiles: { label: string; value: string; hint: string }[];
  done: { title: string; value: string }[];
  late: { title: string; value: string; impact: string }[];
  comment?: string;
};

const NAVY = '#0A1530';
const NAVY_UP = '#122046';
const LINE = '#1E2D5A';
const CARD = '#101C40';
const IVORY = '#F4EFE4';
const MUTED = '#9AA7C0';
const DIM = '#7F8CA8';
const GOLD = '#EDBB5A';
const GOLD_LIGHT = '#F8DC91';
const GOLD_DEEP = '#DFA23C';

const W = 760;
const PAD = 30;
const SCALE = 2;
const FONT = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const font = (size: number, weight: string | number = 400, italic = false) =>
  `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Coupe le texte à la largeur donnée, en ajoutant « … ». */
function clip(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Découpe en lignes, au plus `lines` ; la dernière est coupée si besoin. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let row = '';
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (ctx.measureText(next).width > max && row) {
      out.push(row);
      row = word;
      if (out.length === lines - 1) break;
    } else row = next;
  }
  const rest = words.slice(out.join(' ').split(/\s+/).filter(Boolean).length).join(' ');
  out.push(clip(ctx, out.length === lines - 1 ? rest || row : row, max));
  return out.slice(0, lines);
}

/** Texte espacé lettre par lettre ; `center` le centre sur x. */
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number, center = false) {
  const width = [...text].reduce((total, letter) => total + ctx.measureText(letter).width + gap, -gap);
  const align = ctx.textAlign;
  ctx.textAlign = 'left';
  let cursor = center ? x - width / 2 : x;
  for (const letter of text) {
    ctx.fillText(letter, cursor, y);
    cursor += ctx.measureText(letter).width + gap;
  }
  ctx.textAlign = align;
  return width;
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, strong: boolean) {
  ctx.font = font(13, 700);
  const w = ctx.measureText(text).width + 22;
  roundRect(ctx, x, y, w, 28, 14);
  ctx.fillStyle = strong ? 'rgba(237,187,90,0.14)' : '#15224A';
  ctx.fill();
  ctx.strokeStyle = strong ? 'rgba(237,187,90,0.45)' : LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = strong ? GOLD : '#C7D0E4';
  ctx.fillText(text, x + 11, y + 19);
  return w;
}

function loadEmblem() {
  const source = Image.resolveAssetSource(require('@/assets/images/ling-embleme-or.png') as number);
  if (!source?.uri) return Promise.resolve(null);
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source.uri;
  });
}

/** Hauteur nécessaire, calculée avant de dessiner. */
function layout(model: ReportCardModel) {
  const lateRows = Math.ceil(Math.min(model.late.length, 9) / 3);
  return 108 + 150 + 92 + 34 + model.done.slice(0, 6).length * 54 + 34 + lateRows * 88 + (model.comment ? 64 : 0) + 76;
}

export async function renderDayReportImage(model: ReportCardModel): Promise<Blob> {
  const height = layout(model);
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('L’image du bilan ne peut pas être créée.');
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'alphabetic';

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, NAVY_UP);
  bg.addColorStop(0.55, NAVY);
  bg.addColorStop(1, NAVY);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, height);

  const gold = ctx.createLinearGradient(0, 0, 0, height);
  gold.addColorStop(0, GOLD_LIGHT);
  gold.addColorStop(0.55, GOLD);
  gold.addColorStop(1, GOLD_DEEP);

  // En-tête : emblème, nom, signature, puis la date à droite.
  const emblem = await loadEmblem();
  let x = PAD;
  if (emblem) {
    ctx.drawImage(emblem, x, 26, 58, 58);
    x += 72;
  }
  ctx.fillStyle = gold;
  ctx.font = font(34, 800);
  ctx.fillText('Ling', x, 58);
  ctx.font = font(13, 500, true);
  ctx.fillStyle = GOLD;
  ctx.fillText('Réussir tout simplement', x, 78);

  ctx.textAlign = 'right';
  ctx.font = font(12, 800);
  ctx.fillStyle = GOLD;
  ctx.fillText('BILAN DU JOUR', W - PAD, 48);
  ctx.fillStyle = IVORY;
  ctx.font = font(17, 700);
  ctx.fillText(model.date, W - PAD, 72);
  ctx.textAlign = 'left';

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, 100);
  ctx.lineTo(W - PAD, 100);
  ctx.stroke();

  // Anneau du score et pastilles.
  const cx = PAD + 70;
  const cy = 182;
  const radius = 56;
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#15224A';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0, Math.min(100, model.ratio))) / 100);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.textAlign = 'center';
  ctx.fillStyle = IVORY;
  ctx.font = font(26, 800);
  ctx.fillText(model.percentLabel, cx, cy + 2);
  ctx.fillStyle = MUTED;
  ctx.font = font(13, 600);
  ctx.fillText(model.pointsLabel, cx, cy + 24);
  ctx.textAlign = 'left';

  const hx = PAD + 158;
  ctx.fillStyle = gold;
  ctx.font = font(40, 800);
  ctx.fillText(model.percentLabel, hx, cy - 14);
  ctx.fillStyle = MUTED;
  ctx.font = font(14, 500);
  ctx.fillText('du rythme tenu', hx, cy + 10);
  const first = pill(ctx, model.closed ? 'Journée clôturée' : 'Bilan provisoire', hx, cy + 26, model.closed);
  const sent = model.tiles.find((tile) => tile.label === 'Rapports');
  if (sent) pill(ctx, `${sent.value} rapports`, hx + first + 8, cy + 26, false);

  // Quatre tuiles.
  let y = 262;
  const tileW = (W - PAD * 2 - 24) / 4;
  model.tiles.slice(0, 4).forEach((tile, index) => {
    const tx = PAD + index * (tileW + 8);
    roundRect(ctx, tx, y, tileW, 78, 14);
    ctx.fillStyle = '#13214A';
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.font = font(11, 700);
    spaced(ctx, tile.label.toUpperCase(), tx + tileW / 2, y + 22, 0.6, true);
    ctx.fillStyle = IVORY;
    ctx.font = font(20, 800);
    ctx.fillText(tile.value, tx + tileW / 2, y + 48);
    ctx.fillStyle = MUTED;
    ctx.font = font(12, 500);
    ctx.fillText(clip(ctx, tile.hint, tileW - 10), tx + tileW / 2, y + 66);
    ctx.textAlign = 'left';
  });
  y += 100;

  const section = (title: string, right: string) => {
    ctx.fillStyle = GOLD;
    ctx.font = font(12, 800);
    spaced(ctx, title, PAD, y, 1.1);
    ctx.fillStyle = MUTED;
    ctx.font = font(12, 500);
    ctx.textAlign = 'right';
    ctx.fillText(right, W - PAD, y);
    ctx.textAlign = 'left';
    y += 20;
  };

  // Ling tenues.
  section('TENUES', `${model.done.length} Ling`);
  model.done.slice(0, 6).forEach((row) => {
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(PAD + 11, y + 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.font = font(12, 800);
    ctx.textAlign = 'center';
    ctx.fillText('✓', PAD + 11, y + 20);
    ctx.textAlign = 'left';
    ctx.fillStyle = IVORY;
    ctx.font = font(15, 700);
    ctx.fillText(clip(ctx, row.title, W - PAD * 2 - 110), PAD + 32, y + 13);
    ctx.fillStyle = MUTED;
    ctx.font = font(12, 500);
    ctx.fillText(row.value, PAD + 32, y + 30);
    ctx.fillStyle = gold;
    ctx.font = font(12, 800);
    ctx.textAlign = 'right';
    ctx.fillText('tenu', W - PAD, y + 20);
    ctx.textAlign = 'left';
    roundRect(ctx, PAD + 32, y + 38, W - PAD * 2 - 100, 4, 2);
    ctx.fillStyle = gold;
    ctx.fill();
    y += 54;
  });

  // Ling à rattraper, en trois colonnes.
  y += 12;
  const late = model.late.slice(0, 9);
  const hidden = model.late.length - late.length;
  section('À RATTRAPER', `${model.late.length} Ling${late[0]?.impact ? ` · ${late[0].impact} chacune` : ''}`);
  const colW = (W - PAD * 2 - 16) / 3;
  late.forEach((row, index) => {
    const gx = PAD + (index % 3) * (colW + 8);
    const gy = y + Math.floor(index / 3) * 88;
    roundRect(ctx, gx, gy, colW, 80, 12);
    ctx.fillStyle = CARD;
    ctx.fill();
    ctx.strokeStyle = '#1B2950';
    ctx.stroke();
    ctx.fillStyle = '#C7D0E4';
    ctx.font = font(13, 700);
    wrap(ctx, row.title, colW - 20, 2).forEach((line, lineIndex) => ctx.fillText(line, gx + 10, gy + 22 + lineIndex * 17));
    ctx.fillStyle = DIM;
    ctx.font = font(12, 500);
    ctx.fillText(clip(ctx, row.value, colW - 20), gx + 10, gy + 58);
    ctx.font = font(13, 800);
    ctx.fillText(row.impact, gx + 10, gy + 74);
  });
  y += Math.ceil(late.length / 3) * 88;
  if (hidden > 0) {
    ctx.fillStyle = MUTED;
    ctx.font = font(12, 600);
    ctx.fillText(`et ${hidden} autre${hidden > 1 ? 's' : ''}…`, PAD, y + 4);
  }

  if (model.comment) {
    y += 16;
    ctx.fillStyle = MUTED;
    ctx.font = font(13, 500, true);
    wrap(ctx, model.comment, W - PAD * 2, 2).forEach((line, index) => ctx.fillText(line, PAD, y + 14 + index * 18));
    y += 48;
  }

  // Pied de page.
  const fy = height - 46;
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(PAD, fy - 14);
  ctx.lineTo(W - PAD, fy - 14);
  ctx.stroke();
  ctx.fillStyle = IVORY;
  ctx.font = font(15, 800);
  ctx.fillText('Ling', PAD, fy + 8);
  ctx.fillStyle = MUTED;
  ctx.font = font(12, 500);
  ctx.fillText('Réussir tout simplement', PAD, fy + 26);
  ctx.fillStyle = GOLD;
  ctx.font = font(12, 700);
  ctx.textAlign = 'right';
  ctx.fillText('ling-eta.vercel.app', W - PAD, fy + 16);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Image indisponible.'))), 'image/png'));
}
