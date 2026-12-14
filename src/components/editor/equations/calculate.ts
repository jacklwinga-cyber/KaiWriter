/** Works out an expression in the calculator's worker (stopped after 4 seconds). */
import type { MathAnswer } from '../../../lib/mathematics';

export function calculateExpression(expression: string): Promise<MathAnswer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../../lib/mathematics.worker.ts', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => { worker.terminate(); reject(new Error('This calculation took too long.')); }, 4000);
    worker.onmessage = (e: MessageEvent<{ result?: MathAnswer; error?: string }>) => {
      clearTimeout(timer); worker.terminate();
      if (e.data.result) resolve(e.data.result); else reject(new Error(e.data.error || 'Could not work this out.'));
    };
    worker.onerror = () => { clearTimeout(timer); worker.terminate(); reject(new Error('The calculator could not start.')); };
    worker.postMessage({ mode: 'expression', expression, a: '', b: '', c: '', values: '', from: 'm', to: 'cm' });
  });
}

/** "= 8.75" in LaTeX for a calculator answer. */
export function answerLatex(answer: string): string {
  return answer.replace(/\*/g, '\\cdot ').replace(/\bpi\b/g, '\\pi ').replace(/\bi\b/g, 'i');
}
