// Parts of a car hanging loose: each a real hinge with its angle and speed, pushed by the air (by the square of the
// speed, the way that part faces it), by braking, pulling away, bends and bumps, held by its weight and by the friction
// of a bent hinge, stopped with a bang at its stops and torn off by a blow too many. Only for cars near enough to be drawn
// in full that have something loose; nothing is allocated once a hinge exists. Fixed steps: the same at any frame rate.
const STEP = 1 / 120, G = 9.81;

// r: hinge to middle of the panel (m); min, max: how far it closes (bent: not quite) and opens (rad; the sliding door 0-1);
// air: the push of the air; wake: the pull of the eddies behind it; grip: friction (rad/s²); tear: speed (rad/s) into a stop
// that breaks the hinge
const KIND = {
  door:     { r: .55, min: .06, max: 1.2,  air: .060, wake: .0045, rough: .008, damp: 1.2, grip: .35, bounce: .35, tear: 11 },
  rear:     { r: .42, min: .04, max: 1.6,  air: .010, wake: .0120, rough: .030, damp: .9,  grip: .7, bounce: .4,  tear: 12 },
  hood:     { r: .62, min: .12, max: 1.25, air: .045, wake: .0020, rough: .014, damp: .8,  grip: .5, bounce: .3,  tear: 13 },
  boot:     { r: .40, min: .15, max: 1.35, air: .012, wake: .0100, rough: .022, damp: 1.0, grip: .7, bounce: .3,  tear: 13 },
  tailgate: { r: .60, min: .12, max: 1.4,  air: .014, wake: .0090, rough: .020, damp: 1.1, grip: .7, bounce: .3,  tear: 13 },
  slide:    { r: .80, min: 0,   max: 1,    air: 0,    wake: .0004, rough: .002, damp: 1.6, grip: 1.6, bounce: .25, tear: 9 },
};
export const HINGE = { doorL: ['door', -1], doorR: ['door', 1], doorRL: ['door', -1], doorRR: ['door', 1], rearL: ['rear', -1], rearR: ['rear', 1], hood: ['hood', 0], boot: ['boot', 0], tailgate: ['tailgate', 0], slide: ['slide', 1] };

export function hinge(name, seed = 1) {
  const [kind, side] = HINGE[name], K = KIND[kind];
  return { kind, side, K, a: kind === 'door' ? .25 : kind === 'slide' ? .5 : K.min, w: 0, n: 0, seed: seed % 2147483646 || 1, left: 0 };
}

// car: u forward and lat sideways speed (m/s, lat + to the right), ax forward and ay rightward acceleration, az vertical.
// Returns 0, or how hard it banged into a stop (rad/s), or -1: torn off.
export function swingHinge(H, car, dt) {
  const K = H.K, u = car.u, lat = car.lat, v2 = u * u, V = Math.hypot(u, lat), s = H.side, lever = H.kind === 'slide' ? 1 / K.r : .75 / K.r;
  let bang = 0;
  for (H.left += Math.min(dt, .1); H.left >= STEP - 1e-9; H.left -= STEP) {
    H.seed = (H.seed * 16807) % 2147483647; H.n += -H.n * 9 * STEP + (H.seed / 2147483647 - .5) * 1.47;      // eddies: unit noise with no period
    const a = H.a, c = Math.cos(a), sn = Math.sin(a); let T = 0;
    if (H.kind === 'door') {      // hinged in front: the air of going forward shuts it, backing opens it; braking throws it forward
      const vn = -u * sn - s * lat * c;
      T = lever * (-car.ax * sn - s * car.ay * c) + K.air * V * vn + K.wake * v2 * Math.max(0, 1 - a / .55);
    } else if (H.kind === 'rear') {      // hinged at the corners: the wake sucks them open, pulling away swings them out
      T = lever * (car.ax * c - s * car.ay * sn) + K.wake * u * Math.abs(u) * (1 - .5 * a / K.max);
    } else if (H.kind === 'hood') {      // hinged by the windscreen: the air gets under it and holds it up against the glass
      T = lever * (-(G + car.az) * c + car.ax * sn) + K.air * u * Math.abs(u) * (sn + .35);
    } else if (H.kind === 'slide') {      // on its rails: braking shuts it, pulling away opens it
      T = lever * car.ax;
    } else {      // boot and tailgate, hinged above: their weight and the air over the roof hold them down, the eddies lift them
      T = lever * (-(G * .3 + car.az) * c - car.ax * sn)      /* (gas struts carry most of the weight) */ - K.air * v2 * sn + K.wake * v2 * c;
    }
    T += K.rough * V * Math.min(V, 15) * H.n - K.damp * H.w;      // the gusts grow less than the steady push
    // the bent hinge holds: still until pushed harder than its friction
    if (Math.abs(H.w) < .02 && Math.abs(T) < K.grip) H.w = 0;
    else { H.w += (T - Math.sign(H.w || T) * K.grip) * STEP; H.a += H.w * STEP; }
    if (H.a < K.min || H.a > K.max) {
      const hit = Math.abs(H.w); H.a = H.a < K.min ? K.min : K.max;
      if (hit > K.tear) return -1;
      if (hit > bang) bang = hit;
      H.w = hit > .5 ? -H.w * K.bounce : 0;
    }
  }
  return bang;
}
