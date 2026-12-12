import dayjs from 'dayjs';
import jalaliday from 'jalaliday/dayjs';
import 'dayjs/locale/fa';

type CalendarAwareDayjs = typeof dayjs & {
	calendar: (calendar: 'jalali' | 'gregory') => void;
};

// Register once. The date-range picker and this helper share the root Day.js instance.
dayjs.extend(jalaliday as Parameters<typeof dayjs.extend>[0]);

/** Switch the shared date-picker calendar and locale with the selected UI language. */
export function setCalendarForLanguage(language: string): void {
	const languageCode = (language || 'en').split('-')[0].toLowerCase();
	const isPersian = languageCode === 'fa';
	dayjs.locale(isPersian ? 'fa' : 'en');
	(dayjs as CalendarAwareDayjs).calendar(isPersian ? 'jalali' : 'gregory');
}

const PERSIAN_DATE_PARTS = new Intl.DateTimeFormat('en-US-u-ca-persian', {
	year: 'numeric',
	month: 'numeric',
	day: 'numeric'
});

function getPersianDateParts(date: Date): { year: number; month: number; day: number } {
	const parts = PERSIAN_DATE_PARTS.formatToParts(date);
	const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
	return { year: value('year'), month: value('month'), day: value('day') };
}

/** Format a Gregorian instant with the Persian (Jalali) calendar for display only. */
export function formatJalaliDate(date: Date, options: Intl.DateTimeFormatOptions): string {
	return new Intl.DateTimeFormat('fa-IR-u-ca-persian', options).format(date);
}

/**
 * Return the Gregorian boundaries of the Jalali month containing the supplied date.
 * FullCalendar still stores and queries Gregorian Date objects; only its visible month
 * boundaries and labels are Jalali, so API timestamps and database values stay unchanged.
 */
export function getJalaliMonthRange(date: Date): { start: Date; end: Date } {
	const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	while (getPersianDateParts(start).day !== 1) {
		start.setDate(start.getDate() - 1);
	}

	const end = new Date(start);
	end.setDate(end.getDate() + 1);
	const month = getPersianDateParts(start);

	while (true) {
		const next = getPersianDateParts(end);
		if (next.year !== month.year || next.month !== month.month) {
			break;
		}
		end.setDate(end.getDate() + 1);
	}

	return { start, end };
}
