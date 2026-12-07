import { useEffect, useState } from 'react';
import { formatWordDate, showsTime } from '../../../lib/dateFormat';

/** Today's date (or the time), kept current while the document is open. */
export function DateFieldView({ format }: { format: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), showsTime(format) ? 1000 : 60_000);
    return () => window.clearInterval(id);
  }, [format]);
  return <span title="Date field: updates automatically" style={{ background: 'color-mix(in srgb, var(--text-primary, #000) 7%, transparent)', borderRadius: 2 }}>{formatWordDate(now, format)}</span>;
}
