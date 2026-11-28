/** The two guided tours (plain Hebrew). Each step points at a real element; a step whose target is not shown is skipped. */
import type { TourId } from '../../hooks/storage';

export interface TourStep {
  id: string;
  /** CSS selector of the element to point at. */
  target: string;
  title: string;
  text: string;
}

export const TOURS: Record<TourId, TourStep[]> = {
  wizard: [
    {
      id: 'stepper',
      target: '[data-tour="stepper"]',
      title: 'השלבים',
      text: 'כאן רואים איפה אתם. יש כמה שאלות קצרות — ואפשר תמיד לחזור לשלב שכבר עניתם עליו.',
    },
    {
      id: 'input',
      target: '[data-tour="land-input"]',
      title: 'עונים כאן',
      text: 'כתבו כמה מ״ר יש לכם, או לחצו על אחד המספרים המוכנים שמתחת.',
    },
    {
      id: 'picture',
      target: '[data-tour="land-visual"]',
      title: 'התמונה מתעדכנת מיד',
      text: 'כאן רואים מה שווה החלק שלכם — ביחידות דיור ובבניין. כל שינוי בתשובה מופיע כאן מיד.',
    },
    {
      id: 'term',
      target: '.wizard-card .infotip-btn',
      title: 'לא מכירים מילה?',
      text: 'לחצו על ⓘ ליד מילה, ותקבלו הסבר קצר ופשוט.',
    },
    {
      id: 'next',
      target: '[data-tour="next"]',
      title: 'ממשיכים',
      text: 'כשסיימתם — לחצו ״המשך״. בסוף נראה לכם את הדרכים שמתאימות לכם.',
    },
  ],
  results: [
    {
      id: 'stepper',
      target: '[data-tour="results-stepper"]',
      title: 'התוצאה, צעד אחר צעד',
      text: 'קודם הכיוון שהכי מתאים לכם, ואז האפשרויות האחרות — אחת אחרי השנייה.',
    },
    {
      id: 'outcome',
      target: '.result-hero [data-tour="outcome"], .priority-card [data-tour="outcome"]',
      title: 'מה יהיה לכם, ובכמה',
      text: 'כמה דירות תקבלו, כמה כסף תצטרכו בסך הכול (הון עצמי והלוואה), ומה רמת הסיכון.',
    },
    {
      id: 'give-get',
      target: '[data-tour="give-get"]',
      title: 'נותנים ומקבלים',
      text: 'מה אתם נותנים — קרקע וכסף — ומה תקבלו בחזרה. ההפרש הוא השורה התחתונה.',
    },
    {
      id: 'timeline',
      target: '[data-tour="timeline"]',
      title: 'מתי משלמים ומתי מקבלים',
      text: 'ציר הזמן מראה מה קורה בכל שלב — מהחתימה ועד שמקבלים את הדירה.',
    },
    {
      id: 'next-option',
      target: '[data-tour="tour-next"]',
      title: 'לאפשרות הבאה',
      text: 'לחצו כאן כדי לראות את האפשרות הבאה.',
    },
    {
      id: 'answers',
      target: '[data-tour="answers"]',
      title: 'לשנות תשובה',
      text: 'אפשר לשנות כל תשובה — והתוצאה תתעדכן.',
    },
    {
      id: 'advanced',
      target: '[data-tour="advanced"]',
      title: 'רוצים את כל הפרטים?',
      text: 'התצוגה המתקדמת מראה את כל המספרים, השוואה מלאה בין האפשרויות, ובדיקה של הצעה מיזם.',
    },
    {
      id: 'export',
      target: '[data-tour="export"]',
      title: 'להדפיס או לשמור',
      text: 'אפשר להדפיס סיכום לפגישה, או לשמור קובץ אקסל עם כל החישוב.',
    },
  ],
};
