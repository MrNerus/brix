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
  output,
  signal,
} from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';
import {
  addBsMonths,
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTHS,
  BS_MONTHS_SHORT,
  BsDate,
  BsDateRange,
  BsYearMonth,
  bsToDayIndex,
  clampBsYearMonth,
  compareBsDates,
  dayIndexToBs,
  getBsDayOfWeek,
  getDaysInBsMonth,
  getTodayBs,
  isSameBsDate,
  isValidBsDate,
} from './ui-calander-data';

export type CalendarMode = 'single' | 'range' | 'multiple';
export type CalendarCaptionLayout = 'label' | 'dropdown';
export type CalendarValue = BsDate | BsDateRange | BsDate[];

export interface CalendarDayCell {
  key: string;
  dateKey: string;
  date: BsDate | null;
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

let nextCalendarUid = 0;

function isBsDateRange(v: unknown): v is BsDateRange {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && 'from' in v;
}

function isBsDate(v: unknown): v is BsDate {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    'year' in v &&
    'month' in v &&
    'day' in v
  );
}

export function formatBsDateKey(date: BsDate): string {
  const mm = String(date.month).padStart(2, '0');
  const dd = String(date.day).padStart(2, '0');
  return `${date.year}-${mm}-${dd}`;
}

@Component({
  imports: [],
  selector: 'app-ui-calander',
  styleUrl: './ui-calander.css',
  templateUrl: './ui-calander.html',
  standalone: true,
  providers: [provideCva(CalanderComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalanderComponent extends CvaBase<CalendarValue | null> {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly uid = ++nextCalendarUid;

  readonly mode = input<CalendarMode>('single');
  readonly captionLayout = input<CalendarCaptionLayout>('dropdown');
  readonly numberOfMonths = input<number>(1);
  readonly showOutsideDays = input(true, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly minDate = input<BsDate | null>(null);
  readonly maxDate = input<BsDate | null>(null);
  readonly disabledDates = input<BsDate[]>([]);
  readonly defaultMonth = input<BsYearMonth | null>(null);
  readonly monthNames = input<readonly string[]>(BS_MONTHS);
  readonly shortMonthNames = input<readonly string[]>(BS_MONTHS_SHORT);
  readonly weekdayNames = input<readonly string[]>(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
  readonly weekdayFullNames = input<readonly string[]>([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]);
  readonly cls = input<string>('');

  readonly monthChange = output<BsYearMonth>();

  protected readonly today: BsDate = getTodayBs();
  private hasUserNavigated = false;

  protected readonly activeMonth = signal<BsYearMonth>(
    clampBsYearMonth({ year: this.today.year, month: this.today.month }),
  );
  protected readonly focusedDate = signal<BsDate | null>(null);
  protected readonly hoveredDate = signal<BsDate | null>(null);

  protected readonly monthCount = computed(() => Math.max(1, Math.floor(this.numberOfMonths())));

  protected readonly visibleBaseMonth = computed<BsYearMonth>(() => {
    const base = this.activeMonth();
    const count = this.monthCount();
    const maxStartIdx = Math.max(0, (BS_MAX_YEAR - BS_MIN_YEAR + 1) * 12 - count);
    const baseIdx = Math.min(
      maxStartIdx,
      Math.max(0, (base.year - BS_MIN_YEAR) * 12 + (base.month - 1)),
    );
    return {
      year: BS_MIN_YEAR + Math.floor(baseIdx / 12),
      month: (baseIdx % 12) + 1,
    };
  });

  protected readonly monthOptions = computed(() =>
    this.shortMonthNames().map((label, idx) => ({ value: idx + 1, label })),
  );

  protected readonly yearOptions = computed(() => {
    const minY = this.minDate() ? Math.max(BS_MIN_YEAR, this.minDate()!.year) : BS_MIN_YEAR;
    const maxY = this.maxDate() ? Math.min(BS_MAX_YEAR, this.maxDate()!.year) : BS_MAX_YEAR;
    const years: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      years.push(y);
    }
    return years;
  });

  protected readonly canPrevMonth = computed(() => {
    const base = this.visibleBaseMonth();
    const min = this.minDate();
    if (min) {
      return base.year > min.year || (base.year === min.year && base.month > min.month);
    }
    return base.year > BS_MIN_YEAR || base.month > 1;
  });

  protected readonly canNextMonth = computed(() => {
    const base = this.visibleBaseMonth();
    const last = addBsMonths(base, this.monthCount() - 1);
    const max = this.maxDate();
    if (max) {
      return last.year < max.year || (last.year === max.year && last.month < max.month);
    }
    return last.year < BS_MAX_YEAR || last.month < 12;
  });

  protected readonly liveAnnouncement = computed(() => {
    const base = this.visibleBaseMonth();
    const names = this.monthNames();
    const count = this.monthCount();
    if (count === 1) {
      return `${names[base.month - 1] ?? ''} ${base.year}`;
    }
    const last = addBsMonths(base, count - 1);
    return `${names[base.month - 1] ?? ''} ${base.year} to ${names[last.month - 1] ?? ''} ${last.year}`;
  });

  protected readonly months = computed<CalendarMonthView[]>(() => {
    const base = this.visibleBaseMonth();
    const count = this.monthCount();
    const showOutside = this.showOutsideDays();
    const mNames = this.monthNames();
    const wFull = this.weekdayFullNames();
    const currentValue = this._value();
    const mode = this.mode();
    const hovered = this.hoveredDate();

    const rangeBounds = this.resolveRangeBounds(currentValue, hovered, mode);
    const rawMonths: {
      ym: BsYearMonth;
      daysInMonth: number;
      firstWeekday: number;
      firstDayIndex: number;
      rawCells: { date: BsDate | null; isOutside: boolean; isHidden: boolean; weekday: number }[];
    }[] = [];

    for (let offset = 0; offset < count; offset++) {
      const ym = addBsMonths(base, offset);
      const daysInMonth = getDaysInBsMonth(ym.year, ym.month);
      const firstDate: BsDate = { year: ym.year, month: ym.month, day: 1 };
      const firstWeekday = getBsDayOfWeek(firstDate);
      const firstDayIndex = bsToDayIndex(firstDate);
      const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
      const rawCells: {
        date: BsDate | null;
        isOutside: boolean;
        isHidden: boolean;
        weekday: number;
      }[] = [];

      for (let i = 0; i < totalCells; i++) {
        const dayOffset = i - firstWeekday;
        const isOutside = dayOffset < 0 || dayOffset >= daysInMonth;
        const date = dayIndexToBs(firstDayIndex + dayOffset);
        const isHidden = !date || (isOutside && !showOutside);
        rawCells.push({
          date: isHidden ? null : date,
          isOutside,
          isHidden,
          weekday: i % 7,
        });
      }

      rawMonths.push({ ym, daysInMonth, firstWeekday, firstDayIndex, rawCells });
    }

    const focusTarget = this.resolveFocusTarget(rawMonths, currentValue, mode);

    return rawMonths.map((raw, mIdx) => {
      const weeks: CalendarWeekRow[] = [];
      for (let w = 0; w < raw.rawCells.length; w += 7) {
        const slice = raw.rawCells.slice(w, w + 7);
        const cells: CalendarDayCell[] = slice.map((slot, cIdx) => {
          const date = slot.date;
          const isOutside = slot.isOutside;
          const isHidden = slot.isHidden || !date;
          const isDisabled = isHidden || this.isDateDisabled(date);
          const isToday = !isHidden && isSameBsDate(date, this.today);

          let isSelected = false;
          let isRangeStart = false;
          let isRangeEnd = false;
          let isRangeMiddle = false;
          let isRangePreview = false;

          if (!isHidden && !isOutside && date) {
            if (mode === 'single' && isBsDate(currentValue)) {
              isSelected = isSameBsDate(date, currentValue);
            } else if (mode === 'multiple' && Array.isArray(currentValue)) {
              isSelected = currentValue.some((d) => isSameBsDate(d, date));
            } else if (mode === 'range' && rangeBounds) {
              const { start, end, isPreview } = rangeBounds;
              if (start && end) {
                const cmpStart = compareBsDates(date, start);
                const cmpEnd = compareBsDates(date, end);
                if (cmpStart === 0) {
                  isRangeStart = true;
                  isSelected = true;
                }
                if (cmpEnd === 0) {
                  isRangeEnd = true;
                  isSelected = true;
                }
                if (cmpStart > 0 && cmpEnd < 0) {
                  isRangeMiddle = !isPreview;
                  isRangePreview = isPreview;
                }
              } else if (start && isSameBsDate(date, start)) {
                isRangeStart = true;
                isRangeEnd = true;
                isSelected = true;
              }
            }
          }

          const isFocusable =
            !isHidden && !isDisabled && focusTarget !== null && isSameBsDate(date, focusTarget);

          const mName = date ? (mNames[date.month - 1] ?? '') : '';
          const wName = wFull[slot.weekday] ?? '';
          const ariaLabel = date ? `${wName}, ${mName} ${date.day}, ${date.year}` : '';

          return {
            key: date ? `${raw.ym.year}-${raw.ym.month}-${formatBsDateKey(date)}` : `empty-${mIdx}-${w}-${cIdx}`,
            dateKey: date ? formatBsDateKey(date) : '',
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
        key: `${raw.ym.year}-${raw.ym.month}`,
        captionId: `ui-cal-caption-${this.uid}-${mIdx}`,
        year: raw.ym.year,
        month: raw.ym.month,
        label: `${monthName} ${raw.ym.year}`,
        weeks,
      };
    });
  });

  constructor() {
    super();

    effect(() => {
      const def = this.defaultMonth();
      if (def && !this.hasUserNavigated) {
        this.activeMonth.set(clampBsYearMonth(def));
      }
    });

    effect(() => {
      const external = this.value();
      if (external !== undefined && !this.hasUserNavigated && !this.defaultMonth()) {
        const anchor = this.extractAnchorDate(external);
        if (anchor) {
          this.activeMonth.set(clampBsYearMonth({ year: anchor.year, month: anchor.month }));
        }
      }
    });
  }

  override writeValue(v: CalendarValue | null): void {
    super.writeValue(v);
    if (!this.hasUserNavigated && !this.defaultMonth()) {
      const anchor = this.extractAnchorDate(v);
      if (anchor) {
        this.activeMonth.set(clampBsYearMonth({ year: anchor.year, month: anchor.month }));
      }
    }
  }

  prevMonth(): void {
    if (this.isDisabled() || !this.canPrevMonth()) return;
    this.navigateToMonth(addBsMonths(this.visibleBaseMonth(), -1));
  }

  nextMonth(): void {
    if (this.isDisabled() || !this.canNextMonth()) return;
    this.navigateToMonth(addBsMonths(this.visibleBaseMonth(), 1));
  }

  onMonthSelect(monthIndexOffset: number, event: Event): void {
    const raw = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(raw) || raw < 1 || raw > 12) return;
    const currentShown = addBsMonths(this.visibleBaseMonth(), monthIndexOffset);
    const targetBase = addBsMonths({ year: currentShown.year, month: raw }, -monthIndexOffset);
    this.navigateToMonth(targetBase);
  }

  onYearSelect(monthIndexOffset: number, event: Event): void {
    const raw = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(raw) || raw < BS_MIN_YEAR || raw > BS_MAX_YEAR) return;
    const currentShown = addBsMonths(this.visibleBaseMonth(), monthIndexOffset);
    const targetBase = addBsMonths({ year: raw, month: currentShown.month }, -monthIndexOffset);
    this.navigateToMonth(targetBase);
  }

  onDayClick(cell: CalendarDayCell): void {
    if (this.isDisabled() || cell.isDisabled || !cell.date) return;

    const clicked = cell.date;
    this.focusedDate.set(clicked);
    this.onTouched();

    if (cell.isOutside) {
      this.navigateToMonth({ year: clicked.year, month: clicked.month });
    }

    const mode = this.mode();
    const current = this._value();

    if (mode === 'single') {
      if (!this.required() && isBsDate(current) && isSameBsDate(current, clicked)) {
        this.emit(null);
      } else {
        this.emit(clicked);
      }
      return;
    }

    if (mode === 'multiple') {
      const list = Array.isArray(current) ? current.filter(isBsDate) : [];
      const exists = list.some((d) => isSameBsDate(d, clicked));
      if (exists) {
        if (this.required() && list.length <= 1) return;
        this.emit(list.filter((d) => !isSameBsDate(d, clicked)));
      } else {
        const next = [...list, clicked].sort(compareBsDates);
        this.emit(next);
      }
      return;
    }

    // mode === 'range'
    const range = isBsDateRange(current) ? current : null;
    if (!range?.from || (range.from && range.to)) {
      this.hoveredDate.set(null);
      this.emit({ from: clicked, to: null });
      return;
    }

    if (compareBsDates(clicked, range.from) < 0) {
      this.emit({ from: clicked, to: range.from });
    } else {
      this.emit({ from: range.from, to: clicked });
    }
    this.hoveredDate.set(null);
  }

  onDayMouseEnter(cell: CalendarDayCell): void {
    if (this.mode() !== 'range' || cell.isDisabled || !cell.date) return;
    const current = this._value();
    if (isBsDateRange(current) && current.from && !current.to) {
      this.hoveredDate.set(cell.date);
    }
  }

  onGridMouseLeave(): void {
    if (this.hoveredDate()) {
      this.hoveredDate.set(null);
    }
  }

  onDayFocus(cell: CalendarDayCell): void {
    if (cell.date && !cell.isDisabled) {
      this.focusedDate.set(cell.date);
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
      origin.matches(':read-write, select, input[type="range"], [role="slider"]') ||
      !origin.classList.contains('cal-day')
    ) {
      return;
    }

    const key = event.key;
    const currentKey = origin.dataset['date'];
    if (!currentKey) return;
    const currentDate = this.parseBsDateKey(currentKey);
    if (!currentDate) return;

    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      const visualTarget = this.findVisualSpatialCandidate(origin, key);
      if (visualTarget) {
        const targetDateStr = visualTarget.dataset['date'];
        const targetDate = targetDateStr ? this.parseBsDateKey(targetDateStr) : null;
        if (targetDate && !this.isDateDisabled(targetDate)) {
          event.preventDefault();
          this.focusedDate.set(targetDate);
          visualTarget.tabIndex = 0;
          visualTarget.focus();
          visualTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          return;
        }
      }

      const delta =
        key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : key === 'ArrowUp' ? -7 : 7;
      const nextDate = this.stepToAvailableDate(currentDate, delta);
      if (nextDate) {
        event.preventDefault();
        this.focusBsDate(nextDate);
      }
      return;
    }

    if (key === 'Home') {
      event.preventDefault();
      const dow = getBsDayOfWeek(currentDate);
      const startOfWeek = dayIndexToBs(bsToDayIndex(currentDate) - dow);
      if (startOfWeek && !this.isDateDisabled(startOfWeek)) {
        this.focusBsDate(startOfWeek);
      }
      return;
    }

    if (key === 'End') {
      event.preventDefault();
      const dow = getBsDayOfWeek(currentDate);
      const endOfWeek = dayIndexToBs(bsToDayIndex(currentDate) + (6 - dow));
      if (endOfWeek && !this.isDateDisabled(endOfWeek)) {
        this.focusBsDate(endOfWeek);
      }
      return;
    }

    if (key === 'PageUp' || key === 'PageDown') {
      event.preventDefault();
      const monthDelta = key === 'PageUp' ? -1 : 1;
      const shiftedYm = addBsMonths({ year: currentDate.year, month: currentDate.month }, monthDelta);
      const maxDay = getDaysInBsMonth(shiftedYm.year, shiftedYm.month);
      const candidate: BsDate = {
        year: shiftedYm.year,
        month: shiftedYm.month,
        day: Math.min(currentDate.day, maxDay),
      };
      if (!this.isDateDisabled(candidate)) {
        this.focusBsDate(candidate);
      }
    }
  }

  private findVisualSpatialCandidate(
    currentEl: HTMLElement,
    direction: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown',
  ): HTMLButtonElement | null {
    const root = this.hostRef.nativeElement;
    const allButtons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('button.cal-day:not(:disabled)'),
    ).filter((btn) => {
      if (typeof btn.checkVisibility === 'function' && !btn.checkVisibility()) {
        return false;
      }
      return btn.dataset['outside'] !== 'true';
    });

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

  private stepToAvailableDate(from: BsDate, delta: number): BsDate | null {
    const startIdx = bsToDayIndex(from);
    if (startIdx < 0) return null;
    for (let step = 1; step <= 31; step++) {
      const candidate = dayIndexToBs(startIdx + delta * step);
      if (!candidate) return null;
      if (!this.isDateDisabled(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private focusBsDate(target: BsDate): void {
    this.focusedDate.set(target);

    const base = this.visibleBaseMonth();
    const count = this.monthCount();
    const targetYmIdx = (target.year - BS_MIN_YEAR) * 12 + (target.month - 1);
    const baseYmIdx = (base.year - BS_MIN_YEAR) * 12 + (base.month - 1);

    if (targetYmIdx < baseYmIdx) {
      this.navigateToMonth({ year: target.year, month: target.month });
    } else if (targetYmIdx >= baseYmIdx + count) {
      this.navigateToMonth(addBsMonths({ year: target.year, month: target.month }, -(count - 1)));
    }

    afterNextRender(
      () => {
        const key = formatBsDateKey(target);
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

  private navigateToMonth(ym: BsYearMonth): void {
    this.hasUserNavigated = true;
    const clamped = clampBsYearMonth(ym);
    this.activeMonth.set(clamped);
    this.monthChange.emit(clamped);
  }

  private isDateDisabled(date: BsDate | null): boolean {
    if (!date || !isValidBsDate(date)) return true;
    if (this.isDisabled()) return true;
    const min = this.minDate();
    if (min && compareBsDates(date, min) < 0) return true;
    const max = this.maxDate();
    if (max && compareBsDates(date, max) > 0) return true;
    return this.disabledDates().some((d) => isSameBsDate(d, date));
  }

  private resolveRangeBounds(
    value: CalendarValue | null,
    hovered: BsDate | null,
    mode: CalendarMode,
  ): { start: BsDate | null; end: BsDate | null; isPreview: boolean } | null {
    if (mode !== 'range' || !isBsDateRange(value)) return null;
    if (!value.from) return null;
    if (value.to) {
      return compareBsDates(value.from, value.to) <= 0
        ? { start: value.from, end: value.to, isPreview: false }
        : { start: value.to, end: value.from, isPreview: false };
    }
    if (hovered && !isSameBsDate(value.from, hovered)) {
      return compareBsDates(value.from, hovered) <= 0
        ? { start: value.from, end: hovered, isPreview: true }
        : { start: hovered, end: value.from, isPreview: true };
    }
    return { start: value.from, end: null, isPreview: false };
  }

  private resolveFocusTarget(
    rawMonths: {
      ym: BsYearMonth;
      rawCells: { date: BsDate | null; isOutside: boolean; isHidden: boolean }[];
    }[],
    value: CalendarValue | null,
    mode: CalendarMode,
  ): BsDate | null {
    const inViewNonOutside = (candidate: BsDate | null): boolean =>
      candidate !== null &&
      rawMonths.some(
        (m) =>
          m.ym.year === candidate.year &&
          m.ym.month === candidate.month &&
          !this.isDateDisabled(candidate),
      );

    const focused = this.focusedDate();
    if (inViewNonOutside(focused)) return focused;

    const anchor = this.extractAnchorDate(value, mode);
    if (inViewNonOutside(anchor)) return anchor;

    if (inViewNonOutside(this.today)) return this.today;

    for (const m of rawMonths) {
      for (const slot of m.rawCells) {
        if (!slot.isHidden && !slot.isOutside && slot.date && !this.isDateDisabled(slot.date)) {
          return slot.date;
        }
      }
    }
    return null;
  }

  private extractAnchorDate(
    value: CalendarValue | null | undefined,
    mode: CalendarMode = this.mode(),
  ): BsDate | null {
    if (!value) return null;
    if (mode === 'single' && isBsDate(value)) return value;
    if (mode === 'range' && isBsDateRange(value)) return value.from ?? value.to ?? null;
    if (mode === 'multiple' && Array.isArray(value)) return value.find(isBsDate) ?? null;
    if (isBsDate(value)) return value;
    if (isBsDateRange(value)) return value.from ?? value.to ?? null;
    if (Array.isArray(value)) return value.find(isBsDate) ?? null;
    return null;
  }

  private parseBsDateKey(key: string): BsDate | null {
    const parts = key.split('-');
    if (parts.length !== 3) return null;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    const parsed: BsDate = { year, month, day };
    return isValidBsDate(parsed) ? parsed : null;
  }
}
