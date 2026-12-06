/**
 * Insert ▸ Date & Time: Word's date-time pictures (the \@ switch of a DATE
 * field), so a format reads the same in KaiWriter and in Word.
 */

/** Word's Date and Time formats (English). */
export const DATE_FORMATS = [
  'M/d/yyyy',
  'dddd, MMMM d, yyyy',
  'MMMM d, yyyy',
  'M/d/yy',
  'yyyy-MM-dd',
  'd-MMM-yy',
  'M.d.yyyy',
  'MMM. d, yy',
  'd MMMM yyyy',
  'MMMM yy',
  'MMM-yy',
  'M/d/yyyy h:mm AM/PM',
  'M/d/yyyy h:mm:ss AM/PM',
  'h:mm AM/PM',
  'h:mm:ss AM/PM',
  'HH:mm',
  'HH:mm:ss',
];

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** A date written with a Word date-time picture ("dddd, MMMM d, yyyy", "h:mm AM/PM"…). */
export function formatWordDate(date: Date, picture: string): string {
  const tokens = /'[^']*'|AM\/PM|am\/pm|A\/P|a\/p|dddd|ddd|dd|d|MMMM|MMM|MM|M|yyyy|yy|HH|H|hh|h|mm|m|ss|s/g;
  const hour12 = date.getHours() % 12 || 12;
  return picture.replace(tokens, (t) => {
    switch (t) {
      case 'dddd': return DAYS[date.getDay()];
      case 'ddd': return DAYS[date.getDay()].slice(0, 3);
      case 'dd': return pad(date.getDate());
      case 'd': return String(date.getDate());
      case 'MMMM': return MONTHS[date.getMonth()];
      case 'MMM': return MONTHS[date.getMonth()].slice(0, 3);
      case 'MM': return pad(date.getMonth() + 1);
      case 'M': return String(date.getMonth() + 1);
      case 'yyyy': return String(date.getFullYear());
      case 'yy': return pad(date.getFullYear() % 100);
      case 'HH': return pad(date.getHours());
      case 'H': return String(date.getHours());
      case 'hh': return pad(hour12);
      case 'h': return String(hour12);
      case 'mm': return pad(date.getMinutes());
      case 'm': return String(date.getMinutes());
      case 'ss': return pad(date.getSeconds());
      case 's': return String(date.getSeconds());
      case 'AM/PM': return date.getHours() < 12 ? 'AM' : 'PM';
      case 'am/pm': return date.getHours() < 12 ? 'am' : 'pm';
      case 'A/P': return date.getHours() < 12 ? 'A' : 'P';
      case 'a/p': return date.getHours() < 12 ? 'a' : 'p';
      default: return t.slice(1, -1); // 'quoted text'
    }
  });
}

/** Keeps only pictures Word and KaiWriter both read (letters, digits, spaces and common punctuation). */
export function normalizeDatePicture(v: unknown): string {
  return typeof v === 'string' && v.length <= 60 && /^[\w\s/.,:;'\-–()]*$/.test(v) && v.trim() ? v : DATE_FORMATS[0];
}

/** Whether a picture shows a time (so the field changes within a day). */
export const showsTime = (picture: string) => /[Hhms]/.test(picture.replace(/'[^']*'/g, '').replace(/MMMM|MMM/g, ''));
