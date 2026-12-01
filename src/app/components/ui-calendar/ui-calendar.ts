import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';
import {
  addMonthsInSystem,
  CALENDAR_SYSTEM_ORDER,
  CALENDAR_SYSTEMS,
  CalendarDate,
  CalendarSelectionGranularity,
  CalendarSystem,
  CalendarSystemConfig,
  CalendarYearMonth,
  clampYearMonthInSystem,
  formatUniversalDay,
  getCalendarConfig,
  getFormatGranularity,
  getRotatedWeekdays,
  getTodayInSystem,
  getTodayUniversalDay,
  getUniversalDayOfWeek,
  gregorianToUniversalDay,
  parseFormattedDate,
} from './ui-calendar-data';

export type CalendarMode = 'single' | 'range' | 'multiple';
export type CalendarCaptionLayout = 'label' | 'dropdown';

export interface CalendarDualDateValue {
  english: string | null;
  nepali: string | null;
}

export interface CalendarDualRangeValue {
  english: { from: string | null; to: string | null };
  nepali: { from: string | null; to: string | null };
}

export interface CalendarDualMultipleValue {
  english: (string | null)[];
  nepali: (string | null)[];
}

export type CalendarEmittedValue =
  | CalendarDualDateValue
  | CalendarDualRangeValue
  | CalendarDualMultipleValue;

export type CalendarDateInput =
  | string
  | Date
  | CalendarDate
  | {
      english?: string | Date | CalendarDate | null;
      nepali?: string | Date | CalendarDate | null;
    };

export type CalendarRangeInput =
  | { from?: CalendarDateInput | null; to?: CalendarDateInput | null }
  | {
      english?: { from?: string | Date | CalendarDate | null; to?: string | Date | CalendarDate | null } | null;
      nepali?: { from?: string | Date | CalendarDate | null; to?: string | Date | CalendarDate | null } | null;
    };

export type CalendarMultipleInput =
  | CalendarDateInput[]
  | {
      english?: (string | Date | CalendarDate | null)[] | null;
      nepali?: (string | Date | CalendarDate | null)[] | null;
    };

export type CalendarMonthInput = CalendarYearMonth | CalendarDate | Date | string;

export type CalendarValue =
  | CalendarEmittedValue
  | CalendarDateInput
  | CalendarRangeInput
  | CalendarMultipleInput;

export interface CalendarSystemOption {
  id: CalendarSystem;
  label: string;
  name: string;
}

export interface CalendarDayCell {
  key: string;
  dateKey: string;
  universalDay: number | null;
  date: CalendarDate | null;
  day: number | null;
  ariaLabel: string;
  isOutside: boolean;
  isHidden: boolean;
  isToday: boolean;
  isSelected: boolean;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  isRangeMiddle: boolean;
  isRangePreview: boolean;
  isDisabled: boolean;
  isFocusable: boolean;
}

export interface CalendarWeekRow {
  key: string;
  cells: CalendarDayCell[];
}

export interface CalendarMonthView {
  key: string;
  captionId: string;
  year: number;
  month: number;
  label: string;
  weeks: CalendarWeekRow[];
}

export interface CalendarPeriodCell {
  key: string;
  periodKey: string;
  universalDay: number;
  year: number;
  month: number; // 1-based; 1 in 'year' granularity
  label: string;
  ariaLabel: string;
  isCurrent: boolean;
  isSelected: boolean;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  isRangeMiddle: boolean;
  isRangePreview: boolean;
  isDisabled: boolean;
  isFocusable: boolean;
}

export interface CalendarPeriodGridView {
  key: string;
  captionId: string;
  year: number;
  label: string;
  rows: CalendarPeriodCell[][];
}

let nextCalendarUid = 0;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

function isCalendarDateObj(v: unknown): v is CalendarDate {
  return (
    isRecord(v) &&
    typeof v['year'] === 'number' &&
    typeof v['month'] === 'number' &&
    typeof v['day'] === 'number'
  );
}

function isCalendarYearMonthObj(v: unknown): v is CalendarYearMonth {
  return (
    isRecord(v) &&
    typeof v['year'] === 'number' &&
    typeof v['month'] === 'number' &&
    !('day' in v)
  );
}

function isDualPayload(v: unknown): v is { english?: unknown; nepali?: unknown } {
  return isRecord(v) && ('english' in v || 'nepali' in v);
}

function isRangePayload(v: unknown): v is { from?: unknown; to?: unknown } {
  return isRecord(v) && ('from' in v || 'to' in v);
}

export function formatCalendarDateKey(date: CalendarDate): string {
  const mm = String(date.month).padStart(2, '0');
  const dd = String(date.day).padStart(2, '0');
  return `${date.year}-${mm}-${dd}`;
}

@Component({
  imports: [],
  selector: 'app-calendar',
  styleUrl: './ui-calendar.css',
  templateUrl: './ui-calendar.html',
  standalone: true,
  providers: [provideCva(CalendarComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarComponent extends CvaBase<CalendarValue | null> {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly uid = ++nextCalendarUid;

  readonly calendarSystem = model<CalendarSystem>('AD');
  readonly allowCalendarSwitch = input(true, { transform: booleanAttribute });
  readonly availableCalendarSystems = input<readonly CalendarSystem[] | null>(null);
  readonly format = input<string>('yyyy-mm-dd');

  readonly mode = input<CalendarMode>('single');
  readonly captionLayout = input<CalendarCaptionLayout>('dropdown');
  readonly numberOfMonths = input<number>(1);
  readonly showOutsideDays = input(true, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly minDate = input<CalendarDateInput | null>(null);
  readonly maxDate = input<CalendarDateInput | null>(null);
  readonly disabledDates = input<CalendarDateInput[]>([]);
  readonly defaultMonth = input<CalendarMonthInput | null>(null);
  readonly monthNames = input<readonly string[] | null>(null);
  readonly shortMonthNames = input<readonly string[] | null>(null);
  readonly weekdayNames = input<readonly string[] | null>(null);
  readonly weekdayFullNames = input<readonly string[] | null>(null);
  readonly cls = input<string>('');

  readonly dateChange = output<CalendarEmittedValue | null>();
  readonly monthChange = output<CalendarYearMonth>();

  protected readonly todayUniversalDay: number = getTodayUniversalDay();
  private hasUserNavigated = false;
  private lastKnownSystem: CalendarSystem = 'AD';
  private lastViewCenterDay: number | null = null;

  // Canonical selection stored as UTC universal day indices (location-agnostic)
  protected readonly selectedSingleDay = signal<number | null>(null);
  protected readonly selectedRangeDays = signal<{ from: number | null; to: number | null } | null>(
    null,
  );
  protected readonly selectedMultipleDays = signal<number[]>([]);

  protected readonly focusedUniversalDay = signal<number | null>(null);
  protected readonly hoveredUniversalDay = signal<number | null>(null);

  // Resolved constraint boundaries in UTC universal day indices
  private readonly resolvedMinDay = signal<number | null>(null);
  private readonly resolvedMaxDay = signal<number | null>(null);
  private readonly resolvedDisabledDays = signal<Set<number>>(new Set());

  protected readonly activeConfig = computed<CalendarSystemConfig>(() =>
    getCalendarConfig(this.calendarSystem()),
  );

  protected readonly granularity = computed<CalendarSelectionGranularity>(() =>
    getFormatGranularity(this.format()),
  );

  protected readonly calendarSystemOptions = computed<CalendarSystemOption[]>(() => {
    const requested = this.availableCalendarSystems();
    const order = requested && requested.length > 0 ? requested : CALENDAR_SYSTEM_ORDER;
    return order
      .filter((id) => Boolean(CALENDAR_SYSTEMS[id]))
      .map((id) => {
        const cfg = CALENDAR_SYSTEMS[id];
        return { id: cfg.id, label: cfg.label, name: cfg.name };
      });
  });

  protected readonly showCalendarSwitcher = computed(
    () => this.allowCalendarSwitch() && this.calendarSystemOptions().length > 1,
  );

  protected readonly activeMonth = signal<CalendarYearMonth>(this.initialMonthFor('AD'));
  protected readonly activeYearPageStart = signal<number>(this.initialYearPageStartFor('AD'));

  protected readonly effectiveMonthNames = computed<readonly string[]>(() => {
    const override = this.monthNames();
    return override && override.length > 0 ? override : this.activeConfig().months;
  });

  protected readonly effectiveShortMonthNames = computed<readonly string[]>(() => {
    const override = this.shortMonthNames();
    return override && override.length > 0 ? override : this.activeConfig().shortMonths;
  });

  protected readonly effectiveWeekdays = computed(() => {
    const cfg = this.activeConfig();
    const rotated = getRotatedWeekdays(cfg);
    const customShort = this.weekdayNames();
    const customFull = this.weekdayFullNames();
    return {
      short: customShort && customShort.length === 7 ? customShort : rotated.short,
      full: customFull && customFull.length === 7 ? customFull : rotated.full,
    };
  });

  protected readonly monthCount = computed(() => Math.max(1, Math.floor(this.numberOfMonths())));

  protected readonly visibleBaseMonth = computed<CalendarYearMonth>(() => {
    const cfg = this.activeConfig();
    const base = this.activeMonth();
    const count = this.monthCount();
    const monthsInYear = cfg.monthsInYear || 12;

    if (this.granularity() === 'month-day') {
      const refYear = this.getMonthDayReferenceYear(cfg);
      const clampedMonth = Math.max(1, Math.min(monthsInYear, base.month));
      return { year: refYear, month: clampedMonth };
    }

    const totalMonths = (cfg.endYear - cfg.startYear + 1) * monthsInYear;
    const maxStartIdx = Math.max(0, totalMonths - count);
    const baseIdx = Math.min(
      maxStartIdx,
      Math.max(0, (base.year - cfg.startYear) * monthsInYear + (base.month - 1)),
    );
    return {
      year: cfg.startYear + Math.floor(baseIdx / monthsInYear),
      month: (baseIdx % monthsInYear) + 1,
    };
  });

  protected readonly monthOptions = computed(() =>
    this.effectiveShortMonthNames().map((label, idx) => ({ value: idx + 1, label })),
  );

  protected readonly yearOptions = computed(() => {
    const cfg = this.activeConfig();
    const minDay = this.resolvedMinDay();
    const maxDay = this.resolvedMaxDay();
    const minDate = minDay !== null ? cfg.fromUniversalDay(minDay) : null;
    const maxDate = maxDay !== null ? cfg.fromUniversalDay(maxDay) : null;
    const minY = minDate ? Math.max(cfg.startYear, minDate.year) : cfg.startYear;
    const maxY = maxDate ? Math.min(cfg.endYear, maxDate.year) : cfg.endYear;
    const years: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      years.push(y);
    }
    return years.length > 0 ? years : [cfg.startYear];
  });

  protected readonly canPrevMonth = computed(() => {
    const gran = this.granularity();
    const cfg = this.activeConfig();

    if (gran === 'month-day') return true;

    if (gran === 'month-year') {
      const baseYear = this.visibleBaseMonth().year;
      const minY = this.yearOptions()[0] ?? cfg.startYear;
      return baseYear > minY;
    }

    if (gran === 'year') {
      const minY = this.yearOptions()[0] ?? cfg.startYear;
      return this.activeYearPageStart() > minY;
    }

    if (gran === 'month') return false;

    const base = this.visibleBaseMonth();
    const minDay = this.resolvedMinDay();
    const min = minDay !== null ? cfg.fromUniversalDay(minDay) : null;
    if (min) {
      return base.year > min.year || (base.year === min.year && base.month > min.month);
    }
    return base.year > cfg.startYear || base.month > 1;
  });

  protected readonly canNextMonth = computed(() => {
    const gran = this.granularity();
    const cfg = this.activeConfig();
    const monthsInYear = cfg.monthsInYear || 12;

    if (gran === 'month-day') return true;

    if (gran === 'month-year') {
      const baseYear = this.visibleBaseMonth().year;
      const lastYear = Math.min(cfg.endYear, baseYear + this.monthCount() - 1);
      const maxY = this.yearOptions().at(-1) ?? cfg.endYear;
      return lastYear < maxY;
    }

    if (gran === 'year') {
      const maxY = this.yearOptions().at(-1) ?? cfg.endYear;
      return this.activeYearPageStart() + 11 < maxY;
    }

    if (gran === 'month') return false;

    const base = this.visibleBaseMonth();
    const last = addMonthsInSystem(cfg.id, base, this.monthCount() - 1);
    const maxDay = this.resolvedMaxDay();
    const max = maxDay !== null ? cfg.fromUniversalDay(maxDay) : null;
    if (max) {
      return last.year < max.year || (last.year === max.year && last.month < max.month);
    }
    return last.year < cfg.endYear || last.month < monthsInYear;
  });

  protected readonly liveAnnouncement = computed(() => {
    const gran = this.granularity();
    const cfg = this.activeConfig();
    const names = this.effectiveMonthNames();
    const base = this.visibleBaseMonth();
    const count = this.monthCount();

    if (gran === 'year') {
      const start = this.activeYearPageStart();
      const end = Math.min(cfg.endYear, start + 11);
      return `${cfg.name} ${start} to ${end}`;
    }

    if (gran === 'month') {
      return `${cfg.name} months`;
    }

    if (gran === 'month-year') {
      if (count === 1) return `${cfg.name} ${base.year}`;
      const endYear = Math.min(cfg.endYear, base.year + count - 1);
      return `${cfg.name} ${base.year} to ${endYear}`;
    }

    if (gran === 'month-day') {
      return `${names[base.month - 1] ?? ''}`;
    }

    if (count === 1) {
      return `${names[base.month - 1] ?? ''} ${base.year}`;
    }
    const last = addMonthsInSystem(cfg.id, base, count - 1);
    return `${names[base.month - 1] ?? ''} ${base.year} to ${names[last.month - 1] ?? ''} ${last.year}`;
  });

  // Day & Month-Day grid view
  protected readonly months = computed<CalendarMonthView[]>(() => {
    const gran = this.granularity();
    if (gran !== 'day' && gran !== 'month-day') return [];

    const cfg = this.activeConfig();
    const base = this.visibleBaseMonth();
    const count = gran === 'month-day' ? 1 : this.monthCount();
    const showOutside = this.showOutsideDays();
    const mNames = this.effectiveMonthNames();
    const wFull = cfg.weekdaysFull;
    const mode = this.mode();
    const hovered = this.hoveredUniversalDay();
    const isYearless = gran === 'month-day';

    const rangeBounds = this.resolveRangeUniversalBounds(hovered, mode);

    const rawMonths: {
      ym: CalendarYearMonth;
      daysInMonth: number;
      rawCells: {
        universalDay: number | null;
        date: CalendarDate | null;
        isOutside: boolean;
        isHidden: boolean;
        weekdayIndex: number;
      }[];
    }[] = [];

    for (let offset = 0; offset < count; offset++) {
      const ym = addMonthsInSystem(cfg.id, base, offset);
      const daysInMonth = cfg.getDaysInMonth(ym.year, ym.month);
      const firstDate: CalendarDate = { year: ym.year, month: ym.month, day: 1 };
      const firstUniversalDay = cfg.toUniversalDay(firstDate);
      if (firstUniversalDay === null) continue;

      const firstWeekday = getUniversalDayOfWeek(firstUniversalDay);
      const leadingSlots = (((firstWeekday - cfg.weekStartDay) % 7) + 7) % 7;
      const totalCells = Math.ceil((leadingSlots + daysInMonth) / 7) * 7;

      const rawCells: {
        universalDay: number | null;
        date: CalendarDate | null;
        isOutside: boolean;
        isHidden: boolean;
        weekdayIndex: number;
      }[] = [];

      for (let i = 0; i < totalCells; i++) {
        const dayOffset = i - leadingSlots;
        const isOutside = dayOffset < 0 || dayOffset >= daysInMonth;
        const universalDay = firstUniversalDay + dayOffset;
        const date = cfg.fromUniversalDay(universalDay);
        const isHidden = !date || (isOutside && !showOutside);
        rawCells.push({
          universalDay: isHidden ? null : universalDay,
          date: isHidden ? null : date,
          isOutside,
          isHidden,
          weekdayIndex: getUniversalDayOfWeek(universalDay),
        });
      }

      rawMonths.push({ ym, daysInMonth, rawCells });
    }

    const focusTargetDay = this.resolveDayFocusTarget(rawMonths);

    return rawMonths.map((raw, mIdx) => {
      const weeks: CalendarWeekRow[] = [];
      for (let w = 0; w < raw.rawCells.length; w += 7) {
        const slice = raw.rawCells.slice(w, w + 7);
        const cells: CalendarDayCell[] = slice.map((slot, cIdx) => {
          const date = slot.date;
          const uDay = slot.universalDay;
          const isOutside = slot.isOutside;
          const isHidden = slot.isHidden || !date || uDay === null;
          const isDisabled = isHidden || this.isUniversalDayDisabled(uDay);
          const isToday = !isHidden && this.isCellToday(uDay, date, isYearless, cfg);

          let isSelected = false;
          let isRangeStart = false;
          let isRangeEnd = false;
          let isRangeMiddle = false;
          let isRangePreview = false;

          if (!isHidden && !isOutside && date && uDay !== null) {
            const cmpTarget = isYearless
              ? this.toComparableMonthDay(date)
              : uDay;

            if (mode === 'single') {
              const sel = this.selectedSingleDay();
              if (sel !== null) {
                isSelected = isYearless
                  ? this.matchesMonthDay(sel, date, cfg)
                  : sel === uDay;
              }
            } else if (mode === 'multiple') {
              const list = this.selectedMultipleDays();
              isSelected = isYearless
                ? list.some((d) => this.matchesMonthDay(d, date, cfg))
                : list.includes(uDay);
            } else if (mode === 'range' && rangeBounds) {
              const startVal = isYearless
                ? this.universalToMonthDayScore(rangeBounds.start, cfg)
                : rangeBounds.start;
              const endVal =
                rangeBounds.end !== null
                  ? isYearless
                    ? this.universalToMonthDayScore(rangeBounds.end, cfg)
                    : rangeBounds.end
                  : null;
              const isPreview = rangeBounds.isPreview;

              if (startVal !== null && endVal !== null) {
                const lo = Math.min(startVal, endVal);
                const hi = Math.max(startVal, endVal);
                if (cmpTarget === lo) {
                  isRangeStart = true;
                  isSelected = true;
                }
                if (cmpTarget === hi) {
                  isRangeEnd = true;
                  isSelected = true;
                }
                if (cmpTarget > lo && cmpTarget < hi) {
                  isRangeMiddle = !isPreview;
                  isRangePreview = isPreview;
                }
              } else if (startVal !== null && cmpTarget === startVal) {
                isRangeStart = true;
                isRangeEnd = true;
                isSelected = true;
              }
            }
          }

          const isFocusable =
            !isHidden && !isDisabled && focusTargetDay !== null && uDay === focusTargetDay;

          const mName = date ? (mNames[date.month - 1] ?? '') : '';
          const wName = wFull[slot.weekdayIndex] ?? '';
          const ariaLabel = date
            ? isYearless
              ? `${mName} ${date.day}`
              : `${wName}, ${mName} ${date.day}, ${date.year}`
            : '';

          return {
            key: date
              ? `${raw.ym.year}-${raw.ym.month}-${formatCalendarDateKey(date)}`
              : `empty-${mIdx}-${w}-${cIdx}`,
            dateKey: date ? formatCalendarDateKey(date) : '',
            universalDay: uDay,
            date,
            day: date ? date.day : null,
            ariaLabel,
            isOutside,
            isHidden,
            isToday,
            isSelected,
            isRangeStart,
            isRangeEnd,
            isRangeMiddle,
            isRangePreview,
            isDisabled,
            isFocusable,
          };
        });

        weeks.push({
          key: `${raw.ym.year}-${raw.ym.month}-w${w / 7}`,
          cells,
        });
      }

      const monthName = mNames[raw.ym.month - 1] ?? '';
      return {
        key: `${cfg.id}-${raw.ym.year}-${raw.ym.month}`,
        captionId: `ui-cal-caption-${this.uid}-${mIdx}`,
        year: raw.ym.year,
        month: raw.ym.month,
        label: isYearless ? monthName : `${monthName} ${raw.ym.year}`,
        weeks,
      };
    });
  });

  // Month-Year / Month / Year grid views
  protected readonly periodViews = computed<CalendarPeriodGridView[]>(() => {
    const gran = this.granularity();
    if (gran !== 'month-year' && gran !== 'month' && gran !== 'year') return [];

    const cfg = this.activeConfig();
    const mode = this.mode();
    const hovered = this.hoveredUniversalDay();
    const mNames = this.effectiveMonthNames();
    const shortMNames = this.effectiveShortMonthNames();
    const todayDate = cfg.fromUniversalDay(this.todayUniversalDay);
    const monthsInYear = cfg.monthsInYear || 12;
    const rangeBounds = this.resolveRangeUniversalBounds(hovered, mode);

    if (gran === 'year') {
      const startYear = this.activeYearPageStart();
      const years: CalendarPeriodCell[] = [];

      const toYearScore = (uDay: number): number | null => {
        const d = cfg.fromUniversalDay(uDay);
        return d ? d.year : null;
      };

      for (let i = 0; i < 12; i++) {
        const y = startYear + i;
        const inRange = y >= cfg.startYear && y <= cfg.endYear;
        const uDay = inRange ? (cfg.toUniversalDay({ year: y, month: 1, day: 1 }) ?? -1) : -1;
        const isDisabled = !inRange || uDay < 0 || this.isYearDisabled(y, cfg);

        let isSelected = false;
        let isRangeStart = false;
        let isRangeEnd = false;
        let isRangeMiddle = false;
        let isRangePreview = false;

        if (!isDisabled) {
          if (mode === 'single') {
            const sel = this.selectedSingleDay();
            isSelected = sel !== null && toYearScore(sel) === y;
          } else if (mode === 'multiple') {
            isSelected = this.selectedMultipleDays().some((d) => toYearScore(d) === y);
          } else if (mode === 'range' && rangeBounds) {
            const startY = toYearScore(rangeBounds.start);
            const endY = rangeBounds.end !== null ? toYearScore(rangeBounds.end) : null;
            if (startY !== null && endY !== null) {
              const lo = Math.min(startY, endY);
              const hi = Math.max(startY, endY);
              if (y === lo) {
                isRangeStart = true;
                isSelected = true;
              }
              if (y === hi) {
                isRangeEnd = true;
                isSelected = true;
              }
              if (y > lo && y < hi) {
                isRangeMiddle = !rangeBounds.isPreview;
                isRangePreview = rangeBounds.isPreview;
              }
            } else if (startY !== null && y === startY) {
              isRangeStart = true;
              isRangeEnd = true;
              isSelected = true;
            }
          }
        }

        years.push({
          key: `${cfg.id}-y-${y}`,
          periodKey: `${y}-01-01`,
          universalDay: uDay,
          year: y,
          month: 1,
          label: String(y),
          ariaLabel: String(y),
          isCurrent: todayDate?.year === y,
          isSelected,
          isRangeStart,
          isRangeEnd,
          isRangeMiddle,
          isRangePreview,
          isDisabled,
          isFocusable: false,
        });
      }

      this.assignPeriodFocusTarget(years, todayDate?.year ?? null, 'year');

      const endYear = Math.min(cfg.endYear, startYear + 11);
      return [
        {
          key: `${cfg.id}-years-${startYear}`,
          captionId: `ui-cal-caption-${this.uid}-0`,
          year: startYear,
          label: `${startYear} – ${endYear}`,
          rows: this.chunkIntoRows(years, 3),
        },
      ];
    }

    // 'month-year' or 'month'
    const baseYear =
      gran === 'month' ? (todayDate?.year ?? cfg.startYear) : this.visibleBaseMonth().year;
    const count = gran === 'month' ? 1 : this.monthCount();
    const views: CalendarPeriodGridView[] = [];

    const toYmScore = (uDay: number): number | null => {
      const d = cfg.fromUniversalDay(uDay);
      if (!d) return null;
      return gran === 'month' ? d.month : d.year * monthsInYear + (d.month - 1);
    };

    for (let offset = 0; offset < count; offset++) {
      const year = baseYear + offset;
      if (year > cfg.endYear) break;

      const cells: CalendarPeriodCell[] = [];
      for (let m = 1; m <= monthsInYear; m++) {
        const uDay = cfg.toUniversalDay({ year, month: m, day: 1 }) ?? -1;
        const isDisabled = uDay < 0 || this.isMonthDisabled(year, m, cfg);
        const targetScore = gran === 'month' ? m : year * monthsInYear + (m - 1);

        let isSelected = false;
        let isRangeStart = false;
        let isRangeEnd = false;
        let isRangeMiddle = false;
        let isRangePreview = false;

        if (!isDisabled) {
          if (mode === 'single') {
            const sel = this.selectedSingleDay();
            isSelected = sel !== null && toYmScore(sel) === targetScore;
          } else if (mode === 'multiple') {
            isSelected = this.selectedMultipleDays().some((d) => toYmScore(d) === targetScore);
          } else if (mode === 'range' && rangeBounds) {
            const startScore = toYmScore(rangeBounds.start);
            const endScore = rangeBounds.end !== null ? toYmScore(rangeBounds.end) : null;
            if (startScore !== null && endScore !== null) {
              const lo = Math.min(startScore, endScore);
              const hi = Math.max(startScore, endScore);
              if (targetScore === lo) {
                isRangeStart = true;
                isSelected = true;
              }
              if (targetScore === hi) {
                isRangeEnd = true;
                isSelected = true;
              }
              if (targetScore > lo && targetScore < hi) {
                isRangeMiddle = !rangeBounds.isPreview;
                isRangePreview = rangeBounds.isPreview;
              }
            } else if (startScore !== null && targetScore === startScore) {
              isRangeStart = true;
              isRangeEnd = true;
              isSelected = true;
            }
          }
        }

        const shortLabel = shortMNames[m - 1] ?? String(m);
        const fullLabel = mNames[m - 1] ?? shortLabel;

        cells.push({
          key: `${cfg.id}-m-${year}-${m}`,
          periodKey: `${year}-${String(m).padStart(2, '0')}-01`,
          universalDay: uDay,
          year,
          month: m,
          label: shortLabel,
          ariaLabel: gran === 'month' ? fullLabel : `${fullLabel} ${year}`,
          isCurrent:
            gran === 'month'
              ? todayDate?.month === m
              : todayDate?.year === year && todayDate?.month === m,
          isSelected,
          isRangeStart,
          isRangeEnd,
          isRangeMiddle,
          isRangePreview,
          isDisabled,
          isFocusable: false,
        });
      }

      if (offset === 0) {
        this.assignPeriodFocusTarget(cells, todayDate?.month ?? null, gran);
      }

      views.push({
        key: `${cfg.id}-ym-${year}`,
        captionId: `ui-cal-caption-${this.uid}-${offset}`,
        year,
        label: gran === 'month' ? cfg.name : String(year),
        rows: this.chunkIntoRows(cells, 3),
      });
    }

    return views;
  });

  constructor() {
    super();

    // Initialize system-aware view
    effect(() => {
      const sys = this.calendarSystem();
      if (sys !== this.lastKnownSystem) {
        const previous = this.lastKnownSystem;
        this.lastKnownSystem = sys;
        untracked(() => this.syncViewOnSystemChange(previous, sys));
      }
    });

    // Resolve minDate, maxDate, disabledDates into UTC universal day indices
    effect(() => {
      const min = this.minDate();
      const sys = untracked(() => this.calendarSystem());
      const fmt = untracked(() => this.format());
      this.resolvedMinDay.set(min !== null ? this.resolveSingleInputToUniversalDay(min, sys, fmt) : null);
    });

    effect(() => {
      const max = this.maxDate();
      const sys = untracked(() => this.calendarSystem());
      const fmt = untracked(() => this.format());
      this.resolvedMaxDay.set(max !== null ? this.resolveSingleInputToUniversalDay(max, sys, fmt) : null);
    });

    effect(() => {
      const disabledList = this.disabledDates();
      const sys = untracked(() => this.calendarSystem());
      const fmt = untracked(() => this.format());
      const next = new Set<number>();
      for (const item of disabledList) {
        const u = this.resolveSingleInputToUniversalDay(item, sys, fmt);
        if (u !== null) next.add(u);
      }
      this.resolvedDisabledDays.set(next);
    });

    // Sync defaultMonth when provided and user hasn't navigated
    effect(() => {
      const def = this.defaultMonth();
      if (def && !this.hasUserNavigated) {
        const sys = untracked(() => this.calendarSystem());
        const fmt = untracked(() => this.format());
        const ym = this.parseMonthInput(def, sys, fmt);
        if (ym) {
          this.activeMonth.set(clampYearMonthInSystem(sys, ym));
          this.activeYearPageStart.set(this.computeYearPageStart(ym.year, getCalendarConfig(sys)));
        }
      }
    });

    // Sync standalone [value] input
    effect(() => {
      const external = this.value();
      if (external !== undefined) {
        const sys = untracked(() => this.calendarSystem());
        const fmt = untracked(() => this.format());
        untracked(() => this.applyExternalValue(external, sys, fmt, false));
      }
    });
  }

  override writeValue(v: CalendarValue | null): void {
    super.writeValue(v);
    this.applyExternalValue(v, this.calendarSystem(), this.format(), true);
  }

  switchCalendarSystem(targetSystem: CalendarSystem): void {
    if (this.isDisabled() || !this.allowCalendarSwitch()) return;
    if (!CALENDAR_SYSTEMS[targetSystem] || targetSystem === this.calendarSystem()) return;
    // Record current view anchor before changing system
    this.lastViewCenterDay = this.captureCurrentViewUniversalDay();
    this.calendarSystem.set(targetSystem);
  }

  prevMonth(): void {
    if (this.isDisabled() || !this.canPrevMonth()) return;
    const gran = this.granularity();
    const sys = this.calendarSystem();
    const cfg = this.activeConfig();

    if (gran === 'year') {
      const nextStart = Math.max(cfg.startYear, this.activeYearPageStart() - 12);
      this.hasUserNavigated = true;
      this.activeYearPageStart.set(nextStart);
      this.lastViewCenterDay = cfg.toUniversalDay({ year: nextStart, month: 1, day: 1 });
      return;
    }

    if (gran === 'month-year') {
      const current = this.visibleBaseMonth();
      this.navigateToMonth({ year: current.year - 1, month: current.month });
      return;
    }

    if (gran === 'month-day') {
      const monthsInYear = cfg.monthsInYear || 12;
      const current = this.visibleBaseMonth();
      const prevM = current.month === 1 ? monthsInYear : current.month - 1;
      this.navigateToMonth({ year: current.year, month: prevM });
      return;
    }

    this.navigateToMonth(addMonthsInSystem(sys, this.visibleBaseMonth(), -1));
  }

  nextMonth(): void {
    if (this.isDisabled() || !this.canNextMonth()) return;
    const gran = this.granularity();
    const sys = this.calendarSystem();
    const cfg = this.activeConfig();

    if (gran === 'year') {
      const maxStart = Math.max(cfg.startYear, cfg.endYear - 11);
      const nextStart = Math.min(maxStart, this.activeYearPageStart() + 12);
      this.hasUserNavigated = true;
      this.activeYearPageStart.set(nextStart);
      this.lastViewCenterDay = cfg.toUniversalDay({ year: nextStart, month: 1, day: 1 });
      return;
    }

    if (gran === 'month-year') {
      const current = this.visibleBaseMonth();
      this.navigateToMonth({ year: current.year + 1, month: current.month });
      return;
    }

    if (gran === 'month-day') {
      const monthsInYear = cfg.monthsInYear || 12;
      const current = this.visibleBaseMonth();
      const nextM = current.month === monthsInYear ? 1 : current.month + 1;
      this.navigateToMonth({ year: current.year, month: nextM });
      return;
    }

    this.navigateToMonth(addMonthsInSystem(sys, this.visibleBaseMonth(), 1));
  }

  onMonthSelect(monthIndexOffset: number, event: Event): void {
    const cfg = this.activeConfig();
    const monthsInYear = cfg.monthsInYear || 12;
    const raw = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(raw) || raw < 1 || raw > monthsInYear) return;
    const currentShown = addMonthsInSystem(cfg.id, this.visibleBaseMonth(), monthIndexOffset);
    const targetBase = addMonthsInSystem(cfg.id, { year: currentShown.year, month: raw }, -monthIndexOffset);
    this.navigateToMonth(targetBase);
  }

  onYearSelect(monthIndexOffset: number, event: Event): void {
    const cfg = this.activeConfig();
    const raw = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(raw) || raw < cfg.startYear || raw > cfg.endYear) return;

    if (this.granularity() === 'month-year') {
      const targetYear = Math.max(cfg.startYear, raw - monthIndexOffset);
      this.navigateToMonth({ year: targetYear, month: 1 });
      return;
    }

    const currentShown = addMonthsInSystem(cfg.id, this.visibleBaseMonth(), monthIndexOffset);
    const targetBase = addMonthsInSystem(cfg.id, { year: raw, month: currentShown.month }, -monthIndexOffset);
    this.navigateToMonth(targetBase);
  }

  onDayClick(cell: CalendarDayCell): void {
    if (this.isDisabled() || cell.isDisabled || !cell.date || cell.universalDay === null) return;

    const clickedDay = cell.universalDay;
    this.focusedUniversalDay.set(clickedDay);
    this.onTouched();

    if (cell.isOutside) {
      this.navigateToMonth({ year: cell.date.year, month: cell.date.month });
    }

    this.applyUniversalDaySelection(clickedDay);
  }

  onPeriodClick(cell: CalendarPeriodCell): void {
    if (this.isDisabled() || cell.isDisabled || cell.universalDay < 0) return;
    this.focusedUniversalDay.set(cell.universalDay);
    this.onTouched();
    this.applyUniversalDaySelection(cell.universalDay);
  }

  onDayMouseEnter(cell: CalendarDayCell): void {
    if (this.mode() !== 'range' || cell.isDisabled || cell.universalDay === null) return;
    const range = this.selectedRangeDays();
    if (range?.from !== null && range?.from !== undefined && range.to === null) {
      this.hoveredUniversalDay.set(cell.universalDay);
    }
  }

  onPeriodMouseEnter(cell: CalendarPeriodCell): void {
    if (this.mode() !== 'range' || cell.isDisabled || cell.universalDay < 0) return;
    const range = this.selectedRangeDays();
    if (range?.from !== null && range?.from !== undefined && range.to === null) {
      this.hoveredUniversalDay.set(cell.universalDay);
    }
  }

  onGridMouseLeave(): void {
    if (this.hoveredUniversalDay() !== null) {
      this.hoveredUniversalDay.set(null);
    }
  }

  onDayFocus(cell: CalendarDayCell): void {
    if (cell.universalDay !== null && !cell.isDisabled) {
      this.focusedUniversalDay.set(cell.universalDay);
    }
  }

  onPeriodFocus(cell: CalendarPeriodCell): void {
    if (cell.universalDay >= 0 && !cell.isDisabled) {
      this.focusedUniversalDay.set(cell.universalDay);
    }
  }

  onGridKeydown(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      this.isDisabled()
    ) {
      return;
    }

    const origin = event.composedPath()[0];
    if (
      !(origin instanceof HTMLElement) ||
      origin.matches(':read-write, select, input[type="range"], [role="slider"]')
    ) {
      return;
    }

    const isPeriodBtn = origin.classList.contains('cal-period');
    const isDayBtn = origin.classList.contains('cal-day');
    if (!isDayBtn && !isPeriodBtn) return;

    if (isPeriodBtn) {
      this.handlePeriodGridKeydown(event, origin);
      return;
    }

    const key = event.key;
    const currentKey = origin.dataset['date'];
    if (!currentKey) return;

    const cfg = this.activeConfig();
    const currentDate = this.parseDateKeyInSystem(currentKey, cfg);
    if (!currentDate) return;
    const currentUniversal = cfg.toUniversalDay(currentDate);
    if (currentUniversal === null) return;

    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      const visualTarget = this.findVisualSpatialCandidate(origin, key, 'button.cal-day:not(:disabled)');
      if (visualTarget) {
        const targetStr = visualTarget.dataset['date'];
        const targetDate = targetStr ? this.parseDateKeyInSystem(targetStr, cfg) : null;
        const targetUniversal = targetDate ? cfg.toUniversalDay(targetDate) : null;
        if (targetUniversal !== null && !this.isUniversalDayDisabled(targetUniversal)) {
          event.preventDefault();
          this.focusedUniversalDay.set(targetUniversal);
          visualTarget.tabIndex = 0;
          visualTarget.focus();
          visualTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          return;
        }
      }

      const delta =
        key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : key === 'ArrowUp' ? -7 : 7;
      const nextUniversal = this.stepToAvailableUniversalDay(currentUniversal, delta);
      if (nextUniversal !== null) {
        event.preventDefault();
        this.focusUniversalDay(nextUniversal);
      }
      return;
    }

    if (key === 'Home') {
      event.preventDefault();
      const dow = getUniversalDayOfWeek(currentUniversal);
      const colOffset = (((dow - cfg.weekStartDay) % 7) + 7) % 7;
      const startOfWeek = currentUniversal - colOffset;
      if (!this.isUniversalDayDisabled(startOfWeek)) {
        this.focusUniversalDay(startOfWeek);
      }
      return;
    }

    if (key === 'End') {
      event.preventDefault();
      const dow = getUniversalDayOfWeek(currentUniversal);
      const colOffset = (((dow - cfg.weekStartDay) % 7) + 7) % 7;
      const endOfWeek = currentUniversal + (6 - colOffset);
      if (!this.isUniversalDayDisabled(endOfWeek)) {
        this.focusUniversalDay(endOfWeek);
      }
      return;
    }

    if (key === 'PageUp' || key === 'PageDown') {
      event.preventDefault();
      const monthDelta = key === 'PageUp' ? -1 : 1;
      const shiftedYm = addMonthsInSystem(
        cfg.id,
        { year: currentDate.year, month: currentDate.month },
        monthDelta,
      );
      const maxDay = cfg.getDaysInMonth(shiftedYm.year, shiftedYm.month);
      const candidate: CalendarDate = {
        year: shiftedYm.year,
        month: shiftedYm.month,
        day: Math.min(currentDate.day, maxDay),
      };
      const targetUniversal = cfg.toUniversalDay(candidate);
      if (targetUniversal !== null && !this.isUniversalDayDisabled(targetUniversal)) {
        this.focusUniversalDay(targetUniversal);
      }
    }
  }

  private handlePeriodGridKeydown(event: KeyboardEvent, origin: HTMLElement): void {
    const key = event.key;
    if (
      key !== 'ArrowLeft' &&
      key !== 'ArrowRight' &&
      key !== 'ArrowUp' &&
      key !== 'ArrowDown' &&
      key !== 'Home' &&
      key !== 'End'
    ) {
      return;
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      const target = this.findVisualSpatialCandidate(origin, key, 'button.cal-period:not(:disabled)');
      if (target) {
        event.preventDefault();
        const u = Number(target.dataset['universal']);
        if (Number.isInteger(u)) this.focusedUniversalDay.set(u);
        target.tabIndex = 0;
        target.focus();
        target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
      return;
    }

    const buttons = Array.from(
      this.hostRef.nativeElement.querySelectorAll<HTMLButtonElement>('button.cal-period:not(:disabled)'),
    );
    if (buttons.length === 0) return;
    const target = key === 'Home' ? buttons[0] : buttons[buttons.length - 1];
    event.preventDefault();
    const u = Number(target.dataset['universal']);
    if (Number.isInteger(u)) this.focusedUniversalDay.set(u);
    target.tabIndex = 0;
    target.focus();
  }

  private applyUniversalDaySelection(clickedDay: number): void {
    const mode = this.mode();
    const cfg = this.activeConfig();
    const gran = this.granularity();

    if (mode === 'single') {
      const current = this.selectedSingleDay();
      const isSame =
        current !== null &&
        (gran === 'month-day'
          ? this.matchesMonthDay(current, cfg.fromUniversalDay(clickedDay), cfg)
          : gran === 'month-year'
            ? this.matchesMonthYear(current, clickedDay, cfg)
            : gran === 'year'
              ? this.matchesYear(current, clickedDay, cfg)
              : gran === 'month'
                ? this.matchesMonthOnly(current, clickedDay, cfg)
                : current === clickedDay);

      if (!this.required() && isSame) {
        this.selectedSingleDay.set(null);
        this.emitDual(null);
      } else {
        this.selectedSingleDay.set(clickedDay);
        this.emitDual(this.buildEmittedPayload());
      }
      return;
    }

    if (mode === 'multiple') {
      const list = this.selectedMultipleDays();
      const existingIdx = list.findIndex((d) =>
        gran === 'month-day'
          ? this.matchesMonthDay(d, cfg.fromUniversalDay(clickedDay), cfg)
          : gran === 'month-year'
            ? this.matchesMonthYear(d, clickedDay, cfg)
            : gran === 'year'
              ? this.matchesYear(d, clickedDay, cfg)
              : gran === 'month'
                ? this.matchesMonthOnly(d, clickedDay, cfg)
                : d === clickedDay,
      );

      if (existingIdx >= 0) {
        if (this.required() && list.length <= 1) return;
        const next = list.filter((_, idx) => idx !== existingIdx);
        this.selectedMultipleDays.set(next);
        this.emitDual(this.buildEmittedPayload());
      } else {
        const next = [...list, clickedDay].sort((a, b) => a - b);
        this.selectedMultipleDays.set(next);
        this.emitDual(this.buildEmittedPayload());
      }
      return;
    }

    // mode === 'range'
    const range = this.selectedRangeDays();
    if (!range || range.from === null || (range.from !== null && range.to !== null)) {
      this.hoveredUniversalDay.set(null);
      this.selectedRangeDays.set({ from: clickedDay, to: null });
      this.emitDual(this.buildEmittedPayload());
      return;
    }

    if (clickedDay < range.from) {
      this.selectedRangeDays.set({ from: clickedDay, to: range.from });
    } else {
      this.selectedRangeDays.set({ from: range.from, to: clickedDay });
    }
    this.hoveredUniversalDay.set(null);
    this.emitDual(this.buildEmittedPayload());
  }

  private emitDual(payload: CalendarEmittedValue | null): void {
    this.emit(payload);
    this.dateChange.emit(payload);
  }

  private buildEmittedPayload(): CalendarEmittedValue | null {
    const mode = this.mode();
    const fmt = this.format();

    if (mode === 'single') {
      const day = this.selectedSingleDay();
      if (day === null) return null;
      return {
        english: formatUniversalDay(day, fmt, 'AD'),
        nepali: formatUniversalDay(day, fmt, 'BS'),
      };
    }

    if (mode === 'multiple') {
      const days = this.selectedMultipleDays();
      return {
        english: days.map((d) => formatUniversalDay(d, fmt, 'AD')),
        nepali: days.map((d) => formatUniversalDay(d, fmt, 'BS')),
      };
    }

    const range = this.selectedRangeDays();
    if (!range || (range.from === null && range.to === null)) return null;
    return {
      english: {
        from: formatUniversalDay(range.from, fmt, 'AD'),
        to: formatUniversalDay(range.to, fmt, 'AD'),
      },
      nepali: {
        from: formatUniversalDay(range.from, fmt, 'BS'),
        to: formatUniversalDay(range.to, fmt, 'BS'),
      },
    };
  }

  private applyExternalValue(
    v: CalendarValue | null,
    system: CalendarSystem,
    format: string,
    fromWriteValue: boolean,
  ): void {
    const mode = this.mode();

    if (v === null || v === undefined) {
      this.selectedSingleDay.set(null);
      this.selectedRangeDays.set(null);
      this.selectedMultipleDays.set([]);
      return;
    }

    if (mode === 'single') {
      const uDay = this.resolveSingleInputToUniversalDay(v as CalendarDateInput, system, format);
      this.selectedSingleDay.set(uDay);
      if (uDay !== null && (!this.hasUserNavigated || fromWriteValue) && !this.defaultMonth()) {
        this.navigateViewToUniversalDay(uDay, system);
      }
      return;
    }

    if (mode === 'range') {
      const range = this.resolveRangeInputToUniversalDays(v as CalendarRangeInput, system, format);
      this.selectedRangeDays.set(range);
      const anchor = range?.from ?? range?.to ?? null;
      if (anchor !== null && (!this.hasUserNavigated || fromWriteValue) && !this.defaultMonth()) {
        this.navigateViewToUniversalDay(anchor, system);
      }
      return;
    }

    // mode === 'multiple'
    const days = this.resolveMultipleInputToUniversalDays(v as CalendarMultipleInput, system, format);
    this.selectedMultipleDays.set(days);
    if (days.length > 0 && (!this.hasUserNavigated || fromWriteValue) && !this.defaultMonth()) {
      this.navigateViewToUniversalDay(days[0], system);
    }
  }

  private resolveSingleInputToUniversalDay(
    inputVal: unknown,
    system: CalendarSystem,
    format: string,
  ): number | null {
    if (inputVal === null || inputVal === undefined) return null;

    if (isDualPayload(inputVal)) {
      const activeBranch = system === 'BS' ? inputVal.nepali : inputVal.english;
      if (activeBranch !== null && activeBranch !== undefined) {
        const u = this.resolvePrimitiveToUniversalDay(activeBranch, system, format);
        if (u !== null) return u;
      }
      if (inputVal.english !== null && inputVal.english !== undefined) {
        const u = this.resolvePrimitiveToUniversalDay(inputVal.english, 'AD', format);
        if (u !== null) return u;
      }
      if (inputVal.nepali !== null && inputVal.nepali !== undefined) {
        const u = this.resolvePrimitiveToUniversalDay(inputVal.nepali, 'BS', format);
        if (u !== null) return u;
      }
      return null;
    }

    return this.resolvePrimitiveToUniversalDay(inputVal, system, format);
  }

  private resolvePrimitiveToUniversalDay(
    val: unknown,
    system: CalendarSystem,
    format: string,
  ): number | null {
    if (val === null || val === undefined) return null;
    if (val instanceof Date) {
      if (Number.isNaN(val.getTime())) return null;
      return gregorianToUniversalDay(val.getFullYear(), val.getMonth() + 1, val.getDate());
    }
    const cfg = getCalendarConfig(system);
    if (isCalendarDateObj(val)) {
      return cfg.toUniversalDay(val);
    }
    if (typeof val === 'string') {
      const refYear =
        getFormatGranularity(format) === 'month-day'
          ? this.getMonthDayReferenceYear(cfg)
          : undefined;
      const parsed = parseFormattedDate(val, format, system, refYear);
      return parsed ? cfg.toUniversalDay(parsed) : null;
    }
    return null;
  }

  private resolveRangeInputToUniversalDays(
    inputVal: unknown,
    system: CalendarSystem,
    format: string,
  ): { from: number | null; to: number | null } | null {
    if (!inputVal) return null;

    if (isDualPayload(inputVal)) {
      const preferSys: CalendarSystem = system === 'BS' ? 'BS' : 'AD';
      const primaryBranch = preferSys === 'BS' ? inputVal.nepali : inputVal.english;
      const fallbackSys: CalendarSystem = preferSys === 'BS' ? 'AD' : 'BS';
      const fallbackBranch = preferSys === 'BS' ? inputVal.english : inputVal.nepali;

      if (isRangePayload(primaryBranch)) {
        const from = this.resolvePrimitiveToUniversalDay(primaryBranch.from, preferSys, format);
        const to = this.resolvePrimitiveToUniversalDay(primaryBranch.to, preferSys, format);
        if (from !== null || to !== null) return { from, to };
      }
      if (isRangePayload(fallbackBranch)) {
        const from = this.resolvePrimitiveToUniversalDay(fallbackBranch.from, fallbackSys, format);
        const to = this.resolvePrimitiveToUniversalDay(fallbackBranch.to, fallbackSys, format);
        if (from !== null || to !== null) return { from, to };
      }
      return null;
    }

    if (isRangePayload(inputVal)) {
      const from = this.resolveSingleInputToUniversalDay(inputVal.from, system, format);
      const to = this.resolveSingleInputToUniversalDay(inputVal.to, system, format);
      if (from === null && to === null) return null;
      return { from, to };
    }

    return null;
  }

  private resolveMultipleInputToUniversalDays(
    inputVal: unknown,
    system: CalendarSystem,
    format: string,
  ): number[] {
    if (!inputVal) return [];

    let items: unknown[] | null = null;
    let targetSystem = system;

    if (Array.isArray(inputVal)) {
      items = inputVal;
    } else if (isDualPayload(inputVal)) {
      if (system === 'BS' && Array.isArray(inputVal.nepali) && inputVal.nepali.length > 0) {
        items = inputVal.nepali;
        targetSystem = 'BS';
      } else if (system === 'AD' && Array.isArray(inputVal.english) && inputVal.english.length > 0) {
        items = inputVal.english;
        targetSystem = 'AD';
      } else if (Array.isArray(inputVal.english) && inputVal.english.length > 0) {
        items = inputVal.english;
        targetSystem = 'AD';
      } else if (Array.isArray(inputVal.nepali) && inputVal.nepali.length > 0) {
        items = inputVal.nepali;
        targetSystem = 'BS';
      }
    }

    if (!items) return [];

    const resolved: number[] = [];
    const seen = new Set<number>();
    for (const item of items) {
      const u = this.resolveSingleInputToUniversalDay(item, targetSystem, format);
      if (u !== null && !seen.has(u)) {
        seen.add(u);
        resolved.push(u);
      }
    }
    return resolved.sort((a, b) => a - b);
  }

  private parseMonthInput(
    val: CalendarMonthInput,
    system: CalendarSystem,
    format: string,
  ): CalendarYearMonth | null {
    const cfg = getCalendarConfig(system);
    if (val instanceof Date) {
      if (Number.isNaN(val.getTime())) return null;
      const u = gregorianToUniversalDay(val.getFullYear(), val.getMonth() + 1, val.getDate());
      const converted = cfg.fromUniversalDay(u);
      return converted ? { year: converted.year, month: converted.month } : null;
    }
    if (isCalendarDateObj(val) || isCalendarYearMonthObj(val)) {
      return { year: val.year, month: val.month };
    }
    if (typeof val === 'string') {
      const parsed =
        parseFormattedDate(val, format, system) ??
        parseFormattedDate(val, 'yyyy-mm', system) ??
        parseFormattedDate(val, 'mm-yyyy', system);
      return parsed ? { year: parsed.year, month: parsed.month } : null;
    }
    return null;
  }

  private syncViewOnSystemChange(fromSystem: CalendarSystem, toSystem: CalendarSystem): void {
    const cfg = getCalendarConfig(toSystem);
    const anchorDay =
      this.getSelectionAnchorUniversalDay() ??
      this.lastViewCenterDay ??
      this.captureViewCenterForSystem(fromSystem);

    this.lastViewCenterDay = null;
    this.focusedUniversalDay.set(null);
    this.hoveredUniversalDay.set(null);

    if (anchorDay !== null) {
      const converted = cfg.fromUniversalDay(anchorDay);
      if (converted) {
        this.activeMonth.set(clampYearMonthInSystem(toSystem, { year: converted.year, month: converted.month }));
        this.activeYearPageStart.set(this.computeYearPageStart(converted.year, cfg));
        return;
      }
    }

    const fallback = this.initialMonthFor(toSystem);
    this.activeMonth.set(fallback);
    this.activeYearPageStart.set(this.computeYearPageStart(fallback.year, cfg));
  }

  private captureCurrentViewUniversalDay(): number | null {
    return this.captureViewCenterForSystem(this.calendarSystem());
  }

  private captureViewCenterForSystem(system: CalendarSystem): number | null {
    const cfg = getCalendarConfig(system);
    if (this.granularity() === 'year') {
      const y = Math.min(cfg.endYear, Math.max(cfg.startYear, this.activeYearPageStart()));
      return cfg.toUniversalDay({ year: y, month: 1, day: 1 });
    }
    const ym = clampYearMonthInSystem(system, this.activeMonth());
    const days = cfg.getDaysInMonth(ym.year, ym.month);
    const midDay = Math.min(15, Math.max(1, days));
    return cfg.toUniversalDay({ year: ym.year, month: ym.month, day: midDay });
  }

  private navigateViewToUniversalDay(uDay: number, system: CalendarSystem): void {
    const cfg = getCalendarConfig(system);
    const d = cfg.fromUniversalDay(uDay);
    if (!d) return;
    this.activeMonth.set(clampYearMonthInSystem(system, { year: d.year, month: d.month }));
    this.activeYearPageStart.set(this.computeYearPageStart(d.year, cfg));
  }

  private getSelectionAnchorUniversalDay(): number | null {
    const mode = this.mode();
    if (mode === 'single') return this.selectedSingleDay();
    if (mode === 'range') {
      const r = this.selectedRangeDays();
      return r?.from ?? r?.to ?? null;
    }
    const list = this.selectedMultipleDays();
    return list.length > 0 ? list[0] : null;
  }

  private initialMonthFor(system: CalendarSystem): CalendarYearMonth {
    const today = getTodayInSystem(system);
    if (today) return clampYearMonthInSystem(system, { year: today.year, month: today.month });
    const cfg = getCalendarConfig(system);
    return { year: cfg.startYear, month: 1 };
  }

  private initialYearPageStartFor(system: CalendarSystem): number {
    const cfg = getCalendarConfig(system);
    const today = getTodayInSystem(system);
    return this.computeYearPageStart(today?.year ?? cfg.startYear, cfg);
  }

  private computeYearPageStart(year: number, cfg: CalendarSystemConfig): number {
    const clamped = Math.max(cfg.startYear, Math.min(cfg.endYear, year));
    const offset = Math.floor((clamped - cfg.startYear) / 12) * 12;
    return cfg.startYear + offset;
  }

  private getMonthDayReferenceYear(cfg: CalendarSystemConfig): number {
    // Leap year 2024 for AD guarantees Feb 29 can always be viewed and picked in mm-dd / dd-mm
    if (cfg.id === 'AD') return 2024;
    return getTodayInSystem(cfg.id)?.year ?? cfg.startYear;
  }

  private isCellToday(
    uDay: number,
    date: CalendarDate,
    isYearless: boolean,
    cfg: CalendarSystemConfig,
  ): boolean {
    if (!isYearless) return uDay === this.todayUniversalDay;
    const todayDate = cfg.fromUniversalDay(this.todayUniversalDay);
    return todayDate !== null && todayDate.month === date.month && todayDate.day === date.day;
  }

  private toComparableMonthDay(date: CalendarDate): number {
    return date.month * 100 + date.day;
  }

  private universalToMonthDayScore(uDay: number, cfg: CalendarSystemConfig): number | null {
    const d = cfg.fromUniversalDay(uDay);
    return d ? this.toComparableMonthDay(d) : null;
  }

  private matchesMonthDay(
    storedUniversalDay: number,
    cellDate: CalendarDate | null,
    cfg: CalendarSystemConfig,
  ): boolean {
    if (!cellDate) return false;
    const stored = cfg.fromUniversalDay(storedUniversalDay);
    return stored !== null && stored.month === cellDate.month && stored.day === cellDate.day;
  }

  private matchesMonthYear(aDay: number, bDay: number, cfg: CalendarSystemConfig): boolean {
    const a = cfg.fromUniversalDay(aDay);
    const b = cfg.fromUniversalDay(bDay);
    return a !== null && b !== null && a.year === b.year && a.month === b.month;
  }

  private matchesMonthOnly(aDay: number, bDay: number, cfg: CalendarSystemConfig): boolean {
    const a = cfg.fromUniversalDay(aDay);
    const b = cfg.fromUniversalDay(bDay);
    return a !== null && b !== null && a.month === b.month;
  }

  private matchesYear(aDay: number, bDay: number, cfg: CalendarSystemConfig): boolean {
    const a = cfg.fromUniversalDay(aDay);
    const b = cfg.fromUniversalDay(bDay);
    return a !== null && b !== null && a.year === b.year;
  }

  private isUniversalDayDisabled(uDay: number | null): boolean {
    if (uDay === null) return true;
    if (this.isDisabled()) return true;
    const cfg = this.activeConfig();
    if (!cfg.fromUniversalDay(uDay)) return true;

    const min = this.resolvedMinDay();
    if (min !== null && uDay < min) return true;
    const max = this.resolvedMaxDay();
    if (max !== null && uDay > max) return true;

    return this.resolvedDisabledDays().has(uDay);
  }

  private isMonthDisabled(year: number, month: number, cfg: CalendarSystemConfig): boolean {
    if (this.isDisabled()) return true;
    const daysInMonth = cfg.getDaysInMonth(year, month);
    if (daysInMonth <= 0) return true;
    const firstDay = cfg.toUniversalDay({ year, month, day: 1 });
    const lastDay = cfg.toUniversalDay({ year, month, day: daysInMonth });
    if (firstDay === null || lastDay === null) return true;

    const min = this.resolvedMinDay();
    if (min !== null && lastDay < min) return true;
    const max = this.resolvedMaxDay();
    if (max !== null && firstDay > max) return true;

    const disabledSet = this.resolvedDisabledDays();
    if (disabledSet.has(firstDay)) {
      // If every day in the month is disabled, or only month start was disabled in month-year mode
      let allDisabled = true;
      for (let d = firstDay; d <= lastDay; d++) {
        if (!disabledSet.has(d)) {
          allDisabled = false;
          break;
        }
      }
      if (allDisabled) return true;
    }
    return false;
  }

  private isYearDisabled(year: number, cfg: CalendarSystemConfig): boolean {
    if (this.isDisabled()) return true;
    const monthsInYear = cfg.monthsInYear || 12;
    const lastMonthDays = cfg.getDaysInMonth(year, monthsInYear);
    const firstDay = cfg.toUniversalDay({ year, month: 1, day: 1 });
    const lastDay = cfg.toUniversalDay({ year, month: monthsInYear, day: lastMonthDays });
    if (firstDay === null || lastDay === null) return true;

    const min = this.resolvedMinDay();
    if (min !== null && lastDay < min) return true;
    const max = this.resolvedMaxDay();
    if (max !== null && firstDay > max) return true;
    return false;
  }

  private resolveRangeUniversalBounds(
    hovered: number | null,
    mode: CalendarMode,
  ): { start: number; end: number | null; isPreview: boolean } | null {
    if (mode !== 'range') return null;
    const range = this.selectedRangeDays();
    if (!range || range.from === null) return null;
    if (range.to !== null) {
      return range.from <= range.to
        ? { start: range.from, end: range.to, isPreview: false }
        : { start: range.to, end: range.from, isPreview: false };
    }
    if (hovered !== null && hovered !== range.from) {
      return range.from <= hovered
        ? { start: range.from, end: hovered, isPreview: true }
        : { start: hovered, end: range.from, isPreview: true };
    }
    return { start: range.from, end: null, isPreview: false };
  }

  private resolveDayFocusTarget(
    rawMonths: {
      ym: CalendarYearMonth;
      rawCells: {
        universalDay: number | null;
        date: CalendarDate | null;
        isOutside: boolean;
        isHidden: boolean;
      }[];
    }[],
  ): number | null {
    const cfg = this.activeConfig();
    const inViewNonOutside = (candidateDay: number | null): boolean => {
      if (candidateDay === null || this.isUniversalDayDisabled(candidateDay)) return false;
      const d = cfg.fromUniversalDay(candidateDay);
      if (!d) return false;
      return rawMonths.some((m) => m.ym.year === d.year && m.ym.month === d.month);
    };

    const focused = this.focusedUniversalDay();
    if (inViewNonOutside(focused)) return focused;

    const anchor = this.getSelectionAnchorUniversalDay();
    if (inViewNonOutside(anchor)) return anchor;

    if (inViewNonOutside(this.todayUniversalDay)) {
      return this.todayUniversalDay;
    }

    for (const m of rawMonths) {
      for (const slot of m.rawCells) {
        if (
          !slot.isHidden &&
          !slot.isOutside &&
          slot.universalDay !== null &&
          !this.isUniversalDayDisabled(slot.universalDay)
        ) {
          return slot.universalDay;
        }
      }
    }
    return null;
  }

  private assignPeriodFocusTarget(
    cells: CalendarPeriodCell[],
    currentMonthOrYear: number | null,
    gran: CalendarSelectionGranularity,
  ): void {
    const enabled = cells.filter((c) => !c.isDisabled);
    if (enabled.length === 0) return;

    const focused = this.focusedUniversalDay();
    const focusedCell = focused !== null ? enabled.find((c) => c.universalDay === focused) : null;
    if (focusedCell) {
      focusedCell.isFocusable = true;
      return;
    }

    const selectedCell = enabled.find((c) => c.isSelected);
    if (selectedCell) {
      selectedCell.isFocusable = true;
      return;
    }

    const currentCell =
      currentMonthOrYear !== null
        ? enabled.find((c) =>
            gran === 'year' ? c.year === currentMonthOrYear : c.month === currentMonthOrYear,
          )
        : null;
    if (currentCell) {
      currentCell.isFocusable = true;
      return;
    }

    enabled[0].isFocusable = true;
  }

  private chunkIntoRows<T>(items: T[], cols: number): T[][] {
    const rows: T[][] = [];
    for (let i = 0; i < items.length; i += cols) {
      rows.push(items.slice(i, i + cols));
    }
    return rows;
  }

  private stepToAvailableUniversalDay(fromDay: number, delta: number): number | null {
    for (let step = 1; step <= 31; step++) {
      const candidate = fromDay + delta * step;
      if (!this.activeConfig().fromUniversalDay(candidate)) return null;
      if (!this.isUniversalDayDisabled(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private focusUniversalDay(targetUniversalDay: number): void {
    const cfg = this.activeConfig();
    const target = cfg.fromUniversalDay(targetUniversalDay);
    if (!target) return;

    this.focusedUniversalDay.set(targetUniversalDay);

    if (this.granularity() !== 'month-day') {
      const monthsInYear = cfg.monthsInYear || 12;
      const base = this.visibleBaseMonth();
      const count = this.monthCount();
      const targetYmIdx = (target.year - cfg.startYear) * monthsInYear + (target.month - 1);
      const baseYmIdx = (base.year - cfg.startYear) * monthsInYear + (base.month - 1);

      if (targetYmIdx < baseYmIdx) {
        this.navigateToMonth({ year: target.year, month: target.month });
      } else if (targetYmIdx >= baseYmIdx + count) {
        this.navigateToMonth(
          addMonthsInSystem(cfg.id, { year: target.year, month: target.month }, -(count - 1)),
        );
      }
    } else {
      const base = this.visibleBaseMonth();
      if (target.month !== base.month) {
        this.navigateToMonth({ year: base.year, month: target.month });
      }
    }

    afterNextRender(
      () => {
        const key = formatCalendarDateKey(target);
        const btn = this.hostRef.nativeElement.querySelector<HTMLButtonElement>(
          `button.cal-day[data-date="${key}"][data-outside="false"]`,
        );
        if (btn) {
          btn.focus();
          btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
      },
      { injector: this.injector },
    );
  }

  private findVisualSpatialCandidate(
    currentEl: HTMLElement,
    direction: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown',
    selector: string,
  ): HTMLButtonElement | null {
    const root = this.hostRef.nativeElement;
    const allButtons = Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).filter(
      (btn) => {
        if (typeof btn.checkVisibility === 'function' && !btn.checkVisibility()) {
          return false;
        }
        return btn.dataset['outside'] !== 'true';
      },
    );

    const curRect = currentEl.getBoundingClientRect();
    if (curRect.width === 0 && curRect.height === 0) {
      return null;
    }

    const tolerance = 2;
    const curCenterX = curRect.left + curRect.width / 2;
    const curCenterY = curRect.top + curRect.height / 2;

    interface ScoredCandidate {
      el: HTMLButtonElement;
      aligned: boolean;
      gap: number;
      perpOffset: number;
      score: number;
    }

    const candidates: ScoredCandidate[] = [];

    for (const el of allButtons) {
      if (el === currentEl) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;

      let inDirection: boolean;
      let gap: number;
      let aligned: boolean;
      let perpOffset: number;
      const rCenterX = r.left + r.width / 2;
      const rCenterY = r.top + r.height / 2;

      if (direction === 'ArrowRight') {
        inDirection = r.left >= curRect.right - tolerance;
        gap = Math.max(0, r.left - curRect.right);
        aligned = r.bottom > curRect.top + tolerance && r.top < curRect.bottom - tolerance;
        perpOffset = Math.abs(rCenterY - curCenterY);
      } else if (direction === 'ArrowLeft') {
        inDirection = r.right <= curRect.left + tolerance;
        gap = Math.max(0, curRect.left - r.right);
        aligned = r.bottom > curRect.top + tolerance && r.top < curRect.bottom - tolerance;
        perpOffset = Math.abs(rCenterY - curCenterY);
      } else if (direction === 'ArrowDown') {
        inDirection = r.top >= curRect.bottom - tolerance;
        gap = Math.max(0, r.top - curRect.bottom);
        aligned = r.right > curRect.left + tolerance && r.left < curRect.right - tolerance;
        perpOffset = Math.abs(rCenterX - curCenterX);
      } else {
        inDirection = r.bottom <= curRect.top + tolerance;
        gap = Math.max(0, curRect.top - r.bottom);
        aligned = r.right > curRect.left + tolerance && r.left < curRect.right - tolerance;
        perpOffset = Math.abs(rCenterX - curCenterX);
      }

      if (!inDirection) continue;

      candidates.push({
        el,
        aligned,
        gap,
        perpOffset,
        score: gap + 2.5 * perpOffset,
      });
    }

    if (candidates.length === 0) return null;

    const alignedCandidates = candidates.filter((c) => c.aligned);
    if (alignedCandidates.length > 0) {
      alignedCandidates.sort((a, b) => a.gap - b.gap || a.perpOffset - b.perpOffset);
      return alignedCandidates[0].el;
    }

    candidates.sort((a, b) => a.score - b.score);
    return candidates[0].el;
  }

  private navigateToMonth(ym: CalendarYearMonth): void {
    const sys = this.calendarSystem();
    const cfg = this.activeConfig();
    this.hasUserNavigated = true;
    const clamped = clampYearMonthInSystem(sys, ym);
    this.activeMonth.set(clamped);
    this.activeYearPageStart.set(this.computeYearPageStart(clamped.year, cfg));
    const days = cfg.getDaysInMonth(clamped.year, clamped.month);
    this.lastViewCenterDay = cfg.toUniversalDay({
      year: clamped.year,
      month: clamped.month,
      day: Math.min(15, Math.max(1, days)),
    });
    this.monthChange.emit(clamped);
  }

  private parseDateKeyInSystem(key: string, cfg: CalendarSystemConfig): CalendarDate | null {
    const parts = key.split('-');
    if (parts.length !== 3) return null;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    const parsed: CalendarDate = { year, month, day };
    return cfg.isValidDate(parsed) ? parsed : null;
  }
}
