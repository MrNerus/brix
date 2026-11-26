import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CvaBase, provideCva } from '../../lib/base/control-value-accessor';

@Component({
  imports: [],
  selector: 'app-slider',
  styleUrl: './ui-slider.css',
  templateUrl: './ui-slider.html',
  standalone: true,
  providers: [provideCva(SliderComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SliderComponent extends CvaBase<number> {
  readonly min = input(0);
  readonly max = input(100);
  readonly step = input(1);
  readonly cls = input<string>('');

  readonly pct = computed(() => {
    const v = this._value() ?? this.min();
    return ((v - this.min()) / (this.max() - this.min())) * 100;
  });

  onRange(e: Event) {
    this.emit(Number((e.target as HTMLInputElement).value));
  }
}
