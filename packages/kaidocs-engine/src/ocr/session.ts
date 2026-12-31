import type { Worker } from 'tesseract.js';
import { localOcrAssets, resolveOcrOptions, OCR_MAX_TOTAL_PIXELS, OCR_MAX_TEXT_BYTES, OCR_MAX_WORDS, OCR_JOB_TIMEOUT_MS, OCR_PAGE_TIMEOUT_MS, type OcrOptions, type OcrReading } from './policy';

/** A single lazy, local worker per operation. No cross-document worker or recognition cache. */
export class LocalOcrSession {
  readonly options: ReturnType<typeof resolveOcrOptions>;
  private worker?: Worker;
  private pending?: Promise<Worker>;
  private reason?: Error;
  private stopPromise: Promise<never>;
  private rejectStop!: (reason: Error) => void;
  private jobTimer: ReturnType<typeof setTimeout>;
  private pixels = 0;
  private textBytes = 0;
  private words = 0;
  private active = false;
  private signal: AbortSignal;
  private progress: (message: string) => void;
  private abort = () => this.stop(new DOMException('Text recognition cancelled.', 'AbortError'));
  constructor(signal: AbortSignal, progress: (message: string) => void, options: OcrOptions = {}) {
    this.options = resolveOcrOptions(options);
    this.signal = signal;
    this.progress = progress;
    this.stopPromise = new Promise((_, reject) => { this.rejectStop = reject; });
    void this.stopPromise.catch(() => {});
    this.jobTimer = setTimeout(() => this.stop(new Error('OCR reached the five-minute job limit. Try fewer pages.')), OCR_JOB_TIMEOUT_MS);
    signal.addEventListener('abort', this.abort, { once: true });
    if (signal.aborted) this.abort();
  }
  private terminate(worker: Worker) { void Promise.resolve().then(() => worker.terminate()).catch(() => {}); }
  private stop(reason: Error) {
    if (this.reason) return;
    this.reason = reason;
    clearTimeout(this.jobTimer);
    this.signal.removeEventListener('abort', this.abort);
    this.rejectStop(reason);
    if (this.worker) { this.terminate(this.worker); this.worker = undefined; }
  }
  check() { if (this.reason) throw this.reason; }
  async wait<T>(action: () => Promise<T>, timeoutMs = OCR_PAGE_TIMEOUT_MS): Promise<T> {
    this.check();
    const timer = setTimeout(() => this.stop(new Error('OCR timed out. Try a smaller or clearer document.')), timeoutMs);
    try {
      const result = await Promise.race([action(), this.stopPromise]);
      this.check();
      return result;
    } finally { clearTimeout(timer); }
  }
  reserveRaster(width: number, height: number, limit: number) {
    this.check();
    const pixels = width * height;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0 || pixels > limit)
      throw new Error('OCR raster is too large. Use a smaller image, crop the page or choose 200 DPI.');
    if (this.pixels + pixels > OCR_MAX_TOTAL_PIXELS) throw new Error('OCR reached the 100-megapixel job limit. Try fewer pages.');
    this.pixels += pixels;
  }
  accountText(text: string) {
    this.textBytes += new TextEncoder().encode(text).length;
    this.words += text.match(/\S+/g)?.length ?? 0;
    if (this.textBytes > OCR_MAX_TEXT_BYTES || this.words > OCR_MAX_WORDS) throw new Error('Extracted text exceeds the OCR job limit. Try fewer pages.');
  }
  private async getWorker() {
    this.check();
    if (!this.pending) {
      this.progress('Loading local English OCR…');
      const { createWorker } = await this.wait(() => import('tesseract.js'));
      this.check();
      this.pending = createWorker(this.options.language, 1, {
        ...localOcrAssets(location.href),
        errorHandler: () => this.stop(new Error('Local OCR engine failed. Check the bundled assets and try again.')),
        logger: message => {
          if (!this.reason && message.status === 'recognizing text') this.progress('Recognising text: ' + Math.round(message.progress * 100) + '%');
        },
      });
      // A worker that finishes initializing after cancellation still belongs to this job.
      void this.pending.then(worker => {
        if (this.reason) this.terminate(worker); else this.worker = worker;
      }, () => {});
    }
    return this.wait(() => this.pending!);
  }
  async recognize(image: File | HTMLCanvasElement, textLayer = false): Promise<OcrReading> {
    this.check();
    if (this.active) throw new Error('OCR pages must be processed sequentially.');
    this.active = true;
    try {
      const worker = await this.getWorker();
      const { data } = await this.wait(() => worker.recognize(image, textLayer ? { pdfTextOnly: true } : {}, { text: true, pdf: textLayer }));
      const text = data.text.trim();
      this.accountText(text);
      return { text, confidence: data.confidence, ...(textLayer && data.pdf ? { pdf: data.pdf } : {}) };
    } finally { this.active = false; }
  }
  close() { this.stop(new DOMException('OCR session closed.', 'AbortError')); }
}
