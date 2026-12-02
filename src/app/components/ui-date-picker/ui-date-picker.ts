import { NgTemplateOutlet } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  forwardRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  ViewChild,
} from '@angular/core';
import { AbstractControl, NG_VALIDATORS, ValidationErrors, Validator } from '@angular/forms';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';
import { CalendarComponent } from '../ui-calendar/ui-calendar';
import {
  buildCalendarEmittedPayload,
  CalendarCaptionLayout,
  CalendarDate,
  CalendarDateInput,
  CalendarEmittedValue,
  CalendarMode,
  CalendarMonthInput,
  CalendarSystem,
  CalendarSystemConfig,
  CalendarValue,
  CalendarYearMonth,
  FORMAT_TOKEN_REGEX,
  formatUniversalDay,
  getCalendarConfig,
  getFormatGranularity,
  getMonthDayReferenceYear,
  getTodayInSystem,
  isCalendarDateObj,
  isDualPayload,
  parseCalendarMonthInput,
  parseRawDateTokens,
  resolveMultipleInputToUniversalDays,
  resolveRangeInputToUniversalDays,
  resolveSingleInputToUniversalDay,
  resolveTwoDigitYear,
} from '../ui-calendar/ui-calendar-data';
import { PopoverComponent } from '../ui-popover/ui-popover';

export type DateSegmentKind = 'year' | 'month' | 'day';
export type DateSlot = 'start' | 'end';

export interface DateSegmentSpec {
  id: string;
  slot: DateSlot;
  kind: DateSegmentKind;
  token: string;
  placeholder: string;
  minLength: number;
  maxLength: number;
  isTwoDigitYear: boolean;
  monthStyle?: 'numeric' | '2-digit' | 'short' | 'long';
  dayPad?: number;
  ariaLabel: string;
}

export type FormatPart =
  | { type: 'literal'; text: string }
  | { type: 'segment'; spec: DateSegmentSpec };

interface DateDraft {
  year: number | null;
  month: number | null;
  day: number | null;
}

type DraftValidationStatus =
  | 'empty'
  | 'incomplete'
  | 'invalid-date'
  | 'min-date'
  | 'max-date'
  | 'disabled-date'
  | 'valid';

interface DraftEvaluation {
  status: DraftValidationStatus;
  date: CalendarDate | null;
  universalDay: number | null;
}

const EMPTY_DRAFT: DateDraft = { year: null, month: null, day: null };

function createSegmentSpec(token: string, slot: DateSlot, index: number, isRange: boolean): DateSegmentSpec {
  const prefix = isRange ? (slot === 'start' ? 'Start ' : 'End ') : '';
  const id = `${slot}-${index}`;

  if (/^y{4}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'year',
      token,
      placeholder: 'yyyy',
      minLength: 4,
      maxLength: 4,
      isTwoDigitYear: false,
      ariaLabel: `${prefix}Year`,
    };
  }
  if (/^y{2}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'year',
      token,
      placeholder: 'yy',
      minLength: 2,
      maxLength: 2,
      isTwoDigitYear: true,
      ariaLabel: `${prefix}Year`,
    };
  }
  if (/^m{4}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'month',
      token,
      placeholder: 'mmmm',
      minLength: 3,
      maxLength: 12,
      isTwoDigitYear: false,
      monthStyle: 'long',
      ariaLabel: `${prefix}Month`,
    };
  }
  if (/^m{3}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'month',
      token,
      placeholder: 'mmm',
      minLength: 3,
      maxLength: 10,
      isTwoDigitYear: false,
      monthStyle: 'short',
      ariaLabel: `${prefix}Month`,
    };
  }
  if (/^m{2}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'month',
      token,
      placeholder: 'mm',
      minLength: 2,
      maxLength: 2,
      isTwoDigitYear: false,
      monthStyle: '2-digit',
      ariaLabel: `${prefix}Month`,
    };
  }
  if (/^m$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'month',
      token,
      placeholder: 'm',
      minLength: 1,
      maxLength: 2,
      isTwoDigitYear: false,
      monthStyle: 'numeric',
      ariaLabel: `${prefix}Month`,
    };
  }
  if (/^d{2}$/i.test(token)) {
    return {
      id,
      slot,
      kind: 'day',
      token,
      placeholder: 'dd',
      minLength: 2,
      maxLength: 2,
      isTwoDigitYear: false,
      dayPad: 2,
      ariaLabel: `${prefix}Day`,
    };
  }
  return {
    id,
    slot,
    kind: 'day',
    token,
    placeholder: 'd',
    minLength: 1,
    maxLength: 2,
    isTwoDigitYear: false,
    dayPad: 1,
    ariaLabel: `${prefix}Day`,
  };
}

function parseFormatToParts(format: string, slot: DateSlot, isRange: boolean): FormatPart[] {
  const fmt = (format || 'yyyy-mm-dd').trim() || 'yyyy-mm-dd';
  const parts: FormatPart[] = [];
  const re = new RegExp(FORMAT_TOKEN_REGEX.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let segIndex = 0;

  while ((match = re.exec(fmt)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'literal', text: fmt.slice(lastIndex, match.index) });
    }
    parts.push({
      type: 'segment',
      spec: createSegmentSpec(match[0], slot, segIndex++, isRange),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < fmt.length) {
    parts.push({ type: 'literal', text: fmt.slice(lastIndex) });
  }

  if (segIndex === 0 && fmt !== 'yyyy-mm-dd') {
    return parseFormatToParts('yyyy-mm-dd', slot, isRange);
  }

  return parts;
}

@Component({
  imports: [NgTemplateOutlet, PopoverComponent, CalendarComponent],
  selector: 'app-date-picker',
  styleUrl: './ui-date-picker.css',
  templateUrl: './ui-date-picker.html',
  standalone: true,
  providers: [
    provideCva(DatePickerComponent),
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => DatePickerComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePickerComponent extends CvaBase<CalendarValue | null> implements Validator {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  @ViewChild('popoverRef') private popoverRef?: PopoverComponent;
  @ViewChild('calendarRef') private calendarRef?: CalendarComponent;

  // Preferred system & format for keyboard input and display
  readonly calendarSystem = model<CalendarSystem>('AD');
  readonly format = input<string>('yyyy-mm-dd');

  // Optional separate preferences for the <app-calendar> popup
  readonly popupCalendarSystem = model<CalendarSystem | null>(null);
  readonly popupFormat = input<string | null>(null);

  // All <app-calendar> inputs supported
  readonly allowCalendarSwitch = input(true, { transform: booleanAttribute });
  readonly availableCalendarSystems = input<readonly CalendarSystem[] | null>(null);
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
  readonly calendarCls = input<string>('');
  readonly popoverClass = input<string>('');
  readonly closeOnSelect = input(true, { transform: booleanAttribute });

  // Accessibility & UI labeling inputs
  readonly ariaLabel = input<string>('Date picker');
  readonly ariaLabelledBy = input<string | null>(null);

  readonly dateChange = output<CalendarEmittedValue | null>();
  readonly monthChange = output<CalendarYearMonth>();

  protected readonly startDraft = signal<DateDraft>({ ...EMPTY_DRAFT });
  protected readonly endDraft = signal<DateDraft>({ ...EMPTY_DRAFT });
  protected readonly multipleDays = signal<number[]>([]);
  protected readonly externalInvalidRaw = signal(false);
  protected readonly hasInteracted = signal(false);

  protected readonly activeTyping = signal<{ segmentId: string; buffer: string } | null>(null);
  private monthTypeahead = { segmentId: '', query: '', timestamp: 0 };
  private lastFocusedSegmentId: string | null = null;
  private lastKnownSystem: CalendarSystem = 'AD';
  private focusWasInPopover = false;

  private onValidatorChange: () => void = () => { /* empty */ };

  protected readonly activeConfig = computed<CalendarSystemConfig>(() =>
    getCalendarConfig(this.calendarSystem()),
  );

  protected readonly granularity = computed(() => getFormatGranularity(this.format()));

  protected readonly effectivePopupSystem = computed<CalendarSystem>(
    () => this.popupCalendarSystem() ?? this.calendarSystem(),
  );

  protected readonly effectivePopupFormat = computed<string>(
    () => this.popupFormat() ?? this.format(),
  );

  protected readonly effectiveMonthNames = computed<readonly string[]>(() => {
    const override = this.monthNames();
    return override && override.length > 0 ? override : this.activeConfig().months;
  });

  protected readonly effectiveShortMonthNames = computed<readonly string[]>(() => {
    const override = this.shortMonthNames();
    return override && override.length > 0 ? override : this.activeConfig().shortMonths;
  });

  protected readonly startParts = computed<FormatPart[]>(() =>
    parseFormatToParts(this.format(), 'start', this.mode() === 'range'),
  );

  protected readonly endParts = computed<FormatPart[]>(() =>
    this.mode() === 'range' ? parseFormatToParts(this.format(), 'end', true) : [],
  );

  protected readonly allSegments = computed<DateSegmentSpec[]>(() => {
    const segs: DateSegmentSpec[] = [];
    for (const part of this.startParts()) {
      if (part.type === 'segment') segs.push(part.spec);
    }
    for (const part of this.endParts()) {
      if (part.type === 'segment') segs.push(part.spec);
    }
    return segs;
  });

  protected readonly resolvedMinDay = computed<number | null>(() => {
    const min = this.minDate();
    if (min === null) return null;
    return resolveSingleInputToUniversalDay(min, this.calendarSystem(), this.format());
  });

  protected readonly resolvedMaxDay = computed<number | null>(() => {
    const max = this.maxDate();
    if (max === null) return null;
    return resolveSingleInputToUniversalDay(max, this.calendarSystem(), this.format());
  });

  protected readonly resolvedDisabledDays = computed<Set<number>>(() => {
    const list = this.disabledDates();
    const sys = this.calendarSystem();
    const fmt = this.format();
    const set = new Set<number>();
    for (const item of list) {
      const u = resolveSingleInputToUniversalDay(item, sys, fmt);
      if (u !== null) set.add(u);
    }
    return set;
  });

  // Pass constraint dates as universal-safe dual payloads so <app-calendar> respects them in any calendarSystem
  protected readonly calendarMinDateInput = computed<CalendarDateInput | null>(() =>
    this.universalDayToDualInput(this.resolvedMinDay()),
  );

  protected readonly calendarMaxDateInput = computed<CalendarDateInput | null>(() =>
    this.universalDayToDualInput(this.resolvedMaxDay()),
  );

  protected readonly calendarDisabledDatesInput = computed<CalendarDateInput[]>(() => {
    const result: CalendarDateInput[] = [];
    for (const uDay of this.resolvedDisabledDays()) {
      const dual = this.universalDayToDualInput(uDay);
      if (dual) result.push(dual);
    }
    return result;
  });

  protected readonly effectiveCalendarDefaultMonth = computed<CalendarMonthInput | null>(() => {
    const def = this.defaultMonth();
    if (def) {
      const ym = parseCalendarMonthInput(def, this.calendarSystem(), this.format());
      if (ym) {
        const cfg = this.activeConfig();
        const uDay = cfg.toUniversalDay({ year: ym.year, month: ym.month, day: 1 });
        if (uDay !== null) {
          const popupCfg = getCalendarConfig(this.effectivePopupSystem());
          return popupCfg.fromUniversalDay(uDay);
        }
      }
      return def;
    }
    const draft = this.startDraft();
    if (draft.year !== null && draft.month !== null) {
      const cfg = this.activeConfig();
      const uDay = cfg.toUniversalDay({ year: draft.year, month: draft.month, day: 1 });
      if (uDay !== null) {
        const popupCfg = getCalendarConfig(this.effectivePopupSystem());
        return popupCfg.fromUniversalDay(uDay);
      }
    }
    return null;
  });

  protected readonly startEvaluation = computed<DraftEvaluation>(() =>
    this.evaluateDraft(this.startDraft(), this.calendarSystem(), this.format()),
  );

  protected readonly endEvaluation = computed<DraftEvaluation>(() =>
    this.evaluateDraft(this.endDraft(), this.calendarSystem(), this.format()),
  );

  protected readonly calendarSyncValue = computed<CalendarValue | null>(() => {
    const mode = this.mode();
    const calFmt = this.effectivePopupFormat();

    if (mode === 'single') {
      const ev = this.startEvaluation();
      return ev.status === 'valid' && ev.universalDay !== null
        ? buildCalendarEmittedPayload('single', calFmt, { single: ev.universalDay })
        : null;
    }

    if (mode === 'range') {
      const fromEv = this.startEvaluation();
      const toEv = this.endEvaluation();
      const from = fromEv.status === 'valid' ? fromEv.universalDay : null;
      const to = toEv.status === 'valid' ? toEv.universalDay : null;
      if (from === null && to === null) return null;
      return buildCalendarEmittedPayload('range', calFmt, { range: { from, to } });
    }

    const days = this.multipleDays();
    if (days.length === 0) return null;
    return buildCalendarEmittedPayload('multiple', calFmt, { multiple: days });
  });

  readonly validationErrors = computed<ValidationErrors | null>(() => {
    if (this.externalInvalidRaw()) {
      return { invalidDate: true };
    }

    const mode = this.mode();

    if (mode === 'single') {
      return this.mapEvaluationToErrors(this.startEvaluation(), this.required());
    }

    if (mode === 'range') {
      const fromEv = this.startEvaluation();
      const toEv = this.endEvaluation();

      if (fromEv.status === 'empty' && toEv.status === 'empty') {
        return this.required() ? { required: true } : null;
      }

      const fromErr = this.mapEvaluationToErrors(fromEv, false);
      if (fromErr) return fromErr;
      const toErr = this.mapEvaluationToErrors(toEv, false);
      if (toErr) return toErr;

      if (fromEv.status === 'empty' || toEv.status === 'empty') {
        return { incompleteRange: true };
      }

      if (
        fromEv.universalDay !== null &&
        toEv.universalDay !== null &&
        fromEv.universalDay > toEv.universalDay
      ) {
        return { invalidRange: true };
      }
      return null;
    }

    // mode === 'multiple'
    const days = this.multipleDays();
    const draftEv = this.startEvaluation();
    if (draftEv.status !== 'empty' && draftEv.status !== 'valid') {
      return this.mapEvaluationToErrors(draftEv, false);
    }
    if (days.length === 0) {
      return this.required() ? { required: true } : null;
    }
    for (const uDay of days) {
      const err = this.checkUniversalDayConstraints(uDay);
      if (err) return err;
    }
    return null;
  });

  readonly isValid = computed(() => this.validationErrors() === null);

  protected readonly showInvalidState = computed(
    () => !this.isValid() && this.hasInteracted(),
  );

  protected readonly effectivePopoverClass = computed(() => {
    const custom = this.popoverClass().trim();
    return custom ? `ui-dp-popover ${custom}` : 'ui-dp-popover';
  });

  protected readonly effectiveCalendarClass = computed(() => {
    const custom = this.calendarCls().trim();
    return custom ? `ui-dp-cal ${custom}` : 'ui-dp-cal';
  });

  constructor() {
    super();

    // Sync standalone [value] input
    effect(() => {
      const external = this.value();
      if (external !== undefined) {
        const sys = untracked(() => this.calendarSystem());
        const fmt = untracked(() => this.format());
        untracked(() => this.applyExternalValue(external, sys, fmt));
      }
    });

    // Convert draft display when calendarSystem changes programmatically
    effect(() => {
      const sys = this.calendarSystem();
      if (sys !== this.lastKnownSystem) {
        const prev = this.lastKnownSystem;
        this.lastKnownSystem = sys;
        untracked(() => this.convertDraftsAcrossSystems(prev, sys));
      }
    });

    // Notify Angular Reactive Forms when validation state changes
    effect(() => {
      this.validationErrors();
      untracked(() => this.onValidatorChange());
    });
  }

  override writeValue(v: CalendarValue | null): void {
    super.writeValue(v);
    this.hasInteracted.set(false);
    this.applyExternalValue(v, this.calendarSystem(), this.format());
  }

  validate(_control: AbstractControl): ValidationErrors | null {
    return this.validationErrors();
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  /** Checks validity using both CalendarSystemConfig.isValidDate() and CalendarComponent constraints. */
  isValidDate(date: CalendarDate | null | undefined, system: CalendarSystem = this.calendarSystem()): boolean {
    if (this.calendarRef) {
      return this.calendarRef.isValidDate(date, system);
    }
    const cfg = getCalendarConfig(system);
    if (!cfg.isValidDate(date)) return false;
    const uDay = cfg.toUniversalDay(date);
    if (uDay === null) return false;
    return this.checkUniversalDayConstraints(uDay) === null;
  }

  protected onContainerClick(event: MouseEvent): void {
    if (this.isDisabled()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('app-popover, .ui-dp-seg')) return;
    const first = this.allSegments()[0];
    if (first) {
      this.focusSegmentById(first.id);
    }
  }

  protected onContainerFocusOut(event: FocusEvent): void {
    const related = event.relatedTarget as Node | null;
    if (related && this.hostRef.nativeElement.contains(related)) {
      return;
    }
    this.clearTypingBuffer();
    this.hasInteracted.set(true);
    this.onTouched();
  }

  protected onSegmentFocus(seg: DateSegmentSpec): void {
    this.lastFocusedSegmentId = seg.id;
    this.clearTypingBuffer();
  }

  protected onSegmentBlur(): void {
    this.clearTypingBuffer();
  }

  protected onSegmentKeydown(event: KeyboardEvent, seg: DateSegmentSpec): void {
    if (this.isDisabled()) return;

    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key === 'ArrowDown') {
      event.preventDefault();
      this.popoverRef?.show();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const key = event.key;

    if (key === 'F4') {
      event.preventDefault();
      this.popoverRef?.show();
      return;
    }

    if (key === 'Escape' && this.popoverRef?.isOpen()) {
      event.preventDefault();
      this.popoverRef.close();
      return;
    }

    if (key === 'ArrowLeft') {
      event.preventDefault();
      this.clearTypingBuffer();
      this.moveSegmentFocus(seg.id, -1);
      return;
    }

    if (key === 'ArrowRight') {
      event.preventDefault();
      this.clearTypingBuffer();
      this.moveSegmentFocus(seg.id, 1);
      return;
    }

    if (
      key === 'PageUp' ||
      key === 'PageDown' ||
      (event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown'))
    ) {
      event.preventDefault();
      this.clearTypingBuffer();
      const yearDelta = key === 'PageUp' || key === 'ArrowUp' ? 1 : -1;
      this.stepYearForSlot(seg.slot, yearDelta);
      return;
    }

    if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      this.clearTypingBuffer();
      this.stepSegment(seg, key === 'ArrowUp' ? 1 : -1);
      return;
    }

    if (key === 'Home' || key === 'End') {
      event.preventDefault();
      this.clearTypingBuffer();
      this.jumpSegmentBound(seg, key === 'Home' ? 'min' : 'max');
      return;
    }

    if (key === 'Backspace' || key === 'Delete') {
      event.preventDefault();
      this.handleClearSegment(seg, key === 'Backspace');
      return;
    }

    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      this.handleDigitInput(seg, key);
      return;
    }

    if (
      seg.kind === 'month' &&
      (seg.monthStyle === 'short' || seg.monthStyle === 'long') &&
      /^[a-zA-Z]$/.test(key)
    ) {
      event.preventDefault();
      this.handleMonthLetterInput(seg, key);
      return;
    }

    if (key === '-' || key === '/' || key === '.') {
      event.preventDefault();
      this.clearTypingBuffer();
      this.moveSegmentFocus(seg.id, 1);
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    if (this.isDisabled()) return;
    const text = event.clipboardData?.getData('text')?.trim();
    if (!text) return;

    event.preventDefault();
    this.clearTypingBuffer();
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);

    const sys = this.calendarSystem();
    const fmt = this.format();
    const cfg = this.activeConfig();

    if (this.mode() === 'range' && text.includes('–')) {
      const [fromStr, toStr] = text.split('–').map((s) => s.trim());
      const fromParts = this.parseRawOrIso(fromStr, fmt, cfg);
      const toParts = this.parseRawOrIso(toStr, fmt, cfg);
      if (fromParts) this.startDraft.set(fromParts);
      if (toParts) this.endDraft.set(toParts);
      if (fromParts || toParts) this.commitFromDrafts();
      return;
    }

    const parts = this.parseRawOrIso(text, fmt, cfg);
    if (!parts) return;

    const targetSlot: DateSlot =
      this.mode() === 'range' && this.lastFocusedSegmentId?.startsWith('end-') ? 'end' : 'start';
    this.setDraftForSlot(targetSlot, parts);
    this.commitFromDrafts();
  }

  protected onPopupCalendarSystemChange(system: CalendarSystem): void {
    this.popupCalendarSystem.set(system);
  }

  protected onPopoverOpenChange(isOpen: boolean): void {
    if (isOpen) {
      this.focusWasInPopover = false;
      queueMicrotask(() => {
        const calHost = this.popoverRef?.popoverEl.nativeElement;
        const focusTarget = calHost?.querySelector<HTMLElement>(
          'button.cal-day[tabindex="0"], button.cal-period[tabindex="0"]',
        );
        if (focusTarget) {
          this.focusWasInPopover = true;
          focusTarget.focus();
        }
      });
    } else if (this.focusWasInPopover) {
      this.focusWasInPopover = false;
      const segId = this.lastFocusedSegmentId;
      if (segId) {
        this.focusSegmentById(segId);
      } else {
        this.popoverRef?.triggerEl.nativeElement.focus();
      }
    }
  }

  protected onCalendarDateChange(payload: CalendarEmittedValue | null): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    this.onTouched();

    const mode = this.mode();
    const sys = this.calendarSystem();
    const cfg = this.activeConfig();
    const calSys = this.effectivePopupSystem();
    const calFmt = this.effectivePopupFormat();

    if (payload === null) {
      this.startDraft.set({ ...EMPTY_DRAFT });
      this.endDraft.set({ ...EMPTY_DRAFT });
      this.multipleDays.set([]);
      this.emitDual(null);
      if (this.closeOnSelect() && mode === 'single') {
        this.popoverRef?.close();
      }
      return;
    }

    if (mode === 'single') {
      const uDay = resolveSingleInputToUniversalDay(payload, calSys, calFmt);
      const converted = uDay !== null ? cfg.fromUniversalDay(uDay) : null;
      this.startDraft.set(
        converted ? { year: converted.year, month: converted.month, day: converted.day } : { ...EMPTY_DRAFT },
      );
      const emitted = buildCalendarEmittedPayload('single', this.format(), { single: uDay });
      this.emitDual(emitted);
      if (this.closeOnSelect() && uDay !== null) {
        this.popoverRef?.close();
      }
      return;
    }

    if (mode === 'range') {
      const range = resolveRangeInputToUniversalDays(payload, calSys, calFmt);
      const fromDate = range?.from !== null && range?.from !== undefined ? cfg.fromUniversalDay(range.from) : null;
      const toDate = range?.to !== null && range?.to !== undefined ? cfg.fromUniversalDay(range.to) : null;
      this.startDraft.set(
        fromDate ? { year: fromDate.year, month: fromDate.month, day: fromDate.day } : { ...EMPTY_DRAFT },
      );
      this.endDraft.set(
        toDate ? { year: toDate.year, month: toDate.month, day: toDate.day } : { ...EMPTY_DRAFT },
      );
      const emitted = buildCalendarEmittedPayload('range', this.format(), {
        range: range ?? { from: null, to: null },
      });
      this.emitDual(emitted);
      if (this.closeOnSelect() && range?.from !== null && range?.to !== null) {
        this.popoverRef?.close();
      }
      return;
    }

    // mode === 'multiple'
    const days = resolveMultipleInputToUniversalDays(payload, calSys, calFmt);
    this.multipleDays.set(days);
    const first = days.length > 0 ? cfg.fromUniversalDay(days[0]) : null;
    this.startDraft.set(
      first ? { year: first.year, month: first.month, day: first.day } : { ...EMPTY_DRAFT },
    );
    const emitted = buildCalendarEmittedPayload('multiple', this.format(), { multiple: days });
    this.emitDual(emitted);
  }

  protected isSegmentEmpty(seg: DateSegmentSpec): boolean {
    const typing = this.activeTyping();
    if (typing && typing.segmentId === seg.id) return false;
    return this.getDraftValue(seg) === null;
  }

  protected getSegmentDisplay(seg: DateSegmentSpec): string {
    const typing = this.activeTyping();
    if (typing && typing.segmentId === seg.id) {
      if (seg.kind === 'year') {
        return typing.buffer.padStart(seg.isTwoDigitYear ? 2 : 4, '0');
      }
      if (seg.kind === 'month' && (seg.monthStyle === '2-digit' || seg.monthStyle === 'numeric')) {
        return seg.monthStyle === '2-digit' ? typing.buffer.padStart(2, '0') : typing.buffer;
      }
      if (seg.kind === 'day') {
        return seg.dayPad === 2 ? typing.buffer.padStart(2, '0') : typing.buffer;
      }
    }

    const val = this.getDraftValue(seg);
    if (val === null) return seg.placeholder;

    if (seg.kind === 'year') {
      return seg.isTwoDigitYear
        ? String(Math.abs(val) % 100).padStart(2, '0')
        : String(val).padStart(4, '0');
    }

    if (seg.kind === 'month') {
      if (seg.monthStyle === 'long') {
        return this.effectiveMonthNames()[val - 1] ?? String(val).padStart(2, '0');
      }
      if (seg.monthStyle === 'short') {
        return this.effectiveShortMonthNames()[val - 1] ?? String(val).padStart(2, '0');
      }
      return seg.monthStyle === '2-digit' ? String(val).padStart(2, '0') : String(val);
    }

    return seg.dayPad === 2 ? String(val).padStart(2, '0') : String(val);
  }

  protected getSegmentMin(seg: DateSegmentSpec): number {
    if (seg.kind === 'year') return this.activeConfig().startYear;
    return 1;
  }

  protected getSegmentMax(seg: DateSegmentSpec): number {
    const cfg = this.activeConfig();
    if (seg.kind === 'year') return cfg.endYear;
    if (seg.kind === 'month') return cfg.monthsInYear || 12;
    const draft = this.getDraftForSlot(seg.slot);
    return this.resolveMaxDaysForDraft(draft, cfg);
  }

  protected getSegmentValueNow(seg: DateSegmentSpec): number | null {
    return this.getDraftValue(seg);
  }

  protected getSegmentValueText(seg: DateSegmentSpec): string {
    const val = this.getDraftValue(seg);
    if (val === null) return seg.placeholder;
    if (seg.kind === 'month') {
      return this.effectiveMonthNames()[val - 1] ?? String(val);
    }
    return String(val);
  }

  private emitDual(payload: CalendarEmittedValue | null): void {
    this.emit(payload);
    this.dateChange.emit(payload);
  }

  private handleDigitInput(seg: DateSegmentSpec, digit: string): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const cfg = this.activeConfig();
    const current = this.activeTyping();
    const rawBuf = current?.segmentId === seg.id ? current.buffer + digit : digit;

    if (seg.kind === 'year') {
      const maxLen = seg.isTwoDigitYear ? 2 : 4;
      const buf = rawBuf.slice(-maxLen);
      const num = Number(buf);
      const resolvedYear = seg.isTwoDigitYear ? resolveTwoDigitYear(num, cfg) : num;
      this.updateDraftField(seg.slot, 'year', resolvedYear);
      this.commitFromDrafts();

      if (buf.length >= maxLen) {
        this.clearTypingBuffer();
        this.moveSegmentFocus(seg.id, 1);
      } else {
        this.activeTyping.set({ segmentId: seg.id, buffer: buf });
      }
      return;
    }

    if (seg.kind === 'month') {
      const maxMonth = cfg.monthsInYear || 12;
      const buf = rawBuf.slice(-2);
      const num = Number(buf);
      this.updateDraftField(seg.slot, 'month', num);
      this.commitFromDrafts();

      const shouldAdvance =
        buf.length >= 2 || (buf.length === 1 && num > 0 && num * 10 > maxMonth);
      if (shouldAdvance) {
        this.clearTypingBuffer();
        this.moveSegmentFocus(seg.id, 1);
      } else {
        this.activeTyping.set({ segmentId: seg.id, buffer: buf });
      }
      return;
    }

    // seg.kind === 'day'
    const systemMaxDays = cfg.id === 'BS' ? 32 : 31;
    const buf = rawBuf.slice(-2);
    const num = Number(buf);
    this.updateDraftField(seg.slot, 'day', num);
    this.commitFromDrafts();

    const shouldAdvance =
      buf.length >= 2 || (buf.length === 1 && num > 0 && num * 10 > systemMaxDays);
    if (shouldAdvance) {
      this.clearTypingBuffer();
      this.moveSegmentFocus(seg.id, 1);
    } else {
      this.activeTyping.set({ segmentId: seg.id, buffer: buf });
    }
  }

  private handleMonthLetterInput(seg: DateSegmentSpec, letter: string): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const now = Date.now();
    const isSame =
      this.monthTypeahead.segmentId === seg.id && now - this.monthTypeahead.timestamp < 700;
    const lower = letter.toLowerCase();
    const names =
      seg.monthStyle === 'short' ? this.effectiveShortMonthNames() : this.effectiveMonthNames();
    const fullNames = this.effectiveMonthNames();

    let nextQuery = isSame ? this.monthTypeahead.query + lower : lower;
    let matchIndex = -1;

    // If user repeats the same single letter, cycle through matching months
    if (isSame && this.monthTypeahead.query === lower && nextQuery === lower + lower) {
      nextQuery = lower;
      const curVal = this.getDraftValue(seg) ?? 0;
      const matches: number[] = [];
      for (let i = 0; i < names.length; i++) {
        if (
          names[i].toLowerCase().startsWith(lower) ||
          (fullNames[i] ?? '').toLowerCase().startsWith(lower)
        ) {
          matches.push(i + 1);
        }
      }
      if (matches.length > 0) {
        const after = matches.find((m) => m > curVal);
        matchIndex = after ?? matches[0];
      }
    } else {
      for (let i = 0; i < names.length; i++) {
        if (
          names[i].toLowerCase().startsWith(nextQuery) ||
          (fullNames[i] ?? '').toLowerCase().startsWith(nextQuery)
        ) {
          matchIndex = i + 1;
          break;
        }
      }
      if (matchIndex === -1 && isSame) {
        nextQuery = lower;
        for (let i = 0; i < names.length; i++) {
          if (
            names[i].toLowerCase().startsWith(lower) ||
            (fullNames[i] ?? '').toLowerCase().startsWith(lower)
          ) {
            matchIndex = i + 1;
            break;
          }
        }
      }
    }

    this.monthTypeahead = { segmentId: seg.id, query: nextQuery, timestamp: now };

    if (matchIndex > 0) {
      this.updateDraftField(seg.slot, 'month', matchIndex);
      this.commitFromDrafts();
    }
  }

  private handleClearSegment(seg: DateSegmentSpec, isBackspace: boolean): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const current = this.activeTyping();

    if (current && current.segmentId === seg.id) {
      const shortened = current.buffer.slice(0, -1);
      if (shortened.length === 0) {
        this.clearTypingBuffer();
        this.updateDraftField(seg.slot, seg.kind, null);
      } else {
        this.activeTyping.set({ segmentId: seg.id, buffer: shortened });
        const num = Number(shortened);
        const val =
          seg.kind === 'year' && seg.isTwoDigitYear
            ? resolveTwoDigitYear(num, this.activeConfig())
            : num;
        this.updateDraftField(seg.slot, seg.kind, val);
      }
      this.commitFromDrafts();
      return;
    }

    const existing = this.getDraftValue(seg);
    if (existing === null && isBackspace) {
      this.moveSegmentFocus(seg.id, -1);
      return;
    }

    this.updateDraftField(seg.slot, seg.kind, null);
    this.commitFromDrafts();
  }

  private stepYearForSlot(slot: DateSlot, delta: number): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const cfg = this.activeConfig();
    const draft = this.getDraftForSlot(slot);
    const today = getTodayInSystem(cfg.id);

    const nextYear =
      draft.year === null
        ? Math.max(cfg.startYear, Math.min(cfg.endYear, today?.year ?? cfg.startYear))
        : Math.max(cfg.startYear, Math.min(cfg.endYear, draft.year + delta));

    this.updateDraftField(slot, 'year', nextYear);
    this.commitFromDrafts();
  }

  private stepSegment(seg: DateSegmentSpec, delta: number): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const cfg = this.activeConfig();
    const draft = this.getDraftForSlot(seg.slot);
    const today = getTodayInSystem(cfg.id);

    if (seg.kind === 'year') {
      const next =
        draft.year === null
          ? Math.max(cfg.startYear, Math.min(cfg.endYear, today?.year ?? cfg.startYear))
          : Math.max(cfg.startYear, Math.min(cfg.endYear, draft.year + delta));
      this.updateDraftField(seg.slot, 'year', next);
      this.commitFromDrafts();
      return;
    }

    if (seg.kind === 'month') {
      const maxM = cfg.monthsInYear || 12;
      const next =
        draft.month === null
          ? today?.month ?? 1
          : ((draft.month - 1 + delta + maxM) % maxM) + 1;
      this.updateDraftField(seg.slot, 'month', next);
      this.commitFromDrafts();
      return;
    }

    // seg.kind === 'day'
    const maxDay = this.resolveMaxDaysForDraft(draft, cfg);
    let next: number;
    if (draft.day === null) {
      next = Math.min(maxDay, today?.day ?? 1);
    } else if (draft.day > maxDay) {
      next = delta < 0 ? maxDay : 1;
    } else {
      next = ((draft.day - 1 + delta + maxDay) % maxDay) + 1;
    }
    this.updateDraftField(seg.slot, 'day', next);
    this.commitFromDrafts();
  }

  private jumpSegmentBound(seg: DateSegmentSpec, bound: 'min' | 'max'): void {
    this.hasInteracted.set(true);
    this.externalInvalidRaw.set(false);
    const val = bound === 'min' ? this.getSegmentMin(seg) : this.getSegmentMax(seg);
    this.updateDraftField(seg.slot, seg.kind, val);
    this.commitFromDrafts();
  }

  private resolveMaxDaysForDraft(draft: DateDraft, cfg: CalendarSystemConfig): number {
    const fallbackMax = cfg.id === 'BS' ? 32 : 31;
    if (draft.year !== null && draft.month !== null) {
      const dim = cfg.getDaysInMonth(draft.year, draft.month);
      return dim > 0 ? dim : fallbackMax;
    }
    if (draft.month !== null) {
      const refYear = getMonthDayReferenceYear(cfg);
      const dim = cfg.getDaysInMonth(refYear, draft.month);
      return dim > 0 ? dim : fallbackMax;
    }
    return fallbackMax;
  }

  private moveSegmentFocus(currentId: string, direction: -1 | 1): void {
    const segs = this.allSegments();
    const idx = segs.findIndex((s) => s.id === currentId);
    if (idx < 0) return;
    const nextIdx = idx + direction;
    if (nextIdx >= 0 && nextIdx < segs.length) {
      this.focusSegmentById(segs[nextIdx].id);
    }
  }

  private focusSegmentById(id: string): void {
    const el = this.hostRef.nativeElement.querySelector<HTMLElement>(
      `.ui-dp-seg[data-seg-id="${id}"]`,
    );
    el?.focus();
  }

  private clearTypingBuffer(): void {
    if (this.activeTyping() !== null) {
      this.activeTyping.set(null);
    }
  }

  private getDraftForSlot(slot: DateSlot): DateDraft {
    return slot === 'end' ? this.endDraft() : this.startDraft();
  }

  private getDraftValue(seg: DateSegmentSpec): number | null {
    return this.getDraftForSlot(seg.slot)[seg.kind];
  }

  private setDraftForSlot(slot: DateSlot, next: DateDraft): void {
    if (slot === 'end') {
      this.endDraft.set(next);
    } else {
      this.startDraft.set(next);
    }
  }

  private updateDraftField(slot: DateSlot, kind: DateSegmentKind, value: number | null): void {
    const prev = this.getDraftForSlot(slot);
    this.setDraftForSlot(slot, { ...prev, [kind]: value });
  }

  private commitFromDrafts(): void {
    const mode = this.mode();
    const fmt = this.format();

    if (mode === 'single') {
      const ev = this.startEvaluation();
      if (ev.status === 'valid' && ev.universalDay !== null) {
        this.emitDual(buildCalendarEmittedPayload('single', fmt, { single: ev.universalDay }));
      } else {
        this.emitDual(null);
      }
      return;
    }

    if (mode === 'range') {
      const fromEv = this.startEvaluation();
      const toEv = this.endEvaluation();
      const from = fromEv.status === 'valid' ? fromEv.universalDay : null;
      const to = toEv.status === 'valid' ? toEv.universalDay : null;

      if (from === null && to === null) {
        this.emitDual(null);
        return;
      }
      if (from !== null && to !== null && from > to) {
        this.emitDual(null);
        return;
      }
      this.emitDual(buildCalendarEmittedPayload('range', fmt, { range: { from, to } }));
      return;
    }

    // mode === 'multiple'
    const ev = this.startEvaluation();
    if (ev.status === 'valid' && ev.universalDay !== null) {
      const current = this.multipleDays();
      const next = current.includes(ev.universalDay)
        ? current
        : [ev.universalDay, ...current.slice(1)].sort((a, b) => a - b);
      this.multipleDays.set(next);
      this.emitDual(buildCalendarEmittedPayload('multiple', fmt, { multiple: next }));
    } else if (ev.status === 'empty' && this.multipleDays().length <= 1) {
      this.multipleDays.set([]);
      this.emitDual(null);
    }
  }

  private evaluateDraft(draft: DateDraft, system: CalendarSystem, format: string): DraftEvaluation {
    const gran = getFormatGranularity(format);
    const cfg = getCalendarConfig(system);

    const needsYear = gran === 'day' || gran === 'month-year' || gran === 'year';
    const needsMonth =
      gran === 'day' || gran === 'month-day' || gran === 'month-year' || gran === 'month';
    const needsDay = gran === 'day' || gran === 'month-day';

    const hasAny =
      (needsYear && draft.year !== null) ||
      (needsMonth && draft.month !== null) ||
      (needsDay && draft.day !== null);

    if (!hasAny) {
      return { status: 'empty', date: null, universalDay: null };
    }

    const missingRequiredPart =
      (needsYear && draft.year === null) ||
      (needsMonth && draft.month === null) ||
      (needsDay && draft.day === null);

    if (missingRequiredPart) {
      return { status: 'incomplete', date: null, universalDay: null };
    }

    let resolvedYear = needsYear
      ? draft.year!
      : gran === 'month-day'
        ? getMonthDayReferenceYear(cfg)
        : (getTodayInSystem(system)?.year ?? cfg.startYear);
    const resolvedMonth = needsMonth ? draft.month! : 1;
    const resolvedDay = needsDay ? draft.day! : 1;

    let candidate: CalendarDate = { year: resolvedYear, month: resolvedMonth, day: resolvedDay };

    if (!needsYear && !cfg.isValidDate(candidate)) {
      // Allow yearless dates like Feb 29 if valid in at least one year of the calendar
      let foundValidYear: number | null = null;
      for (let y = cfg.startYear; y <= cfg.endYear; y++) {
        if (cfg.isValidDate({ year: y, month: resolvedMonth, day: resolvedDay })) {
          foundValidYear = y;
          break;
        }
      }
      if (foundValidYear === null) {
        return { status: 'invalid-date', date: candidate, universalDay: null };
      }
      resolvedYear = foundValidYear;
      candidate = { year: resolvedYear, month: resolvedMonth, day: resolvedDay };
    }

    if (!cfg.isValidDate(candidate)) {
      return { status: 'invalid-date', date: candidate, universalDay: null };
    }

    const uDay = cfg.toUniversalDay(candidate);
    if (uDay === null) {
      return { status: 'invalid-date', date: candidate, universalDay: null };
    }

    const min = this.resolvedMinDay();
    if (min !== null && uDay < min) {
      return { status: 'min-date', date: candidate, universalDay: uDay };
    }

    const max = this.resolvedMaxDay();
    if (max !== null && uDay > max) {
      return { status: 'max-date', date: candidate, universalDay: uDay };
    }

    if (this.resolvedDisabledDays().has(uDay)) {
      return { status: 'disabled-date', date: candidate, universalDay: uDay };
    }

    if (this.calendarRef && !this.calendarRef.isValidDate(candidate, system)) {
      return { status: 'invalid-date', date: candidate, universalDay: uDay };
    }

    return { status: 'valid', date: candidate, universalDay: uDay };
  }

  private mapEvaluationToErrors(ev: DraftEvaluation, isRequired: boolean): ValidationErrors | null {
    switch (ev.status) {
      case 'empty':
        return isRequired ? { required: true } : null;
      case 'incomplete':
        return { incompleteDate: true };
      case 'invalid-date':
        return { invalidDate: true };
      case 'min-date':
        return { minDate: true };
      case 'max-date':
        return { maxDate: true };
      case 'disabled-date':
        return { disabledDate: true };
      case 'valid':
        return null;
    }
  }

  private checkUniversalDayConstraints(uDay: number): ValidationErrors | null {
    const min = this.resolvedMinDay();
    if (min !== null && uDay < min) return { minDate: true };
    const max = this.resolvedMaxDay();
    if (max !== null && uDay > max) return { maxDate: true };
    if (this.resolvedDisabledDays().has(uDay)) return { disabledDate: true };
    return null;
  }

  private applyExternalValue(v: CalendarValue | null, system: CalendarSystem, format: string): void {
    this.externalInvalidRaw.set(false);
    this.clearTypingBuffer();
    const cfg = getCalendarConfig(system);
    const mode = this.mode();

    if (v === null || v === undefined || v === '') {
      this.startDraft.set({ ...EMPTY_DRAFT });
      this.endDraft.set({ ...EMPTY_DRAFT });
      this.multipleDays.set([]);
      return;
    }

    if (mode === 'single') {
      const uDay = resolveSingleInputToUniversalDay(v, system, format);
      if (uDay !== null) {
        const d = cfg.fromUniversalDay(uDay);
        this.startDraft.set(d ? { year: d.year, month: d.month, day: d.day } : { ...EMPTY_DRAFT });
        return;
      }

      // Preserve raw invalid parts (e.g. '2026-02-30') so isValidDate() surfaces the error
      const rawStr = this.extractStringForSystem(v, system);
      if (rawStr !== null) {
        const parts = this.parseRawOrIso(rawStr, format, cfg);
        if (parts) {
          this.startDraft.set(parts);
          return;
        }
      }
      if (isCalendarDateObj(v)) {
        this.startDraft.set({ year: v.year, month: v.month, day: v.day });
        return;
      }

      this.startDraft.set({ ...EMPTY_DRAFT });
      this.externalInvalidRaw.set(true);
      return;
    }

    if (mode === 'range') {
      const range = resolveRangeInputToUniversalDays(v, system, format);
      if (!range) {
        this.startDraft.set({ ...EMPTY_DRAFT });
        this.endDraft.set({ ...EMPTY_DRAFT });
        this.externalInvalidRaw.set(true);
        return;
      }
      const fromD = range.from !== null ? cfg.fromUniversalDay(range.from) : null;
      const toD = range.to !== null ? cfg.fromUniversalDay(range.to) : null;
      this.startDraft.set(fromD ? { year: fromD.year, month: fromD.month, day: fromD.day } : { ...EMPTY_DRAFT });
      this.endDraft.set(toD ? { year: toD.year, month: toD.month, day: toD.day } : { ...EMPTY_DRAFT });
      return;
    }

    // mode === 'multiple'
    const days = resolveMultipleInputToUniversalDays(v, system, format);
    this.multipleDays.set(days);
    const first = days.length > 0 ? cfg.fromUniversalDay(days[0]) : null;
    this.startDraft.set(
      first ? { year: first.year, month: first.month, day: first.day } : { ...EMPTY_DRAFT },
    );
  }

  private convertDraftsAcrossSystems(fromSystem: CalendarSystem, toSystem: CalendarSystem): void {
    const fromCfg = getCalendarConfig(fromSystem);
    const toCfg = getCalendarConfig(toSystem);
    const gran = this.granularity();

    const convertOne = (draft: DateDraft): DateDraft => {
      const hasYear = draft.year !== null;
      const hasMonth = draft.month !== null;
      const hasDay = draft.day !== null;
      if (!hasYear && !hasMonth && !hasDay) return draft;

      const candidate: CalendarDate = {
        year: draft.year ?? (gran === 'month-day' ? getMonthDayReferenceYear(fromCfg) : (getTodayInSystem(fromSystem)?.year ?? fromCfg.startYear)),
        month: draft.month ?? 1,
        day: draft.day ?? 1,
      };
      const uDay = fromCfg.toUniversalDay(candidate);
      if (uDay === null) return { ...EMPTY_DRAFT };
      const next = toCfg.fromUniversalDay(uDay);
      if (!next) return { ...EMPTY_DRAFT };
      return {
        year: hasYear ? next.year : null,
        month: hasMonth ? next.month : null,
        day: hasDay ? next.day : null,
      };
    };

    this.startDraft.set(convertOne(this.startDraft()));
    if (this.mode() === 'range') {
      this.endDraft.set(convertOne(this.endDraft()));
    }
  }

  private extractStringForSystem(v: unknown, system: CalendarSystem): string | null {
    if (typeof v === 'string') return v;
    if (isDualPayload(v)) {
      const branch = system === 'BS' ? v.nepali : v.english;
      if (typeof branch === 'string') return branch;
    }
    return null;
  }

  private parseRawOrIso(raw: string, format: string, cfg: CalendarSystemConfig): DateDraft | null {
    const fmt = (format || 'yyyy-mm-dd').trim();
    const primary = parseRawDateTokens(raw, fmt, cfg);
    if (primary) return primary;
    if (fmt.toLowerCase() !== 'yyyy-mm-dd') {
      return parseRawDateTokens(raw, 'yyyy-mm-dd', cfg);
    }
    return null;
  }

  private universalDayToDualInput(uDay: number | null): CalendarDateInput | null {
    if (uDay === null) return null;
    const fmt = this.effectivePopupFormat();
    return {
      english: formatUniversalDay(uDay, fmt, 'AD'),
      nepali: formatUniversalDay(uDay, fmt, 'BS'),
    };
  }
}
