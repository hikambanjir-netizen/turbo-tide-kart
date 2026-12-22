// Keyboard + mouse input. Keys are tracked as a set; one-shot actions
// (item, pause, restart, mute) are queued so a tap is never lost between
// frames. Mouse clicks are reported in canvas coordinates for the menus,
// and holding the mouse button also uses the held item.
export const keys = new Set();
const pressedQueue = [];
let clickHandler = null;
let mouseDown = false;

export function initInput(canvas, viewW, viewH) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressedQueue.push(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    mouseDown = true;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * viewW;
    const y = (e.clientY - rect.top) / rect.height * viewH;
    if (clickHandler) clickHandler(x, y);
  });
  window.addEventListener('mouseup', () => { mouseDown = false; });
}
export const onClick = (fn) => { clickHandler = fn; };
export const isMouseDown = () => mouseDown;
export function consumePressed() { return pressedQueue.splice(0, pressedQueue.length); }

export const steerInput = () =>
  (keys.has('arrowleft') || keys.has('a') ? -1 : 0) + (keys.has('arrowright') || keys.has('d') ? 1 : 0);
export const throttleInput = () => keys.has('arrowup') || keys.has('w');
export const brakeInput = () => keys.has('arrowdown') || keys.has('s');
export const driftInput = () => keys.has('shift');
