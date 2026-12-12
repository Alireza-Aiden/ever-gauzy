import { formatJalaliDate, getJalaliMonthRange } from './jalali-calendar';

describe('Jalali calendar display helpers', () => {
	it('returns the Gregorian boundaries of the Jalali month containing a date', () => {
		const range = getJalaliMonthRange(new Date(2025, 2, 21));

		expect(range.start).toEqual(new Date(2025, 2, 21));
		expect(range.end).toEqual(new Date(2025, 3, 21));
	});

	it('formats the first day of Farvardin as a Jalali day number', () => {
		expect(formatJalaliDate(new Date(2025, 2, 21), { day: 'numeric' })).toBe('۱');
	});
});
