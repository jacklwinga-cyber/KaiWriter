import { describe, expect, it } from 'vitest';
import { factChanges, guardCorrection } from '../src/correctionGuard';

const ok = (a: string, b: string) => expect(guardCorrection(a, b).accept, `${a} → ${b}: ${guardCorrection(a, b).reasons.join('; ')}`).toBe(true);
const no = (a: string, b: string, why: RegExp) => { const r = guardCorrection(a, b); expect(r.accept, `${a} → ${b}`).toBe(false); expect(r.reasons.join('; ')).toMatch(why); };

describe('correction guard (Phase 10)', () => {
  it('accepts real corrections', () => {
    ok('We could of left earlier.', 'We could have left earlier.');
    ok('She dont know the answer.', "She doesn't know the answer.");
    ok('Please send the the report.', 'Please send the report.');
    ok('I recieved three quotes yesterday.', 'I received three quotes yesterday.');
    ok('The invoices was paid.', 'The invoices were paid.');
    ok('He walk to the site every day.', 'He walks to the site every day.');
    ok('i will call Mike on Monday.', 'I will call Mike on Monday.');
    ok('This is a error.', 'This is an error.');
  });
  it('refuses changed facts', () => {
    no('The quote is £1,250 for 3 days.', 'The quote is £1,200 for 3 days.', /numbers/);
    no('Meet at 10:30 on 14/03.', 'Meet at 10.30 on 14 March.', /numbers/);
    no('Email info@example.com today.', 'Email info@example.co.uk today.', /numbers|addresses/);
  });
  it('refuses meaning changes', () => {
    no('We did not approve the order.', 'We approved the order.', /negation/);
    no("She's saying it is late.", 'She said it is late.', /not a correction/);
    no('Ask Mike Smith for the keys.', 'Ask Mark Smith for the keys.', /names/);
    no('He said “we could of won” today.', 'He said “we could have won” today.', /quoted/);
    no('The cable run is short.', 'The cable route is brief.', /not a correction|too many/);
  });
  it('refuses style and dialect changes', () => {
    no("They're going to the meeting.", 'They are going to the meeting.', /contractions/);
    no('It is ready.', "It's ready.", /contractions/);
    no('The colour has faded.', 'The color has faded.', /British\/American/);
    no('We met the client, the architect and the builder.', 'We met the client, the architect, and the builder.', /punctuation/);
    no('We were better then than we are now.', 'We were better than we are now.', /removed/);
  });
  it('refuses optional words and several swaps', () => {
    no('Analysts suggested Huawei is best placed.', 'Analysts suggested that Huawei is best placed.', /added/);
    no('A witness told police the victim had left.', 'A witness told police that the victim had left.', /added/);
    no('He ruled they were within the rules.', 'He ruled that he was within the rules.', /swapped|added|names/);
    no("It would influence travellers' choices.", "It would influence travelers' choices.", /British\/American/);
    ok('I going to the site now.', 'I am going to the site now.');
  });
  it('refuses rewrites and restructuring', () => {
    no('The meeting was moved to Friday because the client was away.', 'Because the client was away, they moved the meeting to Friday.', /too many|not a correction/);
    no('We finished. It rained.', 'We finished as it rained.', /sentences/);
    no('', '', /empty/);
  });
  it('abstains: an unchanged sentence is accepted with no changes', () => {
    const r = guardCorrection('The work is complete.', 'The work is complete.');
    expect(r).toEqual({ accept: true, reasons: [], changes: [] });
  });

  it('lists the facts a rewrite changed', () => {
    expect(factChanges('The quote is £1,250 and Mike will start on 14/03.', 'The quote is around £1,200 and the team will start in March.'))
      .toEqual(['£1,250 is not in the rewrite', '14/03 is not in the rewrite', '£1,200 is new in the rewrite', 'Mike is not in the rewrite']);
    expect(factChanges('We did not approve it.', 'We approved it.')).toEqual(['a “not”, “no” or “never” was taken out']);
    expect(factChanges('The quote is £1,250. Mike starts Monday.', 'Mike starts on Monday, and the quote is £1,250.')).toEqual([]);
  });
});
