import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';

@Component({
  imports: [],
  selector: 'app-date-picker',
  styleUrl: './ui-date-picker.css',
  templateUrl: './ui-date-picker.html',
  standalone: true,
  providers: [provideCva(DatePickerComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePickerComponent extends CvaBase<Date | string | null> {
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly cls = input<string>('');

  valueAsString(): string {
    const v = this._value();
    if (!v) return '';
    if (typeof v === 'string') return v;
    const d = v;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  onChangeDate(e: Event) {
    const raw = (e.target as HTMLInputElement).value;
    this.emit(raw ? new Date(raw + 'T00:00:00') : null);
  }
}
