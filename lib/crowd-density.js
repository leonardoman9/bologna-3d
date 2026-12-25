import { schoolHours, nightlifeHours } from './daily-rhythm.js';
// How many people want to be somewhere at a given hour. crowd.json holds six numbers per 50 m cell:
// shopping, food and going out, students, travellers, tourists, parks. Each follows its own daily rhythm.
const DAY = [                                         // [hour, level] pairs; people per category through a mid-May weekday
  [[0, .02], [6, .02], [8, .25], [9.5, .55], [11.5, .9], [13, .7], [15, .65], [17.5, 1], [19, .9], [20, .35], [22, .1]],
  [[0, .45], [1.5, .22], [3, .04], [5, .02], [7.5, .35], [9, .4], [11, .4], [13, .95], [14.5, .55], [16.5, .4], [18.5, .95], [20.5, 1.15], [22.5, .95], [23.5, .6]],
  [[0, .3], [2, .08], [4, .02], [7, .1], [8.8, .9], [10.5, .8], [13, 1], [15, .8], [17.5, .85], [19.5, .7], [22, .75], [23.5, .45]],
  [[0, .08], [4, .02], [5.5, .15], [7.8, 1], [9.3, .7], [12, .55], [14, .55], [16, .6], [17.8, 1], [19.5, .6], [22, .2]],
  [[0, .06], [4, .01], [8, .1], [10, .7], [12, 1], [14, .8], [16.5, 1], [19, .85], [21, .5], [23, .2]],
  [[0, .02], [5.5, .03], [7, .35], [9, .45], [11, .6], [13, .5], [15.5, .7], [18, 1], [19.8, .75], [21, .2], [22.5, .05]] ];
const BASE = [[0, .07], [2, .03], [4, .012], [5.5, .06], [7.8, .8], [9.5, .55], [12.5, .7], [15, .5], [17.8, .85], [19.5, .6], [21.5, .28], [23, .14]];
const curve = (c, h) => { h = ((h % 24) + 24) % 24; let i = c.length - 1; while (c[i][0] > h) i--; const a = c[i], b = c[(i+1) % c.length], w = (b[0] - a[0] + 24) % 24 || 24; return a[1] + (b[1] - a[1]) * (h - a[0]) / w; };
export class Density {
  constructor(d, rhythm = null) { this.rhythm = rhythm; this.cell = d.cell; this.n = d.n; this.m = new Map(); this.d = new Uint8Array(d.d.length / (d.n + 2) * d.n); for (let i = 0, k = 0; i < d.d.length; i += d.n + 2, k += d.n) { this.m.set(d.d[i] * 4096 + d.d[i+1], k); for (let q = 0; q < d.n; q++) this.d[k+q] = d.d[i+2+q]; } this.lv = new Float32Array(d.n); this.setHour(12); }
  setHour(h) { this.hour = h; for (let i = 0; i < this.n; i++) this.lv[i] = curve(DAY[i], h); this.base = curve(BASE, h); }
  at(x, z, old) {                                    // people per walking point; also remembers what draws them here
    const k = this.m.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)); let s = 0; if (k !== undefined) { const d = this.d, l = this.lv; s = d[k]*l[0]*.0026 + d[k+1]*l[1]*.0032 + d[k+2]*l[2]*.0034 + d[k+3]*l[3]*.0024 + d[k+4]*l[4]*.0036 + d[k+5]*l[5]*.0036; }
    const day = this.rhythm?.sample(x, z);
    const extra = day ? (schoolHours(this.hour) ? day.school * .16 : 0) + (nightlifeHours(this.hour) ? day.nightlife * .14 : 0) : 0;
    return (s * 2 + this.base * (old ? .034 : .017)) * (old ? 1.55 : 1) + extra;      // the car-free centre is busier than the car counts alone suggest
  }
  kind(x, z, r) {                                    // draw one reason for being here, r in 0..1; 6 = just lives here
    const k = this.m.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)); const d = this.d, l = this.lv, day = this.rhythm?.sample(x, z); const school = day && schoolHours(this.hour) ? day.school * 45 : 0, night = day && nightlifeHours(this.hour) ? day.nightlife * 45 : 0; let sum = 3 * this.base + school + night; if (k !== undefined) for (let i = 0; i < 6; i++) sum += d[k+i] * l[i]; r *= sum; if ((r -= school) < 0) return 7; if ((r -= night) < 0) return 8; if (k === undefined) return 6; for (let i = 0; i < 6; i++) if ((r -= d[k+i] * l[i]) < 0) return i; return 6;
  }
}
