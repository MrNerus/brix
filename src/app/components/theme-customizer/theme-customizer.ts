import { Component, inject, signal } from '@angular/core';
import {
  ThemeService,
  ThemeTokenKey,
  THEME_PRESETS,
} from './theme-customizer-service';

interface ColorGroup {
  title: string;
  keys: ThemeTokenKey[];
}

@Component({
  imports: [],
  selector: 'app-theme-customizer',
  styleUrl: './theme-customizer.css',
  templateUrl: './theme-customizer.html',
  standalone: true,
})
export class ThemeCustomizerComponent {
  readonly theme = inject(ThemeService);
  readonly isOpen = signal(false);
  readonly copied = signal(false);

  readonly presetNames = Object.keys(THEME_PRESETS);

  readonly colorGroups: ColorGroup[] = [
    {
      title: 'Base Surfaces',
      keys: ['--ui-bg', '--ui-fg', '--ui-muted', '--ui-border'],
    },
    {
      title: 'Primary & Secondary',
      keys: [
        '--ui-primary',
        '--ui-primary-fg',
        '--ui-primary-hover',
        '--ui-secondary',
        '--ui-secondary-fg',
        '--ui-secondary-hover',
      ],
    },
    {
      title: 'Accent, Destructive & Focus',
      keys: [
        '--ui-accent',
        '--ui-accent-fg',
        '--ui-destructive',
        '--ui-destructive-fg',
        '--ui-focus-bg',
        '--ui-focus-fg',
        '--ui-focus-ring',
      ],
    },
  ];

  radiusNumeric(): number {
    return parseFloat(this.theme.tokens()['--ui-radius']) || 0;
  }

  asHexPickerValue(val: string): string {
    return /^#[0-9a-fA-F]{6}$/.test(val) ? val : '#000000';
  }

  onFontChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.theme.setToken('--ui-font', value);
  }

  onRadiusChange(event: Event): void {
    const val = parseFloat((event.target as HTMLInputElement).value);
    this.theme.setToken('--ui-radius', `${val}rem`);
    this.theme.setToken('--ui-radius-sm', `${Math.max(0, val * 0.66).toFixed(3)}rem`);
  }

  onOpacityChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.theme.setToken('--ui-disabled-opacity', value);
  }

  onColorChange(key: ThemeTokenKey, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.theme.setToken(key, value);
  }

  copyCss(): void {
    navigator.clipboard?.writeText(this.theme.toCssString());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }
}