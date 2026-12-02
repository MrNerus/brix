import { Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { InputComponent } from './components/ui-input/ui-input';
import { SelectComponent } from './components/ui-select/ui-select';
import { ToggleComponent } from './components/ui-toggle/ui-toggle';
import { RadioGroupComponent } from './components/ui-radio-group/ui-radio-group';
import { ButtonComponent } from './components/ui-button/ui-button';
import { DatePickerComponent } from './components/ui-date-picker/ui-date-picker';
import { SliderComponent } from './components/ui-slider/ui-slider';
import { RouterOutlet } from '@angular/router';
import { DonutChart } from "./widgets/donut-chart/donut-chart";
import { DonutSegmentInput } from './widgets/donut-chart/donut-chart-model';
import { CalendarComponent } from './components/ui-calendar/ui-calendar';
import { PopoverComponent } from './components/ui-popover/ui-popover';
import { ThemeCustomizerComponent } from './components/theme-customizer/theme-customizer';

@Component({
  selector: 'app-root',
  imports: [
    ReactiveFormsModule,
    InputComponent, SelectComponent, ToggleComponent,
    RadioGroupComponent, ButtonComponent, SliderComponent,
    RouterOutlet, DonutChart,
    CalendarComponent, DatePickerComponent,
    PopoverComponent, ThemeCustomizerComponent,
],
  templateUrl: './app.html',
  styleUrl: './app.css',
  standalone: true,
})
export class AppComponent {
  protected readonly title = signal('brix');

  appointmentStats = signal([
    { id: 'Completed', label: 'Completed', value: 100, color: '#1b6b73' },
    { id: 'Booked', label: 'Booked', value: 20, color: '#9ad3dc' },
    // { id: 'Rescheduled', label: 'Rescheduled', value: 22, color: '#ea9e1f' },
    // { id: 'None', label: 'None', value: 10, color: '#000000' },
    // { id: 'Confirmed', label: 'Confirmed', value: 46, color: '#00b8e6' },
    // { id: 'Cancelled', label: 'Cancelled', value: 1, color: '#ff4d3d' },
    // { id: 'Min', label: 'Min', value: 1, color: '#ff3de5' },
  ]);

  donutChartForm = new FormGroup({
  //     centerLabel="Total"
  // [size]="148"
  // [strokeWidth]="1"
  // [gap]="0"
    centerLabel: new FormControl<string | null>('Total'),
    size: new FormControl<number>(148),
    thickness: new FormControl<number>(10),
    cornerRadius: new FormControl<number>(2),
    gap: new FormControl<number>(1)
  })

  onStatusSelected(event: DonutSegmentInput) {
    // Do nothing
  }







  form = new FormGroup({
    name: new FormControl<string | null>(null),
    role: new FormControl<unknown>(null),
    active: new FormControl<boolean>(false),
    plan: new FormControl<unknown>('free'),
    birthday: new FormControl<Date | null>(null),
    volume: new FormControl<number>(40),
  });

  roles = [{ label: 'Admin', value: 'admin' }, { label: 'User', value: 'user' }];
  plans = [{ label: 'Free', value: 'free' }, { label: 'Pro', value: 'pro' }];

  submit() { console.log(this.form.value); }
  
}
