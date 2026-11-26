import { Directive, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Directive()
export abstract class CvaBase<T> implements ControlValueAccessor {
  protected readonly _value = signal<T | null>(null);
  protected readonly _disabled = signal(false);

  protected onChange: (v: T | null) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(v: T | null): void { this._value.set(v); }
  registerOnChange(fn: (v: T | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this._disabled.set(isDisabled); }

  protected emit(v: T | null): void {
    this._value.set(v);
    this.onChange(v);
    this.onTouched();
  }
}

export function provideCva(type: unknown) {
  return {
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => type),
    multi: true,
  };
}
