// Books on the student's home page (#/). A book opens its own page (#/book/<id>)
// with the table of units and lessons. To add a book: give it its own units list
// (same shape as data/units) and add an entry here.
import { UNITS } from './units/index.js';

export const BOOKS = [
  {
    id: 'ef4-elementary',
    series: 'English File',
    edition: '4th Edition',
    level: 'Elementary',
    cefr: 'A1–A2',
    color: '#d6283b',
    color2: '#7c5cff',
    about: 'Грамматика, лексика, произношение, аудирование и тексты по темам учебника.',
    units: UNITS,
  },
];

export const bookById = (id) => BOOKS.find((b) => b.id === id);
// The book a lesson code (1A…12C) belongs to.
export const bookOfLesson = (code) => BOOKS.find((b) => b.units.some((u) => u.lessons.some((l) => l.code === code))) || BOOKS[0];
