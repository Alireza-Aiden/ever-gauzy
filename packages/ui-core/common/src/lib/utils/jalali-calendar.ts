import dayjs from 'dayjs';
import jalaliday from 'jalaliday/dayjs';
import 'dayjs/locale/fa';

type CalendarAwareDayjs = typeof dayjs & {
	calendar: (calendar: 'jalali' | 'gregory') => void;
};

let jalaliCalendarActive = false;

/** The application uses the Jalali calendar regardless of the UI language. */
export function isJalaliCalendarActive(): boolean {
	return true;
}

// Register once. The date-range picker and this helper share the root Day.js instance.
dayjs.extend(jalaliday as Parameters<typeof dayjs.extend>[0]);

/** Keep the shared date-picker calendar Jalali regardless of the selected UI language. */
export function setCalendarForLanguage(_language?: string): void {
	jalaliCalendarActive = true;
	dayjs.locale('fa');
	(dayjs as CalendarAwareDayjs).calendar('jalali');
}
