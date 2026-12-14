import type { LogoConcept } from '../../lib/brand/creative';
import type { LogoBrief } from '../../lib/brand/aiLogoIdeas';
import { AiAssist } from './AiAssist';

/** Optional AI logo directions, drawn by KaiWriter from the AI's structured choices. */
export function AiLogoIdeas({ brief, onIdeas }: { brief: LogoBrief; onIdeas: (c: LogoConcept[]) => void }) {
  return (
    <AiAssist
      summary="AI ideas (optional, uses your own API key)"
      intro="Asks Claude or OpenAI for four more logo directions, which KaiWriter then draws."
      sent={[['Name', brief.name], ['Industry', brief.industry], ['Tagline', brief.tagline], ['Description', brief.description]]}
      actionLabel={(a) => `Get ideas from ${a}`}
      run={async (provider, signal) => {
        const { requestLogoIdeas } = await import('../../lib/brand/aiLogoIdeas');
        const ideas = await requestLogoIdeas(provider, brief, { signal });
        onIdeas(ideas);
        return `${ideas.length} AI ideas added at the start of the logo concepts.`;
      }}
    />
  );
}
