// T-Rex Runner's rules, with no drawing. Speeds, jump, cacti, gaps and scoring are the numbers from
// Chrome's offline game, per 1/60s step. Left out: birds, ducking, night mode. Kinder than the original:
// the first cactus comes a little sooner, and a jump pressed just before landing still counts.
import { seeded } from "./flappyWorld";

export const RUN = {
  dinoWidth: 44,
  dinoHeight: 47,
  startSpeed: 6,
  acceleration: 0.001, // per step, so about a minute in you're 60% faster
  maxSpeed: 13,
  unitsPerPixel: 0.025, // 9 units a second at first, 14 after a minute
  gravity: 0.6,
  jump: 10, // plus a tenth of the speed
  cutJump: 5, // letting go slows the jump down to this
  minJump: 30, // letting go only works above this height...
  maxJump: 63, // ...and above this one it happens by itself
  jumpEarlySteps: 12, // a press this long before landing (200 ms) is remembered
  firstCactus: 1100, // about 3 seconds in
  gapCoefficient: 0.6,
  minGap: 120,
  maxGapFactor: 1.5,
  maxGroup: 3,
  ahead: 440, // how far in front of the dino everyone can see, whatever their screen
};

const STEPS_PER_SECOND = 60;

type Box = readonly [x: number, y: number, w: number, h: number];

const KINDS = {
  small: { width: 17, height: 35, groupsFrom: 4, boxes: [[0, 7, 5, 27], [4, 0, 6, 34], [10, 4, 7, 14]] as Box[] },
  large: { width: 25, height: 50, groupsFrom: 7, boxes: [[0, 12, 7, 38], [8, 0, 7, 49], [13, 10, 10, 38]] as Box[] },
};
export type CactusKind = keyof typeof KINDS;

/** What counts as the dino, measured from its top left corner. Less than the drawing, so close calls go your way. */
const DINO_BOXES: Box[] = [
  [22, 0, 17, 16], [1, 18, 30, 9], [10, 35, 14, 8], [1, 24, 29, 5], [5, 30, 21, 4], [9, 34, 15, 4],
];

/** One to three cacti standing side by side. */
export interface Cactus {
  index: number;
  kind: CactusKind;
  count: number;
  x: number; // left edge, measured from where the dino's left edge started
  width: number;
  height: number;
}

/** Speed after running this far. Only depends on the distance, so everyone meets the same cacti. */
const speedAt = (distance: number) =>
  Math.min(RUN.maxSpeed, Math.sqrt(RUN.startSpeed ** 2 + 2 * RUN.acceleration * Math.max(0, distance)));

const toUnits = (distance: number) => Math.round(distance * RUN.unitsPerPixel);

/** The score of a run that has lasted this long. Nobody can have more. */
export function unitsAfter(ms: number) {
  const t = Math.max(0, ms / 1000) * STEPS_PER_SECOND;
  const { startSpeed: v, acceleration: a, maxSpeed: top } = RUN;
  const rising = Math.min(t, (top - v) / a);
  return toUnits(v * rising + (a * rising * rising) / 2 + (t - rising) * top);
}

/** A jump button going down (1) or up (0), and after how many steps of the run. */
export type Press = [step: number, down: 0 | 1];

/**
 * Plays a run back from its button presses. The cacti and the physics are the same everywhere, so this
 * is all it takes to watch someone, and for the host to check how far they really got.
 */
export class Playback {
  readonly world: TrexWorld;
  steps = 0;
  private readonly presses: readonly Press[]; // may keep growing
  private next = 0;

  constructor(seed: number, presses: readonly Press[]) {
    this.presses = presses;
    this.world = new TrexWorld(seed);
  }

  advance(to: number, beforeStep?: () => void) {
    while (this.steps < to && !this.world.crashed) {
      for (; this.next < this.presses.length && this.presses[this.next][0] <= this.steps; this.next++) {
        if (this.presses[this.next][1]) this.world.press();
        else this.world.release();
      }
      beforeStep?.();
      this.world.step();
      this.steps++;
    }
  }
}

export class TrexWorld {
  distance = 0;
  speed = RUN.startSpeed;
  height = 0; // of the feet above the ground
  velocity = 0; // upwards
  jumping = false;
  crashed = false;
  jumps = 0; // takeoffs so far, including the ones pressed just before landing
  readonly cacti: Cactus[] = [];
  private nextX = RUN.firstCactus;
  private passed = 0; // cacti already behind the dino
  private wanted = 0; // steps a jump pressed in the air is still remembered
  private readonly random: () => number;

  constructor(seed: number) {
    this.random = seeded(seed);
  }

  get units() {
    return toUnits(this.distance);
  }

  /** Makes sure cacti exist up to this distance from the start. */
  extend(until: number) {
    while (this.nextX < until) {
      const index = this.cacti.length;
      const speed = speedAt(this.nextX - RUN.ahead); // the moment it comes into view
      let kind: CactusKind = this.random() < 0.5 ? "small" : "large";
      if (index > 1 && this.cacti[index - 1].kind === kind && this.cacti[index - 2].kind === kind) {
        kind = kind === "small" ? "large" : "small"; // never three alike in a row
      }
      const k = KINDS[kind];
      let count = 1 + Math.floor(this.random() * RUN.maxGroup);
      if (k.groupsFrom > speed) count = 1;
      const width = k.width * count;
      this.cacti.push({ index, kind, count, x: this.nextX, width, height: k.height });
      const gap = width * speed + RUN.minGap * RUN.gapCoefficient;
      this.nextX += width + Math.round(gap * (1 + this.random() * (RUN.maxGapFactor - 1)));
    }
  }

  press() {
    if (this.jumping) this.wanted = RUN.jumpEarlySteps;
    else this.leap();
  }

  release() {
    this.cutJump();
  }

  private leap() {
    if (this.crashed) return;
    this.jumping = true;
    this.jumps++;
    this.wanted = 0;
    this.velocity = RUN.jump + this.speed / 10;
  }

  private cutJump() {
    if (this.jumping && this.height > RUN.minJump) this.velocity = Math.min(this.velocity, RUN.cutJump);
  }

  /** One 1/60s step. */
  step() {
    if (this.crashed) return;
    if (this.jumping) {
      this.height += Math.round(this.velocity);
      this.velocity -= RUN.gravity;
      if (this.height > RUN.maxJump) this.cutJump();
      if (this.height <= 0 && this.velocity < 0) {
        this.height = 0;
        this.velocity = 0;
        this.jumping = false;
        if (this.wanted > 0) this.leap();
      }
      if (this.wanted > 0) this.wanted--;
    }
    this.distance += this.speed;
    this.speed = Math.min(RUN.maxSpeed, this.speed + RUN.acceleration);
    this.extend(this.distance + 2000); // further than the widest gap, so there is always a next one
    while (this.cacti[this.passed].x + this.cacti[this.passed].width < this.distance) this.passed++;
    if (this.hits(this.cacti[this.passed])) this.crashed = true;
  }

  private hits(cactus: Cactus) {
    const dx = cactus.x - this.distance;
    if (dx > RUN.dinoWidth) return false;
    const dinoTop = this.height + RUN.dinoHeight; // heights above the ground from here on
    const [left, middle, right] = KINDS[cactus.kind].boxes;
    // In a group the middle part stretches, and the right part stays at the end.
    const boxes: Box[] = [
      left,
      [middle[0], middle[1], cactus.width - left[2] - right[2], middle[3]],
      [cactus.width - right[2], right[1], right[2], right[3]],
    ];
    return DINO_BOXES.some(([x, y, w, h]) =>
      boxes.some(([bx, by, bw, bh]) =>
        x < dx + bx + bw && x + w > dx + bx &&
        dinoTop - y > cactus.height - by - bh && dinoTop - y - h < cactus.height - by));
  }
}
