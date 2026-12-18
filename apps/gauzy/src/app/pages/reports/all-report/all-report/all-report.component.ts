import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, computed, signal } from '@angular/core';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { IGetReportCategory, IOrganization, IReport, IReportCategory, PermissionsEnum } from '@gauzy/contracts';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { filter, tap } from 'rxjs/operators';
import { chain } from 'underscore';
import { TranslateService } from '@ngx-translate/core';
import { Store } from '@gauzy/ui-core/core';
import { ReportService } from '../report.service';

/** Which reports to show by their "show in menu" switch. */
export type ReportMenuFilter = 'all' | 'shown' | 'hidden';

const MENU_FILTERS: ReportMenuFilter[] = ['all', 'shown', 'hidden'];

/** How long the search waits after the last keystroke before it writes the URL. */
const SEARCH_URL_DELAY_MS = 300;
/** Stable translations for the built-in report catalogue; API names remain unchanged for custom reports. */
const REPORT_CATALOG_TRANSLATIONS = {
  "categories": {
    "Time Tracking": "REPORT_PAGE.CATALOG.CATEGORIES.TIME_TRACKING",
    "Payments": "REPORT_PAGE.CATALOG.CATEGORIES.PAYMENTS",
    "Time Off": "REPORT_PAGE.CATALOG.CATEGORIES.TIME_OFF",
    "Invoicing": "REPORT_PAGE.CATALOG.CATEGORIES.INVOICING",
    "Platform": "REPORT_PAGE.CATALOG.CATEGORIES.PLATFORM"
  },
  "reports": {
    "time-activity": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.TIME_ACTIVITY",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.TIME_ACTIVITY"
    },
    "weekly": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.WEEKLY",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.WEEKLY"
    },
    "apps-urls": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.APPS_URLS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.APPS_URLS"
    },
    "manual-time-edits": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.MANUAL_TIME_EDITS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.MANUAL_TIME_EDITS"
    },
    "expense": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.EXPENSE",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.EXPENSE"
    },
    "amounts-owed": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.AMOUNTS_OWED",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.AMOUNTS_OWED"
    },
    "payments": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.PAYMENTS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.PAYMENTS"
    },
    "weekly-limits": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.WEEKLY_LIMITS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.WEEKLY_LIMITS"
    },
    "daily-limits": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.DAILY_LIMITS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.DAILY_LIMITS"
    },
    "project-budgets": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.PROJECT_BUDGETS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.PROJECT_BUDGETS"
    },
    "client-budgets": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.CLIENT_BUDGETS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.CLIENT_BUDGETS"
    },
    "background-runs": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.BACKGROUND_RUNS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.BACKGROUND_RUNS"
    },
    "report-usage": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.REPORT_USAGE",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.REPORT_USAGE"
    },
    "schedule-deliveries": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.SCHEDULE_DELIVERIES",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.SCHEDULE_DELIVERIES"
    },
    "plugin-contributions": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.PLUGIN_CONTRIBUTIONS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.PLUGIN_CONTRIBUTIONS"
    },
    "job-activity": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.JOB_ACTIVITY",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.JOB_ACTIVITY"
    },
    "notifications-by-kind": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.NOTIFICATIONS_BY_KIND",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.NOTIFICATIONS_BY_KIND"
    },
    "email-activity": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.EMAIL_ACTIVITY",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.EMAIL_ACTIVITY"
    },
    "sign-in-activity": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.SIGN_IN_ACTIVITY",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.SIGN_IN_ACTIVITY"
    },
    "users-and-members": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.USERS_AND_MEMBERS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.USERS_AND_MEMBERS"
    },
    "parties-addresses-and-people": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.PARTIES_ADDRESSES_PEOPLE",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.PARTIES_ADDRESSES_PEOPLE"
    },
    "open-work-items": {
      "name": "REPORT_PAGE.CATALOG.REPORTS.OPEN_WORK_ITEMS",
      "description": "REPORT_PAGE.CATALOG.DESCRIPTIONS.OPEN_WORK_ITEMS"
    }
  }
} as const;


/** How many reports each option of the two selects would show. */
export interface ReportOptionCounts {
	/** Per category id, with the search and menu filters applied. */
	categories: Record<string, number>;
	/** The "All categories" option: the sum of the above. */
	allCategories: number;
	/** Per menu option, with the search and category filters applied. */
	menu: Record<ReportMenuFilter, number>;
	/** Every report the organization has, unfiltered. */
	total: number;
}

/**
 * Lower-cases a string and strips its accents, so "rapport" finds "Rapport"
 * and "resume" finds "Résumé".
 */
function normalize(value: string): string {
	return (value || '')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.trim();
}

/** Every search word has to appear in the report's name, description or category name, in any order. */
function matchesSearch(report: IReport, category: IReportCategory, terms: string[], localizedText = ''): boolean {
	if (!terms.length) {
		return true;
	}
	const haystack = normalize(`${report.name} ${report.description} ${category.name} ${localizedText}`);
	return terms.every((term) => haystack.includes(term));
}

function matchesMenu(report: IReport, menuFilter: ReportMenuFilter): boolean {
	return menuFilter === 'all' || (menuFilter === 'shown' ? !!report.showInMenu : !report.showInMenu);
}

@UntilDestroy()
@Component({
    selector: 'ga-all-report',
    templateUrl: './all-report.component.html',
    styleUrls: ['./all-report.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AllReportComponent implements OnInit, OnDestroy {
	PermissionsEnum = PermissionsEnum;
	public organization: IOrganization;
	public loading: boolean;

	/** Every report of the organization, grouped by category. */
	public readonly reportCategories = signal<IReportCategory[]>([]);

	// ── Filters (mirrored in the URL as `?q=&category=&menu=`) ──────────────
	/** Free text matched against each report's name, description and category. */
	public readonly search = signal('');
	/** A category id, or `null` for every category. */
	public readonly categoryId = signal<string | null>(null);
	public readonly menuFilter = signal<ReportMenuFilter>('all');

	/**
	 * Bumped whenever a report's "show in menu" switch changes. Only the option
	 * counts read it: they follow the switch at once, while the list below keeps
	 * the card that was switched (see `filteredCategories`).
	 */
	private readonly menuStateVersion = signal(0);

	private readonly searchTerms = computed(() => normalize(this.search()).split(/\s+/).filter(Boolean));

	/**
	 * The categories and reports left once the filters are applied; a category
	 * with no report left is dropped.
	 *
	 * Deliberately NOT a dependent of `menuStateVersion`: with "Hidden from menu"
	 * selected, switching a report on would otherwise pull its card out from
	 * under the pointer. It drops out on the next filter change instead.
	 */
	public readonly filteredCategories = computed<IReportCategory[]>(() => {
		const terms = this.searchTerms();
		const categoryId = this.categoryId();
		const menuFilter = this.menuFilter();

		return this.reportCategories()
			.filter((category) => !categoryId || category.id === categoryId)
			.map((category) => ({
				...category,
				reports: (category.reports || []).filter(
					(report) =>
						matchesSearch(
							report,
							category,
							terms,
							`${this.reportLabel(report)} ${this.reportDescription(report)} ${this.categoryLabel(category)}`
						) && matchesMenu(report, menuFilter)
				)
			}))
			.filter((category) => category.reports.length > 0);
	});

	/**
	 * Each select counts what its options would show with every OTHER filter
	 * applied, so picking an option never lands on a surprise. These follow the
	 * menu switches as they change.
	 */
	public readonly optionCounts = computed<ReportOptionCounts>(() => {
		this.menuStateVersion();
		const terms = this.searchTerms();
		const categoryId = this.categoryId();
		const menuFilter = this.menuFilter();

		const counts: ReportOptionCounts = {
			categories: {},
			allCategories: 0,
			menu: { all: 0, shown: 0, hidden: 0 },
			total: 0
		};
		for (const category of this.reportCategories()) {
			const inCategory = !categoryId || category.id === categoryId;
			counts.categories[category.id] = 0;

			for (const report of category.reports || []) {
				counts.total++;
				if (!matchesSearch(report, category, terms)) {
					continue;
				}
				if (matchesMenu(report, menuFilter)) {
					counts.categories[category.id]++;
					counts.allCategories++;
				}
				if (inCategory) {
					counts.menu.all++;
					counts.menu[report.showInMenu ? 'shown' : 'hidden']++;
				}
			}
		}
		return counts;
	});

	public readonly filteredCount = computed(() =>
		this.filteredCategories().reduce((sum, category) => sum + category.reports.length, 0)
	);

	/** The picked category's name for the select's trigger, or `null` for all of them. */
	public readonly selectedCategoryName = computed(
		() => {
			const category = this.reportCategories().find((item) => item.id === this.categoryId());
			return category ? this.categoryLabel(category) : null;
		}
	);

	/** True while any filter narrows the list. */
	public readonly hasActiveFilters = computed(
		() => this.searchTerms().length > 0 || !!this.categoryId() || this.menuFilter() !== 'all'
	);

	/** URL writes still in flight; the query-param echo of our own writes is ignored. */
	private pendingUrlWrites = 0;
	/** The search's URL write waiting for a pause in typing. */
	private searchUrlTimer: ReturnType<typeof setTimeout> | null = null;
	/** Increments per report request, so only the latest response is applied. */
	private reportsRequest = 0;
	/**
	 * True once `reportCategories` holds the CURRENT organization's reports.
	 * Until then a category id cannot be judged, so a deep link is kept as is.
	 */
	private categoriesReady = false;

	constructor(
		private readonly translateService: TranslateService,
		private readonly reportService: ReportService,
		private readonly store: Store,
		private readonly route: ActivatedRoute,
		private readonly router: Router
	) {}

	/** Translate the built-in category labels without changing API or database values. */
	categoryLabel(category: IReportCategory): string {
		const key = REPORT_CATALOG_TRANSLATIONS.categories[category?.name as keyof typeof REPORT_CATALOG_TRANSLATIONS.categories];
		return key ? this.translateService.instant(key) : category?.name ?? '';
	}

	/** Translate built-in report titles by their stable slug; custom reports keep their saved name. */
	reportLabel(report: IReport): string {
		const key = REPORT_CATALOG_TRANSLATIONS.reports[report?.slug as keyof typeof REPORT_CATALOG_TRANSLATIONS.reports]?.name;
		return key ? this.translateService.instant(key) : report?.name ?? '';
	}

	/** Translate built-in report descriptions; preserve organization-authored descriptions. */
	reportDescription(report: IReport): string {
		const key = REPORT_CATALOG_TRANSLATIONS.reports[report?.slug as keyof typeof REPORT_CATALOG_TRANSLATIONS.reports]?.description;
		return key ? this.translateService.instant(key) : report?.description ?? '';
	}

	ngOnInit(): void {
		// Not a one-off snapshot: the router reuses this component when only the
		// query changes (the sidebar's "All Reports" link drops it, for one), and
		// the controls have to follow the URL then too.
		this.route.queryParamMap
			.pipe(
				tap((params: ParamMap) => this.readFiltersFromUrl(params)),
				untilDestroyed(this)
			)
			.subscribe();

		this.store.selectedOrganization$
			.pipe(
				filter((organization: IOrganization) => !!organization),
				tap((organization: IOrganization) => (this.organization = organization)),
				tap(() => this.getReports()),
				untilDestroyed(this)
			)
			.subscribe();
	}

	ngOnDestroy(): void {
		// A write still waiting would navigate after the page is gone.
		if (this.searchUrlTimer) {
			clearTimeout(this.searchUrlTimer);
			this.searchUrlTimer = null;
		}
	}

	/**
	 * The list follows every keystroke; the URL follows once typing pauses, as each write is a navigation (every
	 * NavigationEnd handler, an analytics page view). The waiting write counts as pending, so an echo arriving
	 * meanwhile cannot overwrite the box.
	 */
	onSearchChange(value: string): void {
		this.search.set(value ?? '');
		if (this.searchUrlTimer) {
			clearTimeout(this.searchUrlTimer);
		} else {
			this.pendingUrlWrites++;
		}
		this.searchUrlTimer = setTimeout(() => {
			this.searchUrlTimer = null;
			this.pendingUrlWrites--;
			this.writeFiltersToUrl();
		}, SEARCH_URL_DELAY_MS);
	}

	/** `'all'` is the select's own value for "every category". */
	onCategoryChange(categoryId: string): void {
		this.categoryId.set(categoryId && categoryId !== 'all' ? categoryId : null);
		this.writeFiltersToUrl();
	}

	onMenuFilterChange(menuFilter: ReportMenuFilter): void {
		this.menuFilter.set(MENU_FILTERS.includes(menuFilter) ? menuFilter : 'all');
		this.writeFiltersToUrl();
	}

	resetFilters(): void {
		this.search.set('');
		this.categoryId.set(null);
		this.menuFilter.set('all');
		this.writeFiltersToUrl();
	}

	/**
	 * Updates the 'show in menu' status of a report.
	 *
	 * `ngModel` has already flipped `report.showInMenu`; the option counts are
	 * refreshed from that at once, the list keeps the card (see
	 * `filteredCategories`).
	 *
	 * @param isEnabled Indicates whether the report should be shown in the menu.
	 * @param report The report to update.
	 */
	async updateShowInMenu(isEnabled: boolean, report): Promise<void> {
		this.menuStateVersion.update((version) => version + 1);
		try {
			const { id: organizationId, tenantId } = this.organization;

			await this.reportService.updateReport({
				reportId: report.id,
				organizationId,
				tenantId,
				isEnabled
			});

			await this.reportService.getReportMenuItems({
				organizationId,
				tenantId
			});
		} catch (error) {
			console.error(`Error occurred while updating 'show in menu' status: ${error.message}`);
		}
	}

	/**
	 * Retrieves all reports for the current organization.
	 *
	 * @returns A promise that resolves when reports are successfully retrieved.
	 */
	async getReports() {
		if (!this.organization) {
			return false;
		}
		const request = ++this.reportsRequest;
		this.categoriesReady = false;
		try {
			this.loading = true;

			const { id: organizationId, tenantId } = this.organization;
			const params: IGetReportCategory = {
				organizationId,
				tenantId,
				relations: ['category']
			};

			const { items = [] } = await this.reportService.getReports(params);

			// A slower response for an organization switched away from must not
			// replace the current one's reports, nor judge its category filter.
			if (request !== this.reportsRequest) {
				return;
			}

			const categories = chain(items).groupBy('categoryId');
			this.reportCategories.set(
				categories
					.map((reports: IReport[]) => ({
						...reports[0].category,
						reports
					}))
					.value()
			);
			this.categoriesReady = true;
			this.dropUnavailableCategory();
		} catch (error) {
			console.log('Error while retrieving report with category', error);
		} finally {
			if (request === this.reportsRequest) {
				this.loading = false;
			}
		}
	}

	/**
	 * Applies the filters in the URL. Skipped while one of our own writes is in
	 * flight: that emission only echoes state the controls already hold, and an
	 * older echo arriving mid-typing would otherwise overwrite newer keystrokes.
	 */
	private readFiltersFromUrl(params: ParamMap): void {
		if (this.pendingUrlWrites > 0) {
			return;
		}
		this.search.set(params.get('q') || '');
		this.categoryId.set(params.get('category') || null);
		const menu = params.get('menu') as ReportMenuFilter;
		this.menuFilter.set(MENU_FILTERS.includes(menu) ? menu : 'all');
		this.dropUnavailableCategory();
	}

	/**
	 * Clears a category the current organization does not have — one kept from
	 * the URL or from another organization — which would otherwise leave the
	 * page empty while the select reads "All categories". Waits for the current
	 * organization's reports: `getReports` runs it again once they are in.
	 */
	private dropUnavailableCategory(): void {
		const categoryId = this.categoryId();
		if (!this.categoriesReady || !categoryId) {
			return;
		}
		if (!this.reportCategories().some((category) => category.id === categoryId)) {
			this.categoryId.set(null);
			this.writeFiltersToUrl();
		}
	}

	/** Mirrors the filters into the URL without adding a history entry per keystroke. */
	private writeFiltersToUrl(): void {
		const q = this.search().trim();
		this.pendingUrlWrites++;
		this.router
			.navigate([], {
				relativeTo: this.route,
				queryParams: {
					q: q || null,
					category: this.categoryId() || null,
					menu: this.menuFilter() !== 'all' ? this.menuFilter() : null
				},
				queryParamsHandling: 'merge',
				replaceUrl: true
			})
			.finally(() => this.pendingUrlWrites--);
	}
}
