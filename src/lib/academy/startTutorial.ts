import { createPracticeDocument } from './practice';
import { tutorialById } from './tutorials';
import { writeTour } from './tour';

/** Starts a tutorial: makes a fresh practice document when it has one, then shows the first step. */
export async function startTutorial(id: string, navigate: (to: string) => void): Promise<void> {
  const t = tutorialById(id);
  if (!t) throw new Error('This tutorial is not available.');
  let docId: string | undefined;
  if (t.practice) docId = await createPracticeDocument({ id: t.id, title: t.title, practice: t.practice });
  writeTour({ tutorial: t.id, step: 0, paused: false, docId, results: {} });
  navigate(docId ? `/doc/${docId}` : '/app');
}

