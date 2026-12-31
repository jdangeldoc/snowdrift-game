import type { SpriteBank } from '../sprites';

export type BonusId =
  | 'bobsled'
  | 'finale'
  | 'cave'
  | 'avalanche'
  | 'train'
  | 'siege'
  | 'icebreaker';

export interface BonusInput {
  /** Normalized -1..1 horizontal pointer position from screen center */
  steerX: number;
  /** Normalized -1..1 vertical pointer position from screen center */
  steerY: number;
  /** Raw canvas pointer coords (for wiping wing snow / clicking interactions) */
  pointerX: number;
  pointerY: number;
  pointerSpeed: number;
  pointerDown: boolean;
  leftKey: boolean;
  rightKey: boolean;
  upKey: boolean;
  downKey: boolean;
  actionKey: boolean;
}

export interface BonusHudInfo {
  title: string;
  phaseLabel: string;
  progressPct: number;
  score: number;
  speedLabel: string;
  hint: string;
  finished: boolean;
  failed?: boolean;
  finishTitle?: string;
  finishSubtitle?: string;
  nextActionLabel?: string;
}

export interface BonusAudioEvents {
  windLevel: number; // 0..1
  scrapeLevel: number; // 0..1 (ice/ski carve)
  engineLevel: number; // 0..1 (prop plane hum)
  chime?: boolean;
  thud?: boolean;
  whoosh?: boolean;
  fireCrackle?: number; // 0..1
}

export interface BonusGame {
  readonly id: BonusId;
  reset(): void;
  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents;
  render(ctx: CanvasRenderingContext2D, width: number, height: number, sprites: SpriteBank): void;
  onActionClick(x: number, y: number, width: number, height: number): void;
  getHudInfo(): BonusHudInfo;
}

/** 3D depth-projected snowfall that smoothly morphs between rushing forward at high speed and gentle falling snow! */
export class Snow3DField {
  private flakes: Array<{
    x: number; // -1.4..1.4
    y: number; // -1.2..1.2
    z: number; // 0.08..1.0
    size: number;
    wobble: number;
  }> = [];

  constructor(count = 260) {
    for (let i = 0; i < count; i++) {
      this.flakes.push({
        x: (Math.random() - 0.5) * 2.8,
        y: (Math.random() - 0.5) * 2.4,
        z: 0.08 + Math.random() * 0.92,
        size: 1.3 + Math.random() * 2.3,
        wobble: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * @param forwardSpeed 0 = gentle downward snow, 1.0..2.2 = high-speed rushing directly at camera!
   * @param lateralWind horizontal drift
   * @param fallSpeed vertical snow falling rate
   */
  update(dt: number, forwardSpeed: number, lateralWind: number, fallSpeed = 0.28): void {
    for (const f of this.flakes) {
      f.wobble += dt * 2.5;
      f.z -= forwardSpeed * dt * 0.85;
      f.y += fallSpeed * dt;
      f.x += (lateralWind + Math.sin(f.wobble) * 0.06) * dt;

      if (f.z <= 0.06) {
        f.z = 0.95 + Math.random() * 0.08;
        f.x = (Math.random() - 0.5) * 2.6;
        f.y = (Math.random() - 0.5) * 2.0 - 0.2;
      }
      if (f.y > 1.25) {
        f.y = -1.2;
        f.x = (Math.random() - 0.5) * 2.6;
      }
      if (f.x < -1.6) f.x = 1.55;
      if (f.x > 1.6) f.x = -1.55;
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    streakFactor = 0,
    warmTint = 0
  ): void {
    ctx.save();
    const cx = w * 0.5;
    for (const f of this.flakes) {
      const invZ = 1 / Math.max(0.08, f.z);
      const sx = cx + f.x * w * 0.42 * invZ;
      const sy = horizonY + f.y * h * 0.42 * invZ;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      const r = Math.min(7.5, f.size * (0.45 + invZ * 0.36));
      const alpha = Math.min(0.92, (1.05 - f.z) * 0.95);
      const color =
        warmTint > 0.1
          ? `rgba(255, ${Math.round(248 - warmTint * 16)}, ${Math.round(245 - warmTint * 36)}, ${alpha})`
          : `rgba(241, 247, 255, ${alpha})`;

      if (streakFactor > 0.15 && f.z < 0.7) {
        const prevInvZ = 1 / (f.z + 0.055 * streakFactor);
        const px = cx + f.x * w * 0.42 * prevInvZ;
        const py = horizonY + f.y * h * 0.42 * prevInvZ;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, r * 0.72);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
