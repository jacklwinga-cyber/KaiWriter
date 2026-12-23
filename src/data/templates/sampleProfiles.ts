/**
 * Fictional people and businesses used by "Fill with sample content".
 * Phone numbers are from Ofcom's ranges reserved for drama (0113 496 0xxx,
 * 0161 496 0xxx, 020 7946 0xxx, 07700 900xxx), so none rings a real line.
 * Company and VAT numbers are invented and not checksummed to a real registration.
 */
export const SENDER = {
  name: 'Northgate Interiors & Electrical Ltd',
  short: 'Northgate',
  lines: ['Unit 7, Brookfield Trade Park', 'Leeds LS12 4QA', '0113 496 0127 · accounts@northgate-ie.co.uk', 'northgate-ie.co.uk'],
  email: 'accounts@northgate-ie.co.uk',
  phone: '0113 496 0127',
  director: 'Daniel Mercer',
  directorTitle: 'Managing Director',
  registration: 'Registered in England and Wales No. 13579246 · VAT No. GB 274 5813 06',
  bank: { name: 'Northgate Interiors & Electrical Ltd', sortCode: '20-45-77', account: '63019482', bank: 'Barclays Business' },
};

export const CLIENT = {
  company: 'Harrow & Vale Property Group',
  contact: 'Priya Desai',
  title: 'Facilities Manager',
  lines: ['Level 3, 21 Quay Street', 'Manchester M3 4AE'],
  email: 'priya.desai@harrowvale.co.uk',
  phone: '0161 496 0384',
  site: '14 Canal Wharf, Leeds LS11 5PS',
};

export const SUPPLIER = {
  company: 'Pennine Electrical Wholesale Ltd',
  contact: 'Graham Holt',
  lines: ['Calder Road Industrial Estate', 'Wakefield WF2 7AB'],
  email: 'trade@pennine-ew.co.uk',
};

export const PERSON = {
  name: 'Amara Okafor',
  email: 'amara.okafor@mailbox.co.uk',
  phone: '07700 900417',
  town: 'Leeds',
  linkedin: 'linkedin.com/in/amaraokafor',
};

/** Dates as they would appear on a December 2026 document set (UK format). */
export const DATES = {
  issue: '14/12/2026',
  due: '13/01/2027',
  start: '11/01/2027',
  end: '19/02/2027',
  effective: '01/01/2027',
  meeting: '10/12/2026',
  longIssue: '14 December 2026',
};
