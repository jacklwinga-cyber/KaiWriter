/**
 * Original, curated English phrase followers. These ordinal preferences are not
 * corpus frequencies or neural predictions. No user text is retained or sent.
 * A caller must independently confirm dictionary acceptance for every candidate.
 */
const FOLLOWERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'thank': ['you'],
  'thank you': ['for', 'very', 'again'],
  'thanks': ['for', 'again'],
  'good': ['morning', 'afternoon', 'evening', 'night', 'luck'],
  'good morning': ['everyone', 'all'],
  'please': ['send', 'check', 'confirm', 'review', 'let', 'contact', 'provide'],
  'could you': ['please', 'send', 'check', 'confirm', 'help'],
  'would you': ['please', 'like', 'confirm', 'prefer'],
  'i will': ['send', 'check', 'contact', 'confirm', 'arrive', 'return'],
  'we will': ['send', 'review', 'check', 'confirm', 'contact'],
  'send the': ['invoice', 'quotation', 'estimate', 'report', 'payment', 'document'],
  'check the': ['invoice', 'report', 'payment', 'document', 'details'],
  'the invoice': ['is', 'was', 'has', 'number', 'details'],
  'the quotation': ['is', 'was', 'has'],
  'payment': ['received', 'due', 'confirmation', 'details'],
  'site': ['visit', 'inspection', 'address', 'manager'],
  'site visit': ['is', 'was', 'tomorrow'],
  'kind': ['regards', 'words', 'of'],
  'best': ['regards', 'wishes'],
  'let me': ['know', 'check', 'confirm', 'see'],
  'look forward': ['to'],
  'as soon': ['as'],
  'in the': ['morning', 'afternoon', 'evening', 'meantime'],
  'on the': ['way', 'site', 'phone', 'day'],
  'at the': ['moment', 'site', 'office', 'end'],
  'next': ['week', 'month', 'day', 'time'],
  'last': ['week', 'month', 'year', 'night'],
  'have a': ['good', 'great', 'nice', 'look'],
  'happy': ['birthday', 'new', 'to'],
  'take': ['care', 'a', 'the'],
  'get back': ['to'],
  'feel free': ['to'],
});

export function contextFollowers(previous: string): readonly string[] {
  const value = previous.trim().toLowerCase().replaceAll('’', "'");
  if (!/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*)?$/.test(value) || value.length > 80) return [];
  const direct = Object.hasOwn(FOLLOWERS, value) ? FOLLOWERS[value] : [];
  const last = value.split(' ').at(-1)!;
  const fallback = Object.hasOwn(FOLLOWERS, last) ? FOLLOWERS[last] : [];
  return [...new Set([...direct, ...fallback])];
}
