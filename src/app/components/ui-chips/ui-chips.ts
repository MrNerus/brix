import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-chip',
  styleUrl: './ui-chips.css',
  templateUrl: './ui-chips.html',
})
export class ChipComponent {
  // have default color from :root {}
  // can configure color in hex mode or css variable mode
  // can close or not? should be configured from parent. emit on close.
  // can click or not? should be configured from parent. emit on click.
  // compact or default mode.
  // and input svg icon path (optional). svg size should not be larger than relative multiplication of text.. (like image is 1.2 times bigger than text size standard)
}
