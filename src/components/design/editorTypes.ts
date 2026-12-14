import type { Design, DesignNode, Guide, PathPoint } from '../../lib/design/model';
import type { Measure } from '../../lib/design/render';
import type { BrandProfile } from '../../lib/brand/brandProfile';

export type Tool = 'select' | 'pencil' | 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'pen' | 'text' | 'hand';
export interface View { zoom: number; x: number; y: number }
export interface EditorApi {
  design: Design;
  commit: (next: Design | ((d: Design) => Design)) => void;
  begin: () => void;
  end: () => void;
  /** The design as it was when the current drag began (the current design otherwise). */
  gestureStart: () => Design;
  selection: string[];
  select: (ids: string[]) => void;
  activeArtboardId: string;
  setActiveArtboard: (id: string) => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  measure: Measure;
  brand: BrandProfile | null;
  /** Adds nodes to an artboard (the active one by default) and selects them. */
  addToArtboard: (nodes: DesignNode[], artboardId?: string) => void;
  status: (s: string) => void;
}
export interface PenState { artboardId: string; points: PathPoint[] }
export type { Guide };
