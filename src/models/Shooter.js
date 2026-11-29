// Shooter — a color-coded shooter occupying a column.
// fireDuration is derived from damage per the Director Spec table.
const FIRE_DURATION_BY_DAMAGE = {
  2: 1.5,
  3: 1.7,
  4: 1.9,
  5: 2.0,
  6: 2.2,
  7: 2.3,
  8: 2.5,
};

export class Shooter {
  // A bomb is ONE hit (docs/ONE_HIT_MODEL.md) or, from the car swap (2026-11-29, swap.js), a
  // DOUBLE bomb: two hits; what is left after the front car dies carries into the next car of the
  // lane when it is the same colour (CombatResolver). `damage` is 0 (the rainbow powerball, which
  // deals no damage of its own), 1, or 2 (double). The supercharged Hot Streak shot doubles it at
  // resolve time.
  constructor({ color, damage = 1, column, isColorBomb = false }) {
    this.color = color;
    this.damage = damage;
    this.column = column;
    this.fireDuration = FIRE_DURATION_BY_DAMAGE[damage] ?? 2.0;
    // Rainbow color-bomb powerball: earned via a correct-shot streak, deployed
    // like a normal bomb but clears every car matching the target lane's front
    // car colour. Carries no damage number (badge shows a star instead).
    this.isColorBomb = isColorBomb;
    // Double bomb: drawn as two bombs taped together; no number on it.
    this.isDouble = !isColorBomb && damage === 2;
    // Hot Streak: this bomb carries the supercharge (GameLoop._chargeFrontRow). It stays with
    // the bomb if it is moved to the bench; firing any charged bomb clears it on all of them.
    this.charged = false;
  }
}
