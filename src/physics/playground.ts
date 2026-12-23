import * as THREE from 'three';
import { AudioParams, PhysicsParams } from '../types/recipe';

export interface PhysicsCallbacks {
  onImpact: (velocityMs: number, massKg: number, audio: AudioParams) => void;
  onAssetSpecialImpulse?: (type: 'drop_impact' | 'poke' | 'wind', point: THREE.Vector3, force: THREE.Vector3) => void;
}

/**
 * Live Physics Playground for Drop Test (1.8m drop + rigid bounce/tumble/settle),
 * Raycast Poke impulses, and Wind Blast turbulence.
 * Moves a dedicated physicsPivot wrapper so assetRoot stays pure at local (0,0,0) for export.
 */
export class PhysicsPlayground {
  private position = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private angularVel = new THREE.Vector3();
  private euler = new THREE.Euler();
  private active = false;
  private windGustTime = 0;
  private windForce = new THREE.Vector3();
  private impactCooldown = 0;

  public get isSimulating(): boolean {
    return this.active || this.windGustTime > 0;
  }

  public get currentWind(): THREE.Vector3 {
    return this.windForce;
  }

  public reset(pivot: THREE.Object3D): void {
    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.angularVel.set(0, 0, 0);
    this.euler.set(0, 0, 0);
    this.active = false;
    this.windGustTime = 0;
    this.windForce.set(0, 0, 0);
    pivot.position.set(0, 0, 0);
    pivot.rotation.set(0, 0, 0);
  }

  public triggerDropTest(pivot: THREE.Object3D): void {
    this.position.set(0, 1.8, 0);
    this.velocity.set(0, -0.35, 0);
    this.angularVel.set(1.35, 0.75, -1.1);
    this.euler.set(0.18, 0.22, -0.14);
    this.active = true;
    this.impactCooldown = 0;
    pivot.position.copy(this.position);
    pivot.rotation.copy(this.euler);
  }

  public triggerPoke(
    hitPoint: THREE.Vector3,
    hitNormal: THREE.Vector3,
    physics: PhysicsParams,
    audio: AudioParams,
    callbacks: PhysicsCallbacks,
  ): void {
    const invMass = 1 / Math.max(1.2, Math.sqrt(physics.massKg));
    const impulseDir = hitNormal.clone().negate().normalize();
    const strength = 2.6 * invMass;

    this.velocity.addScaledVector(impulseDir, strength);
    this.velocity.y = Math.max(this.velocity.y, 1.15 * invMass);

    // Torque from off-center hit
    const torque = new THREE.Vector3().crossVectors(hitPoint, impulseDir).multiplyScalar(3.4 * invMass);
    this.angularVel.add(torque);
    this.active = true;

    callbacks.onImpact(2.4 + strength, physics.massKg, audio);
    callbacks.onAssetSpecialImpulse?.('poke', hitPoint, impulseDir.multiplyScalar(strength * 2.5));
  }

  public triggerWindBlast(strength = 3.2): void {
    this.windGustTime = 3.4;
    this.windForce.set(strength, 0.35, strength * 0.28);
  }

  public step(
    dt: number,
    pivot: THREE.Object3D,
    physics: PhysicsParams,
    audio: AudioParams,
    callbacks: PhysicsCallbacks,
  ): boolean {
    const clampedDt = Math.min(dt, 0.04);
    this.impactCooldown = Math.max(0, this.impactCooldown - clampedDt);

    if (this.windGustTime > 0) {
      this.windGustTime = Math.max(0, this.windGustTime - clampedDt);
      const env = Math.sin((this.windGustTime / 3.4) * Math.PI);
      const turb = 0.75 + 0.35 * Math.sin(performance.now() * 0.011);
      this.windForce.set(3.2 * env * turb, 0.25 * env, 0.9 * env * Math.cos(performance.now() * 0.008));
      callbacks.onAssetSpecialImpulse?.('wind', new THREE.Vector3(0, 0.5, 0), this.windForce);
    } else {
      this.windForce.set(physics.windStrength * 0.65, 0, physics.windStrength * 0.15);
    }

    if (!this.active) return this.windGustTime > 0;

    // Gravity + air drag
    this.velocity.y -= 9.81 * clampedDt;
    const drag = Math.exp(-physics.damping * 0.8 * clampedDt);
    this.velocity.multiplyScalar(drag);
    this.angularVel.multiplyScalar(Math.exp(-physics.damping * 2.2 * clampedDt));

    this.position.addScaledVector(this.velocity, clampedDt);
    this.euler.x += this.angularVel.x * clampedDt;
    this.euler.y += this.angularVel.y * clampedDt;
    this.euler.z += this.angularVel.z * clampedDt;

    // Floor collision at y = 0
    if (this.position.y <= 0) {
      const impactSpeed = Math.abs(this.velocity.y);
      this.position.y = 0;

      if (impactSpeed > 0.35 && this.impactCooldown <= 0) {
        callbacks.onImpact(impactSpeed, physics.massKg, audio);
        callbacks.onAssetSpecialImpulse?.(
          'drop_impact',
          new THREE.Vector3(this.position.x, 0.1, this.position.z),
          new THREE.Vector3(0, impactSpeed, 0),
        );
        this.impactCooldown = 0.09;
      }

      if (impactSpeed > 0.25) {
        this.velocity.y = impactSpeed * THREE.MathUtils.clamp(physics.restitution, 0.05, 0.82);
        const fric = 1 - THREE.MathUtils.clamp(physics.friction * 0.45, 0.05, 0.75);
        this.velocity.x *= fric;
        this.velocity.z *= fric;
        this.angularVel.multiplyScalar(0.55);
      } else {
        this.velocity.y = 0;
        this.velocity.x *= 0.82;
        this.velocity.z *= 0.82;
      }

      // Self-right gently onto base pad once on floor so asset returns to clean studio pose
      const righting = 1 - Math.exp(-9.5 * clampedDt);
      this.euler.x = THREE.MathUtils.lerp(this.euler.x, 0, righting);
      this.euler.z = THREE.MathUtils.lerp(this.euler.z, 0, righting);
      this.position.x = THREE.MathUtils.lerp(this.position.x, 0, 1 - Math.exp(-2.8 * clampedDt));
      this.position.z = THREE.MathUtils.lerp(this.position.z, 0, 1 - Math.exp(-2.8 * clampedDt));
      this.angularVel.multiplyScalar(0.84);
    }

    pivot.position.copy(this.position);
    pivot.rotation.copy(this.euler);

    const settled =
      this.position.y < 0.001 &&
      this.velocity.lengthSq() < 0.0008 &&
      this.angularVel.lengthSq() < 0.002 &&
      Math.abs(this.euler.x) < 0.008 &&
      Math.abs(this.euler.z) < 0.008 &&
      Math.hypot(this.position.x, this.position.z) < 0.01;

    if (settled) {
      this.position.set(0, 0, 0);
      this.euler.set(0, this.euler.y, 0);
      pivot.position.copy(this.position);
      pivot.rotation.copy(this.euler);
      this.active = false;
      return false;
    }

    return true;
  }
}
