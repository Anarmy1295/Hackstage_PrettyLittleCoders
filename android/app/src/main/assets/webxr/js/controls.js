// [Owner: Alex] Turns drag and gyroscope input into a camera orientation.
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const SCREEN_AXIS = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);
// At 0/0/0 the phone lies flat, and the view looks out of its back: rotate -90° around X
const BACK_CAMERA = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);

export class LookControls {
  constructor(element, camera, { sensitivity = 1, onTap = () => {} } = {}) {
    this.camera = camera;
    this.sensitivity = sensitivity;
    this.yaw = 0;   // radians, positive = left (three.js sign); in gyro mode it is an offset
    this.pitch = 0;
    this.gyro = false;
    this.device = null;
    this.needsRecenter = true;
    this.#listenToPointer(element, onTap);
    addEventListener('deviceorientation', (e) => {
      // Laptops send one event with null angles. Android leaves out beta when the phone is exactly
      // vertical: keep the last complete reading instead of treating the gap as 0°.
      if (e.alpha !== null && e.beta !== null && e.gamma !== null) this.device = e;
    });
  }

  get hasGyroscope() { return this.device !== null; }

  /** iOS only; Android needs no prompt. Call it from a tap. */
  static async requestPermission() {
    const request = window.DeviceOrientationEvent?.requestPermission;
    if (request) await request.call(DeviceOrientationEvent).catch(() => {});
  }

  setGyro(enabled) {
    this.gyro = enabled;
    this.recenter();
  }

  /** Whatever direction the user faces now becomes yaw 0 (the stage). */
  recenter() {
    this.yaw = 0;
    this.pitch = 0;
    this.needsRecenter = true;
  }

  update() {
    if (!this.gyro || !this.device) {
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      return;
    }
    const alpha = MathUtils.degToRad(this.device.alpha);
    const beta = MathUtils.degToRad(this.device.beta);
    const gamma = MathUtils.degToRad(this.device.gamma);
    const screenAngle = MathUtils.degToRad(screen.orientation?.angle ?? 0);
    const q = new Quaternion()
      .setFromEuler(new Euler(beta, alpha, -gamma, 'YXZ'))
      .multiply(BACK_CAMERA)
      .multiply(new Quaternion().setFromAxisAngle(SCREEN_AXIS, -screenAngle));

    const heading = new Euler().setFromQuaternion(q, 'YXZ').y;
    if (this.needsRecenter) {
      this.needsRecenter = false;
      this.lastHeading = heading;
      this.turned = 0;
    }
    // Accumulate the turn, so the sensitivity also works across the ±180° seam
    this.turned += MathUtils.euclideanModulo(heading - this.lastHeading + Math.PI, 2 * Math.PI) - Math.PI;
    this.lastHeading = heading;
    const target = this.turned * this.sensitivity + this.yaw;
    this.camera.quaternion.setFromAxisAngle(UP, target - heading).multiply(q);
  }

  #listenToPointer(element, onTap) {
    let last = null;
    let travelled = 0;
    element.addEventListener('pointerdown', (e) => {
      last = { x: e.clientX, y: e.clientY };
      travelled = 0;
      element.setPointerCapture(e.pointerId);
    });
    element.addEventListener('pointermove', (e) => {
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      travelled += Math.abs(dx) + Math.abs(dy);
      // The scene follows the finger at any zoom level
      const perPixel = MathUtils.degToRad(this.camera.fov) / element.clientHeight;
      this.yaw += dx * perPixel;
      if (!this.gyro) this.pitch = MathUtils.clamp(this.pitch + dy * perPixel, -1.5, 1.5);
    });
    element.addEventListener('pointerup', () => {
      if (last && travelled < 8) onTap();
      last = null;
    });
    element.addEventListener('pointercancel', () => { last = null; });
  }
}
