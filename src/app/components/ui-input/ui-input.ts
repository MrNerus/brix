import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';


@Component({
  imports: [],
  selector: 'app-input',
  styleUrl: './ui-input.css',
  templateUrl: './ui-input.html',
  standalone: true,
  providers: [provideCva(InputComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InputComponent extends CvaBase<string | number | null> {
  readonly type = input<'text' | 'email' | 'number' | 'password' | 'search' | 'tel' | 'url' | 'textarea'>('text');
  readonly placeholder = input('');
  readonly cls = input<string>('');

  onInput(e: Event) {
    const raw = (e.target as HTMLInputElement).value;
    this.emit(this.type() === 'number' ? (raw === '' ? null : Number(raw)) : raw);
  }
}
