import {
  Component,
  ElementRef,
  ViewChild,
  HostListener,
  Renderer2,
  inject,
  signal,
  input,
  output
} from '@angular/core';


@Component({
  imports: [],
  selector: 'app-popover',
  styleUrl: './ui-popover.css',
  templateUrl: './ui-popover.html',
  standalone: true,
})
export class PopoverComponent {
  offset = input(8);
  mobileBreakpoint = input(768);
  disabled = input(false);
  /** Optional custom class(es) passed from the parent component */
  popoverClass = input('');
  toggleIgnoreDelay = input(100);
  triggerAriaLabel = input<string | null>(null);
  positionAnchor = input<HTMLElement | null>(null);

  openChange = output<boolean>();

  @ViewChild('triggerEl', { static: true }) triggerEl!: ElementRef<HTMLElement>;
  @ViewChild('popoverEl', { static: true }) popoverEl!: ElementRef<HTMLElement>;

  private renderer = inject(Renderer2);
  isMobile = signal(this.checkIsMobile());
  isOpen = signal(false);
  private closedAt: number = Date.now();

  @HostListener('window:resize')
  onWindowResize() {
    this.isMobile.set(this.checkIsMobile());
    if (this.popoverEl.nativeElement.matches(':popover-open')) {
      this.updatePosition();
    }
  }

  @HostListener('window:scroll')
  onWindowScroll() {
    if (!this.isMobile() && this.popoverEl.nativeElement.matches(':popover-open')) {
      this.updatePosition();
    }
  }

  toggle() {
    // Light-dismiss closes just before the trigger's click fires
    if (Date.now() - this.closedAt < this.toggleIgnoreDelay()) {
      return;
    }

    const popover = this.popoverEl?.nativeElement as
      | (HTMLElement & { showPopover?: () => void; hidePopover?: () => void })
      | undefined;

    if (!popover) return;

    const isOpen = popover.matches(':popover-open');
    if (isOpen) {
      popover.hidePopover?.();
    } else {
      popover.showPopover?.();
    }
  }

  public close() {
    const popover = this.popoverEl.nativeElement;
    popover.hidePopover();
  }
  
  public show() {
    const popover = this.popoverEl.nativeElement;
    popover.showPopover();
  }

  onBeforeToggle(event: Event) {
    const toggleEvent = event as Event & { newState?: 'open' | 'closed' };

    if (toggleEvent.newState === 'open' && this.disabled()) {
      event.preventDefault();
      return;
    }

    if (toggleEvent.newState === 'closed') {
      this.closedAt = Date.now();
      this.isOpen.set(false);
      this.openChange.emit(false);
    } else if (toggleEvent.newState === 'open') {
      this.isOpen.set(true);
      this.openChange.emit(true);
      this.isMobile.set(this.checkIsMobile());
      queueMicrotask(() => this.updatePosition());
    }
  }

  private checkIsMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < this.mobileBreakpoint();
  }

  private updatePosition() {
    const popover = this.popoverEl.nativeElement;
    if (this.isMobile()) {
      this.renderer.removeStyle(popover, 'top');
      this.renderer.removeStyle(popover, 'left');
      return;
    }

    const anchorEl = this.positionAnchor() ?? this.triggerEl.nativeElement;
    const triggerRect = anchorEl.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const padding = 12;

    const spaceBelow = viewportHeight - triggerRect.bottom;
    const spaceAbove = triggerRect.top;

    let top: number;
    if (spaceBelow >= popRect.height + this.offset() || spaceBelow >= spaceAbove) {
      top = triggerRect.bottom + this.offset();
    } else {
      top = triggerRect.top - popRect.height - this.offset();
    }

    top = Math.max(padding, Math.min(top, viewportHeight - popRect.height - padding));

    let left = triggerRect.left;
    if (left + popRect.width > viewportWidth - padding) {
      left = viewportWidth - popRect.width - padding;
    }
    if (left < padding) {
      left = padding;
    }

    this.renderer.setStyle(popover, 'top', `${top}px`);
    this.renderer.setStyle(popover, 'left', `${left}px`);
  }
}