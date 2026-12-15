/** One cursor in the tour: boxes content inside each listed `data-section`. */
export interface TourStep {
  id: string;
  role: string;
  action: string;
  status: string;
  /** `data-section` names this step appears in. */
  sections: string[];
  /** Optional CSS selector (scoped to the section) to box instead of auto-picked blocks. */
  target?: string;
}

export interface BuildTourOptions {
  steps: TourStep[];
  /** Role name → hex colour (`#rgb`, `#rrggbb`, ...). Invalid values fall back to grey. */
  roles: Record<string, string>;
  /** How long one cursor works on one box (ms). Default 4200. */
  stepDuration?: number;
  /** Delay between cursors starting in the same chapter (ms). Default 260. */
  stagger?: number;
  /** Wait after scrolling before cursors start (ms). Default 700. */
  scrollPause?: number;
  /** Play only once per browser (localStorage "buildTourSeen"). Default false. */
  onlyFirstVisit?: boolean;
  /** Called once when a started tour ends or is skipped. */
  onEnd?: () => void;
  /** If set, the control bar shows a "Build trace" link to this href. */
  traceHref?: string;
  /** If set, small muted text at the end of the control bar. */
  note?: string;
}

export declare class BuildTour {
  constructor(options: BuildTourOptions);
  /** Playback speed multiplier (1 or 2, toggled from the bar). */
  speed: number;
  /** Starts the tour (no-op if already started/ended, reduced motion, or already seen). */
  start(): void;
  /** Stops the tour and reveals all content. Idempotent; safe before start(). */
  skip(): void;
  static contentBlocks(sectionEl: Element): Element[];
  static groupRect(els: Element[]): { left: number; top: number; width: number; height: number };
  static tightRect(el: Element): DOMRect;
}
