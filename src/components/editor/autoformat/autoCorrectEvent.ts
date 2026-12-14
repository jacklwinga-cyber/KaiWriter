/** Opens AutoCorrect Options (from the Review tab or Tell Me). */
export const OPEN_AUTOCORRECT_EVENT = 'kaiwriter-open-autocorrect';
export const openAutoCorrectOptions = () => window.dispatchEvent(new Event(OPEN_AUTOCORRECT_EVENT));
