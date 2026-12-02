import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeCustomizer } from './theme-customizer';

describe('ThemeCustomizer', () => {
  let component: ThemeCustomizer;
  let fixture: ComponentFixture<ThemeCustomizer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ThemeCustomizer],
    }).compileComponents();

    fixture = TestBed.createComponent(ThemeCustomizer);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
