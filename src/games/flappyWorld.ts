// Flappy Bird's rules, with no drawing. Ported from the owner's flappyAI (game.py): same gravity,
// flap, speed and spacing, per 1/60s step. Kinder than the original: the first gaps are taller,
// neighbouring gaps are never too far apart, the ceiling doesn't kill, and the bird is round.

export const WORLD = {
  height: 512, // floor level
  birdRadius: 12,
  pipeWidth: 54,
  spacing: 180,
  firstPipe: 330, // distance from the bird to the first pipe
  speed: 2,
  gravity: 0.35,
  flap: -6,
  maxFall: 8,
  gapStart: 185,
  gapEnd: 145,
  gapShrink: 4, // per pipe, until gapEnd
  margin: 56, // smallest bit of pipe above and below a gap
  maxShift: 170, // most the gap can move from one pipe to the next
};

const STEPS_PER_SECOND = 60;

/** Small seeded generator, so everybody flies through the same gaps. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One gap to fly through: books below it, a curtain above it. */
export interface Pipe {
  index: number;
  x: number; // left edge, measured from where the bird started
  top: number;
  bottom: number;
}

/** Most gaps anyone could have passed this long after the start. */
export function mostGapsAfter(ms: number) {
  const travelled = (ms / 1000) * STEPS_PER_SECOND * WORLD.speed;
  return Math.max(0, Math.floor((travelled - WORLD.firstPipe - WORLD.pipeWidth) / WORLD.spacing) + 1);
}

export class FlappyWorld {
  y = WORLD.height * 0.45;
  velocity = 0;
  distance = 0;
  score = 0;
  crashed = false;
  landed = false; // crashed and lying on the floor
  readonly pipes: Pipe[] = [];
  private readonly random: () => number;

  constructor(seed: number) {
    this.random = seeded(seed);
  }

  /** Makes sure pipes exist up to this distance from the start. */
  extend(until: number) {
    const w = WORLD;
    while (w.firstPipe + this.pipes.length * w.spacing < until) {
      const index = this.pipes.length;
      const gap = Math.max(w.gapEnd, w.gapStart - index * w.gapShrink);
      const before = this.pipes[index - 1]?.top ?? (w.height - gap) / 2;
      const low = Math.max(w.margin, before - w.maxShift);
      const high = Math.min(w.height - gap - w.margin, before + w.maxShift);
      const top = Math.round(low + this.random() * (high - low));
      this.pipes.push({ index, x: w.firstPipe + index * w.spacing, top, bottom: top + gap });
    }
  }

  flap() {
    if (!this.crashed) this.velocity = WORLD.flap;
  }

  /** One 1/60s step. */
  step() {
    const w = WORLD;
    if (this.landed) return;
    this.velocity = Math.min(this.velocity + w.gravity, this.crashed ? w.maxFall * 1.6 : w.maxFall);
    this.y += this.velocity;
    if (this.y < w.birdRadius) {
      this.y = w.birdRadius;
      this.velocity = Math.max(0, this.velocity);
    }
    if (this.y >= w.height - w.birdRadius) {
      this.y = w.height - w.birdRadius;
      this.crashed = this.landed = true;
    }
    if (this.crashed) return;

    this.distance += w.speed;
    this.extend(this.distance + w.spacing * 2);
    if (this.hits()) {
      this.crashed = true;
      this.velocity = -4; // a little bonk upwards before falling
      return;
    }
    if (this.pipes[this.score].x + w.pipeWidth < this.distance - w.birdRadius) this.score++;
  }

  private hits() {
    const { birdRadius: r, pipeWidth } = WORLD;
    return this.pipes.slice(this.score, this.score + 2).some((p) => {
      const dx = this.distance - Math.max(p.x, Math.min(this.distance, p.x + pipeWidth));
      if (Math.abs(dx) >= r) return false;
      const reach = Math.sqrt(r * r - dx * dx); // a round bird against a straight edge
      return this.y - reach < p.top || this.y + reach > p.bottom;
    });
  }
}
