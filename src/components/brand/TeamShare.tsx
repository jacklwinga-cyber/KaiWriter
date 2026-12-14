import { useState } from 'react';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { describeChanges, editedLocally, olderThanMine, type BrandPack } from '../../lib/brand/brandShare';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Saving a profile as a team file: who is publishing it and what changed. */
export function ShareForm({ profile, onSave, onCancel }: { profile: BrandProfile; onSave: (publisher: string, note: string) => void; onCancel: () => void }) {
  const [publisher, setPublisher] = useState(() => { try { return localStorage.getItem('kaiwriter-brand-publisher') ?? ''; } catch { return ''; } });
  const [note, setNote] = useState('');
  const templates = profile.templates.filter((t) => t.kind === 'design').length;
  return (
    <div className="kw-brand-share" role="group" aria-label="Share with team">
      <p className="kw-brand-hint">Saves “{profile.name}” as a file to send to your team, with its logos, colours, fonts, details, images, guidelines and templates{templates ? ` (including the ${templates} design ${templates === 1 ? 'template' : 'templates'})` : ''}. When they open a newer file from you, KaiWriter updates their copy and shows what changed.</p>
      <label>Your name (optional)<input value={publisher} maxLength={100} onChange={(e) => setPublisher(e.target.value)} /></label>
      <label>What changed (optional)<textarea rows={2} maxLength={1000} value={note} placeholder="For example: new secondary colour and updated phone number" onChange={(e) => setNote(e.target.value)} /></label>
      <div className="kw-brand-row">
        <button type="button" className="kw-brand-primary" onClick={() => { try { localStorage.setItem('kaiwriter-brand-publisher', publisher.trim()); } catch { /* optional */ } onSave(publisher, note); }}>Save team file</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Opening a team file for a profile this device already has. */
export function UpdateReview({ mine, pack, onUpdate, onKeepBoth, onCancel }: { mine: BrandProfile; pack: BrandPack; onUpdate: () => void; onKeepBoth: () => void; onCancel: () => void }) {
  const changes = describeChanges(mine, pack.profile);
  const editedSince = editedLocally(mine, pack);
  const older = olderThanMine(mine, pack);
  return (
    <div className="kw-brand-share kw-brand-review" role="dialog" aria-label="Update brand profile">
      <h4>Update “{mine.name}”?</h4>
      <p className="kw-brand-hint">This file{pack.publisher ? ` from ${pack.publisher}` : ''} was saved on {when(pack.publishedAt)}.{pack.note ? ` Note: “${pack.note}”` : ''}</p>
      {changes.length ? <ul aria-label="Changes">{changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="kw-brand-hint">It is the same as your copy.</p>}
      {older && changes.length > 0 && <p className="kw-brand-warn" role="alert">This file is older than the team file your copy came from (saved {when(mine.teamFile!.publishedAt)}). Updating would go back to the older version.</p>}
      {editedSince && changes.length > 0 && <p className="kw-brand-warn" role="alert">Your copy was changed on this device ({when(mine.updatedAt)}). Updating replaces those changes; choose “Keep both” to keep them.</p>}
      <p className="kw-brand-hint">Designs you made with this brand stay linked to it either way.</p>
      <div className="kw-brand-row">
        <button type="button" className="kw-brand-primary" disabled={!changes.length} onClick={onUpdate}>Update my copy</button>
        <button type="button" onClick={onKeepBoth}>Keep both</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
