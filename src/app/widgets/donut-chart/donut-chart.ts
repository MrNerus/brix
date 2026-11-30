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
  thickness = input<number>(12); 
  gap = input<number>(3); // Treat this as "Gap / Corner Radius" in pixels
  cornerRadius = input<number>(2)
  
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
  innerRadius = computed(() => this.outerRadius() - this.thickness());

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
        pathData: this.createArcPath(startAngle, endAngle, this.cornerRadius()),
      };
    });
  });

  private createArcPath(
    startAngle: number,
    endAngle: number,
    requestedRadius: number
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
    const isFullCircle = sweepDeg >= 359;

    const maxByThickness = thickness * 0.45;
    const maxByOuterArc = oR * sweepRad * 0.45;
    const maxByInnerArc = Math.max(0, iR) * sweepRad * 0.45;

    const r = isFullCircle
      ? 0
      : Math.min(
          Math.max(0, requestedRadius),
          maxByThickness,
          maxByOuterArc,
          maxByInnerArc
        );

    if (r < 0.25 || iR <= 0 || isFullCircle) {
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
      `M ${pOuterArcStart.x} ${pOuterArcStart.y}`,
      `A ${oR} ${oR} 0 ${outerLargeArc} 1 ${pOuterArcEnd.x} ${pOuterArcEnd.y}`,
      `A ${r} ${r} 0 0 1 ${pOuterRightCornerEnd.x} ${pOuterRightCornerEnd.y}`,
      `L ${pInnerRightCornerStart.x} ${pInnerRightCornerStart.y}`,
      `A ${r} ${r} 0 0 1 ${pInnerArcEnd.x} ${pInnerArcEnd.y}`,
      `A ${iR} ${iR} 0 ${innerLargeArc} 0 ${pInnerArcStart.x} ${pInnerArcStart.y}`,
      `A ${r} ${r} 0 0 1 ${pInnerLeftCornerEnd.x} ${pInnerLeftCornerEnd.y}`,
      `L ${pOuterLeftCornerStart.x} ${pOuterLeftCornerStart.y}`,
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
