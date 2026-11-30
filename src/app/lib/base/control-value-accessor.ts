import { booleanAttribute, computed, Directive, effect, forwardRef, input, output, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Directive()
export abstract class CvaBase<T> implements ControlValueAccessor {
  // Optional standalone inputs/output
  readonly value = input<T | null | undefined>(undefined);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly valueChange = output<T | null>();

  protected readonly _value = signal<T | null>(null);
  protected readonly _disabled = signal(false);
  protected readonly isDisabled = computed(() => this._disabled() || this.disabled());

  protected onChange: (v: T | null) => void = () => { /* empty */ };
  protected onTouched: () => void = () => { /* empty */ };

  constructor() {
    // Sync standalone [value] input when bound (undefined means CVA/unbound)
    effect(() => {
      const external = this.value();
      if (external !== undefined) {
        this._value.set(external);
      }
    });
  }

  writeValue(v: T | null): void { this._value.set(v); }
  registerOnChange(fn: (v: T | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this._disabled.set(isDisabled); }

  protected emit(v: T | null): void {
    this._value.set(v);
    this.onChange(v);
    this.valueChange.emit(v);
  }
}

export function provideCva(type: unknown) {
  return {
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => type),
    multi: true,
  };
}
