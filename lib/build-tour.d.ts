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

/** A chapter (one `data-section`) started, or all of its cursors finished. */
export interface TourChapterEvent {
  name: string;
  index: number;
  total: number;
  phase: "start" | "done";
  /** Set on 'done' events fired by skip() for chapters that had not finished. */
  skipped?: boolean;
}

export type TourFinishReason = "complete" | "skip";

export interface BuildTourOptions {
  steps: TourStep[];
  /** Role name → hex colour (`#rgb`, `#rrggbb`, ...). Invalid values fall back to grey. */
  roles: Record<string, string>;
  /** How long one cursor works on one box (ms). Default 2000. */
  stepDuration?: number;
  /** Delay between cursors starting in the same chapter (ms). Default 100. */
  stagger?: number;
  /** Wait after a chapter's scroll starts before its cursors start (ms). Default 250. */
  scrollPause?: number;
  /** Next chapter starts when the last cursor is this fraction done (0..1). Default 0.5. */
  chapterOverlap?: number;
  /** Duration of the scroll tween between chapters (ms, scaled by playback speed). Default 350. */
  scrollDuration?: number;
  /** Play only once per browser (localStorage "buildTourSeen"). Default false. */
  onlyFirstVisit?: boolean;
  /** Show a floating "Replay animation" button after a run ends. Default true. */
  replayButton?: boolean;
  /** Called once per run when a started tour ends or is skipped. */
  onEnd?: () => void;
  /** Called at the start of every run (incl. replay) with the chapter names, in order. */
  onStart?: (chapters: string[]) => void;
  /**
   * 'start' when a chapter begins; 'done' once every cursor of that chapter has finished.
   * On skip, 'done' fires synchronously (in order) for all unfinished chapters before onFinish.
   */
  onChapter?: (e: TourChapterEvent) => void;
  /** Called after a run ends: 'complete' on its natural end, 'skip' otherwise. Not fired by destroy(). */
  onFinish?: (reason: TourFinishReason) => void;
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
  /**
   * Stops a running tour and reveals all content (then shows the replay button).
   * If the tour already ended, removes the replay button. Idempotent; safe before start().
   */
  skip(): void;
  /** Plays the tour again from the top, ignoring onlyFirstVisit. No-op while running or after destroy(). */
  replay(): void;
  /** Stops the tour for good and removes everything, including the replay button. */
  destroy(): void;
  static contentBlocks(sectionEl: Element): Element[];
  static groupRect(els: Element[]): { left: number; top: number; width: number; height: number };
  static tightRect(el: Element): DOMRect;
}
