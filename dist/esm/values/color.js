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
// The names of the components of each color type, by their indices:
export const colorTypes = {
    gray: ['gray'],
    rgb: ['red', 'green', 'blue'],
    hsb: ['hue', 'saturation', 'brightness'],
    hsl: ['hue', 'saturation', 'lightness'],
    gradient: ['gradient', 'origin', 'destination', 'highlight', 'aspect'],
    pattern: ['pattern', 'matrix']
};
// Converts the components of a color of one type to another:
export function convertColor(type, components, toType) {
    const converter = converters[`${type}-${toType}`];
    return type === toType
        ? components.slice()
        : converter
            ? converter(...components)
            : // Convert to and from rgb if no direct converter exists
                converters[`rgb-${toType}`](...converters[`${type}-rgb`](...components));
}
// Parses a color in CSS hex, rgb() or hsl() syntax, with any alpha as its
// fourth component, or null for other strings such as names:
export function parseCSSColor(string) {
    let match = (string.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/i) ||
        string.match(/^#([\da-f])([\da-f])([\da-f])([\da-f])?$/i));
    let type = 'rgb';
    let components;
    if (match) {
        // Hex with optional alpha channel:
        const amount = match[4] ? 4 : 3;
        components = new Array(amount);
        for (let i = 0; i < amount; i++) {
            const value = match[i + 1];
            components[i] = (parseInt(value.length === 1 ? value + value : value, 16) / 255);
        }
    }
    else if ((match = string.match(/^(rgb|hsl)a?\((.*)\)$/))) {
        // RGB / RGBA or HSL / HSLA
        type = match[1];
        const parts = match[2].trim().split(/[,\s]+/g);
        const isHSL = type === 'hsl';
        components = [];
        for (let i = 0, l = Math.min(parts.length, 4); i < l; i++) {
            const part = parts[i];
            // Use `parseFloat()` instead of `+value` to parse '\d+%' to float for
            // HSL:
            let value = parseFloat(part);
            if (isHSL) {
                if (i === 0) {
                    // handle 'deg', 'turn', 'rad' 'grad':
                    const unit = part.match(/([a-z]*)$/)[1];
                    value *= {
                        turn: 360,
                        rad: 180 / Math.PI,
                        grad: 0.9 // 360 / 400
                    }[unit] || 1;
                }
                else if (i < 3) {
                    // Percentages to 0..1
                    value /= 100;
                }
            }
            else if (i < 3) {
                // RGB color values to 0..1
                value /= /%$/.test(part) ? 100 : 255;
            }
            components[i] = value;
        }
    }
    else {
        return null;
    }
    return [type, components];
}
// For hsb-rgb conversion, used to look up the right parameters in the values
// array.
const hsbIndices = [
    [0, 3, 1], // 0
    [2, 0, 1], // 1
    [1, 0, 3], // 2
    [1, 2, 0], // 3
    [3, 1, 0], // 4
    [0, 1, 2] // 5
];
// Returns the hue of the RGB components in degrees, from their maximum and its
// distance to their minimum:
function getHue(r, g, b, max, delta) {
    return delta === 0
        ? 0
        : 60 * (max === r
            ? (g - b) / delta + (g < b ? 6 : 0)
            : max === g
                ? (b - r) / delta + 2
                : (r - g) / delta + 4);
}
// Calling convention for converters: The components are passed as an
// arguments list, and returned as an array. alpha is left out, because the
// conversion does not change it.
const converters = {
    'rgb-hsb'(r, g, b) {
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        return [getHue(r, g, b, max, delta), max === 0 ? 0 : delta / max, max];
    },
    'hsb-rgb'(h, s, b) {
        // Scale h to 0..6 with modulo for negative values too
        h = (((h / 60) % 6) + 6) % 6;
        const i = Math.floor(h); // 0..5
        const f = h - i;
        const indices = hsbIndices[i];
        const v = [
            b, // b, index 0
            b * (1 - s), // p, index 1
            b * (1 - s * f), // q, index 2
            b * (1 - s * (1 - f)) // t, index 3
        ];
        return [v[indices[0]], v[indices[1]], v[indices[2]]];
    },
    // HSL code is based on:
    // http://mjijackson.com/2008/02/rgb-to-hsl-and-rgb-to-hsv-color-model-conversion-algorithms-in-javascript
    'rgb-hsl'(r, g, b) {
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        const achromatic = delta === 0;
        const h = getHue(r, g, b, max, delta);
        const l = (max + min) / 2;
        const s = achromatic
            ? 0
            : l < 0.5
                ? delta / (max + min)
                : delta / (2 - max - min);
        return [h, s, l];
    },
    'hsl-rgb'(h, s, l) {
        // Scale h to 0..1 with modulo for negative values too
        h = (((h / 360) % 1) + 1) % 1;
        if (s === 0) {
            return [l, l, l];
        }
        const t3s = [h + 1 / 3, h, h - 1 / 3];
        const t2 = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const t1 = 2 * l - t2;
        const c = [];
        for (let i = 0; i < 3; i++) {
            let t3 = t3s[i];
            if (t3 < 0) {
                t3 += 1;
            }
            if (t3 > 1) {
                t3 -= 1;
            }
            c[i] =
                6 * t3 < 1
                    ? t1 + (t2 - t1) * 6 * t3
                    : 2 * t3 < 1
                        ? t2
                        : 3 * t3 < 2
                            ? t1 + (t2 - t1) * ((2 / 3) - t3) * 6
                            : t1;
        }
        return c;
    },
    'rgb-gray'(r, g, b) {
        // Using the standard NTSC conversion formula that is used for calculating
        // the effective luminance of an RGB color:
        // http://www.mathworks.com/support/solutions/en/data/1-1ASCU/index.html?solution=1-1ASCU
        return [r * 0.2989 + g * 0.587 + b * 0.114];
    },
    'gray-rgb'(g) {
        return [g, g, g];
    },
    'gray-hsb'(g) {
        return [0, 0, g];
    },
    'gray-hsl'(g) {
        // Grays have equal maximum and minimum, so their lightness is their
        // brightness:
        return [0, 0, g];
    },
    // Gradients and patterns don't convert to other types, but this lets their
    // component accessors and operators read the components as undefined:
    'gradient-rgb'( /* gradient */) {
        return [];
    },
    'rgb-gradient'( /* r, g, b */) {
        return [];
    },
    'pattern-rgb'( /* pattern */) {
        return [];
    },
    'rgb-pattern'( /* r, g, b */) {
        return [];
    }
};
