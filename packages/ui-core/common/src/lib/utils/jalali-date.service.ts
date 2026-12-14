import { Injectable } from '@angular/core';
import { NbNativeDateService } from '@nebular/theme';
import dayjs from 'dayjs';
import jalaliday from 'jalaliday/dayjs';
import { isJalaliCalendarActive } from './jalali-calendar';

type CalendarDayjs = dayjs.Dayjs & {
	calendar(calendar: 'jalali' | 'gregory'): CalendarDayjs;
};

dayjs.extend(jalaliday as Parameters<typeof dayjs.extend>[0]);

const FORMAT_TOKENS = ['yyyy', 'yyy', 'yy', 'MMMM', 'MMM', 'MM', 'M', 'dd', 'd', 'HH', 'H', 'hh', 'h', 'mm', 'm', 'ss', 's', 'a', 'A'];

/**
 * Nebular date service that presents Persian dates in the Jalali calendar while
 * keeping every value as a native Gregorian JavaScript Date for API compatibility.
 */
@Injectable()
export class NbJalaliDateService extends NbNativeDateService {
	private get isPersian(): boolean {
		return isJalaliCalendarActive();
	}

	private asJalali(date: Date): CalendarDayjs {
		return (dayjs(date) as CalendarDayjs).calendar('jalali').locale('fa');
	}

	private toAsciiDigits(value: string): string {
		return value
			.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
			.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
	}

	private toDayjsFormat(format: string): string {
		return format
			.replace(/yyyy/g, 'YYYY')
			.replace(/yyy/g, 'YYYY')
			.replace(/yy/g, 'YY')
			.replace(/dd/g, 'DD')
			.replace(/d/g, 'D');
	}

	setLocale(locale: string): void {
		super.setLocale(locale);
	}

	override getDate(date: Date): number {
		return this.isPersian ? this.asJalali(date).date() : super.getDate(date);
	}

	override getMonth(date: Date): number {
		return this.isPersian ? this.asJalali(date).month() : super.getMonth(date);
	}

	override getYear(date: Date): number {
		return this.isPersian ? this.asJalali(date).year() : super.getYear(date);
	}

	override getFirstDayOfWeek(): number {
		return this.isPersian ? 6 : super.getFirstDayOfWeek();
	}

	override getMonthName(date: Date, style?: any): string {
		if (!this.isPersian) return super.getMonthName(date, style);
		const pattern = style === 1 ? 'MMM' : style === 2 ? 'MMMMM' : 'MMMM';
		return this.asJalali(date).format(pattern);
	}

	override getMonthNameByIndex(index: number, style?: any): string {
		if (!this.isPersian) return super.getMonthNameByIndex(index, style);
		const pattern = style === 1 ? 'MMM' : style === 2 ? 'MMMMM' : 'MMMM';
		return this.asJalali(this.createDate(this.getYear(this.today()), index, 1)).format(pattern);
	}

	override format(date: Date, format: string): string {
	if (!date || !this.isPersian) return super.format(date, format);
	return this.asJalali(date).format(this.toDayjsFormat(format));
	}

	override parse(value: string, format: string): Date {
		if (!this.isPersian) return super.parse(value, format);
		if (!value) return new Date(NaN);

		const input = this.toAsciiDigits(value.trim());
		const captures: string[] = [];
		let expression = '^';
		for (let index = 0; index < format.length;) {
			const token = FORMAT_TOKENS.find((candidate) => format.startsWith(candidate, index));
			if (token) {
				const pattern = token === 'yyyy' || token === 'yyy' ? '(\\d{3,4})'
					: token === 'yy' ? '(\\d{2})'
					: token === 'MMMM' || token === 'MMM' ? '(.+?)'
					: token === 'MM' || token === 'dd' || token === 'HH' || token === 'hh' || token === 'mm' || token === 'ss' ? '(\\d{2})'
					: '(\\d{1,2})';
				expression += pattern;
				captures.push(token);
				index += token.length;
			} else {
				expression += format[index].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
				index++;
			}
		}
		const match = input.match(new RegExp(expression + '$'));
		if (!match) return new Date(NaN);

		const parts: Record<string, number> = {};
		captures.forEach((token, index) => {
			const key = token[0] === 'y' ? 'year' : token[0] === 'M' ? 'month' : token[0] === 'd' ? 'day' : token[0] === 'H' || token[0] === 'h' ? 'hour' : token[0] === 'm' ? 'minute' : token[0] === 's' ? 'second' : '';
			if (key && !parts[key]) parts[key] = Number(match[index + 1]);
		});
		let year = parts.year ?? this.getYear(this.today());
		if (year < 100) year = Math.floor(this.getYear(this.today()) / 100) * 100 + year;
		const month = (parts.month ?? 1) - 1;
		const day = parts.day ?? 1;
		const result = this.createDate(year, month, day);
		if (!Number.isFinite(result.getTime()) || this.getYear(result) !== year || this.getMonth(result) !== month || this.getDate(result) !== day) {
			return new Date(NaN);
		}
		result.setHours(parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0, 0);
		return result;
	}

	override isValidDateString(value: string, format: string): boolean {
		return Number.isFinite(this.parse(value, format).getTime());
	}

	override createDate(year: number, month: number, date: number): Date {
		if (!this.isPersian) return super.createDate(year, month, date);
		return this.asJalali(new Date(2000, 2, 20))
			.year(year)
			.month(month)
			.date(1)
			.add(date - 1, 'day')
			.toDate();
	}

	override getMonthStart(date: Date): Date {
		return this.isPersian ? this.createDate(this.getYear(date), this.getMonth(date), 1) : super.getMonthStart(date);
	}

	override getMonthEnd(date: Date): Date {
		return this.isPersian ? this.addDay(this.createDate(this.getYear(date), this.getMonth(date) + 1, 1), -1) : super.getMonthEnd(date);
	}

	override getYearStart(date: Date): Date {
		return this.isPersian ? this.createDate(this.getYear(date), 0, 1) : super.getYearStart(date);
	}

	override getYearEnd(date: Date): Date {
		return this.isPersian ? this.addDay(this.createDate(this.getYear(date) + 1, 0, 1), -1) : super.getYearEnd(date);
	}

	override getNumberOfDaysInMonth(date: Date): number {
		if (!this.isPersian) return super.getNumberOfDaysInMonth(date);
		return Math.round((this.getMonthEnd(date).getTime() - this.getMonthStart(date).getTime()) / 86400000) + 1;
	}

	override addMonth(date: Date, months: number): Date {
		return this.isPersian ? this.asJalali(date).add(months, 'month').toDate() : super.addMonth(date, months);
	}

	override addYear(date: Date, years: number): Date {
		return this.isPersian ? this.asJalali(date).add(years, 'year').toDate() : super.addYear(date, years);
	}

	override isSameYear(date1: Date, date2: Date): boolean {
		return this.isPersian ? this.getYear(date1) === this.getYear(date2) : super.isSameYear(date1, date2);
	}

	override isSameMonth(date1: Date, date2: Date): boolean {
		return this.isPersian ? this.isSameYear(date1, date2) && this.getMonth(date1) === this.getMonth(date2) : super.isSameMonth(date1, date2);
	}

	override isSameDay(date1: Date, date2: Date): boolean {
		return this.isPersian ? this.isSameMonth(date1, date2) && this.getDate(date1) === this.getDate(date2) : super.isSameDay(date1, date2);
	}

	override getWeekNumber(date: Date): number {
		if (!this.isPersian) return super.getWeekNumber(date);
		const start = this.getYearStart(date);
		const dayOfYear = Math.floor((date.getTime() - start.getTime()) / 86400000) + 1;
		const offset = (this.getDayOfWeek(start) - this.getFirstDayOfWeek() + 7) % 7;
		return Math.ceil((dayOfYear + offset) / 7);
	}

	override getDateFormat(): string {
		return this.isPersian ? 'yyyy/MM/dd' : super.getDateFormat();
	}
}
