import { Component, computed, input, output, signal } from '@angular/core';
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
  gap = input<number>(3); // Treat this as "Gap / Corner Radius" in pixels
  
  itemClick = output<DonutSegmentInput>();
  activeLabel = signal<string | null>(null);

  private readonly vbSize = 100; 
  center = computed(() => this.vbSize / 2);
  viewBox = computed(() => `0 0 ${this.vbSize} ${this.vbSize}`);
  total = computed(() => this.items().reduce((sum, item) => sum + Math.max(0, item.value), 0));
  resolvedCenterValue = computed(() => this.centerValue() ?? this.total());

  // The outer edge of the donut ring
  outerRadius = computed(() => (this.vbSize / 2) - 2);
  // The inner edge of the donut ring
  innerRadius = computed(() => this.outerRadius() - this.strokeWidth());

  arcs = computed<ComputedArc[]>(() => {
    const validItems = this.items().filter((i) => i.value > 0);
    const sum = this.total();
    if (!sum || validItems.length === 0) return [];

    const totalSlices = validItems.length;
    // Convert the visual gap (in pixels) to degrees based on the outer circumference
    const gapDegrees = (this.gap() / (2 * Math.PI * this.outerRadius())) * 360;
    
    let currentAngle = -90; // Start at 12 o'clock

    return validItems.map((item) => {
      const fraction = item.value / sum;
      const sliceDegrees = fraction * 360;
      
      const startAngle = currentAngle;
      const endAngle = currentAngle + sliceDegrees;

      // Advance the angle for the next slice
      currentAngle = endAngle;

      // Calculate exact points for the SVG path
      const pathData = this.createArcPath(startAngle, endAngle, gapDegrees, totalSlices);

      return {
        id: item.id,
        label: item.label,
        value: item.value,
        color: item.color,
        pathData,
      };
    });
  });

  private createArcPath(
    startAngle: number,
    endAngle: number,
    gapDegrees: number,
    totalSlices: number
  ): string {
    const oR = this.outerRadius();
    const iR = this.innerRadius();
    const cx = this.center();
    const cy = this.center();

    const actualSliceSize = endAngle - startAngle;

    // No gap for a single segment
    const appliedGap = totalSlices > 1 ? gapDegrees : 0;

    // Keep a minimum visible arc size
    const minSliceAngle = 0.5;

    // Apply equal angular gaps wherever possible
    const safeGap = Math.min(
      appliedGap,
      Math.max(0, actualSliceSize - minSliceAngle)
    );

    const adjStartAngle = startAngle + safeGap / 2;
    const adjEndAngle = endAngle - safeGap / 2;

    const pOuterStart = this.polarToCartesian(
      cx, cy, oR, adjStartAngle
    );

    const pOuterEnd = this.polarToCartesian(
      cx, cy, oR, adjEndAngle
    );

    const pInnerStart = this.polarToCartesian(
      cx, cy, iR, adjEndAngle
    );

    const pInnerEnd = this.polarToCartesian(
      cx, cy, iR, adjStartAngle
    );

    const largeArcFlag =
      (adjEndAngle - adjStartAngle) > 180 ? '1' : '0';

    return [
      `M ${pOuterStart.x} ${pOuterStart.y}`,
      `A ${oR} ${oR} 0 ${largeArcFlag} 1 ${pOuterEnd.x} ${pOuterEnd.y}`,
      `L ${pInnerStart.x} ${pInnerStart.y}`,
      `A ${iR} ${iR} 0 ${largeArcFlag} 0 ${pInnerEnd.x} ${pInnerEnd.y}`,
      'Z'
    ].join(' ');
  }

  private polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number) {
    const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians),
    };
  }

  selectItem(item: DonutSegmentInput) {
    this.itemClick.emit(item);
  }
}
