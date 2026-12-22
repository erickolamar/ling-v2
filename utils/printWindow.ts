/** Ouvre la fenêtre d'impression du navigateur sur une page à part : on y choisit « Enregistrer en PDF ». */
export function openPrintWindow(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = html;
  frame.onload = () => { const target = frame.contentWindow; if (!target) return; target.focus(); target.print(); setTimeout(() => frame.remove(), 60_000); };
  document.body.appendChild(frame);
}
