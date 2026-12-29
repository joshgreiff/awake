import {JOURNAL_KEY,loadJournal} from './journal';

export const questions = {
  Workshop: [
    'What are you making? Give the unfinished thing a name.',
    'What is the smallest version someone else could try?',
    'Whose honest reaction would help you? What would you ask them?',
    'Where should you pick up next time?',
  ],
  Morning: [
    'Picture an ordinary moment today when this could be true. What can you see and hear?',
    'What choice would make room for that moment?',
    'What could you make easier, ask for help with, or leave out?',
  ],
  Evening: [
    'Where did you catch a glimpse of the person you’re becoming?',
    'What are you grateful for that you once hoped would happen?',
    'What can wait until tomorrow?',
  ],
  Week: [
    'What gave you energy this week?',
    'What could you let go of next week?',
    'Who might enjoy seeing something you made, even while it’s unfinished?',
    'What is one moment you want to make room for next week?',
  ],
};
export type Rhythm=keyof typeof questions;
export function reflection(period:Rhythm,answers:string[],line:string){
  const rows=questions[period].flatMap((q,i)=>answers[i]?.trim()?[q+'\n'+answers[i].trim()]:[]);
  if(!rows.length&&!line.trim())return '';
  return [period+' reflection',line.trim()?'North Star\n'+line.trim():'',...rows].filter(Boolean).join('\n\n');
}
export function remember(text:string,period:Rhythm){
  const journal=loadJournal();
  // A separate reflection must never replace an unfinished journal draft.
  const now=new Date().toISOString();
  const row={id:crypto.randomUUID(),createdAt:now,updatedAt:now,text,prompt:period+' reflection'};
  try{
    localStorage.setItem(JOURNAL_KEY,JSON.stringify({...journal,entries:[row,...journal.entries]}));
    return true;
  }catch{return false}
}
