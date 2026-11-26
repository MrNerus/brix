import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';

export interface SelectOption<T = unknown> {
  label: string;
  value: T;
  disabled?: boolean;
}

@Component({
  imports: [],
  selector: 'app-select',
  styleUrl: './ui-select.css',
  templateUrl: './ui-select.html',
  standalone: true,
  providers: [provideCva(SelectComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectComponent extends CvaBase<unknown> {
  readonly options = input.required<SelectOption[]>();
  readonly placeholder = input('');
  readonly cls = input<string>('');

  onChangeEvent(e: Event) {
    this.emit((e.target as HTMLSelectElement).value);
  }
}
