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
    const validItems = this.items().filter(item => item.value > 0);
    const sum = this.total();

    if (!sum || validItems.length === 0) return [];

    const totalSlices = validItems.length;

    // Desired gap in degrees
    const requestedGap = (this.gap() / (2 * Math.PI * this.outerRadius())) * 360;

    // Find the smallest proportional segment
    const minFraction = Math.min(...validItems.map(item => item.value / sum));

    // Ensure even the smallest segment retains at least 0.5 degrees
    const maxGap = (360 - (0.5 / minFraction)) / totalSlices;

    // One common gap for every segment
    const effectiveGap = totalSlices > 1
      ? Math.min(requestedGap, Math.max(0, maxGap))
      : 0;

    // Reserve space for all gaps first
    const availableAngle = 360 - (effectiveGap * totalSlices);

    let currentAngle = -90;

    return validItems.map(item => {
      const fraction = item.value / sum;

      // Each segment gets its proportional share of remaining space
      const sliceDegrees = fraction * availableAngle;

      const startAngle = currentAngle + effectiveGap / 2;
      const endAngle = startAngle + sliceDegrees;

      currentAngle = endAngle + effectiveGap / 2;

      return {
        id: item.id,
        label: item.label,
        value: item.value,
        color: item.color,
        pathData: this.createArcPath(startAngle, endAngle),
      };
    });
  });

  private createArcPath(
    startAngle: number,
    endAngle: number
  ): string {
    const oR = this.outerRadius();
    const iR = this.innerRadius();
    const cx = this.center();
    const cy = this.center();
    const thickness = oR - iR;
    const sweepDeg = endAngle - startAngle;

    if (sweepDeg <= 0 || thickness <= 0) {
      return '';
    }

    const sweepRad = (sweepDeg * Math.PI) / 180;

    // Desired corner radius (clamped so small/thin slices don't self-intersect)
    const desiredRadius = Math.max(0, this.gap());
    const maxByThickness = thickness * 0.45;
    const maxByOuterArc = oR * sweepRad * 0.45;
    const maxByInnerArc = Math.max(0, iR) * sweepRad * 0.45;

    const r = Math.min(
      desiredRadius,
      maxByThickness,
      maxByOuterArc,
      maxByInnerArc
    );

    // If the slice or ring is too tight to round cleanly, fall back to sharp corners
    if (r < 0.25 || iR <= 0) {
      const pOuterStart = this.polarToCartesian(cx, cy, oR, startAngle);
      const pOuterEnd = this.polarToCartesian(cx, cy, oR, endAngle);
      const pInnerEnd = this.polarToCartesian(cx, cy, iR, endAngle);
      const pInnerStart = this.polarToCartesian(cx, cy, iR, startAngle);
      const largeArcFlag = sweepDeg > 180 ? '1' : '0';

      return [
        `M ${pOuterStart.x} ${pOuterStart.y}`,
        `A ${oR} ${oR} 0 ${largeArcFlag} 1 ${pOuterEnd.x} ${pOuterEnd.y}`,
        `L ${pInnerEnd.x} ${pInnerEnd.y}`,
        `A ${iR} ${iR} 0 ${largeArcFlag} 0 ${pInnerStart.x} ${pInnerStart.y}`,
        'Z',
      ].join(' ');
    }

    // Convert linear corner radius `r` into angular inset at outer and inner radii
    const outerInsetDeg = Math.min(
      sweepDeg * 0.45,
      (Math.asin(Math.min(0.999, r / oR)) * 180) / Math.PI
    );
    const innerInsetDeg = Math.min(
      sweepDeg * 0.45,
      (Math.asin(Math.min(0.999, r / iR)) * 180) / Math.PI
    );

    const outerArcStartAngle = startAngle + outerInsetDeg;
    const outerArcEndAngle = endAngle - outerInsetDeg;
    const innerArcEndAngle = endAngle - innerInsetDeg;
    const innerArcStartAngle = startAngle + innerInsetDeg;

    // Key points along the rounded sector
    const pOuterArcStart = this.polarToCartesian(cx, cy, oR, outerArcStartAngle);
    const pOuterArcEnd = this.polarToCartesian(cx, cy, oR, outerArcEndAngle);

    const pOuterRightCornerEnd = this.polarToCartesian(cx, cy, oR - r, endAngle);
    const pInnerRightCornerStart = this.polarToCartesian(cx, cy, iR + r, endAngle);

    const pInnerArcEnd = this.polarToCartesian(cx, cy, iR, innerArcEndAngle);
    const pInnerArcStart = this.polarToCartesian(cx, cy, iR, innerArcStartAngle);

    const pInnerLeftCornerEnd = this.polarToCartesian(cx, cy, iR + r, startAngle);
    const pOuterLeftCornerStart = this.polarToCartesian(cx, cy, oR - r, startAngle);

    const outerLargeArc = (outerArcEndAngle - outerArcStartAngle) > 180 ? '1' : '0';
    const innerLargeArc = (innerArcEndAngle - innerArcStartAngle) > 180 ? '1' : '0';

    return [
      // 1. Start on outer edge after left corner rounding
      `M ${pOuterArcStart.x} ${pOuterArcStart.y}`,
      // 2. Outer arc
      `A ${oR} ${oR} 0 ${outerLargeArc} 1 ${pOuterArcEnd.x} ${pOuterArcEnd.y}`,
      // 3. Outer-right rounded corner
      `A ${r} ${r} 0 0 1 ${pOuterRightCornerEnd.x} ${pOuterRightCornerEnd.y}`,
      // 4. Right radial edge (inward)
      `L ${pInnerRightCornerStart.x} ${pInnerRightCornerStart.y}`,
      // 5. Inner-right rounded corner
      `A ${r} ${r} 0 0 1 ${pInnerArcEnd.x} ${pInnerArcEnd.y}`,
      // 6. Inner arc (counter-clockwise)
      `A ${iR} ${iR} 0 ${innerLargeArc} 0 ${pInnerArcStart.x} ${pInnerArcStart.y}`,
      // 7. Inner-left rounded corner
      `A ${r} ${r} 0 0 1 ${pInnerLeftCornerEnd.x} ${pInnerLeftCornerEnd.y}`,
      // 8. Left radial edge (outward)
      `L ${pOuterLeftCornerStart.x} ${pOuterLeftCornerStart.y}`,
      // 9. Outer-left rounded corner back to start
      `A ${r} ${r} 0 0 1 ${pOuterArcStart.x} ${pOuterArcStart.y}`,
      'Z',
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
