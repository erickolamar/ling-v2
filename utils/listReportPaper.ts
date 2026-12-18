import { Platform, Share } from 'react-native';

import { LOGO_CLAIR, LOGO_EMBLEME, LOGO_MARINE } from '@/utils/paperLogos';
import { remembered } from '@/utils/lingMemory';

/**
 * Le rapport d'exécution d'une Calcul list, mis en page pour être envoyé :
 * PDF sur papier à en-tête (Ling clair, Ling marine, Sobre, Votre logo) et image carrée à publier.
 * La disposition du rapport ne change pas d'un modèle à l'autre.
 */
export type ListReportModel = {
  title: string;
  dateLabel: string;
  meta: string;
  total: string;
  refLabel?: string;
  refSub?: string;
  percent: number;
  tiles: { label: string; value: string }[];
  lines: { name: string; sub: string; amount: string }[];
  linesTotal: string;
  note?: string;
};

export type PaperChoice = { paper: 'clair' | 'marine' | 'sobre' | 'mien'; logoUri: string; name: string };

export const PAPER_LABEL: Record<PaperChoice['paper'], string> = { clair: 'Ling clair', marine: 'Ling marine', sobre: 'Sobre', mien: 'Votre logo' };

export function currentPaper(taskId?: string): PaperChoice {
  return { paper: remembered('paper', taskId), logoUri: remembered('paperLogoUri', taskId), name: remembered('paperName', taskId) };
}

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const NAVY = '#0A1530';
const GOLD = '#DFA23C';

function header(choice: PaperChoice) {
  if (choice.paper === 'marine') return `<div class="band navy"><img src="${LOGO_MARINE}" alt="Ling"></div>`;
  if (choice.paper === 'sobre') return `<div class="sober"><img src="${LOGO_EMBLEME}" alt=""><div><b>Ling</b><small>RÉUSSIR TOUT SIMPLEMENT</small></div></div>`;
  if (choice.paper === 'mien') {
    const logo = choice.logoUri ? `<img class="mine" src="${esc(choice.logoUri)}" alt="">` : `<div class="mine-name">${esc(choice.name || 'Votre logo')}</div>`;
    return `<div class="mylogo">${logo}${choice.logoUri && choice.name ? `<div class="mine-name">${esc(choice.name)}</div>` : ''}<div class="by">by <img src="${LOGO_EMBLEME}" alt=""> Ling · Réussir tout simplement</div></div><div class="edge"></div>`;
  }
  return `<div class="band cream"><img src="${LOGO_CLAIR}" alt="Ling"></div><div class="edge"></div>`;
}

export function buildListReportHtml(model: ListReportModel, choice: PaperChoice) {
  const rows = model.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="s">${esc(l.sub)}</td><td class="r">${esc(l.amount)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(model.title)}</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:${NAVY};background:#fff}
.a4{width:210mm;min-height:297mm;position:relative;padding-bottom:22mm}
.band{padding:10mm 16mm;display:flex;align-items:center}.band img{height:16mm}
.band.cream{background:#FBF6EA}.band.navy{background:${NAVY}}
.edge{height:1.2mm;background:linear-gradient(90deg,#F8DC91,#EDBB5A,#DFA23C)}
.sober{display:flex;gap:3mm;align-items:center;padding:10mm 16mm 0}.sober img{height:9mm}.sober b{display:block;font-size:12pt}.sober small{font-size:6.5pt;letter-spacing:.12em;color:#6A7590}
.mylogo{display:flex;flex-direction:column;align-items:center;padding:9mm 16mm 5mm;gap:2mm}.mine{max-height:20mm;max-width:70mm}.mine-name{font-size:15pt;font-weight:800}
.by{font-size:7.5pt;color:#6A7590;display:flex;gap:1.5mm;align-items:center}.by img{height:4mm}
.paper{padding:10mm 16mm 0}.eyebrow{font-size:8pt;font-weight:800;letter-spacing:.14em;color:${GOLD}}
h2{font-size:24pt;margin:2mm 0 1mm}.meta{font-size:9.5pt;color:#6A7590}.rule{height:.4mm;background:${GOLD};width:30mm;margin:5mm 0}
.tot{display:flex;justify-content:space-between;align-items:flex-end}.tot b{font-size:30pt}.tot span{font-size:8.5pt;font-weight:700;color:#6A7590;text-align:right;line-height:1.5}
.bar{height:2.2mm;background:#ECE6D8;border-radius:2mm;margin:4mm 0 6mm;overflow:hidden}.bar i{display:block;height:100%;background:${GOLD}}
.tiles{display:flex;gap:4mm}.tile{flex:1;border:.3mm solid #E3DCCB;border-radius:3mm;padding:3mm 4mm}.tile i{display:block;font-style:normal;font-size:7pt;letter-spacing:.1em;color:#6A7590;font-weight:800}.tile b{font-size:15pt}
.lab{font-size:7.5pt;letter-spacing:.12em;color:#6A7590;font-weight:800;margin:7mm 0 2mm}
table{width:100%;border-collapse:collapse}td{padding:2.6mm 1mm;border-bottom:.3mm solid #E9E3D3;font-size:11pt;font-weight:600}td.s{color:#6A7590;font-size:9pt;font-weight:500}td.r{text-align:right;font-weight:800}
tr.sum td{border-bottom:none;border-top:.6mm solid ${NAVY};font-weight:800;font-size:12pt}tr{break-inside:avoid}
.obs{margin-top:6mm;padding:4mm;border-left:1.2mm solid ${GOLD};background:#FBF6EA;font-size:10pt}.obs b{display:block;font-size:7pt;letter-spacing:.12em;color:#6A7590;margin-bottom:1mm}
.ft{position:absolute;bottom:8mm;left:16mm;right:16mm;display:flex;justify-content:space-between;font-size:7.5pt;color:#6A7590;border-top:.3mm solid #E3DCCB;padding-top:2mm}
</style></head><body><div class="a4">${header(choice)}<div class="paper">
<div class="eyebrow">RAPPORT D’EXÉCUTION</div><h2>${esc(model.title)}</h2><div class="meta">${esc(model.meta)}</div><div class="rule"></div>
<div class="tot"><b>${esc(model.total)}</b>${model.refLabel ? `<span>${esc(model.refLabel)}<br>${esc(model.refSub ?? '')}</span>` : ''}</div>
${model.refLabel ? `<div class="bar"><i style="width:${Math.max(0, Math.min(100, model.percent))}%"></i></div>` : '<div style="height:6mm"></div>'}
<div class="tiles">${model.tiles.map((t) => `<div class="tile"><i>${esc(t.label)}</i><b>${esc(t.value)}</b></div>`).join('')}</div>
<div class="lab">LES LIGNES DE CETTE EXÉCUTION</div>
<table>${rows}<tr class="sum"><td>Total</td><td></td><td class="r">${esc(model.linesTotal)}</td></tr></table>
${model.note ? `<div class="obs"><b>OBSERVATION</b>${esc(model.note)}</div>` : ''}
</div><div class="ft"><span>Ling · Réussir tout simplement</span><span>${esc(model.dateLabel)}</span></div></div></body></html>`;
}

/* ---------- Image carrée à publier (web) ---------- */
const W = 760;
const FONT = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderListReportImage(model: ListReportModel): Promise<Blob> {
  const shown = model.lines.slice(0, 9);
  const more = model.lines.length - shown.length;
  const H = 360 + shown.length * 44 + (more > 0 ? 34 : 0) + (model.note ? 70 : 0) + 70;
  const S = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('L’image ne peut pas être créée.');
  ctx.scale(S, S);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#122046'); bg.addColorStop(0.5, '#0A1530'); bg.addColorStop(1, '#0A1530');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const gold = ctx.createLinearGradient(0, 0, 0, 120);
  gold.addColorStop(0, '#F8DC91'); gold.addColorStop(0.55, '#EDBB5A'); gold.addColorStop(1, '#DFA23C');
  const emblem = await loadImage(LOGO_EMBLEME);
  let x = 30;
  if (emblem) { ctx.drawImage(emblem, x, 24, 52, 52); x += 64; }
  ctx.fillStyle = gold; ctx.font = `800 30px ${FONT}`; ctx.fillText('LING', x, 54);
  ctx.fillStyle = '#EDBB5A'; ctx.font = `600 10px ${FONT}`; ctx.fillText('RÉUSSIR TOUT SIMPLEMENT', x, 72);
  ctx.textAlign = 'right'; ctx.fillStyle = '#9AA7C0'; ctx.font = `600 14px ${FONT}`; ctx.fillText(model.dateLabel, W - 30, 54);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4EFE4'; ctx.font = `800 26px ${FONT}`; ctx.fillText(model.title, 30, 120);
  ctx.fillStyle = gold; ctx.font = `800 46px ${FONT}`; ctx.fillText(model.total, 30, 178);
  if (model.refLabel) {
    ctx.textAlign = 'right'; ctx.fillStyle = '#9AA7C0'; ctx.font = `800 12px ${FONT}`;
    ctx.fillText(model.refLabel, W - 30, 150); ctx.fillText(model.refSub ?? '', W - 30, 170); ctx.textAlign = 'left';
    ctx.fillStyle = '#15224A'; ctx.fillRect(30, 196, W - 60, 8);
    ctx.fillStyle = gold; ctx.fillRect(30, 196, ((W - 60) * Math.max(0, Math.min(100, model.percent))) / 100, 8);
  }
  const tw = (W - 60 - 20) / 3;
  model.tiles.slice(0, 3).forEach((t, i) => {
    const tx = 30 + i * (tw + 10);
    ctx.fillStyle = '#101C40'; ctx.fillRect(tx, 224, tw, 62);
    ctx.fillStyle = '#9AA7C0'; ctx.font = `800 10px ${FONT}`; ctx.fillText(t.label, tx + 12, 244);
    ctx.fillStyle = '#F4EFE4'; ctx.font = `800 22px ${FONT}`; ctx.fillText(t.value, tx + 12, 274);
  });
  ctx.fillStyle = '#9AA7C0'; ctx.font = `800 11px ${FONT}`; ctx.fillText('LES LIGNES DE CETTE EXÉCUTION', 30, 318);
  let y = 350;
  shown.forEach((l) => {
    ctx.fillStyle = '#F4EFE4'; ctx.font = `600 17px ${FONT}`; ctx.fillText(l.sub ? `${l.name} · ${l.sub}` : l.name, 30, y);
    ctx.textAlign = 'right'; ctx.font = `800 17px ${FONT}`; ctx.fillText(l.amount, W - 30, y); ctx.textAlign = 'left';
    ctx.strokeStyle = '#1E2D5A'; ctx.beginPath(); ctx.moveTo(30, y + 14); ctx.lineTo(W - 30, y + 14); ctx.stroke();
    y += 44;
  });
  if (more > 0) { ctx.fillStyle = '#9AA7C0'; ctx.font = `600 14px ${FONT}`; ctx.fillText(`et ${more} autre${more > 1 ? 's' : ''}…`, 30, y); y += 34; }
  if (model.note) { ctx.fillStyle = '#9AA7C0'; ctx.font = `italic 500 13px ${FONT}`; ctx.fillText(model.note.slice(0, 90), 30, y + 10); y += 50; }
  ctx.textAlign = 'center'; ctx.fillStyle = '#7F8CA8'; ctx.font = `500 12px ${FONT}`; ctx.fillText('Ling · Réussir tout simplement', W / 2, H - 26);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image indisponible.'))), 'image/png'));
}

/* ---------- Partage ---------- */
export type ShareFormat = 'pdf' | 'image' | 'both';

export async function shareListReport(model: ListReportModel, choice: PaperChoice, format: ShareFormat, text: string): Promise<void> {
  const html = buildListReportHtml(model, choice);
  const name = `rapport ${model.title}`.replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  if (Platform.OS !== 'web') {
    const Print = await import('expo-print');
    if (format !== 'image') {
      const { uri } = await Print.printToFileAsync({ html });
      const Sharing = await import('expo-sharing');
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: name, UTI: 'com.adobe.pdf' });
      else await Share.share({ message: text });
    } else await Share.share({ message: text });
    return;
  }
  if (format !== 'pdf') {
    const blob = await renderListReportImage(model);
    const file = new File([blob], `${name}.png`, { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] }) && navigator.share) await navigator.share({ files: [file], title: model.title });
    else {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }
  if (format !== 'image') {
    const Print = await import('expo-print');
    await Print.printAsync({ html });
  }
}
