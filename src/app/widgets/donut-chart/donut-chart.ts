import { Component, computed, Input, input, output, signal } from '@angular/core';
import { ComputedArc, DonutSegmentInput } from './donut-chart-model';

@Component({
  imports: [],
  selector: 'app-donut-chart',
  styleUrl: './donut-chart.css',
  templateUrl: './donut-chart.html',
  standalone: true,
})
export class DonutChart {
  items = input.required<DonutSegmentInput[]>();
  centerLabel = input<string>('Total');
  centerValue = input<number | string | undefined>(undefined);
  size = input<number>(148);
  strokeWidth = input<number>(12);
  gap = input<number>(10);
  startAngle = input<number>(-90); // -90deg starts at 12 o'clock

  itemClick = output<DonutSegmentInput>();

  activeLabel = signal<string | null>(null);

  private readonly vbSize = 100; // internal space: 100x100
  center = computed(() => this.vbSize / 2);
  viewBox = computed(() => `0 0 ${this.vbSize} ${this.vbSize}`);
  radius = computed(() => (this.vbSize - this.strokeWidth()) / 2 - 2);
  circumference = computed(() => 2 * Math.PI * this.radius());
  usableCirc = computed(() => 2 * Math.PI * this.radius() - this.gap());
  usableDeg = computed(() => 360 * (this.usableCirc() / this.circumference()));
  total = computed(() =>
    this.items().reduce((sum, item) => sum + Math.max(0, item.value), 0)
  );

  resolvedCenterValue = computed(() => this.centerValue() ?? this.total());

  arcs = computed<ComputedArc[]>(() => {
    const validItems = this.items().filter((i) => i.value > 0);
    const sum = this.total();
    const circ = this.circumference();
    const usableCirc = this.usableCirc();
    const gapSize = validItems.length > 1 ? this.gap() : 0;
    const strokeWidth = this.strokeWidth();

    if (!sum || validItems.length === 0) return [];

    let currentAngle = this.startAngle() + strokeWidth / 2;

    return validItems.map((item) => {
      const fraction = item.value / sum;
      const fullArcLength = fraction * usableCirc;

      // Leave space for round caps + gap; keep a tiny dot if value > 0
      const visibleLength = Math.max(
        Math.min(fullArcLength, 1),
        fullArcLength - strokeWidth - gapSize
      );

      const rotation = currentAngle;
      // Advance angle by the full slice proportion
      currentAngle += fraction * this.usableDeg();

      return {
        id: item.id,
        label: item.label,
        value: item.value,
        color: item.color,
        dasharray: `${visibleLength} ${circ}`,
        dashoffset: 0,
        rotation,
      };
    });
  });

  selectItem(item: DonutSegmentInput) {
    this.itemClick.emit(item);
  }

}
