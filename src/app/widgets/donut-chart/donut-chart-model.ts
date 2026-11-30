import { Optional } from "../../shared/types/generic-type";

export interface DonutSegmentInput {
  id: Optional<string>;
  label: string;
  value: number;
  color: string;
}

export interface ComputedArc {
  id: Optional<string>;
  label: string;
  value: number;
  color: string;
  pathData: string; // <-- Replaced dasharray/rotation with a raw SVG path
}