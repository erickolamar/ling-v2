type OcrLine = { text: string; confidence: number };
type OcrResult = { data: { text: string; confidence: number; blocks?: { paragraphs: { lines: OcrLine[] }[] }[] } };
type OcrWorker = { recognize: (input: File, options: object, output: object) => Promise<OcrResult>; terminate: () => Promise<unknown> };
type OcrLibrary = { createWorker: (lang: string, mode: number, options: object) => Promise<OcrWorker> };

let loading: Promise<OcrLibrary> | undefined;
function loadTesseract() {
  const browser = window as Window & { Tesseract?: OcrLibrary };
  loading ??= new Promise<OcrLibrary>((resolve, reject) => {
    if (browser.Tesseract) { resolve(browser.Tesseract); return; }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
    const fail = () => { script.remove(); reject(new Error('Le moteur de lecture est indisponible.')); };
    const timeout = setTimeout(fail, 12000);
    script.onload = () => {
      clearTimeout(timeout);
      if (browser.Tesseract) resolve(browser.Tesseract);
      else fail();
    };
    script.onerror = () => { clearTimeout(timeout); fail(); };
    document.head.appendChild(script);
  }).catch((error) => { loading = undefined; throw error; });
  return loading;
}

export async function recognizeChecklistPhoto(photo: File) {
  const engine = await loadTesseract();
  const worker = await engine.createWorker('fra', 1, {
    workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
  });
  try {
    const { data } = await worker.recognize(photo, {}, { text: true, blocks: true });
    const lines = data.blocks?.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines)) ?? [];
    return { text: lines.length ? lines.map((line) => line.text.trim()).join('\n') : data.text.trim(),
      uncertain: lines.length ? lines.filter((line) => line.confidence < 75 && line.text.trim()).map((line) => line.text.trim()) :
        data.confidence < 75 ? [data.text.trim()] : [] };
  } finally {
    await worker.terminate();
  }
}
