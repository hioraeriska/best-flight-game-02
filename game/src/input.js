// Keyboard + mouse flight controls. Mouse drag steers like a stick; wheel is throttle.
export class FlightInput {
  constructor(canvas, callbacks) {
    this.keys = new Set();
    this.mouseRoll = 0;
    this.mousePitch = 0;
    this.dragging = false;
    this.callbacks = callbacks;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) callbacks.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.startX = e.clientX; this.startY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      callbacks.onPointer(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.mouseRoll = clamp((e.clientX - this.startX) / 170, -1, 1);
      this.mousePitch = clamp((this.startY - e.clientY) / 150, -1, 1);
    });
    const release = () => { this.dragging = false; this.mouseRoll = 0; this.mousePitch = 0; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      callbacks.onWheel(e.deltaY < 0 ? 0.07 : -0.07);
    }, { passive: false });
  }

  read() {
    const k = this.keys;
    const roll = (k.has('KeyA') || k.has('ArrowLeft') ? -1 : 0)
      + (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) + this.mouseRoll;
    const pitch = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0)
      + (k.has('KeyS') || k.has('ArrowDown') ? -1 : 0) + this.mousePitch;
    return {
      roll: clamp(roll, -1, 1),
      pitch: clamp(pitch, -1, 1),
      throttleUp: k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyR'),
      throttleDown: k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyF'),
      brake: k.has('Space'),
    };
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
