/** KaiProofread 3.0 contextual rules: one check per area, plus correct sentences they must leave alone. */
import { describe, expect, it } from 'vitest';
import { contextGrammarFindings } from '../../../packages/kaiproofread/src/context';
import { englishGrammarFindings } from '../../../packages/kaiproofread/src/grammar';

const fix = (text: string) => {
  const f = englishGrammarFindings(text).find((x) => x.kind !== 'clarity' && x.kind !== 'style');
  return f ? text.slice(0, f.offset) + f.suggestions[0] + text.slice(f.offset + f.length) : text;
};

describe('contextual grammar', () => {
  it.each([
    ['The manager want the report by Friday.', 'The manager wants the report by Friday.'],
    ['The results of the survey shows a clear trend.', 'The results of the survey show a clear trend.'],
    ['My brother and my sister lives in Leeds.', 'My brother and my sister live in Leeds.'],
    ['We bought three new chair for the office.', 'We bought three new chairs for the office.'],
    ['She has two child at the local school.', 'She has two children at the local school.'],
    ['She is engineer at a large firm.', 'She is an engineer at a large firm.'],
    ['He gave me a advice about the contract.', 'He gave me advice about the contract.'],
    ['Yesterday I go to the bank.', 'Yesterday I went to the bank.'],
    ['Two years ago we move to Bristol.', 'Two years ago we moved to Bristol.'],
    ['He buyed a new van last month.', 'He bought a new van last month.'],
    ['The pipe was froze solid.', 'The pipe was frozen solid.'],
    ['You should to check the fuse first.', 'You should check the fuse first.'],
    ['Him and his wife run the shop.', 'He and his wife run the shop.'],
    ['It depends of the weather.', 'It depends on the weather.'],
    ['We arrived to London at six.', 'We arrived in London at six.'],
    ['I finished the wiring I tested every socket.', 'I finished the wiring. I tested every socket.'],
    ['It was raining, we stayed inside.', 'It was raining; we stayed inside.'],
    ["We sell apple's and pear's.", 'We sell apples and pears.'],
    ['This is my fathers car.', "This is my father's car."],
    ['She speaks french fluently.', 'She speaks French fluently.'],
    ['What time does the shop open.', 'What time does the shop open?'],
    ['I always am late on Mondays.', 'I am always late on Mondays.'],
    ['Can you tell me where is the station?', 'Can you tell me where the station is?'],
    ['She is work on the report.', 'She is working on the report.'],
    ["I don't need no help.", "I don't need any help."],
    ["We can't hardly hear you.", 'We can hardly hear you.'],
    ['It was the baddest day of the year.', 'It was the worst day of the year.'],
    ['If he will call, tell him I am out.', 'If he calls, tell him I am out.'],
    ['If I was you, I would accept.', 'If I were you, I would accept.'],
    ['The cat hurt it\'s paw.', 'The cat hurt its paw.'],
    ['I would like to here your view.', 'I would like to hear your view.'],
    ['We past the shop on the way.', 'We passed the shop on the way.'],
    ['I dont know the answer.', "I don't know the answer."],
    ['We will go, weather or not it rains.', 'We will go, whether or not it rains.'],
  ])('%s', (wrong, right) => {
    expect(fix(wrong)).toBe(right);
  });

  it.each([
    'The data shows a clear trend.', 'The team are celebrating tonight.', 'I have seen that film before.', 'If it rains, we will stay inside.',
    'It depends on the weather.', "The children's toys were everywhere.", 'Its roof needs repair.', "It's a long way.", 'The past week was busy.',
    'I lost my keys, but I found them later.', 'When the boiler failed, we called an engineer.', 'He came back early.', 'I wonder where the station is.',
    'The meeting is on Monday in May.', 'There are 3 kW and 240 V options.', "I don't know why I chose her.", 'The wiring I tested was fine.',
    'She is married with two children.', 'We waited for a five minute walk.', 'I was broke last year.', 'Will you please close the door.',
    "I can't say no to her.", 'What he said was wrong.', 'Do not touch the wires.', 'Have a nice day.', 'The man I gave the book to left.',
    'e.g. the boiler', 'We use React, TypeScript and Node.js.', 'He might come later.', 'I remember the day we met the president.',
  ])('leaves alone: %s', (text) => {
    expect(contextGrammarFindings(text).filter((f) => f.kind !== 'clarity')).toEqual([]);
  });
});
