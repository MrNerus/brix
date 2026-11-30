import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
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
  readonly readonly = input(false, { transform: booleanAttribute });

  onInput(e: Event) {
    if (this.isDisabled() || this.readonly()) return;
    const raw = (e.target as HTMLInputElement).value;
    if (this.type() === 'number') {
      if (raw === '') { this.emit(null); return; }
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      this.emit(n);
    } else {
      this.emit(raw);
    }
  }
}
