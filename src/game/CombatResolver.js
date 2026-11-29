// CombatResolver — pure combat logic, no side effects beyond mutating the cars.
// Reads only: shooter.color, shooter.damage, car.hp/color/armor
// Writes only: car.hp (via takeDamage), car.armor, lane.cars (via removeFrontCar)
//
// Rule: CombatResolver never touches game state, renderers, or directors.
// Shared by GameLoop and SimulationRunner — there is ONE damage model.
const MISS = Object.freeze({ hit: false, kills: 0, carryOverKills: 0, damageDealt: 0, destroyed: [] });

export class CombatResolver {
  // Attempt to fire `shooter` at the front car of `lane`.
  //
  // Returns { hit, kills, carryOverKills, damageDealt, destroyed, armorBroken? }.
  //   hit            — the shot connected (a hit advances traffic; a miss does not)
  //   kills          — total cars destroyed by this shot
  //   carryOverKills — kills beyond the first (each = one carry-over)
  //   damageDealt    — total HP removed (useful for partial-damage feedback)
  //   destroyed      — array of { color, type } for each destroyed car
  //   armorBroken    — the shot knocked the plates off an armoured car (no damage)
  //
  // opts.power — the Hot Streak supercharged shot: double damage. Its second hit carries over
  //              only to a car of the SAME colour, like any carry-over (owner, 2026-10-18: a hit
  //              landing on a different-colour car read as breaking the colour rule).
  //
  // DOUBLE bomb (shooter.isDouble, damage 2; owner 2026-11-29, with the car swap): TWO balls. The
  // first is a normal bomb on the front car; the second hits the car right BEHIND it, only when that
  // car is the bomb's colour (otherwise the second ball is lost). Lining up two cars of one colour
  // in a lane (swap.js) is what makes a double pay. A supercharge doubles each ball.
  resolve(shooter, lane, opts = {}) {
    const frontCar = lane.frontCar();
    if (!frontCar) return MISS;
    if (shooter.isDouble === true) return this._resolveDouble(shooter, lane, opts);

    // Armour takes the first hit from ANY bomb, and absorbs all of it.
    // (Plated cars carry 2 plates: each hit strips one, `armorLeft` says how many remain.)
    if ((frontCar.armor ?? 0) > 0) {
      frontCar.armor -= 1;
      return { hit: true, armorBroken: true, armorLeft: frontCar.armor, kills: 0, carryOverKills: 0, damageDealt: 0, destroyed: [] };
    }

    // Colour mismatch → no damage.
    if (shooter.color !== frontCar.color) return MISS;

    const power = !!opts.power;

    const res = this._applyDamage(shooter.damage * (power ? 2 : 1), shooter.color, lane);
    res.hit = true;
    return res;
  }

  // ── Private ────────────────────────────────────────────────────────────────

  _resolveDouble(shooter, lane, opts) {
    const cars   = lane.cars ?? [];
    const behind = cars[1] ?? null;                      // the second ball's car, chosen before the first lands
    const single = { color: shooter.color, damage: 1 };
    const first  = this.resolve(single, lane, opts);     // a mismatch misses here (DragDrop bounces it first)
    if (!first.hit) return first;
    const res = { ...first, destroyed: [...first.destroyed] };
    // The second ball: the car that was behind, or (if the first ball's carry-over already took it)
    // whoever is in front now; only a car of the bomb's colour takes it.
    const target = behind && cars.includes(behind) ? behind : null;
    if (!target || target.color !== shooter.color) return res;
    res.secondHit = target;
    if ((target.armor ?? 0) > 0) { target.armor -= 1; res.secondArmorBroken = true; return res; }
    const dmg = opts.power ? 2 : 1;
    const hp  = target.hp;
    target.takeDamage(dmg);
    target.recentHit = true;
    res.damageDealt += Math.min(dmg, hp);
    if (target.isDead()) {
      cars.splice(cars.indexOf(target), 1);
      res.destroyed.push({ color: target.color, type: target.type, trait: target.trait ?? null });
      if (res.kills > 0) res.carryOverKills++;
      res.kills++;
    }
    return res;
  }

  // Cascade damage through the front cars of the lane.
  // Colour is re-checked on every car after the first: overflow that reaches a
  // mismatched car stops dead. Armour always stops the cascade.
  _applyDamage(damage, shooterColor, lane) {
    let remaining      = damage;
    let kills          = 0;
    let carryOverKills = 0;
    let damageDealt    = 0;
    const destroyed    = [];

    while (remaining > 0 && lane.frontCar()) {
      const car = lane.frontCar();

      if (kills > 0) {
        if ((car.armor ?? 0) > 0) break;
        if (car.color !== shooterColor) break;
      }

      const hp = car.hp;
      car.takeDamage(remaining);
      damageDealt += Math.min(remaining, hp);

      car.recentHit = true;   // menders skip this turn's repair
      if (car.isDead()) {
        destroyed.push({ color: car.color, type: car.type, trait: car.trait ?? null });
        if (kills > 0) carryOverKills++;
        kills++;
        lane.removeFrontCar();
        remaining = Math.max(0, remaining - hp);
      } else {
        break; // car survived, no overflow
      }
    }

    return { kills, carryOverKills, damageDealt, destroyed };
  }
}
