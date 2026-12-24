import { Wallet, CalendarDays, CalendarRange, Clock, Car, ClipboardCheck, Wrench } from 'lucide-react';
import type { DocumentTemplate } from './types';
import * as forms from './designed/forms';

/** Forms and record sheets (designed in ./designed/forms). */
export const FORM_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'expenses-ledger', name: 'Expenses & Cash Ledger', category: 'finance', icon: Wallet, premium: true,
    description: 'Date, day, number of days, receipt no., purpose, money in and out, balance brought forward, balance, two signatures and comments.',
    features: ['Balance carried forward line by line', 'Two signature columns', 'Receipt numbers', 'Period totals'],
    pageLayout: { orientation: 'Landscape', margins: 'Narrow' },
    defaultDocumentName: 'Expenses Ledger', content: forms.expensesLedger.content,
  },
  {
    id: 'monthly-calendar', name: 'Monthly Calendar', category: 'productivity', icon: CalendarDays, premium: true,
    description: 'A Monday-first month grid with space for events, key dates and the month’s priorities.',
    features: ['Real dates for the month', 'Weekends shaded', 'Key dates', 'Monthly focus'],
    defaultDocumentName: 'Monthly Calendar', content: forms.monthlyCalendar.content,
  },
  {
    id: 'year-planner', name: 'Year Planner 2027', category: 'productivity', icon: CalendarRange, premium: true,
    description: 'All twelve months of 2027 with bank holidays for England and Wales marked.',
    features: ['12 months, Monday first', 'Bank holidays shaded', 'Space to mark deadlines'],
    defaultDocumentName: 'Year Planner 2027', content: forms.yearPlanner.content,
  },
  {
    id: 'timesheet', name: 'Weekly Timesheet', category: 'business', icon: Clock, premium: true,
    description: 'Start, finish, breaks and hours per day by job, with total and overtime and sign-off.',
    features: ['Hours after breaks', 'Job numbers', 'Overtime', 'Employee and manager signatures'],
    defaultDocumentName: 'Timesheet', content: forms.timesheet.content,
  },
  {
    id: 'mileage-log', name: 'Mileage Log', category: 'finance', icon: Car, premium: true,
    description: 'Business journeys with purpose and miles, claimed at HMRC approved mileage rates.',
    features: ['45p / 25p HMRC rates', 'Business purpose per trip', 'Total to claim', 'Approval signature'],
    defaultDocumentName: 'Mileage Log', content: forms.mileageLog.content,
  },
  {
    id: 'sign-in-register', name: 'Site Sign-in Register', category: 'business', icon: ClipboardCheck, premium: true,
    description: 'Visitor and contractor sign-in and sign-out sheet that doubles as the fire roll call.',
    features: ['Induction check', 'Vehicle registration', 'Time in and out', 'Site safety rules'],
    pageLayout: { orientation: 'Landscape', margins: 'Narrow' },
    defaultDocumentName: 'Sign-in Register', content: forms.signInRegister.content,
  },
  {
    id: 'job-sheet', name: 'Job Sheet', category: 'business', icon: Wrench, premium: true,
    description: 'Work order with tasks, time, materials used, findings and customer sign-off.',
    features: ['Task checklist', 'Materials and labour costed', 'Recommendations', 'Customer signature'],
    defaultDocumentName: 'Job Sheet', content: forms.jobSheet.content,
  },
];
