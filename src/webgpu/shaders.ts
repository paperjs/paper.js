/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */

// Pure WGSL 7-stage tiled analytic-AA compute vector rasterizer for Paper.js:
//   clear -> flatten -> prep_indirect -> alloc_tiles -> tile_segs -> coarse -> fine -> blit

export const MAX_WORK_PER_TILE = 65536

export const WGSL_COMMON = /* wgsl */ `
const TILE_SIZE: u32 = 16u;
const TILE_SIZE_F: f32 = 16.0;
const INVALID: u32 = 0xFFFFFFFFu;
const PI_F: f32 = 3.14159265359;
const DOT_MAX_PX: f32 = 2.0;
const DOT_MAX_AREA: f32 = 1.5;
const DOT_CMD_FLAG: u32 = 0x80000000u;
const MAX_WORK_PER_TILE: u32 = ${MAX_WORK_PER_TILE}u;

// Paint flag bits (must match src/gpu/SceneSync.ts)
const PAINT_EVEN_ODD: u32 = 1u << 0u;
const PAINT_HAS_FILL: u32 = 1u << 1u;
const PAINT_HAS_STROKE: u32 = 1u << 2u;
const PAINT_STROKE_SCALING: u32 = 1u << 3u;
const PAINT_STROKE_FIRST: u32 = 1u << 4u;
const PAINT_FILL_GRAD: u32 = 1u << 9u;
const PAINT_STROKE_GRAD: u32 = 1u << 10u;
const PAINT_IS_CLIP: u32 = 1u << 16u;
const PAINT_FILL_TEX: u32 = 1u << 17u;
const PAINT_STROKE_TEX: u32 = 1u << 18u;
const PAINT_STROKE_CLIP_INVERT: u32 = 1u << 19u;
const PAINT_PUSH_LAYER: u32 = 1u << 20u;
const PAINT_POP_LAYER: u32 = 1u << 21u;
const PAINT_IS_STROKE_CLIP: u32 = 1u << 22u;
const PAINT_FULL_RECT: u32 = 1u << 23u;
const PAINT_AS_DOT: u32 = 1u << 24u;
const PAINT_DASHED: u32 = 1u << 25u;
const PAINT_DASH_CORNERS: u32 = 1u << 26u;
const PAINT_FILL_TINT: u32 = 1u << 27u;

// CubicRef meta bits
const CUBIC_START_CAP: u32 = 1u << 28u;
const CUBIC_END_CAP: u32 = 1u << 29u;
const CUBIC_FILL_ONLY: u32 = 1u << 30u;
const CUBIC_ITEM_MASK: u32 = 0x0FFFFFFFu;

struct Uniforms {
  viewRow0: vec4<f32>,    // [a, c, tx, viewScale]
  viewRow1: vec4<f32>,    // [b, d, ty, pixelRatio]
  invViewRow0: vec4<f32>, // [ia, ic, itx, 0]
  invViewRow1: vec4<f32>, // [ib, id, ity, 0]
  dims: vec4<u32>,        // [width, height, tilesX, tilesY]
  counts: vec4<u32>,      // [numCubics, numInstances, numDraws, numTiles]
  limits: vec4<u32>,      // [maxFlatSegs, maxPathTiles, maxTiledSegs, maxTileCmds]
};

struct Counters {
  flatSegCount: atomic<u32>,
  pathTileCount: atomic<u32>,
  tiledSegCount: atomic<u32>,
  tileCmdCount: atomic<u32>,
};

struct CubicRef {
  seg0: u32,
  seg1: u32,
  nextSeg: u32,
  info: u32,
};

// A shape's curves, placed in an item, see INSTANCE_STRIDE in SceneSync.ts:
struct Instance {
  a: f32,
  c: f32,
  tx: f32,
  b: f32,
  d: f32,
  ty: f32,
  cubicStart: u32,
  cubicCount: u32,
  itemIdx: u32,
};

struct Transform {
  row0: vec4<f32>, // [a, c, tx, 0]
  row1: vec4<f32>, // [b, d, ty, 0]
};

struct Paint {
  fill: vec4<f32>,
  stroke: vec4<f32>,
  strokeWidth: f32,
  miterLimit: f32,
  opacity: f32,
  flags: u32,
  clipItemIdx: u32,
  strokeClipItemIdx: u32,
  fillArea: f32,
  pathLength: f32,
  localBounds: vec4<f32>, // [cx, cy, hx, hy] in local item coords
};

struct DotEval {
  isDot: bool,
  cx: f32,
  cy: f32,
  devFillArea: f32,
  devStrokeArea: f32,
};

fn evalDot(tr: Transform, pt: Paint, u: Uniforms) -> DotEval {
  let ma = u.viewRow0.x * tr.row0.x + u.viewRow0.y * tr.row1.x;
  let mc = u.viewRow0.x * tr.row0.y + u.viewRow0.y * tr.row1.y;
  let mtx = u.viewRow0.x * tr.row0.z + u.viewRow0.y * tr.row1.z + u.viewRow0.z;
  let mb = u.viewRow1.x * tr.row0.x + u.viewRow1.y * tr.row1.x;
  let md = u.viewRow1.x * tr.row0.y + u.viewRow1.y * tr.row1.y;
  let mty = u.viewRow1.x * tr.row0.z + u.viewRow1.y * tr.row1.z + u.viewRow1.z;
  let cx = pt.localBounds.x;
  let cy = pt.localBounds.y;
  let hx = pt.localBounds.z;
  let hy = pt.localBounds.w;
  let devCx = ma * cx + mc * cy + mtx;
  let devCy = mb * cx + md * cy + mty;
  let devHx = abs(ma) * hx + abs(mc) * hy;
  let devHy = abs(mb) * hx + abs(md) * hy;
  let detTotal = abs(ma * md - mc * mb);
  let hasFill = (pt.flags & PAINT_HAS_FILL) != 0u;
  let hasStroke = (pt.flags & PAINT_HAS_STROKE) != 0u && pt.strokeWidth > 0.0;
  let itemScale = sqrt(max(abs(tr.row0.x * tr.row1.y - tr.row0.y * tr.row1.x), 1e-8));
  let strokeScale = select(u.viewRow1.w, u.viewRow0.w * itemScale, (pt.flags & PAINT_STROKE_SCALING) != 0u);
  let halfW = select(0.0, pt.strokeWidth * 0.5 * strokeScale, hasStroke);
  let maxDim = 2.0 * (max(devHx, devHy) + halfW);
  let devFillArea = select(0.0, pt.fillArea * detTotal, hasFill);
  let scale1D = sqrt(detTotal);
  let devStrokeArea = select(0.0, pt.pathLength * scale1D * pt.strokeWidth * strokeScale, hasStroke);
  let totalArea = devFillArea + devStrokeArea;
  let isDot = maxDim <= DOT_MAX_PX && totalArea <= DOT_MAX_AREA;
  return DotEval(isDot, devCx, devCy, devFillArea, devStrokeArea);
}

struct TexInfo {
  uvRect: vec4<f32>,
  matRow0: vec4<f32>,
  matRow1: vec4<f32>,
};

const GRADIENT_RADIAL: u32 = 1u;
const GRADIENT_FREEFORM: u32 = 2u;

struct Gradient {
  origin: vec2<f32>,
  dest: vec2<f32>,
  highlight: vec2<f32>,
  stopStart: u32,
  stopCount: u32,
  kind: u32,
  aspect: f32,
  _pad0: u32,
  _pad1: u32,
};

struct GradStop {
  color: vec4<f32>,
  offset: f32,
  extra0: f32,
  extra1: f32,
  extra2: f32,
};

struct DrawBbox {
  minTx: atomic<i32>,
  minTy: atomic<i32>,
  maxTx: atomic<i32>,
  maxTy: atomic<i32>,
};

struct DrawMeta {
  minTx: i32,
  minTy: i32,
  w: u32,
  h: u32,
  offset: u32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
};

struct FlatSeg {
  p0: vec2<f32>,
  p1: vec2<f32>,
  drawId: u32,
  _pad: u32,
};

// Compact 16-byte tiled segment (1/4096 px precision via pack2x16unorm + signed yEdge)
struct TiledSeg {
  p0Pack: u32,
  p1Pack: u32,
  yEdgeSigned: f32, // 0.0 = none; otherwise dir * (yEdge + 1.0)
  next: u32,
};

struct TileCmd {
  drawId: u32,
  segHead: u32,
  backdrop: i32,
  next: u32,
};
`

export const SHADER_CLEAR = WGSL_COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read_write> counters: Counters;
@group(0) @binding(2) var<storage, read_write> drawBbox: array<DrawBbox>;
@group(0) @binding(3) var<storage, read_write> tileCmdCount: array<atomic<u32>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.y * 16776960u + gid.x;
  if i == 0u {
    atomicStore(&counters.flatSegCount, 0u);
    atomicStore(&counters.pathTileCount, 0u);
    atomicStore(&counters.tiledSegCount, 0u);
    atomicStore(&counters.tileCmdCount, 0u);
  }
  if i < u.counts.z {
    atomicStore(&drawBbox[i].minTx, 1000000);
    atomicStore(&drawBbox[i].minTy, 1000000);
    atomicStore(&drawBbox[i].maxTx, -1000000);
    atomicStore(&drawBbox[i].maxTy, -1000000);
  }
  if i < u.counts.w {
    atomicStore(&tileCmdCount[i], 0u);
  }
}
`

export const SHADER_FLATTEN = WGSL_COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> segs: array<f32>;
@group(0) @binding(2) var<storage, read> cubics: array<CubicRef>;
@group(0) @binding(3) var<storage, read> transforms: array<Transform>;
@group(0) @binding(4) var<storage, read> paints: array<Paint>;
@group(0) @binding(5) var<storage, read_write> counters: Counters;
@group(0) @binding(6) var<storage, read_write> drawBbox: array<DrawBbox>;
@group(0) @binding(7) var<storage, read_write> flatSegs: array<FlatSeg>;
@group(0) @binding(8) var<storage, read> instances: array<Instance>;

fn xform(p: vec2<f32>, t: Transform) -> vec2<f32> {
  let w = vec2<f32>(
    t.row0.x * p.x + t.row0.y * p.y + t.row0.z,
    t.row1.x * p.x + t.row1.y * p.y + t.row1.z
  );
  return vec2<f32>(
    u.viewRow0.x * w.x + u.viewRow0.y * w.y + u.viewRow0.z,
    u.viewRow1.x * w.x + u.viewRow1.y * w.y + u.viewRow1.z
  );
}

fn evalCubic(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
  let mt = 1.0 - t;
  let mt2 = mt * mt;
  let t2 = t * t;
  return p0 * (mt2 * mt) + p1 * (3.0 * mt2 * t) + p2 * (3.0 * mt * t2) + p3 * (t2 * t);
}

fn evalTan(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
  let mt = 1.0 - t;
  var d = 3.0 * mt * mt * (p1 - p0) + 6.0 * mt * t * (p2 - p1) + 3.0 * t * t * (p3 - p2);
  let l = length(d);
  if l > 1e-5 { return d / l; }
  // Zero-handle fallback: second-derivative direction before chord
  let d2 = select(p3 - p1, p2 - p0, t < 0.5);
  let l2 = length(d2);
  if l2 > 1e-5 { return d2 / l2; }
  d = p3 - p0;
  let l3 = length(d);
  return select(vec2<f32>(1.0, 0.0), d / l3, l3 > 1e-5);
}

fn updateBbox(drawId: u32, pmin: vec2<f32>, pmax: vec2<f32>) {
  let minTx = i32(floor(pmin.x / TILE_SIZE_F));
  let minTy = i32(floor(pmin.y / TILE_SIZE_F));
  let maxTx = i32(floor(pmax.x / TILE_SIZE_F));
  let maxTy = i32(floor(pmax.y / TILE_SIZE_F));
  atomicMin(&drawBbox[drawId].minTx, minTx);
  atomicMin(&drawBbox[drawId].minTy, minTy);
  atomicMax(&drawBbox[drawId].maxTx, maxTx);
  atomicMax(&drawBbox[drawId].maxTy, maxTy);
}

// The dashes along a curve. Lengths are measured along its run, in the units
// of getDashData() in SceneSync.ts:
struct Dashes {
  pattern: u32, // Where the pattern lies in the segments
  count: u32,   // The number of dashes and gaps in the pattern
  offset: f32,  // Where in the pattern the run starts
  period: f32,  // The length of the pattern
  scale: f32,   // How much the pattern is stretched
  start: f32,   // Where the curve starts in its run
  end: f32,     // Where the curve ends in its run
  run: f32,     // The length of the run
  startsJoined: bool, // Whether a dash runs through the start of the curve
  endsJoined: bool,   // Whether a dash runs through the end of the curve
  halfW: f32,
  capType: u32,
  drawId: u32,
};

var<private> dashes: Dashes;
var<private> dashOut: u32;
var<private> dashWrites: bool;

// Moves the length to where the curve or its run start and end, if it only
// differs from there by rounding:
fn snapDash(length: f32) -> f32 {
  let ends = vec4<f32>(0.0, dashes.start, dashes.end, dashes.run);
  let isNear = abs(ends - length) <= vec4<f32>(dashes.run * 5e-7);
  for (var i = 0; i < 4; i++) {
    if isNear[i] { return ends[i]; }
  }
  return length;
}

// Returns where the dash at the even index of the pattern starts and ends in
// the given period. This takes no steps along the run, so that all curves see
// a dash at the same place:
fn getDash(period: i32, i: u32) -> vec2<f32> {
  let edges = vec2<f32>(segs[dashes.pattern + i], segs[dashes.pattern + i + 1u]);
  let dash = (f32(period) * dashes.period + edges - dashes.offset) * dashes.scale;
  return vec2<f32>(snapDash(dash.x), snapDash(dash.y));
}

// Returns the period at the length, or the one before it, as it may be rounded:
fn getDashPeriod(length: f32) -> i32 {
  return i32(floor((length / dashes.scale + dashes.offset) / dashes.period)) - 1;
}

// Returns the dash that runs through the length, or an empty one. At the start
// and end of the run, it only needs to touch it:
fn getDashAt(length: f32) -> vec2<f32> {
  let first = getDashPeriod(length);
  for (var period = first; period <= first + 2; period++) {
    for (var i = 0u; i < dashes.count; i += 2u) {
      let dash = getDash(period, i);
      if dash.x < dash.y &&
         (dash.x < length || (dash.x == length && length == 0.0)) &&
         (dash.y > length || (dash.y == length && length == dashes.run)) {
        return dash;
      }
    }
  }
  return vec2<f32>(0.0);
}

fn setupDashes(cr: CubicRef, pt: Paint, strokeScale: f32, halfW: f32, drawId: u32) {
  let pattern = bitcast<u32>(pt.fillArea);
  let count = bitcast<u32>(pt.pathLength);
  let firstSeg = bitcast<u32>(pt.localBounds.x);
  let period = pt.localBounds.z;
  let o = pattern + count + (cr.seg0 - firstSeg) * 4u;
  let run = segs[o + 2u];
  let joins = u32(segs[o + 3u]);
  // Merge periods finer than half a pixel, which cover as much then:
  var scale = max(ceil(0.5 / (period * strokeScale)), 1.0);
  if (pt.flags & PAINT_STROKE_SCALING) == 0u {
    scale *= u.viewRow1.w / u.viewRow0.w;
  }
  if (pt.flags & PAINT_DASH_CORNERS) != 0u {
    // Stretch the pattern to fit the run, see getDashPattern():
    scale = run / (max(floor(run / (period * scale) + 0.5), 1.0) * period);
  }
  dashes = Dashes(
    pattern, count, pt.localBounds.y, period, scale,
    segs[o], segs[o + 1u], run, false, false,
    halfW, (pt.flags >> 5u) & 3u, drawId
  );
  let isFirst = dashes.start <= 0.0;
  let isLast = dashes.end >= run;
  // Runs join if both end in a dash, but not a single dash with itself:
  var joinsRuns = false;
  if (isFirst && (joins & 1u) != 0u) || (isLast && (joins & 2u) != 0u) {
    let head = getDashAt(0.0);
    let tail = getDashAt(run);
    joinsRuns = head.x < head.y && tail.x < tail.y && head.x != tail.x;
  }
  let atStart = getDashAt(dashes.start);
  let atEnd = getDashAt(dashes.end);
  dashes.startsJoined = select(atStart.x < atStart.y, joinsRuns && (joins & 1u) != 0u, isFirst);
  dashes.endsJoined = select(atEnd.x < atEnd.y, joinsRuns && (joins & 2u) != 0u, isLast);
}

fn addDashSeg(p0: vec2<f32>, p1: vec2<f32>) {
  if dashWrites {
    flatSegs[dashOut] = FlatSeg(p0, p1, dashes.drawId, 0u);
  }
  dashOut++;
}

// Closes a dash from its side at the normal to the other one, with the cap in
// the direction:
fn addDashCap(p: vec2<f32>, normal: vec2<f32>, dir: vec2<f32>) {
  if dashes.capType == 2u {
    let ext = dir * dashes.halfW;
    addDashSeg(p + normal, p + normal + ext);
    addDashSeg(p + normal + ext, p - normal + ext);
    addDashSeg(p - normal + ext, p - normal);
  } else if dashes.capType == 1u {
    var prev = p + normal;
    for (var k = 1u; k <= 4u; k++) {
      let ang = f32(k) * (PI_F * 0.25);
      let next = select(p + normal * cos(ang) + dir * (dashes.halfW * sin(ang)), p - normal, k == 4u);
      addDashSeg(prev, next);
      prev = next;
    }
  } else {
    addDashSeg(p + normal, p - normal);
  }
}

// Returns the part of the line that is in view, from 0 to 1, or an empty one:
fn getVisibleRange(p0: vec2<f32>, p1: vec2<f32>, pad: f32) -> vec2<f32> {
  let size = vec2<f32>(f32(u.dims.x), f32(u.dims.y));
  let d = p1 - p0;
  var range = vec2<f32>(0.0, 1.0);
  for (var i = 0; i < 2; i++) {
    if abs(d[i]) < 1e-6 {
      if p0[i] < -pad || p0[i] > size[i] + pad { return vec2<f32>(1.0, 0.0); }
    } else {
      let a = (-pad - p0[i]) / d[i];
      let b = (size[i] + pad - p0[i]) / d[i];
      range = vec2<f32>(max(range.x, min(a, b)), min(range.y, max(a, b)));
    }
  }
  return range;
}

// Draws the dashes along a flat piece of the curve, between the lengths. Those
// that lie within the piece and out of view are left out, as closed outlines
// have no effect on the rest:
fn addDashes(
  p0: vec2<f32>, p1: vec2<f32>, n0: vec2<f32>, n1: vec2<f32>,
  t0: vec2<f32>, t1: vec2<f32>, start: f32, end: f32
) {
  let size = end - start;
  let range = getVisibleRange(p0, p1, dashes.halfW * 1.5 + 2.0);
  let isVisible = range.x <= range.y;
  let first = select(end, start + range.x * size, isVisible);
  let last = select(start, start + range.y * size, isVisible);
  var period = getDashPeriod(start);
  loop {
    for (var i = 0u; i < dashes.count; i += 2u) {
      let dash = getDash(period, i);
      if dash.x >= end { return; }
      // Dashes without length are the dots of round and square caps:
      let isDot = dash.x == dash.y && dashes.capType != 0u && dash.x >= start;
      if (dash.y <= start || dash.x >= dash.y) && !isDot { continue; }
      if dash.x > start && dash.y < end && (dash.y < first || dash.x > last) { continue; }

      let f0 = (dash.x - start) / size;
      let f1 = (dash.y - start) / size;
      let isStart = dash.x <= start;
      let isEnd = dash.y >= end;
      let a = select(mix(p0, p1, f0), p0, isStart);
      let b = select(mix(p0, p1, f1), p1, isEnd);
      let na = select(mix(n0, n1, f0), n0, isStart);
      let nb = select(mix(n0, n1, f1), n1, isEnd);
      addDashSeg(a + na, b + nb);
      addDashSeg(b - nb, a - na);
      // Cap the dash where it starts and ends, and close it where it runs on
      // into the next curve or a join:
      if isStart && start <= dashes.start && dashes.startsJoined {
        addDashSeg(a - na, a + na);
      } else if dash.x >= start || start <= dashes.start {
        addDashCap(a, -na, -normalize(select(mix(t0, t1, f0), t0, isStart)));
      }
      if isEnd && end >= dashes.end && dashes.endsJoined {
        addDashSeg(b + nb, b - nb);
      } else if dash.y <= end || end >= dashes.end {
        addDashCap(b, nb, normalize(select(mix(t0, t1, f1), t1, isEnd)));
      }
    }
    period++;
    // Jump to the first period in view, and after the last one to the end:
    let next = getDash(period, 0u).x;
    if next > start && next < first { period = max(period, getDashPeriod(first)); }
    if next > start && next > last { period = max(period, getDashPeriod(end)); }
  }
}

// Draws the dashes along the curve that is flattened to n pieces, or only counts
// them. The second curve is the first in the units of the dashes, up to their
// scale:
fn addCurveDashes(
  p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>,
  q0: vec2<f32>, q1: vec2<f32>, q2: vec2<f32>, q3: vec2<f32>,
  n: u32, base: u32, writes: bool
) -> u32 {
  dashOut = base;
  dashWrites = writes;
  // Place the pieces by their share of the flattened length:
  var total = 0.0;
  var q = q0;
  for (var i = 1u; i <= n; i++) {
    let nextQ = evalCubic(q0, q1, q2, q3, f32(i) / f32(n));
    total += distance(q, nextQ);
    q = nextQ;
  }
  let factor = select(0.0, (dashes.end - dashes.start) / total, total > 0.0);
  var length = 0.0;
  q = q0;
  var p = p0;
  var t = evalTan(p0, p1, p2, p3, 0.0);
  var normal = vec2<f32>(-t.y, t.x) * dashes.halfW;
  var start = dashes.start;
  for (var i = 1u; i <= n; i++) {
    let isLast = i == n;
    let time = f32(i) / f32(n);
    let nextP = select(evalCubic(p0, p1, p2, p3, time), p3, isLast);
    let nextT = evalTan(p0, p1, p2, p3, select(time, 1.0, isLast));
    let nextNormal = vec2<f32>(-nextT.y, nextT.x) * dashes.halfW;
    let nextQ = evalCubic(q0, q1, q2, q3, time);
    length += distance(q, nextQ);
    let end = select(min(dashes.start + length * factor, dashes.end), dashes.end, isLast);
    addDashes(p, nextP, normal, nextNormal, t, nextT, start, end);
    p = nextP;
    t = nextT;
    normal = nextNormal;
    q = nextQ;
    start = end;
  }
  return dashOut - base;
}

// Flattens the item's curve, with its points placed by the matrix, which is the
// item's own except for the curves of instances. The strokes follow the item's:
fn flattenCubic(cr: CubicRef, itemIdx: u32, placed: Transform) {
  let tr = transforms[itemIdx];
  let pt = paints[itemIdx];
  if (pt.flags & PAINT_AS_DOT) != 0u && evalDot(tr, pt, u).isDot {
    return;
  }

  let o1 = cr.seg0 * 6u;
  let o2 = cr.seg1 * 6u;
  let rawP0 = vec2<f32>(segs[o1], segs[o1 + 1u]);
  let rawP3 = vec2<f32>(segs[o2], segs[o2 + 1u]);
  let hOut = vec2<f32>(segs[o1 + 4u], segs[o1 + 5u]);
  let hIn = vec2<f32>(segs[o2 + 2u], segs[o2 + 3u]);
  let isLine = hOut.x == 0.0 && hOut.y == 0.0 && hIn.x == 0.0 && hIn.y == 0.0;
  let fillOnly = (cr.info & CUBIC_FILL_ONLY) != 0u;

  let p0 = xform(rawP0, placed);
  let p3 = xform(rawP3, placed);
  let p1 = select(xform(rawP0 + hOut, placed), p0, isLine);
  let p2 = select(xform(rawP3 + hIn, placed), p3, isLine);

  let hasFill = (pt.flags & PAINT_HAS_FILL) != 0u;
  let hasStroke = !fillOnly && (pt.flags & PAINT_HAS_STROKE) != 0u && pt.strokeWidth > 0.0;
  let itemScale = sqrt(max(abs(tr.row0.x * tr.row1.y - tr.row0.y * tr.row1.x), 1e-8));
  let strokeScale = select(u.viewRow1.w, u.viewRow0.w * itemScale, (pt.flags & PAINT_STROKE_SCALING) != 0u);
  let halfW = select(0.0, pt.strokeWidth * 0.5 * strokeScale, hasStroke);
  let capType = (pt.flags >> 5u) & 3u;
  let joinType = (pt.flags >> 7u) & 3u;
  let strokeFirst = (pt.flags & PAINT_STROKE_FIRST) != 0u;

  let padMax = halfW * max(pt.miterLimit, 2.0) + 1.5;
  let curveMin = min(min(p0, p1), min(p2, p3));
  let curveMax = max(max(p0, p1), max(p2, p3));
  let bbMin = curveMin - vec2<f32>(padMax);
  let bbMax = curveMax + vec2<f32>(padMax);

  let fw = f32(u.dims.x);
  let fh = f32(u.dims.y);
  if bbMax.y < 0.0 || bbMin.y > fh {
    return;
  }

  let fillDrawId = select(itemIdx * 2u, itemIdx * 2u + 1u, strokeFirst);
  let strokeDrawId = select(itemIdx * 2u + 1u, itemIdx * 2u, strokeFirst);

  // Fills reach from curves on the left up to those right of the viewport, which
  // draw nothing themselves:
  if bbMin.x > fw {
    if hasFill {
      updateBbox(fillDrawId, curveMin, curveMax);
    }
    return;
  }

  var n = 1u;
  if !isLine {
    let err0 = p0 - 2.0 * p1 + p2;
    let err1 = p1 - 2.0 * p2 + p3;
    let maxErr = max(length(err0), length(err1));
    n = clamp(u32(ceil(sqrt(0.75 * maxErr / 0.25))), 1u, 512u);
  }

  let isDashed = hasStroke && (pt.flags & PAINT_DASHED) != 0u;
  let isPlain = hasStroke && !isDashed;
  let hasScaling = (pt.flags & PAINT_STROKE_SCALING) != 0u;
  let q0 = select(p0, rawP0, hasScaling);
  let q1 = select(p1, rawP0 + hOut, hasScaling);
  let q2 = select(p2, rawP3 + hIn, hasScaling);
  let q3 = select(p3, rawP3, hasScaling);
  var dashSegs = 0u;
  if isDashed {
    setupDashes(cr, pt, strokeScale, halfW, strokeDrawId);
    dashSegs = addCurveDashes(p0, p1, p2, p3, q0, q1, q2, q3, n, 0u, false);
  }

  let hasStartCap = isPlain && (cr.info & CUBIC_START_CAP) != 0u;
  let hasEndCap = isPlain && (cr.info & CUBIC_END_CAP) != 0u;

  var startCapSegs = 0u;
  if hasStartCap {
    startCapSegs = select(select(1u, 4u, capType == 1u), 3u, capType == 2u);
  }
  var endCapSegs = 0u;
  if hasEndCap {
    endCapSegs = select(select(1u, 4u, capType == 1u), 3u, capType == 2u);
  }

  var nextT0 = vec2<f32>(0.0);
  var nextN = vec2<f32>(0.0);
  var endT = vec2<f32>(0.0);
  var endN = vec2<f32>(0.0);
  var joinSegs = 0u;
  var useMiter = false;
  var miterPt = vec2<f32>(0.0);
  var turnCross = 0.0;
  var turnAngle = 0.0;

  if hasStroke && cr.nextSeg != INVALID && (isPlain || dashes.endsJoined) {
    let o3 = cr.nextSeg * 6u;
    let rawNP3 = vec2<f32>(segs[o3], segs[o3 + 1u]);
    let np1 = xform(rawP3 + vec2<f32>(segs[o2 + 4u], segs[o2 + 5u]), placed);
    let np2 = xform(rawNP3 + vec2<f32>(segs[o3 + 2u], segs[o3 + 3u]), placed);
    let np3 = xform(rawNP3, placed);
    nextT0 = evalTan(p3, np1, np2, np3, 0.0);
    nextN = vec2<f32>(-nextT0.y, nextT0.x) * halfW;
    endT = evalTan(p0, p1, p2, p3, 1.0);
    endN = vec2<f32>(-endT.y, endT.x) * halfW;
    // Curves that meet smoothly leave no gap to see:
    if distance(nextN, endN) > 0.01 {
      turnCross = endT.x * nextT0.y - endT.y * nextT0.x;
      if joinType == 0u {
        // Miter join with miterLimit fallback to bevel
        let denom = 1.0 + dot(endT, nextT0);
        if denom > 1e-4 {
          let miterScale = 1.0 / sqrt(max(0.5 * denom, 1e-6));
          if miterScale <= pt.miterLimit {
            useMiter = true;
            // Outer side depends on turn direction
            let outerSign = select(-1.0, 1.0, turnCross < 0.0);
            let nA = endN * outerSign;
            let nB = nextN * outerSign;
            let bis = nA + nB;
            let bisLen2 = dot(bis, bis);
            if bisLen2 > 1e-6 {
              miterPt = p3 + bis * (2.0 * halfW * halfW / bisLen2);
              joinSegs = 3u;
            } else {
              useMiter = false;
              joinSegs = 2u;
            }
          } else {
            joinSegs = 2u;
          }
        } else {
          joinSegs = 2u;
        }
      } else if joinType == 1u {
        // Arc steps that stay within 0.25 px of the circle, and the bridge:
        turnAngle = acos(clamp(dot(endT, nextT0), -1.0, 1.0));
        joinSegs = max(u32(ceil(turnAngle * sqrt(halfW * 0.5))), 1u) + 1u;
      } else {
        joinSegs = 2u;
      }
    }
  }

  // Curves and joins are closed outlines of their own, as GPUs may round the
  // edges that they share differently for each, and gaps would leak:
  let hasStartEdge = isPlain && !hasStartCap;
  let hasEndEdge = isPlain && !hasEndCap;
  if joinSegs > 0u {
    joinSegs += 2u;
  }
  let sideSegs = select(dashSegs, n * 2u + u32(hasStartEdge) + u32(hasEndEdge), isPlain);
  let fillCount = select(0u, n, hasFill);
  let strokeCount = select(0u, sideSegs + startCapSegs + endCapSegs + joinSegs, hasStroke);
  let total = fillCount + strokeCount;
  if total == 0u { return; }

  let base = atomicAdd(&counters.flatSegCount, total);
  if base + total > u.limits.x {
    let end = min(base + total, u.limits.x);
    for (var s = base; s < end; s++) {
      flatSegs[s] = FlatSeg(vec2<f32>(0.0), vec2<f32>(0.0), INVALID, 0u);
    }
    return;
  }

  let invN = 1.0 / f32(n);
  var prev = p0;
  var prevT = vec2<f32>(1.0, 0.0);
  var prevN = vec2<f32>(0.0);
  if hasStroke {
    prevT = evalTan(p0, p1, p2, p3, 0.0);
    prevN = vec2<f32>(-prevT.y, prevT.x) * halfW;
  }
  var segMin = p0;
  var segMax = p0;
  var strokeMin = p0 - vec2<f32>(halfW);
  var strokeMax = p0 + vec2<f32>(halfW);
  var out = base;

  if isDashed {
    out += addCurveDashes(p0, p1, p2, p3, q0, q1, q2, q3, n, out, true);
  }
  if hasStartEdge {
    flatSegs[out] = FlatSeg(p0 - prevN, p0 + prevN, strokeDrawId, 0u);
    out++;
  }

  // Start cap (closed loop from inner start p0 - prevN to outer start p0 + prevN)
  if hasStartCap {
    if capType == 2u {
      let ext = prevT * halfW;
      let a = p0 - prevN;
      let b = a - ext;
      let c = p0 + prevN - ext;
      let d = p0 + prevN;
      flatSegs[out] = FlatSeg(a, b, strokeDrawId, 0u);
      flatSegs[out + 1u] = FlatSeg(b, c, strokeDrawId, 0u);
      flatSegs[out + 2u] = FlatSeg(c, d, strokeDrawId, 0u);
      strokeMin = min(strokeMin, min(b, c));
      strokeMax = max(strokeMax, max(b, c));
      out += 3u;
    } else if capType == 1u {
      var cp = p0 - prevN;
      for (var k = 1u; k <= 4u; k++) {
        let ang = f32(k) * (PI_F * 0.25);
        let nxt = select(p0 - prevN * cos(ang) - prevT * (halfW * sin(ang)), p0 + prevN, k == 4u);
        flatSegs[out] = FlatSeg(cp, nxt, strokeDrawId, 0u);
        strokeMin = min(strokeMin, nxt);
        strokeMax = max(strokeMax, nxt);
        cp = nxt;
        out++;
      }
    } else {
      flatSegs[out] = FlatSeg(p0 - prevN, p0 + prevN, strokeDrawId, 0u);
      out++;
    }
  }

  for (var i = 1u; i <= n; i++) {
    let t = f32(i) * invN;
    let cur = select(evalCubic(p0, p1, p2, p3, t), p3, i == n);
    segMin = min(segMin, cur);
    segMax = max(segMax, cur);

    if fillCount > 0u {
      flatSegs[out] = FlatSeg(prev, cur, fillDrawId, 0u);
      out++;
    }
    if hasStroke {
      let ct = evalTan(p0, p1, p2, p3, select(t, 1.0, i == n));
      let curN = vec2<f32>(-ct.y, ct.x) * halfW;
      if isPlain {
        flatSegs[out] = FlatSeg(prev + prevN, cur + curN, strokeDrawId, 0u);
        flatSegs[out + 1u] = FlatSeg(cur - curN, prev - prevN, strokeDrawId, 0u);
        out += 2u;
      }
      prevN = curN;
      prevT = ct;
    }
    prev = cur;
  }

  // End cap (from outer end p3 + prevN to inner end p3 - prevN)
  if hasEndCap {
    if capType == 2u {
      let ext = prevT * halfW;
      let a = p3 + prevN;
      let b = a + ext;
      let c = p3 - prevN + ext;
      let d = p3 - prevN;
      flatSegs[out] = FlatSeg(a, b, strokeDrawId, 0u);
      flatSegs[out + 1u] = FlatSeg(b, c, strokeDrawId, 0u);
      flatSegs[out + 2u] = FlatSeg(c, d, strokeDrawId, 0u);
      strokeMin = min(strokeMin, min(b, c));
      strokeMax = max(strokeMax, max(b, c));
      out += 3u;
    } else if capType == 1u {
      var cp = p3 + prevN;
      for (var k = 1u; k <= 4u; k++) {
        let ang = f32(k) * (PI_F * 0.25);
        let nxt = select(p3 + prevN * cos(ang) + prevT * (halfW * sin(ang)), p3 - prevN, k == 4u);
        flatSegs[out] = FlatSeg(cp, nxt, strokeDrawId, 0u);
        strokeMin = min(strokeMin, nxt);
        strokeMax = max(strokeMax, nxt);
        cp = nxt;
        out++;
      }
    } else {
      flatSegs[out] = FlatSeg(p3 + prevN, p3 - prevN, strokeDrawId, 0u);
      out++;
    }
  }

  if hasEndEdge {
    flatSegs[out] = FlatSeg(p3 + prevN, p3 - prevN, strokeDrawId, 0u);
    out++;
  }

  // Join between p3 and nextSeg
  if joinSegs > 0u {
    flatSegs[out] = FlatSeg(p3 - prevN, p3 + prevN, strokeDrawId, 0u);
    flatSegs[out + 1u] = FlatSeg(p3 + nextN, p3 - nextN, strokeDrawId, 0u);
    out += 2u;
    if useMiter {
      strokeMin = min(strokeMin, miterPt);
      strokeMax = max(strokeMax, miterPt);
      if turnCross < 0.0 {
        flatSegs[out] = FlatSeg(p3 + prevN, miterPt, strokeDrawId, 0u);
        flatSegs[out + 1u] = FlatSeg(miterPt, p3 + nextN, strokeDrawId, 0u);
        flatSegs[out + 2u] = FlatSeg(p3 - nextN, p3 - prevN, strokeDrawId, 0u);
      } else {
        flatSegs[out] = FlatSeg(p3 + prevN, p3 + nextN, strokeDrawId, 0u);
        flatSegs[out + 1u] = FlatSeg(p3 - nextN, miterPt, strokeDrawId, 0u);
        flatSegs[out + 2u] = FlatSeg(miterPt, p3 - prevN, strokeDrawId, 0u);
      }
      out += 3u;
    } else if joinType == 1u {
      // Round join: arc on outer bend + 1 straight bridge on inner bend. Turn
      // from the normal towards the tangent, as atan2() is off by PI on Metal
      // for the normals of axis-aligned lines, with their negative zeros:
      let isLeft = turnCross < 0.0;
      let outerN = select(-prevN, prevN, isLeft);
      let outerNextN = select(-nextN, nextN, isLeft);
      let steps = joinSegs - 3u;
      var cp = p3 + outerN;
      for (var k = 1u; k <= steps; k++) {
        let ang = turnAngle * (f32(k) / f32(steps));
        let nxt = select(p3 + outerN * cos(ang) + prevT * (halfW * sin(ang)), p3 + outerNextN, k == steps);
        flatSegs[out] = FlatSeg(select(nxt, cp, isLeft), select(cp, nxt, isLeft), strokeDrawId, 0u);
        cp = nxt;
        out++;
      }
      let innerA = p3 - outerN;
      let innerB = p3 - outerNextN;
      flatSegs[out] = FlatSeg(select(innerA, innerB, isLeft), select(innerB, innerA, isLeft), strokeDrawId, 0u);
      out++;
    } else {
      flatSegs[out] = FlatSeg(p3 + prevN, p3 + nextN, strokeDrawId, 0u);
      flatSegs[out + 1u] = FlatSeg(p3 - nextN, p3 - prevN, strokeDrawId, 0u);
      out += 2u;
    }
  }

  if fillCount > 0u {
    updateBbox(fillDrawId, segMin, segMax);
  }
  if hasStroke {
    // The corners of square caps on dashes reach further:
    let pad = vec2<f32>(halfW * select(1.0, 1.5, isDashed) + 0.5);
    updateBbox(strokeDrawId, min(segMin - pad, strokeMin - vec2<f32>(0.5)), max(segMax + pad, strokeMax + vec2<f32>(0.5)));
  }
}

// The threads take the curves first, then the instances:
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.y * 16776960u + gid.x;
  if idx < u.counts.x {
    let cr = cubics[idx];
    let itemIdx = cr.info & CUBIC_ITEM_MASK;
    // Only instances draw the curves of shapes:
    if itemIdx != CUBIC_ITEM_MASK {
      flattenCubic(cr, itemIdx, transforms[itemIdx]);
    }
  } else if idx - u.counts.x < u.counts.y {
    let it = instances[idx - u.counts.x];
    let tr = transforms[it.itemIdx];
    let placed = Transform(
      vec4<f32>(
        tr.row0.x * it.a + tr.row0.y * it.b,
        tr.row0.x * it.c + tr.row0.y * it.d,
        tr.row0.x * it.tx + tr.row0.y * it.ty + tr.row0.z,
        0.0
      ),
      vec4<f32>(
        tr.row1.x * it.a + tr.row1.y * it.b,
        tr.row1.x * it.c + tr.row1.y * it.d,
        tr.row1.x * it.tx + tr.row1.y * it.ty + tr.row1.z,
        0.0
      )
    );
    for (var i = 0u; i < it.cubicCount; i++) {
      flattenCubic(cubics[it.cubicStart + i], it.itemIdx, placed);
    }
  }
}
`

export const SHADER_ALLOC_TILES = WGSL_COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read_write> counters: Counters;
@group(0) @binding(2) var<storage, read_write> drawBbox: array<DrawBbox>;
@group(0) @binding(3) var<storage, read_write> drawMeta: array<DrawMeta>;
@group(0) @binding(4) var<storage, read> transforms: array<Transform>;
@group(0) @binding(5) var<storage, read> paints: array<Paint>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let drawId = gid.y * 16776960u + gid.x;
  if drawId >= u.counts.z { return; }

  let itemIdx = drawId >> 1u;
  let pt = paints[itemIdx];
  if (pt.flags & PAINT_AS_DOT) != 0u {
    let d = evalDot(transforms[itemIdx], pt, u);
    if d.isDot {
      if (drawId & 1u) != 0u {
        drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
        return;
      }
      if !(d.cx >= 0.0 && d.cy >= 0.0 && d.cx < f32(u.dims.x) && d.cy < f32(u.dims.y)) {
        drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
        return;
      }
      let px = i32(floor(d.cx));
      let py = i32(floor(d.cy));
      let totalArea = d.devFillArea + d.devStrokeArea;
      if !(totalArea > 0.0) {
        drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
        return;
      }
      let wStroke = clamp(d.devStrokeArea / totalArea, 0.0, 1.0);
      let wFill = 1.0 - wStroke;
      let combAlpha = pt.fill.a * wFill + pt.stroke.a * wStroke;
      let cov = min(totalArea, 1.0);
      let dotAlpha = combAlpha * pt.opacity * cov;
      if dotAlpha <= 1e-6 {
        drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
        return;
      }
      let tx = i32(u32(px) >> 4u);
      let ty = i32(u32(py) >> 4u);
      let lx = u32(px) & 15u;
      let ly = u32(py) & 15u;
      let ws16 = u32(round(wStroke * 65535.0));
      let dotPack = DOT_CMD_FLAG | (ws16 << 8u) | (ly << 4u) | lx;
      drawMeta[drawId] = DrawMeta(
        tx, ty, 1u, 1u, INVALID,
        dotPack, bitcast<u32>(dotAlpha), 0u
      );
      return;
    }
  }

  let rawMinTx = atomicLoad(&drawBbox[drawId].minTx);
  let rawMinTy = atomicLoad(&drawBbox[drawId].minTy);
  let rawMaxTx = atomicLoad(&drawBbox[drawId].maxTx);
  let rawMaxTy = atomicLoad(&drawBbox[drawId].maxTy);

  let tilesX = i32(u.dims.z);
  let tilesY = i32(u.dims.w);
  let minTx = max(rawMinTx, 0);
  let minTy = max(rawMinTy, 0);
  let maxTx = min(rawMaxTx, tilesX - 1);
  let maxTy = min(rawMaxTy, tilesY - 1);

  if minTx > maxTx || minTy > maxTy {
    drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
    return;
  }

  let w = u32(maxTx - minTx + 1);
  let h = u32(maxTy - minTy + 1);
  let total = w * h;
  let offset = atomicAdd(&counters.pathTileCount, total);
  if offset + total > u.limits.y {
    drawMeta[drawId] = DrawMeta(0, 0, 0u, 0u, 0u, 0u, 0u, 0u);
    return;
  }

  drawMeta[drawId] = DrawMeta(minTx, minTy, w, h, offset, 0u, 0u, 0u);
}
`

export const SHADER_TILE_SEGS = WGSL_COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read_write> counters: Counters;
@group(0) @binding(2) var<storage, read> flatSegs: array<FlatSeg>;
@group(0) @binding(3) var<storage, read> drawMeta: array<DrawMeta>;
@group(0) @binding(4) var<storage, read_write> pathTileHead: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> pathTileBackdrop: array<atomic<i32>>;
@group(0) @binding(6) var<storage, read_write> tiledSegs: array<TiledSeg>;

fn emitTiledSeg(dm: DrawMeta, tx: i32, ty: i32, out0: vec2<f32>, out1: vec2<f32>, yEdgeSigned: f32) -> bool {
  let nodeIdx = atomicAdd(&counters.tiledSegCount, 1u);
  if nodeIdx >= u.limits.z { return false; }
  let slot = dm.offset + u32(ty - dm.minTy) * dm.w + u32(tx - dm.minTx);
  // Heads are stored one higher, so that they are cleared to 0 for INVALID:
  let prevHead = atomicExchange(&pathTileHead[slot], nodeIdx + 1u) - 1u;
  let p0Pack = pack2x16unorm(clamp(out0 / TILE_SIZE_F, vec2<f32>(0.0), vec2<f32>(1.0)));
  let p1Pack = pack2x16unorm(clamp(out1 / TILE_SIZE_F, vec2<f32>(0.0), vec2<f32>(1.0)));
  tiledSegs[nodeIdx] = TiledSeg(p0Pack, p1Pack, yEdgeSigned, prevHead);
  return true;
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.y * 16776960u + gid.x;
  let segCount = min(atomicLoad(&counters.flatSegCount), u.limits.x);
  if idx >= segCount { return; }

  var seg = flatSegs[idx];
  if seg.drawId >= u.counts.z { return; }
  // Only at the top of the viewport are coordinates fine enough to fall within
  // the tolerances below, where crossings of the edge would be lost:
  if abs(seg.p0.y) < 1e-6 { seg.p0.y = 0.0; }
  if abs(seg.p1.y) < 1e-6 { seg.p1.y = 0.0; }
  let dm = drawMeta[seg.drawId];
  if dm.w == 0u { return; }

  let minTy = dm.minTy;
  let maxTy = dm.minTy + i32(dm.h) - 1;
  let minTx = dm.minTx;
  let maxTx = dm.minTx + i32(dm.w) - 1;
  let origDx = seg.p1.x - seg.p0.x;
  let origDir = select(-1.0, 1.0, origDx > 0.0);

  // Horizontal segment crossing vertical tile boundaries still contributes yEdge:
  if abs(seg.p0.y - seg.p1.y) < 1e-6 {
    if abs(origDx) < 1e-6 { return; }
    let ty = i32(floor(seg.p0.y / TILE_SIZE_F));
    if ty < minTy || ty > maxTy { return; }
    let localY = seg.p0.y - f32(ty) * TILE_SIZE_F;
    if localY <= 0.0 { return; }
    let xMin = min(seg.p0.x, seg.p1.x);
    let xMax = max(seg.p0.x, seg.p1.x);
    let firstTx = max(i32(floor(xMin / TILE_SIZE_F)) + 1, minTx);
    let lastTx = min(i32(floor(xMax / TILE_SIZE_F)), maxTx);
    let yEdgeSigned = origDir * (localY + 1.0);
    for (var tx = firstTx; tx <= lastTx; tx++) {
      let colLeft = f32(tx) * TILE_SIZE_F;
      if xMin < colLeft && xMax >= colLeft {
        if !emitTiledSeg(dm, tx, ty, vec2<f32>(0.0, localY), vec2<f32>(0.0, localY), yEdgeSigned) { return; }
      }
    }
    return;
  }

  let isDown = seg.p0.y < seg.p1.y;
  let s0 = select(seg.p1, seg.p0, isDown);
  let s1 = select(seg.p0, seg.p1, isDown);
  let delta = select(1, -1, isDown);

  let yStart = max(i32(floor(s0.y / TILE_SIZE_F)), minTy);
  let yEnd = min(i32(floor((s1.y - 1e-6) / TILE_SIZE_F)), maxTy);
  if yStart > yEnd { return; }

  let dx = s1.x - s0.x;
  let dy = s1.y - s0.y;
  let invDy = 1.0 / dy;
  let EPS = 1e-5;

  for (var ty = yStart; ty <= yEnd; ty++) {
    let rowTop = f32(ty) * TILE_SIZE_F;
    let rowBot = rowTop + TILE_SIZE_F;

    let cy0 = max(s0.y, rowTop);
    let cy1 = min(s1.y, rowBot);
    if cy1 - cy0 <= 1e-7 { continue; }

    let cx0 = s0.x + (cy0 - s0.y) * dx * invDy;
    // End exactly where the next segment starts, as rounding to the other side
    // of a tile's edge would lose its crossing or count it twice:
    let cx1 = select(s0.x + (cy1 - s0.y) * dx * invDy, s1.x, cy1 == s1.y);

    let segMinX = min(cx0, cx1);
    let segMaxX = max(cx0, cx1);
    let tx0 = i32(floor(segMinX / TILE_SIZE_F));
    let tx1 = i32(floor(segMaxX / TILE_SIZE_F));

    if s0.y <= rowTop && s1.y > rowTop {
      let txTop = i32(floor(cx0 / TILE_SIZE_F));
      let nextTx = max(txTop + 1, minTx);
      if nextTx <= maxTx {
        let slot = dm.offset + u32(ty - minTy) * dm.w + u32(nextTx - minTx);
        atomicAdd(&pathTileBackdrop[slot], delta);
      }
    }

    let cStart = max(tx0, minTx);
    let cEnd = min(tx1, maxTx);
    if cStart > cEnd { continue; }

    let dRowX = cx1 - cx0;
    let dRowY = cy1 - cy0;

    for (var tx = cStart; tx <= cEnd; tx++) {
      let colLeft = f32(tx) * TILE_SIZE_F;
      let colRight = colLeft + TILE_SIZE_F;

      var a = vec2<f32>(cx0, cy0);
      var b = vec2<f32>(cx1, cy1);

      if abs(dRowX) > 1e-7 {
        let tL = (colLeft - cx0) / dRowX;
        let tR = (colRight - cx0) / dRowX;
        // Clamp both, as GPUs may divide equal numbers to slightly more than 1:
        let tEnter = clamp(min(tL, tR), 0.0, 1.0);
        let tExit = clamp(max(tL, tR), 0.0, 1.0);
        a = vec2<f32>(cx0 + dRowX * tEnter, cy0 + dRowY * tEnter);
        b = vec2<f32>(cx0 + dRowX * tExit, cy0 + dRowY * tExit);
      }

      var p0 = clamp(a - vec2<f32>(colLeft, rowTop), vec2<f32>(0.0), vec2<f32>(TILE_SIZE_F));
      var p1 = clamp(b - vec2<f32>(colLeft, rowTop), vec2<f32>(0.0), vec2<f32>(TILE_SIZE_F));

      // Exact half-open boundary crossing rule (x < colLeft to x >= colLeft):
      // catches vertices lying directly on x = colLeft without dropping or
      // double-counting yEdge contributions on tile boundaries.
      var yEdgeSigned = 0.0;
      if segMinX < colLeft && segMaxX >= colLeft && abs(dRowX) > 0.0 {
        let tCross = clamp((colLeft - cx0) / dRowX, 0.0, 1.0);
        let yCross = clamp(cy0 + dRowY * tCross - rowTop, 0.0, TILE_SIZE_F);
        if yCross < TILE_SIZE_F - EPS {
          yEdgeSigned = origDir * (yCross + 1.0);
        }
      }

      if abs(p1.y - p0.y) <= 1e-7 && yEdgeSigned == 0.0 { continue; }

      let out0 = select(p1, p0, isDown);
      let out1 = select(p0, p1, isDown);
      if !emitTiledSeg(dm, tx, ty, out0, out1, yEdgeSigned) { return; }
    }
  }
}
`

export const SHADER_COARSE = WGSL_COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(2) var<storage, read> drawMeta: array<DrawMeta>;
@group(0) @binding(3) var<storage, read> pathTileHead: array<u32>;
@group(0) @binding(4) var<storage, read> pathTileBackdrop: array<i32>;
@group(0) @binding(5) var<storage, read> tileCmdOffset: array<u32>;
@group(0) @binding(6) var<storage, read_write> tileCmds: array<TileCmd>;
@group(0) @binding(7) var<storage, read> paints: array<Paint>;
@group(0) @binding(8) var<storage, read_write> tileCmdCount: array<atomic<u32>>;

var<workgroup> rowEnds: array<u32, 256>;
var<workgroup> rowCount: u32;

@compute @workgroup_size(256)
fn main(
  @builtin(global_invocation_id) gid: vec3<u32>,
  @builtin(local_invocation_index) lid: u32,
) {
  let drawId = gid.y * 16776960u + gid.x;
  let tilesX = u.dims.z;
  var height = 0u;
  if drawId < u.counts.z {
    let dm = drawMeta[drawId];
    if dm.w > 0u && dm.offset == INVALID {
      let screenTile = u32(dm.minTy) * tilesX + u32(dm.minTx);
      let base = tileCmdOffset[screenTile];
      let cap = tileCmdOffset[screenTile + 1u] - base;
      let slot = atomicAdd(&tileCmdCount[screenTile], 1u);
      if slot < cap && base + slot < u.limits.w {
        tileCmds[base + slot] = TileCmd(drawId, dm._pad0, bitcast<i32>(dm._pad1), 0u);
      }
    } else if dm.w > 0u {
      height = dm.h;
    }
  }

  // Share the rows of all draws among the threads, as single draws can cover
  // the whole view:
  rowEnds[lid] = height;
  workgroupBarrier();
  if lid == 0u {
    for (var i = 1u; i < 256u; i++) {
      rowEnds[i] += rowEnds[i - 1u];
    }
    rowCount = rowEnds[255];
  }
  let count = workgroupUniformLoad(&rowCount);

  for (var row = lid; row < count; row += 256u) {
    // Find the draw of the row, the first that ends after it:
    var index = 0u;
    for (var step = 128u; step > 0u; step >>= 1u) {
      if rowEnds[index + step - 1u] <= row {
        index += step;
      }
    }
    let rowDrawId = drawId - lid + index;
    let dm = drawMeta[rowDrawId];
    let ry = row + dm.h - rowEnds[index];
    let screenTy = u32(dm.minTy) + ry;
    let fullRect = (paints[rowDrawId >> 1u].flags & PAINT_FULL_RECT) != 0u;
    var backdrop = 0;
    for (var rx = 0u; rx < dm.w; rx++) {
      let slotIdx = dm.offset + ry * dm.w + rx;
      backdrop += pathTileBackdrop[slotIdx];
      let head = pathTileHead[slotIdx] - 1u;
      if fullRect || head != INVALID || backdrop != 0 {
        let screenTile = screenTy * tilesX + (u32(dm.minTx) + rx);
        let base = tileCmdOffset[screenTile];
        let cap = tileCmdOffset[screenTile + 1u] - base;
        let slot = atomicAdd(&tileCmdCount[screenTile], 1u);
        if slot < cap && base + slot < u.limits.w {
          tileCmds[base + slot] = TileCmd(rowDrawId, head, backdrop, 0u);
        }
      }
    }
  }
}
`

export function createFineShader(format: 'rgba8unorm' | 'bgra8unorm'): string {
  return (
    WGSL_COMMON +
    /* wgsl */ `
const MAX_TILE_CMDS: u32 = 1024u;

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> paints: array<Paint>;
@group(0) @binding(2) var<storage, read> gradients: array<Gradient>;
@group(0) @binding(3) var<storage, read> gradStops: array<GradStop>;
@group(0) @binding(4) var<storage, read> tileCmdOffset: array<u32>;
@group(0) @binding(5) var<storage, read> tileCmdCount: array<u32>;
@group(0) @binding(6) var<storage, read> tileCmds: array<TileCmd>;
@group(0) @binding(7) var<storage, read> tiledSegs: array<TiledSeg>;
@group(0) @binding(8) var<storage, read> texInfos: array<TexInfo>;
@group(0) @binding(9) var atlasTex: texture_2d<f32>;
@group(0) @binding(10) var atlasSamp: sampler;
@group(1) @binding(0) var outputTex: texture_storage_2d<${format}, write>;

var<workgroup> shDrawIds: array<u32, MAX_TILE_CMDS>;
var<workgroup> shCmdIdx: array<u32, MAX_TILE_CMDS>;
var<workgroup> shHist: array<atomic<u32>, 64>;
var<workgroup> shCountAtom: atomic<u32>;
var<workgroup> shCount: u32;
var<workgroup> shTotalCount: u32;
var<workgroup> shMaxDrawIdAtom: atomic<u32>;
var<workgroup> shMaxDrawId: u32;
var<workgroup> shNeedsB2FAtom: atomic<u32>;
var<workgroup> shNeedsBackToFront: u32;
var<workgroup> shLo: u32;
var<workgroup> shHi: u32;
var<workgroup> shDone: u32;
var<workgroup> shNextBound: u32;
var<workgroup> shTileWork: atomic<u32>;
var<workgroup> shTileActive: atomic<u32>;
var<workgroup> shBudgetHit: u32;

fn sampleTexture(texIdx: u32, screenPos: vec2<f32>) -> vec4<f32> {
  let ti = texInfos[texIdx];
  let wp = vec2<f32>(
    u.invViewRow0.x * screenPos.x + u.invViewRow0.y * screenPos.y + u.invViewRow0.z,
    u.invViewRow1.x * screenPos.x + u.invViewRow1.y * screenPos.y + u.invViewRow1.z
  );
  var luv = vec2<f32>(
    ti.matRow0.x * wp.x + ti.matRow0.y * wp.y + ti.matRow0.z,
    ti.matRow1.x * wp.x + ti.matRow1.y * wp.y + ti.matRow1.z
  );
  if ti.matRow0.w > 0.5 {
    luv = fract(luv);
  } else {
    luv = clamp(luv, vec2<f32>(0.0), vec2<f32>(1.0));
  }
  let atlasUv = ti.uvRect.xy + luv * ti.uvRect.zw;
  return textureSampleLevel(atlasTex, atlasSamp, atlasUv, 0.0);
}

// Mixes the colors of the points and lines by the inverse square of the distance
// from their discs, inside of which only these count, as mixSources() does for
// the other renderers. Each takes two of the stops, see addSource():
fn mixFreeform(g: Gradient, wp: vec2<f32>) -> vec4<f32> {
  // The matrix from the project to where distances are measured:
  let p = g.origin * wp.x + g.dest * wp.y + g.highlight;
  var isInside = false;
  var sum = 0.0;
  var color = vec4<f32>(0.0);
  let end = g.stopStart + g.stopCount;
  for (var i = g.stopStart; i < end; i += 2u) {
    let shape = gradStops[i];
    let tint = gradStops[i + 1u];
    let v = shape.color.zw;
    let d = p - shape.color.xy;
    let t = clamp(dot(d, v) * shape.offset, 0.0, 1.0);
    let dist = length(d - t * v) - (shape.extra1 + t * shape.extra2);
    let isDisc = dist <= 1e-6;
    if isDisc && !isInside {
      isInside = true;
      sum = 0.0;
      color = vec4<f32>(0.0);
    }
    if isDisc == isInside {
      let weight = shape.extra0 * select(1.0 / (dist * dist), 1e-6 - dist, isDisc);
      sum += weight;
      color += weight * (tint.color + t * vec4<f32>(tint.offset, tint.extra0, tint.extra1, tint.extra2));
    }
  }
  return color / max(sum, 1e-30);
}

fn sampleGradient(gradIdx: u32, screenPos: vec2<f32>) -> vec4<f32> {
  let g = gradients[gradIdx];
  if g.stopCount == 0u { return vec4<f32>(0.0); }
  let wp = vec2<f32>(
    u.invViewRow0.x * screenPos.x + u.invViewRow0.y * screenPos.y + u.invViewRow0.z,
    u.invViewRow1.x * screenPos.x + u.invViewRow1.y * screenPos.y + u.invViewRow1.z
  );
  if g.kind == GRADIENT_FREEFORM {
    return mixFreeform(g, wp);
  }
  var t = 0.0;
  if g.kind == GRADIENT_RADIAL {
    let dir = g.dest - g.origin;
    let r = max(length(dir), 1e-6);
    var p = wp - g.origin;
    var f = g.highlight - g.origin;
    if abs(g.aspect - 1.0) > 1e-4 {
      let ax = dir / r;
      let ay = vec2<f32>(-ax.y, ax.x);
      let invAsp = 1.0 / max(g.aspect, 1e-4);
      p = ax * dot(p, ax) + ay * (dot(p, ay) * invAsp);
      f = ax * dot(f, ax) + ay * (dot(f, ay) * invAsp);
    }
    let pn = p / r;
    let fn0 = f / r;
    let fl = length(fn0);
    if fl > 1e-5 {
      // Focal radial gradient in normalized unit circle (SVG / Canvas2D spec)
      let cf = min(fl, 0.999) * (fn0 / fl);
      let p2 = pn - cf;
      let qa = dot(p2, p2);
      let qb = 2.0 * dot(cf, p2);
      let qc = dot(cf, cf) - 1.0;
      let disc = max(qb * qb - 4.0 * qa * qc, 0.0);
      let root = (-qb + sqrt(disc)) / max(2.0 * qa, 1e-8);
      t = select(0.0, 1.0 / root, root > 1e-6);
    } else {
      t = length(pn);
    }
  } else {
    let d = g.dest - g.origin;
    let len2 = dot(d, d);
    t = select(0.0, dot(wp - g.origin, d) / len2, len2 > 1e-8);
  }
  t = clamp(t, 0.0, 1.0);
  let start = g.stopStart;
  let end = start + g.stopCount;
  var prev = gradStops[start];
  if t <= prev.offset { return prev.color; }
  for (var i = start + 1u; i < end; i++) {
    let cur = gradStops[i];
    if t <= cur.offset {
      let span = max(cur.offset - prev.offset, 1e-6);
      return mix(prev.color, cur.color, (t - prev.offset) / span);
    }
    prev = cur;
  }
  return prev.color;
}

fn blendChannel(mode: u32, s: f32, d: f32) -> f32 {
  switch mode {
    case 1u: { return s * d; } // multiply
    case 2u: { return s + d - s * d; } // screen
    case 3u: { return select(1.0 - 2.0 * (1.0 - d) * (1.0 - s), 2.0 * d * s, d <= 0.5); } // overlay
    case 4u: { return min(s, d); } // darken
    case 5u: { return max(s, d); } // lighten
    case 6u: { return select(min(1.0, d / max(1.0 - s, 1e-5)), 0.0, d == 0.0); } // color-dodge
    case 7u: { return select(1.0 - min(1.0, (1.0 - d) / max(s, 1e-5)), 1.0, d == 1.0); } // color-burn
    case 8u: { return select(1.0 - 2.0 * (1.0 - s) * (1.0 - d), 2.0 * s * d, s <= 0.5); } // hard-light
    case 9u: {
      let g = select(sqrt(d), ((16.0 * d - 12.0) * d + 4.0) * d, d <= 0.25);
      return select(d + (2.0 * s - 1.0) * (g - d), d - (1.0 - 2.0 * s) * d * (1.0 - d), s <= 0.5);
    } // soft-light
    case 10u: { return abs(d - s); } // difference
    case 11u: { return d + s - 2.0 * d * s; } // exclusion
    case 12u: { return max(d - s, 0.0); } // subtract
    case 13u: { return min(d + s, 1.0); } // add
    case 14u: { return 1.0 - abs(1.0 - s - d); } // negation
    case 15u: { return 0.5 * (s + d); } // average
    case 16u: { return select(max(d, 2.0 * s - 1.0), min(d, 2.0 * s), s < 0.5); } // pin-light
    default: { return s; }
  }
}

// W3C Compositing Level 1 non-separable HSL helpers
fn lum(c: vec3<f32>) -> f32 {
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}

fn sat(c: vec3<f32>) -> f32 {
  return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
}

fn clipColor(cIn: vec3<f32>) -> vec3<f32> {
  var c = cIn;
  let l = lum(c);
  let n = min(c.r, min(c.g, c.b));
  let x = max(c.r, max(c.g, c.b));
  if n < 0.0 {
    c = vec3<f32>(l) + ((c - vec3<f32>(l)) * l) / max(l - n, 1e-6);
  }
  if x > 1.0 {
    c = vec3<f32>(l) + ((c - vec3<f32>(l)) * (1.0 - l)) / max(x - l, 1e-6);
  }
  return c;
}

fn setLum(c: vec3<f32>, l: f32) -> vec3<f32> {
  return clipColor(c + vec3<f32>(l - lum(c)));
}

fn setSat(c: vec3<f32>, s: f32) -> vec3<f32> {
  let cMin = min(c.r, min(c.g, c.b));
  let cMax = max(c.r, max(c.g, c.b));
  let span = cMax - cMin;
  if span <= 1e-6 {
    return vec3<f32>(0.0);
  }
  return (c - vec3<f32>(cMin)) * (s / span);
}

fn compositeBlend(mode: u32, dstPremul: vec4<f32>, srcRgb: vec3<f32>, sa: f32) -> vec4<f32> {
  let srcP = vec4<f32>(srcRgb * sa, sa);
  let da = dstPremul.a;
  // Porter-Duff composite modes (21..31):
  if mode >= 21u {
    switch mode {
      case 21u: { return dstPremul * (1.0 - sa); } // destination-out
      case 22u: { return dstPremul * sa; } // destination-in
      case 23u: { return srcP * (1.0 - da) + dstPremul; } // destination-over
      case 24u: { return srcP * (1.0 - da) + dstPremul * sa; } // destination-atop
      case 25u: { return srcP * da; } // source-in
      case 26u: { return srcP * (1.0 - da); } // source-out
      case 27u: { return srcP * da + dstPremul * (1.0 - sa); } // source-atop
      case 28u: { return min(srcP + dstPremul, vec4<f32>(1.0)); } // lighter
      case 29u: {
        if da < 1e-5 { return srcP; }
        let d = dstPremul.rgb / da;
        let outRgb = (1.0 - da) * srcP.rgb + (1.0 - sa) * dstPremul.rgb + sa * da * min(srcRgb, d);
        return vec4<f32>(outRgb, sa + da * (1.0 - sa));
      } // darker
      case 30u: { return srcP; } // copy
      case 31u: { return srcP * (1.0 - da) + dstPremul * (1.0 - sa); } // xor
      default: { return srcP + dstPremul * (1.0 - sa); }
    }
  }
  if mode == 0u || da < 1e-5 {
    let outRgb = srcP.rgb + dstPremul.rgb * (1.0 - sa);
    let outA = sa + da * (1.0 - sa);
    return vec4<f32>(outRgb, outA);
  }
  let d = dstPremul.rgb / da;
  var b = vec3<f32>(0.0);
  if mode <= 16u {
    b = vec3<f32>(
      blendChannel(mode, srcRgb.r, d.r),
      blendChannel(mode, srcRgb.g, d.g),
      blendChannel(mode, srcRgb.b, d.b)
    );
  } else if mode == 17u {
    b = setLum(setSat(srcRgb, sat(d)), lum(d)); // hue
  } else if mode == 18u {
    b = setLum(setSat(d, sat(srcRgb)), lum(d)); // saturation
  } else if mode == 19u {
    b = setLum(srcRgb, lum(d)); // color
  } else {
    b = setLum(d, lum(srcRgb)); // luminosity
  }
  let outRgb = (1.0 - da) * srcP.rgb + (1.0 - sa) * dstPremul.rgb + sa * da * b;
  let outA = sa + da * (1.0 - sa);
  return vec4<f32>(outRgb, outA);
}

fn bucketStart(lo: u32, span: u32, b: u32) -> u32 {
  return lo + u32(ceil((f32(b) * f32(span)) / 64.0));
}

// Whether what lies behind can add at most half a step of 8-bit color:
fn isOpaque(rem: array<f32, 4>) -> bool {
  return max(max(rem[0], rem[1]), max(rem[2], rem[3])) < 0.002;
}

// Places a layer that was drawn from front to back behind what is in front:
fn closeLayer(
  acc: ptr<function, array<vec4<f32>, 4>>,
  rem: ptr<function, array<f32, 4>>,
  frontAcc: array<vec4<f32>, 4>,
  frontRem: array<f32, 4>,
  opacity: f32
) {
  for (var k = 0u; k < 4u; k++) {
    let layer = (*acc)[k] * opacity;
    (*acc)[k] = frontAcc[k] + layer * frontRem[k];
    (*rem)[k] = frontRem[k] * (1.0 - layer.a);
  }
}

@compute @workgroup_size(4, 16)
fn main(
  @builtin(workgroup_id) wgId: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>,
) {
  let tileIdx = wgId.y * u.dims.z + wgId.x;
  let tid = lid.y * 4u + lid.x;
  let pxBase = lid.x * 4u;
  let py = lid.y;
  let gx = wgId.x * TILE_SIZE + pxBase;
  let gy = wgId.y * TILE_SIZE + py;

  let cmdBase = tileCmdOffset[tileIdx];
  let cmdCap = tileCmdOffset[tileIdx + 1u] - cmdBase;
  if tid == 0u {
    shTotalCount = min(tileCmdCount[tileIdx], cmdCap);
    atomicStore(&shMaxDrawIdAtom, 0u);
    atomicStore(&shNeedsB2FAtom, 0u);
  }
  workgroupBarrier();

  let totalCount = workgroupUniformLoad(&shTotalCount);
  if totalCount == 0u {
    if gy < u.dims.y {
      for (var k = 0u; k < 4u; k++) {
        if gx + k < u.dims.x {
          textureStore(outputTex, vec2<u32>(gx + k, gy), vec4<f32>(0.0));
        }
      }
    }
    return;
  }

  let chunked = totalCount > MAX_TILE_CMDS;
  var localMaxId = 0u;
  var localB2F = 0u;
  for (var i = tid; i < totalCount; i += 64u) {
    let cmdIdx = cmdBase + i;
    let cmd = tileCmds[cmdIdx];
    let drawId = cmd.drawId;
    if drawId > localMaxId { localMaxId = drawId; }
    if (cmd.segHead & DOT_CMD_FLAG) == 0u || cmd.segHead == INVALID {
      let pt0 = paints[drawId >> 1u];
      let flags = pt0.flags;
      let blend = (flags >> 11u) & 31u;
      if blend != 0u ||
         (flags & PAINT_IS_CLIP) != 0u ||
         pt0.clipItemIdx != INVALID ||
         pt0.strokeClipItemIdx != INVALID {
        localB2F = 1u;
      }
    }
    if !chunked {
      shDrawIds[i] = drawId;
      shCmdIdx[i] = cmdIdx;
    }
  }
  if localMaxId > 0u { atomicMax(&shMaxDrawIdAtom, localMaxId); }
  if localB2F != 0u { atomicOr(&shNeedsB2FAtom, 1u); }
  workgroupBarrier();

  if tid == 0u {
    shMaxDrawId = atomicLoad(&shMaxDrawIdAtom);
    shNeedsBackToFront = atomicLoad(&shNeedsB2FAtom);
    shCount = min(totalCount, MAX_TILE_CMDS);
  }
  workgroupBarrier();

  let backToFront = workgroupUniformLoad(&shNeedsBackToFront) != 0u;
  let maxDrawId = workgroupUniformLoad(&shMaxDrawId);
  let xy = vec2<f32>(f32(pxBase), f32(py));

  // Premultiplied RGBA accumulator (transparent canvas background = (0,0,0,0))
  var acc: array<vec4<f32>, 4>;
  var rem: array<f32, 4>;
  for (var k = 0u; k < 4u; k++) {
    acc[k] = vec4<f32>(0.0);
    rem[k] = 1.0;
  }

  // Up to 4 nested isolated layers, 8 active group clip masks, and 1 ephemeral
  // stroke-alignment clip register per tile
  var layerStack: array<array<vec4<f32>, 4>, 4>;
  var layerRem: array<array<f32, 4>, 4>;
  var layerOpacity: array<f32, 4>;
  var layerDepth = 0u;
  var layerOverflow = 0u;
  var clipIds: array<u32, 8>;
  var clipCov: array<vec4<f32>, 8>;
  var clipCount = 0u;
  var clipNext = 0u;
  var strokeClipId = INVALID;
  var strokeClipCov = vec4<f32>(0.0);

  var rangeCursor = select(maxDrawId + 1u, 0u, backToFront);
  let rangeEnd = select(0u, maxDrawId + 1u, backToFront);
  var firstPass = true;
  var tileWork = 0u;

  loop {
    if !firstPass {
      if !chunked { break; }
      if (backToFront && rangeCursor >= rangeEnd) || (!backToFront && rangeCursor <= rangeEnd) {
        break;
      }
    }
    if chunked {
      // Parallel 64-way histogram partition across the workgroup selects up to
      // MAX_TILE_CMDS in painter's order from the tile's contiguous slice:
      if tid == 0u {
        shLo = select(0u, rangeCursor, backToFront);
        shHi = select(rangeCursor, rangeEnd, backToFront);
        shDone = 0u;
      }
      workgroupBarrier();
      loop {
        let lo = workgroupUniformLoad(&shLo);
        let hi = workgroupUniformLoad(&shHi);
        let span = hi - lo;
        atomicStore(&shHist[tid], 0u);
        if tid == 0u {
          atomicStore(&shCountAtom, 0u);
        }
        workgroupBarrier();

        let invSpan = 64.0 / max(f32(span), 1.0);
        for (var i = tid; i < totalCount; i += 64u) {
          let cmdIdx = cmdBase + i;
          let did = tileCmds[cmdIdx].drawId;
          if did >= lo && did < hi {
            let slot = atomicAdd(&shCountAtom, 1u);
            if slot < MAX_TILE_CMDS {
              shDrawIds[slot] = did;
              shCmdIdx[slot] = cmdIdx;
            }
            let bucket = min(63u, u32(f32(did - lo) * invSpan));
            atomicAdd(&shHist[bucket], 1u);
          }
        }
        workgroupBarrier();

        if tid == 0u {
          let cnt = atomicLoad(&shCountAtom);
          if cnt <= MAX_TILE_CMDS || span <= 1u {
            shCount = min(cnt, MAX_TILE_CMDS);
            shNextBound = select(lo, hi, backToFront);
            shDone = 1u;
          } else {
            var accCnt = 0u;
            var chosen = 0u;
            var singleOver = false;
            if backToFront {
              for (var b = 0u; b < 64u; b++) {
                let c = atomicLoad(&shHist[b]);
                if accCnt + c > MAX_TILE_CMDS {
                  if accCnt == 0u {
                    singleOver = true;
                    chosen = b;
                  }
                  break;
                }
                accCnt += c;
                chosen = b + 1u;
              }
              if singleOver {
                if chosen < 63u {
                  shHi = max(lo + 1u, min(hi - 1u, bucketStart(lo, span, chosen + 1u)));
                } else {
                  shLo = min(hi - 1u, lo + max(1u, span >> 1u));
                }
              } else {
                shHi = max(lo + 1u, min(hi - 1u, bucketStart(lo, span, chosen)));
              }
            } else {
              var chosenLo = 64u;
              for (var r = 0u; r < 64u; r++) {
                let b = 63u - r;
                let c = atomicLoad(&shHist[b]);
                if accCnt + c > MAX_TILE_CMDS {
                  if accCnt == 0u {
                    singleOver = true;
                    chosenLo = b;
                  }
                  break;
                }
                accCnt += c;
                chosenLo = b;
              }
              if singleOver {
                if chosenLo > 0u {
                  shLo = min(hi - 1u, max(lo + 1u, bucketStart(lo, span, chosenLo)));
                } else {
                  shHi = max(lo + 1u, lo + ((span + 1u) >> 1u));
                }
              } else {
                shLo = min(hi - 1u, max(lo + 1u, bucketStart(lo, span, chosenLo)));
              }
            }
          }
        }
        workgroupBarrier();
        if workgroupUniformLoad(&shDone) != 0u {
          break;
        }
      }
      rangeCursor = workgroupUniformLoad(&shNextBound);
    }
    firstPass = false;

    let count = workgroupUniformLoad(&shCount);
    if count == 0u {
      if !chunked { break; }
      continue;
    }

    var pow2 = 1u;
    while pow2 < count { pow2 <<= 1u; }
    for (var i = tid; i < pow2; i += 64u) {
      if i >= count {
        shDrawIds[i] = INVALID;
        shCmdIdx[i] = INVALID;
      }
    }
    workgroupBarrier();

    // Parallel bitonic sort by drawId ascending (exact painter's order)
    for (var k = 2u; k <= pow2; k <<= 1u) {
      for (var j = k >> 1u; j > 0u; j >>= 1u) {
        for (var i = tid; i < pow2; i += 64u) {
          let ixj = i ^ j;
          if ixj > i {
            let asc = (i & k) == 0u;
            let a = shDrawIds[i];
            let b = shDrawIds[ixj];
            if (asc && a > b) || (!asc && a < b) {
              shDrawIds[i] = b;
              shDrawIds[ixj] = a;
              let ci = shCmdIdx[i];
              shCmdIdx[i] = shCmdIdx[ixj];
              shCmdIdx[ixj] = ci;
            }
          }
        }
        workgroupBarrier();
      }
    }

    for (var step = 0u; step < count; step++) {
      if tileWork >= MAX_WORK_PER_TILE {
        break;
      }
      let isCovered = !backToFront && isOpaque(rem);
      if isCovered && layerDepth == 0u {
        break;
      }
      let ci = select(count - 1u - step, step, backToFront);
      let cmd = tileCmds[shCmdIdx[ci]];
      let itemIdx = cmd.drawId >> 1u;

      if (cmd.segHead & DOT_CMD_FLAG) != 0u && cmd.segHead != INVALID {
        tileWork += 1u;
        if isCovered { continue; }
        let dotLy = (cmd.segHead >> 4u) & 15u;
        if py == dotLy {
          let dotLx = cmd.segHead & 15u;
          if dotLx >= pxBase && dotLx < pxBase + 4u {
            let k = dotLx - pxBase;
            let pt = paints[itemIdx];
            let a = bitcast<f32>(cmd.backdrop);
            let ws = f32((cmd.segHead >> 8u) & 0xFFFFu) * (1.0 / 65535.0);
            let wf = 1.0 - ws;
            let num = pt.fill.rgb * (pt.fill.a * wf) + pt.stroke.rgb * (pt.stroke.a * ws);
            let den = pt.fill.a * wf + pt.stroke.a * ws;
            let rgb = select(vec3<f32>(0.0), num / den, den > 1e-6);
            if backToFront {
              let blendMode = (pt.flags >> 11u) & 31u;
              acc[k] = compositeBlend(blendMode, acc[k], rgb, a);
            } else {
              acc[k] = vec4<f32>(acc[k].rgb + rgb * (a * rem[k]), acc[k].a + a * rem[k]);
              rem[k] *= (1.0 - a);
            }
          }
        }
        continue;
      }

      let pt = paints[itemIdx];
      let blendMode = (pt.flags >> 11u) & 31u;

      // From front to back, layers open at their end and close at their start:
      if !backToFront && (pt.flags & PAINT_POP_LAYER) != 0u {
        if layerDepth < 4u && !isCovered {
          layerStack[layerDepth] = acc;
          layerRem[layerDepth] = rem;
          layerOpacity[layerDepth] = pt.opacity;
          layerDepth++;
          for (var k = 0u; k < 4u; k++) {
            acc[k] = vec4<f32>(0.0);
            rem[k] = 1.0;
          }
        } else {
          layerOverflow++;
        }
        continue;
      }
      if !backToFront && (pt.flags & PAINT_PUSH_LAYER) != 0u {
        if layerOverflow > 0u {
          layerOverflow--;
        } else if layerDepth > 0u {
          layerDepth--;
          closeLayer(&acc, &rem, layerStack[layerDepth], layerRem[layerDepth], layerOpacity[layerDepth]);
        }
        continue;
      }
      if isCovered { continue; }

      if (pt.flags & PAINT_PUSH_LAYER) != 0u {
        if layerDepth < 4u {
          layerStack[layerDepth] = acc;
          layerDepth++;
          acc[0] = vec4<f32>(0.0);
          acc[1] = vec4<f32>(0.0);
          acc[2] = vec4<f32>(0.0);
          acc[3] = vec4<f32>(0.0);
        } else {
          layerOverflow++;
        }
        continue;
      }
      if (pt.flags & PAINT_POP_LAYER) != 0u {
        if layerOverflow > 0u {
          layerOverflow--;
          continue;
        }
        if layerDepth > 0u {
          layerDepth--;
          let parentAcc = layerStack[layerDepth];
          var popMask = vec4<f32>(1.0);
          if pt.clipItemIdx != INVALID {
            popMask = vec4<f32>(0.0);
            for (var m = 0u; m < clipCount; m++) {
              if clipIds[m] == pt.clipItemIdx {
                popMask = clipCov[m];
                break;
              }
            }
          }
          let isClearingPop = (
            blendMode == 22u ||
            blendMode == 24u ||
            blendMode == 25u ||
            blendMode == 26u ||
            blendMode == 30u
          );
          for (var k = 0u; k < 4u; k++) {
            let lay = acc[k] * (pt.opacity * popMask[k]);
            if lay.a > 1e-5 {
              acc[k] = compositeBlend(blendMode, parentAcc[k], lay.rgb / lay.a, lay.a);
            } else if isClearingPop {
              acc[k] = compositeBlend(blendMode, parentAcc[k], vec3<f32>(0.0), 0.0);
            } else {
              acc[k] = parentAcc[k];
            }
          }
        }
        continue;
      }

      let strokeFirst = (pt.flags & PAINT_STROKE_FIRST) != 0u;
      let isStroke = select((cmd.drawId & 1u) != 0u, (cmd.drawId & 1u) == 0u, strokeFirst);
      let isClip = (pt.flags & PAINT_IS_CLIP) != 0u;
      let evenOdd = !isStroke && ((pt.flags & PAINT_EVEN_ODD) != 0u);

      var area: array<f32, 4>;
      let bf = f32(cmd.backdrop);
      area[0] = bf; area[1] = bf; area[2] = bf; area[3] = bf;

      var segCur = cmd.segHead;
      if segCur == INVALID {
        tileWork += 1u;
      }
      var segAborted = false;
      while segCur != INVALID {
        tileWork += 1u;
        if tileWork > MAX_WORK_PER_TILE + 4096u {
          segAborted = true;
          break;
        }
        let s = tiledSegs[segCur];
        segCur = s.next;

        let p0 = unpack2x16unorm(s.p0Pack) * TILE_SIZE_F;
        let p1 = unpack2x16unorm(s.p1Pack) * TILE_SIZE_F;
        let y = p0.y - xy.y;
        let d = p1 - p0;
        let y0 = clamp(y, 0.0, 1.0);
        let y1 = clamp(y + d.y, 0.0, 1.0);
        let dy = y0 - y1;
        if dy != 0.0 {
          let invDy = 1.0 / d.y;
          let t0 = (y0 - y) * invDy;
          let t1 = (y1 - y) * invDy;
          let startx = p0.x - xy.x;
          let x0 = startx + t0 * d.x;
          let x1 = startx + t1 * d.x;
          let xmin0 = min(x0, x1);
          let xmax0 = max(x0, x1);
          for (var k = 0u; k < 4u; k++) {
            let kf = f32(k);
            let xmin = min(xmin0 - kf, 1.0) - 1.0e-6;
            let xmax = xmax0 - kf;
            let b = min(xmax, 1.0);
            let c = max(b, 0.0);
            let dd = max(xmin, 0.0);
            let a = (b + 0.5 * (dd * dd - c * c) - xmin) / (xmax - xmin);
            area[k] += a * dy;
          }
        }
        if s.yEdgeSigned != 0.0 {
          let ye = abs(s.yEdgeSigned) - 1.0;
          let yEdge = sign(s.yEdgeSigned) * clamp(xy.y - ye + 1.0, 0.0, 1.0);
          area[0] += yEdge;
          area[1] += yEdge;
          area[2] += yEdge;
          area[3] += yEdge;
        }
      }
      if segAborted {
        break;
      }

      var cov4 = vec4<f32>(0.0);
      for (var k = 0u; k < 4u; k++) {
        let c = select(
          min(abs(area[k]), 1.0),
          abs(area[k] - 2.0 * round(0.5 * area[k])),
          evenOdd
        );
        cov4[k] = c;
      }

      // Apply parent clip mask if this item belongs to a clipped group
      if pt.clipItemIdx != INVALID {
        var mask = vec4<f32>(0.0);
        for (var m = 0u; m < clipCount; m++) {
          if clipIds[m] == pt.clipItemIdx {
            mask = clipCov[m];
            break;
          }
        }
        cov4 *= mask;
      }

      // Apply stroke-alignment clip mask (inside / outside) if present
      if isStroke && pt.strokeClipItemIdx != INVALID {
        var smask = vec4<f32>(0.0);
        if strokeClipId == pt.strokeClipItemIdx {
          smask = strokeClipCov;
        } else {
          for (var m = 0u; m < clipCount; m++) {
            if clipIds[m] == pt.strokeClipItemIdx {
              smask = clipCov[m];
              break;
            }
          }
        }
        if (pt.flags & PAINT_STROKE_CLIP_INVERT) != 0u {
          smask = vec4<f32>(1.0) - smask;
        }
        cov4 *= smask;
      }

      if isClip {
        if (pt.flags & PAINT_IS_STROKE_CLIP) != 0u {
          strokeClipId = itemIdx;
          strokeClipCov = cov4;
        } else if clipCount < 8u {
          clipIds[clipCount] = itemIdx;
          clipCov[clipCount] = cov4;
          clipCount++;
        } else {
          let slot = clipNext & 7u;
          clipIds[slot] = itemIdx;
          clipCov[slot] = cov4;
          clipNext++;
        }
        continue;
      }

      let isGrad = select((pt.flags & PAINT_FILL_GRAD) != 0u, (pt.flags & PAINT_STROKE_GRAD) != 0u, isStroke);
      let isTex = select((pt.flags & PAINT_FILL_TEX) != 0u, (pt.flags & PAINT_STROKE_TEX) != 0u, isStroke);
      let rawColor = select(pt.fill, pt.stroke, isStroke);
      let isClearing = (pt.flags & PAINT_FULL_RECT) != 0u;

      for (var k = 0u; k < 4u; k++) {
        let cov = cov4[k];
        if cov <= 0.0 && !isClearing { continue; }
        var src = rawColor;
        if cov > 0.0 {
          if isTex {
            let sampled = sampleTexture(u32(rawColor.x), vec2<f32>(f32(gx + k) + 0.5, f32(gy) + 0.5));
            var rgb = select(vec3<f32>(0.0), sampled.rgb / sampled.a, sampled.a > 1e-5);
            if (pt.flags & PAINT_FILL_TINT) != 0u { rgb = pt.stroke.rgb; }
            src = vec4<f32>(rgb, sampled.a * rawColor.a);
          } else if isGrad {
            src = sampleGradient(u32(rawColor.x), vec2<f32>(f32(gx + k) + 0.5, f32(gy) + 0.5));
          }
        } else {
          src = vec4<f32>(0.0);
        }
        let a = src.a * pt.opacity * cov;
        if a <= 0.0 && !isClearing { continue; }
        if backToFront {
          acc[k] = compositeBlend(blendMode, acc[k], src.rgb, a);
        } else {
          acc[k] = vec4<f32>(acc[k].rgb + src.rgb * (a * rem[k]), acc[k].a + a * rem[k]);
          rem[k] *= (1.0 - a);
        }
      }
    }
    if !chunked { break; }
    if tid == 0u {
      atomicStore(&shTileWork, 0u);
      atomicStore(&shTileActive, 0u);
    }
    workgroupBarrier();
    atomicMax(&shTileWork, tileWork);
    if backToFront || layerDepth > 0u || !isOpaque(rem) {
      atomicOr(&shTileActive, 1u);
    }
    workgroupBarrier();
    if tid == 0u {
      let hitBudget = atomicLoad(&shTileWork) >= MAX_WORK_PER_TILE;
      let isActive = atomicLoad(&shTileActive) != 0u;
      shBudgetHit = select(0u, 1u, hitBudget || !isActive);
    }
    workgroupBarrier();
    if workgroupUniformLoad(&shBudgetHit) != 0u {
      break;
    }
  }

  // Close the layers that are still open where the tile's budget ran out:
  while !backToFront && layerDepth > 0u {
    layerDepth--;
    closeLayer(&acc, &rem, layerStack[layerDepth], layerRem[layerDepth], layerOpacity[layerDepth]);
  }

  if gy < u.dims.y {
    for (var k = 0u; k < 4u; k++) {
      if gx + k < u.dims.x {
        textureStore(outputTex, vec2<u32>(gx + k, gy), acc[k]);
      }
    }
  }
}
`
  )
}
