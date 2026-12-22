import { Platform, Share } from 'react-native';

import { formatHumanDate } from '@/utils/date';
import { spanLabel, type Closure } from '@/utils/lingClosure';
import { OUTCOME_META } from '@/utils/lingOutcome';

export type ShareFormat = 'image' | 'pdf' | 'texte';
export type ShareParts = { facts: boolean; notes: boolean };
const esc = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const COLORS = { success: '#1F8A5F', average: '#A8700A', poor: '#C0392B' } as const;
const mention = (c: Closure) => (c.kind ? OUTCOME_META[c.kind].label : 'Terminée');
const period = (c: Closure) => `${formatHumanDate(c.start)} au ${formatHumanDate(c.end)}`;

/** Le message à partager, sans rien de plus que ce qui a été choisi. */
export function closureText(title: string, c: Closure, parts: ShareParts): string {
  return [`${title} : ${mention(c)}`, `${c.say}.`, period(c),
    ...(parts.facts ? c.widgets.map((w) => `${w.value} ${w.label.charAt(0).toLowerCase()}${w.label.slice(1)}`) : []),
    ...(parts.notes && c.notes.length ? ['', ...c.notes.slice(-8).map((n) => `${formatHumanDate(n.date)} : ${n.text}`)] : [])].join('\n');
}

export function closureHtml(title: string, c: Closure, parts: ShareParts): string {
  const line = (a: string, b: string) => `<tr><td>${esc(a)}</td><td class="r">${esc(b)}</td></tr>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:16mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:13pt/1.45 -apple-system,Inter,Arial,sans-serif;color:#14213D}.h{background:#14213D;color:#fff;border-radius:6mm;padding:10mm;text-align:center}.h i{font-style:normal;color:#F3CB6E;font-weight:700}.h h1{font-size:22pt;margin:2mm 0}.h b{display:block;color:#F3CB6E;font-size:34pt}.m{display:inline-block;border-radius:99px;padding:1.5mm 6mm;font-weight:700;background:${c.kind ? COLORS[c.kind] : '#855F05'}}h2{font-size:14pt;margin:9mm 0 2mm}table{width:100%;border-collapse:collapse}td{padding:2.6mm 0;border-top:.3mm solid #E0D8C7}.r{text-align:right;font-weight:700}</style></head><body>
<div class="h"><i>Rapport de clôture</i><h1>${esc(title)}</h1><div>${esc(period(c))}</div><b>${esc(c.value)}</b><div>${esc(c.valueLabel)}</div><p>${esc(c.say)}</p><span class="m">${mention(c)}</span></div>
${parts.facts ? `<h2>Promis et fait</h2><table>${line('Promis', c.promised)}${line('Fait', c.done)}</table><h2>Les faits</h2><table>${c.widgets.map((w) => line(w.label, w.value)).join('')}</table>${c.detail ? `<h2>${esc(c.detail.title)}</h2><table>${c.detail.lines.map((l) => line(l.label, l.value)).join('')}</table>` : ''}${c.weeks.length ? `<h2>Semaine par semaine</h2><table>${c.weeks.map((w) => line(spanLabel(w.from, w.to), w.value)).join('')}</table>` : ''}` : ''}
${parts.notes && c.notes.length ? `<h2>Observations</h2><table>${c.notes.slice(-40).map((n) => line(n.text, formatHumanDate(n.date))).join('')}</table>` : ''}</body></html>`;
}

/** Image 1080 × 1350 dessinée dans le navigateur : rien n'est envoyé ailleurs. */
async function closurePng(title: string, c: Closure, parts: ShareParts): Promise<Blob> {
  const W = 1080, H = 1350; const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'); if (!x) throw new Error('Image impossible sur cet appareil.');
  const font = (size: number, weight = 800) => { x.font = `${weight} ${size}px Inter, -apple-system, Arial, sans-serif`; };
  const box = (a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  const wrap = (text: string, width: number, max: number) => { const out: string[] = []; let line = ''; for (const word of text.split(' ')) { const next = line ? `${line} ${word}` : word; if (x.measureText(next).width > width && line) { out.push(line); line = word; } else line = next; } out.push(line); return out.length > max ? [...out.slice(0, max - 1), `${out[max - 1]}…`] : out; };
  const fit = (text: string, size: number, width: number) => { let s = size; do { font(s); s -= 4; } while (x.measureText(text).width > width && s > 24); };
  x.fillStyle = '#14213D'; x.fillRect(0, 0, W, H); x.strokeStyle = '#E7B93B'; x.lineWidth = 6; box(36, 36, W - 72, H - 72, 52); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  let y = 150; x.fillStyle = '#F3CB6E'; font(38); x.fillText('Ling terminée', W / 2, y); y += 90;
  x.fillStyle = '#fff'; font(66); for (const line of wrap(title, 880, 2)) { x.fillText(line, W / 2, y); y += 76; }
  x.fillStyle = '#D5DBE8'; font(34, 600); x.fillText(period(c), W / 2, y + 4); y += 175;
  x.fillStyle = '#F3CB6E'; fit(c.value, 170, 900); x.fillText(c.value, W / 2, y); y += 66;
  x.fillStyle = '#fff'; font(36, 700); for (const line of wrap(c.say, 860, 2)) { x.fillText(line, W / 2, y); y += 48; }
  y += 22; font(42); const label = mention(c); const lw = x.measureText(label).width + 90; x.fillStyle = c.kind ? COLORS[c.kind] : '#855F05'; box((W - lw) / 2, y, lw, 78, 39); x.fill(); x.fillStyle = '#fff'; x.fillText(label, W / 2, y + 54); y += 130;
  if (parts.facts) { const list = c.widgets.slice(0, 4); const w = 440; list.forEach((item, i) => { const a = i % 2 ? W / 2 + 14 : W / 2 - 14 - w; const b = y + Math.floor(i / 2) * 170; x.fillStyle = '#1E2F55'; box(a, b, w, 150, 28); x.fill(); x.fillStyle = '#F3CB6E'; fit(item.value, 56, w - 40); x.fillText(item.value, a + w / 2, b + 70); x.fillStyle = '#fff'; fit(item.label, 28, w - 40); x.fillText(item.label, a + w / 2, b + 118); }); }
  x.fillStyle = '#9DB0CF'; font(28, 700); x.fillText('Ling', W / 2, H - 78);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image impossible sur cet appareil.'))), 'image/png'));
}

export async function shareClosure(title: string, c: Closure, format: ShareFormat, parts: ShareParts): Promise<'shared' | 'saved' | 'copied'> {
  const text = closureText(title, c, parts);
  const name = `Cloture ${title}`.normalize('NFD').replace(/[^\w\s.-]/g, '').slice(0, 60).trim();
  if (Platform.OS !== 'web') {
    if (format === 'texte') { await Share.share({ message: text }); return 'shared'; }
    const Print = await import('expo-print'); const Sharing = await import('expo-sharing');
    const { uri } = await Print.printToFileAsync({ html: closureHtml(title, c, parts) });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' }); else await Share.share({ message: text });
    return 'shared';
  }
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { title?: string; text?: string; files?: File[] }) => Promise<void> };
  if (format === 'pdf') {
    const { openPrintWindow } = await import('@/utils/printWindow');
    openPrintWindow(closureHtml(title, c, parts)); return 'saved';
  }
  if (format === 'image') {
    const file = new File([await closurePng(title, c, parts)], `${name}.png`, { type: 'image/png' });
    if (nav.canShare?.({ files: [file] }) && nav.share) { await nav.share({ files: [file], title }); return 'shared'; }
    const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'saved';
  }
  if (nav.share) { await nav.share({ title, text }); return 'shared'; }
  await navigator.clipboard.writeText(text); return 'copied';
}
