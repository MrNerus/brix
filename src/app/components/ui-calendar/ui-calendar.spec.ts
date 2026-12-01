import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CalendarComponent } from './ui-calendar';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BsDate,
  BsDateRange,
  bsToDayIndex,
  bsToGregorianDate,
  dayIndexToBs,
  getBsDayOfWeek,
  getDaysInBsMonth,
  gregorianDateToBs,
} from './ui-calendar-data';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CalendarComponent],
  template: `<app-ui-calendar [formControl]="control" [defaultMonth]="{ year: 2083, month: 8 }" />`,
})
class TestHostFormComponent {
  control = new FormControl<BsDate | null>(null);
}

describe('UiCalendar & BS custom date data', () => {
  let component: CalendarComponent;
  let fixture: ComponentFixture<CalendarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalendarComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CalendarComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should accurately convert BS dates using nepaliDates with Sunday=0', () => {
    // 2000-01-01 BS = 1943-04-14 AD (Wednesday = 3)
    expect(getBsDayOfWeek({ year: 2000, month: 1, day: 1 })).toBe(3);
    expect(getDaysInBsMonth(2000, 2)).toBe(32); // Jestha 2000 has 32 days

    // 2083-08-01 BS = 2026-11-17 AD (Tuesday = 2)
    expect(getBsDayOfWeek({ year: 2083, month: 8, day: 1 })).toBe(2);
    const greg = bsToGregorianDate({ year: 2083, month: 8, day: 14 });
    expect(greg?.getFullYear()).toBe(2026);
    expect(greg?.getMonth()).toBe(10); // November (0-indexed)
    expect(greg?.getDate()).toBe(30);

    const bs = gregorianDateToBs(new Date(2026, 10, 30));
    expect(bs).toEqual({ year: 2083, month: 8, day: 14 });

    // Roundtrip boundary checks
    const minDay = bsToDayIndex({ year: BS_MIN_YEAR, month: 1, day: 1 });
    expect(minDay).toBe(0);
    expect(dayIndexToBs(0)).toEqual({ year: BS_MIN_YEAR, month: 1, day: 1 });

    const maxDaysInLastMonth = getDaysInBsMonth(BS_MAX_YEAR, 12);
    const lastDate: BsDate = { year: BS_MAX_YEAR, month: 12, day: maxDaysInLastMonth };
    expect(dayIndexToBs(bsToDayIndex(lastDate))).toEqual(lastDate);
  });

  it('should render weekday headers starting with Sunday', async () => {
    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.detectChanges();
    await fixture.whenStable();

    const headers = Array.from(
      fixture.nativeElement.querySelectorAll('.cal-wk') as NodeListOf<HTMLElement>,
    ).map((el) => el.textContent?.trim());

    expect(headers).toEqual(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);

    // Mangsir 1, 2083 is Tuesday (column index 2), so first row starts with Sun 29, Mon 30 (Kartik)
    const rows = fixture.nativeElement.querySelectorAll('.cal-row') as NodeListOf<HTMLElement>;
    const week1Days = Array.from(
      rows[0].querySelectorAll('.cal-day') as NodeListOf<HTMLButtonElement>,
    ).map((b) => ({ text: b.textContent?.trim(), outside: b.dataset['outside'] }));

    expect(week1Days).toEqual([
      { text: '29', outside: 'true' },
      { text: '30', outside: 'true' },
      { text: '1', outside: 'false' },
      { text: '2', outside: 'false' },
      { text: '3', outside: 'false' },
      { text: '4', outside: 'false' },
      { text: '5', outside: 'false' },
    ]);
  });

  it('should select and deselect dates in single mode', async () => {
    const emitted: (BsDate | null)[] = [];
    component.valueChange.subscribe((v) => emitted.push(v as BsDate | null));

    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.detectChanges();

    const day5 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-05"]',
    ) as HTMLButtonElement;
    day5.click();
    fixture.detectChanges();

    expect(emitted.at(-1)).toEqual({ year: 2083, month: 8, day: 5 });
    expect(day5.classList.contains('is-selected')).toBe(true);

    // Clicking again deselects when required=false
    day5.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toBeNull();
    expect(day5.classList.contains('is-selected')).toBe(false);
  });

  it('should support multi-month range selection', async () => {
    const emitted: (BsDateRange | null)[] = [];
    component.valueChange.subscribe((v) => emitted.push(v as BsDateRange | null));

    fixture.componentRef.setInput('mode', 'range');
    fixture.componentRef.setInput('numberOfMonths', 2);
    fixture.componentRef.setInput('captionLayout', 'label');
    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.detectChanges();

    const captions = Array.from(
      fixture.nativeElement.querySelectorAll('.cal-cap-lbl') as NodeListOf<HTMLElement>,
    ).map((el) => el.textContent?.trim());
    expect(captions).toEqual(['Mangsir 2083', 'Poush 2083']);

    const startBtn = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-25"][data-outside="false"]',
    ) as HTMLButtonElement;
    const endBtn = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-09-04"][data-outside="false"]',
    ) as HTMLButtonElement;

    startBtn.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toEqual({ from: { year: 2083, month: 8, day: 25 }, to: null });

    endBtn.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toEqual({
      from: { year: 2083, month: 8, day: 25 },
      to: { year: 2083, month: 9, day: 4 },
    });

    const middleBtn = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-09-01"][data-outside="false"]',
    ) as HTMLButtonElement;
    expect(middleBtn.classList.contains('is-range-middle')).toBe(true);
  });

  it('should navigate months via buttons and dropdowns', async () => {
    fixture.componentRef.setInput('captionLayout', 'dropdown');
    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.detectChanges();

    const nextBtn = fixture.nativeElement.querySelector(
      'button.cal-nav-next',
    ) as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();

    const monthSelect = fixture.nativeElement.querySelector(
      'select[aria-label="Month"]',
    ) as HTMLSelectElement;
    expect(monthSelect.value).toBe('9');

    monthSelect.value = '1';
    monthSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('button.cal-day[data-date="2083-01-01"]'),
    ).toBeTruthy();
  });

  it('should respect minDate, maxDate, and disabledDates', async () => {
    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.componentRef.setInput('minDate', { year: 2083, month: 8, day: 5 });
    fixture.componentRef.setInput('maxDate', { year: 2083, month: 8, day: 20 });
    fixture.componentRef.setInput('disabledDates', [{ year: 2083, month: 8, day: 10 }]);
    fixture.detectChanges();

    const day4 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-04"][data-outside="false"]',
    ) as HTMLButtonElement;
    const day10 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-10"][data-outside="false"]',
    ) as HTMLButtonElement;
    const day12 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-12"][data-outside="false"]',
    ) as HTMLButtonElement;
    const day21 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-21"][data-outside="false"]',
    ) as HTMLButtonElement;

    expect(day4.disabled).toBe(true);
    expect(day10.disabled).toBe(true);
    expect(day12.disabled).toBe(false);
    expect(day21.disabled).toBe(true);
  });

  it('should support keyboard arrow navigation with roving tabindex', async () => {
    fixture.componentRef.setInput('defaultMonth', { year: 2083, month: 8 });
    fixture.componentRef.setInput('value', { year: 2083, month: 8, day: 10 });
    fixture.detectChanges();

    const day10 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-10"][data-outside="false"]',
    ) as HTMLButtonElement;
    expect(day10.tabIndex).toBe(0);

    day10.focus();
    day10.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    const day11 = fixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-11"][data-outside="false"]',
    ) as HTMLButtonElement;
    expect(day11.tabIndex).toBe(0);
    expect(day10.tabIndex).toBe(-1);
  });

  it('should integrate with ReactiveFormsModule via ControlValueAccessor', async () => {
    const hostFixture = TestBed.createComponent(TestHostFormComponent);
    hostFixture.detectChanges();
    await hostFixture.whenStable();

    const host = hostFixture.componentInstance;
    host.control.setValue({ year: 2083, month: 8, day: 15 });
    hostFixture.detectChanges();

    const day15 = hostFixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-15"][data-outside="false"]',
    ) as HTMLButtonElement;
    expect(day15.classList.contains('is-selected')).toBe(true);

    const day18 = hostFixture.nativeElement.querySelector(
      'button.cal-day[data-date="2083-08-18"][data-outside="false"]',
    ) as HTMLButtonElement;
    day18.click();
    hostFixture.detectChanges();

    expect(host.control.value).toEqual({ year: 2083, month: 8, day: 18 });

    host.control.disable();
    hostFixture.detectChanges();
    expect(day18.disabled).toBe(true);
  });
});
