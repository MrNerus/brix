import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';

export interface RadioOption<T = unknown> {
  label: string;
  value: T;
  disabled?: boolean;
}

@Component({
  imports: [],
  selector: 'app-radio-group',
  styleUrl: './ui-radio-group.css',
  templateUrl: './ui-radio-group.html',
  standalone: true,
  providers: [provideCva(RadioGroupComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioGroupComponent extends CvaBase<unknown> {
  readonly options = input.required<RadioOption[]>();
  readonly cls = input<string>('');

  select(opt: RadioOption) {
    if (this._disabled()) return;
    this.emit(opt.value);
  }
}
