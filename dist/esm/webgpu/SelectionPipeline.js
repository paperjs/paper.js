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
import { CURVE_STRIDE, MARKER_STRIDE, MarkerShape, SIZE_CLASS_COUNT, getCurvePieces } from "../gpu/SelectionSync.js";
const { ceil, hypot } = Math;
const UNIFORM_FLOATS = 12;
const SHADER_SELECTION = /* wgsl */ `
struct Uniforms {
  row0: vec4<f32>, // The view's matrix to pixels, and the pixel ratio
  row1: vec4<f32>, // Its second row, and the size of points in pixels
  size: vec4<f32>, // The size of the canvas and that of handles in pixels
  pieces: array<vec4<u32>, ${SIZE_CLASS_COUNT / 4}>, // Per size class
};
@group(0) @binding(0) var<uniform> u: Uniforms;

fn toPixels(p: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(dot(u.row0.xyz, vec3<f32>(p, 1.0)), dot(u.row1.xyz, vec3<f32>(p, 1.0)));
}

fn toClip(p: vec2<f32>) -> vec4<f32> {
  return vec4<f32>(p.x / u.size.x * 2.0 - 1.0, 1.0 - p.y / u.size.y * 2.0, 0.0, 1.0);
}

// Paths smaller than a point only show one, see drawPathSelection():
fn isSmall(edges: vec4<f32>) -> bool {
  let x = abs(dot(u.row0.xy, edges.xy)) + abs(dot(u.row0.xy, edges.zw));
  let y = abs(dot(u.row1.xy, edges.xy)) + abs(dot(u.row1.xy, edges.zw));
  return max(x, y) < u.row1.w;
}

const HIDDEN = vec4<f32>(2.0, 2.0, 2.0, 1.0);

struct CurveOut {
  @builtin(position) position: vec4<f32>,
  @location(0) side: f32,
  @location(1) @interpolate(flat) color: vec4<f32>,
};

@vertex
fn curveVertex(
  @builtin(vertex_index) index: u32,
  @location(0) p01: vec4<f32>,
  @location(1) p23: vec4<f32>,
  @location(2) edges: vec4<f32>,
  @location(3) color: vec4<f32>,
  @location(4) sizeClass: u32
) -> CurveOut {
  var out: CurveOut;
  out.color = color;
  out.position = HIDDEN;
  if isSmall(edges) { return out; }
  let p0 = toPixels(p01.xy);
  let p1 = toPixels(p01.zw);
  let p2 = toPixels(p23.xy);
  let p3 = toPixels(p23.zw);
  let t = f32(index / 2u) / f32(u.pieces[sizeClass / 4u][sizeClass % 4u]);
  let s = 1.0 - t;
  let p = s * s * s * p0 + 3.0 * s * s * t * p1 + 3.0 * s * t * t * p2 + t * t * t * p3;
  var tangent = s * s * (p1 - p0) + 2.0 * s * t * (p2 - p1) + t * t * (p3 - p2);
  // Where handles have no length, the direction is that to the next point:
  if dot(tangent, tangent) < 1e-10 {
    tangent = select(p3 - p1, p2 - p0, t < 0.5);
  }
  if dot(tangent, tangent) < 1e-10 {
    tangent = p3 - p0;
  }
  let len = length(tangent);
  let normal = select(vec2<f32>(0.0), vec2<f32>(-tangent.y, tangent.x) / len, len > 0.0);
  // Lines are 1px wide, with room for their soft edges:
  out.side = select(-1.0, 1.0, index % 2u == 1u) * (0.5 * u.row0.w + 0.5);
  out.position = toClip(p + normal * out.side);
  return out;
}

@fragment
fn curveFragment(in: CurveOut) -> @location(0) vec4<f32> {
  return in.color * clamp(0.5 * u.row0.w + 0.5 - abs(in.side), 0.0, 1.0);
}

struct MarkerOut {
  @builtin(position) position: vec4<f32>,
  @location(0) offset: vec2<f32>,
  @location(1) @interpolate(flat) color: vec4<f32>,
  @location(2) @interpolate(flat) shape: u32,
};

@vertex
fn markerVertex(
  @builtin(vertex_index) index: u32,
  @location(0) positions: vec4<f32>,
  @location(1) edges: vec4<f32>,
  @location(2) color: vec4<f32>,
  @location(3) shape: u32
) -> MarkerOut {
  var out: MarkerOut;
  out.color = color;
  out.shape = shape % ${MarkerShape.FIRST}u;
  out.position = HIDDEN;
  let small = isSmall(edges);
  let size = select(u.size.z, u.row1.w, out.shape <= ${MarkerShape.SELECTED_POINT}u);
  let isPosition = out.shape == ${MarkerShape.POSITION}u;
  if (size <= 0.0 && !isPosition) || (small && shape < ${MarkerShape.FIRST}u) { return out; }
  let reach = select(size * 0.5, size + u.row0.w, isPosition) + 0.5;
  out.offset = (vec2<f32>(f32(index & 1u), f32(index >> 1u)) * 2.0 - 1.0) * reach;
  out.position = toClip(toPixels(select(positions.xy, positions.zw, small)) + out.offset);
  return out;
}

// Returns how much of the pixel is within this distance:
fn getCoverage(distance: f32, reach: f32) -> f32 {
  return clamp(reach + 0.5 - abs(distance), 0.0, 1.0);
}

fn getSquareCoverage(offset: vec2<f32>, half: f32) -> f32 {
  return getCoverage(offset.x, half) * getCoverage(offset.y, half);
}

@fragment
fn markerFragment(in: MarkerOut) -> @location(0) vec4<f32> {
  let ratio = u.row0.w;
  let handle = u.size.z * 0.5;
  let distance = length(in.offset);
  switch in.shape {
    case ${MarkerShape.POINT}u: {
      let half = u.row1.w * 0.5;
      let color = in.color * getSquareCoverage(in.offset, half);
      // The white square inside is 1px smaller on all sides, see drawPoint():
      let inner = select(0.0, getSquareCoverage(in.offset, half - ratio), half > ratio);
      return color * (1.0 - inner) + vec4<f32>(inner);
    }
    case ${MarkerShape.SELECTED_POINT}u: {
      return in.color * getSquareCoverage(in.offset, u.row1.w * 0.5);
    }
    case ${MarkerShape.CORNER}u: {
      return in.color * getSquareCoverage(in.offset, handle);
    }
    case ${MarkerShape.HANDLE}u: {
      return in.color * getCoverage(distance, handle);
    }
    default: {
      // A circle with four lines, see CanvasSelectionTarget#addPosition():
      let across = min(abs(in.offset.x), abs(in.offset.y));
      let along = max(abs(in.offset.x), abs(in.offset.y));
      let end = u.size.z + ratio;
      let line = getCoverage(across, ratio * 0.5)
        * getCoverage(along - (handle + end) * 0.5, (end - handle) * 0.5);
      return in.color * max(getCoverage(distance - handle, ratio * 0.5), line);
    }
  }
}
`;
/**
 * Draws a packed selection over the picture of the {@link WebGpuPipeline}.
 */
export class SelectionPipeline {
    #device;
    #format;
    #curves = null;
    #markers = null;
    #uniformBuffer = null;
    #curveBuffer = null;
    #markerBuffer = null;
    #uniforms = new ArrayBuffer((UNIFORM_FLOATS + SIZE_CLASS_COUNT) * 4);
    #selection = null;
    constructor(device, format) {
        this.#device = device;
        this.#format = format;
    }
    upload(selection) {
        this.#selection = selection;
        // All that is selected has markers, but empty paths, which don't show:
        if (selection?.markers.length) {
            if (!this.#uniformBuffer) {
                this.#createPipelines();
            }
            this.#curveBuffer = this.#write(this.#curveBuffer, selection.curves);
            this.#markerBuffer = this.#write(this.#markerBuffer, selection.markers);
        }
    }
    draw(encoder, view, viewMatrix, pixelRatio, width, height) {
        const selection = this.#selection;
        if (selection?.markers.length) {
            const { classCounts, handleSize, segmentSize } = selection;
            const [a, b, c, d, tx, ty] = viewMatrix.map(value => value * pixelRatio);
            const pieces = new Uint32Array(this.#uniforms, UNIFORM_FLOATS * 4);
            const scale = hypot(a, b, c, d);
            for (let i = 0; i < SIZE_CLASS_COUNT; i++) {
                pieces[i] = getCurvePieces(i, scale);
            }
            new Float32Array(this.#uniforms, 0, UNIFORM_FLOATS).set([
                ...[a, c, tx, pixelRatio],
                ...[b, d, ty, segmentSize * pixelRatio],
                ...[width, height, handleSize * pixelRatio, 0]
            ]);
            this.#device.queue.writeBuffer(this.#uniformBuffer, 0, this.#uniforms);
            const pass = encoder.beginRenderPass({
                colorAttachments: [{ view, loadOp: 'load', storeOp: 'store' }]
            });
            pass.setPipeline(this.#curves.pipeline);
            pass.setBindGroup(0, this.#curves.bindGroup);
            pass.setVertexBuffer(0, this.#curveBuffer);
            let start = 0;
            for (let i = 0; i < SIZE_CLASS_COUNT; i++) {
                const count = classCounts[i];
                if (count) {
                    pass.draw((pieces[i] + 1) * 2, count, 0, start);
                    start += count;
                }
            }
            pass.setPipeline(this.#markers.pipeline);
            pass.setBindGroup(0, this.#markers.bindGroup);
            pass.setVertexBuffer(0, this.#markerBuffer);
            pass.draw(4, selection.markers.length / MARKER_STRIDE);
            pass.end();
        }
    }
    destroy() {
        this.#uniformBuffer?.destroy();
        this.#curveBuffer?.destroy();
        this.#markerBuffer?.destroy();
    }
    #createPipelines() {
        const device = this.#device;
        const module = device.createShaderModule({ code: SHADER_SELECTION });
        const buffer = device.createBuffer({
            size: this.#uniforms.byteLength,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });
        const component = {
            srcFactor: 'one',
            dstFactor: 'one-minus-src-alpha'
        };
        const createPart = (name, stride, attributes) => {
            const pipeline = device.createRenderPipeline({
                layout: 'auto',
                vertex: {
                    module,
                    entryPoint: `${name}Vertex`,
                    buffers: [
                        {
                            arrayStride: stride * 4,
                            stepMode: 'instance',
                            attributes: attributes.map(([offset, format], i) => ({
                                shaderLocation: i,
                                offset: offset * 4,
                                format
                            }))
                        }
                    ]
                },
                fragment: {
                    module,
                    entryPoint: `${name}Fragment`,
                    targets: [
                        {
                            format: this.#format,
                            blend: { color: component, alpha: component }
                        }
                    ]
                },
                primitive: { topology: 'triangle-strip' }
            });
            const bindGroup = device.createBindGroup({
                layout: pipeline.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: { buffer } }]
            });
            return { pipeline, bindGroup };
        };
        this.#uniformBuffer = buffer;
        this.#curves = createPart('curve', CURVE_STRIDE, [
            [0, 'float32x4'],
            [4, 'float32x4'],
            [8, 'float32x4'],
            [12, 'unorm8x4'],
            [13, 'uint32']
        ]);
        this.#markers = createPart('marker', MARKER_STRIDE, [
            [0, 'float32x4'],
            [4, 'float32x4'],
            [8, 'unorm8x4'],
            [9, 'uint32']
        ]);
    }
    #write(buffer, data) {
        if (!buffer || data.byteLength > buffer.size) {
            buffer?.destroy();
            buffer = this.#device.createBuffer({
                size: ceil(data.length * 1.25) * 4 || 4,
                usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST
            });
        }
        this.#device.queue.writeBuffer(buffer, 0, data);
        return buffer;
    }
}
