import { Platform, Share } from 'react-native';

import { LOGO_CLAIR, LOGO_EMBLEME, LOGO_MARINE } from '@/utils/paperLogos';
import { remembered } from '@/utils/lingMemory';
import { quoteTotal, type Quote } from '@/utils/quote';

/**
 * Le rapport d'exécution d'une Calcul list, mis en page pour être envoyé :
 * PDF sur papier à en-tête (Ling clair, Ling marine, Sobre, Votre logo) et image carrée à publier.
 * La disposition du rapport ne change pas d'un modèle à l'autre.
 */
export type ReportFact = { label: string; value: string; tone?: 'ok' | 'wa' | 'ko' };
export type ReportLine = { name: string; sub: string; amount: string; /** Ajoutée pendant cette exécution (quand « Toutes » est montré). */ added?: boolean; n?: number };
export type ReportVerdict = { level: 'bon' | 'surveiller' | 'hors'; label: string; text: string };

/** Ce qui a changé depuis le dernier rapport envoyé. Absent quand rien n'a changé. */
export type ReportChanges = {
  since: string;
  items: { kind: 'added' | 'modified' | 'deleted'; name: string; amount: string; was?: string; sub?: string }[];
  net: string;
  netTone: 'ok' | 'wa' | 'ko';
  fromTo: string;
};

export type ListReportModel = {
  title: string;
  dateLabel: string;
  meta: string;
  total: string;
  /** Intitulé au-dessus du total (« TOTAL DE LA SÉANCE »). */
  totalLabel?: string;
  refLabel?: string;
  refSub?: string;
  percent: number;
  /** Les repères : budget, solde, rythme, requis… N'apparaissent que s'ils ont un sens. */
  facts?: ReportFact[];
  changes?: ReportChanges;
  /** L'appréciation de l'exécution. */
  verdict?: ReportVerdict;
  /** « il y a 3 jours » depuis le dernier rapport. */
  since?: string;
  /** « 3 ajoutées · 12 au total ». */
  counts?: string;
  tiles?: { label: string; value: string }[];
  lines: ReportLine[];
  linesLabel?: string;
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

export function paperHeader(choice: PaperChoice) {
  if (choice.paper === 'marine') return `<div class="band navy"><img src="${LOGO_MARINE}" alt="Ling"></div>`;
  if (choice.paper === 'sobre') return `<div class="sober"><img src="${LOGO_EMBLEME}" alt=""><div><b>Ling</b><small>RÉUSSIR TOUT SIMPLEMENT</small></div></div>`;
  if (choice.paper === 'mien') {
    const logo = choice.logoUri ? `<img class="mine" src="${esc(choice.logoUri)}" alt="">` : `<div class="mine-name">${esc(choice.name || 'Votre logo')}</div>`;
    return `<div class="mylogo">${logo}${choice.logoUri && choice.name ? `<div class="mine-name">${esc(choice.name)}</div>` : ''}<div class="by">by <img src="${LOGO_EMBLEME}" alt=""> Ling · Réussir tout simplement</div></div><div class="edge"></div>`;
  }
  return `<div class="band cream"><img src="${LOGO_CLAIR}" alt="Ling"></div><div class="edge"></div>`;
}

const VERDICT_COLOR = { bon: '#1E9E6A', surveiller: '#C98412', hors: '#C0392B' } as const;
const VERDICT_CANVAS = { bon: '#37D399', surveiller: '#F5B544', hors: '#FF6B7A' } as const;
const TONE_COLOR = { ok: '#1E9E6A', wa: '#C98412', ko: '#C0392B' } as const;
const TONE_CANVAS = { ok: '#37D399', wa: '#F5B544', ko: '#FF6B7A' } as const;

/** Les lignes se coupent en pages : la 1re porte l'en-tête et les repères, les suivantes seulement des lignes. */
function pageLines(lines: ReportLine[], first: number, next: number) {
  const pages: ReportLine[][] = [lines.slice(0, first)];
  for (let i = first; i < lines.length; i += next) pages.push(lines.slice(i, i + next));
  return pages;
}

export function buildListReportHtml(model: ListReportModel, choice: PaperChoice) {
  const rich = !!(model.facts?.length || model.verdict || model.since || model.counts);
  const pages = pageLines(model.lines, rich ? Math.max(2, 7 - (model.changes ? Math.min(model.changes.items.length, 8) + 2 : 0)) : 10, 22);
  const mixed = model.lines.some((l) => l.added) && model.lines.some((l) => !l.added);
  const row = (l: ReportLine) => `<tr${mixed && !l.added ? ' class="old"' : ''}><td class="n">${l.n ?? ''}</td><td>${esc(l.name)}${mixed && l.added ? ' <em>● ajoutée</em>' : ''}</td><td class="s">${esc(l.sub)}</td><td class="r">${esc(l.amount)}</td></tr>`;
  const css = `<style>
@page{size:A4;margin:0}*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:${NAVY};background:#fff}
.a4{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always}.a4:last-child{page-break-after:auto}
.band{padding:10mm 16mm;display:flex;align-items:center}.band img{height:16mm}
.band.cream{background:#FBF6EA}.band.navy{background:${NAVY}}
.edge{height:1.2mm;background:linear-gradient(90deg,#F8DC91,#EDBB5A,#DFA23C)}
.sober{display:flex;gap:3mm;align-items:center;padding:10mm 16mm 0}.sober img{height:9mm}.sober b{display:block;font-size:12pt}.sober small{font-size:6.5pt;letter-spacing:.12em;color:#6A7590}
.mylogo{display:flex;flex-direction:column;align-items:center;padding:9mm 16mm 5mm;gap:2mm}.mine{max-height:20mm;max-width:70mm}.mine-name{font-size:15pt;font-weight:800}
.by{font-size:7.5pt;color:#6A7590;display:flex;gap:1.5mm;align-items:center}.by img{height:4mm}
.paper{padding:9mm 16mm 0}.eyebrow{font-size:8pt;font-weight:800;letter-spacing:.14em;color:${GOLD}}
h2{font-size:22pt;margin:2mm 0 1mm}.meta{font-size:9.5pt;color:#6A7590}.rule{height:.4mm;background:${GOLD};width:30mm;margin:4mm 0}
.tl{font-size:7.5pt;letter-spacing:.12em;color:#6A7590;font-weight:800}
.tot{display:flex;justify-content:space-between;align-items:flex-end}.tot b{font-size:34pt;line-height:1.05}.tot span{font-size:8.5pt;font-weight:700;color:#6A7590;text-align:right;line-height:1.5}
.bar{height:2.2mm;background:#ECE6D8;border-radius:2mm;margin:3mm 0 4mm;overflow:hidden}.bar i{display:block;height:100%;background:${GOLD}}
.facts{border:.3mm solid #E3DCCB;border-radius:3mm;padding:1mm 4mm;margin-top:3mm}.facts div{display:flex;justify-content:space-between;padding:2mm 0;border-top:.3mm solid #EFE9DA;font-size:10pt;font-weight:700}.facts div:first-child{border-top:0}.facts span:first-child{color:#6A7590;font-weight:600}
.chgs{border:.3mm solid ${GOLD};border-radius:3mm;padding:2mm 4mm;margin-top:3mm}.chgs .h{display:flex;justify-content:space-between;font-size:7.5pt;letter-spacing:.12em;color:#6A7590;font-weight:800;padding:1mm 0 1.5mm}.chgs .h i{font-style:normal;letter-spacing:0;font-weight:600}.chgs .r{display:flex;gap:3mm;align-items:center;padding:1.6mm 0;border-top:.3mm solid #EFE9DA;font-size:10pt;font-weight:700}.chgs .r b{width:5mm;height:5mm;border-radius:1.4mm;display:grid;place-items:center;color:#fff;font-size:9pt}.chgs .r span{flex:1}.chgs .r em{font-style:normal;font-weight:800}.chgs .r small{display:block;color:#6A7590;font-weight:500;font-size:8pt}.chgs .r s{color:#6A7590;font-weight:500;font-size:8.5pt;margin-right:2mm}.chgs .net{display:flex;justify-content:space-between;border-top:.5mm solid ${NAVY};padding-top:1.6mm;margin-top:.5mm;font-size:10pt;font-weight:800}.chgs .fr{font-size:8pt;color:#6A7590;margin-top:.8mm}
.verdict{display:flex;gap:4mm;align-items:center;border:.3mm solid #E3DCCB;border-radius:3mm;padding:3mm 4mm;margin-top:3mm;font-size:9.5pt;line-height:1.4}.verdict b{white-space:nowrap;border-radius:5mm;padding:1mm 3.5mm;font-size:9pt;color:#fff}
.two{display:flex;gap:3mm;margin-top:3mm}.two div{flex:1;border:.3mm solid #E3DCCB;border-radius:3mm;padding:2.5mm 4mm}.two i{display:block;font-style:normal;font-size:7pt;letter-spacing:.1em;color:#6A7590;font-weight:800}.two b{font-size:11pt}
.lab{font-size:7.5pt;letter-spacing:.12em;color:#6A7590;font-weight:800;margin:6mm 0 1mm}
table{width:100%;border-collapse:collapse}td{padding:2.4mm 1mm;border-bottom:.3mm solid #E9E3D3;font-size:10.5pt;font-weight:600}td.n{width:7mm;color:#A58A3D;font-size:8.5pt;font-weight:800}td.s{color:#6A7590;font-size:9pt;font-weight:500}td.r{text-align:right;font-weight:800}
td em{font-style:normal;color:${GOLD};font-size:8pt;font-weight:800}tr.old td{color:#8A93A8}
tr.sum td{border-bottom:none;border-top:.6mm solid ${NAVY};font-weight:800;font-size:12pt}tr{break-inside:avoid}
.obs{margin-top:5mm;padding:4mm;border-left:1.2mm solid ${GOLD};background:#FBF6EA;font-size:10pt}.obs b{display:block;font-size:7pt;letter-spacing:.12em;color:#6A7590;margin-bottom:1mm}
.cont{display:flex;justify-content:space-between;align-items:baseline;padding:12mm 16mm 0;font-size:10pt;font-weight:800}.cont span{font-size:8.5pt;color:#6A7590;font-weight:600}
.ft{position:absolute;bottom:8mm;left:16mm;right:16mm;display:flex;justify-content:space-between;font-size:7.5pt;color:#6A7590;border-top:.3mm solid #E3DCCB;padding-top:2mm}
</style>`;
  const N = pages.length;
  const foot = (i: number) => `<div class="ft"><span>Ling · Réussir tout simplement</span><span>${esc(model.dateLabel)}${N > 1 ? ` · page ${i + 1}/${N}` : ''}</span></div>`;
  const sum = `<tr class="sum"><td></td><td>Total</td><td></td><td class="r">${esc(model.linesTotal)}</td></tr>`;
  const note = model.note ? `<div class="obs"><b>OBSERVATION</b>${esc(model.note)}</div>` : '';
  const body = pages.map((ls, i) => {
    const last = i === N - 1;
    if (i === 0) {
      const facts = model.facts?.length ? `<div class="facts">${model.facts.map((f) => `<div><span>${esc(f.label)}</span><span${f.tone ? ` style="color:${TONE_COLOR[f.tone]}"` : ''}>${esc(f.value)}</span></div>`).join('')}</div>` : '';
      const KC = { added: '#1E9E6A', modified: '#C98412', deleted: '#C0392B' } as const;
      const KS = { added: '+', modified: '≠', deleted: '−' } as const;
      const chItems = model.changes?.items.slice(0, 8) ?? [];
      const chMore = (model.changes?.items.length ?? 0) - chItems.length;
      const chg = model.changes ? `<div class="chgs"><div class="h"><span>CE QUI A CHANGÉ</span><i>${esc(model.changes.since)}</i></div>${chItems.map((c) => `<div class="r"><b style="background:${KC[c.kind]}">${KS[c.kind]}</b><span${c.kind === 'deleted' ? ' style="text-decoration:line-through;color:#6A7590"' : ''}>${esc(c.name)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span><em style="color:${KC[c.kind]}">${c.was ? `<s>${esc(c.was)}</s>` : ''}${esc(c.amount)}</em></div>`).join('')}${chMore > 0 ? `<div class="r"><span class="mu">… ${chMore} autre${chMore > 1 ? 's' : ''} changement${chMore > 1 ? 's' : ''}</span></div>` : ''}<div class="net"><span>Variation du total</span><span style="color:${TONE_COLOR[model.changes.netTone]}">${esc(model.changes.net)}</span></div><div class="fr">${esc(model.changes.fromTo)}</div></div>` : '';
      const verdict = model.verdict ? `<div class="verdict"><b style="background:${VERDICT_COLOR[model.verdict.level]}">${esc(model.verdict.label)}</b><span>${esc(model.verdict.text)}</span></div>` : '';
      const two = model.since || model.counts ? `<div class="two">${model.since ? `<div><i>DERNIER RAPPORT</i><b>${esc(model.since)}</b></div>` : ''}${model.counts ? `<div><i>LIGNES</i><b>${esc(model.counts)}</b></div>` : ''}</div>` : '';
      return `<div class="a4">${paperHeader(choice)}<div class="paper">
<div class="eyebrow">RAPPORT D’EXÉCUTION</div><h2>${esc(model.title)}</h2><div class="meta">${esc(model.meta)}</div><div class="rule"></div>
<div class="tl">${esc(model.totalLabel ?? 'TOTAL')}</div>
<div class="tot"><b>${esc(model.total)}</b>${model.refLabel ? `<span>${esc(model.refLabel)}<br>${esc(model.refSub ?? '')}</span>` : ''}</div>
${model.refLabel ? `<div class="bar"><i style="width:${Math.max(0, Math.min(100, model.percent))}%"></i></div>` : '<div style="height:3mm"></div>'}
${chg}${facts}${verdict}${two}
<div class="lab">${esc(model.linesLabel ?? 'LES LIGNES DE CETTE EXÉCUTION')}</div>
<table>${ls.map(row).join('')}${last ? sum : ''}</table>${last ? note : ''}
</div>${foot(i)}</div>`;
    }
    return `<div class="a4"><div class="cont"><b>${esc(model.title)}</b><span>suite · page ${i + 1}/${N}</span></div><div class="paper" style="padding-top:5mm"><table>${ls.map(row).join('')}${last ? sum : ''}</table>${last ? note : ''}</div>${foot(i)}</div>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(model.title)}</title>${css}</head><body>${body}</body></html>`;
}

/* ---------- Image 9:16 à publier (web) : 1080 × 1920 ---------- */
const W = 1080;
const H = 1920;
const FONT = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width > maxW && cur) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out.slice(0, maxLines);
}

export async function renderListReportImages(model: ListReportModel): Promise<Blob[]> {
  const emblem = await loadImage(LOGO_EMBLEME);
  const mixed = model.lines.some((l) => l.added) && model.lines.some((l) => !l.added);
  const ROW = 84;
  const BOTTOM = 1770;
  const canvasOf = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('L’image ne peut pas être créée.');
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#122046'); bg.addColorStop(0.45, '#0A1530'); bg.addColorStop(1, '#070D1A');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    return { canvas, ctx };
  };
  const gold = (ctx: CanvasRenderingContext2D) => {
    const g = ctx.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, '#F8DC91'); g.addColorStop(0.55, '#EDBB5A'); g.addColorStop(1, '#DFA23C');
    return g;
  };
  const header = (ctx: CanvasRenderingContext2D, label: string) => {
    let x = 70;
    if (emblem) { ctx.drawImage(emblem, x, 96, 84, 84); x += 104; }
    ctx.fillStyle = gold(ctx); ctx.font = `800 52px ${FONT}`; ctx.fillText('LING', x, 142);
    ctx.fillStyle = '#EDBB5A'; ctx.font = `600 20px ${FONT}`; ctx.fillText('RÉUSSIR TOUT SIMPLEMENT', x, 176);
    ctx.textAlign = 'right'; ctx.fillStyle = '#9AA7C0'; ctx.font = `600 26px ${FONT}`; ctx.fillText(label, W - 70, 142); ctx.textAlign = 'left';
  };
  const rows = (ctx: CanvasRenderingContext2D, ls: ReportLine[], y0: number) => {
    let y = y0;
    ls.forEach((l) => {
      ctx.fillStyle = l.added === false ? '#16254a' : '#2a2410';
      ctx.beginPath(); ctx.arc(94, y - 12, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = l.added === false ? '#6D7A97' : '#E7B93B'; ctx.font = `800 22px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(String(l.n ?? ''), 94, y - 4); ctx.textAlign = 'left';
      ctx.fillStyle = mixed && l.added === false ? '#8A96B0' : '#F4EFE4'; ctx.font = `700 36px ${FONT}`;
      ctx.fillText(fit(ctx, l.name, 620), 140, y);
      if (l.sub) { ctx.fillStyle = '#8E9AB5'; ctx.font = `600 22px ${FONT}`; ctx.fillText(fit(ctx, l.sub, 620), 140, y + 28); }
      ctx.textAlign = 'right'; ctx.fillStyle = mixed && l.added === false ? '#8A96B0' : '#F4EFE4'; ctx.font = `800 38px ${FONT}`; ctx.fillText(l.amount, W - 70, y); ctx.textAlign = 'left';
      ctx.strokeStyle = '#1E2D5A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(70, y + 40); ctx.lineTo(W - 70, y + 40); ctx.stroke();
      y += ROW;
    });
    return y;
  };

  /* Page 1 : en-tête, total, repères, appréciation, premières lignes. */
  const pages: { ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement; lastY: number }[] = [];
  const first = canvasOf();
  const c = first.ctx;
  header(c, model.dateLabel);
  c.fillStyle = '#F4EFE4'; c.font = `800 60px ${FONT}`; c.fillText(fit(c, model.title, W - 140), 70, 290);
  c.fillStyle = '#8E9AB5'; c.font = `600 28px ${FONT}`;
  c.fillText(fit(c, [model.meta, model.since].filter(Boolean).join(' · '), W - 140), 70, 336);
  c.fillStyle = '#8E9AB5'; c.font = `800 24px ${FONT}`; c.fillText(model.totalLabel ?? 'TOTAL', 70, 420);
  let fs = 150;
  c.font = `800 ${fs}px ${FONT}`;
  while (c.measureText(model.total).width > W - 140 && fs > 60) { fs -= 6; c.font = `800 ${fs}px ${FONT}`; }
  c.fillStyle = gold(c); c.fillText(model.total, 70, 420 + fs * 0.92);
  let y = 420 + fs * 0.92 + 44;
  if (model.refLabel) {
    c.fillStyle = '#15224A'; c.fillRect(70, y, W - 140, 18);
    c.fillStyle = gold(c); c.fillRect(70, y, ((W - 140) * Math.max(0, Math.min(100, model.percent))) / 100, 18);
    c.fillStyle = '#9AA7C0'; c.font = `800 24px ${FONT}`; c.fillText(model.refLabel, 70, y + 56);
    c.textAlign = 'right'; c.fillText(model.refSub ?? '', W - 70, y + 56); c.textAlign = 'left';
    y += 96;
  }
  if (model.changes) {
    const KC = { added: '#37D399', modified: '#F5B544', deleted: '#FF6B7A' } as const;
    const KS = { added: '+', modified: '≠', deleted: '−' } as const;
    c.fillStyle = '#E7B93B'; c.font = `800 24px ${FONT}`; c.fillText('CE QUI A CHANGÉ', 70, y + 30);
    c.textAlign = 'right'; c.fillStyle = '#8E9AB5'; c.font = `600 24px ${FONT}`; c.fillText(model.changes.since, W - 70, y + 30); c.textAlign = 'left';
    y += 50;
    const shownCh = model.changes.items.slice(0, 5);
    shownCh.forEach((ch) => {
      c.strokeStyle = '#1E2D5A'; c.lineWidth = 2; c.beginPath(); c.moveTo(70, y); c.lineTo(W - 70, y); c.stroke();
      c.fillStyle = KC[ch.kind]; c.beginPath(); c.roundRect(70, y + 16, 40, 40, 10); c.fill();
      c.fillStyle = '#0A1530'; c.font = `900 28px ${FONT}`; c.textAlign = 'center'; c.fillText(KS[ch.kind], 90, y + 46); c.textAlign = 'left';
      c.fillStyle = ch.kind === 'deleted' ? '#8A96B0' : '#F4EFE4'; c.font = `700 32px ${FONT}`;
      c.fillText(fit(c, ch.name, 560), 130, y + 46);
      c.textAlign = 'right'; c.fillStyle = KC[ch.kind]; c.font = `800 32px ${FONT}`; c.fillText(ch.amount, W - 70, y + 46); c.textAlign = 'left';
      y += 72;
    });
    const hidden = model.changes.items.length - shownCh.length;
    if (hidden > 0) { c.fillStyle = '#8E9AB5'; c.font = `600 26px ${FONT}`; c.fillText(`… ${hidden} autre${hidden > 1 ? 's' : ''} changement${hidden > 1 ? 's' : ''}`, 70, y + 36); y += 54; }
    c.strokeStyle = '#F4EFE4'; c.lineWidth = 3; c.beginPath(); c.moveTo(70, y); c.lineTo(W - 70, y); c.stroke();
    c.fillStyle = '#F4EFE4'; c.font = `800 30px ${FONT}`; c.fillText('Variation du total', 70, y + 46);
    c.textAlign = 'right'; c.fillStyle = TONE_CANVAS[model.changes.netTone]; c.fillText(model.changes.net, W - 70, y + 46); c.textAlign = 'left';
    y += 90;
  }
  (model.facts ?? []).slice(0, 4).forEach((f) => {
    c.strokeStyle = '#1E2D5A'; c.lineWidth = 2; c.beginPath(); c.moveTo(70, y); c.lineTo(W - 70, y); c.stroke();
    c.fillStyle = '#8E9AB5'; c.font = `600 30px ${FONT}`; c.fillText(f.label, 70, y + 48);
    c.textAlign = 'right'; c.fillStyle = f.tone ? TONE_CANVAS[f.tone] : '#F4EFE4'; c.font = `800 34px ${FONT}`; c.fillText(f.value, W - 70, y + 48); c.textAlign = 'left';
    y += 70;
  });
  if (model.verdict) {
    y += 22;
    const col = VERDICT_CANVAS[model.verdict.level];
    c.font = `800 28px ${FONT}`;
    const lw = c.measureText(model.verdict.label).width + 48;
    c.fillStyle = col; c.beginPath(); c.roundRect(70, y, lw, 52, 26); c.fill();
    c.fillStyle = '#0A1530'; c.fillText(model.verdict.label, 94, y + 36);
    c.fillStyle = '#B8C2DA'; c.font = `600 28px ${FONT}`;
    wrap(c, model.verdict.text, W - 140, 2).forEach((t, i) => c.fillText(t, 70, y + 100 + i * 38));
    y += 100 + 38 * Math.min(2, wrap(c, model.verdict.text, W - 140, 2).length) + 10;
  }
  if (model.counts) { c.fillStyle = '#8E9AB5'; c.font = `700 26px ${FONT}`; c.fillText(model.counts, 70, y + 36); y += 60; }
  c.fillStyle = '#8E9AB5'; c.font = `800 22px ${FONT}`; c.fillText(model.linesLabel ?? 'LES LIGNES DE CETTE EXÉCUTION', 70, y + 40);
  y += 96;
  const cap1 = Math.max(0, Math.floor((BOTTOM - y) / ROW));
  const rest: ReportLine[][] = [];
  const firstLines = model.lines.slice(0, cap1);
  for (let i = cap1; i < model.lines.length; i += Math.floor((BOTTOM - 290) / ROW)) rest.push(model.lines.slice(i, i + Math.floor((BOTTOM - 290) / ROW)));
  const total = 1 + rest.length;
  const endY = rows(c, firstLines, y);
  pages.push({ ctx: c, canvas: first.canvas, lastY: endY });
  rest.forEach((ls, i) => {
    const pg = canvasOf();
    header(pg.ctx, `${model.dateLabel} · suite`);
    pg.ctx.fillStyle = '#F4EFE4'; pg.ctx.font = `800 46px ${FONT}`; pg.ctx.fillText(fit(pg.ctx, model.title, W - 140), 70, 270);
    const e = rows(pg.ctx, ls, 350);
    pages.push({ ...pg, lastY: e });
    void i;
  });
  const blobs: Blob[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const { ctx, canvas, lastY } = pages[i];
    if (i === pages.length - 1) {
      ctx.strokeStyle = '#F4EFE4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(70, lastY - 30); ctx.lineTo(W - 70, lastY - 30); ctx.stroke();
      ctx.fillStyle = '#8E9AB5'; ctx.font = `800 26px ${FONT}`; ctx.fillText('TOTAL', 70, lastY + 14);
      ctx.textAlign = 'right'; ctx.fillStyle = '#F4EFE4'; ctx.font = `800 40px ${FONT}`; ctx.fillText(model.linesTotal, W - 70, lastY + 14); ctx.textAlign = 'left';
      if (model.note) { ctx.fillStyle = '#9AA7C0'; ctx.font = `italic 500 26px ${FONT}`; ctx.fillText(fit(ctx, model.note, W - 140), 70, lastY + 70); }
    }
    ctx.textAlign = 'center'; ctx.fillStyle = '#7F8CA8'; ctx.font = `600 22px ${FONT}`;
    ctx.fillText(`RÉUSSIR TOUT SIMPLEMENT${total > 1 ? `  ·  ${i + 1}/${total}` : ''}`, W / 2, H - 80); ctx.textAlign = 'left';
    blobs.push(await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image indisponible.'))), 'image/png')));
  }
  return blobs;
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
    const blobs = await renderListReportImages(model);
    const files = blobs.map((blob, i) => new File([blob], `${name}${blobs.length > 1 ? ` ${i + 1}` : ''}.png`, { type: 'image/png' }));
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files }) && navigator.share) await navigator.share({ files, title: model.title });
    else files.forEach((file, i) => {
      setTimeout(() => {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, i * 300);
    });
  }
  if (format !== 'image') {
    const Print = await import('expo-print');
    await Print.printAsync({ html });
  }
}

/* ---------- Devis / liste de besoin en PDF ---------- */
export function buildQuoteHtml(quote: Quote, choice: PaperChoice) {
  const n = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '.');
  const besoin = false; /* les valeurs des lignes se montrent aussi dans une liste de besoin */
  const sub = quoteTotal(quote.lines);
  const vat = Math.round((sub * quote.vatPercent) / 100);
  const head = besoin ? `<tr><th>Désignation</th><th class="r">Quantité</th></tr>` : `<tr><th>Désignation</th><th class="r">Qté</th><th class="r">P.U.</th><th class="r">Total</th></tr>`;
  const rows = quote.lines.map((l) => (besoin
    ? `<tr><td>${esc(l.name)}</td><td class="r">${l.quantity}</td></tr>`
    : `<tr><td>${esc(l.name)}</td><td class="r s">${l.quantity}</td><td class="r s">${n(l.unitPrice)}</td><td class="r">${n(l.quantity * l.unitPrice)}</td></tr>`)).join('');
  const sums = besoin ? '' : `<tr class="sum"><td colspan="3">Sous-total</td><td class="r">${n(sub)}</td></tr>
<tr class="sum"><td colspan="3" class="s">TVA${quote.vatPercent ? ` ${quote.vatPercent} %` : ''}</td><td class="r s">${quote.vatPercent ? n(vat) : '—'}</td></tr>
<tr class="sum big"><td colspan="3">Total à régler</td><td class="r">${n(sub + vat)} ${esc(quote.currency)}</td></tr>`;
  const html = buildListReportHtml({ title: quote.title, dateLabel: quote.issuedAt, meta: '', total: '', percent: 0, tiles: [], lines: [], linesTotal: '' }, choice);
  const style = html.slice(html.indexOf('<style>'), html.indexOf('</style>') + 8);
  const extra = '<style>.two{display:flex;gap:4mm;margin-top:5mm}.box{flex:1;border:.3mm solid #E3DCCB;border-radius:3mm;padding:3mm 4mm}.box i{display:block;font-style:normal;font-size:7pt;letter-spacing:.1em;color:#6A7590;font-weight:800}.box b{display:block;font-size:12pt}.box span{font-size:9pt;color:#6A7590}th{text-align:left;font-size:8pt;color:#6A7590;padding:2mm 1mm;border-bottom:.4mm solid #0A1530}th.r{text-align:right}tr.big td{font-size:14pt}.cond{margin-top:7mm;font-size:9pt;color:#44506A}.cond b{display:block;font-size:7pt;letter-spacing:.12em;color:#6A7590}.sign{display:flex;gap:10mm;margin-top:14mm;font-size:8.5pt;color:#6A7590}.sign div{flex:1;border-top:.3mm solid #0A1530;padding-top:2mm}</style>';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${besoin ? 'Liste de besoin' : 'Devis'} ${esc(quote.number)}</title>${style}${extra}</head><body><div class="a4">${paperHeader(choice)}<div class="paper">
<div class="eyebrow">${besoin ? 'LISTE DE BESOIN' : 'DEVIS'} N° ${esc(quote.number)}</div><h2>${esc(quote.title)}</h2>
<div class="two"><div class="box"><i>ÉMIS LE</i><b>${esc(quote.issuedAt)}</b><span>Valable ${quote.validityDays} jours</span></div>
<div class="box"><i>DESTINATAIRE</i><b>${esc(quote.recipientName || '—')}</b><span>${esc(quote.recipientContact)}</span></div></div>
<div class="lab">${besoin ? 'CE DONT ON A BESOIN' : 'DÉTAIL DE LA PROPOSITION'}</div><table>${head}${rows}${sums}</table>
${quote.conditions ? `<div class="cond"><b>CONDITIONS</b>${esc(quote.conditions)}</div>` : ''}
<div class="sign"><div>Pour ${esc(quote.recipientName || 'le destinataire')} — date et signature</div><div>Pour ${esc(quote.issuerName || 'l’émetteur')}</div></div>
</div><div class="ft"><span>Ling · Réussir tout simplement</span><span>${besoin ? 'Liste' : 'Devis'} ${esc(quote.number)}</span></div></div></body></html>`;
}

export async function shareQuote(quote: Quote, choice: PaperChoice, form: 'pdf+lien' | 'pdf' | 'lien', link: string): Promise<void> {
  const text = `${quote.kind === 'besoin' ? 'Liste de besoin' : 'Devis'} ${quote.number} — ${quote.title}\n${link}`;
  const html = buildQuoteHtml(quote, choice);
  if (form !== 'lien') {
    if (Platform.OS === 'web') {
      const Print = await import('expo-print');
      if (form === 'pdf+lien' && navigator.clipboard?.writeText) await navigator.clipboard.writeText(link).catch(() => undefined);
      await Print.printAsync({ html });
      return;
    }
    const Print = await import('expo-print');
    const { uri } = await Print.printToFileAsync({ html });
    const Sharing = await import('expo-sharing');
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: text, UTI: 'com.adobe.pdf' });
    if (form === 'pdf+lien') await Share.share({ message: text });
    return;
  }
  if (Platform.OS === 'web') {
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
    if (nav.share) { await nav.share({ title: quote.title, text, url: link }); return; }
    await navigator.clipboard.writeText(link);
    return;
  }
  await Share.share({ message: text });
}
