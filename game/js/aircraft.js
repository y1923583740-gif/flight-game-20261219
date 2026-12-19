// aircraft.js — flight model for the courier plane "Moth".
// Arcade-true: throttle sets target speed, pitch trades speed for climb,
// bank turns the heading, stall drops the nose, ground contact is judged
// as a landing or a crash by sink rate, bank and alignment with the strip.

class Aircraft {
  constructor() { this.reset(); }
  reset() {
    this.x = 0; this.z = 3400; this.alt = 10;      // parked at the south threshold
    this.heading = 0;                              // 0 = north (-z), clockwise
    this.pitch = 0; this.bank = 0;
    this.speed = 0;                                // m/s
    this.throttle = 0;                             // 0..1
    this.vs = 0;                                   // vertical speed m/s
    this.fuel = 100; this.hull = 100;
    this.onGround = true; this.crashed = false; this.stalled = false;
    this.propAngle = 0; this.gearDown = true;
  }
  get knots() { return this.speed * 1.944; }
  get feet() { return this.alt * 3.281; }
  get headingDeg() { return ((this.heading * 180 / Math.PI) % 360 + 360) % 360; }

  // input: {pitch:-1..1, bank:-1..1, throttleDelta, boost}
  step(dt, input) {
    if (this.crashed) return;
    this.throttle = clamp(this.throttle + input.throttleDelta * dt * 0.55, 0, 1);
    const burn = (0.22 + this.throttle * 1.15 + (input.boost ? 1.6 : 0)) * dt;
    this.fuel = Math.max(0, this.fuel - burn * 0.55);
    const power = this.fuel > 0 ? this.throttle : 0;

    // Pitch and bank answer faster with airspeed, mushy when slow.
    const authority = clamp(this.speed / 42, 0.25, 1.15);
    this.pitch += (input.pitch * 0.42 * authority - this.pitch) * Math.min(1, dt * 3.2);
    this.bank += (input.bank * 1.05 * authority - this.bank) * Math.min(1, dt * 2.6);

    const targetSpeed = 14 + power * 62 + (input.boost && this.fuel > 0 ? 16 : 0) - Math.sin(this.pitch) * 26;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (this.onGround ? 0.55 : 0.34));
    this.speed = Math.max(0, this.speed);

    this.stalled = !this.onGround && this.speed < 24 && this.pitch > 0.05;
    if (this.stalled) this.pitch -= dt * 0.9; // nose drops

    // Turn rate from bank; lift from speed and pitch.
    if (!this.onGround) this.heading += Math.sin(this.bank) * dt * (26 / Math.max(24, this.speed)) * 1.9;
    else this.heading += input.bank * dt * clamp(this.speed / 18, 0, 1) * 0.5;

    const lift = this.speed > 27 ? Math.sin(this.pitch) * this.speed * 0.92 : -Math.max(0, 27 - this.speed) * 0.35;
    this.vs = this.onGround ? 0 : lift - 2.2;
    if (this.onGround && this.speed > 30 && this.pitch > 0.06) { this.onGround = false; this.vs = 3; }

    this.x += Math.sin(this.heading) * this.speed * Math.cos(this.pitch) * dt;
    this.z += -Math.cos(this.heading) * this.speed * Math.cos(this.pitch) * dt;
    this.alt += this.vs * dt;
    this.propAngle += dt * (4 + power * 55);

    const ground = Math.max(Terrain.heightAt(this.x, this.z), 0);
    if (!this.onGround && this.alt <= ground + 2) this.touchDown(ground);
    if (this.onGround) this.alt = ground + 2;
  }

  touchDown(ground) {
    const r = Terrain.RUNWAY;
    const onStrip = Math.abs(this.x - r.x) < r.wid && Math.abs(this.z - r.z) < r.len / 2;
    const gentle = this.vs > -6.5 && Math.abs(this.bank) < 0.42;
    this.alt = ground + 2;
    if (Terrain.isWater(this.x, this.z)) {
      this.hull -= 55; this.crashed = this.hull <= 0 || this.vs < -11;
      this.onGround = !this.crashed; this.speed *= 0.3;
      this.lastLanding = this.crashed ? "Ditched hard in the bay" : "Ditched in the bay — hull battered";
    } else if (gentle && (onStrip || this.speed < 38)) {
      this.onGround = true;
      const quality = onStrip ? (this.vs > -2.5 ? "Butter landing on the strip" : "Firm landing on the strip")
                              : "Rough-field landing";
      if (!onStrip) this.hull -= 9;
      this.lastLanding = quality;
    } else {
      this.hull -= 38 + Math.max(0, -this.vs - 6) * 6;
      this.crashed = this.hull <= 0;
      this.onGround = !this.crashed; this.speed *= 0.25;
      this.lastLanding = this.crashed ? "Crashed — the Moth is done" : "Hard arrival — airframe bent";
    }
    this.pitch = 0; this.bank *= 0.3;
    if (this.onGround && this.speed < 4) this.throttle = Math.min(this.throttle, 0.15);
  }
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
