import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';

@Component({
  imports: [],
  selector: 'app-toggle',
  styleUrl: './ui-toggle.css',
  templateUrl: './ui-toggle.html',
  standalone: true,
  providers: [provideCva(ToggleComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleComponent extends CvaBase<boolean> {
  readonly cls = input<string>('');

  toggle() {
    if (this._disabled()) return;
    this.emit(!this._value());
  }
}
