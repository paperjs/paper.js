/*!
 * Paper.js v1.0.0-rc.1 - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 *
 * Date: Mon Dec 7 23:09:59 2026 +0100
 */
var paper = (function() {

//#region \0rolldown/runtime.js
	var __defProp = Object.defineProperty;
	var __exportAll = (all, no_symbols) => {
		let target = {};
		for (var name in all) {
			__defProp(target, name, {
				get: all[name],
				enumerable: true
			});
		}
		if (!no_symbols) {
			__defProp(target, Symbol.toStringTag, { value: "Module" });
		}
		return target;
	};

//#endregion
//#region src/constants.ts
/**
	* The flags that describe what has changed in an item, as reported by
	* {@link Project#takeChanges()}. They are bit flags that can be combined.
	*/
	const ChangeFlag = {
		/**
		* Anything affecting the appearance of an item, including GEOMETRY,
		* STROKE, STYLE and ATTRIBUTE (except for the invisible ones: locked, name)
		*
		* @property
		*/
		APPEARANCE: 1,
		/**
		* A change in the item's children
		*
		* @property
		*/
		CHILDREN: 2,
		/**
		* A change of the item's place in the scene graph (removed, inserted,
		* moved)
		*
		* @property
		*/
		INSERTION: 4,
		/**
		* Item geometry (path, bounds)
		*
		* @property
		*/
		GEOMETRY: 8,
		/**
		* The item's matrix has changed
		*
		* @property
		*/
		MATRIX: 16,
		/**
		* Only segment(s) have changed, and affected curves have already been
		* notified. This is to implement an optimization in _changed() calls
		*
		* @property
		*/
		SEGMENTS: 32,
		/**
		* Stroke geometry (excluding color)
		*
		* @property
		*/
		STROKE: 64,
		/**
		* Fill style or stroke color / dash
		*
		* @property
		*/
		STYLE: 128,
		/**
		* Item attributes: visible, blendMode, locked, name, opacity, clipMask ...
		*
		* @property
		*/
		ATTRIBUTE: 256,
		/**
		* Text content
		*
		* @property
		*/
		CONTENT: 512,
		/**
		* Raster pixels
		*
		* @property
		*/
		PIXELS: 1024,
		/**
		* Clipping in one of the child items
		*
		* @property
		*/
		CLIPPING: 2048,
		/**
		* The view has been transformed
		*
		* @property
		*/
		VIEW: 4096
	};
	const Change = {
		CHILDREN: ChangeFlag.CHILDREN | ChangeFlag.GEOMETRY | ChangeFlag.APPEARANCE,
		INSERTION: ChangeFlag.INSERTION | ChangeFlag.APPEARANCE,
		GEOMETRY: ChangeFlag.GEOMETRY | ChangeFlag.APPEARANCE,
		MATRIX: ChangeFlag.MATRIX | ChangeFlag.GEOMETRY | ChangeFlag.APPEARANCE,
		SEGMENTS: ChangeFlag.SEGMENTS | ChangeFlag.GEOMETRY | ChangeFlag.APPEARANCE,
		STROKE: ChangeFlag.STROKE | ChangeFlag.STYLE | ChangeFlag.APPEARANCE,
		STYLE: ChangeFlag.STYLE | ChangeFlag.APPEARANCE,
		ATTRIBUTE: ChangeFlag.ATTRIBUTE | ChangeFlag.APPEARANCE,
		CONTENT: ChangeFlag.CONTENT | ChangeFlag.GEOMETRY | ChangeFlag.APPEARANCE,
		PIXELS: ChangeFlag.PIXELS | ChangeFlag.APPEARANCE,
		VIEW: ChangeFlag.VIEW | ChangeFlag.APPEARANCE
	};
	const ItemSelection = {
		ITEM: 1,
		BOUNDS: 2,
		POSITION: 4,
		STROKE_BOUNDS: 8
	};
	const SegmentSelection = {
		POINT: 1,
		HANDLE_IN: 2,
		HANDLE_OUT: 4,
		ALL: 7
	};

//#endregion
//#region src/util/object.ts
	function isPlainObject(arg) {
		const ctor = arg?.constructor;
		return !!ctor && (ctor === Object || ctor.name === "Object");
	}
	/**
	* Checks if two values or objects are equal to each other, by using their
	* equals() methods if available, and also comparing elements of arrays and
	* properties of objects.
	*/
	function equals(obj1, obj2) {
		if (obj1 === obj2) return true;
		if (obj1?.equals) return obj1.equals(obj2);
		if (obj2?.equals) return obj2.equals(obj1);
		if (obj1 && obj2 && typeof obj1 === "object" && typeof obj2 === "object") {
			if (Array.isArray(obj1) && Array.isArray(obj2)) {
				let { length } = obj1;
				if (length !== obj2.length) return false;
				while (length--) if (!equals(obj1[length], obj2[length])) return false;
			} else {
				const keys = Object.keys(obj1);
				if (keys.length !== Object.keys(obj2).length) return false;
				for (const key of keys) if (!(Object.hasOwn(obj2, key) && equals(obj1[key], obj2[key]))) return false;
			}
			return true;
		}
		return false;
	}
	/**
	* Creates a shallow copy of an object, array or instance, keeping its class.
	*/
	function clone(obj) {
		return Object.assign(new obj.constructor(), obj);
	}
	/**
	* Defines the members of the source on the target the way a class body does:
	* not enumerable unless asked for, and with accessors copied rather than
	* evaluated.
	*/
	function inject(target, source, { enumerable = false } = {}) {
		const descriptors = Object.getOwnPropertyDescriptors(source);
		for (const descriptor of Object.values(descriptors)) descriptor.enumerable = enumerable;
		return Object.defineProperties(target, descriptors);
	}

//#endregion
//#region src/util/list.ts
/**
	* Utility function for pushing a large amount of items to an array.
	*/
	function push(list, items) {
		const itemsLength = items.length;
		if (itemsLength < 4096) list.push(...items);
		else {
			const startLength = list.length;
			list.length += itemsLength;
			for (let i = 0; i < itemsLength; i++) list[startLength + i] = items[i];
		}
		return list;
	}
	/**
	* Utility function for adding and removing items from a list of which each
	* entry keeps a reference to its index in the list in the private _index
	* property. Used for PaperScope#projects and Item#children.
	*/
	function splice(list, items, index, remove) {
		const amount = items?.length ?? 0;
		const append = index === void 0;
		index = append ? list.length : index;
		if (index > list.length) index = list.length;
		for (let i = 0; i < amount; i++) items[i]._index = index + i;
		if (append) {
			push(list, items);
			return [];
		} else {
			const args = [index, remove];
			if (items) push(args, items);
			const removed = list.splice(...args);
			for (const item of removed) item._index = void 0;
			for (let i = index + amount, l = list.length; i < l; i++) list[i]._index = i;
			return removed;
		}
	}
	/**
	* Utility function for looking up items of a list by name, as in
	* `list[name]`. The first item with a name wins, the others wait in the
	* `named` lookup to take over when it is removed. Used for Item#children and
	* Path#segments.
	*/
	function addNamed(list, named, name, item) {
		(named[name] ??= []).push(item);
		if (!(name in list)) list[name] = item;
	}
	/**
	* Removes the named reference to an item added by addNamed().
	*/
	function removeNamed(list, named, name, item) {
		const namedArray = named[name];
		const index = namedArray?.indexOf(item) ?? -1;
		if (index !== -1) {
			if (list[name] === item) delete list[name];
			namedArray.splice(index, 1);
			if (namedArray.length) list[name] = namedArray[0];
			else delete named[name];
		}
	}

//#endregion
//#region src/util/string.ts
/**
	* Capitalizes the passed string: hello world -> Hello World
	*/
	function capitalize(str) {
		return str.replace(/\b[a-z]/g, (match) => match.toUpperCase());
	}
	/**
	* Camelizes the passed hyphenated string: caps-lock -> capsLock
	*/
	function camelize(str) {
		return str.replace(/-(.)/g, (match, chr) => chr.toUpperCase());
	}
	/**
	* Converts camelized strings to hyphenated ones: CapsLock -> caps-lock
	*/
	function hyphenate(str) {
		return str.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
	}

//#endregion
//#region src/util/numerical.ts
	var numerical_exports = /* @__PURE__ */ __exportAll({
		ANGULAR_EPSILON: () => ANGULAR_EPSILON,
		CURVETIME_EPSILON: () => CURVETIME_EPSILON,
		EPSILON: () => EPSILON,
		GEOMETRIC_EPSILON: () => GEOMETRIC_EPSILON,
		KAPPA: () => KAPPA,
		MACHINE_EPSILON: () => MACHINE_EPSILON,
		TRIGONOMETRIC_EPSILON: () => TRIGONOMETRIC_EPSILON,
		clamp: () => clamp,
		findRoot: () => findRoot$1,
		findSignChange: () => findSignChange,
		gauss: () => gauss,
		getEpsilon: () => getEpsilon,
		integrate: () => integrate,
		isMachineZero: () => isMachineZero,
		isZero: () => isZero,
		solveBernstein: () => solveBernstein,
		solveCubic: () => solveCubic,
		solveQuadratic: () => solveQuadratic,
		solveQuartic: () => solveQuartic
	});
	const kronrodNodes = [
		0,
		.20778495500789848,
		.4058451513773972,
		.5860872354676911,
		.7415311855993945,
		.8648644233597691,
		.9491079123427585,
		.9914553711208126
	];
	const kronrodWeights = [
		.20948214108472782,
		.20443294007529889,
		.19035057806478542,
		.1690047266392679,
		.14065325971552592,
		.10479001032225019,
		.06309209262997856,
		.022935322010529224
	];
	const gaussWeights = [
		.4179591836734694,
		.3818300505051189,
		.27970539148927664,
		.1294849661688697
	];
	const { abs: abs$8, sqrt, pow, log2 } = Math;
	function getKronrod(f, a, b) {
		const A = (b - a) * .5;
		const B = A + a;
		let fx = f(B);
		let kronrod = kronrodWeights[0] * fx;
		let gauss = gaussWeights[0] * fx;
		for (let i = 1; i < 8; i++) {
			const Ax = A * kronrodNodes[i];
			fx = f(B + Ax) + f(B - Ax);
			kronrod += kronrodWeights[i] * fx;
			if (!(i & 1)) gauss += gaussWeights[i >> 1] * fx;
		}
		return [A * kronrod, abs$8(A * (kronrod - gauss))];
	}
	function refineIntegral(f, a, b, estimate, tolerance) {
		const m = (a + b) * .5;
		return estimate[1] <= tolerance || m === a || m === b ? estimate[0] : refineIntegral(f, a, m, getKronrod(f, a, m), tolerance) + refineIntegral(f, m, b, getKronrod(f, m, b), tolerance);
	}
	/**
	* Returns a number whose value is clamped by the given range.
	*
	* @param value the value to be clamped
	* @param min the lower boundary of the range
	* @param max the upper boundary of the range
	* @return a number in the range of [min, max]
	*/
	function clamp(value, min, max) {
		return value < min ? min : value > max ? max : value;
	}
	function getDiscriminant(a, b, c) {
		function split(v) {
			const x = v * 134217729;
			const hi = v - x + x;
			return [hi, v - hi];
		}
		let D = b * b - a * c;
		const E = b * b + a * c;
		if (abs$8(D) * 3 < E) {
			const ad = split(a);
			const bd = split(b);
			const cd = split(c);
			const p = b * b;
			const dp = bd[0] * bd[0] - p + 2 * bd[0] * bd[1] + bd[1] * bd[1];
			const q = a * c;
			const dq = ad[0] * cd[0] - q + ad[0] * cd[1] + ad[1] * cd[0] + ad[1] * cd[1];
			D = p - q + (dp - dq);
		}
		return D;
	}
	const minNorm = 1e-8;
	const maxNorm = 1e8;
	function getNormalizationFactor(...values) {
		const norm = Math.max(...values);
		return norm && (norm < minNorm || norm > maxNorm) ? pow(2, -Math.round(log2(norm))) : 0;
	}
	/**
	* A very small absolute value used to check if a value is very close to
	* zero. The value should be large enough to offset any floating point
	* noise, but small enough to be meaningful in computation in a nominal
	* range (see MACHINE_EPSILON).
	*
	* http://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html
	* http://www.cs.berkeley.edu/~wkahan/Math128/Cubic.pdf
	*/
	const EPSILON = 1e-12;
	/**
	* The machine epsilon for a double precision (Javascript Number) is
	* 2.220446049250313e-16. (try this in the js console:
	*     (function(){ for (var e = 1; 1 < 1+e/2;) e/=2; return e }())
	*
	* The constant MACHINE_EPSILON here refers to the constants δ and ε
	* such that, the error introduced by addition, multiplication on a
	* 64bit float (js Number) will be less than δ and ε. That is to say,
	* for all X and Y representable by a js Number object, S and P be their
	* 'exact' sum and product respectively, then
	* |S - (x+y)| <= δ|S|, and |P - (x*y)| <= ε|P|.
	* This amounts to about half of the actual machine epsilon.
	*/
	const MACHINE_EPSILON = 112e-18;
	/**
	* The epsilon to be used when handling curve-time parameters. This
	* cannot be smaller, because errors add up to around 2e-7 in the bezier
	* fat-line clipping code as a result of recursive sub-division.
	*/
	const CURVETIME_EPSILON = 1e-8;
	/**
	* The epsilon to be used when performing "geometric" checks, such as
	* distances between points and lines.
	*/
	const GEOMETRIC_EPSILON = 1e-7;
	/**
	* The epsilon to be used when performing "trigonometric" checks, such
	* as examining cross products to check for collinearity.
	*/
	const TRIGONOMETRIC_EPSILON = 1e-8;
	/**
	* The epsilon to be used when performing angular checks in degrees,
	* e.g. in `arcTo()`.
	*/
	const ANGULAR_EPSILON = 1e-5;
	/**
	* Kappa is the value which which to scale the curve handles when
	* drawing a circle with bezier curves.
	*
	* http://whizkidtech.redprince.net/bezier/circle/kappa/
	*/
	const KAPPA = 4 * (sqrt(2) - 1) / 3;
	/**
	* Returns the tolerance for comparing coordinates up to the given
	* magnitude: EPSILON or the optional epsilon if larger, or
	* two units in the last place where that is below the resolution of
	* the coordinates, so that touching values still compare as touching
	* (#1940).
	*/
	function getEpsilon(magnitude, epsilon) {
		return Math.max(EPSILON, magnitude * 4 * MACHINE_EPSILON, epsilon || 0);
	}
	/**
	* Checks if the value is 0, within a tolerance defined by
	* EPSILON.
	*/
	function isZero(value) {
		return value >= -1e-12 && value <= 1e-12;
	}
	function isMachineZero(value) {
		return value >= -112e-18 && value <= 112e-18;
	}
	/**
	* Adaptive Gauss-Kronrod Numerical Integration, to the tolerance
	* relative to the integral.
	*/
	function integrate(f, a, b, tolerance) {
		const estimate = getKronrod(f, a, b);
		return refineIntegral(f, a, b, estimate, abs$8(estimate[0]) * tolerance);
	}
	/**
	* Gauss-Legendre Numerical Integration with 7 points, for integrands
	* that are known to be smooth enough for it.
	*/
	function gauss(f, a, b) {
		const A = (b - a) * .5;
		const B = A + a;
		let gauss = gaussWeights[0] * f(B);
		for (let i = 2; i < 8; i += 2) {
			const Ax = A * kronrodNodes[i];
			gauss += gaussWeights[i >> 1] * (f(B + Ax) + f(B - Ax));
		}
		return A * gauss;
	}
	/**
	* Root finding using Newton-Raphson Method combined with Bisection.
	*/
	function findRoot$1(f, df, x, a, b, n, tolerance) {
		for (let i = 0; i < n; i++) {
			const fx = f(x);
			const dx = fx / df(x);
			const nx = x - dx;
			if (abs$8(dx) < tolerance) {
				x = nx;
				break;
			}
			if (fx > 0) b = x;
			else a = x;
			x = nx > a && nx < b ? nx : (a + b) * .5;
		}
		return clamp(x, a, b);
	}
	/**
	* Finds where the function changes its sign between `a` and `b`, given
	* its values `fa` and `fb` of opposite signs there, with the ITP
	* method, which converges as fast as the secant method where it can,
	* and never more slowly than bisection. After kurbo's solve_itp():
	* https://github.com/linebender/kurbo/blob/main/kurbo/src/common.rs
	*
	* @param f the function
	* @param a the start of the interval
	* @param b the end of the interval
	* @param fa the value of the function at `a`
	* @param fb the value of the function at `b`
	* @param tolerance the width of the interval to narrow it to
	* @return the position of the sign change
	*/
	function findSignChange(f, a, b, fa, fb, tolerance) {
		const sign = fa < 0 ? 1 : -1;
		const steps = Math.max(Math.ceil(log2((b - a) / tolerance)) - 1, 0);
		let scaled = tolerance * Math.pow(2, steps + 1);
		const k1 = .2 / (b - a);
		fa *= sign;
		fb *= sign;
		while (b - a > 2 * tolerance) {
			const half = (a + b) / 2;
			const r = scaled - (b - a) / 2;
			const xf = (fb * a - fa * b) / (fb - fa);
			const sigma = half - xf;
			const delta = k1 * (b - a) * (b - a);
			const xt = delta <= abs$8(sigma) ? xf + (sigma < 0 ? -delta : delta) : half;
			const x = abs$8(xt - half) <= r ? xt : half - (sigma < 0 ? -r : r);
			const fx = sign * f(x);
			if (fx > 0) {
				b = x;
				fb = fx;
			} else if (fx < 0) {
				a = x;
				fa = fx;
			} else return x;
			scaled /= 2;
		}
		return (a + b) / 2;
	}
	/**
	* Solve a quadratic equation in a numerically robust manner;
	* given a quadratic equation ax² + bx + c = 0, find the values of x.
	*
	* References:
	*  Kahan W. - "To Solve a Real Cubic Equation"
	*  http://www.cs.berkeley.edu/~wkahan/Math128/Cubic.pdf
	*  Blinn J. - "How to solve a Quadratic Equation"
	*  Harikrishnan G.
	*  https://gist.github.com/hkrish/9e0de1f121971ee0fbab281f5c986de9
	*
	* @param a the quadratic term
	* @param b the linear term
	* @param c the constant term
	* @param roots the array to store the roots in
	* @param min the lower bound of the allowed roots
	* @param max the upper bound of the allowed roots
	* @return the number of real roots found, or -1 if there are
	* infinite solutions
	*
	* @author Harikrishnan Gopalakrishnan <hari.exeption@gmail.com>
	*/
	function solveQuadratic(a, b, c, roots, min, max) {
		let x1;
		let x2 = Infinity;
		if (abs$8(a) < 1e-12) {
			if (abs$8(b) < 1e-12) return abs$8(c) < 1e-12 ? -1 : 0;
			x1 = -c / b;
		} else {
			b *= -.5;
			let D = getDiscriminant(a, b, c);
			if (D && abs$8(D) < 112e-18) {
				const f = getNormalizationFactor(abs$8(a), abs$8(b), abs$8(c));
				if (f) {
					a *= f;
					b *= f;
					c *= f;
					D = getDiscriminant(a, b, c);
				}
			}
			if (D >= -112e-18) {
				const Q = D < 0 ? 0 : sqrt(D);
				const R = b + (b < 0 ? -Q : Q);
				if (R === 0) {
					x1 = c / a;
					x2 = -x1;
				} else {
					x1 = R / a;
					x2 = c / R;
				}
			}
		}
		let count = 0;
		const boundless = min == null || max == null;
		if (isFinite(x1) && (boundless || x1 > min - 1e-12 && x1 < max + 1e-12)) roots[count++] = boundless ? x1 : clamp(x1, min, max);
		if (x2 !== x1 && isFinite(x2) && (boundless || x2 > min - 1e-12 && x2 < max + 1e-12)) roots[count++] = boundless ? x2 : clamp(x2, min, max);
		return count;
	}
	/**
	* Solve a cubic equation, using numerically stable methods,
	* given an equation of the form ax³ + bx² + cx + d = 0.
	*
	* This algorithm avoids the trigonometric/inverse trigonometric
	* calculations required by the "Italins"' formula. Cardano's method
	* works well enough for exact computations, this method takes a
	* numerical approach where the double precision error bound is kept
	* very low.
	*
	* References:
	*  Kahan W. - "To Solve a Real Cubic Equation"
	*   http://www.cs.berkeley.edu/~wkahan/Math128/Cubic.pdf
	*  Harikrishnan G.
	*  https://gist.github.com/hkrish/9e0de1f121971ee0fbab281f5c986de9
	*
	* W. Kahan's paper contains inferences on accuracy of cubic
	* zero-finding methods. Also testing methods for robustness.
	*
	* @param a the cubic term (x³ term)
	* @param b the quadratic term (x² term)
	* @param c the linear term (x term)
	* @param d the constant term
	* @param roots the array to store the roots in
	* @param min the lower bound of the allowed roots
	* @param max the upper bound of the allowed roots
	* @return the number of real roots found, or -1 if there are
	* infinite solutions
	*
	* @author Harikrishnan Gopalakrishnan <hari.exeption@gmail.com>
	*/
	function solveCubic(a, b, c, d, roots, min, max) {
		const f = getNormalizationFactor(abs$8(a), abs$8(b), abs$8(c), abs$8(d));
		let x;
		let b1;
		let c2;
		let qd;
		let q;
		if (f) {
			a *= f;
			b *= f;
			c *= f;
			d *= f;
		}
		function evaluate(x0) {
			x = x0;
			const tmp = a * x;
			b1 = tmp + b;
			c2 = b1 * x + c;
			qd = (tmp + b1) * x + c2;
			q = c2 * x + d;
		}
		if (abs$8(a) < 1e-12) {
			a = b;
			b1 = c;
			c2 = d;
			x = Infinity;
		} else if (abs$8(d) < 1e-12) {
			b1 = b;
			c2 = c;
			x = 0;
		} else {
			evaluate(-(b / a) / 3);
			const t = q / a;
			const r = pow(abs$8(t), 1 / 3);
			const s = t < 0 ? -1 : 1;
			const td = -qd / a;
			const rd = td > 0 ? 1.324717957244746 * Math.max(r, sqrt(td)) : r;
			let x0 = x - s * rd;
			if (x0 !== x) {
				do {
					evaluate(x0);
					x0 = qd === 0 ? x : x - q / qd / 1.0000000000000002;
				} while (s * x0 > s * x);
				if (abs$8(a) * x * x > abs$8(d / x)) {
					c2 = -d / x;
					b1 = (c2 - c) / x;
				}
			}
		}
		let count = solveQuadratic(a, b1, c2, roots, min, max);
		const boundless = min == null || max == null;
		if (isFinite(x) && (count === 0 || count > 0 && x !== roots[0] && x !== roots[1]) && (boundless || x > min - 1e-12 && x < max + 1e-12)) roots[count++] = boundless ? x : clamp(x, min, max);
		return count;
	}
	/**
	* Solves a quartic equation of the form ax⁴ + bx³ + cx² + dx + e = 0, by
	* Ferrari's method: A root of the resolvent cubic splits the depressed
	* quartic into two quadratics. The roots are refined by Newton's method on
	* the quartic, as the method loses digits where they lie close together.
	*
	* @param a the quartic term (x⁴ term)
	* @param b the cubic term (x³ term)
	* @param c the quadratic term (x² term)
	* @param d the linear term (x term)
	* @param e the constant term
	* @param roots the array to store the roots in
	* @param min the lower bound of the allowed roots
	* @param max the upper bound of the allowed roots
	* @return the number of real roots found, or -1 if there are
	* infinite solutions
	*/
	function solveQuartic(a, b, c, d, e, roots, min, max) {
		if (abs$8(a) < 1e-12 * Math.max(abs$8(b), abs$8(c), abs$8(d), abs$8(e))) return solveCubic(b, c, d, e, roots, min, max);
		b /= a;
		c /= a;
		d /= a;
		e /= a;
		const scale = Math.max(abs$8(b), sqrt(abs$8(c)), Math.cbrt(abs$8(d)), sqrt(sqrt(abs$8(e))));
		const xs = [];
		if (scale) {
			b /= scale;
			c /= scale * scale;
			d /= scale * scale * scale;
			e /= scale * scale * scale * scale;
			const b2 = b * b;
			const p = c - 3 * b2 / 8;
			const q = d - b * c / 2 + b2 * b / 8;
			const r = e - b * d / 4 + b2 * c / 16 - 3 * b2 * b2 / 256;
			const found = [];
			let m = 0;
			for (let i = 0, l = solveCubic(1, p, p * p / 4 - r, -q * q / 8, found); i < l; i++) m = Math.max(m, found[i]);
			if (m > 0) {
				const s = sqrt(2 * m);
				for (const sign of [1, -1]) for (let i = 0, l = solveQuadratic(1, -sign * s, p / 2 + m + sign * q / (2 * s), found); i < l; i++) xs.push(found[i] - b / 4);
			} else for (let i = 0, l = solveQuadratic(1, p, r, found); i < l; i++) if (found[i] > -1e-12) {
				const y = sqrt(Math.max(found[i], 0));
				xs.push(y - b / 4, -y - b / 4);
			}
		} else xs.push(0);
		let count = 0;
		const boundless = min == null || max == null;
		for (let x of xs) {
			for (let i = 0; i < 3; i++) {
				const slope = ((4 * x + 3 * b) * x + 2 * c) * x + d;
				if (slope) x -= ((((x + b) * x + c) * x + d) * x + e) / slope;
			}
			x *= scale;
			if (boundless || x > min - 1e-12 && x < max + 1e-12) roots[count++] = boundless ? x : clamp(x, min, max);
		}
		return count;
	}
	/**
	* Finds the roots in [0, 1] of a polynomial in Bernstein form, by
	* subdividing it until each part has at most one sign change among its
	* coefficients: A part without sign changes has no root, and a part
	* with one has exactly one, as the Bernstein form diminishes
	* variation. Coefficients within their rounding error count as zero:
	* A part with only such coefficients counts as one root, as does a
	* part narrower than the given width that may still have one.
	*
	* @param coefficients the Bernstein coefficients
	* @param errors the bounds of the rounding errors of the
	*     coefficients
	* @param roots the array to store the roots in
	* @param width the width of the parts in which a possible root
	*     counts as one
	* @return the number of roots found
	*/
	function solveBernstein(coefficients, errors, roots, width) {
		let count = 0;
		function subdivide(values, bounds) {
			const left = [];
			const right = [];
			const leftBounds = [];
			const rightBounds = [];
			const v = values.slice();
			const e = bounds.slice();
			for (let n = v.length; n > 0; n--) {
				left.push(v[0]);
				right.unshift(v[n - 1]);
				leftBounds.push(e[0]);
				rightBounds.unshift(e[n - 1]);
				for (let i = 0; i < n - 1; i++) {
					v[i] = (v[i] + v[i + 1]) / 2;
					e[i] = (e[i] + e[i + 1]) / 2 + MACHINE_EPSILON * abs$8(v[i]);
				}
			}
			return [
				left,
				right,
				leftBounds,
				rightBounds
			];
		}
		function evaluate(values, t) {
			const v = values.slice();
			for (let n = v.length - 1; n > 0; n--) for (let i = 0; i < n; i++) v[i] = v[i] + (v[i + 1] - v[i]) * t;
			return v[0];
		}
		function solve(values, bounds, from, to) {
			let changes = 0;
			let zeros = 0;
			let sign = 0;
			for (let i = 0, l = values.length; i < l; i++) {
				const value = values[i];
				if (abs$8(value) <= bounds[i]) zeros++;
				else {
					const s = value > 0 ? 1 : -1;
					if (sign && s !== sign) changes++;
					sign = s;
				}
			}
			if (zeros === values.length || (changes || zeros) && to - from <= width) roots[count++] = (from + to) / 2;
			else if (changes === 1 && !zeros) {
				let a = 0;
				let b = 1;
				const isNegative = values[0] < 0;
				while (from + (to - from) * a < from + (to - from) * b && (a + b) / 2 > a && (a + b) / 2 < b) {
					const t = (a + b) / 2;
					if (evaluate(values, t) < 0 === isNegative) a = t;
					else b = t;
				}
				roots[count++] = from + (to - from) * (a + b) / 2;
			} else if (changes || zeros) {
				const parts = subdivide(values, bounds);
				const middle = (from + to) / 2;
				solve(parts[0], parts[2], from, middle);
				solve(parts[1], parts[3], middle, to);
			}
		}
		solve(coefficients, errors, 0, 1);
		return count;
	}

//#endregion
//#region src/util/collisions.ts
/**
	* Finds collisions between axis aligned bounding boxes of items.
	*
	* This function takes the bounds of all items in the items1 and items2
	* arrays and calls findBoundsCollisions().
	*
	* @param items1 Array of items for which collisions should be
	*     found.
	* @param items2 Array of items  that the first array should be
	*     compared with. If not provided, collisions between items within
	*     the first array will be returned.
	* @param tolerance If provided, the tolerance will be added to
	*     all sides of each bounds when checking for collisions.
	* @return Array containing for the bounds at the same index in
	*     items1 an array of the indexes of colliding bounds in items2
	*/
	function findItemBoundsCollisions(items1, items2, tolerance) {
		function getBounds(items) {
			const bounds = new Array(items.length);
			for (let i = 0; i < items.length; i++) {
				const rect = items[i].bounds;
				bounds[i] = [
					rect.left,
					rect.top,
					rect.right,
					rect.bottom
				];
			}
			return bounds;
		}
		const bounds1 = getBounds(items1);
		return findBoundsCollisions(bounds1, !items2 || items2 === items1 ? bounds1 : getBounds(items2), tolerance);
	}
	/**
	* Finds collisions between curves bounds. For performance reasons this
	* uses broad bounds of the curve, which can be calculated much faster than
	* the actual bounds. Broad bounds guarantee to contain the full curve,
	* but they are usually larger than the actual bounds of a curve.
	*
	* This function takes the broad bounds of all curve values in the curves1
	* and curves2 arrays and calls findBoundsCollisions().
	*
	* @param curves1 Array of curve values for which collisions should
	*     be found.
	* @param curves2 Array of curve values that the first array
	*     should be compared with. If not provided, collisions between curve
	*     bounds within the first array will be returned.
	* @param tolerance If provided, the tolerance will be added to
	*     all sides of each bounds when checking for collisions.
	* @return Array containing for the bounds at the same index in
	*     curves1 an array of the indexes of colliding bounds in curves2
	*/
	function findCurveBoundsCollisions(curves1, curves2, tolerance) {
		function getBounds(curves) {
			const { min, max } = Math;
			const bounds = new Array(curves.length);
			for (let i = 0; i < curves.length; i++) {
				const v = curves[i];
				bounds[i] = [
					min(v[0], v[2], v[4], v[6]),
					min(v[1], v[3], v[5], v[7]),
					max(v[0], v[2], v[4], v[6]),
					max(v[1], v[3], v[5], v[7])
				];
			}
			return bounds;
		}
		const bounds1 = getBounds(curves1);
		return findBoundsCollisions(bounds1, !curves2 || curves2 === curves1 ? bounds1 : getBounds(curves2), tolerance);
	}
	/**
	* Finds collisions between two sets of bounding rectangles.
	*
	* The collision detection is implemented as a sweep and prune algorithm
	* with sweep either along the x or y axis (primary axis) and immediate
	* check on secondary axis for potential pairs.
	*
	* Each entry in the bounds arrays must be an array of length 4 with
	* x0, y0, x1, and y1 as the array elements.
	*
	* The returned array has the same length as bounds1. Each entry
	* contains an array with all indices of overlapping bounds of
	* bounds2 (or bounds1 if bounds2 is not provided) sorted
	* in ascending order.
	*
	* If the second bounds array parameter is null, collisions between bounds
	* within the first bounds array will be found. In this case the indexed
	* returned for each bounds will not contain the bounds' own index.
	*
	*
	* @param boundsA Array of bounds objects for which collisions
	*     should be found.
	* @param boundsB Array of bounds that the first array should
	*     be compared with. If not provided, collisions between bounds within
	*     the first array will be returned.
	* @param tolerance If provided, the tolerance will be added to
	*     all sides of each bounds when checking for collisions.
	* @param sweepVertical If true, the sweep is performed along
	*     the y-axis.
	* @return Array containing for the bounds at the same index in
	*     boundsA an array of the indexes of colliding bounds in boundsB
	*/
	function findBoundsCollisions(boundsA, boundsB, tolerance = 0, sweepVertical) {
		const self = !boundsB || boundsA === boundsB;
		const allBounds = self ? boundsA : boundsA.concat(boundsB);
		const lengthA = boundsA.length;
		const lengthAll = allBounds.length;
		function binarySearch(indices, coord, value) {
			let low = 0;
			let high = indices.length;
			while (low < high) {
				const middle = high + low >>> 1;
				if (allBounds[indices[middle]][coord] < value) low = middle + 1;
				else high = middle;
			}
			return low - 1;
		}
		const pri0 = sweepVertical ? 1 : 0;
		const pri1 = pri0 + 2;
		const sec0 = sweepVertical ? 0 : 1;
		const sec1 = sec0 + 2;
		const allIndicesByPri0 = new Array(lengthAll);
		for (let i = 0; i < lengthAll; i++) allIndicesByPri0[i] = i;
		allIndicesByPri0.sort((i1, i2) => allBounds[i1][pri0] - allBounds[i2][pri0]);
		const activeIndicesByPri1 = [];
		const allCollisions = new Array(lengthA);
		for (let i = 0; i < lengthAll; i++) {
			const currentIndex = allIndicesByPri0[i];
			const currentBounds = allBounds[currentIndex];
			const originalIndex = self ? currentIndex : currentIndex - lengthA;
			const isCurrentA = currentIndex < lengthA;
			const isCurrentB = self || !isCurrentA;
			const currentCollisions = isCurrentA ? [] : null;
			if (activeIndicesByPri1.length) {
				const pruneCount = binarySearch(activeIndicesByPri1, pri1, currentBounds[pri0] - tolerance) + 1;
				activeIndicesByPri1.splice(0, pruneCount);
				const currentSec1 = currentBounds[sec1];
				const currentSec0 = currentBounds[sec0];
				for (let j = 0; j < activeIndicesByPri1.length; j++) {
					const activeIndex = activeIndicesByPri1[j];
					const activeBounds = allBounds[activeIndex];
					const isActiveA = activeIndex < lengthA;
					const isActiveB = self || activeIndex >= lengthA;
					if ((isCurrentA && isActiveB || isCurrentB && isActiveA) && currentSec1 >= activeBounds[sec0] - tolerance && currentSec0 <= activeBounds[sec1] + tolerance) {
						if (currentCollisions && isActiveB) currentCollisions.push(self ? activeIndex : activeIndex - lengthA);
						if (isCurrentB && isActiveA) allCollisions[activeIndex].push(originalIndex);
					}
				}
			}
			if (currentCollisions) {
				if (boundsA === boundsB) currentCollisions.push(currentIndex);
				allCollisions[currentIndex] = currentCollisions;
			}
			if (activeIndicesByPri1.length) {
				const currentPri1 = currentBounds[pri1];
				const index = binarySearch(activeIndicesByPri1, pri1, currentPri1);
				activeIndicesByPri1.splice(index + 1, 0, currentIndex);
			} else activeIndicesByPri1.push(currentIndex);
		}
		for (const collisions of allCollisions) collisions?.sort((i1, i2) => i1 - i2);
		return allCollisions;
	}

//#endregion
//#region src/util/uid.ts
	let nextId = 1;
	const nextIdsByName = {};
	/**
	* Returns the next unique id, of the pool with the given name if there is
	* one, e.g. one per class, or else of the global pool.
	*
	* @private
	*/
	function getUID(name) {
		if (name) {
			nextIdsByName[name] ??= 1;
			return nextIdsByName[name]++;
		} else return nextId++;
	}

//#endregion
//#region src/util/Formatter.ts
/**
	* @private
	*/
	var Formatter = class Formatter {
		precision;
		multiplier;
		/**
		* @param precision the amount of fractional digits
		*/
		constructor(precision = 5) {
			this.precision = precision;
			this.multiplier = Math.pow(10, precision);
		}
		/**
		* Utility function for rendering numbers as strings at a precision of
		* up to the amount of fractional digits.
		*
		* @param value the number to be converted to a string
		*/
		number(value) {
			return this.precision < 16 ? Math.round(value * this.multiplier) / this.multiplier : value;
		}
		pair(value1, value2, separator) {
			return this.number(value1) + (separator || ",") + this.number(value2);
		}
		point(point, separator) {
			return this.number(point.x) + (separator || ",") + this.number(point.y);
		}
		size(size, separator) {
			return this.number(size.width) + (separator || ",") + this.number(size.height);
		}
		rectangle(rectangle, separator) {
			return this.point(rectangle, separator) + (separator || ",") + this.size(rectangle, separator);
		}
		static instance = new Formatter();
	};

//#endregion
//#region src/env.ts
	let isResolved = false;
	let window = null;
	let document = null;
	let display = true;
	/**
	* Sets the window, and with it the document, that Paper.js works with, and
	* whether it shows what Paper.js draws.
	*
	* @private
	*/
	function setEnvironment(environment, hasDisplay = true) {
		document = environment?.document ?? null;
		window = document?.createElement("canvas").getContext("2d") ? environment : null;
		display = hasDisplay;
		isResolved = true;
	}
	/**
	* Returns the window that Paper.js draws in, or null in workers.
	*
	* @private
	*/
	function getWindow() {
		if (!isResolved) setEnvironment(globalThis.window);
		return window;
	}
	/**
	* Returns the document that Paper.js creates elements in, if there is one.
	*
	* @private
	*/
	function getDocument() {
		if (!isResolved) setEnvironment(globalThis.window);
		return document;
	}
	/**
	* Returns whether the window shows what Paper.js draws, so that views update
	* by themselves and run animations. The window of `paper/node` doesn't.
	*
	* @private
	*/
	function hasDisplay() {
		if (!isResolved) setEnvironment(globalThis.window);
		return display;
	}

//#endregion
//#region src/core/serialization.ts
	const classes$1 = {};
	/**
	* Registers classes with the library under their keys: Each key becomes the
	* `className` of its class, which its objects report, queries match and JSON
	* stores, and which `importJSON()` creates the class from again. Keys survive
	* minification, while class names don't.
	*
	* @param classesByName the classes to register, by name
	*/
	function registerClasses$1(classesByName) {
		for (const [name, ctor] of Object.entries(classesByName)) {
			Object.defineProperty(ctor.prototype, "className", { value: name });
			classes$1[name] = ctor;
		}
	}
	/**
	* Serializes the passed object into a format that can be passed to
	* `JSON.stringify()` for JSON serialization.
	*/
	function serialize(obj, options, compact, dictionary) {
		options ??= {};
		const isRoot = !dictionary;
		let res;
		if (isRoot) {
			options.formatter = new Formatter(options.precision);
			dictionary = {
				length: 0,
				definitions: {},
				references: {},
				add(item, create) {
					const id = "#" + item._id;
					let ref = this.references[id];
					if (!ref) {
						this.length++;
						const res = create.call(item);
						const name = item.className;
						if (name && res[0] !== name) res.unshift(name);
						this.definitions[id] = res;
						ref = this.references[id] = [id];
					}
					return ref;
				}
			};
		}
		if (obj?._serialize) {
			res = obj._serialize(options, dictionary);
			const name = obj.className;
			if (name && !obj._compactSerialize && (isRoot || !compact) && res[0] !== name) res.unshift(name);
		} else if (Array.isArray(obj)) res = obj.map((value) => serialize(value, options, compact, dictionary));
		else if (isPlainObject(obj)) {
			res = {};
			for (const [key, value] of Object.entries(obj)) res[key] = serialize(value, options, compact, dictionary);
		} else if (typeof obj === "number") res = options.formatter.number(obj);
		else res = obj;
		return isRoot && dictionary.length > 0 ? [["dictionary", dictionary.definitions], res] : res;
	}
	/**
	* Deserializes from parsed JSON data. A simple convention is followed: Array
	* values with a string at the first position are links to deserializable
	* types through the registered classes, and the values following in the array
	* are the arguments to their constructor. Any other value is passed on
	* unmodified. The passed json data is recursively traversed and converted,
	* leaves first. References of the form `['@key']` are passed to the optional
	* `resolve(key)`, for definitions that the importer provides.
	*/
	function deserialize(json, create, resolve, _data, _setDictionary, _isRoot = false) {
		let res = json;
		const isFirst = !_data;
		const hasDictionary = isFirst && json?.length && json[0][0] === "dictionary";
		_data ??= {};
		if (Array.isArray(json)) {
			const name = json[0];
			const isDictionary = name === "dictionary";
			if (json.length === 1 && /^#/.test(name)) return _data.dictionary[name];
			if (json.length === 1 && resolve && /^@/.test(name)) return resolve(name.slice(1));
			const ctor = classes$1[name];
			res = [];
			for (let i = ctor ? 1 : 0, l = json.length; i < l; i++) res.push(deserialize(json[i], create, resolve, _data, isDictionary, hasDictionary));
			if (ctor) res = create ? create(ctor, res, isFirst || _isRoot) : new ctor(...res);
		} else if (isPlainObject(json)) {
			res = {};
			if (_setDictionary) _data.dictionary = res;
			for (const key in json) res[key] = deserialize(json[key], create, resolve, _data);
		}
		return hasDictionary ? res[1] : res;
	}
	function exportJSON(obj, options) {
		const json = serialize(obj, options);
		return options?.asString === false ? json : JSON.stringify(json);
	}

//#endregion
//#region src/core/features.ts
	const features = {};
	const entries$1 = {
		effects: "core",
		tween: "core",
		raster: "core",
		hosted: "hosted"
	};
	/**
	* Adds the features to the library that `paper/core` leaves out, e.g.
	* `use(boolean)` with `boolean` from `paper/boolean` for the boolean
	* operations of path items. The `paper` entry adds all of them.
	*
	* @param list the features to add
	*/
	function use$1(...list) {
		for (const { feature } of list) Object.assign(features, { [feature.name]: feature });
	}
	/**
	* Returns the feature, or throws if it wasn't added through use().
	*
	* @private
	*/
	function getFeature(name) {
		const feature = features[name];
		if (!feature) throw new Error(`Unable to use ${name} without use(${name}) from 'paper/${entries$1[name] ?? name}'.`);
		return feature;
	}
	/**
	* Returns the feature if it was added through use(), for what works without
	* it too.
	*
	* @private
	*/
	function findFeature(name) {
		return features[name];
	}

//#endregion
//#region src/core/Base.ts
/**
	* @private
	*/
	var Base = class {
		/**
		* Exports (serializes) this object to a JSON data object or string.
		*
		* @option [options.asString=true] {Boolean} whether the JSON is returned as
		*     a `Object` or a `String`
		* @option [options.precision=5] {Number} the amount of fractional digits in
		*     numbers used in JSON data
		*
		* @param options the serialization options
		* @return the exported JSON data
		*/
		exportJSON(options) {
			return exportJSON(this, options);
		}
		toJSON() {
			return serialize(this);
		}
		/**
		* Exports (serializes) a value to a JSON data object or string, also one
		* that holds Paper.js objects without being one, such as a plain object or
		* an array, see {@link #exportJSON(options)}.
		*
		* @option [options.asString=true] {Boolean} whether the JSON is returned as
		*     a `Object` or a `String`
		* @option [options.precision=5] {Number} the amount of fractional digits in
		*     numbers used in JSON data
		*
		* @param value the value to export
		* @param options the serialization options
		* @return the exported JSON data
		*/
		static exportJSON(value, options) {
			return exportJSON(value, options);
		}
	};

//#endregion
//#region src/core/Emitter.ts
/**
	* The base class of all objects that emit events: items, views, tools and
	* tweens.
	*
	* @private
	*/
	var Emitter = class extends Base {
		on(type, func) {
			if (typeof type !== "string") for (const [key, value] of Object.entries(type)) this.on(key, value);
			else {
				const entry = this.constructor.events?.[type];
				if (this === this.constructor.prototype && !entry?.classLevel) throw new Error(`Unsupported class-level event: '${type}'.`);
				const callbacks = this._callbacks = Object.hasOwn(this, "_callbacks") && this._callbacks || {};
				const handlers = callbacks[type] ??= [];
				if (!handlers.includes(func)) {
					handlers.push(func);
					if (handlers.length === 1) entry?.install?.call(this, type);
				}
			}
			return this;
		}
		off(type, func) {
			if (typeof type !== "string") for (const [key, value] of Object.entries(type)) this.off(key, value);
			else {
				const handlers = Object.hasOwn(this, "_callbacks") && this._callbacks[type];
				if (handlers) {
					const index = func ? handlers.indexOf(func) : -1;
					if (!func || index !== -1 && handlers.length === 1) {
						(this.constructor.events?.[type])?.uninstall?.call(this, type);
						delete this._callbacks[type];
					} else if (index !== -1) handlers.splice(index, 1);
				}
			}
			return this;
		}
		once(type, func) {
			const handler = function(...args) {
				func.apply(this, args);
				this.off(type, handler);
			};
			return this.on(type, handler);
		}
		emit(type, event, ...args) {
			const handlers = this._getHandlers(type);
			if (!handlers.length) return false;
			const setTarget = event?.target && !event.currentTarget;
			if (setTarget) event.currentTarget = this;
			for (const handler of handlers) if (handler.call(this, event, ...args) === false) {
				event?.stop?.();
				break;
			}
			if (setTarget) delete event.currentTarget;
			return true;
		}
		responds(type) {
			const callbacks = this._callbacks;
			if (callbacks) {
				if (Object.hasOwn(this, "_callbacks") && callbacks[type]) return true;
				for (let obj = this.constructor.prototype; obj?._callbacks; obj = Object.getPrototypeOf(obj)) if (Object.hasOwn(obj, "_callbacks") && obj._callbacks[type]) return true;
			}
			return false;
		}
		_getHandlers(type) {
			const handlers = [];
			for (let obj = this; obj; obj = Object.getPrototypeOf(obj)) {
				const callbacks = Object.hasOwn(obj, "_callbacks") && obj._callbacks[type];
				if (callbacks) handlers.push(...callbacks);
			}
			return handlers;
		}
		_installEvents(install) {
			const { events } = this.constructor;
			const callbacks = Object.hasOwn(this, "_callbacks") && this._callbacks;
			const key = install ? "install" : "uninstall";
			if (events && callbacks) {
				for (const [type, handlers] of Object.entries(callbacks)) if (handlers.length > 0) {
					const func = events[type]?.[key];
					if (func) func.call(this, type);
				}
			}
		}
		static on(type, func) {
			this.prototype.on(type, func);
			return this;
		}
		static off(type, func) {
			this.prototype.off(type, func);
			return this;
		}
	};
	/**
	* Declares the events of an emitter class by their handler names, e.g.
	* `onMouseDown`, and adds the class's `events` table keyed by type
	* (`mousedown`), and the accessors for the handler properties, on the class
	* too for the `classLevel` events.
	*
	* @private
	*/
	function defineEvents(ctor, declarations) {
		const events = { ...ctor.events };
		for (const [name, entry] of Object.entries(declarations)) {
			const type = name.slice(2).toLowerCase();
			events[type] = entry;
			inject(ctor.prototype, {
				get [name]() {
					return Object.hasOwn(this, "_handlers") && this._handlers[type] || null;
				},
				set [name](func) {
					const previous = Reflect.get(this, name);
					if (previous) this.off(type, previous);
					if (func) this.on(type, func);
					const handlers = this._handlers = Object.hasOwn(this, "_handlers") && this._handlers || {};
					handlers[type] = func;
				}
			});
			if (entry.classLevel) inject(ctor, {
				get [name]() {
					return Reflect.get(this.prototype, name);
				},
				set [name](func) {
					Reflect.set(this.prototype, name, func);
				}
			});
		}
		ctor.events = events;
	}

//#endregion
//#region src/basic/Size.ts
/**
	* The Size object is used to describe the size or dimensions of something,
	* through its {@link #width} and {@link #height} properties.
	*
	* Wherever a size is the only argument of a function, it can also be passed
	* as two numbers, e.g. `size.multiply(2, 3)`.
	*
	* @classexample
	* // Create a size that is 10pt wide and 5pt high,
	* // and use it to define a rectangle:
	* var size = new Size(10, 5);
	* console.log(size.width); // 10
	* console.log(size.height); // 5
	* var rect = new Rectangle(new Point(20, 15), size);
	* console.log(rect); // { x: 20, y: 15, width: 10, height: 5 }
	*/
	var Size = class Size extends Base {
		constructor(width, height) {
			super();
			this.set(width, height);
		}
		/**
		* Sets the size to the passed values. Note that any sequence of parameters
		* that is supported by the various {@link Size()} constructors also work
		* for calls of `set()`.
		*
		* @param size the size, or its width
		* @param height the height, with a number as the first argument
		*/
		set(size, height) {
			if (typeof size === "number") this._set(size, typeof height === "number" ? height : size);
			else if (size === void 0 || size === null) this._set(0, 0);
			else {
				const obj = size;
				if (Array.isArray(obj)) this._set(+obj[0], +(obj.length > 1 ? obj[1] : obj[0]));
				else if ("width" in obj) this._set(obj.width || 0, obj.height || 0);
				else if ("x" in obj) this._set(obj.x || 0, obj.y || 0);
				else this._set(0, 0);
			}
			return this;
		}
		_set(width, height) {
			this.width = width;
			this.height = height;
			return this;
		}
		equals(size) {
			return size === this || size && (this.width === size.width && this.height === size.height || Array.isArray(size) && this.width === size[0] && this.height === size[1]) || false;
		}
		/**
		* Returns a copy of the size.
		*/
		clone() {
			return new Size(this.width, this.height);
		}
		/**
		* @return a string representation of the size
		*/
		toString() {
			const { instance } = Formatter;
			return `{ width: ${instance.number(this.width)}, height: ${instance.number(this.height)} }`;
		}
		_serialize(options) {
			const { formatter } = options;
			return [formatter.number(this.width), formatter.number(this.height)];
		}
		/**
		* The size's dimensions as an array, `[width, height]`, as
		* {@link Matrix#values} gives those of a matrix.
		*/
		get values() {
			return [this.width, this.height];
		}
		add(size, height) {
			const other = Size.coerce(size, height);
			return new Size(this.width + other.width, this.height + other.height);
		}
		subtract(size, height) {
			const other = Size.coerce(size, height);
			return new Size(this.width - other.width, this.height - other.height);
		}
		multiply(size, height) {
			const other = Size.coerce(size, height);
			return new Size(this.width * other.width, this.height * other.height);
		}
		divide(size, height) {
			const other = Size.coerce(size, height);
			return new Size(this.width / other.width, this.height / other.height);
		}
		modulo(size, height) {
			const other = Size.coerce(size, height);
			return new Size(this.width % other.width, this.height % other.height);
		}
		/**
		* Returns a new size with both dimensions negated.
		* PaperScript uses it for the unary minus operator.
		* The object itself is not modified!
		*
		* @return the negation of the size as a new size
		*
		* @example
		* var size = new Size(12, -6);
		* var result = -size; // PaperScript
		* var result = size.negate(); // JavaScript
		* console.log(result); // {width: -12, height: 6}
		*/
		negate() {
			return new Size(-this.width, -this.height);
		}
		/**
		* {@grouptitle Tests}
		* Checks if this size has both the width and height set to 0, within a
		* tolerance of 1e-12, unlike {@link #equals(size)}, which compares
		* exactly.
		*
		* @return {@true if both width and height are 0, within the tolerance}
		*/
		isZero() {
			return isZero(this.width) && isZero(this.height);
		}
		/**
		* Checks if the width or the height of the size are NaN.
		*
		* @return {@true if the width or height of the size are NaN}
		*/
		isNaN() {
			return isNaN(this.width) || isNaN(this.height);
		}
		/**
		* Returns the passed size if it is one already, or else a new size created
		* from the passed values, as {@link Size()} reads them. A number makes a
		* size only together with its height.
		*
		* @param size
		* @param height
		*/
		static from(size, height) {
			if (size instanceof Size) return size;
			else if (typeof size === "number" && typeof height !== "number") throw new TypeError(`Invalid size: ${size}. Pass [width, height].`);
			else return new Size(size, height);
		}
		/**
		* Returns the passed size if it is one already, or else a new size created
		* from the passed values, where a single number stands for both dimensions,
		* as in `size.multiply(2)` and in radii.
		*
		* @param size
		* @param height
		*/
		static coerce(size, height) {
			return typeof size === "number" && height === void 0 ? new Size(size, size) : Size.from(size, height);
		}
		/**
		* Returns a new size object with the smallest {@link #width} and
		* {@link #height} of the supplied sizes.
		*
		* @param size1
		* @param size2
		* @return the newly created size object
		*
		* @example
		* var size1 = new Size(10, 100);
		* var size2 = new Size(200, 5);
		* var minSize = Size.min(size1, size2);
		* console.log(minSize); // {width: 10, height: 5}
		*
		* @example
		* // Find the minimum of multiple sizes:
		* var size1 = new Size(60, 100);
		* var size2 = new Size(200, 5);
		* var size3 = new Size(250, 35);
		* [size1, size2, size3].reduce(Size.min) // {width: 60, height: 5}
		*/
		static min(size1, size2) {
			const first = Size.from(size1);
			const second = Size.from(size2);
			return new Size(Math.min(first.width, second.width), Math.min(first.height, second.height));
		}
		/**
		* Returns a new size object with the largest {@link #width} and
		* {@link #height} of the supplied sizes.
		*
		* @param size1
		* @param size2
		* @return the newly created size object
		*
		* @example
		* var size1 = new Size(10, 100);
		* var size2 = new Size(200, 5);
		* var maxSize = Size.max(size1, size2);
		* console.log(maxSize); // {width: 200, height: 100}
		*
		* @example
		* // Find the maximum of multiple sizes:
		* var size1 = new Size(60, 100);
		* var size2 = new Size(200, 5);
		* var size3 = new Size(250, 35);
		* [size1, size2, size3].reduce(Size.max) // {width: 250, height: 100}
		*/
		static max(size1, size2) {
			const first = Size.from(size1);
			const second = Size.from(size2);
			return new Size(Math.max(first.width, second.width), Math.max(first.height, second.height));
		}
		/**
		* Returns a size object with random {@link #width} and {@link #height}
		* values between `0` and `1`.
		*
		* @return the newly created size object
		*
		* @example
		* var maxSize = new Size(100, 100);
		* var randomSize = Size.random();
		* var size = maxSize * randomSize;
		*/
		static random() {
			return new Size(Math.random(), Math.random());
		}
		/**
		* {@grouptitle Math Functions}
		*
		* Returns a new size with rounded {@link #width} and {@link #height}
		* values. The object itself is not modified!
		*
		*
		* @example
		* var size = new Size(10.2, 10.9);
		* var roundSize = size.round();
		* console.log(roundSize); // {x: 10, y: 11}
		*/
		round() {
			return new Size(Math.round(this.width), Math.round(this.height));
		}
		/**
		* Returns a new size with the nearest greater non-fractional values to the
		* specified {@link #width} and {@link #height} values. The object itself is
		* not modified!
		*
		*
		* @example
		* var size = new Size(10.2, 10.9);
		* var ceilSize = size.ceil();
		* console.log(ceilSize); // {x: 11, y: 11}
		*/
		ceil() {
			return new Size(Math.ceil(this.width), Math.ceil(this.height));
		}
		/**
		* Returns a new size with the nearest smaller non-fractional values to the
		* specified {@link #width} and {@link #height} values. The object itself is
		* not modified!
		*
		*
		* @example
		* var size = new Size(10.2, 10.9);
		* var floorSize = size.floor();
		* console.log(floorSize); // {x: 10, y: 10}
		*/
		floor() {
			return new Size(Math.floor(this.width), Math.floor(this.height));
		}
		/**
		* Returns a new size with the absolute values of the specified
		* {@link #width} and {@link #height} values. The object itself is not
		* modified!
		*
		*
		* @example
		* var size = new Size(-5, 10);
		* var absSize = size.abs();
		* console.log(absSize); // {x: 5, y: 10}
		*/
		abs() {
			return new Size(Math.abs(this.width), Math.abs(this.height));
		}
		static {
			registerClasses$1({ Size: this });
		}
	};
	/**
	* An internal version of Size that notifies its owner of each change
	* through setting itself again on the property that produced it.
	*
	* @private
	* @internal
	*/
	var LinkedSize = class extends Size {
		#width;
		#height;
		#owner;
		#key;
		constructor(width, height, owner, key) {
			super();
			this.#width = width;
			this.#height = height;
			this.#owner = owner;
			this.#key = key;
		}
		_set(width, height) {
			if (#width in this) {
				this.#width = width;
				this.#height = height;
				this.#owner[this.#key] = this;
			}
			return this;
		}
		get width() {
			return this.#width;
		}
		set width(width) {
			this.#width = width;
			this.#owner[this.#key] = this;
		}
		get height() {
			return this.#height;
		}
		set height(height) {
			this.#height = height;
			this.#owner[this.#key] = this;
		}
	};

//#endregion
//#region src/basic/Rectangle.ts
	const corners = {
		topLeft: [0, 0],
		topRight: [1, 0],
		bottomLeft: [0, 1],
		bottomRight: [1, 1],
		leftCenter: [0, .5],
		topCenter: [.5, 0],
		rightCenter: [1, .5],
		bottomCenter: [.5, 1]
	};
	/**
	* A Rectangle specifies an area that is enclosed by its top-left point (x,
	* y), its width, and its height. It should not be confused with a rectangular
	* path, it is not an item.
	*
	* Wherever a rectangle is the only argument of a function, it can also be
	* passed in any of the forms that the {@link Rectangle()} constructors take,
	* e.g. `rect.unite(0, 0, 10, 10)`.
	*/
	var Rectangle = class Rectangle extends Base {
		constructor(x, y, width, height) {
			super();
			this.set(x, y, width, height);
		}
		/**
		* Sets the rectangle to the passed values. Note that any sequence of
		* parameters that is supported by the various {@link Rectangle()}
		* constructors also work for calls of `set()`.
		*
		* @param rect the rectangle, its point or `from`, or its x-coordinate
		* @param y its size, `to` or y-coordinate
		* @param width its width, with numbers as the first arguments
		* @param height its height, with numbers as the first arguments
		*/
		set(rect, y, width, height) {
			if (typeof rect === "number") this._set(rect, y, width, height);
			else if (rect === void 0 || rect === null) this._set(0, 0, 0, 0);
			else if (y !== void 0) {
				const next = y;
				if (next && next.x !== void 0) this.#setFromTo(rect, next);
				else {
					const point = Point.from(rect);
					const size = Size.from(next);
					this._set(point.x, point.y, size.width, size.height);
				}
			} else {
				const obj = rect;
				if (Array.isArray(obj)) this._set(obj[0], obj[1], obj[2], obj[3]);
				else if (obj instanceof Rectangle || obj.x !== void 0 && obj.y !== void 0 && obj.width !== void 0 && obj.height !== void 0) this._set(obj.x, obj.y, obj.width, obj.height);
				else if (obj.from !== void 0 || obj.to !== void 0) this.#setFromTo(obj.from, obj.to ?? obj.from);
				else this._set(...readObject(obj));
			}
			return this;
		}
		#setFromTo(arg0, arg1) {
			let { x, y } = Point.from(arg0);
			const to = Point.from(arg1);
			let width = to.x - x;
			let height = to.y - y;
			if (width < 0) {
				x = to.x;
				width = -width;
			}
			if (height < 0) {
				y = to.y;
				height = -height;
			}
			this._set(x, y, width, height);
		}
		_set(x, y, width, height) {
			this.x = x;
			this.y = y;
			this.width = width;
			this.height = height;
			return this;
		}
		/**
		* Returns a copy of the rectangle.
		*/
		clone() {
			return new Rectangle(this.x, this.y, this.width, this.height);
		}
		equals(rect) {
			const other = isPlainObject(rect) || Array.isArray(rect) ? Rectangle.from(rect) : rect;
			return other === this || other && this.x === other.x && this.y === other.y && this.width === other.width && this.height === other.height || false;
		}
		/**
		* @return a string representation of this rectangle
		*/
		toString() {
			const { instance } = Formatter;
			return `{ x: ${instance.number(this.x)}, y: ${instance.number(this.y)}, width: ${instance.number(this.width)}, height: ${instance.number(this.height)} }`;
		}
		_serialize(options) {
			const { formatter } = options;
			return [
				formatter.number(this.x),
				formatter.number(this.y),
				formatter.number(this.width),
				formatter.number(this.height)
			];
		}
		/**
		* The rectangle's position and size as an array,
		* `[x, y, width, height]`, as {@link Matrix#values} gives those of a
		* matrix.
		*/
		get values() {
			return [
				this.x,
				this.y,
				this.width,
				this.height
			];
		}
		/**
		* The top-left point of the rectangle. Setting it moves the whole
		* rectangle, unlike {@link #topLeft}.
		*/
		get point() {
			return new LinkedPoint(this.x, this.y, this, "point");
		}
		set point(point) {
			const { x, y } = Point.from(point);
			this.x = x;
			this.y = y;
		}
		/**
		* The size of the rectangle
		*/
		get size() {
			return new LinkedSize(this.width, this.height, this, "size");
		}
		set size(size) {
			const { width, height } = Size.from(size);
			this.width = width;
			this.height = height;
		}
		/**
		* {@grouptitle Side Positions}
		*
		* The position of the left hand side of the rectangle. Note that this
		* doesn't move the whole rectangle; the right hand side stays where it was.
		*/
		get left() {
			return this.x;
		}
		set left(left) {
			setSide(this, "x", "width", 0, left);
		}
		/**
		* The top coordinate of the rectangle. Note that this doesn't move the
		* whole rectangle: the bottom won't move.
		*/
		get top() {
			return this.y;
		}
		set top(top) {
			setSide(this, "y", "height", 0, top);
		}
		/**
		* The position of the right hand side of the rectangle. Note that this
		* doesn't move the whole rectangle; the left hand side stays where it was.
		*/
		get right() {
			return this.x + this.width;
		}
		set right(right) {
			setSide(this, "x", "width", 1, right);
		}
		/**
		* The bottom coordinate of the rectangle. Note that this doesn't move the
		* whole rectangle: the top won't move.
		*/
		get bottom() {
			return this.y + this.height;
		}
		set bottom(bottom) {
			setSide(this, "y", "height", 1, bottom);
		}
		/**
		* {@grouptitle Corner and Center Point Positions}
		*
		* The center point of the rectangle. Setting it moves the whole rectangle.
		*/
		get center() {
			return new LinkedPoint(this.x + this.width / 2, this.y + this.height / 2, this, "center");
		}
		set center(point) {
			const { x, y } = Point.from(point);
			setSide(this, "x", "width", .5, x);
			setSide(this, "y", "height", .5, y);
		}
		/**
		* The area of the rectangle.
		*/
		get area() {
			return this.width * this.height;
		}
		/**
		* @return {@true if the rectangle is empty}
		*/
		isEmpty() {
			return this.width === 0 || this.height === 0;
		}
		contains(arg, y, width, height) {
			const obj = arg;
			return obj?.width !== void 0 || Array.isArray(obj) && obj.length === 4 || width !== void 0 ? this.#containsRectangle(Rectangle.from(arg, y, width, height)) : this._containsPoint(Point.from(arg, y));
		}
		_containsPoint(point) {
			const { x, y } = point;
			return x >= this.x && y >= this.y && x <= this.x + this.width && y <= this.y + this.height;
		}
		#containsRectangle(rect) {
			const { x, y } = rect;
			return x >= this.x && y >= this.y && x + rect.width <= this.x + this.width && y + rect.height <= this.y + this.height;
		}
		/**
		* Tests if the interior of this rectangle intersects the interior of
		* another rectangle. Rectangles just touching each other are considered as
		* non-intersecting, except if a `epsilon` value is specified by which this
		* rectangle's dimensions are increased before comparing.
		*
		* @param rect the specified rectangle
		* @param epsilon the epsilon against which to compare the
		*     rectangle's dimensions
		* @return {@true if the rectangle and the specified rectangle
		*     intersect each other}
		*
		* @example {@paperscript}
		* // Checking whether the bounding box of one item intersects with
		* // that of another item:
		*
		* // All newly created paths will inherit these styles:
		* project.currentStyle = {
		*     fillColor: 'green',
		*     strokeColor: 'black'
		* };
		*
		* // Create a circle shaped path at {x: 80, y: 50}
		* // with a radius of 45.
		* var largeCircle = Path.circle(new Point(80, 50), 45);
		*
		* // Create a smaller circle shaped path in the same position
		* // with a radius of 30.
		* var circle = Path.circle(new Point(80, 50), 30);
		*
		* function onMouseMove(event) {
		*     // Move the circle to the position of the mouse:
		*     circle.position = event.point;
		*
		*     // Check whether the bounding box of the two circle
		*     // shaped paths intersect:
		*     if (largeCircle.bounds.intersects(circle.bounds)) {
		*         // If it does, fill it with green:
		*         circle.fillColor = 'green';
		*         largeCircle.fillColor = 'green';
		*     } else {
		*         // If doesn't, fill it with red:
		*         circle.fillColor = 'red';
		*         largeCircle.fillColor = 'red';
		*     }
		* }
		*/
		intersects(rect, epsilon = 0) {
			const other = Rectangle.from(rect);
			return other.x + other.width > this.x - epsilon && other.y + other.height > this.y - epsilon && other.x < this.x + this.width + epsilon && other.y < this.y + this.height + epsilon;
		}
		/**
		* {@grouptitle Boolean Operations}
		*
		* Returns a new rectangle representing the intersection of this rectangle
		* with the specified rectangle.
		*
		* @param rect the rectangle to be intersected with this
		* rectangle
		* @return the largest rectangle contained in both the specified
		* rectangle and in this rectangle
		*
		* @example {@paperscript}
		* // Intersecting two rectangles and visualizing the result using rectangle
		* // shaped paths:
		*
		* // Create two rectangles that overlap each other
		* var size = new Size(50, 50);
		* var rectangle1 = new Rectangle(new Point(25, 15), size);
		* var rectangle2 = new Rectangle(new Point(50, 40), size);
		*
		* // The rectangle that represents the intersection of the
		* // two rectangles:
		* var intersected = rectangle1.intersect(rectangle2);
		*
		* // To visualize the intersecting of the rectangles, we will
		* // create rectangle shaped paths using Path.rectangle()
		* // constructor.
		*
		* // Have all newly created paths inherit a black stroke:
		* project.currentStyle.strokeColor = 'black';
		*
		* // Create two rectangle shaped paths using the abstract rectangles
		* // we created before:
		* Path.rectangle(rectangle1);
		* Path.rectangle(rectangle2);
		*
		* // Create a path that represents the intersected rectangle,
		* // and fill it with red:
		* var intersectionPath = Path.rectangle(intersected);
		* intersectionPath.fillColor = 'red';
		*/
		intersect(rect, y, width, height) {
			const other = Rectangle.from(rect, y, width, height);
			const x1 = Math.max(this.x, other.x);
			const y1 = Math.max(this.y, other.y);
			const x2 = Math.min(this.x + this.width, other.x + other.width);
			const y2 = Math.min(this.y + this.height, other.y + other.height);
			return new Rectangle(x1, y1, x2 - x1, y2 - y1);
		}
		/**
		* Returns a new rectangle representing the union of this rectangle with the
		* specified rectangle.
		*
		* @param rect the rectangle to be combined with this rectangle
		* @return the smallest rectangle containing both the specified
		* rectangle and this rectangle
		*/
		unite(rect, y, width, height) {
			const other = Rectangle.from(rect, y, width, height);
			const x1 = Math.min(this.x, other.x);
			const y1 = Math.min(this.y, other.y);
			const x2 = Math.max(this.x + this.width, other.x + other.width);
			const y2 = Math.max(this.y + this.height, other.y + other.height);
			return new Rectangle(x1, y1, x2 - x1, y2 - y1);
		}
		/**
		* Adds a point to this rectangle. The resulting rectangle is the smallest
		* rectangle that contains both the original rectangle and the specified
		* point.
		*
		* After adding a point, a call to {@link #contains(point)} with the added
		* point as an argument does not necessarily return `true`. The {@link
		* Rectangle#contains(point)} method does not return `true` for points on
		* the right or bottom edges of a rectangle. Therefore, if the added point
		* falls on the left or bottom edge of the enlarged rectangle, {@link
		* Rectangle#contains(point)} returns `false` for that point.
		*
		* @param point
		* @return the smallest rectangle that contains both the
		* original rectangle and the specified point
		*/
		include(point, y) {
			const other = Point.from(point, y);
			const x1 = Math.min(this.x, other.x);
			const y1 = Math.min(this.y, other.y);
			const x2 = Math.max(this.x + this.width, other.x);
			const y2 = Math.max(this.y + this.height, other.y);
			return new Rectangle(x1, y1, x2 - x1, y2 - y1);
		}
		expand(amount, ver) {
			const { width, height } = Size.coerce(amount, ver);
			return new Rectangle(this.x - width / 2, this.y - height / 2, this.width + width, this.height + height);
		}
		scale(arg0, arg1, arg2) {
			const hasVer = typeof arg1 === "number";
			const { x: sx, y: sy } = Point.coerce(arg0, hasVer ? arg1 : void 0);
			const center = (hasVer ? arg2 : arg1) ?? this.center;
			const { x: cx, y: cy } = Point.from(center);
			const { left, top, right, bottom } = this;
			return new Rectangle(new Point((left - cx) * sx + cx, (top - cy) * sy + cy), new Point((right - cx) * sx + cx, (bottom - cy) * sy + cy));
		}
		/**
		* Returns the passed rectangle if it is one already, or else a new
		* rectangle created from the passed values, as {@link Rectangle()} reads
		* them.
		*
		* @param rect
		* @param y
		* @param width
		* @param height
		*/
		static from(rect, y, width, height) {
			return rect instanceof Rectangle ? rect : new Rectangle(rect, y, width, height);
		}
		/**
		* The top-left point of the rectangle. Note that this doesn't move the
		* whole rectangle; the bottom-right corner stays where it was.
		*/
		get topLeft() {
			return this.#getCorner("topLeft");
		}
		set topLeft(point) {
			this.#setCorner("topLeft", point);
		}
		/**
		* The top-right point of the rectangle. Note that this doesn't move the
		* whole rectangle; the bottom-left corner stays where it was.
		*/
		get topRight() {
			return this.#getCorner("topRight");
		}
		set topRight(point) {
			this.#setCorner("topRight", point);
		}
		/**
		* The bottom-left point of the rectangle. Note that this doesn't move the
		* whole rectangle; the top-right corner stays where it was.
		*/
		get bottomLeft() {
			return this.#getCorner("bottomLeft");
		}
		set bottomLeft(point) {
			this.#setCorner("bottomLeft", point);
		}
		/**
		* The bottom-right point of the rectangle. Note that this doesn't move the
		* whole rectangle; the top-left corner stays where it was.
		*/
		get bottomRight() {
			return this.#getCorner("bottomRight");
		}
		set bottomRight(point) {
			this.#setCorner("bottomRight", point);
		}
		/**
		* The left-center point of the rectangle. Setting it moves the left hand
		* side while the right hand side stays where it was, and moves the whole
		* rectangle vertically.
		*/
		get leftCenter() {
			return this.#getCorner("leftCenter");
		}
		set leftCenter(point) {
			this.#setCorner("leftCenter", point);
		}
		/**
		* The top-center point of the rectangle. Setting it moves the top while
		* the bottom stays where it was, and moves the whole rectangle
		* horizontally.
		*/
		get topCenter() {
			return this.#getCorner("topCenter");
		}
		set topCenter(point) {
			this.#setCorner("topCenter", point);
		}
		/**
		* The right-center point of the rectangle. Setting it moves the right
		* hand side while the left hand side stays where it was, and moves the
		* whole rectangle vertically.
		*/
		get rightCenter() {
			return this.#getCorner("rightCenter");
		}
		set rightCenter(point) {
			this.#setCorner("rightCenter", point);
		}
		/**
		* The bottom-center point of the rectangle. Setting it moves the bottom
		* while the top stays where it was, and moves the whole rectangle
		* horizontally.
		*/
		get bottomCenter() {
			return this.#getCorner("bottomCenter");
		}
		set bottomCenter(point) {
			this.#setCorner("bottomCenter", point);
		}
		#getCorner(key) {
			const [fx, fy] = corners[key];
			return new LinkedPoint(this.x + this.width * fx, this.y + this.height * fy, this, key);
		}
		#setCorner(key, point) {
			const [fx, fy] = corners[key];
			const { x, y } = Point.from(point);
			setSide(this, "x", "width", fx, x);
			setSide(this, "y", "height", fy, y);
		}
		static {
			registerClasses$1({ Rectangle: this });
		}
	};
	/**
	* An internal version of Rectangle that notifies its owner of each change
	* through setting itself again on the property that produced it.
	*
	* @private
	* @internal
	*/
	var LinkedRectangle = class extends Rectangle {
		#x;
		#y;
		#width;
		#height;
		#owner;
		#key;
		constructor(x, y, width, height, owner, key) {
			super();
			this.#x = x;
			this.#y = y;
			this.#width = width;
			this.#height = height;
			this.#owner = owner;
			this.#key = key;
		}
		_set(x, y, width, height) {
			if (#owner in this) {
				this.#x = x;
				this.#y = y;
				this.#width = width;
				this.#height = height;
				this.#owner[this.#key] = this;
			}
			return this;
		}
		get x() {
			return this.#x;
		}
		set x(x) {
			this.#x = x;
			this.#owner[this.#key] = this;
		}
		get y() {
			return this.#y;
		}
		set y(y) {
			this.#y = y;
			this.#owner[this.#key] = this;
		}
		get width() {
			return this.#width;
		}
		set width(width) {
			this.#width = width;
			this.#owner[this.#key] = this;
		}
		get height() {
			return this.#height;
		}
		set height(height) {
			this.#height = height;
			this.#owner[this.#key] = this;
		}
		get selected() {
			return !!(this.#owner._selection & this.#getSelection());
		}
		set selected(selected) {
			const owner = this.#owner;
			if (owner._changeSelection) owner._changeSelection(this.#getSelection(), selected);
		}
		#getSelection() {
			return this.#key === "strokeBounds" ? ItemSelection.STROKE_BOUNDS : ItemSelection.BOUNDS;
		}
		static {
			const keys = [
				"point",
				"size",
				"center",
				"left",
				"top",
				"right",
				"bottom",
				...Object.keys(corners)
			];
			for (const key of keys) {
				const get = Object.getOwnPropertyDescriptor(Rectangle.prototype, key).get;
				inject(this.prototype, {
					get [key]() {
						return get.call(this);
					},
					set [key](value) {
						const rect = this.clone();
						Reflect.set(rect, key, value);
						this._set(rect.x, rect.y, rect.width, rect.height);
					}
				});
			}
		}
	};
	function setSide(rect, key, size, fraction, value) {
		if (fraction === .5) rect[key] = value - rect[size] / 2;
		else if (fraction === 1) rect[size] = value - rect[key];
		else {
			rect[size] -= value - rect[key];
			rect[key] = value;
		}
	}
	const pointKeys = Object.entries({
		point: [0, 0],
		center: [.5, .5],
		...corners
	}).map(([key, [fx, fy]]) => [
		key,
		fx,
		fy
	]);
	function readObject(obj) {
		const xs = [
			obj.x ?? obj.left,
			void 0,
			obj.right
		];
		const ys = [
			obj.y ?? obj.top,
			void 0,
			obj.bottom
		];
		for (const [key, fx, fy] of pointKeys) if (obj[key] !== void 0) {
			const { x, y } = Point.from(obj[key]);
			xs[fx * 2] ??= x;
			ys[fy * 2] ??= y;
		}
		const size = obj.size !== void 0 ? Size.from(obj.size) : null;
		const [x, width] = readAxis(xs, obj.width ?? size?.width);
		const [y, height] = readAxis(ys, obj.height ?? size?.height);
		return [
			x,
			y,
			width,
			height
		];
	}
	function readAxis([start, center, end], length) {
		length ??= end !== void 0 ? start !== void 0 ? end - start : center !== void 0 ? (end - center) * 2 : 0 : center !== void 0 && start !== void 0 ? (center - start) * 2 : 0;
		start ??= end !== void 0 ? end - length : center !== void 0 ? center - length / 2 : 0;
		return [start, length];
	}
	/**
	* Tells whether the first of several arguments describes a rectangle, rather
	* than the point of (point, size) or (from, to): an array of four values, or
	* an object with both `x` and `width`.
	*
	* @private
	*/
	function isRectangle(value) {
		return Array.isArray(value) ? value.length === 4 : value.x !== void 0 && value.width !== void 0;
	}
	/**
	* Reads the rectangle that a named object describes, through its `rectangle`
	* or through any of the rectangle's properties, and returns it with the
	* object's other properties, for set(), as the Path and Shape factories use it.
	*
	* @private
	*/
	function readRectangle(object) {
		const { rectangle, ...rest } = object;
		if (rectangle) return [Rectangle.from(rectangle), rest];
		else {
			const supported = new Rectangle();
			const values = {};
			const props = {};
			for (const [key, value] of Object.entries(rest)) if (key in supported || key === "from" || key === "to") values[key] = value;
			else props[key] = value;
			return [new Rectangle(values), props];
		}
	}
	/**
	* Reads the center and radius of an ellipse from a named object, either from
	* its `center` and `radius`, or from the rectangle that it describes, see
	* readRectangle(), and returns them with the object's other properties, for
	* set(), as the Path and Shape factories use it.
	*
	* @private
	*/
	function readEllipse(object) {
		if (object.radius != null) {
			const { center, radius, ...props } = object;
			return {
				center: Point.from(center),
				radius: Size.from(radius),
				props
			};
		} else {
			const [rect, props] = readRectangle(object);
			return {
				center: rect.center.clone(),
				radius: rect.size.divide(2),
				props
			};
		}
	}

//#endregion
//#region src/basic/Point.ts
/**
	* The Point object represents a point in the two dimensional space
	* of the Paper.js project. It is also used to represent two dimensional
	* vector objects.
	*
	* Wherever a point is the only argument of a function, it can also be passed
	* as two numbers, e.g. `point.add(10, 20)` or `item.translate(10, 20)`.
	*
	* @classexample
	* // Create a point at x: 10, y: 5
	* var point = new Point(10, 5);
	* console.log(point.x); // 10
	* console.log(point.y); // 5
	*/
	var Point = class Point extends Base {
		#angle;
		constructor(x, y) {
			super();
			this.set(x, y);
		}
		/**
		* Sets the point to the passed values. Note that any sequence of parameters
		* that is supported by the various {@link Point()} constructors also work
		* for calls of `set()`.
		*
		* @param point the point, or its x-coordinate
		* @param y the y-coordinate, with a number as the first argument
		*/
		set(point, y) {
			if (typeof point === "number") this._set(point, typeof y === "number" ? y : point);
			else if (point === void 0 || point === null) this._set(0, 0);
			else {
				const obj = point;
				if (Array.isArray(obj)) this._set(+obj[0], +(obj.length > 1 ? obj[1] : obj[0]));
				else if ("x" in obj) this._set(obj.x || 0, obj.y || 0);
				else if ("width" in obj) this._set(obj.width || 0, obj.height || 0);
				else if ("angle" in obj) {
					this._set(obj.length || 0, 0);
					this.angle = obj.angle || 0;
				} else if ("angleInRadians" in obj) {
					this._set(obj.length || 0, 0);
					this.angleInRadians = obj.angleInRadians || 0;
				} else this._set(0, 0);
			}
			return this;
		}
		/**
		* Internal helper function to directly set the underlying properties.
		*
		* Convention regarding {@link #set()} VS {@link #_set()}:
		*
		* - {@link #_set()} is for actually setting properties, e.g. on Point,
		*   Size, so that derived classes can reuse other parts (e.g. SegmentPoint)
		* - {@link #set()} takes the same arguments as the constructor on all
		*   basic types, to offer the same amount of flexibility when setting
		*   values.
		*/
		_set(x, y) {
			this.x = x;
			this.y = y;
			return this;
		}
		equals(point) {
			return this === point || point && (this.x === point.x && this.y === point.y || Array.isArray(point) && this.x === point[0] && this.y === point[1]) || false;
		}
		/**
		* Returns a copy of the point.
		*
		* @example
		* var point1 = new Point();
		* var point2 = point1;
		* point2.x = 1; // also changes point1.x
		*
		* var point2 = point1.clone();
		* point2.x = 1; // doesn't change point1.x
		*
		* @return the cloned point
		*/
		clone() {
			return new Point(this.x, this.y);
		}
		/**
		* @return a string representation of the point
		*/
		toString() {
			const { instance } = Formatter;
			return `{ x: ${instance.number(this.x)}, y: ${instance.number(this.y)} }`;
		}
		_serialize(options) {
			const { formatter } = options;
			return [formatter.number(this.x), formatter.number(this.y)];
		}
		/**
		* The point's coordinates as an array, `[x, y]`, as
		* {@link Matrix#values} gives those of a matrix.
		*/
		get values() {
			return [this.x, this.y];
		}
		/**
		* The length of the vector that is represented by this point's coordinates.
		* Each point can be interpreted as a vector that points from the origin (`x
		* = 0`, `y = 0`) to the point's location. Setting the length changes the
		* location but keeps the vector's angle.
		*/
		get length() {
			return Math.sqrt(this.x * this.x + this.y * this.y);
		}
		set length(length) {
			if (this.isZero()) {
				const angle = this.#angle || 0;
				this._set(Math.cos(angle) * length, Math.sin(angle) * length);
			} else {
				const scale = length / this.length;
				if (isZero(scale)) this.angle;
				this._set(this.x * scale, this.y * scale);
			}
		}
		/**
		* The vector's angle in degrees, measured from the x-axis to the vector.
		*/
		get angle() {
			return this.angleInRadians * 180 / Math.PI;
		}
		set angle(angle) {
			this.angleInRadians = angle * Math.PI / 180;
		}
		/**
		* The vector's angle in radians, measured from the x-axis to the vector.
		*/
		get angleInRadians() {
			return this.isZero() ? this.#angle || 0 : this.#angle = Math.atan2(this.y, this.x);
		}
		set angleInRadians(angle) {
			this.#angle = angle;
			if (!this.isZero()) {
				const { length } = this;
				this._set(Math.cos(angle) * length, Math.sin(angle) * length);
			}
		}
		/**
		* Returns the smaller angle between two vectors. The angle is unsigned, no
		* information about rotational direction is given.
		*
		* @param point
		* @return the angle in degrees
		*/
		getAngle(point, y) {
			return this.getAngleInRadians(point, y) * 180 / Math.PI;
		}
		/**
		* Returns the smaller angle between two vectors in radians. The angle is
		* unsigned, no information about rotational direction is given.
		*
		* @param point
		* @return the angle in radians
		*/
		getAngleInRadians(point, y) {
			const other = Point.from(point, y);
			const div = this.length * other.length;
			if (isZero(div)) return NaN;
			else {
				const a = this.dot(other) / div;
				return Math.acos(a < -1 ? -1 : a > 1 ? 1 : a);
			}
		}
		/**
		* The quadrant of the {@link #angle} of the point.
		*
		* Angles between 0 and 90 degrees are in quadrant `1`. Angles between 90
		* and 180 degrees are in quadrant `2`, angles between 180 and 270 degrees
		* are in quadrant `3` and angles between 270 and 360 degrees are in
		* quadrant `4`.
		*
		*
		* @example
		* var point = new Point({
		*     angle: 10,
		*     length: 20
		* });
		* console.log(point.quadrant); // 1
		*
		* point.angle = 100;
		* console.log(point.quadrant); // 2
		*
		* point.angle = 190;
		* console.log(point.quadrant); // 3
		*
		* point.angle = 280;
		* console.log(point.quadrant); // 4
		*/
		get quadrant() {
			return this.x >= 0 ? this.y >= 0 ? 1 : 4 : this.y >= 0 ? 2 : 3;
		}
		/**
		* Returns the angle between two vectors. The angle is directional and
		* signed, giving information about the rotational direction.
		*
		* Read more about angle units and orientation in the description of the
		* {@link #angle} property.
		*
		* @param point
		* @return the angle between the two vectors
		*/
		getDirectedAngle(point, y) {
			const other = Point.from(point, y);
			return Math.atan2(this.cross(other), this.dot(other)) * 180 / Math.PI;
		}
		/**
		* Returns the distance between the point and another point.
		*
		* @param point
		* @param [squared=false] controls whether the distance should remain
		*     squared, or its square root should be calculated
		*/
		getDistance(point, squared) {
			const other = Point.from(point);
			const x = other.x - this.x;
			const y = other.y - this.y;
			const d = x * x + y * y;
			return squared ? d : Math.sqrt(d);
		}
		/**
		* Normalize modifies the {@link #length} of the vector to `1` without
		* changing its angle and returns it as a new point. The optional `length`
		* parameter defines the length to normalize to. The object itself is not
		* modified!
		*
		* @param length The length of the normalized vector
		* @return the normalized vector of the vector that is represented
		*     by this point's coordinates
		*/
		normalize(length = 1) {
			const current = this.length;
			const scale = current !== 0 ? length / current : 0;
			const point = new Point(this.x * scale, this.y * scale);
			if (scale >= 0) point.#angle = this.#angle;
			return point;
		}
		/**
		* Rotates the point by the given angle around an optional center point.
		* The object itself is not modified.
		*
		* Read more about angle units and orientation in the description of the
		* {@link #angle} property.
		*
		* @param angle the rotation angle
		* @param center the center point of the rotation
		* @return the rotated point
		*/
		rotate(angle, center) {
			if (angle === 0) return this.clone();
			angle = angle * Math.PI / 180;
			let point = center ? this.subtract(center) : this;
			const sin = Math.sin(angle);
			const cos = Math.cos(angle);
			point = new Point(point.x * cos - point.y * sin, point.x * sin + point.y * cos);
			return center ? point.add(center) : point;
		}
		/**
		* Transforms the point by the matrix as a new point. The object itself is
		* not modified!
		*
		* @param matrix
		* @return the transformed point
		*/
		transform(matrix) {
			return matrix ? matrix._transformPoint(this) : this;
		}
		add(point, y) {
			const other = Point.coerce(point, y);
			return new Point(this.x + other.x, this.y + other.y);
		}
		subtract(point, y) {
			const other = Point.coerce(point, y);
			return new Point(this.x - other.x, this.y - other.y);
		}
		multiply(point, y) {
			const other = Point.coerce(point, y);
			return new Point(this.x * other.x, this.y * other.y);
		}
		divide(point, y) {
			const other = Point.coerce(point, y);
			return new Point(this.x / other.x, this.y / other.y);
		}
		modulo(point, y) {
			const other = Point.coerce(point, y);
			return new Point(this.x % other.x, this.y % other.y);
		}
		/**
		* Returns a new point with both coordinates negated.
		* PaperScript uses it for the unary minus operator.
		* The object itself is not modified!
		*
		* @return the negation of the point as a new point
		*
		* @example
		* var point = new Point(12, -6);
		* var result = -point; // PaperScript
		* var result = point.negate(); // JavaScript
		* console.log(result); // {x: -12, y: 6}
		*/
		negate() {
			return new Point(-this.x, -this.y);
		}
		/**
		* {@grouptitle Tests}
		*
		* Checks whether the point is inside the boundaries of the rectangle.
		*
		* @param rect the rectangle to check against
		* @return {@true if the point is inside the rectangle}
		*/
		isInside(rect) {
			return Rectangle.from(rect).contains(this);
		}
		/**
		* Checks if the point is within a given distance of another point.
		*
		* @param point the point to check against
		* @param tolerance the maximum distance allowed
		* @return {@true if it is within the given distance}
		*/
		isClose(point, tolerance) {
			return this.getDistance(point) <= tolerance;
		}
		/**
		* Checks if the vector represented by this point is collinear (parallel) to
		* another vector, within a tolerance of 1e-8 for the sine of the angle
		* between them.
		*
		* @param point the vector to check against
		* @return {@true if it is collinear}
		*/
		isCollinear(point, y) {
			const other = Point.from(point, y);
			return Point.isCollinear(this.x, this.y, other.x, other.y);
		}
		/**
		* Checks if the vector represented by this point is orthogonal
		* (perpendicular) to another vector, within a tolerance of 1e-8 for the
		* cosine of the angle between them.
		*
		* @param point the vector to check against
		* @return {@true if it is orthogonal}
		*/
		isOrthogonal(point, y) {
			const other = Point.from(point, y);
			return Point.isOrthogonal(this.x, this.y, other.x, other.y);
		}
		/**
		* Checks if this point has both the x and y coordinate set to 0, within
		* a tolerance of 1e-12, unlike {@link #equals(point)}, which compares
		* exactly.
		*
		* @return {@true if both x and y are 0, within the tolerance}
		*/
		isZero() {
			return isZero(this.x) && isZero(this.y);
		}
		/**
		* Checks if this point has an undefined value for at least one of its
		* coordinates.
		*
		* @return {@true if either x or y are not a number}
		*/
		isNaN() {
			return isNaN(this.x) || isNaN(this.y);
		}
		/**
		* Checks if the vector is within the specified quadrant. Note that if the
		* vector lies on the boundary between two quadrants, `true` will be
		* returned for both quadrants.
		*
		* @param quadrant the quadrant to check against
		* @return {@true if the vector is within the quadrant}
		* @see #quadrant
		*/
		isInQuadrant(quadrant) {
			return this.x * (quadrant > 1 && quadrant < 4 ? -1 : 1) >= 0 && this.y * (quadrant > 2 ? -1 : 1) >= 0;
		}
		/**
		* {@grouptitle Vector Math Functions}
		* Returns the dot product of the point and another point.
		*
		* @param point
		* @return the dot product of the two points
		*/
		dot(point, y) {
			const other = Point.from(point, y);
			return this.x * other.x + this.y * other.y;
		}
		/**
		* Returns the cross product of the point and another point.
		*
		* @param point
		* @return the cross product of the two points
		*/
		cross(point, y) {
			const other = Point.from(point, y);
			return this.x * other.y - this.y * other.x;
		}
		/**
		* Returns the projection of the point onto another point.
		* Both points are interpreted as vectors.
		*
		* @param point
		* @return the projection of the point onto another point
		*/
		project(point, y) {
			const other = Point.from(point, y);
			const scale = other.isZero() ? 0 : this.dot(other) / other.dot(other);
			return new Point(other.x * scale, other.y * scale);
		}
		/**
		* Returns a new point with the {@link #x} and {@link #y} values clamped to
		* the range between the given minimum and maximum points. The object
		* itself is not modified!
		*
		* @param min the point with the smallest values
		* @param max the point with the largest values
		* @return the clamped point as a new point
		*
		* @example
		* var point = new Point(-5, 150);
		* var clampPoint = point.clamp(new Point(0, 0), new Point(100, 100));
		* console.log(clampPoint); // {x: 0, y: 100}
		*
		* @example
		* // Keep a point inside a rectangle:
		* var rect = new Rectangle(10, 20, 100, 50);
		* var point = new Point(200, 40);
		* var clampPoint = point.clamp(rect.topLeft, rect.bottomRight);
		* console.log(clampPoint); // {x: 110, y: 40}
		*/
		clamp(min, max) {
			const { x: minX, y: minY } = Point.from(min);
			const { x: maxX, y: maxY } = Point.from(max);
			return new Point(clamp(this.x, minX, maxX), clamp(this.y, minY, maxY));
		}
		/**
		* Returns the passed point if it is one already, or else a new point
		* created from the passed values, as {@link Point()} reads them. A number
		* makes a point only together with its y-coordinate.
		*
		* @param point
		* @param y
		*/
		static from(point, y) {
			if (point instanceof Point) return point;
			else if (typeof point === "number" && typeof y !== "number") throw new TypeError(`Invalid point: ${point}. Pass [x, y].`);
			else return new Point(point, y);
		}
		/**
		* Returns the passed point if it is one already, or else a new point
		* created from the passed values, where a single number stands for both
		* coordinates, as in `point.multiply(2)`, translations and scale factors.
		*
		* @param point
		* @param y
		*/
		static coerce(point, y) {
			return typeof point === "number" && y === void 0 ? new Point(point, point) : Point.from(point, y);
		}
		/**
		* Returns a new point object with the smallest {@link #x} and
		* {@link #y} of the supplied points.
		*
		* @param point1
		* @param point2
		* @return the newly created point object
		*
		* @example
		* var point1 = new Point(10, 100);
		* var point2 = new Point(200, 5);
		* var minPoint = Point.min(point1, point2);
		* console.log(minPoint); // {x: 10, y: 5}
		*
		* @example
		* // Find the minimum of multiple points:
		* var point1 = new Point(60, 100);
		* var point2 = new Point(200, 5);
		* var point3 = new Point(250, 35);
		* [point1, point2, point3].reduce(Point.min) // {x: 60, y: 5}
		*/
		static min(point1, point2) {
			const first = Point.from(point1);
			const second = Point.from(point2);
			return new Point(Math.min(first.x, second.x), Math.min(first.y, second.y));
		}
		/**
		* Returns a new point object with the largest {@link #x} and
		* {@link #y} of the supplied points.
		*
		* @param point1
		* @param point2
		* @return the newly created point object
		*
		* @example
		* var point1 = new Point(10, 100);
		* var point2 = new Point(200, 5);
		* var maxPoint = Point.max(point1, point2);
		* console.log(maxPoint); // {x: 200, y: 100}
		*
		* @example
		* // Find the maximum of multiple points:
		* var point1 = new Point(60, 100);
		* var point2 = new Point(200, 5);
		* var point3 = new Point(250, 35);
		* [point1, point2, point3].reduce(Point.max) // {x: 250, y: 100}
		*/
		static max(point1, point2) {
			const first = Point.from(point1);
			const second = Point.from(point2);
			return new Point(Math.max(first.x, second.x), Math.max(first.y, second.y));
		}
		/**
		* Returns a point object with random {@link #x} and {@link #y} values
		* between `0` and `1`.
		*
		* @return the newly created point object
		*
		* @example
		* var maxPoint = new Point(100, 100);
		* var randomPoint = Point.random();
		*
		* // A point between {x:0, y:0} and {x:100, y:100}:
		* var point = maxPoint * randomPoint;
		*/
		static random() {
			return new Point(Math.random(), Math.random());
		}
		static isCollinear(x1, y1, x2, y2) {
			return Math.abs(x1 * y2 - y1 * x2) <= Math.sqrt((x1 * x1 + y1 * y1) * (x2 * x2 + y2 * y2)) * TRIGONOMETRIC_EPSILON;
		}
		static isOrthogonal(x1, y1, x2, y2) {
			return Math.abs(x1 * x2 + y1 * y2) <= Math.sqrt((x1 * x1 + y1 * y1) * (x2 * x2 + y2 * y2)) * TRIGONOMETRIC_EPSILON;
		}
		/**
		* {@grouptitle Math Functions}
		*
		* Returns a new point with rounded {@link #x} and {@link #y} values. The
		* object itself is not modified!
		*
		*
		* @example
		* var point = new Point(10.2, 10.9);
		* var roundPoint = point.round();
		* console.log(roundPoint); // {x: 10, y: 11}
		*/
		round() {
			return new Point(Math.round(this.x), Math.round(this.y));
		}
		/**
		* Returns a new point with the nearest greater non-fractional values to the
		* specified {@link #x} and {@link #y} values. The object itself is not
		* modified!
		*
		*
		* @example
		* var point = new Point(10.2, 10.9);
		* var ceilPoint = point.ceil();
		* console.log(ceilPoint); // {x: 11, y: 11}
		*/
		ceil() {
			return new Point(Math.ceil(this.x), Math.ceil(this.y));
		}
		/**
		* Returns a new point with the nearest smaller non-fractional values to the
		* specified {@link #x} and {@link #y} values. The object itself is not
		* modified!
		*
		*
		* @example
		* var point = new Point(10.2, 10.9);
		* var floorPoint = point.floor();
		* console.log(floorPoint); // {x: 10, y: 10}
		*/
		floor() {
			return new Point(Math.floor(this.x), Math.floor(this.y));
		}
		/**
		* Returns a new point with the absolute values of the specified {@link #x}
		* and {@link #y} values. The object itself is not modified!
		*
		*
		* @example
		* var point = new Point(-5, 10);
		* var absPoint = point.abs();
		* console.log(absPoint); // {x: 5, y: 10}
		*/
		abs() {
			return new Point(Math.abs(this.x), Math.abs(this.y));
		}
		static {
			registerClasses$1({ Point: this });
		}
	};
	/**
	* An internal version of Point that notifies its owner of each change
	* through setting itself again on the property that produced it.
	*
	* @private
	* @internal
	*/
	var LinkedPoint = class extends Point {
		#x;
		#y;
		#owner;
		#key;
		constructor(x, y, owner, key) {
			super();
			this.#x = x;
			this.#y = y;
			this.#owner = owner;
			this.#key = key;
		}
		_set(x, y) {
			if (#x in this) {
				this.#x = x;
				this.#y = y;
				this.#owner[this.#key] = this;
			}
			return this;
		}
		get x() {
			return this.#x;
		}
		set x(x) {
			this.#x = x;
			this.#owner[this.#key] = this;
		}
		get y() {
			return this.#y;
		}
		set y(y) {
			this.#y = y;
			this.#owner[this.#key] = this;
		}
		get selected() {
			return !!(this.#owner._selection & this.#getSelection());
		}
		set selected(selected) {
			this.#owner._changeSelection(this.#getSelection(), selected);
		}
		#getSelection() {
			return this.#key === "position" ? ItemSelection.POSITION : 0;
		}
	};

//#endregion
//#region src/values/matrix.ts
	function createMatrix() {
		return [
			1,
			0,
			0,
			1,
			0,
			0
		];
	}
	function setMatrix(v, a, b, c, d, tx, ty) {
		v[0] = a;
		v[1] = b;
		v[2] = c;
		v[3] = d;
		v[4] = tx;
		v[5] = ty;
	}
	function resetMatrix(v) {
		setMatrix(v, 1, 0, 0, 1, 0, 0);
	}
	function appendMatrix(v, m) {
		const a1 = v[0];
		const b1 = v[1];
		const c1 = v[2];
		const d1 = v[3];
		const a2 = m[0];
		const b2 = m[2];
		const c2 = m[1];
		const d2 = m[3];
		const tx2 = m[4];
		const ty2 = m[5];
		v[0] = a2 * a1 + c2 * c1;
		v[2] = b2 * a1 + d2 * c1;
		v[1] = a2 * b1 + c2 * d1;
		v[3] = b2 * b1 + d2 * d1;
		v[4] += tx2 * a1 + ty2 * c1;
		v[5] += tx2 * b1 + ty2 * d1;
	}
	function prependMatrix(v, m) {
		const a1 = v[0];
		const b1 = v[1];
		const c1 = v[2];
		const d1 = v[3];
		const tx1 = v[4];
		const ty1 = v[5];
		const a2 = m[0];
		const b2 = m[2];
		const c2 = m[1];
		const d2 = m[3];
		const tx2 = m[4];
		const ty2 = m[5];
		v[0] = a2 * a1 + b2 * b1;
		v[2] = a2 * c1 + b2 * d1;
		v[1] = c2 * a1 + d2 * b1;
		v[3] = c2 * c1 + d2 * d1;
		v[4] = a2 * tx1 + b2 * ty1 + tx2;
		v[5] = c2 * tx1 + d2 * ty1 + ty2;
	}
	function translateMatrix(v, x, y) {
		v[4] += x * v[0] + y * v[2];
		v[5] += x * v[1] + y * v[3];
	}
	function scaleMatrix(v, x, y) {
		v[0] *= x;
		v[1] *= x;
		v[2] *= y;
		v[3] *= y;
	}
	function rotateMatrix(v, angle, x = 0, y = 0) {
		angle *= Math.PI / 180;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const tx = x - x * cos + y * sin;
		const ty = y - x * sin - y * cos;
		const a = v[0];
		const b = v[1];
		const c = v[2];
		const d = v[3];
		v[0] = cos * a + sin * c;
		v[1] = cos * b + sin * d;
		v[2] = -sin * a + cos * c;
		v[3] = -sin * b + cos * d;
		v[4] += tx * a + ty * c;
		v[5] += tx * b + ty * d;
	}
	function transformPoint(v, { x, y }, dest) {
		return (dest ?? new Point())._set(x * v[0] + y * v[2] + v[4], x * v[1] + y * v[3] + v[5]);
	}
	function inverseTransformPoint(v, point) {
		const a = v[0];
		const b = v[1];
		const c = v[2];
		const d = v[3];
		const det = a * d - b * c;
		const x = point.x - v[4];
		const y = point.y - v[5];
		return new Point((x * d - y * c) / det, (y * a - x * b) / det);
	}

//#endregion
//#region src/basic/Matrix.ts
/**
	* An affine transformation matrix performs a linear mapping from 2D
	* coordinates to other 2D coordinates that preserves the "straightness" and
	* "parallelness" of lines.
	*
	* Such a coordinate transformation can be represented by a 3 row by 3
	* column matrix with an implied last row of `[ 0 0 1 ]`. This matrix
	* transforms source coordinates `(x, y)` into destination coordinates `(x',y')`
	* by considering them to be a column vector and multiplying the coordinate
	* vector by the matrix according to the following process:
	*
	*     [ x ]   [ a  c  tx ] [ x ]   [ a * x + c * y + tx ]
	*     [ y ] = [ b  d  ty ] [ y ] = [ b * x + d * y + ty ]
	*     [ 1 ]   [ 0  0  1  ] [ 1 ]   [         1          ]
	*
	* Note the locations of b and c.
	*
	* This class is optimized for speed and minimizes calculations based on its
	* knowledge of the underlying matrix (as opposed to say simply performing
	* matrix multiplication).
	*/
	var Matrix = class Matrix extends Base {
		constructor(a, b, c, d, tx, ty) {
			super();
			if (typeof a === "number" && ty !== void 0) this._values = [
				a,
				b,
				c,
				d,
				tx,
				ty
			];
			else {
				this._values = createMatrix();
				if (a !== void 0) this.set(a, b, c, d, tx, ty);
			}
		}
		/**
		* Sets the matrix to the passed values. Note that any sequence of
		* parameters that is supported by the various {@link Matrix()} constructors
		* also work for calls of `set()`.
		*
		* @param a the matrix or its values to copy, or its `a` value, followed
		*     by `b`, `c`, `d`, `tx` and `ty`
		*/
		set(a, b, c, d, tx, ty) {
			if (typeof a === "number" && ty !== void 0) this._set(a, b, c, d, tx, ty);
			else if (a === void 0) this.reset();
			else if (a instanceof Matrix) {
				const v = a._values;
				this._set(v[0], v[1], v[2], v[3], v[4], v[5]);
			} else if (Array.isArray(a)) this._set(a[0], a[1], a[2], a[3], a[4], a[5]);
			else throw new Error("Unsupported matrix parameters");
			return this;
		}
		_set(a, b, c, d, tx, ty) {
			setMatrix(this._values, a, b, c, d, tx, ty);
			this.#changed();
			return this;
		}
		_serialize(options, dictionary) {
			return serialize(this.values, options, true, dictionary);
		}
		#changed() {
			this._owner?._matrixChanged();
		}
		/**
		* @return a copy of this transform
		*/
		clone() {
			const v = this._values;
			return new Matrix(v[0], v[1], v[2], v[3], v[4], v[5]);
		}
		/**
		* Checks whether the two matrices describe the same transformation.
		*
		* @param matrix the matrix to compare this matrix to
		* @return {@true if the matrices are equal}
		*/
		equals(matrix) {
			const v = this._values;
			const m = matrix?._values;
			return !!(matrix === this || m && v[0] === m[0] && v[1] === m[1] && v[2] === m[2] && v[3] === m[3] && v[4] === m[4] && v[5] === m[5]);
		}
		/**
		* @return a string representation of this transform
		*/
		toString() {
			const { instance } = Formatter;
			const format = (...values) => values.map((value) => instance.number(value)).join(", ");
			const v = this._values;
			return `[[${format(v[0], v[2], v[4])}], [${format(v[1], v[3], v[5])}]]`;
		}
		/**
		* Resets the matrix by setting its values to the ones of the identity
		* matrix that results in no transformation.
		*/
		reset() {
			resetMatrix(this._values);
			this.#changed();
			return this;
		}
		/**
		* Attempts to apply the matrix to the content of item that it belongs to,
		* meaning its transformation is baked into the item's content or children.
		*
		* @param recursively controls whether to apply
		*     transformations recursively on children
		* @return {@true if the matrix was applied}
		*/
		apply(recursively = true, _setApplyMatrix) {
			return !!this._owner?._bakeMatrix?.(recursively, _setApplyMatrix);
		}
		translate(arg0, arg1) {
			const { x, y } = Point.coerce(arg0, arg1);
			translateMatrix(this._values, x, y);
			this.#changed();
			return this;
		}
		scale(arg0, arg1, arg2) {
			const hasVer = typeof arg1 === "number";
			const scale = Point.coerce(arg0, hasVer ? arg1 : void 0);
			const origin = hasVer ? arg2 : arg1;
			const center = origin ? Point.from(origin) : null;
			if (center) translateMatrix(this._values, center.x, center.y);
			scaleMatrix(this._values, scale.x, scale.y);
			if (center) translateMatrix(this._values, -center.x, -center.y);
			this.#changed();
			return this;
		}
		/**
		* Concatenates this matrix with a rotation transformation around an
		* anchor point.
		*
		* @param angle the angle of rotation measured in degrees
		* @param center the anchor point to rotate around
		* @return this affine transform
		*/
		rotate(angle, center) {
			const { x, y } = Point.from(center);
			rotateMatrix(this._values, angle, x, y);
			this.#changed();
			return this;
		}
		shear(arg0, arg1, arg2) {
			const hasVer = typeof arg1 === "number";
			const shear = Point.coerce(arg0, hasVer ? arg1 : void 0);
			const origin = hasVer ? arg2 : arg1;
			const center = origin ? Point.from(origin) : null;
			const v = this._values;
			if (center) translateMatrix(v, center.x, center.y);
			const a = v[0];
			const b = v[1];
			v[0] += shear.y * v[2];
			v[1] += shear.y * v[3];
			v[2] += shear.x * a;
			v[3] += shear.x * b;
			if (center) translateMatrix(v, -center.x, -center.y);
			this.#changed();
			return this;
		}
		skew(arg0, arg1, arg2) {
			const hasVer = typeof arg1 === "number";
			const skew = Point.coerce(arg0, hasVer ? arg1 : void 0);
			const center = hasVer ? arg2 : arg1;
			const toRadians = Math.PI / 180;
			const shear = new Point(Math.tan(skew.x * toRadians), Math.tan(skew.y * toRadians));
			return this.shear(shear, center);
		}
		/**
		* Appends the specified matrix to this matrix. This is the equivalent of
		* multiplying `(this matrix) * (specified matrix)`.
		*
		* @param matrix the matrix to append
		* @return this matrix, modified
		*/
		append(matrix) {
			if (matrix) {
				appendMatrix(this._values, matrix._values);
				this.#changed();
			}
			return this;
		}
		/**
		* Prepends the specified matrix to this matrix. This is the equivalent of
		* multiplying `(specified matrix) * (this matrix)`.
		*
		* @param matrix the matrix to prepend
		* @return this matrix, modified
		*/
		prepend(matrix) {
			if (matrix) {
				prependMatrix(this._values, matrix._values);
				this.#changed();
			}
			return this;
		}
		/**
		* Returns a new matrix as the result of appending the specified matrix to
		* this matrix. This is the equivalent of multiplying
		* `(this matrix) * (specified matrix)`.
		*
		* @param matrix the matrix to append
		* @return the newly created matrix
		*/
		appended(matrix) {
			return this.clone().append(matrix);
		}
		/**
		* Returns a new matrix as the result of prepending the specified matrix
		* to this matrix. This is the equivalent of multiplying
		* `(specified matrix) * (this matrix)`.
		*
		* @param matrix the matrix to prepend
		* @return the newly created matrix
		*/
		prepended(matrix) {
			return this.clone().prepend(matrix);
		}
		/**
		* Inverts the matrix, causing it to perform the opposite transformation.
		* If the matrix is not invertible (in which case {@link #isSingular()}
		* returns true), `null` is returned.
		*
		* @return this matrix, or `null`, if the matrix is singular.
		*/
		invert() {
			let res = null;
			if (this.isInvertible()) {
				const v = this._values;
				const a = v[0];
				const b = v[1];
				const c = v[2];
				const d = v[3];
				const tx = v[4];
				const ty = v[5];
				const det = a * d - b * c;
				v[0] = d / det;
				v[1] = -b / det;
				v[2] = -c / det;
				v[3] = a / det;
				v[4] = (c * ty - d * tx) / det;
				v[5] = (b * tx - a * ty) / det;
				res = this;
				this.#changed();
			}
			return res;
		}
		/**
		* Creates a new matrix that is the inversion of this matrix, causing it to
		* perform the opposite transformation. If the matrix is not invertible (in
		* which case {@link #isSingular()} returns true), `null` is returned.
		*
		* @return the inverted matrix, or `null`, if the matrix is singular
		*/
		inverted() {
			return this.clone().invert();
		}
		/**
		* A private helper function to create a clone of this matrix, without the
		* translation factored in.
		*
		* @return a clone of this matrix, with {@link #tx} and {@link #ty}
		* set to `0`.
		*/
		_shiftless() {
			const v = this._values;
			return new Matrix(v[0], v[1], v[2], v[3], 0, 0);
		}
		_orNullIfIdentity() {
			return this.isIdentity() ? null : this;
		}
		/**
		* @return whether this matrix is the identity matrix
		*/
		isIdentity() {
			const v = this._values;
			return v[0] === 1 && v[1] === 0 && v[2] === 0 && v[3] === 1 && v[4] === 0 && v[5] === 0;
		}
		/**
		* Checks whether the matrix is invertible. A matrix is not invertible if
		* the determinant is 0 or any value is infinite or NaN.
		*
		* @return whether the matrix is invertible
		*/
		isInvertible() {
			const v = this._values;
			const det = v[0] * v[3] - v[2] * v[1];
			return !!det && !isNaN(det) && isFinite(v[4]) && isFinite(v[5]);
		}
		_getMeanScale() {
			const v = this._values;
			return Math.sqrt(Math.abs(v[0] * v[3] - v[1] * v[2]));
		}
		/**
		* Checks whether the matrix is singular or not. Singular matrices cannot be
		* inverted.
		*
		* @return whether the matrix is singular
		*/
		isSingular() {
			return !this.isInvertible();
		}
		transform(src, dst, count) {
			return count === void 0 ? this._transformPoint(Point.from(src, dst)) : this._transformCoordinates(src, dst, count);
		}
		/**
		* A faster version of transform that only takes one point and does not
		* attempt to convert it.
		*/
		_transformPoint(point, dest) {
			return transformPoint(this._values, point, dest);
		}
		_transformCoordinates(src, dst, count) {
			const v = this._values;
			for (let i = 0, max = 2 * count; i < max; i += 2) {
				const x = src[i];
				const y = src[i + 1];
				dst[i] = x * v[0] + y * v[2] + v[4];
				dst[i + 1] = x * v[1] + y * v[3] + v[5];
			}
			return dst;
		}
		_transformCorners(rect) {
			const x1 = rect.x;
			const y1 = rect.y;
			const x2 = x1 + rect.width;
			const y2 = y1 + rect.height;
			const coords = [
				x1,
				y1,
				x2,
				y1,
				x2,
				y2,
				x1,
				y2
			];
			return this._transformCoordinates(coords, coords, 4);
		}
		/**
		* Returns the 'transformed' bounds rectangle by transforming each corner
		* point and finding the new bounding box to these points. This is not
		* really the transformed rectangle!
		*/
		_transformBounds(bounds, dest) {
			const coords = this._transformCorners(bounds);
			const min = coords.slice(0, 2);
			const max = min.slice();
			for (let i = 2; i < 8; i++) {
				const val = coords[i];
				const j = i & 1;
				if (val < min[j]) min[j] = val;
				else if (val > max[j]) max[j] = val;
			}
			return (dest ?? new Rectangle())._set(min[0], min[1], max[0] - min[0], max[1] - min[1]);
		}
		/**
		* Inverse transforms a point and returns the result.
		*
		* @param point the point to be transformed
		*/
		inverseTransform(point, y) {
			return this._inverseTransform(Point.from(point, y));
		}
		_inverseTransform(point) {
			return this.isInvertible() ? inverseTransformPoint(this._values, point) : null;
		}
		/**
		* Decomposes the affine transformation described by this matrix into
		* `scaling`, `rotation` and `skewing`, and returns an object with
		* these properties.
		*
		* @return the decomposed matrix
		*/
		decompose() {
			const v = this._values;
			const a = v[0];
			const b = v[1];
			const c = v[2];
			const d = v[3];
			const det = a * d - b * c;
			const { sqrt, atan2 } = Math;
			const degrees = 180 / Math.PI;
			let rotate;
			let scale;
			let skew;
			if (a !== 0 || b !== 0) {
				const r = sqrt(a * a + b * b);
				rotate = Math.acos(a / r) * (b > 0 ? 1 : -1);
				scale = [r, det / r];
				skew = [atan2(a * c + b * d, r * r), 0];
			} else if (c !== 0 || d !== 0) {
				const s = sqrt(c * c + d * d);
				rotate = Math.asin(c / s) * (d > 0 ? 1 : -1);
				scale = [det / s, s];
				skew = [0, atan2(a * c + b * d, s * s)];
			} else {
				rotate = 0;
				skew = scale = [0, 0];
			}
			return {
				translation: this.translation,
				rotation: rotate * degrees,
				scaling: new Point(scale),
				skewing: new Point(skew[0] * degrees, skew[1] * degrees)
			};
		}
		/**
		* The matrix values as an array, in the same sequence as they are passed
		* to {@link Matrix()}.
		*/
		get values() {
			return [...this._values];
		}
		/**
		* The translation of the matrix as a vector.
		*/
		get translation() {
			const v = this._values;
			return new Point(v[4], v[5]);
		}
		/**
		* The scaling values of the matrix, if it can be decomposed.
		*
		* @see #decompose()
		*/
		get scaling() {
			return this.decompose().scaling;
		}
		/**
		* The rotation angle of the matrix, if it can be decomposed.
		*
		* @see #decompose()
		*/
		get rotation() {
			return this.decompose().rotation;
		}
		/**
		* Applies this matrix to the specified Canvas Context.
		*
		* @param ctx
		*/
		applyToContext(ctx) {
			if (!this.isIdentity()) {
				const v = this._values;
				ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
			}
		}
		/**
		* Returns the horizontal and vertical half-extents of a circle of the
		* given radius, transformed by the matrix, if any.
		*/
		static _getCircleExtents(radius, matrix) {
			if (!matrix) return [radius, radius];
			const v = matrix._values;
			const a = v[0];
			const b = v[1];
			const c = v[2];
			const d = v[3];
			return [radius * Math.sqrt(a * a + c * c), radius * Math.sqrt(b * b + d * d)];
		}
		/**
		* The value that affects the transformation along the x axis when scaling
		* or rotating, positioned at (0, 0) in the transformation matrix.
		*/
		get a() {
			return this._values[0];
		}
		set a(a) {
			this._values[0] = a;
			this.#changed();
		}
		/**
		* The value that affects the transformation along the y axis when rotating
		* or skewing, positioned at (1, 0) in the transformation matrix.
		*/
		get b() {
			return this._values[1];
		}
		set b(b) {
			this._values[1] = b;
			this.#changed();
		}
		/**
		* The value that affects the transformation along the x axis when rotating
		* or skewing, positioned at (0, 1) in the transformation matrix.
		*/
		get c() {
			return this._values[2];
		}
		set c(c) {
			this._values[2] = c;
			this.#changed();
		}
		/**
		* The value that affects the transformation along the y axis when scaling
		* or rotating, positioned at (1, 1) in the transformation matrix.
		*/
		get d() {
			return this._values[3];
		}
		set d(d) {
			this._values[3] = d;
			this.#changed();
		}
		/**
		* The distance by which to translate along the x axis, positioned at (2, 0)
		* in the transformation matrix.
		*/
		get tx() {
			return this._values[4];
		}
		set tx(tx) {
			this._values[4] = tx;
			this.#changed();
		}
		/**
		* The distance by which to translate along the y axis, positioned at (2, 1)
		* in the transformation matrix.
		*/
		get ty() {
			return this._values[5];
		}
		set ty(ty) {
			this._values[5] = ty;
			this.#changed();
		}
		static {
			registerClasses$1({ Matrix: this });
		}
	};
	function createTransform(key, value, ver, center, origin) {
		const matrix = new Matrix();
		const method = matrix[key];
		return typeof ver === "number" ? method.call(matrix, value, ver, center ?? origin) : method.call(matrix, value, ver ?? origin);
	}

//#endregion
//#region src/basic/Line.ts
/**
	* The Line object represents a straight line from a point to a second point,
	* or from a point in the direction of a vector. It ends at its two points,
	* unless it's {@link #infinite}, and then runs on through them in both
	* directions. {@link TextRange#baseline} returns a line.
	*
	* @example
	* var line = new Line([0, 0], [100, 0]);
	* console.log(line.getDistance([50, 20])); // 20
	* console.log(line.getDistance([130, 40])); // 50
	* console.log(line.intersect(new Line([50, -10], [50, 10]))); // { x: 50, y: 0 }
	*
	* var axis = new Line({ point: [0, 0], vector: [1, 0], infinite: true });
	* console.log(axis.getDistance([130, 40])); // 40
	*/
	var Line = class Line extends Base {
		static {
			registerClasses$1({ Line: this });
		}
		#px;
		#py;
		#vx;
		#vy;
		#infinite;
		constructor(arg0, arg1) {
			super();
			const { from, to, point = from, vector, infinite = false } = arg1 === void 0 ? arg0 : {
				from: arg0,
				to: arg1
			};
			const { x, y } = Point.from(point);
			const { x: vx, y: vy } = vector ? Point.from(vector) : Point.from(to).subtract(x, y);
			this.#px = x;
			this.#py = y;
			this.#vx = vx;
			this.#vy = vy;
			this.#infinite = infinite;
		}
		/**
		* The line's point, where it starts.
		*/
		get point() {
			return new Point(this.#px, this.#py);
		}
		/**
		* The line's vector, from its point to its second point.
		*/
		get vector() {
			return new Point(this.#vx, this.#vy);
		}
		/**
		* The length of the line, from its point to its second point.
		*/
		get length() {
			return this.vector.length;
		}
		/**
		* Specifies whether the line runs on through its points in both
		* directions, instead of ending at them.
		*/
		get infinite() {
			return this.#infinite;
		}
		/**
		* Returns the point where the line intersects the other line, within the
		* ends of each line that isn't infinite.
		*
		* @param line the other line
		* @return the point of intersection, or `undefined` if the lines don't
		*     intersect or are collinear
		*/
		intersect(line) {
			return Line.intersect(this.#px, this.#py, this.#vx, this.#vy, line.#px, line.#py, line.#vx, line.#vy, true, this.#infinite, line.#infinite);
		}
		/**
		* Returns on which side of the line the point lies, seen along its vector:
		* `1` to the left, `-1` to the right, and `0` on the line. A point beyond
		* the ends of a line that isn't infinite lies on the side of the end it's
		* beyond, `-1` before its point and `1` after its second point.
		*
		* @param point the point to check
		* @return `-1`, `0` or `1`
		*/
		getSide(point) {
			const { x, y } = Point.from(point);
			return Line.getSide(this.#px, this.#py, this.#vx, this.#vy, x, y, true, this.#infinite);
		}
		/**
		* Returns the distance of the point from the line, which is the distance
		* from its nearest end for points beyond the ends of a line that isn't
		* infinite.
		*
		* @param point the point to measure the distance of
		* @return the distance of the point from the line
		*/
		getDistance(point, y) {
			const other = Point.from(point, y);
			const px = this.#px;
			const py = this.#py;
			const vx = this.#vx;
			const vy = this.#vy;
			if (this.#infinite) return Line.getDistance(px, py, vx, vy, other.x, other.y, true);
			else {
				const dx = other.x - px;
				const dy = other.y - py;
				const u = clamp((dx * vx + dy * vy) / (vx * vx + vy * vy) || 0, 0, 1);
				return Math.hypot(dx - u * vx, dy - u * vy);
			}
		}
		/**
		* Returns the distance of the point from the line as
		* {@link #getDistance(point)} measures it, positive on the side where
		* {@link #getSide(point)} returns `1` and negative where it returns `-1`.
		*
		* @param point the point to measure the distance of
		* @return the signed distance of the point from the line
		*/
		getSignedDistance(point, y) {
			const other = Point.from(point, y);
			return this.#infinite ? Line.getSignedDistance(this.#px, this.#py, this.#vx, this.#vy, other.x, other.y, true) : this.getSide(other) * this.getDistance(other);
		}
		/**
		* Checks whether the line runs in the same or the opposite direction as
		* the other line, which it then lies on or runs parallel to.
		*
		* @param line the other line
		* @return {@true if the lines are collinear}
		*/
		isCollinear(line) {
			return Point.isCollinear(this.#vx, this.#vy, line.#vx, line.#vy);
		}
		/**
		* Checks whether the line is perpendicular to the other line.
		*
		* @param line the other line
		* @return {@true if the lines are orthogonal}
		*/
		isOrthogonal(line) {
			return Point.isOrthogonal(this.#vx, this.#vy, line.#vx, line.#vy);
		}
		/**
		* @return a string representation of the line
		*/
		toString() {
			return `{ point: ${this.point}, vector: ${this.vector}${this.#infinite ? ", infinite: true" : ""} }`;
		}
		/** @private */
		static intersect(p1x, p1y, v1x, v1y, p2x, p2y, v2x, v2y, asVector, isInfinite1, isInfinite2) {
			if (!asVector) {
				v1x -= p1x;
				v1y -= p1y;
				v2x -= p2x;
				v2y -= p2y;
			}
			const cross = v1x * v2y - v1y * v2x;
			if (!isMachineZero(cross)) {
				const dx = p1x - p2x;
				const dy = p1y - p2y;
				let u1 = (v2x * dy - v2y * dx) / cross;
				const u2 = (v1x * dy - v1y * dx) / cross;
				const uMin = -EPSILON;
				const uMax = 1 + EPSILON;
				if ((isInfinite1 || uMin < u1 && u1 < uMax) && (isInfinite2 || uMin < u2 && u2 < uMax)) {
					if (!isInfinite1) u1 = u1 <= 0 ? 0 : u1 >= 1 ? 1 : u1;
					return new Point(p1x + u1 * v1x, p1y + u1 * v1y);
				}
			}
		}
		/** @private */
		static getSide(px, py, vx, vy, x, y, asVector, isInfinite) {
			if (!asVector) {
				vx -= px;
				vy -= py;
			}
			const v2x = x - px;
			const v2y = y - py;
			let ccw = v2x * vy - v2y * vx;
			if (!isInfinite && isMachineZero(ccw)) {
				ccw = (v2x * vx + v2y * vy) / (vx * vx + vy * vy);
				if (ccw >= 0 && ccw <= 1) ccw = 0;
			}
			return ccw < 0 ? -1 : ccw > 0 ? 1 : 0;
		}
		/** @private */
		static getSignedDistance(px, py, vx, vy, x, y, asVector) {
			if (!asVector) {
				vx -= px;
				vy -= py;
			}
			return vx === 0 ? vy > 0 ? x - px : px - x : vy === 0 ? vx < 0 ? y - py : py - y : ((x - px) * vy - (y - py) * vx) / (vy > vx ? Math.abs(vy) * Math.sqrt(1 + vx * vx / (vy * vy)) : Math.abs(vx) * Math.sqrt(1 + vy * vy / (vx * vx)));
		}
		/** @private */
		static getDistance(px, py, vx, vy, x, y, asVector) {
			return Math.abs(Line.getSignedDistance(px, py, vx, vy, x, y, asVector));
		}
	};

//#endregion
//#region src/values/arcs.ts
	function createArcThrough(from, through, to) {
		const center = new Line({
			point: from.add(through).divide(2),
			vector: through.subtract(from).rotate(90),
			infinite: true
		}).intersect(new Line({
			point: through.add(to).divide(2),
			vector: to.subtract(through).rotate(90),
			infinite: true
		}));
		const throughSide = new Line(from, to).getSide(through);
		if (center) {
			let extent = from.subtract(center).getDirectedAngle(to.subtract(center));
			const centerSide = new Line({
				from,
				to,
				infinite: true
			}).getSide(center);
			if (centerSide === 0) extent = throughSide * Math.abs(extent);
			else if (throughSide === centerSide) extent += extent < 0 ? 360 : -360;
			return getArc(from, to, center, extent);
		} else if (!throughSide) return getLine(from, to);
		else throw new Error("Cannot create an arc with the given arguments");
	}
	function createArcAround(from, center, angle) {
		return getArc(from, center.add(from.subtract(center).rotate(angle)), center, angle);
	}
	function createArcTowards(from, tangent, to) {
		const normal = tangent.rotate(90);
		const vector = to.subtract(from);
		const distance = vector.dot(normal);
		if (!isZero(distance)) {
			const center = from.add(normal.multiply(vector.dot(vector) / (2 * distance)));
			let extent = from.subtract(center).getDirectedAngle(to.subtract(center));
			if (extent * distance < 0) extent += distance > 0 ? 360 : -360;
			return getArc(from, to, center, extent);
		} else if (vector.dot(tangent) > 0) return getLine(from, to);
		else throw new Error("Cannot create an arc with the given arguments");
	}
	function createEllipticArc(from, to, radius, rotation, clockwise, large) {
		const { abs, sqrt } = Math;
		if (from.equals(to)) return [];
		else if (isZero(radius.width) || isZero(radius.height)) return getLine(from, to);
		else {
			const middle = from.add(to).divide(2);
			const { x, y } = from.subtract(middle).rotate(-rotation);
			let rx = abs(radius.width);
			let ry = abs(radius.height);
			let rxSq = rx * rx;
			let rySq = ry * ry;
			const xSq = x * x;
			const ySq = y * y;
			let factor = sqrt(xSq / rxSq + ySq / rySq);
			if (factor > 1) {
				rx *= factor;
				ry *= factor;
				rxSq = rx * rx;
				rySq = ry * ry;
			}
			factor = (rxSq * rySq - rxSq * ySq - rySq * xSq) / (rxSq * ySq + rySq * xSq);
			if (abs(factor) < 1e-12) factor = 0;
			if (factor < 0) throw new Error("Cannot create an arc with the given arguments");
			const center = new Point(rx * y / ry, -ry * x / rx).multiply((large === clockwise ? -1 : 1) * sqrt(factor)).rotate(rotation).add(middle);
			const matrix = createMatrix();
			translateMatrix(matrix, center.x, center.y);
			rotateMatrix(matrix, rotation);
			scaleMatrix(matrix, rx, ry);
			let extent = inverseTransformPoint(matrix, from).getDirectedAngle(inverseTransformPoint(matrix, to));
			if (!clockwise && extent > 0) extent -= 360;
			else if (clockwise && extent < 0) extent += 360;
			return getArc(from, to, center, extent, matrix);
		}
	}
	const circle = [
		[
			[1, 0],
			[0, -KAPPA],
			[0, KAPPA]
		],
		[
			[0, 1],
			[KAPPA, 0],
			[-KAPPA, 0]
		],
		[
			[-1, 0],
			[0, KAPPA],
			[0, -KAPPA]
		],
		[
			[0, -1],
			[-KAPPA, 0],
			[KAPPA, 0]
		]
	];
	function createEllipse({ x, y }, { width, height }) {
		return circle.map(([[px, py], [inX, inY], [outX, outY]]) => [
			[x + px * width, y + py * height],
			[inX * width, inY * height],
			[outX * width, outY * height]
		]);
	}
	function createRectangle({ left, top, right, bottom, width, height }, radius) {
		if (radius.isZero()) return [
			[left, top],
			[right, top],
			[right, bottom],
			[left, bottom]
		].map((point) => [
			point,
			[0, 0],
			[0, 0]
		]);
		else {
			const rx = Math.min(radius.width, width / 2);
			const ry = Math.min(radius.height, height / 2);
			const hx = rx * KAPPA;
			const hy = ry * KAPPA;
			return [
				[
					[left + rx, top],
					[-hx, 0],
					[0, 0]
				],
				[
					[right - rx, top],
					[0, 0],
					[hx, 0]
				],
				[
					[right, top + ry],
					[0, -hy],
					[0, 0]
				],
				[
					[right, bottom - ry],
					[0, 0],
					[0, hy]
				],
				[
					[right - rx, bottom],
					[hx, 0],
					[0, 0]
				],
				[
					[left + rx, bottom],
					[0, 0],
					[-hx, 0]
				],
				[
					[left, bottom - ry],
					[0, hy],
					[0, 0]
				],
				[
					[left, top + ry],
					[0, 0],
					[0, -hy]
				]
			];
		}
	}
	function getArc(from, to, center, extent, matrix) {
		const { abs, ceil, cos, sin, PI } = Math;
		const count = ceil((abs(extent) - ANGULAR_EPSILON) / 90);
		if (count) {
			const step = extent / count;
			const half = step * PI / 360;
			const z = 4 / 3 * sin(half) / (1 + cos(half));
			const segments = [];
			let vector = matrix ? inverseTransformPoint(matrix, from) : from.subtract(center);
			for (let i = 0; i <= count; i++) {
				const point = i === count ? to : matrix ? transformPoint(matrix, vector) : center.add(vector);
				const getHandle = (angle) => {
					const handle = vector.rotate(angle).multiply(z);
					return matrix ? transformPoint(matrix, vector.add(handle)).subtract(point) : handle;
				};
				segments.push([
					getValues(i > 0 ? point : from),
					i > 0 ? getValues(getHandle(-90)) : [0, 0],
					i < count ? getValues(getHandle(90)) : [0, 0]
				]);
				vector = vector.rotate(step);
			}
			return segments;
		} else if (extent && !to.equals(from)) return getLine(from, to);
		else return [];
	}
	function getLine(from, to) {
		return [[
			getValues(from),
			[0, 0],
			[0, 0]
		], [
			getValues(to),
			[0, 0],
			[0, 0]
		]];
	}
	function getValues({ x, y }) {
		return [x, y];
	}

//#endregion
//#region src/values/curve.ts
	function isStraightCurve(v) {
		return testHandles(hasStraightHandles, v);
	}
	function subdivideCurve(v, t = .5) {
		const x0 = v[0];
		const y0 = v[1];
		const x1 = v[2];
		const y1 = v[3];
		const x2 = v[4];
		const y2 = v[5];
		const x3 = v[6];
		const y3 = v[7];
		const u = 1 - t;
		const x4 = u * x0 + t * x1;
		const y4 = u * y0 + t * y1;
		const x5 = u * x1 + t * x2;
		const y5 = u * y1 + t * y2;
		const x6 = u * x2 + t * x3;
		const y6 = u * y2 + t * y3;
		const x7 = u * x4 + t * x5;
		const y7 = u * y4 + t * y5;
		const x8 = u * x5 + t * x6;
		const y8 = u * y5 + t * y6;
		const x9 = u * x7 + t * x8;
		const y9 = u * y7 + t * y8;
		return [[
			x0,
			y0,
			x4,
			y4,
			x7,
			y7,
			x9,
			y9
		], [
			x9,
			y9,
			x8,
			y8,
			x6,
			y6,
			x3,
			y3
		]];
	}
	function getMonoCurves(v, dir) {
		const curves = [];
		const io = dir ? 0 : 1;
		const o0 = v[io + 0];
		const o1 = v[io + 2];
		const o2 = v[io + 4];
		const o3 = v[io + 6];
		if (o0 >= o1 === o1 >= o2 && o1 >= o2 === o2 >= o3 || isStraightCurve(v)) curves.push(v);
		else {
			const a = 3 * (o1 - o2) - o0 + o3;
			const b = 2 * (o0 + o2) - 4 * o1;
			const c = o1 - o0;
			const tMin = CURVETIME_EPSILON;
			const tMax = 1 - tMin;
			const roots = [];
			const n = solveQuadratic(a, b, c, roots, tMin, tMax);
			if (!n) curves.push(v);
			else {
				roots.sort((a, b) => a - b);
				let t = roots[0];
				let parts = subdivideCurve(v, t);
				curves.push(parts[0]);
				if (n > 1) {
					t = (roots[1] - t) / (1 - t);
					parts = subdivideCurve(parts[1], t);
					curves.push(parts[0]);
				}
				curves.push(parts[1]);
			}
		}
		return curves;
	}
	function solveCurve(v, coord, val, roots, min, max) {
		const v0 = v[coord];
		const v1 = v[coord + 2];
		const v2 = v[coord + 4];
		const v3 = v[coord + 6];
		let res = 0;
		if (!(v0 < val && v3 < val && v1 < val && v2 < val || v0 > val && v3 > val && v1 > val && v2 > val)) {
			const c = 3 * (v1 - v0);
			const b = 3 * (v2 - v1) - c;
			const a = v3 - v0 - c - b;
			res = solveCubic(a, b, c, v0 - val, roots, min, max);
		}
		return res;
	}
	function getCurvePart(v, from, to) {
		const flip = from > to;
		if (flip) {
			const tmp = from;
			from = to;
			to = tmp;
		}
		if (from > 0) v = subdivideCurve(v, from)[1];
		if (to < 1) v = subdivideCurve(v, (to - from) / (1 - from))[0];
		return flip ? [
			v[6],
			v[7],
			v[4],
			v[5],
			v[2],
			v[3],
			v[0],
			v[1]
		] : v;
	}
	function isFlatCurve(v, flatness) {
		const x0 = v[0];
		const y0 = v[1];
		const x1 = v[2];
		const y1 = v[3];
		const x2 = v[4];
		const y2 = v[5];
		const x3 = v[6];
		const y3 = v[7];
		const ux = 3 * x1 - 2 * x0 - x3;
		const uy = 3 * y1 - 2 * y0 - y3;
		const vx = 3 * x2 - 2 * x3 - x0;
		const vy = 3 * y2 - 2 * y3 - y0;
		return Math.max(ux * ux, vx * vx) + Math.max(uy * uy, vy * vy) <= 16 * flatness * flatness;
	}
	function getCurveArea(v) {
		const x0 = v[0];
		const y0 = v[1];
		const x1 = v[2];
		const y1 = v[3];
		const x2 = v[4];
		const y2 = v[5];
		const x3 = v[6];
		const y3 = v[7];
		return 3 * ((y3 - y0) * (x1 + x2) - (x3 - x0) * (y1 + y2) + y1 * (x0 - x2) - x1 * (y0 - y2) + y3 * (x2 + x0 / 3) - x3 * (y2 + y0 / 3)) / 20;
	}
	function classifyCurve(v) {
		const x0 = v[0];
		const y0 = v[1];
		const x1 = v[2];
		const y1 = v[3];
		const x2 = v[4];
		const y2 = v[5];
		const x3 = v[6];
		const y3 = v[7];
		const a1 = x0 * (y3 - y2) + y0 * (x2 - x3) + x3 * y2 - y3 * x2;
		const a2 = x1 * (y0 - y3) + y1 * (x3 - x0) + x0 * y3 - y0 * x3;
		let d3 = 3 * (x2 * (y1 - y0) + y2 * (x0 - x1) + x1 * y0 - y1 * x0);
		let d2 = d3 - a2;
		let d1 = d2 - a2 + a1;
		const l = Math.sqrt(d1 * d1 + d2 * d2 + d3 * d3);
		const magnitude = Math.max(Math.abs(x0), Math.abs(y0), Math.abs(x1), Math.abs(y1), Math.abs(x2), Math.abs(y2), Math.abs(x3), Math.abs(y3));
		const s = l > magnitude * getEpsilon(magnitude) ? 1 / l : 0;
		const serpentine = "serpentine";
		d1 *= s;
		d2 *= s;
		d3 *= s;
		function type(type, t1, t2) {
			const tMin = CURVETIME_EPSILON;
			const tMax = 1 - tMin;
			const hasRoots = t1 !== void 0;
			const t1Ok = hasRoots && t1 > tMin && t1 < tMax;
			const t2Ok = t2 !== void 0 && t2 > tMin && t2 < tMax;
			if (hasRoots && (!(t1Ok || t2Ok) || type === "loop" && !(t1Ok && t2Ok))) return {
				type: "arch",
				roots: null
			};
			return {
				type,
				roots: t1Ok && t2Ok ? t1 < t2 ? [t1, t2] : [t2, t1] : t1Ok ? [t1] : t2Ok ? [t2] : null
			};
		}
		if (isZero(d1)) return isZero(d2) ? type(isZero(d3) ? "line" : "quadratic") : type(serpentine, d3 / (3 * d2));
		const d = 3 * d2 * d2 - 4 * d1 * d3;
		if (isZero(d)) return type("cusp", d2 / (2 * d1));
		const f1 = d > 0 ? Math.sqrt(d / 3) : Math.sqrt(-d);
		const f2 = 2 * d1;
		return type(d > 0 ? serpentine : "loop", (d2 + f1) / f2, (d2 - f1) / f2);
	}
	function getCurveLength(v, a = 0, b = 1) {
		if (isStraightCurve(v)) {
			let c = v;
			if (b < 1) {
				c = subdivideCurve(c, b)[0];
				a /= b;
			}
			if (a > 0) c = subdivideCurve(c, a)[1];
			const dx = c[6] - c[0];
			const dy = c[7] - c[1];
			return Math.sqrt(dx * dx + dy * dy);
		}
		const c = getCoefficients(v);
		return getPartLength(c, getLengthIntegrand(c), a, b);
	}
	const rootIterations$1 = 32;
	function getCurveTimeAt(v, offset, start = offset < 0 ? 1 : 0) {
		if (offset === 0) return start;
		const { abs } = Math;
		const epsilon = EPSILON;
		const forward = offset > 0;
		const a = forward ? start : 0;
		const b = forward ? 1 : start;
		const c = getCoefficients(v);
		const ds = getLengthIntegrand(c);
		const rangeLength = getPartLength(c, ds, a, b);
		const diff = abs(offset) - rangeLength;
		if (abs(diff) < epsilon) return forward ? b : a;
		else if (diff > epsilon) return null;
		const guess = offset / rangeLength;
		let length = 0;
		function f(t) {
			length += getPartLength(c, ds, start, t);
			start = t;
			return length - offset;
		}
		return findRoot$1(f, ds, start + guess, a, b, rootIterations$1, CURVETIME_EPSILON);
	}
	function getCurveTimeOf(v, point, tolerance) {
		const { abs } = Math;
		const x0 = v[0];
		const y0 = v[1];
		const x3 = v[6];
		const y3 = v[7];
		const px = point.x;
		const py = point.y;
		const epsilon = tolerance || getEpsilon(Math.max(abs(x0), abs(y0), abs(v[2]), abs(v[3]), abs(v[4]), abs(v[5]), abs(x3), abs(y3)), 1e-7);
		function isClose(x, y) {
			const dx = x - px;
			const dy = y - py;
			return Math.sqrt(dx * dx + dy * dy) <= epsilon;
		}
		if (isClose(x0, y0)) return 0;
		if (isClose(x3, y3)) return 1;
		const c = getCoefficients(v);
		const ax = c[0];
		const bx = c[1];
		const cx = c[2];
		const ay = c[3];
		const by = c[4];
		const cy = c[5];
		const roots = [];
		for (let i = 0; i < 2; i++) {
			const count = solveCurve(v, i, i ? py : px, roots, 0, 1);
			for (let j = 0; j < count; j++) {
				let t = roots[j];
				const x = getCoordinate(x0, x3, ax, bx, cx, t);
				const y = getCoordinate(y0, y3, ay, by, cy, t);
				if (isClose(x, y)) return t;
				const dx = (3 * ax * t + 2 * bx) * t + cx;
				const dy = (3 * ay * t + 2 * by) * t + cy;
				const length2 = dx * dx + dy * dy;
				if (length2) {
					t = Math.max(0, Math.min(1, t + ((px - x) * dx + (py - y) * dy) / length2));
					if (isClose(getCoordinate(x0, x3, ax, bx, cx, t), getCoordinate(y0, y3, ay, by, cy, t))) return t;
				}
			}
		}
		return null;
	}
	function getNearestCurveTime(v, point, tolerance) {
		const x0 = v[0];
		const y0 = v[1];
		const x3 = v[6];
		const y3 = v[7];
		const px = point.x;
		const py = point.y;
		if (isStraightCurve(v)) {
			const vx = x3 - x0;
			const vy = y3 - y0;
			const det = vx * vx + vy * vy;
			if (det === 0) return 0;
			const u = ((px - x0) * vx + (py - y0) * vy) / det;
			return u < 1e-12 ? 0 : u > 1 - 1e-12 ? 1 : getCurveTimeOf(v, new Point(x0 + u * vx, y0 + u * vy), tolerance);
		}
		const c = getCoefficients(v);
		const ax = c[0];
		const bx = c[1];
		const cx = c[2];
		const ay = c[3];
		const by = c[4];
		const cy = c[5];
		const count = 100;
		const distances = [];
		let minDistance = Infinity;
		let minT = 0;
		function getDistance(t) {
			const dx = getCoordinate(x0, x3, ax, bx, cx, t) - px;
			const dy = getCoordinate(y0, y3, ay, by, cy, t) - py;
			return dx * dx + dy * dy;
		}
		for (let i = 0; i <= count; i++) distances.push(getDistance(i / count));
		for (let i = 0; i <= count; i++) {
			let distance = distances[i];
			if ((i === 0 || distance < distances[i - 1]) && (i === count || distance <= distances[i + 1])) {
				let t = i / count;
				let step = 1 / 200;
				while (step > CURVETIME_EPSILON) {
					const t1 = t - step;
					const t2 = t + step;
					const distance1 = t1 >= 0 ? getDistance(t1) : Infinity;
					const distance2 = t2 <= 1 ? getDistance(t2) : Infinity;
					if (distance1 < distance && distance1 <= distance2) {
						t = t1;
						distance = distance1;
					} else if (distance2 < distance) {
						t = t2;
						distance = distance2;
					} else step /= 2;
				}
				if (distance < minDistance) {
					minDistance = distance;
					minT = t;
				}
			}
		}
		return minT;
	}
	function refineNearestCurveTime(v, point, t) {
		const [ax, bx, cx, ay, by, cy] = getCoefficients(v);
		const x0 = v[0] - point.x;
		const y0 = v[1] - point.y;
		return findRoot$1((t) => (((ax * t + bx) * t + cx) * t + x0) * ((3 * ax * t + 2 * bx) * t + cx) + (((ay * t + by) * t + cy) * t + y0) * ((3 * ay * t + 2 * by) * t + cy), (t) => {
			const dx = (3 * ax * t + 2 * bx) * t + cx;
			const dy = (3 * ay * t + 2 * by) * t + cy;
			return dx * dx + dy * dy + (((ax * t + bx) * t + cx) * t + x0) * (6 * ax * t + 2 * bx) + (((ay * t + by) * t + cy) * t + y0) * (6 * ay * t + 2 * by);
		}, t, 0, 1, 2, EPSILON);
	}
	function getCurvePoint(v, t) {
		return evaluate$1(v, t, 0, false);
	}
	function getCurveTangent(v, t) {
		return evaluate$1(v, t, 1, true);
	}
	function getWeightedCurveTangent(v, t) {
		return evaluate$1(v, t, 1, false);
	}
	function getCurveNormal(v, t) {
		return evaluate$1(v, t, 2, true);
	}
	function getWeightedCurveNormal(v, t) {
		return evaluate$1(v, t, 2, false);
	}
	function getCurvature(v, t) {
		return evaluate$1(v, t, 3, false).x;
	}
	function getCurvePeaks(v) {
		const c = getCoefficients(v);
		const ax = c[0];
		const bx = c[1];
		const cx = c[2];
		const ay = c[3];
		const by = c[4];
		const cy = c[5];
		const tMin = CURVETIME_EPSILON;
		const tMax = 1 - tMin;
		const roots = [];
		solveCubic(9 * (ax * ax + ay * ay), 9 * (ax * bx + by * ay), 2 * (bx * bx + by * by) + 3 * (cx * ax + cy * ay), cx * bx + by * cy, roots, tMin, tMax);
		return roots.sort((a, b) => a - b);
	}
	function getCurveReversals(v, tolerance) {
		let dx = v[6] - v[0];
		let dy = v[7] - v[1];
		for (let i = 0; i < 4; i += 2) {
			const hx = v[i + 2] - v[i];
			const hy = v[i + 3] - v[i + 1];
			if (hx * hx + hy * hy > dx * dx + dy * dy) {
				dx = hx;
				dy = hy;
			}
		}
		const length = Math.sqrt(dx * dx + dy * dy);
		const o = [];
		if (!length) return [];
		for (let i = 0; i < 8; i += 2) {
			const x = v[i] - v[0];
			const y = v[i + 1] - v[1];
			if (Math.abs(x * dy - y * dx) > tolerance * length) return [];
			o.push((x * dx + y * dy) / length);
		}
		const roots = [];
		const count = solveQuadratic(3 * (o[1] - o[2]) - o[0] + o[3], 2 * (o[0] + o[2]) - 4 * o[1], o[1] - o[0], roots, CURVETIME_EPSILON, 1 - CURVETIME_EPSILON);
		return count > 0 ? roots.slice(0, count).sort((a, b) => a - b) : [];
	}
	function getCurveTimesWithTangent(v, tangent) {
		const c = getCoefficients(v);
		const ax = 3 * c[0];
		const bx = 2 * c[1];
		const cx = c[2];
		const ay = 3 * c[3];
		const by = 2 * c[4];
		const cy = c[5];
		const normalized = tangent.normalize();
		const tx = normalized.x;
		const ty = normalized.y;
		let den = 2 * ax * ty - 2 * ay * tx;
		const times = [];
		if (Math.abs(den) < 1e-8) {
			const num = cx * ty - cy * tx;
			den = bx * ty - by * tx;
			if (den !== 0) {
				const t = -num / den;
				if (t >= 0 && t <= 1) times.push(t);
			}
		} else {
			const delta = (bx * bx - 4 * ax * cx) * ty * ty + (-2 * bx * by + 4 * ay * cx + 4 * ax * cy) * tx * ty + (by * by - 4 * ay * cy) * tx * tx;
			const k = bx * ty - by * tx;
			if (delta >= 0 && den !== 0) {
				const d = Math.sqrt(delta);
				const t0 = -(k + d) / den;
				const t1 = (-k + d) / den;
				if (t0 >= 0 && t0 <= 1) times.push(t0);
				if (t1 >= 0 && t1 <= 1) times.push(t1);
			}
		}
		return times;
	}
	function addCurveBounds(v0, v1, v2, v3, coord, padding, min, max, roots) {
		function add(value, padding) {
			const left = value - padding;
			const right = value + padding;
			if (left < min[coord]) min[coord] = left;
			if (right > max[coord]) max[coord] = right;
		}
		const minPad = min[coord] + padding;
		const maxPad = max[coord] - padding;
		if (v0 < minPad || v1 < minPad || v2 < minPad || v3 < minPad || v0 > maxPad || v1 > maxPad || v2 > maxPad || v3 > maxPad) {
			if (v1 < v0 !== v1 < v3 && v2 < v0 !== v2 < v3) {
				add(v0, 0);
				add(v3, 0);
			} else {
				const a = 3 * (v1 - v2) - v0 + v3;
				const b = 2 * (v0 + v2) - 4 * v1;
				const c = v1 - v0;
				const count = solveQuadratic(a, b, c, roots);
				const tMin = CURVETIME_EPSILON;
				const tMax = 1 - tMin;
				add(v3, 0);
				for (let i = 0; i < count; i++) {
					const t = roots[i];
					const u = 1 - t;
					if (tMin <= t && t <= tMax) add(u * u * u * v0 + 3 * u * u * t * v1 + 3 * u * t * t * v2 + t * t * t * v3, padding);
				}
			}
		}
	}
	function getCurveRayWinding(v, point, tolerance) {
		const { min, max, abs } = Math;
		let winding = 0;
		const { x, y } = point;
		const hasTolerance = tolerance != null;
		if (y >= min(v[1], v[3], v[5], v[7]) && y <= max(v[1], v[3], v[5], v[7]) && x <= max(v[0], v[2], v[4], v[6]) + (tolerance || 0)) {
			const monoCurves = getMonoCurves(v);
			const roots = [];
			for (let i = 0, l = monoCurves.length; i < l; i++) {
				const mv = monoCurves[i];
				const x0 = mv[0];
				const y0 = mv[1];
				const x3 = mv[6];
				const y3 = mv[7];
				const dir = y0 < y3 ? 1 : y0 > y3 ? -1 : 0;
				if (!dir) {
					if (hasTolerance && y === y0 && x >= min(x0, x3) - tolerance && x <= max(x0, x3) + tolerance) return null;
				} else if (y >= min(y0, y3) && y <= max(y0, y3)) {
					const px = y === y0 ? x0 : y === y3 ? x3 : solveCurve(mv, 1, y, roots, 0, 1) > 0 ? getCurvePoint(mv, roots[0]).x : abs(y - y0) < abs(y - y3) ? x0 : x3;
					if (hasTolerance && abs(px - x) <= tolerance) return null;
					else if (px > x && y < max(y0, y3)) winding += dir;
				}
			}
		}
		return winding;
	}
	function testHandles(test, v) {
		const x1 = v[0];
		const y1 = v[1];
		const x2 = v[6];
		const y2 = v[7];
		return test(x1, y1, v[2] - x1, v[3] - y1, v[4] - x2, v[5] - y2, x2, y2);
	}
	function hasStraightHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) {
		if (isZero(h1x) && isZero(h1y) && isZero(h2x) && isZero(h2y)) return true;
		else {
			const { isCollinear } = Point;
			const vx = x2 - x1;
			const vy = y2 - y1;
			if (isZero(vx) && isZero(vy)) return false;
			else if (isCollinear(vx, vy, h1x, h1y) && isCollinear(vx, vy, h2x, h2y)) {
				const { getDistance } = Line;
				const epsilon = GEOMETRIC_EPSILON;
				if (getDistance(x1, y1, vx, vy, x1 + h1x, y1 + h1y, true) < epsilon && getDistance(x1, y1, vx, vy, x2 + h2x, y2 + h2y, true) < epsilon) {
					const div = vx * vx + vy * vy;
					const s1 = (vx * h1x + vy * h1y) / div;
					const s2 = (vx * h2x + vy * h2y) / div;
					return s1 >= 0 && s1 <= 1 && s2 <= 0 && s2 >= -1;
				}
			}
		}
		return false;
	}
	function hasLinearHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) {
		const x = (x2 - x1) / 3;
		const y = (y2 - y1) / 3;
		return h1x === x && h1y === y && -h2x === x && -h2y === y;
	}
	function getLengthIntegrand(c) {
		const ax = 3 * c[0];
		const bx = 2 * c[1];
		const cx = c[2];
		const ay = 3 * c[3];
		const by = 2 * c[4];
		const cy = c[5];
		return function(t) {
			const dx = (ax * t + bx) * t + cx;
			const dy = (ay * t + by) * t + cy;
			return Math.sqrt(dx * dx + dy * dy);
		};
	}
	const speedRatioSquared = .01;
	function getPartLength(c, ds, a, b) {
		if (a > b) return -getPartLength(c, ds, b, a);
		const ax = 3 * c[0];
		const bx = 2 * c[1];
		const cx = c[2];
		const ay = 3 * c[3];
		const by = 2 * c[4];
		const cy = c[5];
		const tolerance = GEOMETRIC_EPSILON;
		const x0 = (ax * a + bx) * a + cx;
		const y0 = (ay * a + by) * a + cy;
		const x1 = ax * a * b + bx * (a + b) * .5 + cx;
		const y1 = ay * a * b + by * (a + b) * .5 + cy;
		const x2 = (ax * b + bx) * b + cx;
		const y2 = (ay * b + by) * b + cy;
		const sx = x0 + x1 + x2;
		const sy = y0 + y1 + y2;
		const p0 = x0 * sx + y0 * sy;
		const p1 = x1 * sx + y1 * sy;
		const p2 = x2 * sx + y2 * sy;
		const l0 = x0 * x0 + y0 * y0;
		const l1 = x1 * x1 + y1 * y1;
		const l2 = x2 * x2 + y2 * y2;
		const max = l0 > l1 ? l0 > l2 ? l0 : l2 : l1 > l2 ? l1 : l2;
		if (p0 >= 0 && p2 >= 0 && p1 > 0 && p1 * p1 > speedRatioSquared * (sx * sx + sy * sy) * max) {
			const min = p0 < p1 ? p0 < p2 ? p0 : p2 : p1 < p2 ? p1 : p2;
			const d01 = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
			const d12 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
			return (d01 > d12 ? d01 : d12) * (sx * sx + sy * sy) < speedRatioSquared * min * min ? gauss(ds, a, b) : integrate(ds, a, b, tolerance);
		}
		const times = [];
		const count = Math.max(0, solveCubic(2 * (ax * ax + ay * ay), 3 * (ax * bx + ay * by), bx * bx + by * by + 2 * (ax * cx + ay * cy), bx * cx + by * cy, times, a, b));
		let length = 0;
		times.length = count;
		times.sort((t1, t2) => t1 - t2);
		times.push(b);
		for (let i = 0; i <= count; i++) {
			const t = times[i];
			if (t > a) {
				length += integrate(ds, a, t, tolerance);
				a = t;
			}
		}
		return length;
	}
	function getCoefficients(v) {
		const x0 = v[0];
		const y0 = v[1];
		let x1 = v[2];
		let y1 = v[3];
		let x2 = v[4];
		let y2 = v[5];
		const x3 = v[6];
		const y3 = v[7];
		if (isZero(x1 - x0) && isZero(y1 - y0)) {
			x1 = x0;
			y1 = y0;
		}
		if (isZero(x2 - x3) && isZero(y2 - y3)) {
			x2 = x3;
			y2 = y3;
		}
		const cx = 3 * (x1 - x0);
		const bx = 3 * (x2 - x1) - cx;
		const ax = x3 - x0 - cx - bx;
		const cy = 3 * (y1 - y0);
		const by = 3 * (y2 - y1) - cy;
		return [
			ax,
			bx,
			cx,
			y3 - y0 - cy - by,
			by,
			cy,
			x1,
			y1,
			x2,
			y2
		];
	}
	function getCoordinate(v0, v3, a, b, c, t) {
		return t === 0 ? v0 : t === 1 ? v3 : ((a * t + b) * t + c) * t + v0;
	}
	function evaluate$1(v, t, type, normalized) {
		const x0 = v[0];
		const y0 = v[1];
		const x3 = v[6];
		const y3 = v[7];
		const c = getCoefficients(v);
		const ax = c[0];
		const bx = c[1];
		const cx = c[2];
		const ay = c[3];
		const by = c[4];
		const cy = c[5];
		const x1 = c[6];
		const y1 = c[7];
		let x2 = c[8];
		let y2 = c[9];
		let x;
		let y;
		if (type === 0) {
			x = getCoordinate(x0, x3, ax, bx, cx, t);
			y = getCoordinate(y0, y3, ay, by, cy, t);
		} else {
			const tMin = CURVETIME_EPSILON;
			const tMax = 1 - tMin;
			if (t < tMin) {
				x = cx;
				y = cy;
			} else if (t > tMax) {
				x = 3 * (x3 - x2);
				y = 3 * (y3 - y2);
			} else {
				x = (3 * ax * t + 2 * bx) * t + cx;
				y = (3 * ay * t + 2 * by) * t + cy;
			}
			if (normalized) {
				if (x === 0 && y === 0 && (t < tMin || t > tMax)) {
					x = x2 - x1;
					y = y2 - y1;
				}
				const length = Math.sqrt(x * x + y * y);
				if (length) {
					x /= length;
					y /= length;
				}
			}
			if (type === 3) {
				x2 = 6 * ax * t + 2 * bx;
				y2 = 6 * ay * t + 2 * by;
				const d = Math.pow(x * x + y * y, 3 / 2);
				x = d !== 0 ? (x * y2 - y * x2) / d : 0;
				y = 0;
			}
		}
		return type === 2 ? new Point(y, -x) : new Point(x, y);
	}

//#endregion
//#region src/values/smooth.ts
/**
	* Returns the segments with the handles of those from `from` to `to`
	* smoothed, as `Path#smooth()` does.
	*/
	function smoothSegments(segments, closed, options = {}) {
		const { type = "asymmetric", factor } = options;
		const { length } = segments;
		const result = segments.map(([point, handleIn, handleOut]) => [
			point,
			handleIn,
			handleOut
		]);
		const { from, to, loop } = getRange(length, closed, options.from, options.to);
		const get = (i) => result[i < 0 ? i + length : i];
		if (type === "asymmetric" || type === "continuous") {
			const asymmetric = type === "asymmetric";
			const { min } = Math;
			const amount = to - from + 1;
			let n = amount - 1;
			const padding = loop ? min(amount, 4) : 1;
			let paddingLeft = padding;
			let paddingRight = padding;
			if (!closed) {
				paddingLeft = min(1, from);
				paddingRight = min(1, length - to - 1);
			}
			n += paddingLeft + paddingRight;
			if (n <= 1) return result;
			const knots = [];
			for (let i = 0, j = from - paddingLeft; i <= n; i++, j++) knots[i] = result[(j < 0 ? j + length : j) % length][0];
			let x = knots[0][0] + 2 * knots[1][0];
			let y = knots[0][1] + 2 * knots[1][1];
			let f = 2;
			const n_1 = n - 1;
			const rx = [x];
			const ry = [y];
			const rf = [f];
			const px = [];
			const py = [];
			for (let i = 1; i < n; i++) {
				const internal = i < n_1;
				const a = internal ? 1 : asymmetric ? 1 : 2;
				const b = internal ? 4 : asymmetric ? 2 : 7;
				const u = internal ? 4 : asymmetric ? 3 : 8;
				const v = internal ? 2 : asymmetric ? 0 : 1;
				const m = a / f;
				f = rf[i] = b - m;
				x = rx[i] = u * knots[i][0] + v * knots[i + 1][0] - m * x;
				y = ry[i] = u * knots[i][1] + v * knots[i + 1][1] - m * y;
			}
			px[n_1] = rx[n_1] / rf[n_1];
			py[n_1] = ry[n_1] / rf[n_1];
			for (let i = n - 2; i >= 0; i--) {
				px[i] = (rx[i] - px[i + 1]) / rf[i];
				py[i] = (ry[i] - py[i + 1]) / rf[i];
			}
			px[n] = (3 * knots[n][0] - px[n_1]) / 2;
			py[n] = (3 * knots[n][1] - py[n_1]) / 2;
			for (let i = paddingLeft, max = n - paddingRight, j = from; i <= max; i++, j++) {
				const segment = get(j);
				const [sx, sy] = segment[0];
				const hx = px[i] - sx;
				const hy = py[i] - sy;
				if (loop || i < max) segment[2] = [hx, hy];
				if (loop || i > paddingLeft) segment[1] = [-hx, -hy];
			}
		} else for (let i = from; i <= to; i++) {
			const index = i < 0 ? i + length : i;
			const segment = result[index];
			const previous = index > 0 ? result[index - 1] : closed ? result[length - 1] : null;
			const next = index < length - 1 ? result[index + 1] : closed ? result[0] : null;
			const { handleIn, handleOut } = getSmoothHandles(previous?.[0] ?? null, segment[0], next?.[0] ?? null, {
				type,
				factor
			}, !loop && i === from, !loop && i === to);
			if (handleIn) segment[1] = handleIn;
			if (handleOut) segment[2] = handleOut;
		}
		return result;
	}
	/**
	* Returns the handles that smooth the point between its neighbors, as
	* `Segment#smooth()` sets them: by Catmull-Rom splines or geometrically.
	* Points without a neighbor on a side, or at the side's end of a range, get
	* no handle there.
	*/
	function getSmoothHandles(p0, p1, p2, { type, factor }, isFirst, isLast) {
		const [x0, y0] = p0 ?? p1;
		const [x1, y1] = p1;
		const [x2, y2] = p2 ?? p1;
		const d1 = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
		const d2 = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
		const handles = {};
		if (!type || type === "catmull-rom") {
			const a = factor ?? .5;
			const d1_a = Math.pow(d1, a);
			const d1_2a = d1_a * d1_a;
			const d2_a = Math.pow(d2, a);
			const d2_2a = d2_a * d2_a;
			if (!isFirst && p0) {
				const A = 2 * d2_2a + 3 * d2_a * d1_a + d1_2a;
				const N = 3 * d2_a * (d2_a + d1_a);
				handles.handleIn = N !== 0 ? [(d2_2a * x0 + A * x1 - d1_2a * x2) / N - x1, (d2_2a * y0 + A * y1 - d1_2a * y2) / N - y1] : [0, 0];
			}
			if (!isLast && p2) {
				const A = 2 * d1_2a + 3 * d1_a * d2_a + d2_2a;
				const N = 3 * d1_a * (d1_a + d2_a);
				handles.handleOut = N !== 0 ? [(d1_2a * x2 + A * x1 - d2_2a * x0) / N - x1, (d1_2a * y2 + A * y1 - d2_2a * y0) / N - y1] : [0, 0];
			}
		} else if (type === "geometric") {
			if (p0 && p2) {
				const vx = x0 - x2;
				const vy = y0 - y2;
				const t = factor ?? .4;
				const k = t * d1 / (d1 + d2);
				if (!isFirst) handles.handleIn = [vx * k, vy * k];
				if (!isLast) handles.handleOut = [vx * (k - t), vy * (k - t)];
			}
		} else throw new Error(`Smoothing method '${type}' not supported.`);
		return handles;
	}
	/**
	* Resolves the `from` and `to` indices of a range of segments, the end
	* included. Negative indices count from the end. Where a range on a closed
	* path wraps around its end, `from` is negative, and without either, a
	* closed path is smoothed all around, as a loop.
	*/
	function getRange(length, closed, from, to) {
		const getIndex = (value, fallback) => {
			const index = value ?? fallback;
			return Math.min(index >= 0 ? index : closed ? (index % length + length) % length : index + length, length - 1);
		};
		const loop = closed && from === void 0 && to === void 0;
		let start = getIndex(from, 0);
		let end = getIndex(to, length - 1);
		if (start > end) {
			if (closed) start -= length;
			else [start, end] = [end, start];
		}
		return {
			from: start,
			to: end,
			loop
		};
	}

//#endregion
//#region src/values/fit.ts
	const add$1 = ([x1, y1], [x2, y2]) => [x1 + x2, y1 + y2];
	const subtract = ([x1, y1], [x2, y2]) => [x1 - x2, y1 - y2];
	const multiply$1 = ([x, y], f) => [x * f, y * f];
	const dot = ([x1, y1], [x2, y2]) => x1 * x2 + y1 * y2;
	const getDistance = ([x1, y1], [x2, y2]) => Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
	const normalize = (vector, length) => {
		const current = Math.sqrt(vector[0] * vector[0] + vector[1] * vector[1]);
		return multiply$1(vector, current !== 0 ? length / current : 0);
	};
	/**
	* Fits curves to the points, within the tolerance, as segments with their
	* handles. The tangents, where given, are the directions in which the curves
	* leave the first point and enter the last one.
	*/
	function fitCurves(points, closed, tolerance, tangent1, tangent2) {
		const list = [];
		for (const point of points) {
			const previous = list.at(-1);
			if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) list.push(point);
		}
		if (closed) {
			list.unshift(list.at(-1));
			list.push(list[1]);
		}
		const { length } = list;
		if (!length) return [];
		const segments = [[
			list[0],
			[0, 0],
			[0, 0]
		]];
		if (length > 1) {
			fitCubic(list, segments, tolerance, 0, length - 1, tangent1 ?? subtract(list[1], list[0]), tangent2 ?? subtract(list[length - 2], list[length - 1]));
			if (closed) {
				segments.shift();
				segments.pop();
			}
		}
		return segments;
	}
	const maxReparameterizations = 4;
	const defaultTolerance = 2.5;
	function fitCubic(points, segments, error, first, last, tangent1, tangent2) {
		if (last - first === 1) {
			const point1 = points[first];
			const point2 = points[last];
			const distance = getDistance(point1, point2) / 3;
			addCurve$1(segments, [
				point1,
				add$1(point1, normalize(tangent1, distance)),
				add$1(point2, normalize(tangent2, distance)),
				point2
			]);
			return;
		}
		const uPrime = chordLengthParameterize(points, first, last);
		let maxError = Math.max(error, error * error);
		let split;
		let parametersInOrder = true;
		for (let i = 0; i <= maxReparameterizations; i++) {
			const curve = generateBezier(points, first, last, uPrime, tangent1, tangent2);
			const max = findMaxError(points, first, last, curve, uPrime);
			if (max.error < error && parametersInOrder) {
				addCurve$1(segments, curve);
				return;
			}
			split = max.index;
			if (max.error >= maxError) break;
			parametersInOrder = reparameterize(points, first, last, uPrime, curve);
			maxError = max.error;
		}
		const tangentCenter = subtract(points[split - 1], points[split + 1]);
		fitCubic(points, segments, error, first, split, tangent1, tangentCenter);
		fitCubic(points, segments, error, split, last, multiply$1(tangentCenter, -1), tangent2);
	}
	function addCurve$1(segments, curve) {
		segments.at(-1)[2] = subtract(curve[1], curve[0]);
		segments.push([
			curve[3],
			subtract(curve[2], curve[3]),
			[0, 0]
		]);
	}
	function generateBezier(points, first, last, uPrime, tangent1, tangent2) {
		const { abs } = Math;
		const point1 = points[first];
		const point2 = points[last];
		const C = [[0, 0], [0, 0]];
		const X = [0, 0];
		for (let i = 0, l = last - first + 1; i < l; i++) {
			const u = uPrime[i];
			const t = 1 - u;
			const b = 3 * u * t;
			const b0 = t * t * t;
			const b1 = b * t;
			const b2 = b * u;
			const b3 = u * u * u;
			const a1 = normalize(tangent1, b1);
			const a2 = normalize(tangent2, b2);
			const tmp = subtract(subtract(points[first + i], multiply$1(point1, b0 + b1)), multiply$1(point2, b2 + b3));
			C[0][0] += dot(a1, a1);
			C[0][1] += dot(a1, a2);
			C[1][0] = C[0][1];
			C[1][1] += dot(a2, a2);
			X[0] += dot(a1, tmp);
			X[1] += dot(a2, tmp);
		}
		const detC0C1 = C[0][0] * C[1][1] - C[1][0] * C[0][1];
		let alpha1;
		let alpha2;
		if (abs(detC0C1) > 1e-12) {
			const detC0X = C[0][0] * X[1] - C[1][0] * X[0];
			alpha1 = (X[0] * C[1][1] - X[1] * C[0][1]) / detC0C1;
			alpha2 = detC0X / detC0C1;
		} else {
			const c0 = C[0][0] + C[0][1];
			const c1 = C[1][0] + C[1][1];
			alpha1 = alpha2 = abs(c0) > 1e-12 ? X[0] / c0 : abs(c1) > 1e-12 ? X[1] / c1 : 0;
		}
		const segmentLength = getDistance(point2, point1);
		const eps = EPSILON * segmentLength;
		let handle1 = null;
		let handle2 = null;
		if (alpha1 < eps || alpha2 < eps) alpha1 = alpha2 = segmentLength / 3;
		else {
			const line = subtract(point2, point1);
			handle1 = normalize(tangent1, alpha1);
			handle2 = normalize(tangent2, alpha2);
			if (dot(handle1, line) - dot(handle2, line) > segmentLength * segmentLength) {
				alpha1 = alpha2 = segmentLength / 3;
				handle1 = handle2 = null;
			}
		}
		return [
			point1,
			add$1(point1, handle1 ?? normalize(tangent1, alpha1)),
			add$1(point2, handle2 ?? normalize(tangent2, alpha2)),
			point2
		];
	}
	function reparameterize(points, first, last, u, curve) {
		for (let i = first; i <= last; i++) u[i - first] = findRoot(curve, points[i], u[i - first]);
		for (let i = 1, l = u.length; i < l; i++) if (u[i] <= u[i - 1]) return false;
		return true;
	}
	function findRoot(curve, point, u) {
		const curve1 = [];
		const curve2 = [];
		for (let i = 0; i <= 2; i++) curve1[i] = multiply$1(subtract(curve[i + 1], curve[i]), 3);
		for (let i = 0; i <= 1; i++) curve2[i] = multiply$1(subtract(curve1[i + 1], curve1[i]), 2);
		const pt = evaluate(3, curve, u);
		const pt1 = evaluate(2, curve1, u);
		const pt2 = evaluate(1, curve2, u);
		const diff = subtract(pt, point);
		const df = dot(pt1, pt1) + dot(diff, pt2);
		return isMachineZero(df) ? u : u - dot(diff, pt1) / df;
	}
	function evaluate(degree, curve, t) {
		const tmp = curve.slice();
		for (let i = 1; i <= degree; i++) for (let j = 0; j <= degree - i; j++) tmp[j] = add$1(multiply$1(tmp[j], 1 - t), multiply$1(tmp[j + 1], t));
		return tmp[0];
	}
	function chordLengthParameterize(points, first, last) {
		const u = [0];
		for (let i = first + 1; i <= last; i++) u[i - first] = u[i - first - 1] + getDistance(points[i], points[i - 1]);
		for (let i = 1, m = last - first; i <= m; i++) u[i] /= u[m];
		return u;
	}
	function findMaxError(points, first, last, curve, u) {
		let index = Math.floor((last - first + 1) / 2);
		let maxDistance = 0;
		for (let i = first + 1; i < last; i++) {
			const [x, y] = subtract(evaluate(3, curve, u[i - first]), points[i]);
			const distance = x * x + y * y;
			if (distance >= maxDistance) {
				maxDistance = distance;
				index = i;
			}
		}
		return {
			error: maxDistance,
			index
		};
	}
	/**
	* Fits curves to the segments from `from` to `to`, as `Path#simplify()`
	* does, joining them tangentially to the curves outside of the range where
	* these have handles. Returns the fitted segments and the range they replace,
	* see getRange().
	*/
	function fitRange(segments, closed, options = {}) {
		const { length } = segments;
		const { from, to, loop } = getRange(length, closed, options.from, options.to);
		const start = from < 0 ? from + length : from;
		const [, handleIn] = segments[start];
		const [, , handleOut] = segments[to];
		const hasPrevious = closed || start > 0;
		const hasNext = closed || to < length - 1;
		const getTangent = ([x, y], hasNeighbor) => !loop && hasNeighbor && (x || y) ? [-x, -y] : void 0;
		const fitted = fitCurves((from < 0 ? segments.slice(from).concat(segments.slice(0, to + 1)) : segments.slice(from, to + 1)).map(([point]) => point), loop, options.tolerance || defaultTolerance, getTangent(handleIn, hasPrevious), getTangent(handleOut, hasNext));
		if (!loop && (hasPrevious || hasNext)) {
			fitted[0][1] = handleIn;
			fitted.at(-1)[2] = handleOut;
		}
		return {
			fitted,
			from,
			to,
			loop
		};
	}

//#endregion
//#region src/values/intersections.ts
	function getCurveIntersections(v1, v2, options) {
		const { sharesStart, sharesEnd, tolerance } = options ?? {};
		const pair = {
			v1,
			v2,
			intersections: [],
			sharesStart,
			sharesEnd,
			tolerance,
			calls: 0
		};
		const { min, max, abs } = Math;
		const minX1 = min(v1[0], v1[2], v1[4], v1[6]);
		const maxX1 = max(v1[0], v1[2], v1[4], v1[6]);
		const minY1 = min(v1[1], v1[3], v1[5], v1[7]);
		const maxY1 = max(v1[1], v1[3], v1[5], v1[7]);
		const minX2 = min(v2[0], v2[2], v2[4], v2[6]);
		const maxX2 = max(v2[0], v2[2], v2[4], v2[6]);
		const minY2 = min(v2[1], v2[3], v2[5], v2[7]);
		const maxY2 = max(v2[1], v2[3], v2[5], v2[7]);
		const epsilon = getEpsilon(max(abs(minX1), abs(maxX1), abs(minY1), abs(maxY1), abs(minX2), abs(maxX2), abs(minY2), abs(maxY2)));
		const boundsEpsilon = max(epsilon, tolerance || 1e-7);
		if (maxX1 + boundsEpsilon > minX2 && minX1 - boundsEpsilon < maxX2 && maxY1 + boundsEpsilon > minY2 && minY1 - boundsEpsilon < maxY2) {
			const overlaps = getCurveOverlaps(v1, v2, tolerance);
			if (overlaps) for (let i = 0; i < 2; i++) {
				const overlap = overlaps[i];
				addLocation(pair, overlap[0], overlap[1], false, true);
			}
			else {
				const straight1 = isStraightCurve(v1);
				const straight2 = isStraightCurve(v2);
				const straight = straight1 && straight2;
				let isFound = false;
				const lineTolerance = tolerance != null && tolerance < 1e-7 ? tolerance : void 0;
				if (straight) isFound = addLineIntersection(v1, v2, pair, lineTolerance);
				else if (straight1 || straight2) addCurveLineIntersections(straight1 ? v2 : v1, straight1 ? v1 : v2, pair, straight1, lineTolerance);
				else addCurveIntersections(v1, v2, pair, false, 0, 0, 1, 0, 1);
				if (!isFound) {
					const endEpsilon = tolerance || epsilon;
					for (let i = 0; i < 4; i++) {
						const isSecond = i >> 1;
						const t = i & 1;
						const v = isSecond ? v2 : v1;
						const x = v[t * 6];
						const y = v[t * 6 + 1];
						if (isSecond ? x >= minX1 - endEpsilon && x <= maxX1 + endEpsilon && y >= minY1 - endEpsilon && y <= maxY1 + endEpsilon : x >= minX2 - endEpsilon && x <= maxX2 + endEpsilon && y >= minY2 - endEpsilon && y <= maxY2 + endEpsilon) {
							const u = getCurveTimeOf(isSecond ? v1 : v2, new Point(x, y), endEpsilon);
							if (u !== null) addLocation(pair, t, u, !!isSecond);
						}
					}
				}
			}
		}
		return pair.intersections;
	}
	function getCurveSelfIntersection(v, isClosed) {
		const pair = {
			v1: v,
			v2: v,
			intersections: [],
			sharesStart: isClosed,
			sharesEnd: false,
			calls: 0
		};
		const info = classifyCurve(v);
		if (info.type === "loop") {
			const [t1, t2] = info.roots;
			addLocation(pair, t1, t2);
		}
		return pair.intersections;
	}
	function getCurveOverlaps(v1, v2, tolerance) {
		function getSquaredLineLength(v) {
			const x = v[6] - v[0];
			const y = v[7] - v[1];
			return x * x + y * y;
		}
		const { abs } = Math;
		const { getDistance } = Line;
		const timeEpsilon = CURVETIME_EPSILON;
		const geometricEpsilon = tolerance || 1e-7;
		let straight1 = isStraightCurve(v1);
		let straight2 = isStraightCurve(v2);
		let straightBoth = straight1 && straight2;
		const flip = getSquaredLineLength(v1) < getSquaredLineLength(v2);
		const l1 = flip ? v2 : v1;
		const l2 = flip ? v1 : v2;
		const px = l1[0];
		const py = l1[1];
		const vx = l1[6] - px;
		const vy = l1[7] - py;
		if (getDistance(px, py, vx, vy, l2[0], l2[1], true) < geometricEpsilon && getDistance(px, py, vx, vy, l2[6], l2[7], true) < geometricEpsilon) {
			if (!straightBoth && getDistance(px, py, vx, vy, l1[2], l1[3], true) < geometricEpsilon && getDistance(px, py, vx, vy, l1[4], l1[5], true) < geometricEpsilon && getDistance(px, py, vx, vy, l2[2], l2[3], true) < geometricEpsilon && getDistance(px, py, vx, vy, l2[4], l2[5], true) < geometricEpsilon) straight1 = straight2 = straightBoth = true;
		} else if (straightBoth) return null;
		if (straight1 !== straight2) return null;
		const v = [v1, v2];
		let pairs = [];
		for (let i = 0; i < 4 && pairs.length < 2; i++) {
			const i1 = i & 1;
			const i2 = i1 ^ 1;
			const t1 = i >> 1;
			const t2 = getCurveTimeOf(v[i1], new Point(v[i2][t1 ? 6 : 0], v[i2][t1 ? 7 : 1]), geometricEpsilon);
			if (t2 != null) {
				const pair = i1 ? [t1, t2] : [t2, t1];
				if (!pairs.length || abs(pair[0] - pairs[0][0]) > timeEpsilon && abs(pair[1] - pairs[0][1]) > timeEpsilon) pairs.push(pair);
			}
			if (i > 2 && !pairs.length) break;
		}
		if (pairs.length !== 2) pairs = null;
		else if (!straightBoth) {
			const o1 = getCurvePart(v1, pairs[0][0], pairs[1][0]);
			const o2 = getCurvePart(v2, pairs[0][1], pairs[1][1]);
			if (abs(o2[2] - o1[2]) > geometricEpsilon || abs(o2[3] - o1[3]) > geometricEpsilon || abs(o2[4] - o1[4]) > geometricEpsilon || abs(o2[5] - o1[5]) > geometricEpsilon) pairs = null;
		}
		return pairs;
	}
	function addLocation(pair, time1, time2, flip, overlap) {
		const t1 = flip ? time2 : time1;
		const t2 = flip ? time1 : time2;
		const excludeStart = !overlap && pair.sharesStart;
		const excludeEnd = !overlap && pair.sharesEnd;
		const tMin = CURVETIME_EPSILON;
		const tMax = 1 - tMin;
		const isValid = t1 !== null && t1 >= (excludeStart ? tMin : 0) && t1 <= (excludeEnd ? tMax : 1) && t2 !== null && t2 >= (excludeEnd ? tMin : 0) && t2 <= (excludeStart ? tMax : 1) && !(excludeStart && isSharedEnd(pair, t1, t2, 0)) && !(excludeEnd && isSharedEnd(pair, t1, t2, 6));
		if (isValid) pair.intersections.push(overlap ? [
			t1,
			t2,
			true
		] : [t1, t2]);
		return isValid;
	}
	function isSharedEnd({ v1, v2 }, t1, t2, index) {
		const end = new Point(v1[index], v1[index + 1]);
		const magnitude = Math.max(Math.abs(end.x), Math.abs(end.y));
		const epsilon = getEpsilon(magnitude, GEOMETRIC_EPSILON);
		if (getCurvePoint(v1, t1).isClose(end, epsilon) && getCurvePoint(v2, t2).isClose(end, epsilon)) return true;
		else {
			const t = getCurveTimeOf(v2, getCurvePoint(v1, (t1 + (index ? 1 : 0)) / 2), getEpsilon(magnitude));
			return t !== null && (index ? t <= t2 : t >= t2);
		}
	}
	const maxCalls = 4096;
	const maxRecursion = 40;
	const maxClipped = .8;
	const fatLineEpsilon = 1e-9;
	const pointEpsilon = 64 * MACHINE_EPSILON;
	const distanceEpsilon = 4 * MACHINE_EPSILON;
	function addCurveIntersections(v1, v2, pair, flip, recursion, tMin, tMax, uMin, uMax) {
		if (++pair.calls >= maxCalls || ++recursion >= maxRecursion) return;
		const { tolerance } = pair;
		const dx = v2[6] - v2[0];
		const dy = v2[7] - v2[1];
		const magnitude = Math.max(Math.abs(v2[0]), Math.abs(v2[1]), Math.abs(v2[6]), Math.abs(v2[7]));
		if (Math.hypot(dx, dy) < pointEpsilon * magnitude) {
			const t = getCurveTimeOf(v1, getCurvePoint(v2, .5));
			if (t !== null) addLocation(pair, tMin + (tMax - tMin) * t, (uMin + uMax) / 2, flip);
			return;
		}
		const q0x = v2[0];
		const q0y = v2[1];
		const q3x = v2[6];
		const q3y = v2[7];
		const { getSignedDistance } = Line;
		const d1 = getSignedDistance(q0x, q0y, q3x, q3y, v2[2], v2[3]);
		const d2 = getSignedDistance(q0x, q0y, q3x, q3y, v2[4], v2[5]);
		const factor = d1 * d2 > 0 ? 3 / 4 : 4 / 9;
		const dMin = factor * Math.min(0, d1, d2);
		const dMax = factor * Math.max(0, d1, d2);
		const dp0 = getSignedDistance(q0x, q0y, q3x, q3y, v1[0], v1[1]);
		const dp1 = getSignedDistance(q0x, q0y, q3x, q3y, v1[2], v1[3]);
		const dp2 = getSignedDistance(q0x, q0y, q3x, q3y, v1[4], v1[5]);
		const dp3 = getSignedDistance(q0x, q0y, q3x, q3y, v1[6], v1[7]);
		const [top, bottom] = getConvexHull(dp0, dp1, dp2, dp3);
		const resolution = distanceEpsilon * magnitude;
		const clip = (top, bottom) => clipConvexHull(top, bottom, dMin, dMax) ?? clipConvexHull(top, bottom, dMin - resolution, dMax + resolution);
		let tMinClip;
		let tMaxClip;
		if (d1 === 0 && d2 === 0 && dp0 === 0 && dp1 === 0 && dp2 === 0 && dp3 === 0 || (tMinClip = clip(top, bottom)) == null || (tMaxClip = clip(top.reverse(), bottom.reverse())) == null) return;
		let tMinNew = tMin + (tMax - tMin) * tMinClip;
		let tMaxNew = tMin + (tMax - tMin) * tMaxClip;
		if (Math.max(uMax - uMin, tMaxNew - tMinNew) < fatLineEpsilon) addLocation(pair, (tMinNew + tMaxNew) / 2, (uMin + uMax) / 2, flip);
		else {
			v1 = getCurvePart(v1, tMinClip, tMaxClip);
			const uDiff = uMax - uMin;
			if (tMaxClip - tMinClip > maxClipped) {
				const atEnd = tolerance && tMaxNew === 1 && uMin === 0 && (flip ? pair.sharesStart : pair.sharesEnd);
				const atStart = tolerance && !atEnd && tMinNew === 0 && uMax === 1 && (flip ? pair.sharesEnd : pair.sharesStart);
				if (atEnd || atStart) {
					const offset = atEnd ? tolerance : -tolerance;
					const s1 = getCurveTimeAt(v1, -offset);
					const s2 = getCurveTimeAt(v2, offset);
					if (s1 !== null && s2 !== null) {
						const t = tMinNew + (tMaxNew - tMinNew) * s1;
						const u = uMin + (uMax - uMin) * s2;
						if (atEnd) {
							v1 = getCurvePart(v1, 0, s1);
							v2 = getCurvePart(v2, s2, 1);
							tMaxNew = t;
							uMin = u;
						} else {
							v1 = getCurvePart(v1, s1, 1);
							v2 = getCurvePart(v2, 0, s2);
							tMinNew = t;
							uMax = u;
						}
						addCurveIntersections(v1, v2, pair, flip, recursion, tMinNew, tMaxNew, uMin, uMax);
					}
				} else if (!(tolerance && addImplicitIntersections(v1, v2, pair, flip, tMinNew, tMaxNew, uMin, uMax))) {
					if (tMaxNew - tMinNew > uDiff) {
						const parts = subdivideCurve(v1, .5);
						const t = (tMinNew + tMaxNew) / 2;
						addCurveIntersections(v2, parts[0], pair, !flip, recursion, uMin, uMax, tMinNew, t);
						addCurveIntersections(v2, parts[1], pair, !flip, recursion, uMin, uMax, t, tMaxNew);
					} else {
						const parts = subdivideCurve(v2, .5);
						const u = (uMin + uMax) / 2;
						addCurveIntersections(parts[0], v1, pair, !flip, recursion, uMin, u, tMinNew, tMaxNew);
						addCurveIntersections(parts[1], v1, pair, !flip, recursion, u, uMax, tMinNew, tMaxNew);
					}
				}
			} else if (uDiff === 0 || uDiff >= fatLineEpsilon) addCurveIntersections(v2, v1, pair, !flip, recursion, uMin, uMax, tMinNew, tMaxNew);
			else addCurveIntersections(v1, v2, pair, flip, recursion, tMinNew, tMaxNew, uMin, uMax);
		}
	}
	function addImplicitIntersections(v1, v2, pair, flip, tMin, tMax, uMin, uMax) {
		const tolerance = pair.tolerance;
		const x0 = v2[0];
		const y0 = v2[1];
		let size = 0;
		for (let i = 0; i < 8; i += 2) size = Math.max(size, Math.abs(v1[i] - x0), Math.abs(v1[i + 1] - y0), Math.abs(v2[i] - x0), Math.abs(v2[i + 1] - y0));
		if (size) {
			const p = getLocalPoints(v1, x0, y0, size);
			const q = getLocalPoints(v2, x0, y0, size);
			const dx = v2[6] - 3 * (v2[4] - v2[2]) - x0;
			const dy = v2[7] - 3 * (v2[5] - v2[3]) - y0;
			const polynomial = 4 / 27 * Math.sqrt(dx * dx + dy * dy) <= tolerance ? getQuadraticImplicit(p, [
				q[0],
				getQuadraticHandle(q),
				q[3]
			]) : getCubicImplicit(p, q);
			const roots = [];
			let speed = 0;
			for (let i = 0; i < 6; i += 2) speed = Math.max(speed, 3 * Math.sqrt(Math.pow(v1[i + 2] - v1[i], 2) + Math.pow(v1[i + 3] - v1[i + 1], 2)));
			if (polynomial.coefficients.every((coefficient, i) => Math.abs(coefficient) <= polynomial.errors[i])) return false;
			const count = solveBernstein(polynomial.coefficients, polynomial.errors, roots, speed ? tolerance / speed : 1);
			if (count >= polynomial.coefficients.length) return false;
			for (let i = 0; i < count; i++) {
				let t = roots[i];
				let u = getCurveTimeOf(v2, getCurvePoint(v1, t), tolerance);
				if (u !== null) {
					t = tMin + (tMax - tMin) * t;
					u = uMin + (uMax - uMin) * u;
					addLocation(pair, t, u, flip);
				}
			}
			return true;
		}
		return false;
	}
	function getLocalPoints(v, x0, y0, size) {
		const u = MACHINE_EPSILON;
		const points = [];
		for (let i = 0; i < 8; i += 2) {
			const x = (v[i] - x0) / size;
			const y = (v[i + 1] - y0) / size;
			points.push({
				x,
				y,
				ex: 2 * u * Math.abs(x),
				ey: 2 * u * Math.abs(y)
			});
		}
		return points;
	}
	function getProductError(a, ea, b, eb) {
		return Math.abs(a) * eb + Math.abs(b) * ea + ea * eb + MACHINE_EPSILON * Math.abs(a * b);
	}
	function getLinearFactor(p, q, i, j, factor) {
		const u = MACHINE_EPSILON;
		const coefficients = [];
		const errors = [];
		for (let k = 0; k < 4; k++) {
			const r = p[k];
			const dx1 = q[i].x - r.x;
			const dy1 = q[j].y - r.y;
			const dx2 = q[j].x - r.x;
			const dy2 = q[i].y - r.y;
			const error1 = getProductError(dx1, q[i].ex + r.ex + u * Math.abs(dx1), dy1, q[j].ey + r.ey + u * Math.abs(dy1));
			const error2 = getProductError(dx2, q[j].ex + r.ex + u * Math.abs(dx2), dy2, q[i].ey + r.ey + u * Math.abs(dy2));
			const difference = dx1 * dy1 - dx2 * dy2;
			const value = factor * difference;
			coefficients.push(value);
			errors.push(factor * (error1 + error2 + u * Math.abs(difference)) + u * Math.abs(value));
		}
		return {
			coefficients,
			errors
		};
	}
	const binomials = [[1]];
	for (let i = 1; i <= 9; i++) {
		const row = [1];
		for (let j = 1; j < i; j++) row.push(binomials[i - 1][j - 1] + binomials[i - 1][j]);
		row.push(1);
		binomials.push(row);
	}
	function multiply(a, b) {
		const u = MACHINE_EPSILON;
		const m = a.coefficients.length - 1;
		const n = b.coefficients.length - 1;
		const coefficients = [];
		const errors = [];
		for (let k = 0; k <= m + n; k++) {
			let sum = 0;
			let error = 0;
			for (let i = Math.max(0, k - n), l = Math.min(m, k); i <= l; i++) {
				const factor = binomials[m][i] * binomials[n][k - i] / binomials[m + n][k];
				const a1 = a.coefficients[i];
				const b1 = b.coefficients[k - i];
				const term = factor * (a1 * b1);
				sum += term;
				error += factor * getProductError(a1, a.errors[i], b1, b.errors[k - i]) + u * (2 * Math.abs(term) + Math.abs(sum));
			}
			coefficients.push(sum);
			errors.push(error);
		}
		return {
			coefficients,
			errors
		};
	}
	function add(a, b, sign) {
		const coefficients = [];
		const errors = [];
		for (let i = 0, l = a.coefficients.length; i < l; i++) {
			const sum = a.coefficients[i] + sign * b.coefficients[i];
			coefficients.push(sum);
			errors.push(a.errors[i] + b.errors[i] + MACHINE_EPSILON * Math.abs(sum));
		}
		return {
			coefficients,
			errors
		};
	}
	function getCubicImplicit(p, q) {
		const l32 = getLinearFactor(p, q, 3, 2, 3);
		const l31 = getLinearFactor(p, q, 3, 1, 3);
		const l30 = getLinearFactor(p, q, 3, 0, 1);
		const l21 = getLinearFactor(p, q, 2, 1, 9);
		const l20 = getLinearFactor(p, q, 2, 0, 3);
		const l10 = getLinearFactor(p, q, 1, 0, 3);
		const m = add(l30, l21, 1);
		return add(add(multiply(l32, add(multiply(m, l10), multiply(l20, l20), -1)), multiply(l31, add(multiply(l31, l10), multiply(l20, l30), -1)), -1), multiply(l30, add(multiply(l31, l20), multiply(m, l30), -1)), 1);
	}
	function getQuadraticHandle(q) {
		const u = MACHINE_EPSILON;
		const x = (3 * q[1].x - q[0].x) / 2;
		const y = (3 * q[1].y - q[0].y) / 2;
		return {
			x,
			y,
			ex: (3 * q[1].ex + q[0].ex) / 2 + 2 * u * Math.abs(x),
			ey: (3 * q[1].ey + q[0].ey) / 2 + 2 * u * Math.abs(y)
		};
	}
	function getQuadraticImplicit(p, q) {
		const l21 = getLinearFactor(p, q, 2, 1, 2);
		const l20 = getLinearFactor(p, q, 2, 0, 1);
		return add(multiply(l21, getLinearFactor(p, q, 1, 0, 2)), multiply(l20, l20), -1);
	}
	function getConvexHull(dq0, dq1, dq2, dq3) {
		const p0 = [0, dq0];
		const p1 = [1 / 3, dq1];
		const p2 = [2 / 3, dq2];
		const p3 = [1, dq3];
		const dist1 = dq1 - (2 * dq0 + dq3) / 3;
		const dist2 = dq2 - (dq0 + 2 * dq3) / 3;
		let hull;
		if (dist1 * dist2 < 0) hull = [[
			p0,
			p1,
			p3
		], [
			p0,
			p2,
			p3
		]];
		else {
			const distRatio = dist1 / dist2;
			hull = [distRatio >= 2 ? [
				p0,
				p1,
				p3
			] : distRatio <= .5 ? [
				p0,
				p2,
				p3
			] : [
				p0,
				p1,
				p2,
				p3
			], [p0, p3]];
		}
		return (dist1 || dist2) < 0 ? hull.reverse() : hull;
	}
	function clipConvexHull(hullTop, hullBottom, dMin, dMax) {
		if (hullTop[0][1] < dMin) return clipConvexHullPart(hullTop, true, dMin);
		else if (hullBottom[0][1] > dMax) return clipConvexHullPart(hullBottom, false, dMax);
		else return hullTop[0][0];
	}
	function clipConvexHullPart(part, top, threshold) {
		let px = part[0][0];
		let py = part[0][1];
		for (let i = 1, l = part.length; i < l; i++) {
			const qx = part[i][0];
			const qy = part[i][1];
			if (top ? qy >= threshold : qy <= threshold) return qy === threshold ? qx : px + (threshold - py) * (qx - px) / (qy - py);
			px = qx;
			py = qy;
		}
		return null;
	}
	function getCurveLineIntersections(v, px, py, vx, vy) {
		if (isZero(vx) && isZero(vy)) {
			const t = getCurveTimeOf(v, new Point(px, py));
			return t === null ? [] : [t];
		}
		const angle = Math.atan2(-vy, vx);
		const sin = Math.sin(angle);
		const cos = Math.cos(angle);
		const rv = [
			0,
			0,
			0,
			0,
			0,
			0,
			0,
			0
		];
		const roots = [];
		for (let i = 0; i < 8; i += 2) {
			const x = v[i] - px;
			const y = v[i + 1] - py;
			rv[i] = x * cos - y * sin;
			rv[i + 1] = x * sin + y * cos;
		}
		solveCurve(rv, 1, 0, roots, 0, 1);
		const epsilon = GEOMETRIC_EPSILON;
		if (Math.abs(rv[1]) < epsilon) roots.push(0);
		if (Math.abs(rv[7]) < epsilon) roots.push(1);
		return roots;
	}
	function addCurveLineIntersections(v1, v2, pair, flip, tolerance) {
		const x1 = v2[0];
		const y1 = v2[1];
		const x2 = v2[6];
		const y2 = v2[7];
		const roots = getCurveLineIntersections(v1, x1, y1, x2 - x1, y2 - y1);
		for (let i = 0, l = roots.length; i < l; i++) {
			const t1 = roots[i];
			const p1 = getCurvePoint(v1, t1);
			const t2 = getCurveTimeOf(v2, p1, tolerance);
			if (t2 !== null) addLocation(pair, t1, t2, flip);
		}
	}
	function addLineIntersection(v1, v2, pair, tolerance) {
		const point = Line.intersect(v1[0], v1[1], v1[6], v1[7], v2[0], v2[1], v2[6], v2[7]);
		return !!point && addLocation(pair, getCurveTimeOf(v1, point, tolerance), getCurveTimeOf(v2, point, tolerance));
	}
	function compareCurves(curves1, curves2) {
		const length1 = curves1.length;
		const length2 = curves2.length;
		if (!length1 || !length2) return length1 === length2;
		let v1 = curves1[0];
		let v2;
		let overlaps;
		let pos1 = 0;
		let pos2 = -1;
		let end1 = 0;
		let end2 = 0;
		for (let i = 0; i < length2; i++) {
			overlaps = getCurveOverlaps(v1, curves2[i]);
			if (overlaps) {
				pos2 = !i && overlaps[0][0] > 0 ? length2 - 1 : i;
				end2 = overlaps[0][1];
				break;
			}
		}
		const { abs } = Math;
		const epsilon = CURVETIME_EPSILON;
		v2 = curves2[pos2];
		let start2 = null;
		while (v1 && v2) {
			overlaps = getCurveOverlaps(v1, v2);
			if (overlaps) {
				const t1 = overlaps[0][0];
				if (abs(t1 - end1) < epsilon) {
					end1 = overlaps[1][0];
					if (end1 === 1) {
						v1 = ++pos1 < length1 ? curves1[pos1] : null;
						end1 = 0;
					}
					const t2 = overlaps[0][1];
					if (abs(t2 - end2) < epsilon) {
						if (!start2) start2 = [pos2, t2];
						end2 = overlaps[1][1];
						if (end2 === 1) {
							if (++pos2 >= length2) pos2 = 0;
							v2 = curves2[pos2];
							end2 = 0;
						}
						if (!v1) return start2[0] === pos2 && start2[1] === end2;
						continue;
					}
				}
			}
			break;
		}
		return false;
	}

//#endregion
//#region src/values/path.ts
	const zero = [0, 0];
	function getPathSegments({ segments }) {
		return segments.map((segment) => {
			const [point, handleIn, handleOut] = segment;
			if (typeof point === "number") {
				const [x, y, inX, inY, outX, outY] = segment;
				return segment.length > 2 ? [
					[x, y],
					[inX ?? 0, inY ?? 0],
					[outX ?? 0, outY ?? 0]
				] : [
					segment,
					zero,
					zero
				];
			} else return [
				point,
				handleIn ?? zero,
				handleOut ?? zero
			];
		});
	}
	function getCurve([[x1, y1], , [h1x, h1y]], [[x2, y2], [h2x, h2y]], straight) {
		return straight ? [
			x1,
			y1,
			x1,
			y1,
			x2,
			y2,
			x2,
			y2
		] : [
			x1,
			y1,
			x1 + h1x,
			y1 + h1y,
			x2 + h2x,
			y2 + h2y,
			x2,
			y2
		];
	}
	function hasHandles([, , handle1], [, handle2]) {
		return !(isZero(handle1[0]) && isZero(handle1[1]) && isZero(handle2[0]) && isZero(handle2[1]));
	}
	function getPathCurves(path) {
		const segments = getPathSegments(path);
		return segments.map((segment, i) => {
			const isLast = i + 1 === segments.length;
			return getCurve(segment, segments[isLast ? 0 : i + 1], isLast && !path.closed);
		});
	}
	function getStrokeCurves(path) {
		const segments = getPathSegments(path);
		const { length } = segments;
		const curves = [];
		for (let i = 0, l = length - (path.closed ? 0 : 1); i < l; i++) curves.push(getCurve(segments[i], segments[(i + 1) % length]));
		return curves;
	}
	function getPathLength(path) {
		return getStrokeCurves(path).reduce((sum, v) => sum + getCurveLength(v), 0);
	}
	function getPathDashes(path, dashArray, dashOffset = 0) {
		if (!dashArray.some((dash) => dash > 0)) return null;
		const count = dashArray.length;
		const curves = getStrokeCurves(path);
		const lengths = curves.map((v) => getCurveLength(v));
		const length = lengths.reduce((sum, length) => sum + length, 0);
		const dashes = [];
		let index = 0;
		let start = 0;
		let from = -dashOffset;
		let j = 0;
		const getDash = (i) => dashArray[(i % count + count) % count];
		const getLocation = (offset) => {
			while (index < curves.length - 1 && start + lengths[index] < offset) start += lengths[index++];
			const rest = Math.min(offset - start, lengths[index]);
			return {
				index,
				time: getCurveTimeAt(curves[index], rest) || 0
			};
		};
		const addDash = (from, to) => {
			const a = getLocation(from);
			const b = getLocation(to);
			const segments = [];
			for (let i = a.index; i <= b.index; i++) {
				const v = getCurvePart(curves[i], i === a.index ? a.time : 0, i === b.index ? b.time : 1);
				const handleOut = [v[2] - v[0], v[3] - v[1]];
				if (segments.length) segments.at(-1)[2] = handleOut;
				else segments.push([
					[v[0], v[1]],
					zero,
					handleOut
				]);
				segments.push([
					[v[6], v[7]],
					[v[4] - v[6], v[5] - v[7]],
					zero
				]);
			}
			dashes.push({
				path: {
					segments,
					closed: false
				},
				from,
				to
			});
		};
		while (from > 0) from -= getDash(--j) + getDash(--j);
		while (from < length) {
			const to = from + getDash(j++);
			if (Math.min(to, length) - Math.max(from, 0) > 1e-7) addDash(Math.max(from, 0), Math.min(to, length));
			from = to + getDash(j++);
		}
		return dashes;
	}
	function getPathArea(path) {
		let area = 0;
		for (const v of getPathCurves(path)) area += getCurveArea(v);
		return area;
	}
	function reducePath(path) {
		const { closed } = path;
		const list = getPathSegments(path);
		const getCount = () => closed ? list.length : list.length - 1;
		for (let i = getCount() - 1; i >= 0; i--) {
			const count = getCount();
			const next = (i + 1) % list.length;
			if (!hasHandles(list[i], list[next])) {
				const [point1] = list[i];
				const [point2] = list[next];
				const x = point2[0] - point1[0];
				const y = point2[1] - point1[1];
				const hasLength = Math.hypot(x, y) > GEOMETRIC_EPSILON;
				const after = i + 1 < count ? i + 1 : closed ? 0 : -1;
				if (!hasLength || after >= 0 && isCollinear(list, x, y, after)) {
					const [removed] = list.splice(next, 1);
					const start = list[next < i ? i - 1 : i];
					if (start) start[2] = removed[2];
				}
			}
		}
		return {
			segments: list,
			closed
		};
	}
	function isCollinear(list, x, y, index) {
		const [[x1, y1], , [h1x, h1y]] = list[index];
		const [[x2, y2], [h2x, h2y]] = list[(index + 1) % list.length];
		return hasStraightHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) && Point.isCollinear(x, y, x2 - x1, y2 - y1);
	}

//#endregion
//#region src/values/profile.ts
	const penDefaults = {
		width: 1,
		aspect: 1,
		angle: 0
	};
	const penKeys = Object.keys(penDefaults);
	function getProfilePens(entries, length, closed) {
		const pens = [];
		const getPen = (offset, after) => setPenFallbacks(getPenAt(entries, offset, length, closed, after), penDefaults);
		const epsilon = GEOMETRIC_EPSILON;
		const offsets = [
			0,
			...entries.map(({ offset }) => offset < epsilon ? 0 : offset > length - epsilon ? length : offset),
			length
		];
		for (let i = 0, l = offsets.length; i < l; i++) {
			const offset = offsets[i];
			if (!i || offset > offsets[i - 1]) {
				if (offset > 0) pens.push(getPen(offset, false));
				if (offset < length) {
					const pen = getPen(offset, true);
					if (!offset || !equals(pen, pens.at(-1))) pens.push(pen);
				}
			}
		}
		const stops = getStops(entries);
		return {
			offsets: pens.map((pen) => pen.offset),
			getValues(offset, after) {
				const values = {};
				for (const key of penKeys) values[key] = getValue$1(stops[key], key, offset, length, closed, after) ?? [
					penDefaults[key],
					0,
					0
				];
				return values;
			}
		};
	}
	function getValue$1(stops, key, offset, length, closed, after) {
		const count = stops.length;
		const epsilon = GEOMETRIC_EPSILON;
		let index = -1;
		const getStop = (index) => {
			const turns = Math.floor(index / count);
			const stop = stops[index - turns * count];
			return {
				offset: stop.offset + turns * length,
				value: stop[key],
				smooth: stop.smooth
			};
		};
		const getSlope = (index, forward) => {
			const stop = getStop(index);
			const previous = closed || index > 0 ? getStop(index - 1) : null;
			const next = closed || index < count - 1 ? getStop(index + 1) : null;
			const getSecant = (other) => (other.value - stop.value) / (other.offset - stop.offset);
			if (!stop.smooth) return getSecant(forward ? next : previous);
			const before = previous ? stop.offset - previous.offset : 0;
			const after = next ? next.offset - stop.offset : 0;
			if (before > epsilon && after > epsilon) {
				const slope1 = getSecant(previous);
				const slope2 = getSecant(next);
				if (slope1 * slope2 > 0) return 3 * (before + after) / ((2 * after + before) / slope1 + (after + 2 * before) / slope2);
			}
			return 0;
		};
		if (count) {
			for (let i = 0; i < count; i++) {
				const distance = offset - stops[i].offset;
				if (distance > epsilon || distance >= -epsilon && after) index = i;
			}
			if (closed || index >= 0 && index < count - 1) {
				const stop1 = getStop(index);
				const stop2 = getStop(index + 1);
				const h = stop2.offset - stop1.offset;
				const t = (offset - stop1.offset) / h;
				const v1 = stop1.value;
				const v2 = stop2.value;
				const m1 = getSlope(index, true) * h;
				const m2 = getSlope(index + 1, false) * h;
				return [
					((2 * t - 3) * t * t + 1) * v1 + ((t - 2) * t + 1) * t * m1 + (3 - 2 * t) * t * t * v2 + (t - 1) * t * t * m2,
					(6 * (t - 1) * t * (v1 - v2) + ((3 * t - 4) * t + 1) * m1 + (3 * t - 2) * t * m2) / h,
					((12 * t - 6) * (v1 - v2) + (6 * t - 4) * m1 + (6 * t - 2) * m2) / (h * h)
				];
			}
			return [
				stops[index < 0 ? 0 : count - 1][key],
				0,
				0
			];
		}
		return null;
	}
	function getPenAt(entries, offset, length, closed, after) {
		const values = { offset };
		const stops = getStops(entries);
		for (const key of penKeys) values[key] = getValue$1(stops[key], key, offset, length, closed, after)?.[0] ?? null;
		return values;
	}
	function getProfileEntries(entries, from, to, length, closed, hasStart, hasEnd, fallbacks = {}) {
		const getEnd = (offset, after = false) => {
			const values = setPenFallbacks(getPenAt(entries, offset, length, closed, after), fallbacks);
			let stop = null;
			for (const entry of entries) if (entry.offset === offset && (after || !stop)) stop = entry;
			values.smooth = !!stop?.smooth;
			return values;
		};
		const part = [];
		for (const entry of entries) {
			let { offset } = entry;
			if (closed && offset < from) offset += length;
			if ((offset > from || offset === from && !hasStart) && (offset < to || offset === to && !hasEnd)) part.push({
				...entry,
				offset: offset - from
			});
		}
		part.sort((a, b) => a.offset - b.offset);
		if (hasStart) part.unshift({
			...getEnd(from, true),
			offset: 0
		});
		if (hasEnd) part.push({
			...getEnd(closed ? to % length : to),
			offset: to - from
		});
		return part;
	}
	function getPenFallbacks(runs) {
		const fallbacks = {};
		for (const { part } of runs) for (const entry of part?.entries ?? []) for (const key of penKeys) if (entry[key] != null) fallbacks[key] = penDefaults[key];
		return fallbacks;
	}
	function setPenFallbacks(entry, fallbacks) {
		for (const key of penKeys) entry[key] ??= fallbacks[key] ?? null;
		return entry;
	}
	function getStops(entries) {
		const stops = {};
		for (const key of penKeys) stops[key] = entries.filter((entry) => entry[key] != null);
		return stops;
	}

//#endregion
//#region src/values/region.ts
	function createRegion(segments) {
		return {
			paths: [{
				segments,
				closed: true
			}],
			fillRule: "nonzero"
		};
	}
	const outlineTolerance = 1e-9;
	function containsPoint(curves, fillRule, point) {
		let total = 0;
		for (const v of curves) {
			const winding = getCurveRayWinding(v, point, outlineTolerance);
			if (winding === null) return true;
			total += winding;
		}
		return !!(fillRule === "evenodd" ? total & 1 : total);
	}
	function getRegionBounds({ paths }) {
		const roots = new Array(2);
		let bounds = null;
		for (const path of paths) {
			const segments = getPathSegments(path);
			const count = segments.length;
			if (count) {
				const min = segments[0][0].slice();
				const max = min.slice();
				for (let i = 0, l = path.closed ? count : count - 1; i < l; i++) {
					const v = getCurve(segments[i], segments[(i + 1) % count]);
					for (let c = 0; c < 2; c++) addCurveBounds(v[c], v[c + 2], v[c + 4], v[c + 6], c, 0, min, max, roots);
				}
				const rect = new Rectangle(min[0], min[1], max[0] - min[0], max[1] - min[1]);
				bounds = bounds ? bounds.unite(rect) : rect;
			}
		}
		return bounds ?? new Rectangle();
	}
	function reduceRegion({ paths, fillRule }) {
		return {
			fillRule,
			paths: paths.map(reducePath).filter(({ segments }) => segments.length)
		};
	}

//#endregion
//#region src/values/svg.ts
/**
	* Reads the SVG path data into the commands of the builder.
	*
	* @param data the path data
	* @param builder receives the commands, a path item or createPathBuilder()
	*/
	function readSVGPath(data, builder) {
		const parts = data?.match(/[mlhvcsqtaz][^mlhvcsqtaz]*/gi);
		let coords;
		let relative = false;
		let previous = "";
		let current = new Point();
		let start = new Point();
		let control = current;
		const number = "([+-]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][+-]?\\d+)?)";
		const numbers = new RegExp(number, "g");
		const flag = "([01])";
		const arcs = new RegExp([
			number,
			number,
			number,
			flag,
			flag,
			number,
			number
		].join("[\\s,]*"), "g");
		const getCoord = (index, coord) => {
			const value = +coords[index];
			return relative ? value + current[coord] : value;
		};
		const getPoint = (index) => new Point(getCoord(index, "x"), getCoord(index + 1, "y"));
		for (const part of parts ?? []) {
			const command = part[0];
			const lower = command.toLowerCase();
			coords = part.match(numbers);
			const length = coords?.length ?? 0;
			relative = command === lower;
			if (previous === "z" && !/[mz]/.test(lower)) builder.moveTo(current);
			switch (lower) {
				case "m":
				case "l": {
					let move = lower === "m";
					for (let i = 0; i < length; i += 2) {
						builder[move ? "moveTo" : "lineTo"](current = getPoint(i));
						if (move) {
							start = current;
							move = false;
						}
					}
					control = current;
					break;
				}
				case "h":
				case "v": {
					const coord = lower === "h" ? "x" : "y";
					current = current.clone();
					for (let i = 0; i < length; i++) {
						current[coord] = getCoord(i, coord);
						builder.lineTo(current);
					}
					control = current;
					break;
				}
				case "c":
					for (let i = 0; i < length; i += 6) builder.cubicCurveTo(getPoint(i), control = getPoint(i + 2), current = getPoint(i + 4));
					break;
				case "s":
					for (let i = 0; i < length; i += 4) {
						builder.cubicCurveTo(/[cs]/.test(previous) ? current.multiply(2).subtract(control) : current, control = getPoint(i), current = getPoint(i + 2));
						previous = lower;
					}
					break;
				case "q":
					for (let i = 0; i < length; i += 4) builder.quadraticCurveTo(control = getPoint(i), current = getPoint(i + 2));
					break;
				case "t":
					for (let i = 0; i < length; i += 2) {
						builder.quadraticCurveTo(control = /[qt]/.test(previous) ? current.multiply(2).subtract(control) : current, current = getPoint(i));
						previous = lower;
					}
					break;
				case "a":
					while (coords = arcs.exec(part)) builder.arcTo(current = getPoint(6), new Size(+coords[1], +coords[2]), +coords[3], coords[5] === "1", coords[4] === "1");
					break;
				case "z":
					builder.closePath(EPSILON);
					current = start;
			}
			previous = lower;
		}
	}
	/**
	* Writes a path as SVG path data, from the absolute coordinates of its
	* segments, which the path items transform first.
	*
	* @param count the amount of segments
	* @param closed whether the path is closed
	* @param getCoords fills the array with the coordinates of the segment at
	*     the index: its point, its incoming and its outgoing handle
	* @param formatter formats the numbers
	* @return the path data
	*/
	function writeSVGPath(count, closed, getCoords, formatter) {
		const coords = new Array(6);
		let first = true;
		let curX;
		let curY;
		let prevX;
		let prevY;
		let inX;
		let inY;
		let outX;
		let outY;
		const parts = [];
		function addSegment(index, skipLine) {
			getCoords(index, coords);
			curX = coords[0];
			curY = coords[1];
			if (first) {
				parts.push("M" + formatter.pair(curX, curY));
				first = false;
			} else {
				inX = coords[2];
				inY = coords[3];
				if (inX === curX && inY === curY && outX === prevX && outY === prevY) {
					if (!skipLine) {
						const dx = curX - prevX;
						const dy = curY - prevY;
						parts.push(dx === 0 ? "v" + formatter.number(dy) : dy === 0 ? "h" + formatter.number(dx) : "l" + formatter.pair(dx, dy));
					}
				} else parts.push("c" + formatter.pair(outX - prevX, outY - prevY) + " " + formatter.pair(inX - prevX, inY - prevY) + " " + formatter.pair(curX - prevX, curY - prevY));
			}
			prevX = curX;
			prevY = curY;
			outX = coords[4];
			outY = coords[5];
		}
		for (let i = 0; i < count; i++) addSegment(i);
		if (closed && count > 0) {
			addSegment(0, true);
			parts.push("z");
		}
		return parts.join("");
	}

//#endregion
//#region src/boolean/graph.ts
	const { min: min$1, max: max$1, abs: abs$7 } = Math;
	const maxPiece = 4;
	/**
	* Creates a planar graph of the operands' curves: All intersections become
	* vertices, the pieces of curves between them edges, and the edges bound
	* faces with a known winding for each operand.
	*
	* @param operands one or two operands
	* @return the graph's vertices, edges, half-edges and faces
	*/
	function createGraph(operands) {
		const graph = {
			...readCurves(operands),
			pieces: [],
			vertices: [],
			edges: [],
			halfEdges: [],
			faces: []
		};
		const points = {
			cuts: [],
			xs: [],
			ys: [],
			isEnds: [],
			parents: [],
			vertexIndices: {}
		};
		mergeVertices(graph, points, cutCurves(graph, points));
		createEdges(graph, points);
		sortHalfEdges(graph);
		collectFaces(graph);
		propagateWindings(graph);
		return graph;
	}
	/**
	* Traces the outlines of the areas that the operator includes, along the
	* edges of the operands' graph that have the result on their left and not
	* on their right. At each vertex, we turn through the result until the
	* next of them, which keeps contours apart that only touch.
	*
	* @param operands one or two operands, with closed paths only
	* @param operator decides if a face is part of the result, from
	*     whether it is inside each of the operands
	* @return the traced paths
	*/
	function traceGraph(operands, operator) {
		const graph = createGraph(operands);
		const { halfEdges, faces } = graph;
		for (const face of faces) {
			const windings = face.windings;
			face.isInside = !!operator(isFilled(graph, windings, 0), isFilled(graph, windings, 1));
		}
		function isBoundary(index) {
			return !!halfEdges[index].face.isInside && !halfEdges[index ^ 1].face.isInside;
		}
		function getTimes(index) {
			const { edge } = halfEdges[index];
			return index & 1 ? [edge.time2, edge.time1] : [edge.time1, edge.time2];
		}
		function isContinued(index, next) {
			return halfEdges[index].edge.curve === halfEdges[next].edge.curve && getTimes(index)[1] === getTimes(next)[0];
		}
		const paths = [];
		const isVisited = [];
		for (let i = 0, l = halfEdges.length; i < l; i++) if (!isVisited[i] && isBoundary(i)) {
			const contour = [];
			let index = i;
			do {
				isVisited[index] = true;
				contour.push(index);
				index = halfEdges[index].next;
				while (!isBoundary(index)) index = halfEdges[index ^ 1].next;
			} while (index !== i);
			const { length } = contour;
			let start = 0;
			while (start < length && isContinued(contour[(start || length) - 1], contour[start])) start++;
			const { segments, parts } = joinPieces(graph, Array.from({ length }, (_, j) => {
				const index = contour[(start + j) % length];
				const [time1, time2] = getTimes(index);
				const { edge, values } = halfEdges[index];
				return {
					curve: edge.curve,
					edge: index >> 1,
					time1,
					time2,
					values
				};
			}));
			segments[0][1] = segments.pop()[1];
			paths.push({
				segments,
				sources: parts.map(({ curve, time1, time2 }) => {
					const { operand, path, curve: index } = graph.curves[curve];
					return {
						operand,
						path,
						curve: index,
						time1,
						time2
					};
				})
			});
		}
		return paths;
	}
	function isFilled(graph, windings, operand) {
		const winding = windings[operand];
		return graph.nonZeros[operand] ? !!winding : !!(winding & 1);
	}
	function joinPieces(graph, pieces) {
		const segments = [];
		const parts = [];
		let handleIn = [0, 0];
		for (let i = 0, l = pieces.length; i < l;) {
			const first = pieces[i];
			let last = first;
			while (++i < l && pieces[i].curve === first.curve && pieces[i].time1 === last.time2) last = pieces[i];
			const { curve, time1 } = first;
			const { time2 } = last;
			const { hasHandles } = graph.curves[curve];
			const v = first === last ? first.values : getPart(graph.values[curve], hasHandles, time1, time2, {
				x: first.values[0],
				y: first.values[1]
			}, {
				x: last.values[6],
				y: last.values[7]
			});
			segments.push([
				[v[0], v[1]],
				handleIn,
				hasHandles ? [v[2] - v[0], v[3] - v[1]] : [0, 0]
			]);
			handleIn = hasHandles ? [v[4] - v[6], v[5] - v[7]] : [0, 0];
			parts.push({
				curve,
				time1,
				time2
			});
			if (i === l) segments.push([
				[v[6], v[7]],
				handleIn,
				[0, 0]
			]);
		}
		return {
			segments,
			parts
		};
	}
	function readCurves(operands) {
		const curves = [];
		const values = [];
		const nonZeros = [];
		let bounds = null;
		for (let i = 0, l = operands.length; i < l; i++) {
			const operand = operands[i];
			const { paths } = operand;
			nonZeros.push(operand.fillRule === "nonzero");
			bounds = bounds ? bounds.unite(getRegionBounds(operand)) : getRegionBounds(operand);
			for (let j = 0, k = paths.length; j < k; j++) {
				const isClosing = !paths[j].closed && !!operand.fillRule;
				const closed = paths[j].closed || isClosing;
				const segments = getPathSegments(paths[j]);
				const count = segments.length;
				const first = curves.length;
				for (let m = 0, n = closed ? count : count - 1; m < n; m++) {
					const segment1 = segments[m];
					const segment2 = segments[(m + 1) % count];
					const straight = isClosing && m === count - 1;
					values.push(getCurve(segment1, segment2, straight));
					curves.push({
						next: null,
						previous: null,
						index: curves.length,
						operand: i,
						path: j,
						curve: m,
						hasHandles: !straight && hasHandles(segment1, segment2)
					});
				}
				for (let m = first, n = curves.length; m < n; m++) {
					const curve = curves[m];
					curve.next = m + 1 < n ? curves[m + 1] : closed ? curves[first] : null;
					curve.previous = m > first ? curves[m - 1] : closed ? curves[n - 1] : null;
				}
			}
		}
		const { left, right, top, bottom, topLeft, bottomRight } = bounds;
		return {
			curves,
			values,
			nonZeros,
			epsilon: getEpsilon(max$1(abs$7(left), abs$7(right), abs$7(top), abs$7(bottom)), topLeft.getDistance(bottomRight) * GEOMETRIC_EPSILON)
		};
	}
	function cutCurves(graph, points) {
		const { curves, values, epsilon } = graph;
		const { cuts } = points;
		for (let i = 0, l = curves.length; i < l; i++) {
			const v = values[i];
			cuts.push([]);
			addCut(points, i, 0, new Point(v[0], v[1]), true);
			addCut(points, i, 1, new Point(v[6], v[7]), true);
		}
		const collisions = findCurveBoundsCollisions(values, values, 2 * epsilon);
		const hits = [];
		const pairs = {};
		const count = curves.length;
		const addHits = (curve1, curve2, intersections) => {
			for (const [time1, time2] of intersections) {
				const hit1 = getHit(graph, curve1, time1);
				const hit2 = getHit(graph, curve2, time2);
				const others = pairs[min$1(hit1.index, hit2.index) * count + max$1(hit1.index, hit2.index)] ??= [];
				const isSame = (hit, other) => hit.index === other.index && hit.point.isClose(other.point, 1e-7);
				if (!others.some(([other1, other2]) => isSame(hit1, other1) && isSame(hit2, other2) || isSame(hit1, other2) && isSame(hit2, other1))) {
					others.push([hit1, hit2]);
					hits.push(hit1, hit2);
				}
			}
		};
		for (let i = 0; i < count; i++) {
			const curve1 = curves[i];
			addHits(curve1, curve1, getCurveSelfIntersection(values[i], curve1.previous === curve1));
			for (const j of collisions[i] ?? []) if (j > i) {
				const curve2 = curves[j];
				addHits(curve1, curve2, getCurveIntersections(values[i], values[j], {
					sharesStart: curve1.previous === curve2,
					sharesEnd: curve1.next === curve2,
					tolerance: epsilon
				}));
			}
		}
		hits.sort((hit1, hit2) => hit1.index - hit2.index || hit1.time - hit2.time);
		for (const { index, time, point } of hits) addCut(points, index, time, point, false);
		for (let i = 0, l = curves.length; i < l; i++) {
			const times = getCurveReversals(values[i], epsilon);
			for (let j = 0, k = times.length; j < k; j++) addCut(points, i, times[j], getCurvePoint(values[i], times[j]), false);
		}
		return collisions;
	}
	function mergeVertices(graph, points, collisions) {
		const { curves, values, epsilon } = graph;
		const { cuts, xs, ys } = points;
		const count = xs.length;
		const parents = points.parents = new Array(count);
		const order = new Array(count);
		for (let i = 0; i < count; i++) parents[i] = order[i] = i;
		order.sort((a, b) => xs[a] - xs[b]);
		for (let i = 0; i < count; i++) {
			const a = order[i];
			for (let j = i + 1; j < count && xs[order[j]] - xs[a] <= epsilon; j++) {
				const b = order[j];
				const dx = xs[b] - xs[a];
				const dy = ys[b] - ys[a];
				if (dx * dx + dy * dy <= epsilon * epsilon) parents[getRoot(parents, a)] = getRoot(parents, b);
			}
		}
		createVertices(graph, points);
		let marks;
		function getHotPixels(i) {
			const v = values[i];
			const left = min$1(v[0], v[2], v[4], v[6]) - 2 * epsilon;
			const top = min$1(v[1], v[3], v[5], v[7]) - 2 * epsilon;
			const right = max$1(v[0], v[2], v[4], v[6]) + 2 * epsilon;
			const bottom = max$1(v[1], v[3], v[5], v[7]) + 2 * epsilon;
			const indices = collisions[i];
			const hotPixels = [];
			for (let j = 0, k = indices.length; j < k; j++) {
				const list = cuts[indices[j]];
				for (let m = 0, n = list.length; m < n; m++) {
					const index = getVertex(points, list[m].point);
					if (marks[index] !== i) {
						const vertex = graph.vertices[index];
						marks[index] = i;
						if (vertex.x >= left && vertex.x <= right && vertex.y >= top && vertex.y <= bottom) hotPixels.push(index);
					}
				}
			}
			return hotPixels.sort((a, b) => a - b);
		}
		function isNearPiece(piece, index, vertex) {
			const [left, top, right, bottom] = piece.bounds;
			const { x, y } = vertex;
			return getVertex(points, piece.cut1.point) !== index && getVertex(points, piece.cut2.point) !== index && x >= left && x <= right && y >= top && y <= bottom;
		}
		function isMoved({ point }) {
			const vertex = graph.vertices[getVertex(points, point)];
			const dx = vertex.x - xs[point];
			const dy = vertex.y - ys[point];
			return dx * dx + dy * dy > epsilon * epsilon;
		}
		function isPassed({ values: v, part }, point) {
			return !!part && getSide(v, point, epsilon) * getSide(part, point, epsilon) < 0;
		}
		function addPiece(pieces, i, cut1, cut2) {
			const v = getPiece(graph, points, i, cut1, cut2);
			const part = isMoved(cut1) || isMoved(cut2) ? getCurvePart(values[i], cut1.time, cut2.time) : null;
			const p = part ?? v;
			pieces.push({
				values: v,
				part,
				bounds: [
					min$1(v[0], v[2], v[4], v[6], p[0], p[2], p[4], p[6]) - epsilon,
					min$1(v[1], v[3], v[5], v[7], p[1], p[3], p[5], p[7]) - epsilon,
					max$1(v[0], v[2], v[4], v[6], p[0], p[2], p[4], p[6]) + epsilon,
					max$1(v[1], v[3], v[5], v[7], p[1], p[3], p[5], p[7]) + epsilon
				],
				cut1,
				cut2
			});
		}
		function cutAtHotPixels(i) {
			const candidates = getHotPixels(i);
			if (candidates.length) {
				const list = sortCuts(cuts[i]);
				const pieces = [];
				for (let j = 1, k = list.length; j < k; j++) addPiece(pieces, i, list[j - 1], list[j]);
				while (pieces.length) {
					const piece = pieces.pop();
					for (let j = 0, k = candidates.length; j < k; j++) {
						const index = candidates[j];
						const vertex = graph.vertices[index];
						if (isNearPiece(piece, index, vertex)) {
							const point = new Point(vertex.x, vertex.y);
							const t = getNearestCurveTime(piece.values, point, epsilon);
							if (t > 0 && t < 1 && (point.isClose(getCurvePoint(piece.values, t), epsilon) || isPassed(piece, point))) {
								const { cut1, cut2 } = piece;
								const cut = {
									time: curves[i].hasHandles ? cut1.time + (cut2.time - cut1.time) * t : getNearestCurveTime(values[i], point, epsilon),
									point: vertex.point
								};
								cuts[i].push(cut);
								addPiece(pieces, i, cut1, cut);
								addPiece(pieces, i, cut, cut2);
								break;
							}
						}
					}
				}
			}
		}
		function mergeShortPieces() {
			const pieces = [];
			let isMerged = false;
			for (let i = 0, l = curves.length; i < l; i++) {
				const list = sortCuts(cuts[i]);
				for (let j = 1, k = list.length; j < k; j++) {
					const cut1 = list[j - 1];
					const cut2 = list[j];
					if (getVertex(points, cut1.point) !== getVertex(points, cut2.point)) {
						const v = getPiece(graph, points, i, cut1, cut2);
						const dx = v[6] - v[0];
						const dy = v[7] - v[1];
						if (dx * dx + dy * dy < (maxPiece * epsilon) ** 2 && getCurveLength(v) < maxPiece * epsilon) pieces.push([cut1.point, cut2.point]);
					}
				}
			}
			for (let i = 0, l = pieces.length; i < l; i++) {
				const root1 = getRoot(parents, pieces[i][0]);
				const root2 = getRoot(parents, pieces[i][1]);
				if (root1 !== root2) {
					parents[root1] = root2;
					isMerged = true;
				}
			}
			if (isMerged) createVertices(graph, points);
			return isMerged;
		}
		do {
			marks = new Array(graph.vertices.length);
			for (let i = 0, l = curves.length; i < l; i++) cutAtHotPixels(i);
		} while (mergeShortPieces());
	}
	function createEdges(graph, points) {
		const { curves, edges, pieces, epsilon } = graph;
		const { cuts } = points;
		const edgesByVertex = [];
		function getCoincidence(edge1, edge2) {
			const v1 = edge1.values;
			const v2 = edge2.values;
			const times = [];
			for (let i = 1; i <= 3; i++) {
				const point = getCurvePoint(v2, i / 4);
				const time = getNearestCurveTime(v1, point, epsilon);
				if (!point.isClose(getCurvePoint(v1, time), epsilon)) return 0;
				times.push(time);
			}
			return times[0] < times[2] ? 1 : -1;
		}
		function addEdge(edge) {
			const first = min$1(edge.from, edge.to);
			const last = max$1(edge.from, edge.to);
			const list = edgesByVertex[first] ??= [];
			for (let i = 0, l = list.length; i < l; i++) {
				const other = edges[list[i]];
				const direction = max$1(other.from, other.to) === last && getCoincidence(other, edge);
				if (direction) {
					for (let j = 0; j < 2; j++) other.windings[j] += direction * edge.windings[j];
					return list[i];
				}
			}
			list.push(edges.length);
			edges.push(edge);
			return edges.length - 1;
		}
		for (let i = 0, l = curves.length; i < l; i++) {
			const list = cuts[i];
			const isStraight = !curves[i].hasHandles;
			pieces[i] = [];
			let prev = list[0];
			for (let j = 1, k = list.length; j < k; j++) {
				const cut = list[j];
				const from = getVertex(points, prev.point);
				const to = getVertex(points, cut.point);
				const part = getPiece(graph, points, i, prev, cut);
				if (from !== to || getCurveLength(part) >= maxPiece * epsilon) {
					const windings = [0, 0];
					windings[curves[i].operand] = 1;
					const edge = addEdge({
						values: part,
						from,
						to,
						isStraight,
						windings,
						curve: i,
						time1: prev.time,
						time2: cut.time
					});
					pieces[i].push({
						curve: i,
						edge,
						time1: prev.time,
						time2: cut.time,
						values: part
					});
				}
				prev = cut;
			}
		}
	}
	function sortHalfEdges(graph) {
		const { vertices, edges, halfEdges, epsilon } = graph;
		function getPointAt(halfEdge, distance) {
			const v = halfEdge.values;
			const { edge } = halfEdge;
			const t = distance / edge.length;
			return edge.isStraight ? new Point(v[0] + (v[6] - v[0]) * t, v[1] + (v[7] - v[1]) * t) : getCurvePoint(v, getCurveTimeAt(v, distance));
		}
		function getOrder(halfEdge1, halfEdge2) {
			const point = getPointAt(halfEdge2, min$1(halfEdge1.edge.length, halfEdge2.edge.length) / 2);
			return -getSide(halfEdge1.values, point, epsilon);
		}
		function getDirections(v) {
			const angles = [];
			for (let i = 0; i < 6; i += 2) {
				const dx = v[i + 2] - v[i];
				const dy = v[i + 3] - v[i + 1];
				if (dx || dy) angles.push(Math.atan2(dy, dx));
			}
			const first = angles[0];
			let from = 0;
			let to = 0;
			for (let i = 1, l = angles.length; i < l; i++) {
				const difference = (angles[i] - first + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
				from = min$1(from, difference);
				to = max$1(to, difference);
			}
			return to - from < Math.PI ? {
				start: (first + from + 2 * Math.PI) % (2 * Math.PI),
				width: to - from
			} : null;
		}
		function sortByDirections(outgoing) {
			let distance = Infinity;
			for (let j = 0, k = outgoing.length; j < k; j++) {
				const halfEdge = halfEdges[outgoing[j]];
				const v = halfEdge.values;
				halfEdge.directions = getDirections(v);
				if (!halfEdge.directions) return false;
				distance = min$1(distance, Math.sqrt((v[6] - v[0]) * (v[6] - v[0]) + (v[7] - v[1]) * (v[7] - v[1])) / 2);
			}
			const sorted = outgoing.slice().sort((a, b) => halfEdges[a].directions.start - halfEdges[b].directions.start);
			let gap = Infinity;
			let width = 0;
			for (let j = 0, k = sorted.length; j < k; j++) {
				const directions1 = halfEdges[sorted[j]].directions;
				const directions2 = halfEdges[sorted[(j + 1) % k]].directions;
				gap = min$1(gap, directions2.start - directions1.start - directions1.width + (j + 1 < k ? 0 : 2 * Math.PI));
				width = max$1(width, directions1.width);
			}
			if (gap > 0 && distance * Math.cos(width / 2) * Math.sin(min$1(gap, Math.PI / 2)) > 2 * epsilon) {
				for (let j = 0, k = sorted.length; j < k; j++) outgoing[j] = sorted[j];
				return true;
			}
			return false;
		}
		for (let i = 0, l = edges.length; i < l; i++) {
			const edge = edges[i];
			const v = edge.values;
			edge.reversed = [
				v[6],
				v[7],
				v[4],
				v[5],
				v[2],
				v[3],
				v[0],
				v[1]
			];
			halfEdges.push({
				edge,
				values: v,
				from: edge.from,
				to: edge.to
			}, {
				edge,
				values: edge.reversed,
				from: edge.to,
				to: edge.from
			});
			vertices[edge.from].outgoing.push(2 * i);
			vertices[edge.to].outgoing.push(2 * i + 1);
		}
		for (let i = 0, l = vertices.length; i < l; i++) {
			const vertex = vertices[i];
			const { outgoing } = vertex;
			if (outgoing.length > 2 && !sortByDirections(outgoing)) {
				let distance = Infinity;
				for (let j = 0, k = outgoing.length; j < k; j++) {
					const { edge } = halfEdges[outgoing[j]];
					edge.length = edge.length || getCurveLength(edge.values);
					distance = min$1(distance, edge.length / 2);
				}
				for (let j = 0, k = outgoing.length; j < k; j++) {
					const halfEdge = halfEdges[outgoing[j]];
					const point = getPointAt(halfEdge, distance);
					halfEdge.point = point;
					halfEdge.angle = Math.atan2(point.y - vertex.y, point.x - vertex.x);
				}
				outgoing.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
				let start = -Math.PI;
				let gap = 0;
				for (let j = 0, k = outgoing.length; j < k; j++) {
					const { angle } = halfEdges[outgoing[j]];
					const difference = (angle - halfEdges[outgoing[(j || k) - 1]].angle + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
					if (difference > gap) {
						gap = difference;
						start = angle;
					}
				}
				for (let j = 0, k = outgoing.length; j < k; j++) {
					const halfEdge = halfEdges[outgoing[j]];
					halfEdge.angle = (halfEdge.angle - start + 2 * Math.PI) % (2 * Math.PI);
				}
				outgoing.sort((a, b) => {
					const halfEdge1 = halfEdges[a];
					const halfEdge2 = halfEdges[b];
					return halfEdge1.point.isClose(halfEdge2.point, epsilon) && getOrder(halfEdge1, halfEdge2) || halfEdge1.angle - halfEdge2.angle;
				});
			}
			for (let j = 0, k = outgoing.length; j < k; j++) halfEdges[outgoing[j]].position = j;
		}
		for (let i = 0, l = halfEdges.length; i < l; i++) {
			const { outgoing } = vertices[halfEdges[i].to];
			const { position } = halfEdges[i ^ 1];
			halfEdges[i].next = outgoing[(position || outgoing.length) - 1];
		}
	}
	function collectFaces(graph) {
		const { halfEdges, faces } = graph;
		for (let i = 0, l = halfEdges.length; i < l; i++) if (halfEdges[i].face === void 0) {
			const face = {
				halfEdges: [],
				area: 0,
				windings: null,
				component: null
			};
			let index = i;
			do {
				const halfEdge = halfEdges[index];
				halfEdge.face = face;
				face.halfEdges.push(index);
				face.area += getCurveArea(halfEdge.values);
				index = halfEdge.next;
			} while (index !== i);
			faces.push(face);
		}
	}
	function propagateWindings(graph) {
		const { vertices, edges, halfEdges, faces } = graph;
		const components = [];
		const rays = [];
		const componentBounds = [];
		for (let i = 0, l = faces.length; i < l; i++) {
			const face = faces[i];
			if (!face.component) {
				const component = {
					edges: [],
					bounds: [
						Infinity,
						Infinity,
						-Infinity,
						-Infinity
					],
					outside: face
				};
				const list = [face];
				face.component = component;
				for (let j = 0; j < list.length; j++) {
					const indices = list[j].halfEdges;
					if (list[j].area < component.outside.area) component.outside = list[j];
					for (let k = 0, n = indices.length; k < n; k++) {
						const other = halfEdges[indices[k] ^ 1].face;
						if (!other.component) {
							other.component = component;
							list.push(other);
						}
					}
				}
				const vertex = vertices[halfEdges[component.outside.halfEdges[0]].from];
				components.push(component);
				rays.push([
					vertex.x,
					vertex.y,
					Infinity,
					vertex.y
				]);
				componentBounds.push(component.bounds);
			}
		}
		for (let i = 0, l = edges.length; i < l; i++) {
			const edge = edges[i];
			const v = edge.values;
			const component = halfEdges[2 * i].face.component;
			const b = component.bounds;
			component.edges.push(edge);
			b[0] = min$1(b[0], v[0], v[2], v[4], v[6]);
			b[1] = min$1(b[1], v[1], v[3], v[5], v[7]);
			b[2] = max$1(b[2], v[0], v[2], v[4], v[6]);
			b[3] = max$1(b[3], v[1], v[3], v[5], v[7]);
		}
		const rayCollisions = findBoundsCollisions(rays, componentBounds, 0, true);
		for (let i = 0, l = components.length; i < l; i++) {
			const { outside } = components[i];
			const point = new Point(rays[i][0], rays[i][1]);
			const indices = rayCollisions[i];
			const windings = [0, 0];
			for (let j = 0, k = indices.length; j < k; j++) if (indices[j] !== i) {
				const list = components[indices[j]].edges;
				for (let m = 0, n = list.length; m < n; m++) {
					const edge = list[m];
					const winding = getCurveRayWinding(edge.values, point);
					windings[0] += winding * edge.windings[0];
					windings[1] += winding * edge.windings[1];
				}
			}
			outside.windings = windings;
			const queue = [outside];
			for (let j = 0; j < queue.length; j++) {
				const face = queue[j];
				const indices = face.halfEdges;
				for (let k = 0, n = indices.length; k < n; k++) {
					const index = indices[k];
					const other = halfEdges[index ^ 1].face;
					if (!other.windings) {
						const edgeWindings = halfEdges[index].edge.windings;
						const sign = index & 1 ? -1 : 1;
						const windings = face.windings;
						other.windings = [windings[0] - sign * edgeWindings[0], windings[1] - sign * edgeWindings[1]];
						queue.push(other);
					}
				}
			}
		}
	}
	function getHit(graph, curve, time) {
		if (time >= 1 - 1e-8 && curve.next) {
			curve = curve.next;
			time = 0;
		}
		const { index } = curve;
		return {
			index,
			time,
			point: getCurvePoint(graph.values[index], time)
		};
	}
	function addCut(points, index, time, point, isEnd) {
		points.cuts[index].push({
			time,
			point: points.xs.length
		});
		points.xs.push(point.x);
		points.ys.push(point.y);
		points.isEnds.push(isEnd);
	}
	function sortCuts(list) {
		return list.sort((a, b) => a.time - b.time);
	}
	function getRoot(parents, i) {
		while (parents[i] !== i) i = parents[i] = parents[parents[i]];
		return i;
	}
	function getVertex(points, point) {
		return points.vertexIndices[getRoot(points.parents, point)];
	}
	function createVertices(graph, points) {
		const { xs, ys, isEnds, parents } = points;
		const vertexIndices = {};
		const vertices = [];
		for (let i = 0, l = xs.length; i < l; i++) {
			const root = getRoot(parents, i);
			const index = vertexIndices[root];
			if (index === void 0 || isEnds[i] && !vertices[index].isEnd) vertices[vertexIndices[root] ??= vertices.length] = {
				x: xs[i],
				y: ys[i],
				isEnd: isEnds[i],
				point: i,
				outgoing: []
			};
		}
		points.vertexIndices = vertexIndices;
		graph.vertices = vertices;
	}
	function getPiece(graph, points, i, cut1, cut2) {
		return getPart(graph.values[i], graph.curves[i].hasHandles, cut1.time, cut2.time, graph.vertices[getVertex(points, cut1.point)], graph.vertices[getVertex(points, cut2.point)]);
	}
	function getPart(v, hasHandles, time1, time2, point1, point2) {
		let part;
		if (hasHandles) {
			part = [...getCurvePart(v, time1, time2)];
			const dx1 = point1.x - part[0];
			const dy1 = point1.y - part[1];
			const dx2 = point2.x - part[6];
			const dy2 = point2.y - part[7];
			part[0] += dx1;
			part[1] += dy1;
			part[2] += dx1;
			part[3] += dy1;
			part[4] += dx2;
			part[5] += dy2;
			part[6] += dx2;
			part[7] += dy2;
		} else part = [
			point1.x,
			point1.y,
			point1.x,
			point1.y,
			point2.x,
			point2.y,
			point2.x,
			point2.y
		];
		return part;
	}
	function getSide(v, point, epsilon) {
		const t = getNearestCurveTime(v, point, epsilon);
		return t > 0 && t < 1 ? Math.sign(getCurveTangent(v, t).cross(point.subtract(getCurvePoint(v, t)))) : 0;
	}

//#endregion
//#region src/boolean/split.ts
/**
	* Splits the paths where they cross the outline of the region, into pieces
	* inside of it and outside, in their order along the paths. The graph cuts
	* the paths as it does for the boolean operations, so it decides as they do
	* where paths touch the outline or run along it. The pieces along it count
	* as inside, but are split from the pieces next to them.
	*
	* @param paths the paths to split, open or closed
	* @param region the region to split them by
	* @return the pieces of the paths
	*/
	function splitGraph(paths, region) {
		const graph = createGraph([{ paths }, region]);
		const { curves, values, pieces, halfEdges } = graph;
		const getSide = ({ edge }) => [2 * edge, 2 * edge + 1].filter((index) => isFilled(graph, halfEdges[index].face.windings, 1)).length;
		const result = [];
		let index = 0;
		paths.forEach((path, source) => {
			const first = index;
			while (curves[index]?.operand === 0 && curves[index].path === source) index++;
			const offsets = [];
			let length = 0;
			for (let i = first; i < index; i++) {
				offsets[i] = length;
				length += getCurveLength(values[i]);
			}
			const stretches = [];
			for (let i = first; i < index; i++) for (const piece of pieces[i]) {
				const side = getSide(piece);
				const last = stretches.at(-1);
				if (last?.side === side) last.pieces.push(piece);
				else stretches.push({
					side,
					pieces: [piece]
				});
			}
			const last = stretches.at(-1);
			if (path.closed && last && stretches.length > 1 && stretches[0].side === last.side) {
				stretches[0].pieces.unshift(...last.pieces);
				stretches.pop();
			}
			for (const { side, pieces } of stretches) {
				const isWhole = stretches.length === 1;
				const [{ curve, time1 }] = pieces;
				result.push({
					...isWhole ? path : {
						segments: joinPieces(graph, pieces).segments,
						closed: false
					},
					isInside: side > 0,
					source,
					offset: isWhole ? 0 : offsets[curve] + getCurveLength(values[curve], 0, time1),
					isWhole
				});
			}
		});
		return result;
	}

//#endregion
//#region src/boolean/operations.ts
	const booleanOperators = {
		unite: (inside1, inside2) => inside1 || inside2,
		intersect: (inside1, inside2) => inside1 && inside2,
		subtract: (inside1, inside2) => inside1 && !inside2,
		exclude: (inside1, inside2) => inside1 !== inside2
	};
	function uniteRegions(regions) {
		const [first, ...others] = regions;
		return unite(first, others.length ? combineBalanced(others, unite, getRegionBounds) : null);
	}
	function combineBalanced(values, combine, getBounds) {
		function combineEntries(entries) {
			if (entries.length > 1) {
				if (getBounds) {
					let bounds = entries[0].bounds;
					for (let i = 1, l = entries.length; i < l; i++) bounds = bounds.unite(entries[i].bounds);
					const key = bounds.width > bounds.height ? "x" : "y";
					entries.sort((entry1, entry2) => entry1.center[key] - entry2.center[key]);
				}
				const middle = entries.length >> 1;
				return combine(combineEntries(entries.slice(0, middle)), combineEntries(entries.slice(middle)));
			} else return entries[0].value;
		}
		return combineEntries(values.map((value) => {
			const bounds = getBounds?.(value);
			return {
				value,
				bounds,
				center: bounds?.center
			};
		}));
	}
	function subtractRegions(region1, region2) {
		return traceRegions(region1, region2, booleanOperators.subtract);
	}
	function unite(region1, region2) {
		return traceRegions(region1, region2, booleanOperators.unite);
	}
	function traceRegions(region1, region2, operator) {
		const operands = [reduceRegion(region1)];
		if (region2) operands.push(reduceRegion(region2));
		const paths = [];
		for (const { segments } of traceGraph(operands, operator)) {
			const path = {
				segments,
				closed: true
			};
			if (getPathArea(path) !== 0) paths.push(path);
		}
		return reduceRegion({
			paths,
			fillRule: region1.fillRule
		});
	}

//#endregion
//#region src/offset/curves.ts
	const { abs: abs$6 } = Math;
	const maxSideDepth = 12;
	const maxEvoluteDepth = 8;
	const maxOffsetDepth = 16;
	const handleRatio = .25;
	const fitRatio = .1;
	const directionStep = 1e-5;
	const sideBlend = 1e-4;
	const offsetBlend = .001;
	const fitIterations = 4;
	const maxRefinements = 2;
	const cos30 = Math.cos(Math.PI / 6);
	const invalidError = 0xe8d4a51000;
	const minBalance = .1;
	const extremaSpans = 32;
	const sideSamples = 16;
	const fitPoints = 8;
	const thickRatio = .99;
	function getTurn(v, t1, t2) {
		const times = [t1].concat(getInflections(v).filter((t) => t > t1 && t < t2), t2);
		let turn = 0;
		for (let i = 1, l = times.length; i < l; i++) turn += abs$6(getCurveTangent(v, times[i - 1]).getDirectedAngle(getCurveTangent(v, times[i])));
		return turn * Math.PI / 180;
	}
	function getCuspTimes(v, radius) {
		const times = getCurvatureExtrema(v).concat(getInflections(v), 0, 1).sort((a, b) => a - b);
		const cusps = [];
		function f(t) {
			const curvature = getCurvature(v, t) * radius;
			return 1 - curvature * curvature;
		}
		for (let i = 1, l = times.length; i < l; i++) {
			const t0 = times[i - 1];
			const t1 = times[i];
			const f0 = f(t0);
			const f1 = f(t1);
			if (f0 * f1 < 0) cusps.push(findSignChange(f, t0, t1, f0, f1, EPSILON));
		}
		return cusps;
	}
	function getCurvatureChange(v, t) {
		const x0 = v[0];
		const y0 = v[1];
		const cx = 3 * (v[2] - x0);
		const cy = 3 * (v[3] - y0);
		const bx = 3 * (v[4] - v[2]) - cx;
		const by = 3 * (v[5] - v[3]) - cy;
		const ax = v[6] - x0 - cx - bx;
		const ay = v[7] - y0 - cy - by;
		const dx = (3 * ax * t + 2 * bx) * t + cx;
		const dy = (3 * ay * t + 2 * by) * t + cy;
		const ddx = 6 * ax * t + 2 * bx;
		const ddy = 6 * ay * t + 2 * by;
		const cross = dx * ddy - dy * ddx;
		const length2 = dx * dx + dy * dy;
		return {
			dx,
			dy,
			cross,
			length2,
			change: 3 * (dx * ddx + dy * ddy) * cross - length2 * (dx * 6 * ay - dy * 6 * ax)
		};
	}
	function getEvoluteAt(v, t) {
		const { dx, dy, cross, length2, change } = getCurvatureChange(v, t);
		const perp = new Point(-dy, dx);
		return {
			point: getCurvePoint(v, t).add(perp.multiply(length2 / cross)),
			derivative: perp.multiply(change / (cross * cross)),
			radius: length2 * Math.sqrt(length2) / cross
		};
	}
	function getCurvatureExtrema(v) {
		const times = [];
		function f(t) {
			return getCurvatureChange(v, t).change;
		}
		for (let i = 1, f0 = f(0); i <= extremaSpans; i++) {
			const t0 = (i - 1) / extremaSpans;
			const t1 = i / extremaSpans;
			const f1 = f(t1);
			if (f0 * f1 < 0) times.push(findSignChange(f, t0, t1, f0, f1, EPSILON));
			f0 = f1;
		}
		return times;
	}
	function createSide(point) {
		return [[
			[point.x, point.y],
			[0, 0],
			[0, 0]
		]];
	}
	function addCurve(side, handle1, point, handle2) {
		side.at(-1)[2] = [handle1.x, handle1.y];
		side.push([
			[point.x, point.y],
			[handle2.x, handle2.y],
			[0, 0]
		]);
	}
	function joinSides(side1, side2) {
		const segments = [...side1];
		for (let i = side2.length - 1; i >= 0; i--) {
			const [point, handleIn, handleOut] = side2[i];
			segments.push([
				point,
				handleOut,
				handleIn
			]);
		}
		return segments;
	}
	function fitSide(evaluate, t0, t1, tolerance) {
		const first = getSamples(t0, t1);
		const side = createSide(first[0].point);
		function getSamples(t0, t1, known) {
			const samples = [];
			for (let i = 0; i <= sideSamples; i++) samples.push(known && i % 2 === 0 ? known[i / 2] : evaluate(i < sideSamples ? t0 + (t1 - t0) * i / sideSamples : t1));
			return samples;
		}
		function getTangent(sample, next, t, delta) {
			const { point, derivative } = sample;
			const sign = delta < 0 ? -1 : 1;
			const toward = next.point.subtract(point).multiply(sign);
			if (hasDirection(sample)) return derivative.normalize(derivative.dot(toward) < 0 ? -1 : 1);
			else {
				const vector = evaluate(t + delta).point.subtract(point).multiply(sign);
				return (vector.isZero() ? toward : vector).normalize();
			}
		}
		function fit(t0, t1, samples, depth) {
			const delta = (t1 - t0) * directionStep;
			const p0 = samples[0].point;
			const p3 = samples[sideSamples].point;
			const tangent0 = getTangent(samples[0], samples[1], t0, delta);
			const tangent3 = getTangent(samples[sideSamples], samples[15], t1, -delta);
			const tangents = samples.map((sample) => hasDirection(sample) ? sample.derivative.normalize() : null);
			const times = [0];
			let total = 0;
			let gap = 0;
			let index = 0;
			for (let i = 1; i <= sideSamples; i++) {
				const distance = samples[i].point.getDistance(samples[i - 1].point);
				total += distance;
				if (distance > gap) {
					gap = distance;
					index = i;
				}
				times.push(total);
			}
			for (let i = 1; i <= sideSamples; i++) times[i] = total ? times[i] / total : 0;
			const length = p0.getDistance(p3);
			let handle1;
			let handle2;
			let c;
			let error;
			for (let iteration = 0; iteration < fitIterations; iteration++) {
				let c11 = 0;
				let c12 = 0;
				let c22 = 0;
				let x1 = 0;
				let x2 = 0;
				for (let i = 2; i < sideSamples; i += 2) {
					const u = times[i];
					const w = 1 - u;
					const a1 = tangent0.multiply(3 * w * w * u);
					const a2 = tangent3.multiply(-3 * w * u * u);
					const rest = samples[i].point.subtract(p0.multiply(w * w * (w + 3 * u))).subtract(p3.multiply(u * u * (u + 3 * w)));
					const tangent = tangents[i] ?? tangent0;
					const blend = tangents[i] ? sideBlend : 1;
					const n1 = a1.cross(tangent);
					const n2 = a2.cross(tangent);
					const n = rest.cross(tangent);
					const s1 = a1.dot(tangent);
					const s2 = a2.dot(tangent);
					const s = rest.dot(tangent);
					c11 += n1 * n1 + blend * s1 * s1;
					c12 += n1 * n2 + blend * s1 * s2;
					c22 += n2 * n2 + blend * s2 * s2;
					x1 += n1 * n + blend * s1 * s;
					x2 += n2 * n + blend * s2 * s;
				}
				const det = c11 * c22 - c12 * c12;
				let alpha = det ? (x1 * c22 - x2 * c12) / det : 0;
				let beta = det ? (c11 * x2 - c12 * x1) / det : 0;
				if (!(alpha > 1e-12 && beta > 1e-12 && alpha < 2 * total && beta < 2 * total)) alpha = beta = length / 3;
				handle1 = tangent0.multiply(alpha);
				handle2 = tangent3.multiply(-beta);
				c = [
					p0.x,
					p0.y,
					p0.x + handle1.x,
					p0.y + handle1.y,
					p3.x + handle2.x,
					p3.y + handle2.y,
					p3.x,
					p3.y
				];
				error = 0;
				for (let i = 2; i < sideSamples; i += 2) {
					const { point } = samples[i];
					const time = refineNearestCurveTime(c, point, times[i]);
					error = Math.max(error, point.getDistance(getCurvePoint(c, time)));
					times[i] = time;
				}
				if (error <= tolerance) break;
			}
			for (let i = 1; i < sideSamples; i++) {
				const { point } = samples[i];
				if (i % 2) {
					const time = refineNearestCurveTime(c, point, (times[i - 1] + times[i + 1]) / 2);
					error = Math.max(error, point.getDistance(getCurvePoint(c, time)));
					times[i] = time;
				}
				if (times[i] < times[i - 1]) error = Math.max(error, point.getDistance(samples[i - 1].point));
			}
			for (let i = 1; i <= sideSamples; i++) {
				const tangent1 = tangents[i - 1];
				const tangent2 = tangents[i];
				if (tangent1 && tangent2 && abs$6(tangent1.dot(tangent2)) < cos30) error = Math.max(error, samples[i].point.getDistance(samples[i - 1].point));
			}
			if (gap > Math.max(total / 2, tolerance)) {
				const from = samples[index - 1].point;
				const to = samples[index].point;
				const point = getCurvePoint(c, (times[index - 1] + times[index]) / 2);
				error = Math.max(error, Line.getDistance(from.x, from.y, to.x, to.y, point.x, point.y));
			}
			if (error > tolerance && depth < maxSideDepth) {
				const t = (t0 + t1) / 2;
				const middle = sideSamples / 2;
				fit(t0, t, getSamples(t0, t, samples.slice(0, 9)), depth + 1);
				fit(t, t1, getSamples(t, t1, samples.slice(middle)), depth + 1);
			} else {
				const chord = p3.subtract(p0);
				const isLine = error > tolerance || !chord.isZero() && handle1.isCollinear(chord) && handle2.isCollinear(chord);
				const zero = new Point();
				addCurve(side, isLine ? zero : handle1, p3, isLine ? zero : handle2);
			}
		}
		fit(t0, t1, first, 0);
		return side;
	}
	function getEvolute(v, inner, tolerance) {
		const c = regularizeCusp(v, tolerance * handleRatio);
		const times = getCurvatureExtrema(c).concat(1);
		let t0 = 0;
		let e0 = evaluate(0);
		const side = createSide(e0.point);
		function evaluate(t) {
			const e = getEvoluteAt(c, t);
			const { radius = NaN } = e;
			const distance = inner > 0 ? -radius : radius;
			const isBeyond = !(distance >= 0 && distance < abs$6(inner) + tolerance);
			return isBeyond || distance >= abs$6(inner) - tolerance ? {
				point: getCurvePoint(c, t).add(getCurveNormal(c, t).multiply(inner)),
				derivative: isBeyond ? getWeightedCurveTangent(c, t).multiply(1 + inner * getCurvature(c, t)) : e.derivative
			} : e;
		}
		function fit(t0, e0, t1, e1, depth) {
			const tm = (t0 + t1) / 2;
			const em = evaluate(tm);
			const h0 = e0.derivative.multiply((t1 - t0) / 3);
			const h1 = e1.derivative.multiply((t0 - t1) / 3);
			const mid = e0.point.add(e1.point).multiply(.5).add(h0.add(h1).multiply(3 / 8));
			if (depth < maxEvoluteDepth && mid.getDistance(em.point) > tolerance * .1) {
				fit(t0, e0, tm, em, depth + 1);
				fit(tm, em, t1, e1, depth + 1);
			} else addCurve(side, h0, e1.point, h1);
		}
		for (let i = 0, l = times.length; i < l; i++) {
			const e1 = evaluate(times[i]);
			fit(t0, e0, times[i], e1, 0);
			t0 = times[i];
			e0 = e1;
		}
		return side;
	}
	function getOffsetSegments(v, offset, tolerance) {
		if (isStraightCurve(v)) {
			const zero = new Point();
			const side = createSide(new Point(v[0], v[1]).add(getCurveNormal(v, 0).multiply(offset)));
			addCurve(side, zero, new Point(v[6], v[7]).add(getCurveNormal(v, 1).multiply(offset)), zero);
			return side;
		} else return offsetCubic(v, -offset, tolerance);
	}
	function offsetCubic(v, d, tolerance) {
		const c = regularizeCusp(v, tolerance * handleRatio);
		const p0 = new Point(c[0], c[1]);
		const p1 = new Point(c[2], c[3]);
		const p2 = new Point(c[4], c[5]);
		const p3 = new Point(c[6], c[7]);
		const q0 = p1.subtract(p0).multiply(3);
		const q1 = p2.subtract(p1).multiply(3);
		const q2 = p3.subtract(p2).multiply(3);
		const q1xq0 = q1.cross(q0);
		const q2xq0 = q2.cross(q0);
		const q2xq1 = q2.cross(q1);
		const c0 = 2 * d * q1xq0;
		const c1 = 2 * d * (q2xq0 - 2 * q1xq0);
		const c2 = 2 * d * (q2xq1 - q2xq0 + q1xq0);
		const utan0 = getCurveTangent(c, 0);
		const utan1 = getCurveTangent(c, 1);
		const side = createSide(p0.add(getUnitNormal(utan0, d)));
		const weights = [];
		for (let i = 0; i < fitPoints; i++) {
			const t = (i + 1) / 9;
			weights.push(3 * (1 - t) * (1 - t) * t);
		}
		function getUnitNormal(utan, length) {
			return new Point(-utan.y, utan.x).multiply(length);
		}
		function evaluate(t) {
			return getCurvePoint(c, t);
		}
		function derive(t) {
			const u = 1 - t;
			const w0 = u * u;
			const w1 = 2 * t * u;
			const w2 = t * t;
			return new Point(w0 * q0.x + w1 * q1.x + w2 * q2.x, w0 * q0.y + w1 * q1.y + w2 * q2.y);
		}
		function getCusp(t) {
			const ds2 = derive(t).dot(derive(t));
			return ((c2 * t + c1) * t + c0) / (ds2 * Math.sqrt(ds2)) + 1;
		}
		function getEndCusp(tangent, y) {
			const length = Math.max(tangent.length, EPSILON);
			return y / (length * length * length) + 1;
		}
		function getOffsetCurve(part, a, b) {
			const s = (part.t1 - part.t0) / 3;
			const start = evaluate(part.t0).add(getUnitNormal(part.utan0, d));
			const end = evaluate(part.t1).add(getUnitNormal(part.utan1, d));
			const l0 = s * derive(part.t0).length + a * d;
			const l1 = s * derive(part.t1).length - b * d;
			return [
				start,
				l0 * part.cusp0 > 0 ? start.add(part.utan0.multiply(l0)) : start,
				l1 * part.cusp1 > 0 ? end.subtract(part.utan1.multiply(l1)) : end,
				end
			];
		}
		function getError(part, points, ts) {
			let error = 0;
			const normals = [];
			const vectors = [];
			const { x: x0, y: y0 } = points[0];
			const { x: x1, y: y1 } = points[1];
			const { x: x2, y: y2 } = points[2];
			const { x: x3, y: y3 } = points[3];
			const sign = part.cusp0 < 0 ? -1 : 1;
			for (let i = 0; i < fitPoints; i++) {
				const ta = (i + 1) / 9;
				const u = 1 - ta;
				const w0 = u * u * u;
				const w1 = 3 * u * u * ta;
				const w2 = 3 * u * ta * ta;
				const w3 = ta * ta * ta;
				const px = w0 * x0 + w1 * x1 + w2 * x2 + w3 * x3;
				const py = w0 * y0 + w1 * y1 + w2 * y2 + w3 * y3;
				const tx = (x1 - x0) * u * u + (x2 - x1) * 2 * u * ta + (x3 - x2) * ta * ta;
				const ty = (y1 - y0) * u * u + (y2 - y1) * 2 * u * ta + (y3 - y2) * ta * ta;
				let t = ts[i];
				let point = evaluate(t);
				const derivative = derive(t);
				t += (tx * (px - point.x) + ty * (py - point.y)) / (tx * derivative.x + ty * derivative.y);
				t = ts[i] = clamp(t, part.t0, part.t1);
				point = evaluate(t);
				const length = Math.sqrt(tx * tx + ty * ty);
				const nx = -ty / length * sign;
				const ny = tx / length * sign;
				const vx = px - point.x - nx * d;
				const vy = py - point.y - ny * d;
				const squared = vx * vx + vy * vy;
				normals.push(new Point(nx, ny));
				vectors.push(new Point(vx, vy));
				error = Math.max(error, isFinite(squared) ? squared : invalidError);
			}
			return {
				squared: error,
				normals,
				vectors
			};
		}
		function refine(part, a, b, error) {
			const blend = offsetBlend;
			let aa = 0;
			let ab = 0;
			let ac = 0;
			let bb = 0;
			let bc = 0;
			for (let i = 0; i < fitPoints; i++) {
				const n = error.normals[i];
				const vector = error.vectors[i];
				const cn = vector.dot(n);
				const ct = vector.cross(n);
				const an = weights[i] * part.utan0.dot(n);
				const at = weights[i] * part.utan0.cross(n);
				const bn = weights[7 - i] * part.utan1.dot(n);
				const bt = weights[7 - i] * part.utan1.cross(n);
				aa += an * an + blend * at * at;
				ab += an * bn + blend * at * bt;
				ac += an * cn + blend * at * ct;
				bb += bn * bn + blend * bt * bt;
				bc += bn * cn + blend * bt * ct;
			}
			const idet = 1 / (d * (aa * bb - ab * ab));
			return [a - idet * (ac * bb - ab * bc), b - idet * (aa * bc - ac * ab)];
		}
		function getTimeWithTangent(utan0, t0, t1, tangent, force) {
			const z0 = tangent.cross(q0);
			const z1 = tangent.cross(q1);
			const z2 = tangent.cross(q2);
			const roots = [];
			const found = solveQuadratic(z2 - 2 * z1 + z0, 2 * (z1 - z0), z0, roots, t0, t1);
			let t = roots[0];
			if (found !== 1) {
				if (!force) return null;
				t = derive(t0).length > derive(t1).length ? t1 : t0;
			}
			const q = derive(t);
			return {
				t,
				utan: found === 1 && q.dot(q) >= 1e-12 ? q.normalize() : tangent.dot(tangent) >= 1e-12 ? tangent.normalize() : getUnitNormal(utan0, 1)
			};
		}
		function getSubdivision(part) {
			const t = (part.t0 + part.t1) / 2;
			const q = derive(t);
			const x0 = abs$6(part.utan0.cross(q));
			const x1 = abs$6(part.utan1.cross(q));
			if (x0 > minBalance * x1 && x1 > minBalance * x0) return {
				t,
				utan: q.normalize()
			};
			const chord = evaluate(part.t1).subtract(evaluate(part.t0));
			if (chord.cross(part.utan0) * chord.cross(part.utan1) < 0) {
				const split = getTimeWithTangent(part.utan0, part.t0, part.t1, part.utan0.add(part.utan1), false);
				if (split) return split;
			}
			const tangents = [part.utan0];
			const ts = [part.t0];
			const inflections = getInflections(c);
			for (let i = 0; i < inflections.length; i++) {
				const ti = inflections[i];
				if (ti > part.t0 && ti < part.t1) {
					tangents.push(derive(ti));
					ts.push(ti);
				}
			}
			tangents.push(part.utan1);
			ts.push(part.t1);
			const angles = [];
			let sum = 0;
			for (let i = 0; i < tangents.length - 1; i++) {
				const angle = Math.atan2(tangents[i].cross(tangents[i + 1]), tangents[i].dot(tangents[i + 1]));
				sum += abs$6(angle);
				angles.push(angle);
			}
			let target = sum / 2;
			let j = 0;
			while (abs$6(angles[j]) < target) {
				target -= abs$6(angles[j]);
				j++;
			}
			const base = tangents[j];
			const turn = angles[j] < 0 ? -target : target;
			const tangent = base.rotate(turn * 180 / Math.PI);
			return getTimeWithTangent(j ? base.normalize() : part.utan0, ts[j], ts[j + 1], tangent, true);
		}
		function subdivide(part, t, utan, cuspMinus, cuspPlus) {
			offsetPart({
				t0: part.t0,
				t1: t,
				utan0: part.utan0,
				utan1: utan,
				cusp0: part.cusp0,
				cusp1: cuspMinus,
				depth: part.depth + 1
			});
			offsetPart({
				t0: t,
				t1: part.t1,
				utan0: utan,
				utan1: part.utan1,
				cusp0: cuspPlus,
				cusp1: part.cusp1,
				depth: part.depth + 1
			});
		}
		function offsetPart(part) {
			if (part.cusp0 * part.cusp1 < 0) {
				const t = findSignChange(getCusp, part.t0, part.t1, part.cusp0, part.cusp1, EPSILON);
				subdivide(part, t, derive(t).normalize(), part.cusp0 < 0 ? -EPSILON : EPSILON, part.cusp1 < 0 ? -EPSILON : EPSILON);
				return;
			}
			const angle = Math.atan2(part.utan1.cross(part.utan0), part.utan1.dot(part.utan0));
			let a = 2 / 3 / (1 + Math.cos(angle / 2)) * 2 * Math.sin(angle / 2);
			let b = -a;
			const dt = (part.t1 - part.t0) / 9;
			const ts = [];
			for (let i = 0; i < fitPoints; i++) ts.push(part.t0 + (i + 1) * dt);
			let points = getOffsetCurve(part, a, b);
			let error = getError(part, points, ts);
			const tolerance2 = tolerance * tolerance;
			for (let i = 0; i < maxRefinements && error.squared > tolerance2; i++) {
				const refined = refine(part, a, b, error);
				const points2 = getOffsetCurve(part, refined[0], refined[1]);
				const error2 = getError(part, points2, ts);
				if (error2.squared >= error.squared) break;
				a = refined[0];
				b = refined[1];
				points = points2;
				error = error2;
			}
			const isShort = points[1].getDistance(points[0]) < tolerance && points[2].getDistance(points[0]) < tolerance && points[3].getDistance(points[0]) < tolerance;
			if (part.depth < maxOffsetDepth && error.squared > tolerance2 && !isShort) {
				const split = getSubdivision(part);
				const cusp = getCusp(split.t);
				subdivide(part, split.t, split.utan, cusp, cusp);
			} else addCurve(side, points[1].subtract(points[0]), points[3], points[2].subtract(points[3]));
		}
		offsetPart({
			t0: 0,
			t1: 1,
			utan0,
			utan1,
			cusp0: getEndCusp(q0, c0),
			cusp1: getEndCusp(q2, c0 + c1 + c2),
			depth: 0
		});
		return side;
	}
	function getInflections(v) {
		const p0 = new Point(v[0], v[1]);
		const p1 = new Point(v[2], v[3]);
		const p2 = new Point(v[4], v[5]);
		const p3 = new Point(v[6], v[7]);
		const a = p1.subtract(p0);
		const b = p2.subtract(p1).subtract(a);
		const c = p3.subtract(p0).subtract(p2.subtract(p1).multiply(3));
		const roots = [];
		const count = solveQuadratic(b.cross(c), a.cross(c), a.cross(b), roots, 0, 1);
		return count > 0 ? roots.slice(0, count) : [];
	}
	function regularize(v, dimension) {
		const p0 = new Point(v[0], v[1]);
		let p1 = new Point(v[2], v[3]);
		let p2 = new Point(v[4], v[5]);
		const p3 = new Point(v[6], v[7]);
		const handle1 = p1.subtract(p0);
		const handle2 = p2.subtract(p3);
		if (handle1.length < dimension) {
			if (p0.getDistance(p2) >= dimension) p1 = p0.add(p2.subtract(p0).normalize(dimension));
			else {
				p1 = p0.add(p3.subtract(p0).divide(3));
				p2 = p3.add(p0.subtract(p3).divide(3));
			}
		}
		if (handle2.length < dimension) {
			if (p3.getDistance(p1) >= dimension) p2 = p3.add(p1.subtract(p3).normalize(dimension));
			else {
				p1 = p0.add(p3.subtract(p0).divide(3));
				p2 = p3.add(p0.subtract(p3).divide(3));
			}
		}
		return [
			p0.x,
			p0.y,
			p1.x,
			p1.y,
			p2.x,
			p2.y,
			p3.x,
			p3.y
		];
	}
	function regularizeCusp(v, dimension) {
		const p0 = new Point(v[0], v[1]);
		let p1 = new Point(v[2], v[3]);
		let p2 = new Point(v[4], v[5]);
		const p3 = new Point(v[6], v[7]);
		const d01 = p1.subtract(p0);
		const d02 = p2.subtract(p0);
		const d03 = p3.subtract(p0);
		const d12 = p2.subtract(p1);
		const d23 = p3.subtract(p2);
		const det012 = d01.cross(d02);
		const det123 = d12.cross(d23);
		const det013 = d01.cross(d03);
		const det023 = d02.cross(d03);
		if (det012 * det123 > 0 && det012 * det013 < 0 && det012 * det023 < 0) {
			const q0 = d01.multiply(3);
			const q1 = d12.multiply(3);
			const q2 = d23.multiply(3);
			const t = getNearestCurveTime([
				q0.x,
				q0.y,
				q0.x + (q1.x - q0.x) * 2 / 3,
				q0.y + (q1.y - q0.y) * 2 / 3,
				q2.x + (q1.x - q2.x) * 2 / 3,
				q2.y + (q1.y - q2.y) * 2 / 3,
				q2.x,
				q2.y
			], new Point(0, 0));
			const u = 1 - t;
			const q = q0.multiply(u * u).add(q1.multiply(2 * t * u)).add(q2.multiply(t * t));
			const dq = q1.subtract(q0).multiply(2 * u).add(q2.subtract(q1).multiply(2 * t));
			const cross = q.cross(dq);
			const distance2 = q.dot(q);
			if (distance2 * distance2 * distance2 <= cross * dimension * cross * dimension) {
				const a = 3 * det012 + det023 - 2 * det013;
				const b = -3 * det012 + det013;
				const discriminant = b * b - 4 * a * det012;
				const l01 = d01.length;
				const l23 = d23.length;
				if (discriminant > 0) {
					if (l01 > 2 * dimension) p1 = p1.subtract(d01.multiply(dimension / l01));
					if (l23 > 2 * dimension) p2 = p2.add(d23.multiply(dimension / l23));
				} else {
					p1 = p1.add(d01.multiply(dimension / l01));
					p2 = p2.subtract(d23.multiply(dimension / l23));
				}
			}
		}
		return [
			p0.x,
			p0.y,
			p1.x,
			p1.y,
			p2.x,
			p2.y,
			p3.x,
			p3.y
		];
	}
	function hasDirection({ derivative }) {
		return derivative.length > GEOMETRIC_EPSILON;
	}
	function isThin({ paths }, tolerance) {
		const half = tolerance / 2;
		const curves = paths.flatMap(getPathCurves);
		let area = 0;
		let length = 0;
		for (const v of curves) {
			area += getCurveArea(v);
			length += getCurveLength(v);
		}
		return abs$6(area) <= half * length && !curves.some((v) => {
			const inside = getCurvePoint(v, .5).subtract(getCurveNormal(v, .5).multiply(half));
			let winding = 0;
			let distance = Infinity;
			for (const other of curves) {
				winding += getCurveRayWinding(other, inside);
				distance = Math.min(distance, inside.getDistance(getCurvePoint(other, getNearestCurveTime(other, inside))));
			}
			return winding && distance > half * thickRatio;
		});
	}

//#endregion
//#region src/offset/pen.ts
	const full = 2 * Math.PI;
	const rootIterations = 32;
	function getStripWidth({ from, to }) {
		return wrapAngle(to.phi - from.phi) || full;
	}
	function wrapAngle(angle) {
		return (angle % full + full) % full;
	}
	const penAngleCount = 8;
	const penAngles = [];
	for (let i = 0; i < penAngleCount; i++) {
		const phi = i * full / penAngleCount;
		penAngles.push({
			cos: Math.cos(phi),
			sin: Math.sin(phi),
			cos2: Math.cos(2 * phi),
			sin2: Math.sin(2 * phi)
		});
	}
	function createPen({ width, aspect, angle }, radius) {
		const toRadians = Math.PI / 180;
		const a = radius * width[0];
		return {
			a,
			b: a * aspect[0],
			angle: angle[0] * toRadians,
			da: radius * width[1],
			db: radius * (width[1] * aspect[0] + width[0] * aspect[1]),
			dda: radius * width[2],
			ddb: radius * (width[2] * aspect[0] + 2 * width[1] * aspect[1] + width[0] * aspect[2]),
			dAngle: angle[1] * toRadians,
			ddAngle: angle[2] * toRadians
		};
	}
	function getAxes(pen) {
		const cos = Math.cos(pen.angle);
		const sin = Math.sin(pen.angle);
		return [new Point(cos, sin), new Point(-sin, cos)];
	}
	function getContacts(v, t, pen) {
		const { a, b, da, db, dAngle } = pen;
		const contacts = {
			sides: null,
			strips: []
		};
		if (a > 0) {
			const point = getCurvePoint(v, t);
			const tangent = getCurveTangent(v, t);
			const normal = new Point(-tangent.y, tangent.x);
			const curvature = getCurvature(v, t);
			const axes = getAxes(pen);
			const t1 = tangent.dot(axes[0]);
			const t2 = tangent.dot(axes[1]);
			const dt1 = (dAngle - curvature) * t2;
			const dt2 = (curvature - dAngle) * t1;
			const k1 = t1 * b;
			const k2 = t2 * a;
			const k3 = (da * b - a * db) / 2;
			const k4 = dAngle * (a * a - b * b) / 2;
			const k5 = (da * b + a * db) / 2;
			const getValue = (cos, sin, cos2, sin2) => k1 * cos + k2 * sin + k3 * cos2 + k4 * sin2 + k5;
			const f = (phi) => {
				const c = Math.cos(phi);
				const s = Math.sin(phi);
				return getValue(c, s, c * c - s * s, 2 * s * c);
			};
			const df = (phi) => {
				const c = Math.cos(phi);
				const s = Math.sin(phi);
				return k2 * c - k1 * s + 2 * (k4 * (c * c - s * s) - k3 * 2 * s * c);
			};
			const roots = [];
			const addRoot = (phi) => {
				const c = Math.cos(phi);
				const s = Math.sin(phi);
				const dfs = (dt1 * b + t1 * db) * c + (dt2 * a + t2 * da) * s + da * db + pen.dda * b * c * c + a * pen.ddb * s * s + (pen.ddAngle * (a * a - b * b) + 2 * dAngle * (a * da - b * db)) * s * c;
				const dfphi = df(phi);
				const dphi = dfphi ? -dfs / dfphi : 0;
				const side = {
					phi,
					point: point.add(axes[0].multiply(a * c)).add(axes[1].multiply(b * s)),
					derivative: axes[0].multiply(t1 + da * c - (a * dphi + dAngle * b) * s).add(axes[1].multiply(t2 + db * s + (b * dphi + dAngle * a) * c))
				};
				side.distance = side.point.subtract(point).dot(normal);
				roots.push(side);
			};
			if (isZero(k3) && isZero(k4)) {
				const cos = -k5 / Math.hypot(k1, k2);
				if (Math.abs(cos) < 1) {
					const peak = Math.atan2(k2, k1);
					const angle = Math.acos(cos);
					addRoot(peak - angle);
					addRoot(peak + angle);
				}
			} else {
				let pole = penAngles[0];
				let value = 0;
				for (const angle of penAngles) {
					const v = getValue(angle.cos, angle.sin, angle.cos2, angle.sin2);
					if (Math.abs(v) > Math.abs(value)) {
						pole = angle;
						value = v;
					}
				}
				const k1r = -k1 * pole.cos - k2 * pole.sin;
				const k2r = k1 * pole.sin - k2 * pole.cos;
				const k3r = k3 * pole.cos2 + k4 * pole.sin2;
				const k4r = -k3 * pole.sin2 + k4 * pole.cos2;
				const phis = [];
				const start = Math.atan2(-pole.sin, -pole.cos);
				for (let i = 0, l = solveQuartic(k5 + k3r - k1r, 2 * k2r - 4 * k4r, 2 * k5 - 6 * k3r, 2 * k2r + 4 * k4r, k1r + k3r + k5, phis); i < l; i++) phis[i] = start + 2 * Math.atan(phis[i]);
				phis.sort((phi1, phi2) => phi1 - phi2);
				const middles = [];
				const values = [];
				for (let i = 0, l = phis.length; i < l; i++) {
					const phi = (phis[i] + (i < l - 1 ? phis[i + 1] : phis[0] + 2 * Math.PI)) / 2;
					middles.push(phi);
					values.push(f(phi));
				}
				for (let i = 0, l = phis.length; i < l; i++) {
					const j = i ? i - 1 : l - 1;
					const phi0 = i ? middles[j] : middles[j] - 2 * Math.PI;
					const f0 = values[j];
					if (f0 * values[i] < 0) {
						const sign = f0 < 0 ? 1 : -1;
						addRoot(findRoot$1((phi) => sign * f(phi), (phi) => sign * df(phi), phis[i], phi0, middles[i], rootIterations, EPSILON));
					}
				}
			}
			const count = roots.length;
			for (let i = 0; i < count; i++) {
				const from = roots[i];
				const to = roots[(i + 1) % count];
				const phi = from.phi + getStripWidth({
					from,
					to
				}) / 2;
				if (f(phi) > 0) contacts.strips.push({
					from,
					to,
					distance: axes[0].multiply(a * Math.cos(phi)).add(axes[1].multiply(b * Math.sin(phi))).dot(normal)
				});
			}
			contacts.strips.sort((a, b) => b.distance - a.distance);
			if (count > 1) {
				roots.sort((a, b) => b.distance - a.distance);
				contacts.sides = [roots[0], roots[count - 1]];
			}
		}
		return contacts;
	}
	function getPenSegments(point, pen, strips) {
		if (pen.a > 0 && pen.b > 0) {
			const angles = [];
			for (const { from, to } of strips ?? []) for (const phi of [from.phi, to.phi]) angles.push(wrapAngle(phi));
			angles.sort((a, b) => a - b);
			if (!angles.length) angles.push(0);
			angles.push(angles[0] + full);
			const segments = getPenArc(point, pen, angles);
			const last = segments.pop();
			if (new Point(segments[0][0]).isClose(last[0], 1e-7)) segments[0][1] = last[1];
			else segments.push(last);
			return segments;
		} else return [];
	}
	function getPenArc(point, pen, angles) {
		function getPoint(phi) {
			return new Point(Math.cos(phi), Math.sin(phi));
		}
		const start = getPoint(angles[0]);
		const segments = [[
			[start.x, start.y],
			[0, 0],
			[0, 0]
		]];
		for (let i = 1, l = angles.length; i < l; i++) {
			const phi0 = angles[i - 1];
			const sweep = angles[i] - phi0;
			const count = Math.ceil(Math.abs(sweep) / (Math.PI / 2) - GEOMETRIC_EPSILON);
			const step = sweep / count;
			if (Math.abs(sweep) > 1e-7) for (let j = 1; j <= count; j++) {
				const last = segments.at(-1);
				const [first, ...arc] = createArcThrough(new Point(last[0]), getPoint(phi0 + (j - .5) * step), getPoint(phi0 + j * step));
				last[2] = first[2];
				segments.push(...arc);
			}
		}
		const matrix = createMatrix();
		translateMatrix(matrix, point.x, point.y);
		rotateMatrix(matrix, pen.angle * 180 / Math.PI);
		scaleMatrix(matrix, pen.a, pen.b);
		return segments.map(([point, handleIn, handleOut]) => {
			const center = new Point(point);
			const { x, y } = transformPoint(matrix, center);
			const transform = (handle) => {
				if (handle[0] || handle[1]) {
					const to = transformPoint(matrix, center.add(handle));
					return [to.x - x, to.y - y];
				} else return handle;
			};
			return [
				[x, y],
				transform(handleIn),
				transform(handleOut)
			];
		});
	}

//#endregion
//#region src/offset/sweep.ts
	var Sweep = class {
		path;
		stroke;
		areas = [];
		#curves = [];
		parts = [];
		length = 0;
		constructor(path, stroke) {
			this.path = path;
			this.stroke = stroke;
		}
		sweep() {
			const { closed } = this.path;
			const { tolerance, cap } = this.stroke;
			const segments = this.readSegments();
			for (const curve of getStrokeCurves({
				segments,
				closed
			})) {
				const length = getCurveLength(curve);
				if (length > 1e-7) {
					const v = regularize(curve, tolerance * handleRatio);
					const points = [new Point(v[0], v[1])];
					for (const t of getCurveReversals(v, tolerance)) points.push(getCurvePoint(v, t));
					points.push(new Point(v[6], v[7]));
					const ends = this.splitCurve(v, points, this.length, length);
					this.#curves.push({
						curve,
						reverses: points.length > 2,
						...ends
					});
					this.parts.push(...ends.parts);
				}
				this.length += length;
			}
			const curves = this.#curves;
			if (!this.length) {
				if (segments.length && !closed && cap !== "butt") this.addDot(new Point(segments[0][0]));
			} else {
				for (const { parts, reverses } of curves) {
					for (const part of parts) this.addPart(part);
					if (reverses) for (let i = 1, l = parts.length; i < l; i++) this.addTurn(parts[i - 1], parts[i]);
				}
				this.addStops();
				for (let i = 1, l = curves.length; i <= l; i++) if (i < l || closed) this.addJoin(curves[i - 1], curves[i % l]);
				if (!closed && curves.length) {
					const first = curves[0];
					const last = curves.at(-1);
					this.addCap(first, false, first.start.negate());
					this.addCap(last, true, last.end);
				}
			}
			return this.areas;
		}
		readSegments() {
			return getPathSegments(this.path);
		}
		addStops() {}
		addArea(segments) {
			this.areas.push(createRegion(segments));
		}
		addPolygon(points) {
			this.addArea(points.map(({ x, y }) => [x, y]));
		}
	};

//#endregion
//#region src/offset/profile.ts
	const { abs: abs$5 } = Math;
	var ProfileSweep = class extends Sweep {
		#pens;
		#spans = [];
		#slivers = [];
		constructor(path, pens, stroke) {
			super(path, stroke);
			const { offsets } = pens;
			this.#pens = pens;
			for (let i = 1, l = offsets.length; i < l; i++) if (offsets[i] > offsets[i - 1]) this.#spans.push({
				start: offsets[i - 1],
				end: offsets[i]
			});
		}
		splitCurve(v, points, offset, length) {
			const parts = [];
			if (points.length > 2) {
				let total = 0;
				for (let i = 1, l = points.length; i < l; i++) total += points[i - 1].getDistance(points[i]);
				for (let i = 1, start = offset, l = points.length; i < l; i++) {
					const p1 = points[i - 1];
					const p2 = points[i];
					const third = p2.subtract(p1).divide(3);
					const distance = p1.getDistance(p2) * length / total;
					parts.push(createPart([
						p1.x,
						p1.y,
						p1.x + third.x,
						p1.y + third.y,
						p2.x - third.x,
						p2.y - third.y,
						p2.x,
						p2.y
					], start, distance));
					start += distance;
				}
			} else parts.push(createPart(regularizeCusp(v, this.stroke.tolerance * handleRatio), offset, length));
			return {
				parts,
				start: getCurveTangent(parts[0].v, 0),
				end: getCurveTangent(parts.at(-1).v, 1)
			};
		}
		addPart(part) {
			const start = part.offset;
			const end = start + part.length;
			for (const span of this.#spans) {
				const from = Math.max(span.start, start);
				const to = Math.min(span.end, end);
				const ta = this.#getTime(part, from);
				const tb = this.#getTime(part, to);
				if (to > from && tb > ta) this.#addPiece(part, span, ta, tb);
			}
			part.slivers = this.#slivers;
		}
		addTurn(part1, part2) {
			const start = part2.offset;
			const span = this.#getSpan(start);
			this.#addPen(new Point(part2.v[0], part2.v[1]), this.#getSpanPen(span, start), this.getContacts(part1, 1, span).strips.concat(this.getContacts(part2, 0, span).strips));
		}
		addDot(center) {
			const pen = this.#getPen(0, true);
			if (this.stroke.cap === "round") this.#addPen(center, pen);
			else {
				const axes = getAxes(pen);
				const x = axes[0].multiply(pen.a);
				const y = axes[1].multiply(pen.b);
				this.addPolygon([
					center.subtract(x).subtract(y),
					center.add(x).subtract(y),
					center.add(x).add(y),
					center.subtract(x).add(y)
				]);
			}
		}
		#getPen(offset, after) {
			return createPen(this.#pens.getValues(offset, after), this.stroke.radius);
		}
		#getSpanPen(span, offset) {
			const { end } = span;
			return offset < end ? this.#getPen(Math.max(offset, span.start), true) : this.#getPen(end, false);
		}
		#getOffset(part, t) {
			return part.offset + part.length * getCurveLength(part.v, 0, t) / part.curveLength;
		}
		#getTime(part, offset) {
			const start = part.offset;
			return offset <= start ? 0 : offset >= start + part.length ? 1 : getCurveTimeAt(part.v, (offset - start) * part.curveLength / part.length);
		}
		#getSpan(offset, after) {
			const spans = this.#spans;
			if (this.path.closed && !after && !offset) offset = this.length;
			for (let i = 0, l = spans.length; i < l; i++) {
				const span = spans[i];
				if (after ? offset < span.end : offset <= span.end) return span;
			}
			return spans.at(-1);
		}
		getContacts(part, t, span) {
			return getContacts(part.v, t, this.#getSpanPen(span, this.#getOffset(part, t)));
		}
		#addPiece(part, span, ta, tb) {
			const { tolerance } = this.stroke;
			const { v } = part;
			const pen1 = this.#getSpanPen(span, this.#getOffset(part, ta));
			const pen2 = this.#getSpanPen(span, this.#getOffset(part, tb));
			const isStraight = isStraightCurve(v) && isConstant(pen1, pen2);
			const turn = abs$5(pen2.angle - pen1.angle) + getTurn(v, ta, tb);
			const count = isStraight ? 1 : Math.max(minSamples, Math.ceil(turn / maxSampleTurn));
			const piece = new Piece(this, part, span, isStraight);
			const samples = [];
			for (let i = 0; i < count; i++) samples.push(ta + (tb - ta) * i / count);
			samples.push(tb);
			if (!isStraight) {
				for (const t of getCurvatureExtrema(v).concat(getInflections(v))) if (t > ta && t < tb) samples.push(t);
			}
			samples.sort((a, b) => a - b);
			const splits = getSplits((t) => piece.getStrips(t), samples);
			for (const [t, , strips] of splits) if (strips) this.#addPen(getCurvePoint(v, t), this.#getSpanPen(span, this.#getOffset(part, t)), strips);
			const moveStart = (side) => {
				const [{ x, y }] = getSliverSide(this.#slivers, new Point(side[0][0]));
				side[0][0] = [x, y];
			};
			for (let i = 1, l = splits.length; i < l; i++) {
				const t0 = splits[i - 1][1];
				const t1 = splits[i][0];
				const strips = t1 - t0 > 1e-7 ? piece.getStrips((t0 + t1) / 2) : [];
				const slivers = [];
				for (let j = 0, m = strips.length; j < m; j++) {
					const motions = getMotions(strips[j]);
					const from = piece.getSide((t) => piece.getEnd(t, j, "from"), t0, t1);
					const to = piece.getSide((t) => piece.getEnd(t, j, "to"), t0, t1);
					const starts = [new Point(from[0][0]), new Point(to[0][0])];
					moveStart(from);
					moveStart(to);
					if (motions[0] * motions[1] < 0 && (isMoving(from, tolerance) || isMoving(to, tolerance))) this.#addFold(piece, j, t0, t1, from, to, starts, slivers);
					else this.#addStrip(from, to, slivers);
				}
				this.#slivers = slivers;
			}
		}
		#addFold(piece, j, t0, t1, from, to, [start1, start2], slivers) {
			const { tolerance } = this.stroke;
			const minMove = tolerance * fitRatio;
			const isMoved = (t) => piece.getEnd(t, j, "from").point.getDistance(start1) > minMove || piece.getEnd(t, j, "to").point.getDistance(start2) > minMove;
			let ts = isMoved(t1) ? t1 : t0;
			while (ts - t0 > 1e-8 && isMoved(ts)) ts = (t0 + ts) / 2;
			const still = fitSide((time) => {
				const t = Math.max(time, ts);
				const strip = piece.getStrips(t)[j];
				return strip ? getStillPoint(strip, time >= ts) : piece.getCenter(t);
			}, t0, t1, tolerance);
			const distance = start1.getDistance(start2);
			const { x, y } = new Point(from[0][0]).add(new Point(to[0][0]).subtract(from[0][0]).multiply(distance ? start1.getDistance(new Point(still[0][0])) / distance : 0));
			still[0][0] = [x, y];
			const strip1 = createStrip(from, still);
			const strip2 = createStrip(to, still);
			if (isThin(strip1, tolerance) === isThin(strip2, tolerance)) this.areas.push(strip1, strip2);
			else this.#addStrip(from, to, slivers);
		}
		addStops() {
			const { length, parts } = this;
			const { closed } = this.path;
			const { offsets } = this.#pens;
			for (let i = 0, l = offsets.length; i < l; i++) {
				const offset = offsets[i];
				if (!isStep(offsets, offset) && (closed ? offset < length : offset > 0 && offset < length)) {
					const pen = this.#getPen(offset, true);
					const before = this.#getPen(offset, false);
					const size = Math.max(pen.a, pen.b);
					if (size * (Math.abs(pen.da - before.da) + Math.abs(pen.db - before.db) + size * Math.abs(pen.dAngle - before.dAngle)) > 1e-7) {
						let j = 0;
						while (parts[j].offset + parts[j].length <= offset) j++;
						const part = parts[j];
						const t = this.#getTime(part, offset);
						const previous = t ? part : parts[j - 1] ?? parts.at(-1);
						this.#addPen(getCurvePoint(part.v, t), pen, this.getContacts(previous, t || 1, this.#getSpan(offset, false)).strips.concat(this.getContacts(part, t, this.#getSpan(offset, true)).strips));
					}
				}
			}
		}
		addJoin(curve1, curve2) {
			const { radius, tolerance, join, miterLimit } = this.stroke;
			const point = new Point(curve2.curve[0], curve2.curve[1]);
			const part1 = curve1.parts.at(-1);
			const part2 = curve2.parts[0];
			const { offset } = part2;
			const tangent1 = curve1.end;
			const tangent2 = curve2.start;
			const cross = tangent1.cross(tangent2);
			const span1 = this.#getSpan(offset, false);
			const span = this.#getSpan(offset, true);
			const pen = this.#getSpanPen(span, offset);
			const contacts1 = this.getContacts(part1, 1, span1);
			const contacts2 = this.getContacts(part2, 0, span);
			const strips1 = contacts1.strips;
			const strips2 = contacts2.strips;
			if (!isZero(cross) || tangent1.dot(tangent2) < 0) {
				const k = cross > 0 ? 1 : 0;
				const sides1 = contacts1.sides;
				const sides2 = contacts2.sides;
				const pen1 = this.#getSpanPen(span1, part1.offset + part1.length);
				const hasArc = join === "round" && isConstant(pen1, pen);
				if (sides1 && sides2 && (hasArc || join !== "round")) {
					const widening = tolerance / radius;
					const widen = (side, pen, ahead) => {
						const axes = getAxes(pen);
						const along = axes[0].multiply(-pen.a * Math.sin(side.phi)).add(axes[1].multiply(pen.b * Math.cos(side.phi))).dot(ahead);
						return side.phi + (along > 0 ? widening : -widening);
					};
					const getPoint = (side, pen, phi) => {
						const axes = getAxes(pen);
						return side.point.add(axes[0].multiply(pen.a * (Math.cos(phi) - Math.cos(side.phi)))).add(axes[1].multiply(pen.b * (Math.sin(phi) - Math.sin(side.phi))));
					};
					const side1 = sides1[k].point;
					const side2 = sides2[k].point;
					const phi1 = widen(sides1[k], pen1, tangent1.negate());
					const phi2 = widen(sides2[k], pen, tangent2);
					const slivers = part1.slivers ?? [];
					const inner1 = getSliverSide(slivers, sides1[1 - k].point)[0];
					const inner2 = sides2[1 - k].point;
					const ends1 = getSliverSide(slivers, side1);
					if (hasArc) {
						const direction = phi1 > sides1[k].phi ? -1 : 1;
						const turn = getArcAngle(sides1[k].phi, sides2[k].phi, direction);
						const end = sides1[k].phi + direction * turn;
						const arc = getPenArc(point, pen, [
							phi1,
							sides1[k].phi,
							end,
							end + direction * widening
						]);
						this.addArea([
							[inner1.x, inner1.y],
							...ends1.slice(0, -1).map(({ x, y }) => [x, y]),
							...arc,
							[inner2.x, inner2.y]
						]);
					} else {
						const points = [
							inner1,
							getPoint(sides1[k], pen1, phi1),
							...ends1
						];
						if (join === "miter") {
							const direction1 = sides1[k].derivative.normalize();
							const direction2 = sides2[k].derivative.normalize();
							const miter = Line.intersect(side1.x, side1.y, direction1.x, direction1.y, side2.x, side2.y, direction2.x, direction2.y, true, true, true);
							if (miter && miter.getDistance(point) <= miterLimit * pen.a) points.push(miter);
						}
						this.addPolygon(points.concat(side2, getPoint(sides2[k], pen, phi2), inner2));
					}
				} else if (join === "round") this.#addPen(point, pen, strips1.concat(strips2));
			} else if (!isMeeting(strips1, strips2) && !isStep(this.#pens.offsets, offset)) this.#addPen(point, pen, strips1.concat(strips2));
		}
		addCap(curve, atEnd, tangent) {
			const { cap } = this.stroke;
			const { parts } = curve;
			const part = atEnd ? parts.at(-1) : parts[0];
			const t = atEnd ? 1 : 0;
			const offset = part.offset + (t ? part.length : 0);
			const span = this.#getSpan(offset, !t);
			const pen = this.#getSpanPen(span, offset);
			if (cap === "round") this.#addPen(getCurvePoint(part.v, t), pen, this.getContacts(part, t, span).strips);
			else if (cap === "square") {
				const { sides } = this.getContacts(part, t, span);
				const slivers = atEnd ? part.slivers ?? [] : [];
				if (sides) {
					const axes = getAxes(pen);
					const reach = new Point(pen.a * tangent.dot(axes[0]), pen.b * tangent.dot(axes[1])).length;
					const ahead = tangent.multiply(reach);
					const side0 = sides[0].point;
					const side1 = sides[1].point;
					this.addPolygon([
						getSliverSide(slivers, side0)[0],
						side0.add(ahead),
						side1.add(ahead),
						getSliverSide(slivers, side1)[0]
					]);
				}
			} else if (atEnd) this.areas.push(...(part.slivers ?? []).map(({ strip }) => strip));
		}
		#addPen(point, pen, strips) {
			const segments = getPenSegments(point, pen, strips);
			if (segments.length) this.addArea(segments);
		}
		#addStrip(side1, side2, slivers) {
			const { tolerance } = this.stroke;
			const strip = createStrip(side1, side2);
			const sides = [side1, side2].map((side) => [new Point(side.at(-1)[0]), new Point(side[0][0])]);
			if (isThin(strip, tolerance) && sides.every(([end, start]) => end.isClose(start, 2 * tolerance))) slivers.push({
				strip,
				sides
			});
			else this.areas.push(strip);
		}
	};
	var Piece = class {
		#sweep;
		#part;
		#span;
		#isStraight;
		#cache = /* @__PURE__ */ new Map();
		constructor(sweep, part, span, isStraight) {
			this.#sweep = sweep;
			this.#part = part;
			this.#span = span;
			this.#isStraight = isStraight;
		}
		getStrips(t) {
			let strips = this.#cache.get(t);
			if (!strips) {
				strips = this.#sweep.getContacts(this.#part, t, this.#span).strips;
				this.#cache.set(t, strips);
			}
			return strips;
		}
		getCenter(t) {
			return {
				point: getCurvePoint(this.#part.v, t),
				derivative: new Point()
			};
		}
		getEnd(t, j, end) {
			return this.getStrips(t)[j]?.[end] ?? this.getCenter(t);
		}
		getSide(evaluate, t0, t1) {
			if (this.#isStraight) {
				const zero = new Point();
				const side = createSide(evaluate(t0).point);
				addCurve(side, zero, evaluate(t1).point, zero);
				return side;
			} else return fitSide(evaluate, t0, t1, this.#sweep.stroke.tolerance);
		}
	};
	function getSliverSide(slivers, point) {
		for (const { sides } of slivers) for (const [end, start] of sides) if (end.isClose(point, 1e-7)) return [start, point];
		return [point];
	}
	function getSplits(getStrips, samples) {
		const ta = samples[0];
		const tb = samples.at(-1);
		const splits = [[ta, ta], [tb, tb]];
		let t0 = ta;
		let s0 = getStrips(ta);
		for (let i = 1; i < samples.length; i++) {
			const t1 = samples[i];
			const s1 = getStrips(t1);
			if (isSame(s1, s0) && !isClose(s1, s0) && t1 - t0 > 1e-8) {
				samples.splice(i--, 0, (t0 + t1) / 2);
				continue;
			}
			while (!isSame(s1, s0)) {
				let t = t0;
				let u = t1;
				let last = s0;
				for (let j = 0; j < maxHalvings; j++) {
					const middle = (t + u) / 2;
					const strips = getStrips(middle);
					if (isSame(strips, s0) && isClose(strips, last)) {
						t = middle;
						last = strips;
					} else u = middle;
				}
				const next = getStrips(u);
				if (!isSame(next, last) || !isClose(next, last)) splits.push([
					t,
					u,
					last.concat(next)
				]);
				t0 = u;
				s0 = next;
			}
			for (let j = 0, l = s0.length; j < l; j++) {
				const m0 = getMotions(s0[j]);
				const m1 = getMotions(s1[j]);
				const getMotion = (t, k) => {
					const strip = getStrips(t)[j];
					return strip ? getMotions(strip)[k] : 0;
				};
				const addChange = (k, from, to, motion1, motion2) => {
					const t = findSignChange((t) => getMotion(t, k), from, to, motion1, motion2, CURVETIME_EPSILON);
					splits.push([t, t]);
					return t;
				};
				for (let k = 0; k < 2; k++) if (m0[k] * m1[k] < 0) {
					const t = addChange(k, t0, t1, m0[k], m1[k]);
					const other = 1 - k;
					const m = getMotion(t, other);
					if (m0[other] * m1[other] > 0 && m0[other] * m < 0) {
						addChange(other, t0, t, m0[other], m);
						addChange(other, t, t1, m, m1[other]);
					}
				}
			}
			t0 = t1;
			s0 = s1;
		}
		return splits.sort((a, b) => a[0] - b[0]);
	}
	function createStrip(side1, side2) {
		const region = createRegion(joinSides(side1, side2));
		if (isLine(side1) && isLine(side2)) {
			const [from1, to1] = side1.map(([point]) => new Point(point));
			const [from2, to2] = side2.map(([point]) => new Point(point));
			const isCrossing = (p1, p2, p3, p4) => !!Line.intersect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y, p3.x, p3.y, p4.x - p3.x, p4.y - p3.y, true);
			if (!isCrossing(from1, to1, from2, to2) && !isCrossing(from1, from2, to1, to2)) return getPathArea(region.paths[0]) < 0 ? createRegion(joinSides(side2, side1)) : region;
		}
		return uniteRegions([region]);
	}
	function isLine(side) {
		return side.length === 2 && side.every(([, handleIn, handleOut]) => !handleIn[0] && !handleIn[1] && !handleOut[0] && !handleOut[1]);
	}
	function createPart(v, offset, length) {
		return {
			v,
			offset,
			length,
			curveLength: getCurveLength(v)
		};
	}
	function isStep(offsets, offset) {
		return offsets.indexOf(offset) !== offsets.lastIndexOf(offset);
	}
	function isMeeting(strips1, strips2) {
		return strips1.length === strips2.length && strips1.every(({ from, to }, i) => from.point.isClose(strips2[i].from.point, 1e-7) && to.point.isClose(strips2[i].to.point, 1e-7));
	}
	function isConstant(pen1, pen2) {
		const isSteady = (pen) => !pen.da && !pen.db && !pen.dAngle && !pen.dda && !pen.ddb && !pen.ddAngle;
		return pen1.a === pen2.a && pen1.b === pen2.b && pen1.angle === pen2.angle && isSteady(pen1) && isSteady(pen2);
	}
	function getMotions(strip) {
		const vector = strip.to.point.subtract(strip.from.point);
		const normal = new Point(-vector.y, vector.x);
		return [strip.from.derivative.dot(normal), strip.to.derivative.dot(normal)];
	}
	function isMoving(side, tolerance) {
		const point = new Point(side[0][0]);
		return side.some(([other, handleIn, handleOut]) => point.getDistance(other) > tolerance || point.getDistance(new Point(other).add(handleIn)) > tolerance || point.getDistance(new Point(other).add(handleOut)) > tolerance);
	}
	function isSame(strips, before) {
		if (strips.length !== before.length) return false;
		for (let i = 0, l = strips.length; i < l; i++) {
			const { phi } = strips[i].from;
			for (let j = 0; j < l; j++) if (j !== i && getAngle(phi, before[j].from.phi) < getAngle(phi, before[i].from.phi)) return false;
		}
		return true;
	}
	function getAngle(phi1, phi2) {
		const angle = Math.abs(phi1 - phi2) % (2 * Math.PI);
		return Math.min(angle, 2 * Math.PI - angle);
	}
	const maxStripMove = .35;
	const minSamples = 16;
	const maxSampleTurn = Math.PI / 18;
	const maxHalvings = 40;
	function isClose(strips, before) {
		return strips.every((strip, i) => {
			const other = before[i];
			const limit = Math.min(maxStripMove, Math.max(getStripWidth(strip), getStripWidth(other)) / 2);
			return getAngle(strip.from.phi, other.from.phi) < limit && getAngle(strip.to.phi, other.to.phi) < limit;
		});
	}
	function getStillPoint(strip, hasStarted) {
		const motions = getMotions(strip);
		const { point } = strip.from;
		const vector = strip.to.point.subtract(point);
		const factor = clamp(motions[0] / (motions[0] - motions[1]), 0, 1);
		return {
			point: point.add(vector.multiply(factor)),
			derivative: hasStarted && factor > 0 && factor < 1 ? vector : new Point()
		};
	}
	function getArcAngle(phi1, phi2, direction) {
		return wrapAngle(direction * (phi2 - phi1) + Math.PI / 2) - Math.PI / 2;
	}

//#endregion
//#region src/offset/round.ts
	const { abs: abs$4 } = Math;
	var RoundSweep = class extends Sweep {
		readSegments() {
			const { radius, tolerance } = this.stroke;
			return super.readSegments().map((segment) => {
				const handleIn = new Point(segment[1]);
				const handleOut = new Point(segment[2]);
				if (!handleIn.isZero() && !handleOut.isZero()) {
					const angle = abs$4(handleOut.getDirectedAngle(handleIn.negate())) * Math.PI / 180;
					const lengthIn = handleIn.length;
					const lengthOut = handleOut.length;
					if (angle && angle * Math.max(radius, lengthIn, lengthOut) < tolerance) {
						const direction = handleOut.normalize().subtract(handleIn.normalize());
						const { x: inX, y: inY } = direction.normalize(-lengthIn);
						const { x: outX, y: outY } = direction.normalize(lengthOut);
						return [
							segment[0],
							[inX, inY],
							[outX, outY]
						];
					}
				}
				return segment;
			});
		}
		splitCurve(v, points) {
			const parts = [];
			if (points.length > 2) {
				for (let i = 1, l = points.length; i < l; i++) {
					const p1 = points[i - 1];
					const p2 = points[i];
					parts.push({ v: [
						p1.x,
						p1.y,
						p1.x,
						p1.y,
						p2.x,
						p2.y,
						p2.x,
						p2.y
					] });
				}
				return {
					parts,
					start: points[1].subtract(points[0]).normalize(),
					end: points.at(-1).subtract(points[points.length - 2]).normalize()
				};
			} else {
				const times = getCuspTimes(v, this.stroke.radius).concat(1);
				for (let i = 0, t0 = 0, l = times.length; i < l; i++) {
					const t = times[i];
					if (t === 1 || !this.#isSliver(v, t0, t) && !this.#isSliver(v, t, times[i + 1])) {
						parts.push({ v: getCurvePart(v, t0, t) });
						t0 = t;
					}
				}
				return {
					parts,
					start: getCurveTangent(v, 0),
					end: getCurveTangent(v, 1)
				};
			}
		}
		#isSliver(v, t1, t2) {
			const { radius, tolerance } = this.stroke;
			return getTurn(v, t1, t2) * radius < tolerance && (abs$4(getCurvature(v, (t1 + t2) / 2)) * radius > 1 || getCurveLength(v, t1, t2) < tolerance);
		}
		addPart({ v }) {
			const { radius, tolerance } = this.stroke;
			const curvature = getCurvature(v, .5);
			if (abs$4(curvature) * radius > 1) {
				const inner = curvature > 0 ? -radius : radius;
				const evolute = getEvolute(v, inner, tolerance);
				this.addArea(joinSides(getOffsetSegments(v, -inner, tolerance), evolute));
				this.addArea(joinSides(getOffsetSegments(v, inner, tolerance), evolute));
			} else this.addArea(joinSides(getOffsetSegments(v, radius, tolerance), getOffsetSegments(v, -radius, tolerance)));
		}
		addTurn({ v }) {
			const p1 = new Point(v[0], v[1]);
			const p2 = new Point(v[6], v[7]);
			const tangent = p2.subtract(p1).normalize();
			const normal = new Point(-tangent.y, tangent.x).multiply(this.stroke.radius);
			this.#addSector(p2, normal, normal.negate(), tangent);
			this.#addSector(p2, normal.negate(), normal, tangent.negate());
		}
		addJoin({ end: tangent1 }, curve2) {
			const { radius, tolerance, join, miterLimit } = this.stroke;
			const { curve, start: tangent2 } = curve2;
			const point = new Point(curve[0], curve[1]);
			let normal1 = new Point(tangent1.y, -tangent1.x).multiply(radius);
			let normal2 = new Point(tangent2.y, -tangent2.x).multiply(radius);
			const angle = normal1.getDirectedAngle(normal2);
			if (!isZero(tangent1.cross(tangent2)) || tangent1.dot(tangent2) < 0) {
				if (angle < 0) {
					normal1 = normal1.negate();
					normal2 = normal2.negate();
				}
				const widening = tolerance / radius * 180 / Math.PI * (angle < 0 ? -1 : 1);
				const outer1 = normal1.rotate(-widening);
				const outer2 = normal2.rotate(widening);
				let direction = normal1.add(normal2);
				if (direction.length < 1e-7 * radius) direction = tangent1;
				if (join === "round") this.#addSector(point, outer1, outer2, direction);
				else {
					const length = radius / Math.cos(abs$4(angle) * Math.PI / 360);
					const points = [
						point,
						point.add(outer1),
						point.add(normal1)
					];
					if (join === "miter" && length <= miterLimit * radius) points.push(point.add(direction.normalize(length)));
					this.addPolygon(points.concat(point.add(normal2), point.add(outer2)));
				}
			}
		}
		addCap({ curve }, atEnd, tangent) {
			const { radius, cap } = this.stroke;
			const point = atEnd ? new Point(curve[6], curve[7]) : new Point(curve[0], curve[1]);
			const normal = new Point(-tangent.y, tangent.x).multiply(radius);
			if (cap === "round") this.#addSector(point, normal, normal.negate(), tangent);
			else if (cap === "square") {
				const ahead = tangent.multiply(radius);
				this.addPolygon([
					point.add(normal),
					point.add(normal).add(ahead),
					point.subtract(normal).add(ahead),
					point.subtract(normal)
				]);
			}
		}
		addDot(center) {
			const { radius, cap } = this.stroke;
			if (cap === "round") this.addArea(createEllipse(center, new Size(radius, radius)));
			else {
				const { x: left, y: top } = center.subtract(radius);
				const right = left + 2 * radius;
				const bottom = top + 2 * radius;
				this.addArea([
					[left, top],
					[right, top],
					[right, bottom],
					[left, bottom]
				]);
			}
		}
		#addSector(point, normal1, normal2, direction) {
			this.addArea([[point.x, point.y], ...createArcThrough(point.add(normal1), point.add(direction.normalize(this.stroke.radius)), point.add(normal2))]);
		}
	};

//#endregion
//#region src/offset/outline.ts
	const errorThreshold = .1;
	const errorRatio = .01;
	function outlineStroke(paths, radius, join, cap, miterLimit) {
		const tolerance = Math.min(errorThreshold, radius * errorRatio);
		const stroke = {
			radius,
			tolerance,
			join,
			cap,
			miterLimit
		};
		const areas = [];
		for (const path of paths) {
			const sweep = path.pens ? new ProfileSweep(path, path.pens, stroke) : new RoundSweep(path, stroke);
			areas.push(...sweep.sweep());
		}
		return areas.length ? removeHairlines(uniteRegions(areas), tolerance) : {
			paths: [],
			fillRule: "nonzero"
		};
	}
	function removeHairlines({ paths, fillRule }, tolerance) {
		const result = [];
		for (const path of paths) {
			const cleaned = {
				segments: removeSpikes(getPathSegments(path), tolerance),
				closed: path.closed
			};
			if (!isThin({
				paths: [cleaned],
				fillRule
			}, tolerance)) result.push(cleaned);
		}
		return {
			paths: result,
			fillRule
		};
	}
	function removeSpikes(segments, tolerance) {
		const result = segments.slice();
		for (let i = 0; i < result.length && result.length > 2;) {
			const { length } = result;
			const previous = (i + length - 1) % length;
			const next = (i + 1) % length;
			const point1 = new Point(result[previous][0]);
			const point2 = new Point(result[next][0]);
			if (isStraightCurve(getCurve(result[previous], result[i])) && isStraightCurve(getCurve(result[i], result[next])) && point1.isClose(point2, tolerance) && !point1.isClose(new Point(result[i][0]), tolerance)) {
				const [point, handleIn] = result[previous];
				result[previous] = [
					point,
					handleIn,
					result[next][2]
				];
				result.splice(Math.max(i, next), 1);
				result.splice(Math.min(i, next), 1);
				i = 0;
			} else i++;
		}
		return result;
	}

//#endregion
//#region src/offset/offset.ts
	const { abs: abs$3 } = Math;
	const capPrecision = 1e4;
	function offsetRegion(region, distance, { join = "miter", miterLimit = 10 } = {}) {
		if (distance) {
			const outline = outlineStroke(region.paths, abs$3(distance), join, "butt", miterLimit);
			return distance > 0 ? uniteRegions([region, outline]) : subtractRegions(region, outline);
		} else return region;
	}
	/**
	* Returns the offset of the open path at the distance, on the side of its
	* normals where it is positive, as one or more open paths.
	*
	* @param path the open path to offset
	* @param distance the distance to offset it by
	* @param options the join at corners and the miter limit, as with
	*     {@link PathItem#offset()}
	* @return the paths of the offset
	*/
	function offsetPath(path, distance, { join = "miter", miterLimit = 10 } = {}) {
		const curves = getStrokeCurves(path);
		if (!curves.length) return [];
		const radius = abs$3(distance);
		const outline = outlineStroke([path], radius, join, "butt", miterLimit);
		const lengths = curves.map((v) => getCurveLength(v, 0, 1));
		const first = curves[0];
		const last = curves.at(-1);
		const caps = [[new Point(first[0], first[1]), getCurveNormal(first, 0)], [new Point(last[6], last[7]), getCurveNormal(last, 1)]];
		const tolerance = radius / capPrecision;
		const paths = [];
		const getNearestLocation = (point) => {
			let index = 0;
			let time = 0;
			let nearest = null;
			let minDistance = Infinity;
			for (let i = 0, l = curves.length; i < l; i++) {
				const t = getNearestCurveTime(curves[i], point);
				const pt = getCurvePoint(curves[i], t);
				const distance = point.getDistance(pt);
				if (distance < minDistance) {
					minDistance = distance;
					index = i;
					time = t;
					nearest = pt;
				}
			}
			if (time >= 1 - 1e-8 && index < curves.length - 1) {
				index++;
				time = 0;
			}
			const v = curves[index];
			let offset = 0;
			for (let i = 0; i < index; i++) offset += lengths[i];
			return {
				point: nearest,
				normal: getCurveNormal(v, time),
				offset: offset + getCurveLength(v, 0, time)
			};
		};
		const isCap = (segment1, segment2) => {
			if (!hasHandles(segment1, segment2)) for (const [point, normal] of caps) {
				const vector1 = new Point(segment1[0]).subtract(point);
				const vector2 = new Point(segment2[0]).subtract(point);
				if (abs$3(vector1.cross(normal)) < tolerance && abs$3(vector2.cross(normal)) < tolerance) return true;
			}
			return false;
		};
		const isOnSide = (segment1, segment2) => {
			if (isCap(segment1, segment2)) return false;
			else {
				const point = getCurvePoint(getCurve(segment1, segment2), .5);
				const location = getNearestLocation(point);
				return point.subtract(location.point).dot(location.normal) * distance > 0;
			}
		};
		const addRun = (run) => {
			const [start] = run;
			const end = run.at(-1);
			const segments = [
				[
					start[0],
					[0, 0],
					start[2]
				],
				...run.slice(1, -1),
				[
					end[0],
					end[1],
					[0, 0]
				]
			];
			if (getNearestLocation(new Point(start[0])).offset > getNearestLocation(new Point(end[0])).offset) {
				segments.reverse();
				for (let i = 0, l = segments.length; i < l; i++) {
					const [point, handleIn, handleOut] = segments[i];
					segments[i] = [
						point,
						handleOut,
						handleIn
					];
				}
			}
			paths.push({
				segments,
				closed: false
			});
		};
		for (const contour of outline.paths) {
			const segments = getPathSegments(contour);
			const count = segments.length;
			const keeps = [];
			let start = -1;
			for (let i = 0; i < count; i++) {
				keeps.push(isOnSide(segments[i], segments[(i + 1) % count]));
				if (!keeps[i]) start = i;
			}
			if (count && start === -1) paths.push({
				segments,
				closed: true
			});
			else {
				let run = [];
				for (let i = 1; i <= count; i++) {
					const index = (start + i) % count;
					if (keeps[index]) {
						if (!run.length) run.push(segments[index]);
						run.push(segments[(index + 1) % count]);
					} else if (run.length) {
						addRun(run);
						run = [];
					}
				}
			}
		}
		return paths;
	}

//#endregion
//#region src/canvas/canvasProvider.ts
	const canvases = [];
	const maxKeptArea = 65536;
	const maxCanvases = 8;
	/**
	* Returns a canvas of the given size, reusing one that was released if there
	* is one, or null in workers without OffscreenCanvas.
	*
	* @private
	* @option [options.minimum=false] {Boolean} reuse a released canvas that is at
	*     least as large, without resizing it, since resizing reallocates its
	*     pixels
	*/
	function getCanvas({ width, height }, options) {
		const window = getWindow();
		if (!window && !globalThis.OffscreenCanvas) return null;
		const minimum = options?.minimum;
		const fits = (canvas) => minimum ? canvas.width >= width && canvas.height >= height : canvas.width === width && canvas.height === height;
		let index = canvases.length - 1;
		for (let i = index; i >= 0; i--) if (fits(canvases[i])) {
			index = i;
			break;
		}
		const canvas = index >= 0 ? canvases.splice(index, 1)[0] : window ? getDocument().createElement("canvas") : new OffscreenCanvas(width, height);
		const context = canvas.getContext("2d", options ?? {});
		if (!context) throw new Error(`Canvas ${canvas} is unable to provide a 2D context.`);
		if (fits(canvas)) {
			if (context.reset) context.reset();
			else {
				context.setTransform(1, 0, 0, 1, 0, 0);
				context.clearRect(0, 0, canvas.width, canvas.height);
				context.globalAlpha = 1;
				context.globalCompositeOperation = "source-over";
				context.filter = "none";
				context.shadowColor = "transparent";
				context.shadowBlur = context.shadowOffsetX = context.shadowOffsetY = 0;
			}
		} else {
			canvas.width = width;
			canvas.height = height;
		}
		return canvas;
	}
	/**
	* Returns the 2D context of a canvas of the given size, see getCanvas().
	*
	* @private
	*/
	function getContext(size, options) {
		const canvas = getCanvas(size, options);
		return canvas ? canvas.getContext("2d") : null;
	}
	/**
	* Releases a canvas, or the canvas of a context, for getCanvas() to reuse.
	*
	* @private
	*/
	function releaseCanvas(canvasOrContext) {
		const canvas = canvasOrContext?.canvas ?? canvasOrContext;
		if (canvas?.getContext) {
			if (canvas.width * canvas.height > maxKeptArea) canvas.width = canvas.height = 0;
			if (canvases.length < maxCanvases) canvases.push(canvas);
		}
	}

//#endregion
//#region src/canvas/blendModes.ts
	const { min, max, abs: abs$2 } = Math;
	let sr;
	let sg;
	let sb;
	let sa;
	let br;
	let bg;
	let bb;
	let ba;
	let dr;
	let dg;
	let db;
	const modes = {
		"add"() {
			dr = min(br + sr, 255);
			dg = min(bg + sg, 255);
			db = min(bb + sb, 255);
		},
		"subtract"() {
			dr = max(br - sr, 0);
			dg = max(bg - sg, 0);
			db = max(bb - sb, 0);
		},
		"average"() {
			dr = (br + sr) / 2;
			dg = (bg + sg) / 2;
			db = (bb + sb) / 2;
		},
		"pin-light"() {
			dr = sr < 128 ? min(br, 2 * sr) : max(br, 2 * sr - 255);
			dg = sg < 128 ? min(bg, 2 * sg) : max(bg, 2 * sg - 255);
			db = sb < 128 ? min(bb, 2 * sb) : max(bb, 2 * sb - 255);
		},
		"negation"() {
			dr = 255 - abs$2(255 - sr - br);
			dg = 255 - abs$2(255 - sg - bg);
			db = 255 - abs$2(255 - sb - bb);
		}
	};
	/**
	* The blend modes by name, `true` for those that canvas supports natively.
	* Canvas supports its composite modes and the CSS blend modes, and draws modes
	* it doesn't support as 'normal', so only our own modes are emulated.
	*
	* @private
	*/
	const nativeBlendModes = Object.fromEntries([...Object.keys(modes).map((mode) => [mode, false]), ...[
		"source-over",
		"source-in",
		"source-out",
		"source-atop",
		"destination-over",
		"destination-in",
		"destination-out",
		"destination-atop",
		"lighter",
		"darker",
		"copy",
		"xor",
		"multiply",
		"screen",
		"overlay",
		"soft-light",
		"hard-light",
		"color-dodge",
		"color-burn",
		"darken",
		"lighten",
		"difference",
		"exclusion",
		"hue",
		"saturation",
		"luminosity",
		"color"
	].map((mode) => [mode, true])]);
	/**
	* Composites the part of the source canvas that size covers onto the
	* destination at the offset, with the blend mode and alpha.
	*
	* @private
	*/
	function blend(mode, srcContext, dstContext, alpha, offset, size) {
		const { width, height } = size;
		const process = modes[mode];
		if (!process) {
			dstContext.save();
			dstContext.setTransform(1, 0, 0, 1, 0, 0);
			dstContext.globalAlpha = alpha;
			if (mode !== "normal") dstContext.globalCompositeOperation = mode;
			dstContext.drawImage(srcContext.canvas, 0, 0, width, height, offset.x, offset.y, width, height);
			dstContext.restore();
		} else {
			const dstData = dstContext.getImageData(offset.x, offset.y, width, height);
			const dst = dstData.data;
			const src = srcContext.getImageData(0, 0, width, height).data;
			for (let i = 0, l = dst.length; i < l; i += 4) {
				sr = src[i];
				br = dst[i];
				sg = src[i + 1];
				bg = dst[i + 1];
				sb = src[i + 2];
				bb = dst[i + 2];
				sa = src[i + 3];
				ba = dst[i + 3];
				process();
				const a1 = sa * alpha / 255;
				const a2 = 1 - a1;
				dst[i] = a1 * dr + a2 * br;
				dst[i + 1] = a1 * dg + a2 * bg;
				dst[i + 2] = a1 * db + a2 * bb;
				dst[i + 3] = sa * alpha + a2 * ba;
			}
			dstContext.putImageData(dstData, offset.x, offset.y);
		}
	}

//#endregion
//#region src/dom/domElement.ts
	function getStyles(element) {
		return ((element && element.nodeType !== 9 ? element.ownerDocument : element)?.defaultView)?.getComputedStyle(element, "");
	}
	function getOffset(element, viewport) {
		return getBounds(element, viewport).point;
	}
	function getSize$1(element) {
		return getBounds(element, true).size;
	}
	/**
	* Returns the horizontal and vertical sums of the element's padding
	* and border widths, or with `start`, only the left and top ones.
	*
	* @private
	*/
	function getInsets(element, start) {
		const style = getStyles(element);
		function get(side) {
			return parseFloat(style[`padding${side}`]) + parseFloat(style[`border${side}Width`]);
		}
		return start ? new Size(get("Left"), get("Top")) : new Size(get("Left") + get("Right"), get("Top") + get("Bottom"));
	}
	/**
	* Checks if element is visible in current viewport.
	*
	* @private
	*/
	function isInView(element) {
		return !isInvisible(element) && getViewportBounds(element).intersects(getBounds(element, true));
	}
	/**
	* Checks if element is inside the DOM.
	*
	* @private
	*/
	function isInserted(element) {
		return getDocument().body.contains(element);
	}
	/**
	* Sets the given properties on the element, or its style, also under their
	* WebKit prefix where the browser only knows that one.
	*
	* @private
	*/
	function setPrefixed(element, name, value) {
		if (typeof name === "object") for (const [key, value] of Object.entries(name)) setPrefixed(element, key, value);
		else {
			const prefixed = `webkit${name[0].toUpperCase()}${name.substring(1)}`;
			const key = name in element ? name : prefixed in element ? prefixed : null;
			if (key) element[key] = value;
		}
	}
	function getBounds(element, viewport) {
		const rect = element.getBoundingClientRect();
		let x = rect.left;
		let y = rect.top;
		if (!viewport) {
			const view = element.ownerDocument.defaultView;
			x += view.scrollX;
			y += view.scrollY;
		}
		return new Rectangle(x, y, rect.width, rect.height);
	}
	function getViewportBounds(element) {
		const view = element.ownerDocument.defaultView;
		return new Rectangle(0, 0, view.innerWidth, view.innerHeight);
	}
	function isInvisible(element) {
		return getSize$1(element).equals(new Size(0, 0));
	}
	function getPaperAttribute(element, name) {
		return element.getAttribute(name) || element.getAttribute("data-paper-" + name);
	}
	function hasPaperAttribute(element, name) {
		return element.hasAttribute(name) || element.hasAttribute("data-paper-" + name);
	}

//#endregion
//#region src/dom/domEvent.ts
	let callbacks = [];
	let isRequested = false;
	let timer = null;
	/**
	* Adds the listeners to the element, keyed by their event types, several of
	* them separated by spaces or commas.
	*
	* @private
	*/
	function addEvents(element, events) {
		if (element) for (const [types, listener] of Object.entries(events)) for (const type of types.split(/[\s,]+/g)) element.addEventListener(type, listener, false);
	}
	/**
	* Removes the listeners that {@link addEvents()} added.
	*
	* @private
	*/
	function removeEvents(element, events) {
		if (element) for (const [types, listener] of Object.entries(events)) for (const type of types.split(/[\s,]+/g)) element.removeEventListener(type, listener, false);
	}
	/**
	* Returns the position of the event in the coordinates of its target element.
	*
	* @private
	*/
	function getEventOffset(event, target) {
		const { documentElement } = getDocument();
		return new Point(event.pageX || event.clientX + documentElement.scrollLeft, event.pageY || event.clientY + documentElement.scrollTop).subtract(getOffset(target || event.target));
	}
	/**
	* Calls the callback in the next animation frame, or where there are none,
	* through an interval timer.
	*
	* @private
	*/
	function requestFrame(callback) {
		callbacks.push(callback);
		const window = getWindow();
		if (window?.requestAnimationFrame) {
			if (!isRequested) {
				window.requestAnimationFrame(handleCallbacks);
				isRequested = true;
			}
		} else if (!timer) timer = setInterval(handleCallbacks, 1e3 / 60);
	}
	function handleCallbacks() {
		const functions = callbacks;
		callbacks = [];
		for (const callback of functions) callback();
		const window = getWindow();
		isRequested = !!window?.requestAnimationFrame && callbacks.length > 0;
		if (isRequested) window.requestAnimationFrame(handleCallbacks);
		else if (timer && !callbacks.length) {
			clearInterval(timer);
			timer = null;
		}
	}

//#endregion
//#region src/net/http.ts
/**
	* Returns a promise of the text at the URL.
	*
	* @private
	*/
	async function fetchText(url) {
		const { fetch } = getWindow() || globalThis;
		const response = await fetch(url);
		if (!response.ok) throw new Error(`Unable to load '${url}' (status ${response.status}).`);
		return response.text();
	}

//#endregion
//#region src/style/Color.ts
	const highlightInset = .1;
	const types = {
		gray: ["gray"],
		rgb: [
			"red",
			"green",
			"blue"
		],
		hsb: [
			"hue",
			"saturation",
			"brightness"
		],
		hsl: [
			"hue",
			"saturation",
			"lightness"
		],
		gradient: [
			"gradient",
			"origin",
			"destination",
			"highlight",
			"aspect"
		],
		pattern: ["pattern", "matrix"]
	};
	const componentParsers = {};
	const namedColors = { transparent: [
		0,
		0,
		0,
		0
	] };
	let colorCtx;
	function getCanvasTransform(matrix, strokeMatrix) {
		const inverse = matrix?.inverted();
		return strokeMatrix && inverse ? strokeMatrix.appended(inverse) : strokeMatrix ?? inverse ?? null;
	}
	function transformGradient(components, dest, matrix) {
		const origin = components[1];
		const highlight = components[3];
		let aspect = components[4];
		const along = components[2].subtract(origin);
		const across = along.rotate(90);
		const linear = matrix._shiftless();
		const u = linear._transformPoint(along);
		const start = matrix._transformPoint(origin);
		let vector = u;
		if (!along.isZero()) {
			if (components[0]._radial) {
				const v = linear._transformPoint(across.multiply(aspect)).rotate(-90);
				const p = u.add(v);
				const q = u.subtract(v);
				const pLength = p.length;
				const qLength = q.length;
				let major = (pLength + qLength) / 2;
				const minor = Math.abs(pLength - qLength) / 2;
				let axis = u.normalize();
				aspect = 1;
				if (Math.min(pLength, qLength) > 1e-12 * major) {
					axis = new Point({
						angle: (p.angle + q.angle) / 2,
						length: 1
					});
					if (Math.abs(axis.cross(u)) > Math.abs(axis.dot(u))) {
						axis = axis.rotate(90);
						aspect = major / minor;
						major = minor;
					} else aspect = minor / major;
					if (axis.dot(u) < 0) axis = axis.negate();
				}
				vector = axis.multiply(major);
			} else {
				const normal = linear._transformPoint(across).rotate(90);
				if (!normal.isZero()) vector = normal.multiply(u.dot(normal) / normal.dot(normal));
			}
		}
		dest[1] = (dest[1] ?? new Point())._set(start.x, start.y);
		dest[2] = (dest[2] ?? new Point())._set(start.x + vector.x, start.y + vector.y);
		if (highlight) dest[3] = matrix._transformPoint(highlight, dest[3]);
		dest[4] = aspect;
		return dest;
	}
	function getEllipseMatrix(components) {
		const aspect = components[4];
		if (components[0]._radial && aspect !== 1) {
			const origin = components[1];
			const { angle } = components[2].subtract(origin);
			return new Matrix().translate(origin).rotate(angle).scale(1, aspect).rotate(-angle).translate(origin.negate());
		}
		return null;
	}
	function fromCSS(string) {
		let match = string.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/i) || string.match(/^#([\da-f])([\da-f])([\da-f])([\da-f])?$/i);
		let type = "rgb";
		let components;
		if (match) {
			const amount = match[4] ? 4 : 3;
			components = new Array(amount);
			for (let i = 0; i < amount; i++) {
				const value = match[i + 1];
				components[i] = parseInt(value.length === 1 ? value + value : value, 16) / 255;
			}
		} else if (match = string.match(/^(rgb|hsl)a?\((.*)\)$/)) {
			type = match[1];
			const parts = match[2].trim().split(/[,\s]+/g);
			const isHSL = type === "hsl";
			components = [];
			for (let i = 0, l = Math.min(parts.length, 4); i < l; i++) {
				const part = parts[i];
				let value = parseFloat(part);
				if (isHSL) {
					if (i === 0) {
						const unit = part.match(/([a-z]*)$/)[1];
						value *= {
							turn: 360,
							rad: 180 / Math.PI,
							grad: .9
						}[unit] || 1;
					} else if (i < 3) value /= 100;
				} else if (i < 3) value /= /%$/.test(part) ? 100 : 255;
				components[i] = value;
			}
		} else {
			let color = namedColors[string];
			if (!color) {
				if (!colorCtx) {
					colorCtx = getContext({
						width: 1,
						height: 1
					}, { willReadFrequently: true });
					if (colorCtx) colorCtx.globalCompositeOperation = "copy";
				}
				if (colorCtx) {
					colorCtx.fillStyle = "rgba(0,0,0,0)";
					colorCtx.fillStyle = string;
					colorCtx.fillRect(0, 0, 1, 1);
					const { data } = colorCtx.getImageData(0, 0, 1, 1);
					color = namedColors[string] = [
						data[0] / 255,
						data[1] / 255,
						data[2] / 255
					];
				} else color = [
					0,
					0,
					0
				];
			}
			components = color.slice();
		}
		return [type, components];
	}
	const hsbIndices = [
		[
			0,
			3,
			1
		],
		[
			2,
			0,
			1
		],
		[
			1,
			0,
			3
		],
		[
			1,
			2,
			0
		],
		[
			3,
			1,
			0
		],
		[
			0,
			1,
			2
		]
	];
	function getHue(r, g, b, max, delta) {
		return delta === 0 ? 0 : 60 * (max === r ? (g - b) / delta + (g < b ? 6 : 0) : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4);
	}
	const converters = {
		"rgb-hsb"(r, g, b) {
			const max = Math.max(r, g, b);
			const delta = max - Math.min(r, g, b);
			return [
				getHue(r, g, b, max, delta),
				max === 0 ? 0 : delta / max,
				max
			];
		},
		"hsb-rgb"(h, s, b) {
			h = (h / 60 % 6 + 6) % 6;
			const i = Math.floor(h);
			const f = h - i;
			const indices = hsbIndices[i];
			const v = [
				b,
				b * (1 - s),
				b * (1 - s * f),
				b * (1 - s * (1 - f))
			];
			return [
				v[indices[0]],
				v[indices[1]],
				v[indices[2]]
			];
		},
		"rgb-hsl"(r, g, b) {
			const max = Math.max(r, g, b);
			const min = Math.min(r, g, b);
			const delta = max - min;
			const achromatic = delta === 0;
			const h = getHue(r, g, b, max, delta);
			const l = (max + min) / 2;
			return [
				h,
				achromatic ? 0 : l < .5 ? delta / (max + min) : delta / (2 - max - min),
				l
			];
		},
		"hsl-rgb"(h, s, l) {
			h = (h / 360 % 1 + 1) % 1;
			if (s === 0) return [
				l,
				l,
				l
			];
			const t3s = [
				h + 1 / 3,
				h,
				h - 1 / 3
			];
			const t2 = l < .5 ? l * (1 + s) : l + s - l * s;
			const t1 = 2 * l - t2;
			const c = [];
			for (let i = 0; i < 3; i++) {
				let t3 = t3s[i];
				if (t3 < 0) t3 += 1;
				if (t3 > 1) t3 -= 1;
				c[i] = 6 * t3 < 1 ? t1 + (t2 - t1) * 6 * t3 : 2 * t3 < 1 ? t2 : 3 * t3 < 2 ? t1 + (t2 - t1) * (2 / 3 - t3) * 6 : t1;
			}
			return c;
		},
		"rgb-gray"(r, g, b) {
			return [r * .2989 + g * .587 + b * .114];
		},
		"gray-rgb"(g) {
			return [
				g,
				g,
				g
			];
		},
		"gray-hsb"(g) {
			return [
				0,
				0,
				g
			];
		},
		"gray-hsl"(g) {
			return [
				0,
				0,
				g
			];
		},
		"gradient-rgb"() {
			return [];
		},
		"rgb-gradient"() {
			return [];
		},
		"pattern-rgb"() {
			return [];
		},
		"rgb-pattern"() {
			return [];
		}
	};
	/**
	* All properties and functions that expect color values in the form
	* of instances of Color objects, also accept named colors and hex values as
	* strings which are then converted to instances of
	* {@link Color} internally.
	*
	* @classexample {@paperscript}
	* // Named color values:
	*
	* // Create a circle shaped path at {x: 80, y: 50}
	* // with a radius of 30.
	* var circle = Path.circle(new Point(80, 50), 30);
	*
	* // Pass a color name to the fillColor property, which is internally
	* // converted to a Color.
	* circle.fillColor = 'green';
	*
	* @classexample {@paperscript}
	* // Hex color values:
	*
	* // Create a circle shaped path at {x: 80, y: 50}
	* // with a radius of 30.
	* var circle = Path.circle(new Point(80, 50), 30);
	*
	* // Pass a hex string to the fillColor property, which is internally
	* // converted to a Color.
	* circle.fillColor = '#ff0000';
	*/
	var Color = class Color extends Base {
		#type;
		#components;
		#alpha;
		#owner = null;
		#key = null;
		_canvasStyle = null;
		constructor(...args) {
			super();
			this.set(...args);
		}
		set(...args) {
			let [arg] = args;
			if (Array.isArray(arg)) {
				args = arg;
				arg = args[0];
			}
			let type;
			let components;
			let alpha;
			let values;
			let argType = arg != null && typeof arg;
			if (argType === "string" && arg in types) {
				type = arg;
				arg = args[1];
				if (Array.isArray(arg)) {
					components = arg;
					alpha = args[2];
				} else {
					args = args.slice(1);
					argType = typeof arg;
				}
			}
			if (!components) {
				values = argType === "number" ? args : argType === "object" && arg.length != null ? arg : null;
				if (values) {
					type ??= values.length >= 3 ? "rgb" : "gray";
					const { length } = types[type];
					alpha = values[length];
					if (values.length > length) values = values.slice(0, length);
				} else if (argType === "string") {
					[type, components] = fromCSS(arg);
					if (components.length === 4) {
						alpha = components[3];
						components.length--;
					}
				} else if (argType === "object") {
					if (arg.constructor === Color) {
						type = arg.#type;
						components = arg.#components.slice();
						alpha = arg.#alpha;
						if (type === "gradient") for (let i = 1; i < 4; i++) components[i] = components[i]?.clone();
						else if (type === "pattern") components[1] = components[1].clone();
					} else if (arg.constructor === Gradient) {
						type = "gradient";
						values = args;
					} else if (arg.constructor === PatternDefinition) {
						type = "pattern";
						values = args;
					} else {
						type = "hue" in arg ? "lightness" in arg ? "hsl" : "hsb" : "gradient" in arg || "stops" in arg || "radial" in arg ? "gradient" : "pattern" in arg ? "pattern" : "gray" in arg ? "gray" : "rgb";
						const properties = types[type];
						const parsers = componentParsers[type];
						this.#components = components = [];
						for (let i = 0, l = properties.length; i < l; i++) {
							let value = arg[properties[i]];
							if (value == null && !i && type === "gradient" && "stops" in arg) value = {
								stops: arg.stops,
								radial: arg.radial
							};
							value = parsers[i].call(this, value);
							if (value != null) components[i] = value;
						}
						alpha = arg.alpha;
					}
				}
			}
			this.#type = type || "rgb";
			if (!components) {
				this.#components = components = [];
				const parsers = componentParsers[this.#type];
				for (let i = 0, l = parsers.length; i < l; i++) {
					const value = parsers[i].call(this, values?.[i]);
					if (value != null) components[i] = value;
				}
			}
			this.#components = components;
			this.#alpha = alpha;
			return this;
		}
		_serialize(options, dictionary) {
			const { components } = this;
			const hasAlpha = this.#alpha != null;
			if (this.#type === "gradient" && components[4] === 1 && !hasAlpha) components.length = components[3] ? 4 : 3;
			if (this.#type === "pattern" && components[1].isIdentity() && !hasAlpha) components.length = 1;
			return serialize(/^(gray|rgb)$/.test(this.#type) ? components : [this.#type, ...components], options, true, dictionary);
		}
		/**
		* Called by various setters whenever a color value changes
		*/
		_changed() {
			this._canvasStyle = null;
			const owner = this.#owner;
			if (owner) {
				if (this.#key) owner[this.#key] = this;
				else owner._changed(Change.STYLE);
			}
		}
		/**
		* @return the converted components as an array
		*/
		_convert(type) {
			const components = this.#components;
			const converter = converters[`${this.#type}-${type}`];
			return this.#type === type ? components.slice() : converter ? converter(...components) : converters[`rgb-${type}`](...converters[`${this.#type}-rgb`](...components));
		}
		/**
		* Converts the color to another type.
		*
		* @param type the color type to convert to. Possible values:
		* {@values 'rgb', 'gray', 'hsb', 'hsl'}
		* @return the converted color as a new instance
		*/
		convert(type) {
			return new Color(type, this._convert(type), this.#alpha);
		}
		/**
		* The type of the color as a string.
		*
		* @values 'rgb', 'gray', 'hsb', 'hsl', 'gradient', 'pattern'
		*
		* @example
		* var color = new Color(1, 0, 0);
		* console.log(color.type); // 'rgb'
		*/
		get type() {
			return this.#type;
		}
		set type(type) {
			this.#components = this._convert(type);
			this.#type = type;
		}
		/**
		* The color components that define the color, including the alpha value
		* if defined.
		*/
		get components() {
			const components = this.#components.slice();
			if (this.#alpha != null) components.push(this.#alpha);
			return components;
		}
		/**
		* The color's alpha value as a number between `0` and `1`.
		* All colors of the different subclasses support alpha values.
		*
		* @default 1
		*
		* @example {@paperscript}
		* // A filled path with a half transparent stroke:
		* var circle = Path.circle(new Point(80, 50), 30);
		*
		* // Fill the circle with red and give it a 20pt green stroke:
		* circle.style = {
		*  fillColor: 'red',
		*  strokeColor: 'green',
		*  strokeWidth: 20
		* };
		*
		* // Make the stroke half transparent:
		* circle.strokeColor.alpha = 0.5;
		*/
		get alpha() {
			return this.#alpha != null ? this.#alpha : 1;
		}
		set alpha(alpha) {
			this.#alpha = alpha == null ? null : Math.min(Math.max(alpha, 0), 1);
			this._changed();
		}
		/**
		* Checks if the color has an alpha value.
		*
		* @return {@true if the color has an alpha value}
		*/
		hasAlpha() {
			return this.#alpha != null;
		}
		equals(color) {
			const other = isPlainObject(color) || Array.isArray(color) || typeof color === "string" ? Color.from(color) : color;
			return other === this || other instanceof Color && this.#type === other.#type && this.alpha === other.alpha && equals(this.#components, other.#components);
		}
		/**
		* Returns a copy of the color object.
		*
		* @return a copy of the color object
		*/
		clone() {
			return new Color(this);
		}
		/**
		* {@grouptitle String Representations}
		* @return a string representation of the color
		*/
		toString() {
			const properties = types[this.#type];
			const parts = [];
			const isObject = /^(gradient|pattern)$/.test(this.#type);
			const { instance } = Formatter;
			for (let i = 0, l = properties.length; i < l; i++) {
				const value = this.#components[i];
				if (value != null) parts.push(`${properties[i]}: ${isObject ? value : instance.number(value)}`);
			}
			if (this.#alpha != null) parts.push(`alpha: ${instance.number(this.#alpha)}`);
			return `{ ${parts.join(", ")} }`;
		}
		/**
		* Returns the color as a CSS string.
		*
		* @param hex whether to return the color in hexadecimal
		*     representation or as a CSS RGB / RGBA string
		* @return a CSS string representation of the color
		*/
		toCSS(hex) {
			const convert = (value) => Math.round((value < 0 ? 0 : value > 1 ? 1 : value) * 255);
			const [red, green, blue] = this._convert("rgb").map(convert);
			const alpha = hex || this.#alpha == null ? 1 : this.#alpha;
			return hex ? "#" + ((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1) : alpha < 1 ? `rgba(${red},${green},${blue},${alpha < 0 ? 0 : alpha})` : `rgb(${red},${green},${blue})`;
		}
		#getCanvasComponents(matrix, strokeMatrix) {
			const components = this.#components;
			const transform = getCanvasTransform(matrix, strokeMatrix);
			return transform ? transformGradient(components, [components[0]], transform) : components;
		}
		_getEllipseMatrix(matrix, strokeMatrix) {
			return this.#type === "gradient" && getEllipseMatrix(this.#getCanvasComponents(matrix, strokeMatrix)) || null;
		}
		toCanvasStyle(ctx, matrix, strokeMatrix, isEllipse) {
			if (this.#type === "pattern") {
				const transform = getCanvasTransform(matrix, strokeMatrix);
				const placement = this.#components[1];
				return this.#components[0]._toCanvasStyle(ctx, transform?.appended(placement) ?? placement);
			}
			const isCacheable = !(this.#type === "gradient" && (strokeMatrix || this.#components[4] !== 1));
			if (this._canvasStyle && isCacheable) return this._canvasStyle;
			if (this.#type !== "gradient") return this._canvasStyle = this.toCSS();
			const components = this.#getCanvasComponents(matrix, strokeMatrix);
			const [gradient, origin, destination] = components;
			let highlight = components[3];
			let canvasGradient;
			if (isEllipse && highlight) highlight = getEllipseMatrix(components)._inverseTransform(highlight);
			if (gradient._radial) {
				const radius = destination.getDistance(origin);
				if (highlight) {
					const vector = highlight.subtract(origin);
					if (vector.length > radius) highlight = origin.add(vector.normalize(radius - highlightInset));
				}
				const start = highlight ?? origin;
				canvasGradient = ctx.createRadialGradient(start.x, start.y, 0, origin.x, origin.y, radius);
			} else canvasGradient = ctx.createLinearGradient(origin.x, origin.y, destination.x, destination.y);
			const stops = gradient._stops;
			for (let i = 0, l = stops.length; i < l; i++) {
				const stop = stops[i];
				const offset = stop._offset;
				canvasGradient.addColorStop(offset == null ? i / (l - 1) : offset, stop._color.toCanvasStyle());
			}
			if (isCacheable) this._canvasStyle = canvasGradient;
			return canvasGradient;
		}
		/**
		* Transform the gradient or pattern color by the specified matrix.
		* Radial gradients become ellipses, see {@link #aspect}, and the
		* stripes of linear gradients keep running across them, also when the
		* matrix scales unevenly or shears. Pattern colors transform their
		* {@link #matrix}.
		*
		* @param matrix the matrix to transform the color by
		*/
		transform(matrix) {
			const components = this.#components;
			if (this.#type === "gradient") {
				transformGradient(components, components, matrix);
				this._changed();
			} else if (this.#type === "pattern") {
				components[1].prepend(matrix);
				this._changed();
			}
		}
		/**
		* Returns the passed color if it is one already, or else a new color
		* created from the passed value, as {@link Color()} reads it.
		*
		* @param color the color, or a value describing one
		*/
		static from(color) {
			return color instanceof Color ? color : new Color(color);
		}
		/**
		* Returns a color object with random {@link #red}, {@link #green}
		* and {@link #blue} values between `0` and `1`.
		*
		* @return the newly created color object
		*
		* @example {@paperscript}
		* var circle = Path.circle(view.center, 50);
		* // Set a random color as circle fill color.
		* circle.fillColor = Color.random();
		*/
		static random() {
			const { random } = Math;
			return new Color(random(), random(), random());
		}
		static _setOwner(color, owner, key) {
			if (color) {
				if (color.#owner && owner && color.#owner !== owner) color = color.clone();
				if (!color.#owner !== !owner) {
					color.#owner = owner ?? null;
					color.#key = key ?? null;
				}
			}
			return color;
		}
		add(color) {
			return this.#operate(color, (a, b) => a + b);
		}
		subtract(color) {
			return this.#operate(color, (a, b) => a - b);
		}
		multiply(color) {
			return this.#operate(color, (a, b) => a * b);
		}
		divide(color) {
			return this.#operate(color, (a, b) => a / b);
		}
		#operate(color, operator) {
			const other = Color.from(color);
			const type = this.#type;
			const components1 = this.#components;
			const components2 = other._convert(type);
			for (let i = 0, l = components1.length; i < l; i++) components2[i] = operator(components1[i], components2[i]);
			return new Color(type, components2, this.#alpha != null ? operator(this.#alpha, other.alpha) : null);
		}
		static {
			registerClasses$1({ Color: this });
			for (const [type, names] of Object.entries(types)) {
				componentParsers[type] = [];
				names.forEach((name, index) => {
					const hasOverlap = /^(hue|saturation)$/.test(name);
					const parser = componentParsers[type][index] = type === "gradient" ? name === "gradient" ? function(value) {
						const current = this.#components[0];
						const gradient = value == null ? null : Gradient.from(value);
						if (current !== gradient) {
							current?._removeOwner(this);
							gradient?._addOwner(this);
						}
						return gradient;
					} : name === "aspect" ? (value) => value == null ? 1 : +value : (value) => value == null && name === "highlight" ? null : new Point(value) : type === "pattern" ? name === "pattern" ? (value) => value == null ? null : PatternDefinition.from(value) : (value) => value ? new Matrix(value) : new Matrix() : (value) => value == null || isNaN(value) ? 0 : +value;
					inject(this.prototype, {
						get [name]() {
							return this.#type === type || hasOverlap && /^hs[bl]$/.test(this.#type) ? this.#components[index] : this._convert(type)[index];
						},
						set [name](value) {
							if (this.#type !== type && !(hasOverlap && /^hs[bl]$/.test(this.#type))) {
								this.#components = this._convert(type);
								this.#type = type;
							}
							this.#components[index] = parser.call(this, value);
							this._changed();
						}
					});
				});
			}
		}
	};

//#endregion
//#region src/style/GradientStop.ts
/**
	* The GradientStop object.
	*/
	var GradientStop = class GradientStop extends Base {
		static {
			registerClasses$1({ GradientStop: this });
		}
		_color;
		_offset;
		_owner;
		constructor(arg0, arg1) {
			super();
			let color = arg0;
			let offset = arg1;
			if (typeof arg0 === "object" && arg1 === void 0) {
				if (Array.isArray(arg0) && typeof arg0[0] !== "number") {
					color = arg0[0];
					offset = arg0[1];
				} else if ("color" in arg0 || "offset" in arg0) {
					const stop = arg0;
					color = stop.color;
					offset = stop.offset;
				}
			}
			this.color = color ?? "black";
			this.offset = offset;
		}
		/**
		* @return a copy of the gradient-stop
		*/
		clone() {
			return new GradientStop(this._color.clone(), this._offset);
		}
		_serialize(options, dictionary) {
			const color = this._color;
			const offset = this._offset;
			return serialize(offset == null ? [color] : [color, offset], options, true, dictionary);
		}
		/**
		* Called by various setters whenever a value changes
		*/
		_changed() {
			this._owner?._changed();
		}
		/**
		* The ramp-point of the gradient stop as a value between `0` and `1`.
		*
		* @example {@paperscript height=300}
		* // Animating a gradient's ramp points:
		*
		* // Create a circle shaped path at the center of the view,
		* // using 40% of the height of the view as its radius
		* // and fill it with a radial gradient color:
		* var path = Path.circle({
		*     center: view.center,
		*     radius: view.bounds.height * 0.4
		* });
		*
		* path.fillColor = {
		*     gradient: {
		*         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
		*         radial: true
		*     },
		*     origin: path.position,
		*     destination: path.bounds.rightCenter
		* };
		*
		* var gradient = path.fillColor.gradient;
		*
		* // This function is called each frame of the animation:
		* function onFrame(event) {
		*     var blackStop = gradient.stops[2];
		*     // Animate the offset between 0.7 and 0.9:
		*     blackStop.offset = Math.sin(event.time * 5) * 0.1 + 0.8;
		*
		*     // Animate the offset between 0.2 and 0.4
		*     var redStop = gradient.stops[1];
		*     redStop.offset = Math.sin(event.time * 3) * 0.1 + 0.3;
		* }
		*/
		get offset() {
			return this._offset;
		}
		set offset(offset) {
			this._offset = offset;
			this._changed();
		}
		/**
		* The color of the gradient stop.
		*
		* @example {@paperscript height=300}
		* // Animating a gradient's ramp points:
		*
		* // Create a circle shaped path at the center of the view,
		* // using 40% of the height of the view as its radius
		* // and fill it with a radial gradient color:
		* var path = Path.circle({
		*     center: view.center,
		*     radius: view.bounds.height * 0.4
		* });
		*
		* path.fillColor = {
		*     gradient: {
		*         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
		*         radial: true
		*     },
		*     origin: path.position,
		*     destination: path.bounds.rightCenter
		* };
		*
		* var redStop = path.fillColor.gradient.stops[1];
		* var blackStop = path.fillColor.gradient.stops[2];
		*
		* // This function is called each frame of the animation:
		* function onFrame(event) {
		*     // Animate the offset between 0.7 and 0.9:
		*     blackStop.offset = Math.sin(event.time * 5) * 0.1 + 0.8;
		*
		*     // Animate the offset between 0.2 and 0.4
		*     redStop.offset = Math.sin(event.time * 3) * 0.1 + 0.3;
		* }
		*/
		get color() {
			return this._color;
		}
		set color(color) {
			Color._setOwner(this._color, null);
			this._color = Color._setOwner(Color.from(color), this, "color");
			this._changed();
		}
		/**
		* Checks whether the gradient stop is equal to the supplied one.
		*
		* @param stop the gradient stop to compare with
		* @return {@true if they are equal}
		*/
		equals(stop) {
			return stop === this || stop instanceof GradientStop && this._color.equals(stop._color) && (this._offset ?? null) === (stop._offset ?? null);
		}
	};

//#endregion
//#region src/style/Gradient.ts
/**
	* The Gradient object.
	*
	* @classexample {@paperscript height=300}
	* // Applying a linear gradient color containing evenly distributed
	* // color stops:
	*
	* // Define two points which we will be using to construct
	* // the path and to position the gradient color:
	* var topLeft = view.center - [80, 80];
	* var bottomRight = view.center + [80, 80];
	*
	* // Create a rectangle shaped path between
	* // the topLeft and bottomRight points:
	* var path = Path.rectangle({
	*     topLeft: topLeft,
	*     bottomRight: bottomRight,
	*     // Fill the path with a gradient of three color stops
	*     // that runs between the two points we defined earlier:
	*     fillColor: {
	*         gradient: {
	*             stops: ['yellow', 'red', 'blue']
	*         },
	*         origin: topLeft,
	*         destination: bottomRight
	*     }
	* });
	*
	* @classexample {@paperscript height=300}
	* // Create a circle shaped path at the center of the view,
	* // using 40% of the height of the view as its radius
	* // and fill it with a radial gradient color:
	* var path = Path.circle({
	*     center: view.center,
	*     radius: view.bounds.height * 0.4
	* });
	*
	* // Fill the path with a radial gradient color with three stops:
	* // yellow from 0% to 5%, mix between red from 5% to 20%,
	* // mix between red and black from 20% to 100%:
	* path.fillColor = {
	*     gradient: {
	*         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
	*         radial: true
	*     },
	*     origin: path.position,
	*     destination: path.bounds.rightCenter
	* };
	*/
	var Gradient = class Gradient extends Base {
		static {
			registerClasses$1({ Gradient: this });
		}
		_id;
		_stops;
		_radial;
		#owners = [];
		constructor(stops, radial) {
			super();
			this._id = getUID();
			if (stops && isPlainObject(stops)) {
				this.set(stops);
				stops = radial = null;
			}
			if (this._stops == null) this.stops = stops || ["white", "black"];
			if (this._radial == null) this.radial = !!radial;
		}
		/**
		* Sets the properties of the passed object literal on the gradient.
		*
		* @param props an object describing the properties to set
		*/
		set(props) {
			Object.assign(this, props);
			return this;
		}
		_serialize(options, dictionary) {
			return dictionary.add(this, () => serialize([this._stops, this._radial], options, true, dictionary));
		}
		/**
		* Called by various setters whenever a gradient value changes
		*/
		_changed() {
			for (const owner of this.#owners) owner._changed();
		}
		/**
		* Called by Color#gradient's setter.
		* This is required to pass on _changed() notifications to the owners.
		*/
		_addOwner(color) {
			this.#owners.push(color);
		}
		/**
		* Called by Color whenever this gradient stops being used.
		*/
		_removeOwner(color) {
			const index = this.#owners.indexOf(color);
			if (index !== -1) this.#owners.splice(index, 1);
		}
		/**
		* @return a copy of the gradient
		*/
		clone() {
			return new Gradient(this._stops.map((stop) => stop.clone()), this._radial);
		}
		/**
		* The gradient stops on the gradient ramp.
		*/
		get stops() {
			return this._stops;
		}
		set stops(stops) {
			if (stops.length < 2) throw new Error("Gradient stop list needs to contain at least two stops.");
			if (this._stops) for (const stop of this._stops) stop._owner = void 0;
			this._stops = stops.map((stop) => {
				const copy = stop instanceof GradientStop ? stop.clone() : new GradientStop(stop);
				copy._owner = this;
				return copy;
			});
			this._changed();
		}
		/**
		* Specifies whether the gradient is radial or linear.
		*/
		get radial() {
			return this._radial;
		}
		set radial(radial) {
			this._radial = !!radial;
			this._changed();
		}
		/**
		* Checks whether the gradient is equal to the supplied gradient.
		*
		* @param gradient the gradient to compare with
		* @return {@true if they are equal}
		*/
		equals(gradient) {
			return gradient === this || gradient instanceof Gradient && this._radial === gradient._radial && this._stops.length === gradient._stops.length && this._stops.every((stop, index) => stop.equals(gradient._stops[index]));
		}
		/**
		* Returns the passed gradient if it is one already, or else a new gradient
		* created from the passed values, as {@link Gradient()} reads them.
		*
		* @param gradient the gradient, or the values describing one
		*/
		static from(gradient) {
			return gradient instanceof Gradient ? gradient : new Gradient(gradient);
		}
	};

//#endregion
//#region src/style/Style.ts
	const itemStyleDefaults = {
		fillColor: null,
		fillRule: "nonzero",
		strokeColor: null,
		strokeWidth: 1,
		strokeCap: "butt",
		strokeJoin: "miter",
		strokeScaling: true,
		miterLimit: 10,
		dashOffset: 0,
		dashArray: [],
		paintOrder: "fill",
		shadowColor: null,
		shadowBlur: 0,
		shadowOffset: new Point(),
		selectedColor: null
	};
	const groupStyleDefaults = {
		...itemStyleDefaults,
		fontFamily: "sans-serif",
		fontWeight: "normal",
		fontStyle: "normal",
		fontSize: 12,
		fontVariations: null,
		lineHeight: "auto",
		letterTracking: 0,
		letterKerning: null,
		baselineShift: 0,
		baselinePosition: "normal",
		letterScaling: 1,
		letterRotation: 0,
		letterCase: "normal",
		underline: false,
		strikethrough: false,
		fontFeatures: null,
		justification: "start",
		justificationLast: "start",
		justificationRanges: null,
		indentStart: 0,
		indentEnd: 0,
		indentFirstLine: 0,
		spaceBefore: 0,
		spaceAfter: 0,
		hyphenation: "manual",
		lineWrap: "normal",
		tabStops: null,
		direction: "ltr"
	};
	const textStyleDefaults = {
		...groupStyleDefaults,
		fillColor: new Color()
	};
	const baselinePositions = {
		normal: {
			size: 1,
			position: 0
		},
		superscript: {
			size: .583,
			position: .333
		},
		subscript: {
			size: .583,
			position: .333
		}
	};
	const autoLineHeight = 1.2;
	const flags = {
		strokeWidth: Change.STROKE,
		strokeCap: Change.STROKE,
		strokeJoin: Change.STROKE,
		dashArray: Change.STROKE,
		dashOffset: Change.STROKE,
		strokeScaling: Change.STROKE | Change.GEOMETRY,
		miterLimit: Change.STROKE,
		shadowColor: Change.STROKE,
		shadowBlur: Change.STROKE,
		shadowOffset: Change.STROKE
	};
	for (const key in groupStyleDefaults) if (!(key in itemStyleDefaults) && key !== "underline" && key !== "strikethrough") flags[key] = Change.GEOMETRY;
	function defineStyleAccessors(ctor) {
		for (const key of Style.keys) inject(ctor.prototype, {
			get [key]() {
				return this._style._get(key);
			},
			set [key](value) {
				this._style._set(key, value);
			}
		});
	}
	const inheritedStyles = [];
	/**
	* Calls the callback with the style providing the values that the styles read
	* meanwhile leave unset, and returns its result.
	*
	* @private
	*/
	function withInheritedStyle(style, callback) {
		inheritedStyles.push(style);
		try {
			return callback();
		} finally {
			inheritedStyles.pop();
		}
	}
	/**
	* Returns whether styles read now take unset values from a symbol item, see
	* {@link withInheritedStyle()}.
	*
	* @private
	*/
	function isInheritingStyle() {
		return inheritedStyles.length > 0;
	}
	/**
	* Style is used for changing the visual styles of items
	* contained within a Paper.js project and is returned by
	* {@link Item#style} and {@link Project#currentStyle}.
	*
	* All properties of Style are also reflected directly in {@link Item},
	* i.e.: {@link Item#fillColor}.
	*
	* Styles set on a {@link Group} or {@link Layer} are applied to the children
	* that it contains at that moment. Items added to it later do not receive them.
	*
	* To set multiple style properties in one go, you can pass an object to
	* {@link Item#style}. This is a convenient way to define a style once and
	* apply it to a series of items:
	*
	* @classexample {@paperscript} // Styling paths
	*
	* var path = Path.circle(new Point(80, 50), 30);
	* path.style = {
	*     fillColor: new Color(1, 0, 0),
	*     strokeColor: 'black',
	*     strokeWidth: 5
	* };
	*
	* @classexample {@paperscript} // Styling text items
	* var text = new PointText(view.center);
	* text.content = 'Hello world.';
	* text.style = {
	*     fontFamily: 'Courier New',
	*     fontWeight: 'bold',
	*     fontSize: 20,
	*     fillColor: 'red',
	*     justification: 'center'
	* };
	*
	* @classexample {@paperscript} // Styling groups
	* var path1 = Path.circle({
	*     center: [100, 50],
	*     radius: 30
	* });
	*
	* var path2 = Path.rectangle({
	*     from: [170, 20],
	*     to: [230, 80]
	* });
	*
	* var group = new Group(path1, path2);
	*
	* // All styles set on a group are automatically
	* // set on the current children of the group:
	* group.style = {
	*     strokeColor: 'black',
	*     dashArray: [4, 10],
	*     strokeWidth: 4,
	*     strokeCap: 'round'
	* };
	*/
	var Style = class Style extends Base {
		/**
		* The names of all style properties.
		*
		* @private
		*/
		static keys = Object.keys(groupStyleDefaults);
		_values = {};
		_defaults;
		#owner;
		#project;
		/**
		* Style objects don't need to be created directly. Just pass an object to
		* {@link Item#style} or {@link Project#currentStyle}, it will be converted
		* to a Style object internally.
		*
		* @param style
		*/
		constructor(style, _owner, _project) {
			super();
			this.#owner = _owner;
			this.#project = _owner?._project ?? _project ?? getScope().project;
			this._defaults = _owner?._getStyleDefaults() ?? groupStyleDefaults;
			if (style) this.set(style);
		}
		static merge(styles, key) {
			let value;
			for (let i = 0; i < styles.length; i++) {
				const other = styles[i][key];
				if (!i) value = other;
				else if (!equals(value, other)) return;
			}
			return value;
		}
		set(style) {
			const isStyle = style instanceof Style;
			const values = isStyle ? style._values : style;
			if (values) {
				for (const key in values) if (key in this._defaults) {
					const value = values[key];
					this[key] = value && isStyle && value.clone ? value.clone() : value;
				}
			}
			return this;
		}
		_set(key, value) {
			const owner = this.#owner;
			const styles = owner?._getStyles(this, key, true);
			if (styles) for (const style of styles) style[key] = value;
			if ((key === "selectedColor" || !styles) && key in this._defaults) {
				const old = this._values[key];
				if (old !== value) {
					if (/Color$/.test(key)) {
						if (old instanceof Color) {
							Color._setOwner(old, null);
							old._canvasStyle = null;
						}
						if (value instanceof Color) value = Color._setOwner(value, owner, styles && key);
					}
					this._values[key] = value;
					owner?._changed(flags[key] || Change.STYLE);
				}
			}
		}
		_get(key, dontMerge) {
			let value;
			const owner = this.#owner;
			const styles = owner?._getStyles(this, key);
			const isColor = /Color$/.test(key);
			if (styles && !dontMerge) value = Style.merge(styles, key);
			else if (key in this._defaults) {
				value = this._values[key];
				if (value === void 0) {
					for (let i = inheritedStyles.length - 1; i >= 0; i--) {
						const style = inheritedStyles[i];
						if (style._values[key] !== void 0) return style._get(key);
					}
					value = this._defaults[key];
					if (value && value.clone) value = value.clone();
				} else {
					const ctor = isColor ? Color : key === "shadowOffset" ? Point : null;
					if (ctor && value != null && value.constructor !== ctor) this._values[key] = value = new ctor(value);
				}
			}
			if (value && isColor) value = Color._setOwner(value, owner, styles && key);
			return value;
		}
		_transformColors(matrix, options) {
			for (const key of ["fillColor", "strokeColor"]) {
				const value = this._values[key];
				const color = value instanceof Color ? value : value && this._get(key, true);
				const type = color?.type;
				if (type === "gradient" && options?.gradients !== false || type === "pattern" && options?.patterns !== false) color.transform(matrix);
			}
		}
		equals(style) {
			function compare(style1, style2, secondary) {
				const values1 = style1._values;
				const values2 = style2._values;
				const defaults2 = style2._defaults;
				for (const key in values1) {
					const value1 = values1[key];
					const value2 = values2[key];
					if (!(secondary && key in values2) && !equals(value1, value2 === void 0 ? defaults2[key] : value2)) return false;
				}
				return true;
			}
			return style === this || style instanceof Style && compare(this, style) && compare(style, this, true);
		}
		_dispose() {
			for (const color of [
				this.fillColor,
				this.strokeColor,
				this.shadowColor
			]) if (color) color._canvasStyle = null;
		}
		/**
		* Checks whether the style has a visible fill: a fill color that isn't
		* fully transparent.
		*
		* @return {@true if the style has a visible fill}
		*/
		hasFill() {
			const color = this.fillColor;
			return !!color && color.alpha > 0;
		}
		/**
		* Checks whether the style has a visible stroke: a stroke color that isn't
		* fully transparent, and a stroke width above 0.
		*
		* @return {@true if the style has a visible stroke}
		*/
		hasStroke() {
			const color = this.strokeColor;
			return !!color && color.alpha > 0 && this.strokeWidth > 0;
		}
		/**
		* Checks whether the style has a visible shadow: a shadow color that isn't
		* fully transparent, with a blur or an offset.
		*
		* @return {@true if the style has a visible shadow}
		*/
		hasShadow() {
			const color = this.shadowColor;
			return !!color && color.alpha > 0 && (this.shadowBlur > 0 || !this.shadowOffset.isZero());
		}
		/**
		* The view that this style belongs to.
		*/
		get view() {
			return this.#project.view;
		}
		_getCanvasFont() {
			let fontSize = this.fontSize;
			const { fontStyle } = this;
			const families = this.fontFamily.split(",").map((family) => {
				family = family.trim();
				return /^(["'].*|[a-z-]+)$/i.test(family) ? family : `"${family.replace(/["\\]/g, "\\$&")}"`;
			});
			if (!isNaN(fontSize)) fontSize *= baselinePositions[this.baselinePosition].size;
			return (fontStyle !== "normal" ? fontStyle + " " : "") + (this.letterCase === "small-caps" ? "small-caps " : "") + this.fontWeight + " " + fontSize + (/[a-z]/i.test(fontSize + "") ? " " : "px ") + families.join(", ");
		}
		_getCanvasLetterSpacing() {
			return `${this.letterTracking / 1e3}em`;
		}
		_getFontSize() {
			const fontSize = this.fontSize;
			return /pt|em|%|px/.test(fontSize) ? getPixelSize(this.view, fontSize) : fontSize;
		}
		_getLineHeight() {
			const { lineHeight } = this;
			return lineHeight === "auto" ? autoLineHeight * this._getFontSize() : typeof lineHeight === "string" ? getPixelSize(this.view, lineHeight) : lineHeight * this._getFontSize();
		}
		static {
			registerClasses$1({ Style: this });
			for (const key of Style.keys) inject(this.prototype, {
				get [key]() {
					return this._get(key);
				},
				set [key](value) {
					this._set(key, value);
				}
			});
		}
	};

//#endregion
//#region package.json
	var version = "1.0.0-rc.1";

//#endregion
//#region src/scope/PaperScope.ts
/**
	* The currently active scope, which PaperScope#activate() sets.
	*/
	let paper$1 = null;
	/**
	* Returns the active scope, and creates one on first use if there is none
	* yet, as importing `paper/core` creates none.
	*
	* @private
	*/
	function getScope() {
		return paper$1 ?? new PaperScope();
	}
	let agent;
	/**
	* The `PaperScope` class represents the scope associated with a Paper
	* context. When working with PaperScript, these scopes are automatically
	* created for us, and through clever scoping the properties and methods of
	* the active scope seem to become part of the global scope.
	*
	* When working with normal JavaScript code, `PaperScope` objects need to be
	* manually created and handled.
	*
	* Paper classes can only be accessed through `PaperScope` objects. Thus in
	* PaperScript they are global, while in JavaScript, they are available on the
	* global {@link paper} object. For JavaScript you can use {@link
	* PaperScope#install(scope) } to install the Paper classes and objects on the
	* global scope. Note that when working with more than one scope, this still
	* works for classes, but not for objects like {@link PaperScope#project}, since
	* they are not updated in the injected scope if scopes are switched.
	*
	* The global {@link paper} object is simply a reference to the currently active
	* `PaperScope`.
	*/
	var PaperScope = class PaperScope extends Base {
		static #scopes = {};
		static #nextId = 0;
		/**
		* The version of Paper.js, as a string.
		*/
		version = version;
		/**
		* Gives access to paper's configurable settings.
		*
		* @option [settings.insertItems=true] {Boolean} controls whether newly
		*     created items are automatically inserted into the scene graph, by
		*     adding them to {@link Project#activeLayer}
		* @option [settings.applyMatrix=true] {Boolean} controls what value newly
		*     created items have their {@link Item#applyMatrix} property set to
		*     (Note that not all items can set this to `false`)
		* @option [settings.handleSize=4] {Number} the size of the curve handles
		*     when drawing selections
		* @option [settings.segmentSize=null] {Number} the size of the segments
		*     when drawing selections, or `null` to use `settings.handleSize`, e.g.
		*     with `handleSize: 0` to only draw the segments and not their handles
		* @option [settings.hitTolerance=0] {Number} the default tolerance for hit-
		*     tests, when no value is specified, and for the mouse events of items
		*/
		settings = {
			applyMatrix: true,
			insertItems: true,
			handleSize: 4,
			segmentSize: null,
			hitTolerance: 0
		};
		/**
		* The list of all open projects within the current Paper.js context.
		*/
		projects = [];
		/**
		* The reference to the active tool.
		*/
		tool = null;
		/**
		* The list of available tools.
		*/
		tools = [];
		#project = null;
		_id = PaperScope.#nextId++;
		/**
		* Creates a PaperScope object.
		*/
		constructor() {
			super();
			PaperScope.#scopes[this._id] = this;
			this.activate();
		}
		/**
		* The currently active project.
		*/
		get project() {
			return this.#project;
		}
		set project(project) {
			this.#project = project;
		}
		/**
		* The reference to the active project's view.
		*/
		get view() {
			return this.#project?._view;
		}
		/**
		* A reference to the local scope. This is required, so `paper` will always
		* refer to the local scope, even when calling into it from another scope.
		* `paper.activate();` will have to be called in such a situation.
		*
		* @private
		*/
		get paper() {
			return this;
		}
		/**
		* An object containing properties that describe the support of various
		* features.
		*/
		get support() {
			return { nativeBlendModes };
		}
		/**
		* The platform and browser that Paper.js runs in, detected from the user
		* agent, e.g. `{ platform: 'mac', mac: true, name: 'chrome', chrome: true,
		* version: '130.0', versionNumber: 130 }`.
		*/
		get agent() {
			return getAgent();
		}
		/**
		* Injects the paper scope into any other given scope. Can be used for
		* example to inject the currently active PaperScope into the window's
		* global scope, to emulate PaperScript-style globally accessible Paper
		* classes and objects.
		*
		* <b>Please note:</b> Using this method may override native constructors
		* (e.g. Path). This may cause problems when using Paper.js in conjunction
		* with other libraries that rely on these constructors. Keep the library
		* scoped if you encounter issues caused by this.
		*
		* @example
		* paper.install(window);
		*/
		install(scope) {
			for (const key of [
				"project",
				"view",
				"tool"
			]) Object.defineProperty(scope, key, {
				configurable: true,
				get: () => this[key]
			});
			for (const key in this) if (!/^_/.test(key) && this[key] && !(key in scope)) scope[key] = this[key];
		}
		/**
		* Sets up an empty project for us. If a canvas is provided, it also creates
		* a {@link View} for it, both linked to this scope.
		*
		* @param element the HTML canvas element this scope should be associated
		* with, or an ID string by which to find the element, or the size of the
		* canvas to be created for usage in a web worker.
		*/
		setup(element) {
			this.activate();
			this.project = new Project(element);
			return this;
		}
		/**
		* Creates a canvas of the given size, or reuses one that was released
		* internally.
		*
		* @param width the width of the canvas
		* @param height the height of the canvas
		* @return the canvas
		*/
		createCanvas(width, height) {
			return getCanvas({
				width,
				height
			});
		}
		/**
		* Activates this PaperScope, so all newly created items will be placed
		* in its active project.
		*/
		activate() {
			paper$1 = this;
		}
		/**
		* Removes all projects, views and tools of this scope, along with their
		* installed event handlers.
		*/
		clear() {
			for (const project of [...this.projects].reverse()) project.remove();
			for (const tool of [...this.tools].reverse()) tool.remove();
		}
		/**
		* Clears this scope and removes it from the list of scopes.
		*/
		remove() {
			this.clear();
			delete PaperScope.#scopes[this._id];
		}
		/**
		* Retrieves a PaperScope object with the given scope id.
		*
		* @param id
		* @return the scope, or `null` if there is none with the id
		*/
		static get(id) {
			return PaperScope.#scopes[id] ?? null;
		}
		static {
			registerClasses$1({ PaperScope: this });
			for (const key of [
				"project",
				"view",
				"paper",
				"support",
				"agent"
			]) Object.defineProperty(this.prototype, key, { enumerable: true });
		}
	};
	/**
	* Returns the platform and browser that Paper.js runs in, see
	* {@link PaperScope#agent}, detected once on first use.
	*
	* @private
	*/
	function getAgent() {
		if (!agent) {
			const user = (globalThis.navigator?.userAgent || "").toLowerCase();
			const os = (/(darwin|win|mac|linux|freebsd|sunos)/.exec(user) ?? [])[0];
			const platform = os === "darwin" ? "mac" : os;
			agent = { platform };
			if (platform) agent[platform] = true;
			user.replace(/(chrome|safari|webkit|firefox|node|jsdom)\/?\s*([.\d]+)(?:.*rv:v?([.\d]+))?/g, (match, name, version1, revision) => {
				if (!agent.chrome) {
					const version = name === "node" ? revision : version1;
					agent.version = version;
					agent.versionNumber = parseFloat(version);
					name = name === "jsdom" ? "node" : name;
					agent.name = name;
					agent[name] = true;
				}
				return match;
			});
			if (agent.chrome) delete agent.webkit;
		}
		return agent;
	}

//#endregion
//#region src/scope/PaperScopeItem.ts
/**
	* A private base class for all classes that have lists and references in the
	* {@link PaperScope} ({@link Project}, {@link Tool}), so functionality can be
	* shared.
	*
	* @private
	*/
	var PaperScopeItem = class extends Emitter {
		/**
		* Creates a PaperScopeItem object.
		*/
		constructor(activate) {
			super();
			this._scope = getScope();
			const scope = this.#getLists();
			this._index = scope[this._list].push(this) - 1;
			if (activate || !scope[this._reference]) this.activate();
		}
		activate() {
			if (this._index == null) return false;
			const scope = this.#getLists();
			const previous = scope[this._reference];
			if (previous && previous !== this) previous.emit("deactivate");
			scope[this._reference] = this;
			this.emit("activate", previous);
			return true;
		}
		isActive() {
			return this.#getLists()[this._reference] === this;
		}
		get scope() {
			return this._scope;
		}
		#getLists() {
			return this._scope;
		}
		remove() {
			if (this._index == null) return false;
			const scope = this.#getLists();
			splice(scope[this._list], null, this._index, 1);
			if (scope[this._reference] === this) {
				scope[this._reference] = null;
				this.emit("deactivate");
			}
			return true;
		}
		get view() {
			return this._scope.view;
		}
	};

//#endregion
//#region src/item/Item.ts
/**
	* The Item type allows you to access and modify the items in Paper.js
	* projects. Its functionality is inherited by different project item types
	* such as {@link Path}, {@link CompoundPath}, {@link Group}, {@link Layer} and
	* {@link Raster}. They each add a layer of functionality that is unique to
	* their type, but share the underlying properties and functions that they
	* inherit from Item.
	*
	* Apps can define items of their own by extending these classes. A subclass
	* passes the arguments of its constructor on to `super()`, as
	* {@link #clone()} creates copies through it. Its state is best kept in
	* {@link #data}, which copies, JSON and SVG carry along. Registering it with
	* `registerClasses()` from `paper` gives it a name in JSON, so that
	* importing creates it again, and SVG export writes it as the class it
	* extends. Drawing handlers of the class, such as `Badge.onDraw`, draw all
	* its items, see {@link Item.onDraw}.
	*
	* @example
	* import { Path, registerClasses } from 'paper'
	*
	* class Badge extends Path {
	*     get label() {
	*         return this.data.label
	*     }
	*
	*     set label(label) {
	*         this.data.label = label
	*     }
	* }
	* registerClasses({ Badge })
	*
	* var badge = new Badge({ segments: [[0, 0], [20, 0], [10, 15]] })
	* badge.label = 'New'
	* console.log(badge.clone().label) // 'New'
	*/
	var Item = class Item extends Emitter {
		/**
		* Two object constants that can be passed to the constructors of items to
		* control insertion into the scene graph in a performative way.
		*
		* @private
		*/
		static INSERT = { insert: true };
		static NO_INSERT = { insert: false };
		static _itemHandlers = [
			"onMouseDown",
			"onMouseUp",
			"onMouseDrag",
			"onClick",
			"onDoubleClick",
			"onMouseMove",
			"onMouseEnter",
			"onMouseLeave"
		];
		static _drawCount = 0;
		_id;
		_parent;
		_index;
		_project;
		_matrix;
		_style;
		_data;
		_bounds;
		_position;
		_decomposed;
		_globalMatrix;
		_parentGlobalMatrix;
		_boundsCache;
		_updateVersion;
		_symbol;
		constructor(props, point) {
			super();
			if (this._hasChildren) {
				this._children = [];
				this._namedChildren = {};
			}
			const hasProps = isPlainObject(props);
			const internal = hasProps && props.internal === true;
			const matrix = this._matrix = new Matrix();
			const project = hasProps && props.project || getScope().project;
			const { settings } = getScope();
			if (!project) throw new Error("Unable to create an item without a project. Call paper.setup() or create a Project first.");
			this._id = internal ? null : getUID();
			this._parent = this._index = null;
			if (point) matrix.translate(point);
			matrix._owner = this;
			this._initializeContent(project);
			if (internal || hasProps && props.insert === false || !settings.insertItems && !(hasProps && props.insert === true)) this._setProject(project);
			else (hasProps && props.parent || project)._insertItem(void 0, this, true);
			if (hasProps && props !== Item.NO_INSERT && props !== Item.INSERT) this.set(props, {
				internal: true,
				insert: true,
				project: true,
				parent: true
			});
		}
		_initializeContent(project) {
			this._applyMatrix = this._canApplyMatrix && getScope().settings.applyMatrix;
			this._style = new Style(this._getCurrentStyle(project), this, project);
		}
		_getCurrentStyle(project) {
			const hosted = findFeature("hosted");
			return hosted ? hosted.getCurrentStyle(this, project) : project._currentStyle;
		}
		_serialize(options, dictionary) {
			const props = {};
			const self = this;
			const serializeFields = (fields) => {
				for (const key in fields) {
					const value = self[key];
					if (!equals(value, fields[key])) props[key] = serialize(value, options, key !== "data", dictionary);
				}
			};
			serializeFields(this._serializeFields);
			serializeFields(this._getStyleFields());
			return [this.className, props];
		}
		/**
		* Private notifier that is called whenever a change occurs in this item or
		* its sub-elements, such as Segments, Curves, Styles, etc.
		*
		* @param flags describes what exactly has changed
		*/
		_changed(flags) {
			const symbol = this._symbol;
			const cacheParent = this._parent ?? symbol;
			const project = this._project;
			if (flags & ChangeFlag.GEOMETRY) this._bounds = this._position = this._decomposed = void 0;
			else if (flags & ChangeFlag.STROKE) this._bounds = void 0;
			if (flags & ChangeFlag.MATRIX) this._globalMatrix = void 0;
			if (cacheParent && flags & (ChangeFlag.GEOMETRY | ChangeFlag.STROKE)) clearBoundsCache(cacheParent);
			if (flags & ChangeFlag.CHILDREN) clearBoundsCache(this);
			if (flags & ChangeFlag.APPEARANCE) for (let item = this; item; item = item._parent) {
				if (item._buffer) item._buffer.matrix = null;
				item._effectOutput = void 0;
				if (item._symbol && item !== this) item._symbol._changed(flags);
				if (!(item instanceof Layer) && item._textWrap) item.layer?._updateTextWrap();
			}
			const isOwner = this._getChangeOwner() === this;
			if (project) project._changed(flags, isOwner ? this : void 0);
			if (!isOwner) this._parent._changed(flags);
			if (symbol) symbol._changed(flags);
		}
		_getChangeOwner() {
			const parent = this._parent;
			return parent && !parent.children ? parent._getChangeOwner() : this;
		}
		set(props, exclude) {
			const self = this;
			if (props) {
				const prioritize = this._prioritize;
				for (const key of prioritize) {
					const value = props[key];
					if (value !== void 0 && !(exclude && key in exclude)) self[key] = value;
				}
				for (const key of Object.keys(props)) {
					const value = props[key];
					if (value !== void 0 && !(exclude && key in exclude) && !prioritize.includes(key)) self[key] = value;
				}
			}
			return this;
		}
		/**
		* Renders the item to a string, with its class name and its name, or its
		* id if it has no name.
		*/
		toString() {
			const name = this._name;
			return this.className + (name ? ` '${name}'` : ` @${this._id}`);
		}
		/**
		* The unique id of the item.
		*
		* @readonly
		*/
		get id() {
			return this._id;
		}
		/**
		* The name of the item. If the item has a name, it can be accessed by name
		* through its parent's children list.
		*
		* @example {@paperscript}
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		
		* // Set the name of the path:
		* path.name = 'example';
		*
		* // Create a group and add path to it as a child:
		* var group = new Group();
		* group.addChild(path);
		*
		* // The path can be accessed by name:
		* group.children['example'].fillColor = 'red';
		*/
		get name() {
			return this._name ?? null;
		}
		set name(name) {
			if (this._name) this._removeNamed();
			if (name === +name + "") throw new Error("Names consisting only of numbers are not supported.");
			const owner = this._getOwner();
			if (name && owner) addNamed(owner._children, owner._namedChildren, name, this);
			this._name = name || void 0;
			this._changed(ChangeFlag.ATTRIBUTE);
		}
		/**
		* The path style of the item.
		*
		* Styles set on a {@link Group} or {@link Layer} are applied to the
		* children that it contains at that moment. Items added to it later do not
		* receive them.
		*
		* @example {@paperscript}
		* // Applying several styles to an item in one go, by passing an object
		* // to its style property:
		* var circle = Path.circle({
		*     center: [80, 50],
		*     radius: 30
		* });
		* circle.style = {
		*     fillColor: 'blue',
		*     strokeColor: 'red',
		*     strokeWidth: 5
		* };
		*
		* @example {@paperscript split=true height=100}
		* // Copying the style of another item:
		* var path = Path.circle({
		*     center: [50, 50],
		*     radius: 30,
		*     fillColor: 'red'
		* });
		*
		* var path2 = Path.circle({
		*     center: new Point(180, 50),
		*     radius: 20
		* });
		*
		* // Copy the path style of path:
		* path2.style = path.style;
		*
		* @example {@paperscript}
		* // Applying the same style object to multiple items:
		* var myStyle = {
		*     fillColor: 'red',
		*     strokeColor: 'blue',
		*     strokeWidth: 4
		* };
		*
		* var path = Path.circle({
		*     center: [50, 50],
		*     radius: 30
		* });
		* path.style = myStyle;
		*
		* var path2 = Path.circle({
		*     center: new Point(150, 50),
		*     radius: 20
		* });
		* path2.style = myStyle;
		*/
		get style() {
			return this._style;
		}
		set style(style) {
			this.style.set(style);
		}
		_getStyleFields() {
			return this._style._defaults;
		}
		_getStyleDefaults() {
			return itemStyleDefaults;
		}
		_getStyles(style, key, setting) {
			return null;
		}
		/**
		* Specifies whether, and how, the item pushes aside the text of the
		* {@link AreaText} items below it in its layer: `null`, or an object with
		* `offset`, the space kept between them, and `invert`, to let the text
		* flow inside it instead. `true` sets the defaults. It is the text wrap of
		* Illustrator and InDesign; how the lines of a paragraph break, which CSS
		* calls `text-wrap`, is {@link Style#lineWrap}.
		*
		* @default null
		*
		* @example
		* var circle = Path.circle({ center: [100, 100], radius: 40 });
		* circle.textWrap = { offset: 10 };
		*/
		get textWrap() {
			const wrap = this._textWrap;
			return wrap && { ...wrap };
		}
		set textWrap(wrap) {
			if (wrap || this._textWrap) {
				this._textWrap = wrap ? {
					offset: 6,
					invert: false,
					...isPlainObject(wrap) ? wrap : null
				} : null;
				this.layer?._updateTextWrap(this);
				this._changed(Change.ATTRIBUTE);
			}
		}
		/**
		* The selection state of the item, a combination of the flags in
		* `ItemSelection`.
		*
		* @private
		*/
		get selection() {
			return this._selection;
		}
		set selection(selection) {
			if (selection !== this._selection) {
				this._selection = selection;
				const project = this._project;
				if (project) {
					project._updateSelection(this);
					project._changed(Change.ATTRIBUTE, this._getChangeOwner());
				}
			}
		}
		_changeSelection(flag, selected) {
			const selection = this._selection;
			this.selection = selected ? selection | flag : selection & ~flag;
		}
		/**
		* Specifies whether the item is selected. This will also return `true` for
		* {@link Group} items if they are partially selected, e.g. groups
		* containing selected or partially selected paths.
		*
		* Paper.js draws the visual outlines of selected items on top of your
		* project. This can be useful for debugging, as it allows you to see the
		* construction of paths, position of path curves, individual segment points
		* and bounding boxes of symbol and raster items.
		*
		* @default false
		* @see Project#selectedItems
		* @see Segment#selected
		* @see Curve#selected
		* @see SelectablePoint#selected
		*
		* @example {@paperscript}
		* // Selecting an item:
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		* path.selected = true; // Select the path
		*/
		get selected() {
			if (this._selectChildren) {
				for (const child of this._children) if (child.selected) return true;
			}
			return !!(this._selection & ItemSelection.ITEM);
		}
		set selected(selected) {
			if (this._selectChildren) for (const child of this._children) child.selected = selected;
			this._changeSelection(ItemSelection.ITEM, selected);
		}
		/**
		* Specifies whether the item and all its descendants are selected. Setting
		* it selects or deselects them all.
		*/
		get fullySelected() {
			const children = this._children;
			const selected = !!(this._selection & ItemSelection.ITEM);
			if (children && selected) {
				for (const child of children) if (!child.fullySelected) return false;
				return true;
			}
			return selected;
		}
		set fullySelected(selected) {
			const children = this._children;
			if (children) for (const child of children) child.fullySelected = selected;
			this._changeSelection(ItemSelection.ITEM, selected);
		}
		/**
		* Specifies whether the item defines a clip mask. This can only be set on
		* paths and compound paths, and only if the item is already contained
		* within a clipping group.
		*
		* @default false
		*/
		get clipMask() {
			return this._clipMask;
		}
		set clipMask(clipMask) {
			if (this._clipMask !== (clipMask = !!clipMask)) {
				this._clipMask = clipMask;
				if (clipMask) {
					this.fillColor = null;
					this.strokeColor = null;
				}
				this._changed(Change.ATTRIBUTE);
				this._parent?._changed(ChangeFlag.CLIPPING);
			}
		}
		/**
		* A plain javascript object which can be used to store
		* arbitrary data on the item.
		*
		* @example
		* var path = new Path();
		* path.data.remember = 'milk';
		*
		* @example
		* var path = new Path();
		* path.data.malcolm = new Point(20, 30);
		* console.log(path.data.malcolm.x); // 20
		*
		* @example
		* var path = new Path();
		* path.data = {
		*     home: 'Omicron Theta',
		*     found: 2338,
		*     pets: ['Spot']
		* };
		* console.log(path.data.pets.length); // 1
		*
		* @example
		* var path = new Path({
		*     data: {
		*         home: 'Omicron Theta',
		*         found: 2338,
		*         pets: ['Spot']
		*     }
		* });
		* console.log(path.data.pets.length); // 1
		*/
		get data() {
			return this._data ??= {};
		}
		set data(data) {
			this._data = data;
		}
		/**
		* {@grouptitle Position and Bounding Boxes}
		*
		* The item's position within the parent item's coordinate system. By
		* default, this is the {@link Rectangle#center} of the item's
		* {@link #bounds} rectangle.
		*
		* @example {@paperscript}
		* // Changing the position of a path:
		*
		* // Create a circle at position { x: 10, y: 10 }
		* var circle = Path.circle({
		*     center: new Point(10, 10),
		*     radius: 10,
		*     fillColor: 'red'
		* });
		*
		* // Move the circle to { x: 20, y: 20 }
		* circle.position = new Point(20, 20);
		*
		* // Move the circle 100 points to the right and 50 points down
		* circle.position += new Point(100, 50);
		*
		* @example {@paperscript split=true height=100}
		* // Changing the x coordinate of an item's position:
		*
		* // Create a circle at position { x: 20, y: 20 }
		* var circle = Path.circle({
		*     center: new Point(20, 20),
		*     radius: 10,
		*     fillColor: 'red'
		* });
		*
		* // Move the circle 100 points to the right
		* circle.position.x += 100;
		*/
		get position() {
			const { x, y } = this._position ??= this._getPositionFromBounds();
			return new LinkedPoint(x, y, this, "position");
		}
		set position(point) {
			this.translate(Point.from(point).subtract(this.position));
		}
		/**
		* Internal method used to calculate position either from pivot point or
		* bounds.
		*
		* @param bounds if provided, these bounds are used instead of calling
		*     getBounds()
		* @return the transformed pivot point or the center of the bounds
		* @private
		*/
		_getPositionFromBounds(bounds) {
			if (this._pivot) return this._matrix._transformPoint(this._pivot);
			else return (bounds ?? this.getBounds()).center.clone();
		}
		/**
		* The item's pivot point, defining the point around which all
		* transformations are hinging. This is also the reference point for
		* {@link #position}. It is specified in the coordinate system of the item's
		* parent, as {@link #position} and {@link #bounds} are, and moves along with
		* the item as it is transformed. By default, it is set to `null`, meaning
		* the {@link Rectangle#center} of the item's {@link #bounds} rectangle is
		* used as pivot.
		*
		* @default null
		*/
		get pivot() {
			const pivot = this._pivot && this._matrix._transformPoint(this._pivot);
			return pivot ? new LinkedPoint(pivot.x, pivot.y, this, "pivot") : null;
		}
		set pivot(point) {
			this._pivot = point != null ? this._matrix._inverseTransform(Point.from(point)) : null;
			this._position = void 0;
		}
		/**
		* The bounding rectangle of the item excluding stroke width.
		*/
		get bounds() {
			const { x, y, width, height } = this.getBounds();
			return new LinkedRectangle(x, y, width, height, this, "bounds");
		}
		set bounds(rectangle) {
			const rect = Rectangle.from(rectangle);
			let bounds = this.getBounds();
			const { _matrix } = this;
			const matrix = new Matrix();
			let { center } = rect;
			matrix.translate(center);
			if (rect.width !== bounds.width || rect.height !== bounds.height) {
				if (!_matrix.isInvertible()) {
					_matrix.set(_matrix._backup ?? new Matrix().translate(_matrix.translation));
					bounds = this.getBounds();
				}
				matrix.scale(bounds.width !== 0 ? rect.width / bounds.width : 1, bounds.height !== 0 ? rect.height / bounds.height : 1);
			}
			center = bounds.center;
			matrix.translate(-center.x, -center.y);
			this.transform(matrix);
		}
		/**
		* The bounding rectangle of the item including stroke width.
		*
		* Setting it fits the item's {@link #bounds} into the given rectangle minus
		* the extent of the stroke on each side, also where this extent changes
		* with the item's proportions, as with miters. A rectangle smaller than the
		* stroke itself shrinks the bounds to its center.
		*/
		get strokeBounds() {
			const { x, y, width, height } = this.getStrokeBounds();
			return new LinkedRectangle(x, y, width, height, this, "strokeBounds");
		}
		set strokeBounds(rectangle) {
			setStrokeBounds(this, Rectangle.from(rectangle));
		}
		getBounds(matrix, options) {
			return getItemBounds(this, matrix, options);
		}
		/**
		* Returns the bounding rectangle of the item including stroke width,
		* transformed by the matrix instead of the item's own matrix.
		*
		* @param [matrix] the matrix to transform the item's content by
		* @return the bounds
		*/
		getStrokeBounds(matrix) {
			return this.getBounds(matrix, { stroke: true });
		}
		/**
		* Protected method used in all the bounds getters. It loops through all the
		* children, gets their bounds and finds the bounds around all of them.
		* Subclasses override it to define calculations for the various required
		* bounding types.
		*/
		_getBounds(matrix, options) {
			const children = this._children;
			if (!children || !children.length) return new Rectangle();
			updateBoundsCache(this, options.cacheItem);
			return getCombinedBounds(children, matrix, options);
		}
		/**
		* Private method that deals with the calling of _getBounds, recursive
		* matrix concatenation and handles all the complicated caching mechanisms.
		*/
		_getCachedBounds(matrix, options, noInternal) {
			return getCachedBounds(this, matrix, options, noInternal);
		}
		/**
		* Returns the bounds of the given items in project coordinates, as if
		* they were grouped, without moving them, e.g. the bounds of the
		* selection: `Item.getBounds(project.selectedItems)`. As in groups,
		* items that aren't visible or are empty are left out.
		*
		* @option [options.stroke=false] {Boolean} include the stroke widths,
		*     as {@link Item#strokeBounds} does
		* @option [options.handle=false] {Boolean} include the handles, as
		*     {@link Item#handleBounds} does
		* @option [options.shadow=false] {Boolean} include the shadows of the
		*     items and their children
		*
		* @param items the items to get the bounds of
		* @param [options] the kind of bounds
		* @return the bounds of the items, empty if there are none
		*/
		static getBounds(items, options) {
			return getCombinedBounds(items, null, options, true).rect;
		}
		_decompose() {
			return this._applyMatrix ? null : this._decomposed ??= this._matrix.decompose();
		}
		/**
		* The current rotation angle of the item, as described by its
		* {@link #matrix}.
		* Please note that this only returns meaningful values for items with
		* {@link #applyMatrix} set to `false`, meaning they do not directly bake
		* transformations into their content.
		*/
		get rotation() {
			return this._decompose()?.rotation ?? 0;
		}
		set rotation(rotation) {
			const current = this.rotation;
			if (current != null && rotation != null) {
				const decomposed = this._decomposed;
				this.rotate(rotation - current);
				if (decomposed) {
					decomposed.rotation = rotation;
					this._decomposed = decomposed;
				}
			}
		}
		/**
		* The current scale factor of the item, as described by its
		* {@link #matrix}.
		* Please note that this only returns meaningful values for items with
		* {@link #applyMatrix} set to `false`, meaning they do not directly bake
		* transformations into their content.
		*/
		get scaling() {
			const s = this._decompose()?.scaling;
			return new LinkedPoint(s?.x ?? 1, s?.y ?? 1, this, "scaling");
		}
		set scaling(scaling) {
			const current = this.scaling;
			const value = scaling != null ? new Point(scaling) : null;
			if (value && !current.equals(value)) {
				const { rotation } = this;
				const decomposed = this._decomposed;
				const matrix = new Matrix();
				if (isZero(current.x) || isZero(current.y)) {
					matrix.translate(decomposed.translation);
					if (rotation) matrix.rotate(rotation);
					matrix.scale(value.x, value.y);
					this._matrix.set(matrix);
				} else {
					const center = this.position;
					matrix.translate(center);
					if (rotation) matrix.rotate(rotation);
					matrix.scale(value.x / current.x, value.y / current.y);
					if (rotation) matrix.rotate(-rotation);
					matrix.translate(center.negate());
					this.transform(matrix);
				}
				if (decomposed) {
					decomposed.scaling = value;
					this._decomposed = decomposed;
				}
			}
		}
		/**
		* The item's transformation matrix, defining position and dimensions in
		* relation to its parent item in which it is contained.
		*/
		get matrix() {
			return this._matrix;
		}
		set matrix(matrix) {
			this._matrix.set(matrix);
		}
		/**
		* The item's global transformation matrix in relation to the global project
		* coordinate space. Note that the view's transformations resulting from
		* zooming and panning are not factored in.
		*/
		get globalMatrix() {
			return this._getGlobalMatrix();
		}
		_getGlobalMatrix(_dontClone) {
			const parentMatrix = this._parent?._getGlobalMatrix(true);
			let matrix = this._globalMatrix;
			if (!matrix || this._parentGlobalMatrix !== parentMatrix) {
				matrix = this._globalMatrix = this._matrix.clone();
				if (parentMatrix) matrix.prepend(parentMatrix);
				this._parentGlobalMatrix = parentMatrix;
			}
			return _dontClone ? matrix : matrix.clone();
		}
		/**
		* The item's global matrix in relation to the view coordinate space. This
		* means that the view's transformations resulting from zooming and panning
		* are factored in.
		*/
		get viewMatrix() {
			return this.globalMatrix.prepend(this.view._matrix);
		}
		/**
		* Controls whether the transformations applied to the item (e.g. through
		* {@link #transform(matrix)}, {@link #rotate(angle)},
		* {@link #scale(scale)}, etc.) are stored in its {@link #matrix} property,
		* or whether they are directly applied to its contents or children (passed
		* on to the segments in {@link Path} items, the children of {@link Group}
		* items, etc.).
		*
		* @default true
		*/
		get applyMatrix() {
			return this._applyMatrix;
		}
		set applyMatrix(apply) {
			if (this._applyMatrix = this._canApplyMatrix && !!apply) transformItem(this, null, { recursively: true });
		}
		_matrixChanged() {
			if (this._applyMatrix) transformItem(this, null, {
				recursively: true,
				isDirect: true
			});
			else this._changed(Change.MATRIX);
		}
		_bakeMatrix(recursively, setApplyMatrix) {
			transformItem(this, null, {
				recursively,
				setApplyMatrix
			});
			return this._matrix.isIdentity();
		}
		/**
		* {@grouptitle Effects}
		*
		* The live effects of the item, in the order in which they apply, as the
		* instances of the {@link Effect} effects that they use. They derive what is
		* drawn from the item without changing it: drawing draws their output, and
		* {@link #previewBounds} measures it, while hit testing, {@link #bounds} and
		* {@link #strokeBounds} stay with the item itself. It is set to plain
		* objects describing them, `{ type, parameters, visible }`, with the `type`
		* of the effect. Changing the returned array directly isn't tracked, as with
		* {@link Path#segments}.
		*
		* Paper.js has these effects, and {@link Effect} creates more:
		*
		* - `offset`: offsets the paths, see {@link PathItem#offset()}, with the
		*   parameters `distance` (`0`), `join` (`'miter'`) and `miterLimit`
		*   (`10`).
		* - `outline`: outlines the strokes of the paths as filled areas next to
		*   their fills, see {@link PathItem#outline()}, following their
		*   {@link Path#strokeProfile}.
		*
		* @example {@paperscript}
		* var path = Path.star({
		*     center: view.center,
		*     points: 5,
		*     radius1: 20,
		*     radius2: 40,
		*     strokeColor: 'black',
		*     strokeWidth: 8
		* });
		* path.effects = [
		*     { type: 'offset', parameters: { distance: 10, join: 'round' } },
		*     { type: 'outline' }
		* ];
		*/
		get effects() {
			return this._effects ?? [];
		}
		set effects(effects) {
			this.removeEffects();
			if (effects?.length) this.insertEffects(0, effects);
		}
		/**
		* Adds an effect at the end of the item's effects.
		*
		* @param effect the plain object describing the effect
		* @return the added instance
		*/
		addEffect(effect) {
			return this.insertEffect(this.effects.length, effect);
		}
		/**
		* Inserts an effect into the item's effects at the given index.
		*
		* @param index the index at which to insert the effect
		* @param effect the plain object describing the effect
		* @return the inserted instance
		*/
		insertEffect(index, effect) {
			return this.insertEffects(index, [effect])[0];
		}
		/**
		* Inserts effects into the item's effects at the given index.
		*
		* @param index the index at which to insert the effects
		* @param effects the plain objects describing the effects
		* @return the inserted instances
		*/
		insertEffects(index, effects) {
			return getFeature("effects").insertEffects(this, index, effects);
		}
		/**
		* Removes the effect at the given index from the item's effects.
		*
		* @param index the index of the effect to remove
		* @return the removed instance, or `null`
		*/
		removeEffect(index) {
			return this.removeEffects(index, index + 1)[0] ?? null;
		}
		/**
		* Removes the effects from the start index to the end index from the item's
		* effects, or all of them.
		*
		* @param [start=0] the index of the first effect to remove
		* @param [end=effects.length] the index after the last one
		* @return the removed instances
		*/
		removeEffects(start = 0, end) {
			return findFeature("effects")?.removeEffects(this, start, end) ?? [];
		}
		_hasEffects() {
			return !!this._effects?.some((instance) => instance._visible);
		}
		/**
		* Returns what the item's visible effects make of it, in the item's own
		* coordinates, outside of the scene graph, or `null` if it has none. It is
		* kept until the item, its content, its effects or the registered effects
		* change, so changing it isn't tracked.
		*
		* @return the output of the effects
		*/
		getEffectOutput() {
			return this._hasEffects() ? getFeature("effects").getEffectOutput(this) : null;
		}
		_applyEffects(art) {
			let output = null;
			for (const instance of this._effects ?? []) {
				const { effect } = instance;
				const onApply = effect?.onApply;
				if (instance._visible && onApply) {
					output ??= art;
					output = onApply.call(instance, {
						art: output,
						item: this
					}) || output;
				}
			}
			return output;
		}
		/**
		* The bounds of what the item looks like with its effects and shadows, in
		* the coordinate space of its parent: of their output with its strokes and
		* shadows, or of its children's with their effects, and its stroke bounds
		* and shadows without them, as Illustrator's "Use Preview Bounds".
		*/
		get previewBounds() {
			return this.getPreviewBounds();
		}
		/**
		* Returns the bounds of what the item looks like with its effects, as
		* {@link #previewBounds}, in the coordinate space that the matrix maps to.
		*
		* @param matrix the matrix to transform the bounds with
		*/
		getPreviewBounds(matrix) {
			return findFeature("effects")?.getPreviewBounds(this, matrix) ?? this.getBounds(matrix, {
				stroke: true,
				shadow: true
			});
		}
		/**
		* {@grouptitle Project Hierarchy}
		* The project that this item belongs to.
		*/
		get project() {
			return this._project;
		}
		_setProject(project, installEvents) {
			const hosting = this._project?._hosting;
			const isLeaving = !!hosting?.leave(this, project);
			if (this._project !== project) {
				this._project = project;
				const children = this._children;
				if (children) for (const child of children) child._setProject(project);
			}
			if (installEvents) this._installEvents(true);
			if (isLeaving) hosting.arrive(this, project);
		}
		/**
		* The view that this item belongs to.
		*/
		get view() {
			return this._project.view;
		}
		/**
		* The scope that this item belongs to, through its project.
		*/
		get scope() {
			return this._project._scope;
		}
		_installEvents(install) {
			super._installEvents(install);
			if (this._selection) this._project._updateSelection(this, !install);
			if (this._textWrap) this.layer?._updateTextWrap(this, !install);
			const children = this._children;
			if (children) for (const child of children) child._installEvents(install);
		}
		/**
		* The layer that this item is contained within.
		*/
		get layer() {
			let parent = this;
			while (parent = parent._parent) if (parent instanceof Layer) return parent;
			return null;
		}
		/**
		* The item that this item is contained within.
		*
		* @example
		* var path = new Path();
		*
		* // New items are placed in the active layer:
		* console.log(path.parent == project.activeLayer); // true
		*
		* var group = new Group();
		* group.addChild(path);
		*
		* // Now the parent of the path has become the group:
		* console.log(path.parent == group); // true
		*
		* @example // Setting the parent of the item to another item
		* var path = new Path();
		*
		* // New items are placed in the active layer:
		* console.log(path.parent == project.activeLayer); // true
		*
		* var group = new Group();
		* path.parent = group;
		*
		* // Now the parent of the path has become the group:
		* console.log(path.parent == group); // true
		*
		* // The path is now contained in the children list of group:
		* console.log(group.children[0] == path); // true
		*
		* @example // Setting the parent of an item in the constructor
		* var group = new Group();
		*
		* var path = new Path({
		*     parent: group
		* });
		*
		* // The parent of the path is the group:
		* console.log(path.parent == group); // true
		*
		* // The path is contained in the children list of group:
		* console.log(group.children[0] == path); // true
		*/
		get parent() {
			return this._parent;
		}
		set parent(item) {
			item.addChild(this);
		}
		/**
		* Private helper to return the owner, either the parent, or the project
		* for top-level layers. See Layer#_getOwner()
		*/
		_getOwner() {
			return this._parent;
		}
		/**
		* The children items contained within this item. Items that define a
		* {@link #name} can also be accessed by name.
		*
		* Only {@link Group}, {@link Layer} and {@link CompoundPath} items can have
		* children. On all other items, such as {@link Path}, {@link Shape},
		* {@link Raster}, {@link SymbolItem} and {@link PointText}, `children` is
		* `undefined`.
		*
		* <b>Please note:</b> The children array should not be modified directly
		* using array functions. To remove single items from the children list, use
		* {@link Item#remove()}, to remove all items from the children list, use
		* {@link Item#removeChildren()}. To add items to the children list, use
		* {@link Item#addChild(item)} or {@link Item#insertChild(index,item)}.
		*
		* @example {@paperscript}
		* // Accessing items in the children array:
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		*
		* // Create a group and move the path into it:
		* var group = new Group();
		* group.addChild(path);
		*
		* // Access the path through the group's children array:
		* group.children[0].fillColor = 'red';
		*
		* @example {@paperscript}
		* // Accessing children by name:
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		* // Set the name of the path:
		* path.name = 'example';
		*
		* // Create a group and move the path into it:
		* var group = new Group();
		* group.addChild(path);
		*
		* // The path can be accessed by name:
		* group.children['example'].fillColor = 'orange';
		*
		* @example {@paperscript}
		* // Passing an array of items to item.children:
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		*
		* var group = new Group();
		* group.children = [path];
		*
		* // The path is the first child of the group:
		* group.firstChild.fillColor = 'green';
		*/
		get children() {
			return this._children ?? null;
		}
		set children(items) {
			this.removeChildren();
			this.addChildren(items);
		}
		/**
		* The first item contained within this item. This is a shortcut for
		* accessing `item.children[0]`.
		*/
		get firstChild() {
			return this._children?.[0] ?? null;
		}
		/**
		* The last item contained within this item. This is a shortcut for
		* accessing `item.children[item.children.length - 1]`.
		*/
		get lastChild() {
			return this._children?.[this._children.length - 1] ?? null;
		}
		/**
		* The next item on the same level as this item.
		*/
		get nextSibling() {
			return this._getOwner()?._children[this._index + 1] ?? null;
		}
		/**
		* The previous item on the same level as this item.
		*/
		get previousSibling() {
			return this._getOwner()?._children[this._index - 1] ?? null;
		}
		/**
		* The index of this item within the list of its parent's children.
		*/
		get index() {
			return this._index;
		}
		set index(index) {
			const parent = this._parent;
			const children = parent?._children;
			if (children) parent.insertChildren(index in children ? index : void 0, [this]);
		}
		equals(item) {
			return item === this || item && this.className === item.className && this._style.equals(item._style) && this._matrix.equals(item._matrix) && this._locked === item._locked && this._visible === item._visible && this._blendMode === item._blendMode && this._opacity === item._opacity && this._clipMask === item._clipMask && this._guide === item._guide && equals(this._textWrap, item._textWrap) && this._equals(item) || false;
		}
		/**
		* A private helper for #equals(), to be overridden in sub-classes. When it
		* is called, item is always defined, of the same class as `this` and has
		* equal general state attributes such as matrix, style, opacity, etc.
		*/
		_equals(item) {
			return equals(this._children, item._children);
		}
		/**
		* Clones the item within the same project and places the copy above the
		* item.
		*
		* @option [options.insert=true] {Boolean} specifies whether the copy
		*     should be inserted into the scene graph. When set to `true`, it is
		*     inserted above the original
		* @option [options.deep=true] {Boolean} specifies whether the item's
		*     children should also be cloned
		*
		* @param [options={ insert: true, deep: true }]
		*
		* @return the newly cloned item
		* @chainable
		*
		* @example {@paperscript}
		* // Cloning items:
		* var circle = Path.circle({
		*     center: [50, 50],
		*     radius: 10,
		*     fillColor: 'red'
		* });
		*
		* // Make 20 copies of the circle:
		* for (var i = 0; i < 20; i++) {
		*     var copy = circle.clone();
		*
		*     // Distribute the copies horizontally, so we can see them:
		*     copy.position.x += i * copy.bounds.width;
		* }
		*/
		clone(options) {
			return this._project?._hosting ? getFeature("hosted").whileEntering(() => this._clone(options)) : this._clone(options);
		}
		_clone(options) {
			const copy = new this.constructor(Item.NO_INSERT);
			const children = this._children;
			const { insert = getScope().settings.insertItems, deep = true } = typeof options === "boolean" ? { insert: options } : options ?? {};
			if (children) copy.copyAttributes(this);
			if (!children || deep) copy.copyContent(this);
			if (!children) copy.copyAttributes(this);
			if (insert) copy.insertAbove(this);
			let name = this._name;
			const parent = this._parent;
			if (name && parent) {
				const siblings = parent._children;
				const original = name;
				let i = 1;
				while (siblings[name]) name = original + " " + i++;
				if (name !== original) copy.name = name;
			}
			return copy;
		}
		/**
		* Copies the content of the specified item over to this item.
		*
		* @param source the item to copy the content from, of the same class as
		*     this item, as which subclasses read it
		*/
		copyContent(source) {
			const children = source._children;
			if (children) for (const child of children) this.addChild(child.clone(false));
		}
		/**
		* Copies all attributes of the specified item over to this item. This
		* includes its style, visibility, matrix, pivot, blend-mode, opacity,
		* selection state, data, name, etc.
		*
		* @param source the item to copy the attributes from
		* @param excludeMatrix whether to exclude the transformation
		* matrix when copying all attributes
		*/
		copyAttributes(source, excludeMatrix) {
			this.style = source._style;
			for (const key of this._attributes) if (Object.hasOwn(source, key)) this[key] = source[key];
			if (!excludeMatrix) setMatrix(this._matrix._values, ...source._matrix._values);
			this.applyMatrix = source._applyMatrix;
			this.pivot = source.pivot;
			this.selection = source._selection;
			const data = source._data;
			const name = source._name;
			const effects = source._effects;
			this._data = data ? clone(data) : null;
			if (name) this.name = name;
			this.effects = effects?.map((instance) => instance._getProps()) ?? null;
			source._project?._hosting?.copied(this, this._project);
		}
		_combineAppearance(item) {
			this.opacity = this._opacity * item._opacity;
			this.visible = this._visible && item._visible;
			this.locked = this._locked || item._locked;
			this.guide = this._guide || item._guide;
			if (item._blendMode !== "normal") this.blendMode = item._blendMode;
			this.clipMask = item._clipMask;
			this.selected = item.selected;
			if (item._data) this._data = clone(item._data);
			if (item._name) this.name = item._name;
		}
		/**
		* Expands the item into plain items that draw the same, and replaces it
		* with them, as Illustrator's Expand and Expand Appearance do: effects are
		* applied, symbol items embedded, see {@link SymbolItem#embed()}, and
		* shapes turned into paths, through all the item's descendants. Text and
		* rasters stay as they are, as do gradients. Layers can't be replaced, so
		* they keep their own effects, and expand their children.
		*
		* @option [options.strokes=false] {Boolean} whether to outline the strokes
		*     of paths as filled areas next to their fills, dashed strokes as their
		*     dashes, see {@link PathItem#outline()}
		* @option [options.fills=false] {Boolean} whether to expand pattern fills
		*     into the pattern's tiles, clipped by their paths
		*
		* @param options the expand options
		* @return the item that replaces the item, or the item itself if nothing
		*     replaces it. An item that has no parent isn't replaced, and the
		*     result isn't inserted
		*
		* @example {@paperscript}
		* var path = Path.star({
		*     center: view.center,
		*     points: 5,
		*     radius1: 20,
		*     radius2: 40,
		*     fillColor: 'yellow',
		*     strokeColor: 'black',
		*     strokeWidth: 8,
		*     dashArray: [10, 4]
		* });
		* // Replace the path with its fill and the outlines of its dashes:
		* var result = path.expand({ strokes: true });
		* result.lastChild.selected = true;
		*/
		expand(options) {
			const result = expandItem(this, options ?? {});
			if (result !== this) this.replaceWith(result);
			return result;
		}
		/**
		* Rasterizes the item into a newly created Raster object. The item itself
		* is not removed after rasterization.
		*
		* @option [options.resolution=view.resolution] {Number} the desired
		*     resolution to be used when rasterizing, in pixels per inch (DPI). If
		*     not specified, the value of `view.resolution` is used by default.
		* @option [options.raster=null] {Raster} specifies a raster to be reused
		*     when rasterizing. If the raster has the desired size already, then the
		*     underlying canvas is reused and no new memory needs to be allocated.
		*     If no raster is provided, a new raster item is created and returned
		*     instead.
		* @option [options.insert=true] {Boolean} specifies whether the raster
		*     should be inserted into the scene graph. When set to `true`, it is
		*     inserted above the rasterized item.
		*
		* @param [options={}] the rasterization options
		* @return the reused raster or the newly created raster item
		*
		* @example {@paperscript}
		* // Rasterizing an item:
		* var circle = Path.circle({
		*     center: [50, 50],
		*     radius: 5,
		*     fillColor: 'red'
		* });
		*
		* // Create a rasterized version of the path:
		* var raster = circle.rasterize();
		*
		* // Move it 100pt to the right:
		* raster.position.x += 100;
		*
		* // Scale the path and the raster by 300%, so we can compare them:
		* circle.scale(5);
		* raster.scale(5);
		*/
		rasterize(options = {}) {
			return getFeature("raster").rasterizeItem(this, options);
		}
		/**
		* {@grouptitle Geometric Tests}
		*
		* Checks whether the item's geometry contains the given point.
		*
		* @example {@paperscript}
		* // Click within and outside the star below:
		*
		* // Create a star shaped path:
		* var path = Path.star({
		*     center: [50, 50],
		*     points: 12,
		*     radius1: 20,
		*     radius2: 40,
		*     fillColor: 'black'
		* });
		*
		* // Whenever the user presses the mouse:
		* function onMouseDown(event) {
		*     // If the position of the mouse is within the path,
		*     // set its fill color to red, otherwise set it to
		*     // black:
		*     if (path.contains(event.point)) {
		*         path.fillColor = 'red';
		*     } else {
		*         path.fillColor = 'black';
		*     }
		* }
		*
		* @param point the point to check for
		*/
		contains(point, y) {
			const matrix = this._matrix;
			return matrix.isInvertible() && !!this._contains(matrix._inverseTransform(Point.from(point, y)));
		}
		_contains(point) {
			const children = this._children;
			if (children) {
				for (let i = children.length - 1; i >= 0; i--) if (children[i].contains(point)) return true;
				return false;
			}
			return point.isInside(this.internalBounds);
		}
		/**
		* Checks whether the item's bounds lie fully inside the given rectangle.
		*
		* @param rect the rectangle to check against
		* @return {@true if the item lies inside the rectangle}
		*/
		isInside(rect) {
			return Rectangle.from(rect).contains(this.getBounds());
		}
		_asPathItem() {
			return Path.rectangle({
				rectangle: this.internalBounds,
				applyMatrix: false,
				matrix: this._matrix,
				insert: false
			});
		}
		/**
		* Checks whether the item overlaps with the given item: whether their
		* outlines cross, or one contains the other, as
		* {@link Rectangle#intersects(rect)} does for rectangles. Items other than
		* paths and shapes are checked through their bounds. To only check whether
		* outlines cross, use {@link PathItem#getIntersections(path)}.
		*
		* @param item the item to check against
		* @return {@true if the items overlap}
		*/
		intersects(item, _matrix) {
			return item instanceof Item && intersectsItem(this, item, _matrix);
		}
		/**
		* {@grouptitle Hit-testing, Fetching and Matching Items}
		*
		* Performs a hit-test on the item and its children (if it is a {@link
		* Group} or {@link Layer}) at the location of the specified point,
		* returning the first found hit.
		*
		* The options object allows you to control the specifics of the hit-test.
		* Without options, `fill`, `stroke` and `segments` are hit-tested. As soon
		* as an options object is passed, only the hit-tests that it sets to `true`
		* are performed. It may contain a combination of the following values:
		*
		* @option [options.tolerance={@link PaperScope#settings}.hitTolerance]
		*     {Number} the tolerance of the hit-test, in project coordinates
		* @option options.class {Function} only hit-test against a specific item
		*     class, or any of its sub-classes, by providing the constructor
		*     function against which an `instanceof` check is performed:
		*     {@values  Group, Layer, Path, CompoundPath, Shape, Raster,
		*     SymbolItem, PointText, ...}
		* @option options.match {Function} a match function to be called for each
		*     found hit result: Return `true` to return the result, `false` to keep
		*     searching
		* @option options.fill {Boolean} hit-test the fill of items
		* @option options.stroke {Boolean} hit-test the stroke of path items,
		*     taking into account the setting of stroke color and width
		* @option options.segments {Boolean} hit-test for {@link Segment#point} of
		*     {@link Path} items
		* @option options.curves {Boolean} hit-test the curves of path items,
		*     without taking the stroke color or width into account
		* @option options.handles {Boolean} hit-test for the handles ({@link
		*     Segment#handleIn} / {@link Segment#handleOut}) of path segments.
		* @option options.ends {Boolean} only hit-test for the first or last
		*     segment points of open path items
		* @option options.position {Boolean} hit-test the {@link Item#position} of
		*     items, which depends on the setting of {@link Item#pivot}
		* @option options.center {Boolean} hit-test the {@link Rectangle#center} of
		*     the bounding rectangle of items ({@link Item#bounds})
		* @option options.bounds {Boolean} hit-test the corners and side-centers of
		*     the bounding rectangle of items ({@link Item#bounds})
		* @option options.guides {Boolean} only hit-test items that have {@link
		*     Item#guide} set to `true`
		* @option options.selected {Boolean} only hit selected items
		*
		* @param point the point where the hit-test should be performed
		*     (in global coordinates system).
		* @param [options={ fill: true, stroke: true, segments: true,
		*     tolerance: settings.hitTolerance }]
		* @return a hit result object describing what exactly was hit
		*     or `null` if nothing was hit
		*/
		hitTest(point, options) {
			return hitTest(this, point, options);
		}
		/**
		* Performs a hit-test on the item and its children (if it is a {@link
		* Group} or {@link Layer}) at the location of the specified point,
		* returning all found hits.
		*
		* The options object allows you to control the specifics of the hit-
		* test. See {@link #hitTest(point[, options])} for a list of all options.
		*
		* @param point the point where the hit-test should be performed
		*     (in global coordinates system).
		* @param [options={ fill: true, stroke: true, segments: true,
		*     tolerance: settings.hitTolerance }]
		* @return hit result objects for all hits, describing what
		*     exactly was hit, or an empty array if nothing was hit
		* @see #hitTest(point[, options])
		*/
		hitTestAll(point, options) {
			return hitTestAll(this, point, options);
		}
		_hitTestChildren(point, options, viewMatrix, _exclude) {
			return hitTestChildren(this, point, options, viewMatrix, _exclude);
		}
		_hitTest(point, options, parentViewMatrix) {
			return hitTestItem(this, point, options, parentViewMatrix);
		}
		_hitTestSelf(point, options, _viewMatrix, _strokeMatrix) {
			return options.fill && this.fillColor && this._contains(point) ? new HitResult("fill", this) : null;
		}
		matches(name, compare) {
			return matchItem(this, name, compare);
		}
		/**
		* Fetch the descendants (children or children of children) of this item
		* that match the properties in the specified object. Extended matching is
		* possible by providing a compare function or regular expression. Matching
		* points, colors only work as a comparison of the full object, not partial
		* matching (e.g. only providing the x-coordinate to match all points with
		* that x-value). Partial matching does work for {@link Item#data}.
		*
		* Matching items against a rectangular area is also possible, by setting
		* either `options.inside` or `options.overlapping` to a rectangle
		* describing the area in which the items either have to be fully or partly
		* contained.
		*
		* See {@link Project#getItems(options)} for a selection of illustrated
		* examples.
		*
		* @option [options.recursive=true] {Boolean} whether to loop recursively
		*     through all children, or stop at the current level
		* @option options.match {Function} a match function to be called for each
		*     item, allowing the definition of more flexible item checks that are
		*     not bound to properties. If no other match properties are defined,
		*     this function can also be passed instead of the `options` object
		* @option options.class {Function} the constructor function of the item
		*     type to match against
		* @option options.inside {Rectangle} the rectangle in which the items need
		*     to be fully contained
		* @option options.overlapping {Rectangle} the rectangle with which the
		*     items need to at least partly overlap
		*
		* @param options the criteria to match against
		* @return the list of matching descendant items, in their
		*     stacking order from bottom to top, with each item listed before its
		*     own descendants
		* @see #matches(options)
		*/
		getItems(options) {
			return getItems(this, options, this._matrix);
		}
		/**
		* Fetch the first descendant (child or child of child) of this item
		* that matches the properties in the specified object.
		* Extended matching is possible by providing a compare function or
		* regular expression. Matching points, colors only work as a comparison
		* of the full object, not partial matching (e.g. only providing the
		* x-coordinate to match all points with that x-value). Partial matching
		* does work for {@link Item#data}.
		* See {@link Project#getItems(options)} for a selection of illustrated
		* examples.
		*
		* @param options the criteria to match against
		* @return the first descendant item matching the given criteria
		* @see #getItems(options)
		*/
		getItem(options) {
			return getItems(this, options, this._matrix, true)[0] ?? null;
		}
		/**
		* Imports (deserializes) the stored JSON data into this item. If the data
		* describes an item of the same class or a parent class of the item, the
		* data is imported into the item itself. If not, the imported item is added
		* to this item's {@link Item#children} list. Note that not all type of
		* items can have children. In hosted projects, references to the
		* definitions of the host import as these definitions, see
		* {@link Project#host}.
		*
		* @param json the JSON data to import from
		*/
		importJSON(json) {
			const data = typeof json === "string" ? JSON.parse(json) : json;
			const props = data?.[0] === this.className && data[1];
			if (isPlainObject(props)) {
				const item = new this.constructor(Item.NO_INSERT);
				const fields = {
					...this._serializeFields,
					...this._getStyleFields()
				};
				const defaults = {};
				const self = this;
				const other = item;
				for (const key in fields) if (!(key in props) && !equals(self[key], other[key])) defaults[key] = other[key];
				this.set(defaults);
			}
			const hosting = this._project._hosting;
			const res = importJSON(data, this, hosting && ((key) => hosting.getDefinition(key)));
			return res !== this ? this.addChild(res) : res;
		}
		/**
		* Exports the item with its content and child items as an SVG DOM. With
		* `options.bounds` or `options.matrix`, the item is wrapped in an `<svg>`
		* element sized to the bounds, as {@link Project#exportSVG(options)} does.
		*
		* @option [options.bounds] {String|Rectangle} the bounds of the area to
		*     export, either as a string ({@values 'view', 'content'}), or a
		*     {@link Rectangle} object: `'view'` uses the view bounds,
		*     `'content'` uses the stroke bounds of the item
		* @option [options.matrix] {Matrix} the matrix with which to transform the
		*     exported content: If `options.bounds` is set to `'view'`,
		*     `paper.view.matrix` is used, for all other settings of
		*     `options.bounds` the identity matrix is used.
		* @option [options.asString=false] {Boolean} whether a SVG node or a
		*     `String` is to be returned
		* @option [options.precision=5] {Number} the amount of fractional digits in
		*     numbers used in SVG data
		* @option [options.matchShapes=false] {Boolean} whether path items should
		*     be converted to SVG shape items (rect, circle, ellipse,
		*     line, polyline, polygon), if their geometries match
		* @option [options.embedImages=true] {Boolean} whether raster images should
		*     be embedded as base64 data inlined in the xlink:href attribute, or
		*     kept as a link to their external URL.
		* @option [options.reuseImages=false] {Boolean} whether raster images with
		*     the same content should only be exported once into the `<defs>`
		*     element, and placed through `<use>` elements referencing it
		* @option [options.idPrefix=''] {String} a prefix for the ids generated
		*     for definitions such as gradients, clip paths and symbols, to keep
		*     them unique when several exported SVGs are placed in one document
		* @option [options.reduceAttributes=true] {Boolean} whether to only include
		*     style attributes in the SVG output that differ from their parents,
		*     or to always include them (much faster but leading to redundancies).
		* @option [options.processNode] {Function} the function to process the
		*     SVG node made for each exported item, receiving an object with the
		*     `item` and its `node`: It can change the node, e.g. to add attributes
		*     that Paper.js doesn't export, or return a node to replace it with. It
		*     is called before the item's name, style, visibility and data are set
		*     on the node, which replace attributes of the same names.
		*
		* @param [options] the export options
		* @return the item converted to an SVG node or a `String`, depending on
		*     `options.asString`
		*/
		exportSVG(options) {
			return getFeature("svg").exportItemSVG(this, options);
		}
		/**
		* Converts the provided SVG content into Paper.js items and adds them to
		* this item's children list. Note that the item is not cleared first.
		* You can call {@link Item#removeChildren()} to do so.
		*
		* `<symbol>` elements are imported as {@link SymbolDefinition} items, and
		* the `<use>` elements that place them as {@link SymbolItem} items. The
		* styles that `<use>` elements inherit don't reach the symbols' content.
		*
		* The layers in SVG content that Paper.js exported come back as
		* {@link Layer} items inside the imported group. To make them the layers
		* of a project again, import the content with
		* {@link Project#importSVG(svg)}.
		*
		* To load SVG from a URL or a file, see {@link #loadSVG(source)}.
		*
		* @option [options.expandShapes=false] {Boolean} whether imported shape
		*     items should be expanded to path items
		* @option [options.crossOrigin] {String} the {@link Raster#crossOrigin}
		*     value of the rasters created for `<image>` elements, to load their
		*     images with CORS
		* @option [options.fetchImages=true] {Boolean} whether `<image>` elements
		*     that link to files or URLs are imported, loading their images: Turn
		*     it off for untrusted SVG on servers, which could otherwise read local
		*     files and make requests. Images inlined as `data:` URLs are always
		*     imported
		* @option [options.insert=true] {Boolean} whether the imported items should
		*     be added to the item that `importSVG()` is called on
		* @option [options.applyMatrix={@link PaperScope#settings}.applyMatrix]
		*     {Boolean} whether the imported items should have their transformation
		*     matrices applied to their contents or not
		* @option [options.processItem] {Function} the function to process the
		*     item made for each imported SVG element, receiving an object with
		*     the `item` and its `node`: It can read attributes that Paper.js
		*     doesn't import, or return an item to replace it with. It is called
		*     after the element's attributes and data are applied to the item, so
		*     it can extend `item.data`. A replacement item doesn't receive them:
		*     copy them over from `item` as needed.
		*
		* @param svg the SVG content to import, either as a SVG DOM node, a string
		*     containing SVG content, or the id of an SVG element in the document
		* @param [options] the import options
		* @return the newly created Paper.js item containing the converted
		*     SVG content
		*/
		importSVG(svg, options) {
			return getFeature("svg").importSVG(svg, options, this);
		}
		/**
		* Loads SVG from a URL or a file, and imports it as
		* {@link #importSVG(svg)} does, with the same options.
		*
		* URLs are fetched as they are, so validate URLs that come from untrusted
		* sources first, especially on servers, where they could reach internal
		* addresses.
		*
		* @param source the URL of the SVG file to fetch, or a `File` to read,
		*     e.g. from a file input
		* @param [options] the import options, see {@link #importSVG(svg)}
		* @return a promise of the imported item
		*/
		async loadSVG(source, options) {
			return await getFeature("svg").loadSVG(source, options, this);
		}
		/**
		* {@grouptitle Hierarchy Operations}
		*
		* Adds the specified item as a child of this item at the end of its
		* {@link #children}  list. You can use this function for groups, compound
		* paths and layers.
		*
		* @param item the item to be added as a child
		* @return the added item, or `null` if adding was not possible
		*/
		addChild(item) {
			return this.insertChild(void 0, item);
		}
		/**
		* Inserts the specified item as a child of this item at the specified index
		* in its {@link #children} list. You can use this function for groups,
		* compound paths and layers.
		*
		* @param index the index at which to insert the item
		* @param item the item to be inserted as a child
		* @return the inserted item, or `null` if inserting was not possible
		*/
		insertChild(index, item) {
			return (item ? this.insertChildren(index, [item]) : null)?.[0] ?? null;
		}
		/**
		* Adds the specified items as children of this item at the end of its
		* children list. You can use this function for groups, compound paths and
		* layers.
		*
		* @param items the items to be added as children
		* @return the added items, or `null` if adding was not possible
		*/
		addChildren(items) {
			return this.insertChildren(this._children.length, items);
		}
		/**
		* Inserts the specified items as children of this item at the specified
		* index in its {@link #children} list. You can use this function for
		* groups, compound paths and layers.
		*
		* @param index the index at which to insert the items
		* @param items the items to be inserted as children
		* @return the inserted items, or `null` if inserting was not
		*     possible
		*/
		insertChildren(index, items) {
			const hosted = findFeature("hosted");
			return hosted ? hosted.insert(this, items, () => this._insertChildren(index, items)) : this._insertChildren(index, items);
		}
		_insertChildren(index, items) {
			const children = this._children;
			if (children && items?.length > 0) {
				const list = Array.from(items);
				const inserted = /* @__PURE__ */ new Set();
				for (let i = list.length - 1; i >= 0; i--) {
					const item = list[i];
					if (!item || inserted.has(item) || item === this || this.isDescendant(item)) list.splice(i, 1);
					else {
						item._remove(false, true);
						inserted.add(item);
					}
				}
				if (!list.length) return null;
				splice(children, list, index, 0);
				const project = this._project;
				const notifySelf = project._changes;
				for (const item of list) {
					const name = item._name;
					item._parent = this;
					item._setProject(project, true);
					if (name) item.name = name;
					if (notifySelf) item._changed(Change.INSERTION);
				}
				this._changed(Change.CHILDREN);
				return list;
			}
			return null;
		}
		_insertItem(index, item, _created) {
			return this.insertChild(index, item);
		}
		/**
		* Private helper method used by {@link #insertAbove(item)} and
		* {@link #insertBelow(item)}, to insert this item in relation to a
		* specified other item.
		*
		* @param item the item in relation to which which it should be
		*     inserted
		* @param offset the offset at which the item should be inserted
		* @return the inserted item, or `null` if inserting was not possible
		*/
		_insertAt(item, offset) {
			const owner = item?._getOwner();
			if (item !== this && owner) {
				this._remove(false, true);
				owner._insertItem(item._index + offset, this);
				return this;
			}
			return null;
		}
		/**
		* Inserts this item above the specified item.
		*
		* @param item the item above which it should be inserted
		* @return the inserted item, or `null` if inserting was not possible
		*/
		insertAbove(item) {
			return this._insertAt(item, 1);
		}
		/**
		* Inserts this item below the specified item.
		*
		* @param item the item below which it should be inserted
		* @return the inserted item, or `null` if inserting was not possible
		*/
		insertBelow(item) {
			return this._insertAt(item, 0);
		}
		/**
		* Sends this item to the back of all other items within the same parent.
		*/
		sendToBack() {
			return this._getOwner()?._insertItem(0, this) ?? null;
		}
		/**
		* Brings this item to the front of all other items within the same parent.
		*/
		bringToFront() {
			return this._getOwner()?._insertItem(void 0, this) ?? null;
		}
		/**
		* Adds it to the specified owner, which can be either an {@link Item} or a
		* {@link Project}.
		*
		* @param owner the item or project to
		* add the item to
		* @return the item itself, if it was successfully added
		* @chainable
		*/
		addTo(owner) {
			return owner._insertItem(void 0, this);
		}
		/**
		* Clones the item and adds it to the specified owner, which can be either
		* an {@link Item} or a {@link Project}.
		*
		* @param owner the item or project to
		* copy the item to
		* @return the new copy of the item, if it was successfully added
		* @chainable
		*/
		copyTo(owner) {
			return this.clone(false).addTo(owner);
		}
		/**
		* If this is a group, layer or compound-path with only one child-item,
		* the child-item is moved outside and the parent is erased. Otherwise, the
		* item itself is returned unmodified.
		*
		* @param [options] the options passed on to {@link
		*     Path#reduce(options)}
		* @return the reduced item
		*/
		reduce(options) {
			const children = this._children;
			if (children?.length === 1) {
				transformItem(this, null, { setApplyMatrix: true });
				const child = children[0].reduce(options);
				if (this._parent) {
					child.insertAbove(this);
					this.remove();
				} else child.remove();
				return child;
			}
			return this;
		}
		/**
		* Removes the item from its parent's named children list.
		*/
		_removeNamed() {
			const owner = this._getOwner();
			if (owner) removeNamed(owner._children, owner._namedChildren, this._name, this);
		}
		/**
		* Removes the item from its parent's children list.
		*/
		_remove(notifySelf, notifyParent) {
			const owner = this._getOwner();
			const project = this._project;
			const index = this._index;
			this._style?._dispose();
			if (owner) {
				if (this._name) this._removeNamed();
				this._installEvents(false);
				if (notifySelf && project._changes) this._changed(Change.INSERTION);
				if (index != null) {
					if (project._activeLayer === this) project._activeLayer = this.nextSibling ?? this.previousSibling;
					splice(owner._children, null, index, 1);
				}
				if (notifyParent) owner._changed(Change.CHILDREN, this);
				this._parent = null;
				return true;
			}
			return false;
		}
		/**
		* Removes the item and all its children from the project. The item is not
		* destroyed and can be inserted again after removal.
		*
		* @return {@true if the item was removed}
		*/
		remove() {
			return this._remove(true, true);
		}
		/**
		* Replaces this item with the provided new items which will take its place
		* in the project hierarchy instead, in the given order. This also ungroups
		* a group, e.g. `group.replaceWith(...group.children)`, but note that the
		* items keep their own matrices, see {@link Group#ungroup()}.
		*
		* @param items the items that will replace this item
		* @return {@true if the item was replaced}
		*/
		replaceWith(...items) {
			let ok = items[0];
			for (let i = 0, l = items.length; i < l && ok; i++) ok = items[i] && items[i].insertBelow(this);
			if (ok) this.remove();
			return !!ok;
		}
		removeChildren(start = 0, end) {
			const children = this._children;
			if (!children) return null;
			const removed = splice(children, null, start, (end ?? children.length) - start);
			for (let i = removed.length - 1; i >= 0; i--) removed[i]._remove(true, false);
			if (removed.length > 0) this._changed(Change.CHILDREN);
			return removed;
		}
		/**
		* Removes all of the item's {@link #children} (if any), as
		* {@link #removeChildren()} does.
		*
		* @return an array containing the removed items
		*/
		clear() {
			return this.removeChildren();
		}
		/**
		* Reverses the order of the item's children.
		*/
		reverseChildren() {
			const children = this._children;
			if (children) {
				children.reverse();
				for (let i = 0, l = children.length; i < l; i++) children[i]._index = i;
				this._changed(Change.CHILDREN);
				this._project?._hosting?.reordered(this);
			}
		}
		/**
		* {@grouptitle Tests}
		* Specifies whether the item has any content or not. The meaning of what
		* content is differs from type to type. For example, a {@link Group} with
		* no children, a {@link TextItem} with no text content and a {@link Path}
		* with no segments all are considered empty.
		*
		* @param [recursively=false] whether an item with children should be
		* considered empty if all its descendants are empty
		*/
		isEmpty(recursively) {
			const children = this._children;
			const numChildren = children?.length ?? 0;
			if (recursively) {
				for (let i = 0; i < numChildren; i++) if (!children[i].isEmpty(recursively)) return false;
				return true;
			}
			return !numChildren;
		}
		/**
		* Checks whether the item is editable.
		*
		* @return {@true when neither the item, nor its parents are
		* locked or hidden}
		*/
		isEditable() {
			let item = this;
			while (item) {
				if (!item._visible || item._locked) return false;
				item = item._parent;
			}
			return true;
		}
		/**
		* {@grouptitle Style Tests}
		*
		* Checks whether the item has a visible fill, a fill color with an alpha
		* above 0. Hit-tests also hit transparent fills, see {@link #hitTest}.
		*
		* @return {@true if the item has a visible fill}
		*/
		hasFill() {
			return this.style.hasFill();
		}
		/**
		* Checks whether the item has a stroke.
		*
		* @return {@true if the item has a stroke}
		*/
		hasStroke() {
			return this.style.hasStroke();
		}
		/**
		* Checks whether the item has a shadow.
		*
		* @return {@true if the item has a shadow}
		*/
		hasShadow() {
			return this.style.hasShadow();
		}
		/**
		* Returns -1 if 'this' is above 'item', 1 if below, 0 if their order is not
		* defined in such a way, e.g. if one is a descendant of the other.
		*/
		_getOrder(item) {
			function getList(item) {
				const list = [];
				for (; item; item = item._parent) list.unshift(item);
				return list;
			}
			const list1 = getList(this);
			const list2 = getList(item);
			for (let i = 0, l = Math.min(list1.length, list2.length); i < l; i++) if (list1[i] !== list2[i]) return list1[i]._index < list2[i]._index ? 1 : -1;
			return 0;
		}
		/**
		* {@grouptitle Hierarchy Tests}
		*
		* Checks if the item contains any children items.
		*
		* @return {@true if it has one or more children}
		*/
		hasChildren() {
			return this._children?.length > 0;
		}
		/**
		* Checks whether the item and all its parents are inserted into scene graph
		* or not.
		*
		* @return {@true if the item is inserted into the scene graph}
		*/
		isInserted() {
			return !!this._parent?.isInserted();
		}
		/**
		* Checks if this item is above the specified item in the stacking order
		* of the project. If one item is a descendant of the other, neither is
		* above the other and `false` is returned.
		*
		* @param item the item to check against
		* @return {@true if it is above the specified item}
		*/
		isAbove(item) {
			return this._getOrder(item) === -1;
		}
		/**
		* Checks if the item is below the specified item in the stacking order of
		* the project. If one item is a descendant of the other, neither is below
		* the other and `false` is returned.
		*
		* @param item the item to check against
		* @return {@true if it is below the specified item}
		*/
		isBelow(item) {
			return this._getOrder(item) === 1;
		}
		/**
		* Checks whether the specified item is the parent of the item.
		*
		* @param item the item to check against
		* @return {@true if it is the parent of the item}
		*/
		isParent(item) {
			return this._parent === item;
		}
		/**
		* Checks whether the specified item is a child of the item.
		*
		* @param item the item to check against
		* @return {@true if it is a child of the item}
		*/
		isChild(item) {
			return item?._parent === this;
		}
		/**
		* Checks if the item is contained within the specified item.
		*
		* @param item the item to check against
		* @return {@true if it is inside the specified item}
		*/
		isDescendant(item) {
			let parent = this;
			while (parent = parent._parent) if (parent === item) return true;
			return false;
		}
		/**
		* Checks if the item is an ancestor of the specified item.
		*
		* @param item the item to check against
		* @return {@true if the item is an ancestor of the specified
		* item}
		*/
		isAncestor(item) {
			return !!item?.isDescendant(this);
		}
		/**
		* Checks if the item is a sibling of the specified item.
		*
		* @param item the item to check against
		* @return {@true if the item is a sibling of the specified item}
		*/
		isSibling(item) {
			return this._parent === item._parent;
		}
		/**
		* Checks whether the item is grouped with the specified item.
		*
		* @param item the item to check against
		* @return {@true if the items are grouped together}
		*/
		isGroupedWith(item) {
			let parent = this._parent;
			while (parent) {
				if (parent._parent && /^(Group|Layer|CompoundPath)$/.test(parent.className) && item.isDescendant(parent)) return true;
				parent = parent._parent;
			}
			return false;
		}
		/**
		* {@grouptitle Transform Functions}
		*
		* Translates (moves) the item by the given offset.
		*
		* @param delta the offset to translate the item by, or one distance for
		*     both directions
		*/
		translate(delta, y) {
			return this.transform(new Matrix().translate(Point.coerce(delta, y)));
		}
		/**
		* Transforms the item by the given matrix.
		*
		* Items that apply the matrix to their content, see {@link #applyMatrix},
		* keep the width of their strokes, unless `options.strokes` is set. Items
		* that keep their matrix draw all their content through it, so their
		* strokes scale along, unless {@link #strokeScaling} is `false`.
		*
		* @param matrix the matrix by which the item shall be transformed
		* @param [options] controls what the transformation includes
		* @option [options.strokes=false] {Boolean} whether to scale the
		*     {@link #strokeWidth}, {@link #dashArray} and {@link #dashOffset} of
		*     the paths that the matrix is applied to, by the geometric mean of
		*     its scale factors
		* @option [options.gradients=true] {Boolean} whether gradient colors
		*     transform along with the item, or stay where they are
		* @option [options.patterns=true] {Boolean} whether the tiles of pattern
		*     colors transform along with the item, or stay where they are
		*
		* @example
		* // Scale a path along with its stroke:
		* path.transform(new Matrix().scale(2, path.position), { strokes: true });
		*/
		transform(matrix, options) {
			return transformItem(this, matrix, options);
		}
		_transformContent(matrix, options) {
			const children = this._children;
			if (children) {
				if (options?.isDirect) options = {
					...options,
					isDirect: false
				};
				for (const child of children) transformItem(child, matrix, options);
				return true;
			}
			return false;
		}
		/**
		* Converts the specified point from global project coordinate space to the
		* item's own local coordinate space.
		*
		* @param point the point to be transformed
		* @return the transformed point as a new instance
		*/
		globalToLocal(point, y) {
			return this._getGlobalMatrix(true)._inverseTransform(Point.from(point, y));
		}
		/**
		* Converts the specified point from the item's own local coordinate space
		* to the global project coordinate space.
		*
		* @param point the point to be transformed
		* @return the transformed point as a new instance
		*/
		localToGlobal(point, y) {
			return this._getGlobalMatrix(true)._transformPoint(Point.from(point, y));
		}
		/**
		* Converts the specified point from the parent's coordinate space to
		* item's own local coordinate space.
		*
		* @param point the point to be transformed
		* @return the transformed point as a new instance
		*/
		parentToLocal(point, y) {
			return this._matrix._inverseTransform(Point.from(point, y));
		}
		/**
		* Converts the specified point from the item's own local coordinate space
		* to the parent's coordinate space.
		*
		* @param point the point to be transformed
		* @return the transformed point as a new instance
		*/
		localToParent(point, y) {
			return this._matrix._transformPoint(Point.from(point, y));
		}
		/**
		* Transform the item so that its {@link #bounds} are centered in the
		* specified rectangle and fitted to it as described by `fit`.
		*
		* @param rectangle the rectangle to fit the item into
		* @param [fit='contain'] how to fit the item, as in CSS's
		*     `object-fit`: `'contain'` fits all of it within the rectangle,
		*     `'cover'` makes it cover the whole rectangle, and `'fill'` stretches
		*     it to the rectangle, changing its aspect ratio
		*
		* @example {@paperscript height=100}
		* // Fitting an item to the bounding rectangle of another item's bounding
		* // rectangle:
		*
		* // Create a rectangle shaped path with its top left corner
		* // at {x: 80, y: 25} and a size of {width: 75, height: 50}:
		* var path = Path.rectangle({
		*     point: [80, 25],
		*     size: [75, 50],
		*     fillColor: 'black'
		* });
		*
		* // Create a circle shaped path with its center at {x: 80, y: 50}
		* // and a radius of 30.
		* var circlePath = Path.circle({
		*     center: [80, 50],
		*     radius: 30,
		*     fillColor: 'red'
		* });
		*
		* // Fit the circlePath to the bounding rectangle of
		* // the rectangular path:
		* circlePath.fitBounds(path.bounds);
		*
		* @example {@paperscript height=100}
		* // Fitting an item to the bounding rectangle of another item's bounding
		* // rectangle, covering all of it:
		*
		* // Create a rectangle shaped path with its top left corner
		* // at {x: 80, y: 25} and a size of {width: 75, height: 50}:
		* var path = Path.rectangle({
		*     point: [80, 25],
		*     size: [75, 50],
		*     fillColor: 'black'
		* });
		*
		* // Create a circle shaped path with its center at {x: 80, y: 50}
		* // and a radius of 30.
		* var circlePath = Path.circle({
		*     center: [80, 50],
		*     radius: 30,
		*     fillColor: 'red'
		* });
		*
		* // Fit the circlePath to the bounding rectangle of
		* // the rectangular path:
		* circlePath.fitBounds(path.bounds, 'cover');
		*
		* @example {@paperscript height=200}
		* // Fitting an item to the bounding rectangle of the view
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 30,
		*     fillColor: 'red'
		* });
		*
		* // Fit the path to the bounding rectangle of the view:
		* path.fitBounds(view.bounds);
		*/
		fitBounds(rectangle, fit = "contain") {
			const rect = Rectangle.from(rectangle);
			const bounds = this.getBounds();
			const hor = rect.width / bounds.width;
			const ver = rect.height / bounds.height;
			let size;
			function isScaling(ratio) {
				return ratio > 0 && isFinite(ratio);
			}
			if (fit === "fill") size = new Size(isScaling(hor) ? rect.width : bounds.width, isScaling(ver) ? rect.height : bounds.height);
			else {
				const ratios = [hor, ver].filter(isScaling);
				const scale = !ratios.length ? 1 : fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
				size = bounds.size.multiply(scale);
			}
			const fitted = new Rectangle(new Point(), size);
			fitted.center = rect.center;
			this.bounds = fitted;
		}
		_canComposite() {
			return false;
		}
		/**
		* {@grouptitle Remove On Event}
		*
		* Removes the item when the events specified in the passed options object
		* occur.
		*
		* @option options.move {Boolean} remove the item when the next {@link
		*     Tool#onMouseMove} event is fired.
		*
		* @option options.drag {Boolean} remove the item when the next {@link
		*     Tool#onMouseDrag} event is fired.
		*
		* @option options.down {Boolean} remove the item when the next {@link
		*     Tool#onMouseDown} event is fired.
		*
		* @option options.up {Boolean} remove the item when the next {@link
		*     Tool#onMouseUp} event is fired.
		*
		* @param options the events to remove the item on
		*
		* @example {@paperscript height=200}
		* // Click and drag below:
		* function onMouseDrag(event) {
		*     // Create a circle shaped path at the mouse position,
		*     // with a radius of 10:
		*     var path = Path.circle({
		*         center: event.point,
		*         radius: 10,
		*         fillColor: 'black'
		*     });
		*
		*     // Remove the path on the next onMouseDrag or onMouseDown event:
		*     path.removeOn({
		*         drag: true,
		*         down: true
		*     });
		* }
		*/
		removeOn(options) {
			for (const [name, value] of Object.entries(options)) if (value) {
				const key = "mouse" + name;
				const project = this._project;
				const sets = project._removeSets ??= {};
				sets[key] ??= {};
				sets[key][this.id] = this;
			}
			return this;
		}
		tween(arg0, arg1, arg2) {
			const [from, to, options] = arg2 ? [
				arg0,
				arg1,
				arg2
			] : arg1 ? [
				null,
				arg0,
				arg1
			] : [
				null,
				null,
				arg0
			];
			const easing = options?.easing;
			const start = options?.start;
			const duration = options != null && (typeof options === "number" ? options : options.duration);
			const { Tween } = getFeature("tween");
			const tween = new Tween(this, from, to, duration, easing, start);
			function onFrame(event) {
				tween._handleFrame(event.time * 1e3);
				if (!tween.running) this.off("frame", onFrame);
			}
			if (duration) this.on("frame", onFrame);
			return tween;
		}
		/**
		*
		* Tween item to a state.
		*
		* @param to the state at the end of the tweening
		* @param options the options or the duration
		*
		* @see Item#tween(to, options)
		*/
		tweenTo(to, options) {
			return this.tween(null, to, options);
		}
		/**
		*
		* Tween item from a state to its state before the tweening.
		*
		* @param from the state at the start of the tweening
		* @param options the options or the duration
		*
		* @see Item#tween(from, to, options)
		*
		* @example {@paperscript height=100}
		* // Tween fillColor from red to the path's initial fillColor:
		* var path = Path.circle({
		*     fillColor: 'blue',
		*     radius: view.bounds.height * 0.4,
		*     center: view.center
		* });
		* path.tweenFrom({ fillColor: 'red' }, { duration: 1000 });
		*/
		tweenFrom(from, options) {
			return this.tween(from, null, options);
		}
		/**
		* Specifies whether the item is locked. When set to `true`, item
		* interactions with the mouse are disabled.
		*
		* @default false
		*
		* @example {@paperscript}
		* var unlockedItem = Path.circle({
		*     center: view.center - [35, 0],
		*     radius: 30,
		*     fillColor: 'springgreen',
		*     onMouseDown: function() {
		*         this.fillColor = Color.random();
		*     }
		* });
		*
		* var lockedItem = Path.circle({
		*     center: view.center + [35, 0],
		*     radius: 30,
		*     fillColor: 'crimson',
		*     locked: true,
		*     // This event won't be triggered because the item is locked.
		*     onMouseDown: function() {
		*         this.fillColor = Color.random();
		*     }
		* });
		*
		* new PointText({
		*     content: 'Click on both circles to see which one is locked.',
		*     point: view.center - [0, 35],
		*     justification: 'center'
		* });
		*/
		get locked() {
			return this._locked;
		}
		set locked(locked) {
			this._setAttribute("_locked", locked, ChangeFlag.ATTRIBUTE);
		}
		/**
		* Specifies whether the item is visible. When set to `false`, the item
		* won't be drawn.
		*
		* @default true
		*
		* @example {@paperscript}
		* // Hiding an item:
		* var path = Path.circle({
		*     center: [50, 50],
		*     radius: 20,
		*     fillColor: 'red'
		* });
		*
		* // Hide the path:
		* path.visible = false;
		*/
		get visible() {
			return this._visible;
		}
		set visible(visible) {
			this._setAttribute("_visible", visible, Change.ATTRIBUTE | Change.GEOMETRY);
		}
		/**
		* The blend mode with which the item is composited onto the canvas. Both
		* the standard canvas compositing modes, as well as the new CSS blend modes
		* are supported. Where the canvas doesn't support a CSS blend mode
		* natively, it draws as `'normal'`. Paper.js's own modes `'add'`,
		* `'subtract'`, `'average'`, `'pin-light'` and `'negation'` are emulated,
		* which can have an impact on performance.
		*
		* @values 'normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-
		*     light', 'color-dodge', 'color-burn', 'darken', 'lighten',
		*     'difference', 'exclusion', 'hue', 'saturation', 'luminosity',
		*     'color', 'add', 'subtract', 'average', 'pin-light', 'negation',
		*     'source-over', 'source-in', 'source-out', 'source-atop',
		*     'destination-over', 'destination-in', 'destination-out',
		*     'destination-atop', 'lighter', 'darker', 'copy', 'xor'
		* @default 'normal'
		*
		* @example {@paperscript}
		* // Setting an item's blend mode:
		*
		* // Create a white rectangle in the background
		* // with the same dimensions as the view:
		* var background = Path.rectangle(view.bounds);
		* background.fillColor = 'white';
		*
		* var circle = Path.circle({
		*     center: [80, 50],
		*     radius: 35,
		*     fillColor: 'red'
		* });
		*
		* var circle2 = Path.circle({
		*     center: new Point(120, 50),
		*     radius: 35,
		*     fillColor: 'blue'
		* });
		*
		* // Set the blend mode of circle2:
		* circle2.blendMode = 'multiply';
		*/
		get blendMode() {
			return this._blendMode;
		}
		set blendMode(blendMode) {
			this._setAttribute("_blendMode", blendMode, Change.ATTRIBUTE);
		}
		/**
		* The opacity of the item as a value between `0` and `1`.
		*
		* @default 1
		*
		* @example {@paperscript}
		* // Making an item 50% transparent:
		* var circle = Path.circle({
		*     center: [80, 50],
		*     radius: 35,
		*     fillColor: 'red'
		* });
		*
		* var circle2 = Path.circle({
		*     center: new Point(120, 50),
		*     radius: 35,
		*     fillColor: 'blue',
		*     strokeColor: 'green',
		*     strokeWidth: 10
		* });
		*
		* // Make circle2 50% transparent:
		* circle2.opacity = 0.5;
		*/
		get opacity() {
			return this._opacity;
		}
		set opacity(opacity) {
			this._setAttribute("_opacity", opacity, Change.ATTRIBUTE);
		}
		/**
		* Specifies whether the item functions as a guide. When set to `true`, the
		* item is drawn as usual, but left out of hit-tests and mouse
		* interactions. Hit-tests only find guides when `options.guides` is set,
		* and then only them, see {@link #hitTest(point[, options])}.
		*
		* @default false
		*/
		get guide() {
			return this._guide;
		}
		set guide(guide) {
			this._setAttribute("_guide", guide, Change.ATTRIBUTE);
		}
		/**
		* The bounding rectangle of the item including handles.
		*/
		get handleBounds() {
			return this.getHandleBounds();
		}
		/**
		* Returns the bounding rectangle of the item including handles, transformed
		* by the matrix instead of the item's own matrix.
		*
		* @param [matrix] the matrix to transform the item's content by
		* @return the bounds
		*/
		getHandleBounds(matrix) {
			return this.getBounds(matrix, { handle: true });
		}
		/**
		* The bounding rectangle of the item without any matrix transformations.
		*
		* Typical use case would be drawing a frame around the object where you
		* want to draw something of the same size, position, rotation, and scaling,
		* like a selection frame.
		*/
		get internalBounds() {
			return this.getInternalBounds();
		}
		/**
		* Returns the bounding rectangle of the item's content, transformed by the
		* matrix instead of none.
		*
		* @param [matrix] the matrix to transform the item's content by
		* @return the bounds
		*/
		getInternalBounds(matrix) {
			return this.getBounds(matrix, { internal: true });
		}
		/**
		* Rotates the item by a given angle around the given center point.
		*
		* Angles are oriented clockwise and measured in degrees.
		*
		* @param angle the rotation angle
		* @param [center={@link Item#position}]
		* @see Matrix#rotate(angle[, center])
		*
		* @example {@paperscript}
		* // Rotating an item:
		*
		* // Create a rectangle shaped path with its top left
		* // point at {x: 80, y: 25} and a size of {width: 50, height: 50}:
		* var path = Path.rectangle(new Point(80, 25), new Size(50, 50));
		* path.fillColor = 'black';
		*
		* // Rotate the path by 30 degrees:
		* path.rotate(30);
		*
		* @example {@paperscript height=200}
		* // Rotating an item around a specific point:
		*
		* // Create a rectangle shaped path with its top left
		* // point at {x: 175, y: 50} and a size of {width: 100, height: 100}:
		* var topLeft = new Point(175, 50);
		* var size = new Size(100, 100);
		* var path = Path.rectangle(topLeft, size);
		* path.fillColor = 'black';
		*
		* // Draw a circle shaped path in the center of the view,
		* // to show the rotation point:
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 5,
		*     fillColor: 'white'
		* });
		*
		* // Each frame rotate the path 3 degrees around the center point
		* // of the view:
		* function onFrame(event) {
		*     path.rotate(3, view.center);
		* }
		*/
		rotate(angle, center) {
			return this.transform(new Matrix().rotate(angle, center ?? this.position));
		}
		scale(value, ver, center) {
			return this.transform(createTransform("scale", value, ver, center, this.position));
		}
		shear(value, ver, center) {
			return this.transform(createTransform("shear", value, ver, center, this.position));
		}
		skew(value, ver, center) {
			return this.transform(createTransform("skew", value, ver, center, this.position));
		}
		/**
		* Removes the item when the next {@link Tool#onMouseMove} event is fired.
		*
		* @example {@paperscript height=200}
		* // Move your mouse below:
		* function onMouseMove(event) {
		*     // Create a circle shaped path at the mouse position,
		*     // with a radius of 10:
		*     var path = Path.circle({
		*         center: event.point,
		*         radius: 10,
		*         fillColor: 'black'
		*     });
		*
		*     // On the next move event, automatically remove the path:
		*     path.removeOnMove();
		* }
		*/
		removeOnMove() {
			return this.removeOn({ move: true });
		}
		/**
		* Removes the item when the next {@link Tool#onMouseDown} event is fired.
		*
		* @example {@paperscript height=200}
		* // Click a few times below:
		* function onMouseDown(event) {
		*     // Create a circle shaped path at the mouse position,
		*     // with a radius of 10:
		*     var path = Path.circle({
		*         center: event.point,
		*         radius: 10,
		*         fillColor: 'black'
		*     });
		*
		*     // Remove the path, next time the mouse is pressed:
		*     path.removeOnDown();
		* }
		*/
		removeOnDown() {
			return this.removeOn({ down: true });
		}
		/**
		* Removes the item when the next {@link Tool#onMouseDrag} event is fired.
		*
		* @example {@paperscript height=200}
		* // Click and drag below:
		* function onMouseDrag(event) {
		*     // Create a circle shaped path at the mouse position,
		*     // with a radius of 10:
		*     var path = Path.circle({
		*         center: event.point,
		*         radius: 10,
		*         fillColor: 'black'
		*     });
		*
		*     // On the next drag event, automatically remove the path:
		*     path.removeOnDrag();
		* }
		*/
		removeOnDrag() {
			return this.removeOn({ drag: true });
		}
		/**
		* Removes the item when the next {@link Tool#onMouseUp} event is fired.
		*
		* @example {@paperscript height=200}
		* // Click a few times below:
		* function onMouseDown(event) {
		*     // Create a circle shaped path at the mouse position,
		*     // with a radius of 10:
		*     var path = Path.circle({
		*         center: event.point,
		*         radius: 10,
		*         fillColor: 'black'
		*     });
		*
		*     // Remove the path, when the mouse is released:
		*     path.removeOnUp();
		* }
		*/
		removeOnUp() {
			return this.removeOn({ up: true });
		}
		_setAttribute(key, value, flags) {
			if (value !== this[key]) {
				this[key] = value;
				this._changed(flags);
			}
		}
		static {
			registerClasses$1({ Item: this });
			Object.assign(this.prototype, {
				_name: null,
				_effects: null,
				_applyMatrix: true,
				_canApplyMatrix: true,
				_canScaleStroke: false,
				_castsShadow: true,
				_hasChildren: false,
				_pivot: null,
				_visible: true,
				_blendMode: "normal",
				_opacity: 1,
				_locked: false,
				_guide: false,
				_textWrap: null,
				_clipMask: false,
				_selection: 0,
				_selectBounds: true,
				_selectChildren: false,
				_serializeFields: {
					name: null,
					applyMatrix: null,
					matrix: new Matrix(),
					pivot: null,
					visible: true,
					blendMode: "normal",
					opacity: 1,
					locked: false,
					guide: false,
					clipMask: false,
					textWrap: null,
					effects: [],
					selected: false,
					data: {}
				},
				_attributes: [
					"_locked",
					"_visible",
					"_blendMode",
					"_opacity",
					"_clipMask",
					"_guide",
					"_textWrap"
				],
				_prioritize: ["applyMatrix"]
			});
			const mouseEvent = {
				install(type) {
					if (this.isInserted()) this.view._input.countItemEvent(type, 1);
				},
				uninstall(type) {
					if (this.isInserted()) this.view._input.countItemEvent(type, -1);
				}
			};
			defineEvents(this, {
				onFrame: {
					install() {
						this.view._animateItem(this, true);
					},
					uninstall() {
						this.view._animateItem(this, false);
					}
				},
				onDraw: {
					classLevel: true,
					install() {
						countDrawHandlers(this, 1);
					},
					uninstall() {
						countDrawHandlers(this, -1);
					}
				},
				onDrawSelection: { classLevel: true },
				onLoad: {},
				onError: {},
				...Object.fromEntries(Item._itemHandlers.map((name) => [name, mouseEvent]))
			});
			defineStyleAccessors(this);
		}
	};
	/**
	* Imports (deserializes) JSON data, into the target if it is of the class
	* of the data's root, see Item#importJSON() and Project#importJSON().
	* References of the form `['@key']` go to resolve(key).
	*
	* @private
	*/
	function importJSON(json, target, resolve) {
		return deserialize(typeof json === "string" ? JSON.parse(json) : json, (ctor, args, isRoot) => {
			const useTarget = isRoot && target?.constructor === ctor;
			const isItem = ctor.prototype instanceof Item;
			const isLayer = ctor === Layer || ctor.prototype instanceof Layer;
			if (args.length === 1 && isItem && (useTarget || !isLayer)) {
				const arg = args[0];
				if (isPlainObject(arg)) {
					arg.insert = false;
					if (useTarget) args = args.concat([Item.INSERT]);
				}
			}
			if (useTarget) {
				const obj = target;
				target = null;
				return obj.set(args[0], args[1]);
			}
			return new ctor(...args);
		}, resolve);
	}
	Base.importJSON = (json) => importJSON(json);
	function countDrawHandlers(item, sign) {
		if (item === item.constructor.prototype) Item._drawCount += sign;
		else if (item.isInserted()) item._project._drawCount += sign;
	}

//#endregion
//#region src/item/Group.ts
/**
	* A Group is a collection of items. When you transform a Group, its children
	* are treated as a single unit without changing their relative positions.
	*/
	var Group = class extends Item {
		constructor(...args) {
			const [arg] = args;
			super(!args.length || isPlainObject(arg) ? arg : { children: Array.isArray(arg) ? arg : args });
		}
		_getStyleFields() {
			return null;
		}
		_getStyleDefaults() {
			return groupStyleDefaults;
		}
		_getStyles() {
			const children = this._children;
			return children.length > 0 ? children.map((child) => child._style) : null;
		}
		_changed(flags) {
			super._changed(flags);
			if (flags & (ChangeFlag.CHILDREN | ChangeFlag.CLIPPING)) this._clipItem = void 0;
		}
		_getClipItem() {
			let clipItem = this._clipItem;
			if (clipItem === void 0) {
				clipItem = this._children.find((child) => child._clipMask) ?? null;
				this._clipItem = clipItem;
			}
			return clipItem;
		}
		/**
		* Specifies whether the group item is to be clipped. When setting to
		* `true`, the first child in the group is automatically defined as the
		* clipping mask.
		*
		* @example {@paperscript}
		* var star = Path.star({
		*     center: view.center,
		*     points: 6,
		*     radius1: 20,
		*     radius2: 40,
		*     fillColor: 'red'
		* });
		*
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 25,
		*     strokeColor: 'black'
		* });
		*
		* // Create a group of the two items and clip it:
		* var group = new Group(circle, star);
		* group.clipped = true;
		*
		* // Let's animate the circle:
		* function onFrame(event) {
		*     var offset = Math.sin(event.count / 30) * 30;
		*     circle.position.x = view.center.x + offset;
		* }
		*/
		get clipped() {
			return !!this._getClipItem();
		}
		set clipped(clipped) {
			const child = this.firstChild;
			if (child) child.clipMask = clipped;
		}
		/**
		* Replaces the group with its children, which keep their appearance: the
		* group's matrix is applied to them, and its clipping mask is released.
		*
		* @return the children, or `null` if the group has no parent
		*/
		ungroup() {
			if (!this._parent) return null;
			const children = this._children.slice();
			const clipItem = this._getClipItem();
			const matrix = this._matrix;
			if (clipItem) clipItem.clipMask = false;
			if (!matrix.isIdentity()) for (const child of children) child.transform(matrix);
			return this.replaceWith(...children) ? children : null;
		}
		/**
		* Specifies whether the group is isolated, drawn through a temporary
		* canvas, so that the blend modes of its children only apply within it,
		* like CSS's `isolation: isolate`. Without it, a compositing mode such as
		* `'destination-out'` affects everything drawn below the group, also in
		* other layers. Groups with an {@link Item#opacity} below 1 or a
		* {@link Item#blendMode} are isolated anyway, and buffered groups always,
		* see {@link #buffered}.
		*
		* @default false
		*/
		get isolated() {
			return this._isolated || this._buffered;
		}
		set isolated(isolated) {
			this._isolated = !!isolated;
			this._changed(Change.ATTRIBUTE);
		}
		/**
		* Specifies whether the group is buffered: when a view draws it, it draws
		* its content into a canvas of its own, which it keeps, and only draws
		* into it again when something in the group changes, or the part of it
		* that the view shows does, e.g. after zooming or panning. Otherwise, the
		* view only composites the buffer, with the group's {@link Item#opacity}
		* and {@link Item#blendMode}. This pays off for large groups and layers
		* that rarely change, such as a complex background below animated items.
		*
		* It doesn't pay off when the buffer is drawn again on every frame: while
		* the view pans or zooms on every frame, while the group itself is moved
		* or transformed, or when an item inside it is animated. Put animated
		* items into another group or layer instead.
		*
		* The buffer costs memory: it covers the part of the group that the view
		* shows, at up to `width × height × 4 × pixelRatio²` bytes for a group
		* that fills the whole view.
		*
		* Buffered groups are always {@link #isolated}: the blend modes of their
		* children only apply within them, not to the items below them, also in
		* other layers.
		*
		* Hit-testing, SVG export, {@link Item#rasterize()} and drawing into other
		* canvases than the view's don't use the buffer.
		*
		* A buffered group keeps one buffer, so inside a {@link SymbolDefinition}
		* that is placed several times, it draws into it again for each placement.
		* Changes to any symbol definition make all buffers stale, as do forced
		* updates through `view.update(true)`.
		*
		* @default false
		*
		* @example {@paperscript height=200}
		* // Draw many circles into a buffered layer, which is drawn once, while
		* // the circle in the layer above moves on every frame:
		* var background = project.activeLayer;
		* background.buffered = true;
		* for (var i = 0; i < 2000; i++) {
		*     Path.circle({
		*         center: Point.random() * view.size,
		*         radius: 5 + Math.random() * 10,
		*         fillColor: { hue: Math.random() * 360, saturation: 0.5,
		*                 brightness: 1 },
		*         opacity: 0.5
		*     });
		* }
		*
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 20,
		*     fillColor: 'black'
		* });
		* new Layer([circle]);
		*
		* function onFrame(event) {
		*     circle.position.x = view.center.x + Math.sin(event.time) * 100;
		* }
		*/
		get buffered() {
			return this._buffered;
		}
		set buffered(buffered) {
			this._buffered = !!buffered;
			this._buffer = null;
			this._changed(Change.ATTRIBUTE);
		}
		_remove(notifySelf, notifyParent) {
			this._buffer = null;
			return super._remove(notifySelf, notifyParent);
		}
		_serialize(options, dictionary) {
			const json = super._serialize(options, dictionary);
			if (!this._isolated) delete json[1].isolated;
			return json;
		}
		_getBounds(matrix, options) {
			const clipItem = this._getClipItem();
			return clipItem ? clipItem._getCachedBounds(clipItem._matrix.prepended(matrix), {
				...options,
				stroke: false,
				shadow: false
			}) : super._getBounds(matrix, options);
		}
		_hitTestChildren(point, options, viewMatrix) {
			const clipItem = this._getClipItem();
			return !clipItem || clipItem.contains(point) ? super._hitTestChildren(point, options, viewMatrix, clipItem) : null;
		}
		_hitTestSelf(point, options, viewMatrix) {
			if (options.match || options.class || options.type || options.all) {
				const res = this._hitTestChildren(point, Object.assign(Object.create(options), {
					all: null,
					match: null,
					class: null,
					type: null
				}), viewMatrix);
				if (res) res.item = this;
				return res;
			}
			return null;
		}
		_draw(ctx, param) {
			const clipItem = this._getClipItem();
			if (clipItem) clipToGeometry(clipItem, ctx);
			param = Object.assign(Object.create(param), { clipItem });
			for (const child of this._children) if (child !== clipItem) drawItem(child, ctx, param);
		}
		_drawGeometry(ctx, matrix) {
			const clipItem = this._getClipItem();
			for (const child of this._children) if (child !== clipItem) drawGeometry(child, ctx, matrix);
		}
		static {
			registerClasses$1({ Group: this });
			Object.assign(this.prototype, {
				_hasChildren: true,
				_selectBounds: false,
				_selectChildren: true,
				_serializeFields: {
					...Item.prototype._serializeFields,
					isolated: false,
					buffered: false,
					children: []
				},
				_isolated: false,
				_buffered: false,
				_attributes: [
					...Item.prototype._attributes,
					"_isolated",
					"_buffered"
				]
			});
		}
	};

//#endregion
//#region src/item/Layer.ts
/**
	* The Layer item represents a layer in a Paper.js project.
	*
	* The layer which is currently active can be accessed through
	* {@link Project#activeLayer}.
	* An array of all layers in a project can be accessed through
	* {@link Project#layers}.
	*/
	var Layer = class extends Group {
		constructor(...args) {
			super(...args);
		}
		/**
		* Private helper to return the owner, either the parent, or the project
		* for top-level layers, if they are inserted in it.
		*/
		_getOwner() {
			return this._parent || (this._index != null ? this._project : null);
		}
		isInserted() {
			return this._parent ? super.isInserted() : this._index != null;
		}
		/**
		* Activates the layer.
		*
		* @example
		* var firstLayer = project.activeLayer;
		* var secondLayer = new Layer();
		* console.log(project.activeLayer == secondLayer); // true
		* firstLayer.activate();
		* console.log(project.activeLayer == firstLayer); // true
		*/
		activate() {
			this._project._activeLayer = this;
		}
		_hitTestSelf() {
			return null;
		}
		_updateTextWrap(item, remove) {
			if (item) {
				const items = this._textWrapItems ??= {};
				if (item._textWrap && !remove) items[item.id] = item;
				else delete items[item.id];
			}
			this._textWrapVersion++;
		}
		static {
			registerClasses$1({ Layer: this });
			this.prototype._textWrapVersion = 0;
		}
	};

//#endregion
//#region src/item/Shape.ts
/**
	* The Shape item represents a rectangle, with optionally rounded corners, a
	* circle or an ellipse, described by its {@link #type}, {@link #size} and
	* {@link #radius} instead of by segments as a {@link Path} is. Use
	* {@link #toPath(insert)} to convert it to a path.
	*/
	var Shape = class extends Item {
		static circle(center, radius) {
			const { center: point, radius: circleRadius, ...props } = isPlainObject(center) && radius === void 0 ? center : {
				center,
				radius
			};
			return createShape$1("circle", point, new Size(circleRadius * 2), circleRadius, props);
		}
		static rectangle(rectangle, radius) {
			const { radius: cornerRadius, ...object } = isPlainObject(rectangle) && radius === void 0 ? rectangle : radius === void 0 || isRectangle(rectangle) ? {
				rectangle,
				radius
			} : { rectangle: new Rectangle(rectangle, radius) };
			const [rect, props] = readRectangle(object);
			const size = new Size(rect.width, rect.height);
			return createShape$1("rectangle", rect.center.clone(), size, Size.min(new Size(cornerRadius ?? 0), size.divide(2)), props);
		}
		static ellipse(rectangle) {
			const { center, radius, props } = readEllipse(isPlainObject(rectangle) ? rectangle : { rectangle });
			return createShape$1("ellipse", center, radius.multiply(2), radius, props);
		}
		constructor(props, point) {
			super(props, point);
		}
		_equals(item) {
			const shape = item;
			return this._type === shape._type && this._size.equals(shape._size) && equals(this._radius, shape._radius);
		}
		copyContent(source) {
			this.type = source._type;
			this.size = source._size;
			this.radius = source._radius;
		}
		/**
		* The type of shape of the item as a string.
		*
		* @values 'rectangle', 'circle', 'ellipse'
		*/
		get type() {
			return this._type;
		}
		set type(type) {
			this._type = type;
		}
		/**
		* The size of the shape.
		*/
		get size() {
			const size = this._size;
			return new LinkedSize(size.width, size.height, this, "size");
		}
		set size(value) {
			const size = Size.from(value);
			if (!this._size) this._size = size.clone();
			else if (!this._size.equals(size)) {
				const type = this._type;
				let { width, height } = size;
				if (type === "rectangle") {
					const radius = this._radius;
					radius.set(Size.min(radius, size.divide(2).abs()));
				} else if (type === "circle") {
					width = height = (width + height) / 2;
					this._radius = width / 2;
				} else if (type === "ellipse") this._radius._set(width / 2, height / 2);
				this._size._set(width, height);
				this._changed(Change.GEOMETRY);
			}
		}
		/**
		* The radius of the shape, as a number if it is a circle, or a size object
		* for ellipses and rounded rectangles.
		*/
		get radius() {
			const radius = this._radius;
			return this._type === "circle" ? radius : new LinkedSize(radius.width, radius.height, this, "radius");
		}
		set radius(value) {
			const type = this._type;
			if (type === "circle") {
				if (value === this._radius) return;
				const size = value * 2;
				this._radius = value;
				if (this._size) this._size._set(size, size);
				else this._size = new Size(size, size);
			} else {
				const radius = Size.coerce(value);
				if (!this._radius) this._radius = radius.clone();
				else {
					const ownRadius = this._radius;
					if (ownRadius.equals(radius)) return;
					ownRadius.set(radius);
					if (type === "rectangle") this._size.set(Size.max(this._size, radius.multiply(2)));
					else if (type === "ellipse") this._size._set(radius.width * 2, radius.height * 2);
				}
			}
			this._changed(Change.GEOMETRY);
		}
		isEmpty() {
			return false;
		}
		/**
		* Creates a new path item with same geometry as this shape item, and
		* inherits all settings from it, similar to {@link Item#clone()}.
		*
		* @param [insert=true] specifies whether the new path should be inserted
		*     into the scene graph. When set to `true`, it is inserted above the
		*     shape item
		* @return the newly created path item with the same geometry as this shape
		*     item
		* @see Path#toShape(insert)
		*/
		toPath(insert) {
			const path = this._asPathItem();
			if (getScope().settings.applyMatrix) path.applyMatrix = true;
			if (insert !== void 0 ? insert : getScope().settings.insertItems) path.insertAbove(this);
			return path;
		}
		toShape(insert) {
			return this.clone(insert);
		}
		_asPathItem() {
			const create = Path[this._type];
			const path = create({
				center: new Point(),
				size: this._size,
				radius: this._radius,
				insert: false
			});
			path.copyAttributes(this);
			return path;
		}
		_draw(ctx, param, viewMatrix, strokeMatrix) {
			const style = this._style;
			if (style.hasFill() || style.hasStroke()) {
				ctx.beginPath();
				this._drawGeometry(ctx, strokeMatrix ?? null);
				paintItem(this, ctx, param, viewMatrix, strokeMatrix);
			}
		}
		_drawGeometry(ctx, matrix) {
			const type = this._type;
			const radius = this._radius;
			const isCircle = type === "circle";
			if (!matrix && isCircle) ctx.arc(0, 0, radius, 0, Math.PI * 2, true);
			else {
				const { width, height } = this._size;
				const size = isCircle ? new Size(radius, radius) : radius;
				if (!matrix && type === "rectangle" && size.isZero()) ctx.rect(-width / 2, -height / 2, width, height);
				else drawSegments$1(ctx, type === "rectangle" ? createRectangle(new Rectangle(-width / 2, -height / 2, width, height), size) : createEllipse(new Point(), size), matrix);
			}
			ctx.closePath();
		}
		_canComposite() {
			return !(this.hasFill() && this.hasStroke());
		}
		_getBounds(matrix, options) {
			const { width, height } = this._size ?? new Size();
			let rect = new Rectangle(-width / 2, -height / 2, width, height);
			const style = this._style;
			const strokeRadius = options.stroke && style.hasStroke() && style.strokeWidth / 2;
			if (matrix) {
				if (this._type === "rectangle") rect = matrix._transformBounds(rect);
				else {
					const [x, y] = Matrix._getCircleExtents(1, matrix.clone().scale(width / 2, height / 2));
					rect = new Rectangle(matrix.tx - x, matrix.ty - y, x * 2, y * 2);
				}
			}
			return strokeRadius ? rect.expand(new Size(Matrix._getCircleExtents(strokeRadius, getStrokeMatrix(this, matrix, options))).multiply(2)) : rect;
		}
		_contains(point) {
			if (this._type === "rectangle") {
				const center = getCornerCenter(this, point);
				return center ? point.subtract(center).divide(this._radius).length <= 1 : super._contains(point);
			} else return point.divide(this.size).length <= .5;
		}
		_hitTestSelf(point, options, viewMatrix, strokeMatrix) {
			const hit = this._asPathItem()._hitTestSelf(point, Object.assign(Object.create(options), {
				segments: false,
				handles: false,
				ends: false,
				curves: false,
				all: false
			}), viewMatrix, strokeMatrix);
			return hit && new HitResult(hit.type, this);
		}
		static {
			registerClasses$1({ Shape: this });
			Object.assign(this.prototype, {
				_applyMatrix: false,
				_canApplyMatrix: false,
				_canScaleStroke: true,
				_serializeFields: {
					...Item.prototype._serializeFields,
					type: null,
					size: null,
					radius: null
				},
				_prioritize: [
					"type",
					"size",
					"radius"
				]
			});
		}
	};
	function createShape$1(type, point, size, radius, props) {
		return new Shape({
			...props,
			type,
			size,
			radius
		}, point);
	}
	function getCornerCenter(shape, point) {
		const radius = shape._radius;
		if (!radius.isZero()) {
			const halfSize = shape._size.divide(2);
			for (let q = 1; q <= 4; q++) {
				const dir = new Point(q > 1 && q < 4 ? -1 : 1, q > 2 ? -1 : 1);
				const corner = dir.multiply(halfSize);
				const center = corner.subtract(dir.multiply(radius));
				if (new Rectangle(corner, center).contains(point)) return center;
			}
		}
	}
	function drawSegments$1(ctx, segments, matrix) {
		const coords = segments.flatMap(([[x, y], [inX, inY], [outX, outY]]) => [
			x + inX,
			y + inY,
			x,
			y,
			x + outX,
			y + outY
		]);
		matrix?.transform(coords, coords, coords.length / 2);
		const { length } = coords;
		ctx.moveTo(coords[2], coords[3]);
		for (let i = 0; i < length; i += 6) {
			const j = (i + 6) % length;
			if (coords[i + 4] === coords[i + 2] && coords[i + 5] === coords[i + 3] && coords[j] === coords[j + 2] && coords[j + 1] === coords[j + 3]) ctx.lineTo(coords[j + 2], coords[j + 3]);
			else ctx.bezierCurveTo(coords[i + 4], coords[i + 5], coords[j], coords[j + 1], coords[j + 2], coords[j + 3]);
		}
	}

//#endregion
//#region src/item/Raster.ts
/**
	* The Raster item represents an image in a Paper.js project.
	*/
	var Raster = class Raster extends Item {
		constructor(source, position) {
			super(isPlainObject(source) ? source : getRasterProps(source), position);
		}
		_initializeContent(project) {
			super._initializeContent(project);
			this._size = new Size();
			this._loaded = false;
			this._link = null;
		}
		_equals(item) {
			return this.source === item.source;
		}
		copyContent(source) {
			const image = source._image;
			const canvas = source._canvas;
			if (image) this._setImage(image);
			else if (canvas) {
				const copyCanvas = getCanvas(source._size);
				copyCanvas.getContext("2d").drawImage(canvas, 0, 0);
				this._setImage(copyCanvas);
			}
			this._crossOrigin = source._crossOrigin;
			this._link = source._link;
		}
		/**
		* The size of the raster in pixels.
		*/
		get size() {
			const size = this._size;
			return new LinkedSize(size?.width ?? 0, size?.height ?? 0, this, "size");
		}
		set size(size) {
			this._setSize(size);
		}
		_setSize(value, _clear) {
			this._assertEmbedded();
			const size = Size.from(value);
			if (!size.equals(this._size)) {
				if (size.width > 0 && size.height > 0) {
					const element = !_clear && this.element;
					const canvas = getCanvas(size);
					if (element) canvas.getContext("2d").drawImage(element, 0, 0, size.width, size.height);
					this._setImage(canvas);
				} else {
					if (this._canvas) releaseCanvas(this._canvas);
					this._size = size.clone();
				}
			} else if (_clear) this.clear();
		}
		/**
		* The width of the raster in pixels.
		*/
		get width() {
			return this._size?.width ?? 0;
		}
		set width(width) {
			this._setSize(new Size(width, this.height));
		}
		/**
		* The height of the raster in pixels.
		*/
		get height() {
			return this._size?.height ?? 0;
		}
		set height(height) {
			this._setSize(new Size(this.width, height));
		}
		/**
		* The loading state of the raster image.
		*/
		get loaded() {
			return this._loaded;
		}
		/**
		* Returns a promise that resolves with the raster once its image has
		* loaded, at once if it has already or if the raster has no image to load,
		* and that rejects if the image fails to load.
		*
		* @return a promise of the raster with its image loaded
		*
		* @example
		* var raster = new Raster('http://assets.paperjs.org/images/marilyn.jpg');
		* raster.load().then(function() {
		*     console.log(raster.size);
		* });
		*/
		load() {
			const image = this._image;
			return new Promise((resolve, reject) => {
				if (this._loaded || !(image && "src" in image && image.src)) resolve(this);
				else {
					const handle = (event) => {
						this.off("load", handle);
						this.off("error", handle);
						if (event.type === "load") resolve(this);
						else reject(/* @__PURE__ */ new Error(`Unable to load the image '${this.source}'.`));
					};
					this.on("load", handle);
					this.on("error", handle);
				}
			});
		}
		/**
		* Creates a raster from the source and returns a promise that resolves
		* with it once its image has loaded, see {@link #load()}.
		*
		* @param source the source of the raster, see the constructor
		* @param [position] the center position at which the raster item is
		*     placed
		* @return a promise of the raster with its image loaded
		*/
		static load(source, position) {
			return new Raster(source, position).load();
		}
		/**
		* The `file://` URL of the file that the raster's image is linked to, in
		* hosts that place images from files without embedding them in the
		* document, see {@link Project#host}, or `null` for embedded images.
		* Changing the pixels of a linked image throws until {@link #embed()}
		* embeds it. Its pixels are those that the host shows, also while the file
		* is missing. Moving, scaling and rotating it keeps the link, and so do
		* copying it and its JSON: hosts that can't link to files embed its
		* pixels. In the browser, images aren't linked unless their JSON is.
		*/
		get linked() {
			return this._link;
		}
		/**
		* Embeds the raster's linked image in the document, which cuts its link to
		* the file for good, see {@link #linked}. Does nothing for images that
		* aren't linked.
		*/
		embed() {
			if (this._link) {
				this._project?._hosting?.embed(this);
				this._link = null;
				this._changed(Change.ATTRIBUTE);
			}
		}
		_assertEmbedded() {
			if (this._link) throw new Error("This image is linked to a file: call embed() first.");
		}
		isEmpty() {
			const size = this._size;
			return !size || size.width === 0 && size.height === 0;
		}
		/**
		* The resolution of the raster at its current size, in PPI (pixels per
		* inch).
		*/
		get resolution() {
			const matrix = this._matrix;
			const origin = new Point(0, 0).transform(matrix);
			const u = new Point(1, 0).transform(matrix).subtract(origin);
			const v = new Point(0, 1).transform(matrix).subtract(origin);
			return new Size(72 / u.length, 72 / v.length);
		}
		/**
		* The HTMLImageElement or Canvas element of the raster, if one is
		* associated.
		* Note that for consistency, an {@link #onLoad} event will be triggered on
		* the raster even if the image has already finished loading before, or if
		* we are setting the raster to a canvas.
		*/
		get image() {
			return this._image;
		}
		set image(image) {
			this._assertEmbedded();
			const emit = (event) => {
				const { view } = this;
				const type = event?.type || "load";
				if (view && this.responds(type)) {
					view.scope.activate();
					this.emit(type, new Event(event ?? new globalThis.Event(type)));
				}
			};
			this._setImage(image);
			if (this._loaded) setTimeout(emit, 0);
			else if (image) addEvents(image, {
				load: (event) => {
					this._setImage(image);
					emit(event);
				},
				error: emit
			});
		}
		set(props, exclude) {
			if (props?.source && props.size) {
				this._size = new Size(props.size);
				exclude = {
					size: true,
					...exclude
				};
			}
			const linked = props?.linked;
			if (linked) exclude = {
				linked: true,
				...exclude
			};
			super.set(props, exclude);
			if (linked) this._link = linked;
			return this;
		}
		/**
		* Internal version of {@link #image} that does not trigger events. This is
		* used by #image, but also in other places where underlying canvases are
		* replaced, resized, etc.
		*/
		_setImage(image) {
			if (this._canvas) releaseCanvas(this._canvas);
			if (image && image.getContext) {
				this._image = null;
				this._canvas = image;
				this._loaded = true;
			} else {
				this._image = image;
				this._canvas = null;
				this._loaded = !!(image && image.src && image.complete);
			}
			this._size = image && !this._loaded ? this._size ?? new Size() : new Size(image ? image.naturalWidth || image.width : 0, image ? image.naturalHeight || image.height : 0);
			this._context = null;
			this._changed(Change.GEOMETRY | Change.PIXELS);
		}
		/**
		* The Canvas object of the raster. If the raster was created from an image,
		* accessing its canvas causes the raster to try and create one and draw the
		* image into it. Depending on security policies, this might fail, in which
		* case `null` is returned instead.
		*/
		get canvas() {
			if (!this._canvas) {
				const ctx = getContext(this._size);
				try {
					if (this._image) ctx.drawImage(this._image, 0, 0);
					this._canvas = ctx.canvas;
				} catch (e) {
					releaseCanvas(ctx);
				}
			}
			return this._canvas;
		}
		set canvas(canvas) {
			this.image = canvas;
		}
		/**
		* The Canvas 2D drawing context of the raster.
		*/
		get context() {
			this._assertEmbedded();
			return this._getContext();
		}
		set context(context) {
			this._assertEmbedded();
			this._context = context;
		}
		_getContext(_change) {
			this._context ??= this.canvas.getContext("2d");
			if (_change) {
				this._assertEmbedded();
				this._image = null;
				this._changed(Change.PIXELS);
			}
			return this._context;
		}
		/**
		* The source of the raster, which can be set using a string describing the
		* URL to load the image from, or a data url. Reading this property will
		* return the url of the source image or a data-url.
		* To set the raster to a DOM Image or a Canvas, use {@link #image} or
		* {@link #canvas} instead. The ID of a DOM Image or Canvas element is only
		* accepted by the constructor.
		* Note that for consistency, an {@link #onLoad} event will be triggered on
		* the raster even if the image has already finished loading before.
		*
		* @example {@paperscript}
		* var raster = new Raster();
		* raster.source = 'http://paperjs.org/about/paper-js.gif';
		* raster.position = view.center;
		*
		* @example {@paperscript}
		* var raster = new Raster({
		*     source: 'http://paperjs.org/about/paper-js.gif',
		*     position: view.center
		* });
		*/
		get source() {
			const image = this._image;
			return image && image.src || this.toDataURL();
		}
		set source(source) {
			const document = getDocument();
			const image = document ? document.createElement("img") : new globalThis.Image();
			const crossOrigin = this._crossOrigin;
			if (crossOrigin) image.crossOrigin = crossOrigin;
			if (source) image.src = source;
			this.image = image;
		}
		/**
		* The crossOrigin value to be used when loading the image resource, in
		* order to support CORS. Note that this needs to be set before setting the
		* {@link #source} property in order to always work (e.g. when the image is
		* cached in the browser).
		*
		* @example {@paperscript}
		* var raster = new Raster({
		*     crossOrigin: 'anonymous',
		*     source: 'http://assets.paperjs.org/images/marilyn.jpg',
		*     position: view.center
		* });
		*
		* console.log(view.element.toDataURL('image/png').substring(0, 32));
		*/
		get crossOrigin() {
			return this._image?.crossOrigin || this._crossOrigin || "";
		}
		set crossOrigin(crossOrigin) {
			this._crossOrigin = crossOrigin;
			const image = this._image;
			if (image) image.crossOrigin = crossOrigin;
		}
		/**
		* Determines if the raster is drawn with pixel smoothing when scaled up or
		* down, and if so, at which quality its pixels are to be smoothed. The
		* settings of this property control both the `imageSmoothingEnabled` and
		* `imageSmoothingQuality` properties of the `CanvasRenderingContext2D`
		* interface.
		*
		* By default, smoothing is enabled at `'low'` quality. It can be set to
		* `'off'` to scale the raster's pixels by repeating the nearest neighboring
		* pixels, or to `'low'`, `'medium'` or `'high'` to control the various
		* degrees of available image smoothing quality.
		*
		* For backward compatibility, it can also be set to `false` (= `'off'`)
		* or `true` (= `'low'`).
		*
		* @default 'low'
		* @values 'low', 'medium', 'high', 'off'
		*
		* @example {@paperscript} var raster = new Raster({source:
		* 'http://assets.paperjs.org/images/marilyn.jpg', smoothing: 'off'
		* });
		* raster.scale(5);
		*/
		get smoothing() {
			return this._smoothing;
		}
		set smoothing(smoothing) {
			this._smoothing = typeof smoothing === "string" ? smoothing : smoothing ? "low" : "off";
			this._changed(Change.ATTRIBUTE);
		}
		/**
		* The image or canvas that holds the pixels of the raster, once they are
		* loaded, or `null` until then.
		*/
		get element() {
			return this._canvas || (this._loaded ? this._image : null);
		}
		/**
		* Extracts a part of the Raster's content as a sub image, and returns it as
		* a Canvas object.
		*
		* @param rect the boundaries of the sub image in pixel coordinates
		*
		* @return the sub image as a Canvas object
		*/
		getSubCanvas(rect) {
			const area = Rectangle.from(rect);
			const ctx = getContext(area.size);
			ctx.drawImage(this.canvas, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
			return ctx.canvas;
		}
		/**
		* Extracts a part of the raster item's content as a new raster item, placed
		* in exactly the same place as the original content.
		*
		* @param rect the boundaries of the sub raster in pixel coordinates
		*
		* @return the sub raster as a newly created raster item
		*/
		getSubRaster(rect) {
			const area = Rectangle.from(rect);
			const raster = new Raster(Item.NO_INSERT);
			raster._setImage(this.getSubCanvas(area));
			raster.translate(area.center.subtract(this.size.divide(2)));
			raster._matrix.prepend(this._matrix);
			raster.insertAbove(this);
			return raster;
		}
		/**
		* Returns a Base 64 encoded `data:` URL representation of the raster.
		* If the raster shows an image that was loaded from a `data:` URL, that
		* URL is returned unchanged. Otherwise, the arguments are passed on to
		* `HTMLCanvasElement#toDataURL()` of the raster's {@link #canvas}.
		* In web-workers, where the canvas is an `OffscreenCanvas`, this is not
		* supported, and neither are {@link #source} and exporting the raster to
		* JSON, which rely on it. Use the canvas' asynchronous `convertToBlob()`
		* there instead.
		*
		* @param [type='image/png'] the image format to encode
		* @param [quality] the image quality between `0` and `1`, for formats that
		*     use lossy compression, such as `'image/jpeg'`
		* @return the `data:` URL of the raster
		*/
		toDataURL(type, quality) {
			const src = this._image?.src;
			if (src && /^data:/.test(src)) return src;
			const { canvas } = this;
			return canvas?.toDataURL(type, quality) ?? null;
		}
		/**
		* Draws an image on the raster.
		*
		* @param image the image to draw
		* @param point the offset of the image as a point in pixel coordinates
		*/
		drawImage(image, point) {
			const { x, y } = Point.from(point);
			this._getContext(true).drawImage(image, x, y);
		}
		/**
		* Calculates the average color of the image within the given path,
		* rectangle or point. This can be used for creating raster image effects.
		* Areas smaller than a pixel also take in some of the pixels around them,
		* as the image is sampled smoothly.
		*
		* @param [object] the path, rectangle or point to get the average color
		*     of, or none for the whole raster
		* @return the average color contained in the area covered by the specified
		*     path, rectangle or point
		*/
		getAverageColor(object) {
			let bounds;
			let path;
			if (!object) bounds = this.bounds;
			else if (object instanceof PathItem) {
				path = object;
				bounds = object.bounds;
			} else if (typeof object === "object") {
				if ("width" in object) bounds = new Rectangle(object);
				else if ("x" in object) {
					const { x, y } = object;
					bounds = new Rectangle(x - .5, y - .5, 1, 1);
				}
			}
			if (!bounds) return null;
			return getAverageColor(this, bounds, path);
		}
		getPixel(point, y) {
			const { x, y: top } = Point.from(point, y);
			const { data } = this._getContext().getImageData(x, top, 1, 1);
			return new Color("rgb", [
				data[0] / 255,
				data[1] / 255,
				data[2] / 255
			], data[3] / 255);
		}
		setPixel(point, y, color) {
			const hasCoordinates = typeof point === "number";
			const offset = hasCoordinates ? new Point(point, y) : Point.from(point);
			const pixelColor = Color.from(hasCoordinates ? color : y);
			const components = pixelColor._convert("rgb");
			const ctx = this._getContext(true);
			const imageData = ctx.createImageData(1, 1);
			const { data } = imageData;
			data[0] = components[0] * 255;
			data[1] = components[1] * 255;
			data[2] = components[2] * 255;
			data[3] = pixelColor.alpha * 255;
			ctx.putImageData(imageData, offset.x, offset.y);
		}
		/**
		* Clears the image, if it is backed by a canvas.
		*/
		clear() {
			const size = this._size;
			this._getContext(true).clearRect(0, 0, size.width + 1, size.height + 1);
		}
		/**
		* {@grouptitle Image Data}
		*
		* Creates a new, blank image data object of the given size, to fill and
		* pass to {@link #putImageData(data, point)} or
		* {@link #setImageData(data)}.
		*
		* @param size the size of the image data in pixels
		* @return the new image data
		*/
		createImageData(size) {
			const { width, height } = Size.from(size);
			return this._getContext().createImageData(width, height);
		}
		/**
		* Returns the image data of the pixels within the specified rectangle, or
		* of the whole raster if no rectangle or an empty one is passed.
		*
		* @param [rect] the area of the raster to get the image data of, in pixel
		*     coordinates
		* @return the image data of the specified area
		*/
		getImageData(rect) {
			let area = rect ? Rectangle.from(rect) : new Rectangle();
			if (area.isEmpty()) area = new Rectangle(this._size);
			return this._getContext().getImageData(area.x, area.y, area.width, area.height);
		}
		/**
		* Draws the image data into the raster at the given offset.
		*
		* @param data the image data to draw
		* @param point the offset of the image data as a point in pixel
		*     coordinates
		*/
		putImageData(data, point) {
			const { x, y } = Point.from(point);
			this._getContext(true).putImageData(data, x, y);
		}
		/**
		* Replaces the raster's pixels with the image data, and resizes the raster
		* to the size of the data.
		*
		* @param data the image data to set
		*/
		setImageData(data) {
			this._setSize(data);
			this._getContext(true).putImageData(data, 0, 0);
		}
		_getBounds(matrix) {
			const { width, height } = this._size;
			const rect = new Rectangle(-width / 2, -height / 2, width, height);
			return matrix ? matrix._transformBounds(rect) : rect;
		}
		_hitTestSelf(point) {
			return this._contains(point) ? new HitResult("pixel", this, { offset: point.add(this._size.divide(2)).round() }) : null;
		}
		_drawGeometry(ctx, matrix) {
			drawRectangle(ctx, this.internalBounds, matrix);
		}
		_draw(ctx, param, viewMatrix) {
			const { element } = this;
			if (element && element.width > 0 && element.height > 0) {
				ctx.globalAlpha = clamp(this._opacity, 0, 1);
				setStyles(this, ctx, param, viewMatrix);
				const smoothing = this._smoothing;
				if (smoothing === "off") ctx.imageSmoothingEnabled = false;
				else ctx.imageSmoothingQuality = smoothing;
				ctx.drawImage(element, -this._size.width / 2, -this._size.height / 2);
			}
		}
		_canComposite() {
			return true;
		}
		static {
			registerClasses$1({ Raster: this });
			Object.assign(this.prototype, {
				_applyMatrix: false,
				_canApplyMatrix: false,
				_boundsOptions: {
					stroke: false,
					handle: false
				},
				_serializeFields: {
					...Item.prototype._serializeFields,
					crossOrigin: null,
					size: new Size(),
					source: null,
					linked: null
				},
				_prioritize: ["crossOrigin"],
				_smoothing: "low"
			});
		}
	};
	function rasterizeItem(item, options = {}) {
		const { resolution, insert = getScope().settings.insertItems } = options;
		const raster = options.raster ?? new Raster(Item.NO_INSERT);
		const bounds = item.previewBounds;
		const scale = (resolution || item.view.resolution) / 72;
		const { left, top, right, bottom } = bounds;
		const topLeft = new Point(Math.floor(left), Math.floor(top));
		const bottomRight = new Point(Math.ceil(right), Math.ceil(bottom));
		const boundsSize = new Size(bottomRight.subtract(topLeft));
		const rasterSize = boundsSize.multiply(scale);
		raster._setSize(rasterSize, true);
		if (!rasterSize.isZero()) {
			const ctx = raster._getContext(true);
			const matrix = new Matrix().translate(topLeft.negate());
			ctx.save();
			ctx.scale(scale, scale);
			matrix.applyToContext(ctx);
			drawItem(item, ctx, {
				matrices: [matrix],
				pixelRatio: scale
			});
			ctx.restore();
		}
		raster._matrix.set(new Matrix().translate(topLeft.add(boundsSize.divide(2))).scale(1 / scale));
		if (insert) raster.insertAbove(item);
		return raster;
	}
	/**
	* The rasterizing of items, for `use(raster)` with `paper/core`, see the
	* `use()` function there.
	*/
	const raster$1 = { feature: {
		name: "raster",
		rasterizeItem
	} };
	function getRasterProps(source) {
		const object = typeof source === "string" ? getDocument()?.getElementById(source) : typeof source === "object" ? source : null;
		if (object) {
			if (object.getContext || object.naturalHeight != null) return { image: object };
			const size = Size.from(object);
			if (!size.isZero()) return { image: getCanvas(size) };
		}
		return { source: source ?? null };
	}

//#endregion
//#region src/item/sampling.ts
	let sampleContext = null;
	function getAverageColor(raster, bounds, path) {
		const sampleSize = 32;
		const width = Math.min(bounds.width, sampleSize);
		const height = Math.min(bounds.height, sampleSize);
		let ctx = sampleContext;
		if (!ctx) ctx = sampleContext = getContext(new Size(sampleSize));
		else ctx.clearRect(0, 0, 33, 33);
		ctx.save();
		new Matrix().scale(width / bounds.width, height / bounds.height).translate(-bounds.x, -bounds.y).applyToContext(ctx);
		if (path) clipToGeometry(path, ctx);
		raster._matrix.applyToContext(ctx);
		const { element } = raster;
		const size = raster._size;
		if (element) ctx.drawImage(element, -size.width / 2, -size.height / 2);
		ctx.restore();
		const pixels = ctx.getImageData(.5, .5, Math.ceil(width), Math.ceil(height)).data;
		const channels = [
			0,
			0,
			0
		];
		let total = 0;
		for (let i = 0, l = pixels.length; i < l; i += 4) {
			let alpha = pixels[i + 3];
			total += alpha;
			alpha /= 255;
			channels[0] += pixels[i] * alpha;
			channels[1] += pixels[i + 1] * alpha;
			channels[2] += pixels[i + 2] * alpha;
		}
		for (let i = 0; i < 3; i++) channels[i] /= total;
		return total ? new Color(channels) : null;
	}

//#endregion
//#region src/item/ItemDefinition.ts
	var ItemDefinition = class extends Base {
		_id;
		_item;
		project;
		constructor() {
			super();
			this._id = getUID();
			this.project = getScope().project;
		}
		/**
		* Sets the properties of the passed object on the definition.
		*
		* @param props the properties to set
		*/
		set(props) {
			return Object.assign(this, props);
		}
		_changed(flags) {
			const { project } = this;
			if (flags & ChangeFlag.GEOMETRY) clearBoundsCache(this);
			if (flags & ChangeFlag.APPEARANCE) {
				project._bufferVersion++;
				project._changed(flags);
			}
			project._logChange("definition", this, flags);
		}
		get name() {
			return this._name;
		}
		set name(name) {
			if (this._key != null) throw new Error("Unable to rename a definition of the host.");
			this._name = name || null;
			this._changed(Change.ATTRIBUTE);
		}
		_serialize(options, dictionary) {
			return this._key != null ? ["@" + this._key] : this._serializeDefinition(options, dictionary);
		}
		_serializeDefinition(options, dictionary) {}
		get item() {
			return this._item;
		}
		set item(item) {
			this._setItem(item);
		}
		_setItem(item) {
			if (item._symbol) item = item.clone();
			if (this._item) this._item._symbol = null;
			this._item = item;
			item.remove();
			item.selected = false;
			item._symbol = this;
			this._changed(Change.GEOMETRY);
		}
		static {
			this.prototype._name = null;
		}
	};

//#endregion
//#region src/item/SymbolDefinition.ts
/**
	* Symbols allow you to place multiple instances of an item in your project.
	* This can save memory, since all instances of a symbol simply refer to the
	* original item and it can speed up moving around complex objects, since
	* internal properties such as segment lists and gradient positions don't need
	* to be updated with every transformation.
	*/
	var SymbolDefinition = class SymbolDefinition extends ItemDefinition {
		static {
			registerClasses$1({ SymbolDefinition: this });
		}
		constructor(item, props) {
			super();
			if (item) this._setItem(item);
			this.set(props);
		}
		_serializeDefinition(options, dictionary) {
			return dictionary.add(this, () => {
				const json = [this.className, this._item];
				if (this._name) json.push({ name: this._name });
				return serialize(json, options, false, dictionary);
			});
		}
		/**
		* Places an instance of the symbol in the project.
		*
		* @param position the position of the placed symbol
		*/
		place(position) {
			return new SymbolItem(this, position);
		}
		/**
		* Returns a copy of the symbol, with a copy of its item and its name.
		*/
		clone() {
			return new SymbolDefinition(this._item.clone(false), { name: this._name });
		}
		/**
		* Checks whether the symbol's definition is equal to the supplied symbol.
		*
		* @param symbol the symbol definition to compare with
		* @return {@true if they are equal}
		*/
		equals(symbol) {
			return symbol === this || symbol && this._item.equals(symbol._item) || false;
		}
	};

//#endregion
//#region src/item/SymbolItem.ts
/**
	* A symbol item represents an instance of a symbol which has been placed in a
	* Paper.js project. All instances share the symbol's definition, which they
	* draw as it is: styles set on a symbol item don't reach the items of the
	* definition, unlike `<use>` elements in SVG.
	*/
	var SymbolItem = class extends Item {
		constructor(definition, point) {
			super(isPlainObject(definition) ? definition : { definition: definition instanceof SymbolDefinition ? definition : new SymbolDefinition(definition) }, point);
		}
		_equals(item) {
			return this._definition === item._definition;
		}
		copyContent(source) {
			this.definition = source._definition;
		}
		/**
		* The symbol definition that the placed symbol refers to.
		*/
		get definition() {
			return this._definition;
		}
		set definition(definition) {
			this._definition = definition;
			this._changed(Change.GEOMETRY);
		}
		isEmpty() {
			return this._definition._item.isEmpty();
		}
		_getBounds(matrix, options) {
			const item = this._definition._item;
			return withInheritedStyle(this._style, () => item._getCachedBounds(item._matrix.prepended(matrix), options));
		}
		_hitTestSelf(point, options, viewMatrix) {
			const res = withInheritedStyle(this._style, () => this._definition._item._hitTest(point, Object.assign(Object.create(options), {
				all: false,
				match: null,
				class: null,
				type: null
			}), viewMatrix));
			if (res) res.item = this;
			return res;
		}
		_draw(ctx, param) {
			withInheritedStyle(this._style, () => drawItem(this._definition._item, ctx, Object.assign(Object.create(param), { updateMatrix: false })));
		}
		_drawGeometry(ctx, matrix) {
			drawGeometry(this._definition._item, ctx, matrix);
		}
		/**
		* Replaces the symbol item with a copy of its definition's item, which
		* keeps the symbol item's appearance: its matrix is applied to the copy,
		* its opacity, visibility, blend mode and other attributes are combined
		* with the copy's, and its name, data and selection are passed on.
		*
		* @return the copy of the definition's item, or `null` if the symbol item
		*     has no parent
		*/
		embed() {
			const item = this._parent ? this._createEmbedded() : null;
			return item && this.replaceWith(item) ? item : null;
		}
		_createEmbedded() {
			const item = this._definition._item.clone(false);
			const values = this._style._values;
			for (const child of [item, ...item.getItems({ match: () => true })]) if (!(child instanceof Group)) {
				for (const [key, value] of Object.entries(values)) if (child._style._values[key] === void 0) child._style.set({ [key]: value?.clone ? value.clone() : value });
			}
			item.transform(this._matrix);
			item._combineAppearance(this);
			return item;
		}
		static {
			registerClasses$1({ SymbolItem: this });
			Object.assign(this.prototype, {
				_applyMatrix: false,
				_canApplyMatrix: false,
				_boundsOptions: { stroke: true },
				_castsShadow: false,
				_serializeFields: {
					...Item.prototype._serializeFields,
					definition: null
				}
			});
		}
	};

//#endregion
//#region src/style/PatternDefinition.ts
	const levelsPerOctave = 4;
	const maxDenominator = 24;
	/**
	* A pattern definition repeats an item as the tile of pattern colors, which
	* fill and stroke items with it, see {@link Color#pattern}: a {@link Raster}
	* for image patterns, or any other item for vector patterns. As with symbol
	* definitions, the item is removed from the scene graph, and all pattern
	* colors that use the pattern share it, so they change along with it.
	*
	* @classexample {@paperscript height=200}
	* // A dotted pattern, filling and stroking a circle:
	* var dot = Path.circle({
	*     center: [5, 5],
	*     radius: 3,
	*     fillColor: 'red'
	* });
	*
	* // Repeat the dot every 10 points, and every 12 points in the stroke's
	* // pattern, with 2 points of spacing:
	* var pattern = new PatternDefinition(dot, {
	*     size: [10, 10]
	* });
	* var spaced = new PatternDefinition(dot.clone(), {
	*     size: [10, 10],
	*     spacing: 2
	* });
	*
	* var circle = Path.circle({
	*     center: view.center,
	*     radius: 70,
	*     fillColor: { pattern: pattern },
	*     strokeColor: {
	*         pattern: spaced,
	*         matrix: new Matrix().rotate(45)
	*     },
	*     strokeWidth: 20
	* });
	*/
	var PatternDefinition = class PatternDefinition extends ItemDefinition {
		static {
			registerClasses$1({ PatternDefinition: this });
		}
		#size = null;
		#spacing = null;
		#pitch = new Size(1, 1);
		#shift = new Point();
		#rightInFront = false;
		#bottomInFront = false;
		#canvases = {};
		/**
		* Creates a pattern definition.
		*
		* @param item the item to repeat, which is removed from the scene graph and
		*     becomes the pattern's tile content
		* @param options the tiles, their arrangement and the name of the pattern
		* @option [options.size] {Size} the size of the tiles without their spacing,
		*     that of the item's bounds by default
		* @option [options.spacing] {Size} the gap between the tiles
		* @option [options.pitch=[1, 1]] {Size} the distance between the columns and
		*     between the rows, in tiles
		* @option [options.shift=[0, 0]] {Point} the shift of each row or of each
		*     column, in tiles
		* @option [options.rightInFront=false] {Boolean} whether the tiles on the
		*     right lie over those on their left
		* @option [options.bottomInFront=false] {Boolean} whether the rows lie over
		*     the rows above them
		* @option [options.name] {String} the name of the pattern
		*/
		constructor(item, options) {
			super();
			if (item) this._setItem(item);
			if (options) this.set(options);
		}
		_serializeDefinition(options, dictionary) {
			return dictionary.add(this, () => {
				const json = [this._item];
				const defaults = new PatternDefinition()._getOptions();
				const props = Object.fromEntries(Object.entries(this._getOptions()).filter(([key, value]) => !equals(value, defaults[key])));
				if (this._name) props.name = this._name;
				if (Object.keys(props).length) json.push(props);
				return serialize(json, options, false, dictionary);
			});
		}
		_getOptions() {
			return {
				size: this.#size,
				spacing: this.#spacing,
				pitch: this.#pitch,
				shift: this.#shift,
				rightInFront: this.#rightInFront,
				bottomInFront: this.#bottomInFront
			};
		}
		_changed(flags) {
			super._changed(flags);
			if (flags & ChangeFlag.APPEARANCE) this.#canvases = {};
		}
		/**
		* The size of the tiles, without their {@link #spacing}. The item isn't
		* clipped by its tile: parts that reach beyond it lie over the tiles around
		* it, see {@link #rightInFront} and {@link #bottomInFront}.
		*
		* @default the size of the bounds of the pattern's item
		*/
		get size() {
			return this.#size ?? this._item.bounds.size;
		}
		set size(size) {
			this.#size = size == null ? null : new Size(size);
			this._changed(Change.STYLE);
		}
		/**
		* The gap between the tiles, horizontally and vertically, e.g. to leave
		* space around the item while the tiles follow its size. Negative values
		* move the tiles into each other.
		*
		* @default null
		*/
		get spacing() {
			return this.#spacing;
		}
		set spacing(spacing) {
			this.#spacing = spacing == null ? null : new Size(spacing);
			this._changed(Change.STYLE);
		}
		/**
		* The distance between the columns and between the rows of tiles, in tiles
		* with their spacing, e.g. `[0.75, 1]` for the columns of hexagons, which
		* lie a quarter into each other.
		*
		* @default [1, 1]
		*/
		get pitch() {
			return this.#pitch;
		}
		set pitch(pitch) {
			this.#pitch = new Size(pitch);
			this._changed(Change.STYLE);
		}
		/**
		* The shift of each row of tiles against the row above it, as `x`, or of
		* each column against the column to its left, as `y`, in tiles with their
		* spacing, e.g. `[0.5, 0]` for the rows of a brick wall, and `[0, 0.5]`
		* for the columns of hexagons. Only rows or columns can be shifted, not
		* both. Shifts are taken to the closest fractions of the distance between
		* the columns or rows, with denominators of up to 24.
		*
		* @default [0, 0]
		*/
		get shift() {
			return this.#shift;
		}
		set shift(shift) {
			const point = new Point(shift);
			if (point.x && point.y) throw new Error(`Invalid shift: '${point}', rows and columns can't both be shifted.`);
			this.#shift = point;
			this._changed(Change.STYLE);
		}
		/**
		* Specifies whether the tiles on the right lie over the tiles on their left
		* where the item reaches beyond its tile, or below them. Tiles are drawn row
		* by row, and the tiles that columns shift down by less than a row, as
		* hexagons do, stay in the row of their height.
		*
		* @default false
		*/
		get rightInFront() {
			return this.#rightInFront;
		}
		set rightInFront(rightInFront) {
			this.#rightInFront = rightInFront;
			this._changed(Change.STYLE);
		}
		/**
		* Specifies whether the rows of tiles lie over the rows above them where
		* the item reaches beyond its tile, or below them, see
		* {@link #rightInFront}.
		*
		* @default false
		*/
		get bottomInFront() {
			return this.#bottomInFront;
		}
		set bottomInFront(bottomInFront) {
			this.#bottomInFront = bottomInFront;
			this._changed(Change.STYLE);
		}
		/**
		* Returns a copy of the pattern, with a copy of its item and its name.
		*/
		clone() {
			return new PatternDefinition(this._item.clone(false), {
				...this._getOptions(),
				name: this._name
			});
		}
		/**
		* Checks whether the pattern is equal to the supplied pattern.
		*
		* @param pattern the pattern to compare with
		* @return {@true if they are equal}
		*/
		equals(pattern) {
			return pattern === this || pattern instanceof PatternDefinition && this._item.equals(pattern._item) && equals(this._getOptions(), pattern._getOptions());
		}
		_toCanvasStyle(ctx, matrix) {
			const transform = ctx.getTransform();
			const device = new Matrix(transform.a, transform.b, transform.c, transform.d, 0, 0).append(matrix);
			const scale = Math.max(Math.sqrt(device.a * device.a + device.b * device.b), Math.sqrt(device.c * device.c + device.d * device.d));
			const level = Math.ceil(Math.log(scale) / Math.LN2 * levelsPerOctave - EPSILON);
			const repeat = this._getRepeat();
			if (!repeat) return "rgba(0,0,0,0)";
			const { bounds } = repeat;
			const size = bounds.size.multiply(Math.pow(2, level / levelsPerOctave)).ceil();
			let canvas = this.#canvases[level];
			if (!canvas) {
				const OffscreenCanvas = getWindow()?.OffscreenCanvas;
				canvas = this.#canvases[level] = OffscreenCanvas ? new OffscreenCanvas(size.width, size.height) : getCanvas(size);
				const tileCtx = canvas.getContext("2d");
				const tileMatrix = new Matrix().scale(size.divide(bounds.size)).translate(bounds.point.negate());
				for (const offset of this._getOffsets(bounds)) {
					const matrix = tileMatrix.appended(new Matrix().translate(offset));
					tileCtx.save();
					matrix.applyToContext(tileCtx);
					drawItem(this._item, tileCtx, {
						matrices: [matrix],
						updateMatrix: false
					});
					tileCtx.restore();
				}
			}
			const pattern = ctx.createPattern(canvas, "repeat");
			const placement = matrix.appended(new Matrix().translate(bounds.point).scale(bounds.size.divide(size)));
			transform.a = placement.a;
			transform.b = placement.b;
			transform.c = placement.c;
			transform.d = placement.d;
			transform.e = placement.tx;
			transform.f = placement.ty;
			pattern.setTransform(transform);
			return pattern;
		}
		_getRepeat() {
			const { size, spacing } = this;
			const { width, height } = (spacing ? size.add(spacing) : size).multiply(this.#pitch);
			if (!(width > 0 && height > 0)) return null;
			const [rowShift, rows] = getFraction(this.#shift.x / this.#pitch.width);
			const [columnShift, columns] = getFraction(this.#shift.y / this.#pitch.height);
			return {
				bounds: new Rectangle(0, 0, width * columns, height * rows),
				matrix: new Matrix(width, height * columnShift / columns, width * rowShift / rows, height, 0, 0)
			};
		}
		_getOffsets(rect) {
			const offsets = [];
			const repeat = this._getRepeat();
			const bounds = this._item.previewBounds;
			if (repeat && !bounds.isEmpty()) {
				const { matrix } = repeat;
				const area = new Rectangle(rect.topLeft.subtract(bounds.bottomRight).add(GEOMETRIC_EPSILON), rect.bottomRight.subtract(bounds.topLeft).subtract(GEOMETRIC_EPSILON));
				const range = matrix.inverted()._transformBounds(area);
				const { floor, ceil } = Math;
				for (let y = floor(range.top); y <= ceil(range.bottom); y++) for (let x = floor(range.left); x <= ceil(range.right); x++) {
					const offset = matrix._transformPoint(new Point(x, y));
					if (area.contains(offset)) offsets.push(offset);
				}
				const getRow = (offset) => floor(offset.y / matrix.d + GEOMETRIC_EPSILON);
				const rowOrder = this.#bottomInFront ? 1 : -1;
				const columnOrder = this.#rightInFront ? 1 : -1;
				offsets.sort((a, b) => (getRow(a) - getRow(b)) * rowOrder || (a.x - b.x) * columnOrder);
			}
			return offsets;
		}
		_getTiles(bounds, matrix) {
			const inverse = matrix.inverted();
			const tiles = new Group({ insert: false });
			if (inverse) {
				for (const offset of this._getOffsets(inverse._transformBounds(bounds))) tiles.addChild(this._item.clone(false).translate(offset));
				tiles.transform(matrix);
			}
			return tiles;
		}
		/**
		* Returns the passed pattern if it is one already, or else a new pattern
		* that repeats the passed item.
		*
		* @param pattern the pattern, or the item to repeat
		*/
		static from(pattern) {
			return pattern instanceof PatternDefinition ? pattern : new PatternDefinition(pattern);
		}
	};
	function getFraction(value) {
		let fraction = [0, 1];
		let closest = Infinity;
		for (let denominator = 1; denominator <= maxDenominator; denominator++) {
			const numerator = Math.round(value * denominator);
			const distance = Math.abs(value - numerator / denominator);
			if (distance < closest - 1e-12) {
				fraction = [numerator, denominator];
				closest = distance;
			}
		}
		return fraction;
	}

//#endregion
//#region src/item/HitResult.ts
/**
	* A HitResult object contains information about the results of a hit test. It
	* is returned by {@link Item#hitTest(point)} and
	* {@link Project#hitTest(point)}.
	*/
	var HitResult = class extends Base {
		static {
			registerClasses$1({ HitResult: this });
		}
		/**
		* Describes the type of the hit result. For example, if you hit a segment
		* point, the type would be `'segment'`.
		*
		* @values 'segment', 'handle-in', 'handle-out', 'curve', 'stroke', 'fill',
		*     'bounds', 'center', 'position', 'pixel'
		*/
		type;
		/**
		* If the HitResult has a {@link HitResult#type} of `'bounds'`, this
		* property describes which corner of the bounding rectangle was hit.
		*
		* The names refer to the item's own bounding rectangle, transformed by its
		* {@link Item#matrix}, which is the rectangle that the item's selection
		* draws. On mirrored or rotated items, a handle can therefore appear
		* elsewhere on screen than its name says, while its opposite handle and
		* the rectangle's axes stay the ones to transform the item by. To choose
		* a cursor, use the direction from the rectangle's center to
		* {@link HitResult#point}, both in project coordinates.
		*
		* @values 'top-left', 'top-right', 'bottom-left', 'bottom-right',
		*     'left-center', 'top-center', 'right-center', 'bottom-center'
		*/
		name;
		/**
		* The item that was hit.
		*/
		item;
		/**
		* If the HitResult has a type of 'curve' or 'stroke', this property gives
		* more information about the exact position that was hit on the path.
		*/
		location;
		/**
		* If the HitResult has a type of 'stroke', 'segment', 'handle-in' or
		* 'handle-out', this property refers to the segment that was hit or that
		* is closest to the hitResult.location on the curve.
		*/
		segment;
		/**
		* Describes the actual coordinates of the segment, handle or bounding box
		* corner that was hit.
		*/
		point;
		offset;
		constructor(type, item, values) {
			super();
			this.type = type;
			this.item = item;
			if (values) Object.assign(this, values);
		}
		/**
		* If the HitResult has a type of 'pixel', this property refers to the color
		* of the pixel on the {@link Raster} that was hit.
		*/
		get color() {
			return this.type === "pixel" ? this.item.getPixel(this.offset) : null;
		}
		/**
		* Merges default options into options hash for #hitTest() calls.
		*
		* @private
		*/
		static getOptions(options) {
			return {
				type: null,
				tolerance: getScope().settings.hitTolerance,
				fill: !options,
				stroke: !options,
				segments: !options,
				handles: false,
				ends: false,
				position: false,
				center: false,
				bounds: false,
				guides: false,
				selected: false,
				...options
			};
		}
	};

//#endregion
//#region src/item/EffectInstance.ts
/**
	* The use of an {@link Effect} on an item, see {@link Item#effects}, with its
	* parameters. The parameters that the effect declares are also its
	* properties. Instances of effects that aren't registered keep their
	* parameters and leave what they get as it is, so that they still round-trip.
	*/
	var EffectInstance = class EffectInstance extends Base {
		#type;
		#effect;
		#linkedParameters;
		_visible;
		_item;
		_index;
		_parameters;
		constructor(props) {
			super();
			this.#type = props.type;
			this._visible = props.visible !== false;
			this._item = this._index = null;
			this.#setParameters(props.parameters);
		}
		#setParameters(parameters) {
			this._parameters = { ...parameters };
			this.#setEffect(Effect.get(this.#type));
		}
		#setEffect(effect) {
			if (effect) {
				const parameters = this._parameters;
				for (const [key, value] of Object.entries(effect._defaults)) if (parameters[key] === void 0) parameters[key] = value;
				Object.defineProperties(this, effect._accessors);
			}
			this.#effect = effect;
			this.#linkedParameters = null;
		}
		_getProps() {
			const props = {
				type: this.#type,
				parameters: { ...this._parameters }
			};
			if (!this._visible) props.visible = false;
			return props;
		}
		_serialize(options, dictionary) {
			return serialize(this._getProps(), options, true, dictionary);
		}
		_changed() {
			this._item?._changed(Change.ATTRIBUTE);
		}
		/**
		* The type of the effect that the instance uses, also when it isn't
		* registered.
		*/
		get type() {
			return this.#type;
		}
		/**
		* The effect that the instance uses, registered under its {@link #type},
		* or `null` if there is none.
		*/
		get effect() {
			const effect = Effect.get(this.#type);
			if (effect !== this.#effect) this.#setEffect(effect);
			return effect;
		}
		/**
		* Whether the effect applies. Effects that aren't visible are skipped.
		*
		* @default true
		*/
		get visible() {
			return this._visible;
		}
		set visible(visible) {
			this._visible = !!visible;
			this._changed();
		}
		/**
		* The parameters of the instance. Changing them on the returned object
		* updates it, as setting them as its properties does. Parameters that it
		* doesn't have yet are added by setting them all, as are changes within
		* values such as arrays.
		*
		* @example
		* var instance = path.addEffect({
		*     type: 'offset',
		*     parameters: { distance: 10 }
		* });
		* instance.parameters.distance = 20; // Redraws.
		* instance.parameters = { distance: 5, join: 'round' };
		*/
		get parameters() {
			let linked = this.#linkedParameters;
			if (!linked) {
				linked = this.#linkedParameters = {};
				for (const key of Object.keys(this._parameters)) Object.defineProperty(linked, key, {
					enumerable: true,
					get: () => this._parameters[key],
					set: (value) => {
						this._parameters[key] = value;
						this._changed();
					}
				});
				Object.preventExtensions(linked);
			}
			return linked;
		}
		set parameters(parameters) {
			this.#setParameters(parameters);
			this._changed();
		}
		/**
		* The item that the instance is part of.
		*/
		get item() {
			return this._item;
		}
		/**
		* The index of the instance in the {@link Item#effects} of its item.
		*/
		get index() {
			return this._index;
		}
		/**
		* Removes the instance from its item.
		*
		* @return {@true if the instance was removed}
		*/
		remove() {
			return !!this._item?.removeEffect(this._index);
		}
		/**
		* Checks whether the instance is equal to the supplied one.
		*
		* @param instance the instance to compare with
		* @return {@true if they are equal}
		*/
		equals(instance) {
			return instance === this || instance instanceof EffectInstance && this.#type === instance.#type && this._visible === instance._visible && equals(this._parameters, instance._parameters) || false;
		}
		static {
			registerClasses$1({ EffectInstance: this });
			this.prototype._compactSerialize = true;
		}
	};

//#endregion
//#region src/item/Effect.ts
/**
	* A live effect, which derives what is drawn from an item without changing
	* the item itself, as the effects in Illustrator do. Creating one registers it
	* under its type, replacing any effect registered there before, and items use
	* it by that type, see {@link Item#effects}, each through an
	* {@link EffectInstance} with its own parameters. Hosts read from
	* {@link #interactive} whether to draw it during interactions too.
	*
	* @example
	* new Effect({
	*     type: 'shrink',
	*     label: 'Shrink',
	*     parameters: {
	*         amount: { label: 'Amount', type: 'number', value: 0.5 }
	*     },
	*     onApply: function(event) {
	*         return event.art.scale(this.amount);
	*     }
	* });
	* path.addEffect({ type: 'shrink', parameters: { amount: 0.8 } });
	*/
	var Effect = class Effect extends Base {
		static {
			registerClasses$1({ Effect: this });
		}
		static _version = 0;
		#type;
		#label;
		#parameters;
		#interactive;
		_defaults;
		_accessors;
		/**
		* The function that applies the effect, called with the instance as
		* `this`, and returning what the effect makes of the art that it gets,
		* which it doesn't change. The function receives an event object with
		* these fields:
		*
		* @option event.art {Item} the item to apply the effect to, or what the
		*     effect before it returned
		* @option event.item {Item} the item that the instance is part of
		*/
		onApply;
		/**
		* The function that hosts call when the user edits the parameters of an
		* instance, with the instance as `this`, to set its properties. Paper.js
		* itself doesn't call it.
		*/
		onEditParameters;
		/**
		* Creates an effect and registers it under its type.
		*
		* @param props the {@link #type} of the effect, its {@link #label},
		*     {@link #parameters} and {@link #interactive}, and {@link #onApply}
		*     and {@link #onEditParameters}
		*/
		constructor(props) {
			super();
			const defaults = {};
			const accessors = {};
			this.#type = props.type;
			this.#label = props.label || props.type;
			this.#parameters = props.parameters ?? {};
			this.#interactive = !!props.interactive;
			this.onApply = props.onApply ?? null;
			this.onEditParameters = props.onEditParameters ?? null;
			for (const [key, parameter] of Object.entries(this.#parameters)) {
				if (key in EffectInstance.prototype) throw new Error(`Invalid parameter name: '${key}'.`);
				defaults[key] = parameter.value;
				accessors[key] = {
					configurable: true,
					get() {
						return this._parameters[key];
					},
					set(value) {
						this._parameters[key] = value;
						this._changed();
					}
				};
			}
			this._defaults = defaults;
			this._accessors = accessors;
			Effect.add(this);
		}
		/**
		* The type that the effect is registered under, and that items use it by.
		*/
		get type() {
			return this.#type;
		}
		/**
		* The label of the effect, for hosts to show to users.
		*
		* @default the type
		*/
		get label() {
			return this.#label;
		}
		/**
		* The declared parameters of the effect by their names, as objects that
		* describe them for hosts to build their settings from, with the default
		* as their `value`, e.g.
		* `{ label: 'Amount', type: 'number', range: [0, 100], value: 10 }`.
		* The instances of the effect have them as properties.
		*/
		get parameters() {
			return this.#parameters;
		}
		/**
		* Specifies whether the effect is quick enough for hosts to draw it during
		* interactions, while the user drags or edits an item with the host's own
		* tools, and not only once they end. Paper.js itself doesn't read it.
		*
		* @default false
		*/
		get interactive() {
			return this.#interactive;
		}
		/**
		* Removes the effect from the registered effects.
		*
		* @return {@true if the effect was registered}
		*/
		remove() {
			return Effect.remove(this);
		}
		/**
		* Registers the effect under its type, replacing any effect registered
		* there before. Effects register themselves when they are created.
		*
		* @param effect the effect to register
		* @return the effect
		*/
		static add(effect) {
			getEffects()[effect.#type] = effect;
			Effect._version++;
			return effect;
		}
		/**
		* Returns the effect registered under the type.
		*
		* @param type the type of the effect
		* @return the effect, or `null`
		*/
		static get(type) {
			const effects = getEffects();
			return Object.hasOwn(effects, type) ? effects[type] : null;
		}
		/**
		* Returns all registered effects.
		*
		* @return the effects
		*/
		static getAll() {
			return Object.values(getEffects());
		}
		/**
		* Removes the effect from the registered effects.
		*
		* @param effect the effect to remove
		* @return {@true if the effect was registered}
		*/
		static remove(effect) {
			const effects = getEffects();
			const type = effect.#type;
			if (effects[type] === effect) {
				delete effects[type];
				Effect._version++;
				return true;
			}
			return false;
		}
	};
	let effectsByType = null;
	function getEffects() {
		if (!effectsByType) {
			effectsByType = {};
			registerEffects();
		}
		return effectsByType;
	}
	function registerEffects() {
		new Effect({
			type: "offset",
			label: "Offset Path",
			parameters: {
				distance: {
					label: "Distance",
					type: "number",
					units: "point",
					value: 0
				},
				join: {
					label: "Join",
					type: "list",
					options: [
						"miter",
						"round",
						"bevel"
					],
					value: "miter"
				},
				miterLimit: {
					label: "Miter Limit",
					type: "number",
					value: 10
				}
			},
			onApply(event) {
				const { distance, join, miterLimit } = this;
				return applyToPaths(event.art, (path) => path.offset(distance, {
					join,
					miterLimit,
					insert: false
				}));
			}
		});
		new Effect({
			type: "outline",
			label: "Outline Stroke",
			onApply(event) {
				return applyToPaths(event.art, expandStroke);
			}
		});
	}
	function applyToPaths(art, func) {
		if (art instanceof PathItem) return func(art);
		const children = art._children;
		if (children) for (let i = children.length - 1; i >= 0; i--) {
			const child = children[i];
			const result = applyToPaths(child, func);
			if (result !== child) child.replaceWith(result);
		}
		return art;
	}

//#endregion
//#region src/item/Project.ts
/**
	* A Project object in Paper.js is what usually is referred to as the document:
	* The top level object that holds all the items contained in the scene graph.
	* As the term document is already taken in the browser context, it is called
	* Project.
	*
	* Projects allow the manipulation of the styles that are applied to all newly
	* created items, give access to the selected items, and will in future versions
	* offer ways to query for items in the scene graph defining specific
	* requirements, and means to persist and load from different formats, such as
	* SVG and PDF.
	*
	* The currently active project can be accessed through the
	* {@link PaperScope#project} variable.
	*
	* An array of all open projects is accessible through the
	* {@link PaperScope#projects} variable.
	*/
	var Project = class extends PaperScopeItem {
		_children;
		_namedChildren;
		_activeLayer;
		_currentStyle;
		_hosting = null;
		_view;
		_selectionItems;
		_selectionCount;
		_drawCount;
		_updateVersion;
		_bufferVersion;
		/**
		* Creates a Paper.js project containing one empty {@link Layer}, referenced
		* by {@link Project#activeLayer}.
		*
		* Note that when working with PaperScript, a project is automatically
		* created for us and the {@link PaperScope#project} variable points to it.
		*
		* @param element the HTML canvas element that should be used as the element
		*     for the view, or an ID string by which to find the element, or the
		*     size of the canvas to be created for usage in a web worker.
		*/
		constructor(element) {
			super(true);
			this._children = [];
			this._namedChildren = {};
			this._activeLayer = null;
			this._currentStyle = new Style(null, null, this);
			this._view = View.create(this, element ?? getCanvas({
				width: 1,
				height: 1
			}));
			this._selectionItems = {};
			this._selectionCount = 0;
			this._drawCount = 0;
			this._updateVersion = 0;
			this._bufferVersion = 0;
		}
		_serialize(options, dictionary) {
			return serialize(this._children, options, true, dictionary);
		}
		/**
		* Private notifier that is called whenever a change occurs in the project.
		*
		* @param flags describes what exactly has changed
		* @param item the item that has caused the change
		*/
		_changed(flags, item) {
			if (flags & ChangeFlag.APPEARANCE) {
				const view = this._view;
				if (view) {
					view._needsUpdate = true;
					if (!view._requested && view._autoUpdate) view.requestUpdate();
				}
			}
			if (item) {
				if (item.isInserted()) this._logChange("item", item, flags);
				this._hosting?.changed(item);
			}
		}
		_logChange(name, object, flags) {
			const changes = this._changes;
			if (changes) {
				const changesById = this._changesById;
				const id = object._id;
				let entry = changesById[id];
				if (entry) entry.flags |= flags;
				else {
					entry = changesById[id] = {
						flags,
						[name]: object
					};
					changes.push(entry);
				}
			}
		}
		/**
		* Specifies whether the project logs the changes of its items, to be
		* retrieved through {@link #takeChanges()}. This allows hosts that keep
		* their own document to update only what has changed.
		*
		* @default false
		*/
		get trackChanges() {
			return !!this._changes;
		}
		set trackChanges(trackChanges) {
			if (!this._changes !== !trackChanges) {
				this._changes = trackChanges ? [] : null;
				this._changesById = trackChanges ? {} : null;
			}
		}
		/**
		* Returns the changes logged since tracking was activated or since the
		* last call, and clears the log. Each item is listed once, with the
		* {@link ChangeFlag} values of all its changes combined. Removed items are
		* listed with the `ChangeFlag.INSERTION` flag, and items that moved to
		* another project are left out, as that one lists them. Symbol and pattern
		* definitions whose item, tile, spacing or name changed are listed too,
		* as `{ definition, flags }`.
		*
		* @return the changes as `{ item, flags }` and `{ definition, flags }`
		*     objects, or `null` if {@link #trackChanges} is off
		*/
		takeChanges() {
			const hosting = this._hosting;
			return hosting ? hosting.takeChanges(() => this.#takeChanges()) : this.#takeChanges();
		}
		#takeChanges() {
			let changes = this._changes;
			if (changes) {
				this._changes = [];
				this._changesById = {};
				changes = changes.filter(({ item }) => !item || item._project === this);
			}
			return changes ?? null;
		}
		/**
		* Checks whether changes were logged since tracking was activated or since
		* the last call of {@link #takeChanges()}, without taking them.
		*
		* @return {@true if changes were logged}
		*/
		hasChanges() {
			return !!this._changes?.length || !!this._hosting?.hasChanges();
		}
		/**
		* Clears the project by removing all {@link Project#layers}.
		*/
		clear() {
			const children = this._children;
			for (let i = children.length - 1; i >= 0; i--) children[i].remove();
		}
		/**
		* Checks whether the project has any content or not.
		*/
		isEmpty() {
			return !this._children.length;
		}
		/**
		* Removes this project from the {@link PaperScope#projects} list, and also
		* removes its view, if one was defined.
		*
		* @return {@true if the project was removed}
		*/
		remove() {
			if (!super.remove()) return false;
			this._view?.remove();
			return true;
		}
		/**
		* The reference to the project's view.
		*/
		get view() {
			return this._view;
		}
		/**
		* The currently active path style. All selected items and newly
		* created items will be styled with this style.
		*
		* @example {@paperscript}
		* project.currentStyle = {
		*     fillColor: 'red',
		*     strokeColor: 'black',
		*     strokeWidth: 5
		* }
		*
		* // The following paths will take over all style properties of
		* // the current style:
		* var path = Path.circle(new Point(75, 50), 30);
		* var path2 = Path.circle(new Point(175, 50), 20);
		*
		* @example {@paperscript}
		* project.currentStyle.fillColor = 'red';
		*
		* // The following path will take over the fill color we just set:
		* var path = Path.circle(new Point(75, 50), 30);
		* var path2 = Path.circle(new Point(175, 50), 20);
		*/
		get currentStyle() {
			return this._currentStyle;
		}
		set currentStyle(style) {
			this._currentStyle.set(style);
		}
		/**
		* The index of the project in the {@link PaperScope#projects} list.
		*/
		get index() {
			return this._index;
		}
		/**
		* {@grouptitle Project Content}
		*
		* The layers contained within the project.
		*/
		get layers() {
			return this._children;
		}
		/**
		* The layer which is currently active. New items will be created on this
		* layer by default.
		*/
		get activeLayer() {
			return this._activeLayer ?? new Layer({
				project: this,
				insert: true
			});
		}
		/**
		* The symbol definitions shared by all symbol items contained in the
		* project.
		*/
		get symbolDefinitions() {
			if (this._hosting) return this._hosting.getDefinitions(SymbolDefinition);
			const definitions = [];
			const ids = {};
			this.getItems({
				class: SymbolItem,
				match(item) {
					const definition = item._definition;
					const id = definition._id;
					if (!ids[id]) {
						ids[id] = true;
						definitions.push(definition);
					}
					return false;
				}
			});
			return definitions;
		}
		/**
		* The pattern definitions that the fill and stroke colors of the items in
		* the project use.
		*/
		get patternDefinitions() {
			if (this._hosting) return this._hosting.getDefinitions(PatternDefinition);
			const definitions = [];
			const ids = {};
			this.getItems({ match(item) {
				const style = item._style;
				for (const key of ["fillColor", "strokeColor"]) {
					const color = style._get(key, true);
					const definition = color?.type === "pattern" && color.pattern;
					if (definition && !ids[definition._id]) {
						ids[definition._id] = true;
						definitions.push(definition);
					}
				}
				return false;
			} });
			return definitions;
		}
		/**
		* The selected items contained within the project, in the order they are
		* drawn in, with groups before their children.
		*/
		get selectedItems() {
			const items = [];
			for (const item of Object.values(this._selectionItems)) {
				const selection = item._selection;
				if (selection & ItemSelection.ITEM && item.isInserted()) items.push(item);
				else if (!selection) this._updateSelection(item);
			}
			const entries = items.map((item) => {
				const indices = [];
				for (let owner = item; owner; owner = owner._parent) indices.push(owner._index);
				return {
					item,
					indices: indices.reverse()
				};
			});
			entries.sort(({ indices: indices1 }, { indices: indices2 }) => {
				for (let i = 0; i < indices1.length && i < indices2.length; i++) if (indices1[i] !== indices2[i]) return indices1[i] - indices2[i];
				return indices1.length - indices2.length;
			});
			return entries.map(({ item }) => item);
		}
		_updateSelection(item, remove) {
			const { id } = item;
			const selectionItems = this._selectionItems;
			if (item._selection && !remove && item.isInserted()) {
				if (selectionItems[id] !== item) {
					this._selectionCount++;
					selectionItems[id] = item;
				}
			} else if (selectionItems[id] === item) {
				this._selectionCount--;
				delete selectionItems[id];
			}
		}
		/**
		* Selects all items in the project.
		*/
		selectAll() {
			for (const child of this._children) child.fullySelected = true;
		}
		/**
		* Deselects all selected items in the project.
		*/
		deselectAll() {
			for (const item of Object.values(this._selectionItems)) item.fullySelected = false;
		}
		/**
		* {@grouptitle Hierarchy Operations}
		*
		* Adds the specified layer at the end of this project's {@link #layers}
		* list.
		*
		* @param layer the layer to be added to the project
		* @return the added layer, or `null` if adding was not possible
		*/
		addLayer(layer) {
			return this.insertLayer(void 0, layer);
		}
		/**
		* Inserts the specified layer at the specified index in this project's
		* {@link #layers} list.
		*
		* @param index the index at which to insert the layer
		* @param layer the layer to be inserted in the project
		* @return the inserted layer, or `null` if inserting was not possible
		*/
		insertLayer(index, layer) {
			const hosted = layer instanceof Layer && findFeature("hosted");
			return hosted ? hosted.insert(this, [layer], () => this.#insertLayer(index, layer)) : this.#insertLayer(index, layer);
		}
		#insertLayer(index, layer) {
			if (layer instanceof Layer) {
				layer._remove(false, true);
				splice(this._children, [layer], index, 0);
				layer._setProject(this, true);
				const name = layer._name;
				if (name) layer.name = name;
				if (this._changes) layer._changed(Change.INSERTION);
				if (!this._activeLayer) this._activeLayer = layer;
				return layer;
			} else return null;
		}
		_insertItem(index, item, _created) {
			const res = this.insertLayer(index, item) || (this._activeLayer || this._insertItem(void 0, new Layer(Item.NO_INSERT), true)).insertChild(index, item);
			if (_created && res instanceof Layer) res.activate();
			return res;
		}
		/**
		* {@grouptitle Hit-testing, Fetching and Matching Items}
		*
		* Performs a hit-test on the items contained within the project at the
		* location of the specified point.
		*
		* The options object allows you to control the specifics of the hit-test.
		* Without options, `fill`, `stroke` and `segments` are hit-tested. As soon
		* as an options object is passed, only the hit-tests that it sets to `true`
		* are performed. It may contain a combination of the following values:
		*
		* @option [options.tolerance={@link PaperScope#settings}.hitTolerance]
		*     {Number} the tolerance of the hit-test, in project coordinates
		* @option options.class {Function} only hit-test against a specific item
		*     class, or any of its sub-classes, by providing the constructor
		*     function against which an `instanceof` check is performed:
		*     {@values  Group, Layer, Path, CompoundPath, Shape, Raster,
		*     SymbolItem, PointText, ...}
		* @option options.match {Function} a match function to be called for each
		*     found hit result: Return `true` to return the result, `false` to keep
		*     searching
		* @option options.fill {Boolean} hit-test the fill of items
		* @option options.stroke {Boolean} hit-test the stroke of path items,
		*     taking into account the setting of stroke color and width
		* @option options.segments {Boolean} hit-test for {@link Segment#point} of
		*     {@link Path} items
		* @option options.curves {Boolean} hit-test the curves of path items,
		*     without taking the stroke color or width into account
		* @option options.handles {Boolean} hit-test for the handles ({@link
		*     Segment#handleIn} / {@link Segment#handleOut}) of path segments.
		* @option options.ends {Boolean} only hit-test for the first or last
		*     segment points of open path items
		* @option options.position {Boolean} hit-test the {@link Item#position} of
		*     of items, which depends on the setting of {@link Item#pivot}
		* @option options.center {Boolean} hit-test the {@link Rectangle#center} of
		*     the bounding rectangle of items ({@link Item#bounds})
		* @option options.bounds {Boolean} hit-test the corners and side-centers of
		*     the bounding rectangle of items ({@link Item#bounds})
		* @option options.guides {Boolean} only hit-test items that have {@link
		*     Item#guide} set to `true`
		* @option options.selected {Boolean} only hit selected items
		*
		* @param point the point where the hit-test should be performed
		* @param [options={ fill: true, stroke: true, segments: true,
		*     tolerance: settings.hitTolerance }]
		* @return a hit result object that contains more information about what
		*     exactly was hit or `null` if nothing was hit
		*/
		hitTest(point, options) {
			return hitTest(this, point, options);
		}
		/**
		* Performs a hit-test on the items contained within the project at the
		* location of the specified point, returning all found hits.
		*
		* The options object allows you to control the specifics of the hit-
		* test. See {@link #hitTest(point[, options])} for a list of all options.
		*
		* @param point the point where the hit-test should be performed
		* @param [options={ fill: true, stroke: true, segments: true,
		*     tolerance: settings.hitTolerance }]
		* @return hit result objects for all hits, describing what exactly was
		*     hit, or an empty array if nothing was hit
		* @see #hitTest(point[, options])
		*/
		hitTestAll(point, options) {
			return hitTestAll(this, point, options);
		}
		_hitTest(point, options, viewMatrix) {
			return hitTestChildren(this, point, options, viewMatrix);
		}
		/**
		*
		* Fetch items contained within the project whose properties match the
		* criteria in the specified object.
		*
		* Extended matching of properties is possible by providing a comparator
		* function or regular expression. Matching points, colors only work as a
		* comparison of the full object, not partial matching (e.g. only providing
		* the x-coordinate to match all points with that x-value). Partial
		* matching does work for {@link Item#data}.
		*
		* Matching items against a rectangular area is also possible, by setting
		* either `options.inside` or `options.overlapping` to a rectangle
		* describing the area in which the items either have to be fully or partly
		* contained.
		*
		* @option [options.recursive=true] {Boolean} whether to loop recursively
		*     through all children, or stop at the current level
		* @option options.match {Function} a match function to be called for each
		*     item, allowing the definition of more flexible item checks that are
		*     not bound to properties. If no other match properties are defined,
		*     this function can also be passed instead of the `match` object
		* @option options.class {Function} the constructor function of the item
		*     type to match against
		* @option options.inside {Rectangle} the rectangle in which the items need
		*     to be fully contained
		* @option options.overlapping {Rectangle} the rectangle with which the
		*     items need to at least partly overlap
		*
		* @see Item#matches(options)
		* @see Item#getItems(options)
		* @param options the criteria to match against
		* @return the list of matching items contained in the project, in their
		*     stacking order from bottom to top, with each item listed before its
		*     own descendants
		*
		* @example {@paperscript} // Fetch all selected path items:
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* // Select path2:
		* path2.selected = true;
		*
		* // Fetch all selected path items:
		* var items = project.getItems({
		*     selected: true,
		*     class: Path
		* });
		*
		* // Change the fill color of the selected path to red:
		* items[0].fillColor = 'red';
		*
		* @example {@paperscript} // Fetch all items with a specific fill color:
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'purple'
		* });
		*
		* // Fetch all items with a purple fill color:
		* var items = project.getItems({
		*     fillColor: 'purple'
		* });
		*
		* // Select the fetched item:
		* items[0].selected = true;
		*
		* @example {@paperscript} // Fetch items at a specific position:
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* // Fetch all path items positioned at {x: 150, y: 150}:
		* var items = project.getItems({
		*     position: [150, 50]
		* });
		*
		* // Select the fetched path:
		* items[0].selected = true;
		*
		* @example {@paperscript} // Fetch items using a comparator function:
		*
		* // Create a circle shaped path:
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black'
		* });
		*
		* // Create a circle shaped path with 50% opacity:
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'black',
		*     opacity: 0.5
		* });
		*
		* // Fetch all items whose opacity is smaller than 1
		* var items = paper.project.getItems({
		*     opacity: function(value) {
		*         return value < 1;
		*     }
		* });
		*
		* // Select the fetched item:
		* items[0].selected = true;
		*
		* @example {@paperscript} // Fetch items using a comparator function (2):
		*
		* // Create a rectangle shaped path (4 segments):
		* var path1 = Path.rectangle({
		*     from: [25, 25],
		*     to: [75, 75],
		*     strokeColor: 'black',
		*     strokeWidth: 10
		* });
		*
		* // Create a line shaped path (2 segments):
		* var path2 = Path.line({
		*     from: [125, 50],
		*     to: [175, 50],
		*     strokeColor: 'black',
		*     strokeWidth: 10
		* });
		*
		* // Fetch all paths with 2 segments:
		* var items = project.getItems({
		*     class: Path,
		*  segments: function(segments) {
		*         return segments.length == 2;
		*  }
		* });
		*
		* // Select the fetched path:
		* items[0].selected = true;
		*
		* @example {@paperscript} // Match (nested) properties of the data property:
		*
		* // Create a black circle shaped path:
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black',
		*     data: {
		*         person: {
		*             name: 'john',
		*             length: 200,
		*             hair: true
		*         }
		*     }
		* });
		*
		* // Create a red circle shaped path:
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'red',
		*     data: {
		*         person: {
		*             name: 'john',
		*             length: 180,
		*             hair: false
		*         }
		*     }
		* });
		*
		* // Fetch all items whose data object contains a person
		* // object whose name is john and length is 180:
		* var items = paper.project.getItems({
		*     data: {
		*         person: {
		*             name: 'john',
		*             length: 180
		*         }
		*     }
		* });
		*
		* // Select the fetched item:
		* items[0].selected = true;
		*
		* @example {@paperscript} // Match strings using regular expressions:
		*
		* // Create a path named 'aardvark':
		* var path1 = Path.circle({
		*     center: [50, 50],
		*     radius: 25,
		*     fillColor: 'black',
		*     name: 'aardvark'
		* });
		*
		* // Create a path named 'apple':
		* var path2 = Path.circle({
		*     center: [150, 50],
		*     radius: 25,
		*     fillColor: 'black',
		*     name: 'apple'
		* });
		*
		* // Create a path named 'banana':
		* var path2 = Path.circle({
		*     center: [250, 50],
		*     radius: 25,
		*     fillColor: 'black',
		*     name: 'banana'
		* });
		*
		* // Fetch all items that have a name starting with 'a':
		* var items = project.getItems({
		*     name: /^a/
		* });
		*
		* // Change the fill color of the matched items:
		* for (var i = 0; i < items.length; i++) {
		*  items[i].fillColor = 'red';
		* }
		*/
		getItems(options) {
			return getItems(this, options);
		}
		/**
		* Fetch the first item contained within the project whose properties
		* match the criteria in the specified object.
		* Extended matching is possible by providing a compare function or
		* regular expression. Matching points, colors only work as a comparison
		* of the full object, not partial matching (e.g. only providing the
		* x-coordinate to match all points with that x-value). Partial matching
		* does work for {@link Item#data}.
		*
		* See {@link #getItems(options)} for a selection of illustrated examples.
		*
		* @param options the criteria to match against
		* @return the first item in the project matching the given criteria
		*/
		getItem(options) {
			return getItems(this, options, null, true)[0] ?? null;
		}
		/**
		* Imports (deserializes) the stored JSON data into the project.
		* Note that the project is not cleared first. You can call
		* {@link Project#clear()} to do so. In hosted projects, references to the
		* definitions of the host, as `['@pattern/Dots']`, import as these
		* definitions, see {@link #host}.
		*
		* @param json the JSON data to import from
		* @return the imported item
		*/
		importJSON(json) {
			this.activate();
			const layer = this._activeLayer;
			const hosting = this._hosting;
			return importJSON(json, layer?.isEmpty() ? layer : null, hosting && ((key) => hosting.getDefinition(key)));
		}
		/**
		* Exports the project with all its layers and child items as an SVG DOM,
		* all contained in one top level SVG group node.
		*
		* @option [options.bounds='view'] {String|Rectangle} the bounds of the area
		*     to export, either as a string ({@values 'view', 'content'}), or a
		*     {@link Rectangle} object: `'view'` uses the view bounds,
		*     `'content'` uses the stroke bounds of all content
		* @option [options.matrix=paper.view.matrix] {Matrix} the matrix with which
		*     to transform the exported content: If `options.bounds` is set to
		*     `'view'`, `paper.view.matrix` is used, for all other settings of
		*     `options.bounds` the identity matrix is used.
		* @option [options.asString=false] {Boolean} whether a SVG node or a
		*     `String` is to be returned
		* @option [options.precision=5] {Number} the amount of fractional digits in
		*     numbers used in SVG data
		* @option [options.matchShapes=false] {Boolean} whether path items should
		*     be converted to SVG shape items (rect, circle, ellipse,
		*     line, polyline, polygon), if their geometries match
		* @option [options.embedImages=true] {Boolean} whether raster images should
		*     be embedded as base64 data inlined in the xlink:href attribute, or
		*     kept as a link to their external URL.
		* @option [options.reuseImages=false] {Boolean} whether raster images with
		*     the same content should only be exported once into the `<defs>`
		*     element, and placed through `<use>` elements referencing it
		* @option [options.idPrefix=''] {String} a prefix for the ids generated
		*     for definitions such as gradients, clip paths and symbols, to keep
		*     them unique when several exported SVGs are placed in one document
		* @option [options.reduceAttributes=true] {Boolean} whether to only include
		*     style attributes in the SVG output that differ from their parents,
		*     or to always include them (much faster but leading to redundancies).
		* @option [options.processNode] {Function} the function to process the
		*     SVG node made for each exported item, receiving an object with the
		*     `item` and its `node`: It can change the node, e.g. to add attributes
		*     that Paper.js doesn't export, or return a node to replace it with. It
		*     is called before the item's name, style, visibility and data are set
		*     on the node, which replace attributes of the same names.
		*
		* @param [options] the export options
		* @return the project converted to an SVG node or a `String`, depending
		*     on `options.asString`
		*
		* @example
		* // Export layers as Inkscape layers. Setting the attributes with their
		* // namespace has the exported SVG declare it:
		* var ns = 'http://www.inkscape.org/namespaces/inkscape';
		* var svg = project.exportSVG({
		*     asString: true,
		*     processNode: function(arg) {
		*         var item = arg.item;
		*         if (item instanceof Layer) {
		*             arg.node.setAttributeNS(ns, 'inkscape:groupmode', 'layer');
		*             if (item.name)
		*                 arg.node.setAttributeNS(ns, 'inkscape:label', item.name);
		*         }
		*     }
		* });
		*/
		exportSVG(options) {
			return getFeature("svg").exportProjectSVG(this, options);
		}
		/**
		* Converts the provided SVG content into Paper.js items and adds them to
		* the active layer of this project.
		* Note that the project is not cleared first. You can call
		* {@link Project#clear()} to do so.
		*
		* `<symbol>` elements are imported as {@link SymbolDefinition} items, and
		* the `<use>` elements that place them as {@link SymbolItem} items. The
		* styles that `<use>` elements inherit don't reach the symbols' content.
		*
		* The layers of SVG content that Paper.js exported become layers of this
		* project again, and are returned as an array instead of a group, with
		* the transformation of a zoomed or scrolled view that they were exported
		* from. Content beside the layers goes into a layer of its own, below
		* them. Layers inside other groups come back as {@link Layer} items inside
		* the imported group.
		*
		* To load SVG from a URL or a file, see {@link #loadSVG(source)}.
		*
		* @option [options.expandShapes=false] {Boolean} whether imported shape
		*     items should be expanded to path items
		* @option [options.crossOrigin] {String} the {@link Raster#crossOrigin}
		*     value of the rasters created for `<image>` elements, to load their
		*     images with CORS
		* @option [options.fetchImages=true] {Boolean} whether `<image>` elements
		*     that link to files or URLs are imported, loading their images: Turn
		*     it off for untrusted SVG on servers, which could otherwise read local
		*     files and make requests. Images inlined as `data:` URLs are always
		*     imported
		* @option [options.insert=true] {Boolean} whether the imported items should
		*     be added to the project that `importSVG()` is called on
		* @option [options.applyMatrix={@link PaperScope#settings}.applyMatrix]
		*     {Boolean} whether the imported items should have their transformation
		*     matrices applied to their contents or not
		* @option [options.processItem] {Function} the function to process the
		*     item made for each imported SVG element, receiving an object with
		*     the `item` and its `node`: It can read attributes that Paper.js
		*     doesn't import, or return an item to replace it with. It is called
		*     after the element's attributes and data are applied to the item, so
		*     it can extend `item.data`. A replacement item doesn't receive them:
		*     copy them over from `item` as needed.
		*
		* @param svg the SVG content to import, either as a SVG DOM node, a string
		*     containing SVG content, or the id of an SVG element in the document
		* @param [options] the import options
		* @return the newly created Paper.js item containing the converted SVG
		*     content, or its layers
		*
		* @example
		* // Keep the SVG `class` attribute of items in their data, and export it
		* // again:
		* var item = project.importSVG(svg, {
		*     processItem: function(arg) {
		*         var className = arg.node.getAttribute('class');
		*         if (className)
		*             arg.item.data.className = className;
		*     }
		* });
		* var exported = project.exportSVG({
		*     processNode: function(arg) {
		*         var className = arg.item.data.className;
		*         if (className)
		*             arg.node.setAttribute('class', className);
		*     }
		* });
		*/
		importSVG(svg, options) {
			this.activate();
			return getFeature("svg").importSVG(svg, options, this);
		}
		/**
		* Loads SVG from a URL or a file, and imports it as
		* {@link #importSVG(svg)} does, with the same options.
		*
		* URLs are fetched as they are, so validate URLs that come from untrusted
		* sources first, especially on servers, where they could reach internal
		* addresses.
		*
		* @param source the URL of the SVG file to fetch, or a `File` to read,
		*     e.g. from a file input
		* @param [options] the import options, see {@link #importSVG(svg)}
		* @return a promise of the imported item, or its layers
		*
		* @example
		* var item = await project.loadSVG('drawing.svg');
		*/
		loadSVG(source, options) {
			this.activate();
			return getFeature("svg").loadSVG(source, options, this);
		}
		removeOn(type) {
			const sets = this._removeSets;
			if (sets) {
				if (type === "mouseup") sets.mousedrag = null;
				const set = sets[type];
				if (set) {
					for (const item of Object.values(set)) {
						for (const other of Object.values(sets)) if (other && other !== set) delete other[item.id];
						item.remove();
					}
					sets[type] = null;
				}
			}
		}
		draw(ctx, matrix, pixelRatio, _view) {
			if (this._hosting) return this._hosting.draw(ctx, matrix, pixelRatio);
			this._updateVersion++;
			ctx.save();
			matrix.applyToContext(ctx);
			const param = {
				offset: new Point(0, 0),
				pixelRatio,
				view: _view,
				viewMatrix: matrix.isIdentity() ? null : matrix,
				matrices: [new Matrix()],
				updateMatrix: true
			};
			for (const child of this._children) drawItem(child, ctx, param);
			ctx.restore();
			if (this._selectionCount > 0) {
				ctx.save();
				ctx.lineWidth = 1;
				const items = this._selectionItems;
				const size = this._scope.settings.handleSize;
				const version = this._updateVersion;
				for (const item of Object.values(items)) drawSelection(item, ctx, matrix, size, items, version);
				ctx.restore();
			}
		}
		static {
			registerClasses$1({ Project: this });
			Object.assign(this.prototype, {
				_list: "projects",
				_reference: "project",
				_compactSerialize: true
			});
			defineEvents(this, {
				onActivate: { classLevel: true },
				onDeactivate: { classLevel: true }
			});
		}
	};

//#endregion
//#region src/item/query.ts
	function matchItem(item, name, compare) {
		const type = typeof name;
		if (type === "object") {
			for (const key in name) if (Object.hasOwn(name, key) && !matchItem(item, key, name[key])) return false;
			return true;
		} else if (type === "function") return name(item);
		else if (name === "match") return compare(item);
		else {
			let value = /^(empty|editable)$/.test(name) ? item["is" + capitalize(name)]() : item[name];
			if (name === "class") {
				if (typeof compare === "function") return item instanceof compare;
				value = item.className;
			}
			if (typeof compare === "function") return !!compare(value);
			else if (compare) {
				if (compare.test) return compare.test(value);
				else if (isPlainObject(compare)) return matchObject(compare, value);
			}
			return equals(value, compare);
		}
	}
	function getItems(owner, options, matrix, firstOnly) {
		const items = [];
		const obj = typeof options === "object" && options;
		const overlapping = obj && obj.overlapping;
		const inside = obj && obj.inside;
		const recursive = !obj || obj.recursive !== false;
		const bounds = overlapping || inside;
		const rect = bounds && Rectangle.from(bounds);
		const path = overlapping && Path.rectangle({
			rectangle: rect,
			insert: false
		});
		if (obj) {
			options = {};
			for (const [key, value] of Object.entries(obj)) if (value !== void 0 && !/^(recursive|inside|overlapping)$/.test(key)) options[key] = value;
		}
		const collect = (item, matrix) => {
			const transform = rect ? matrix ?? new Matrix() : null;
			for (const child of item._children ?? []) {
				const childMatrix = transform?.appended(child._matrix);
				let add = true;
				if (rect) {
					const bounds = child.getBounds(childMatrix);
					if (!rect.intersects(bounds)) continue;
					if (!(rect.contains(bounds) || overlapping && path.intersects(child, childMatrix))) add = false;
				}
				if (add && matchItem(child, options)) {
					items.push(child);
					if (firstOnly) break;
				}
				if (recursive && child.children) collect(child, childMatrix);
				if (firstOnly && items.length > 0) break;
			}
		};
		collect(owner, matrix);
		return items;
	}
	function matchObject(obj1, obj2) {
		for (const key in obj1) if (Object.hasOwn(obj1, key)) {
			const value1 = obj1[key];
			const value2 = obj2[key];
			if (isPlainObject(value1) && isPlainObject(value2)) {
				if (!matchObject(value1, value2)) return false;
			} else if (!equals(value1, value2)) return false;
		}
		return true;
	}

//#endregion
//#region src/item/hitTest.ts
	function hitTest(owner, point, options) {
		return owner._hitTest(Point.from(point), HitResult.getOptions(options));
	}
	function hitTestAll(owner, point, options) {
		const all = [];
		owner._hitTest(Point.from(point), Object.assign(Object.create(HitResult.getOptions(options)), { all }));
		return all;
	}
	function hitTestChildren(owner, point, options, viewMatrix, _exclude) {
		const children = owner._children;
		if (children) for (let i = children.length - 1; i >= 0; i--) {
			const child = children[i];
			const res = child !== _exclude && child._hitTest(point, options, viewMatrix);
			if (res && !options.all) return res;
		}
		return null;
	}
	function hitTestItem(item, point, options, parentViewMatrix) {
		if (item._locked || !item._visible || item._guide && !options.guides || !item._shell && item.isEmpty()) return null;
		const matrix = item._matrix;
		const pointMatrix = parentViewMatrix ? matrix : item.globalMatrix;
		const viewMatrix = parentViewMatrix ? parentViewMatrix.appended(matrix) : pointMatrix.prepended(item.view._matrix);
		const tolerance = Math.max(options.tolerance, EPSILON);
		const tolerancePadding = options._tolerancePadding = new Size(Matrix._getCircleExtents(tolerance, viewMatrix.prepended(item.view._matrix.inverted())._shiftless().invert()));
		const localPoint = pointMatrix._inverseTransform(point);
		if (!localPoint || (item._shell || !item._children) && !item.getBounds({
			internal: true,
			stroke: true,
			handle: true
		}).expand(tolerancePadding.multiply(2))._containsPoint(localPoint)) return null;
		const checkSelf = !(options.guides && !item._guide || options.selected && !item.selected || options.class && !(item instanceof options.class));
		const { match } = options;
		let bounds;
		let res = null;
		const filter = (hit) => {
			if (Array.isArray(hit)) {
				let first = null;
				for (const entry of hit) {
					const res = filter(entry);
					first = first || res;
				}
				return first;
			}
			let result = hit;
			if (result && match && !match(result)) result = null;
			if (result && options.all) {
				if (result.point) result.point = item.globalMatrix.transform(result.point);
				options.all.push(result);
			}
			return result;
		};
		const checkPoint = (type, part) => {
			const pt = part ? bounds[part] : item.position;
			if (localPoint.subtract(pt).divide(tolerancePadding).length <= 1) return new HitResult(type, item, {
				name: part ? hyphenate(part) : type,
				point: pt
			});
			return null;
		};
		const checkPosition = options.position;
		const checkCenter = options.center;
		const checkBounds = options.bounds;
		if (checkSelf && item._parent && (checkPosition || checkCenter || checkBounds)) {
			if (checkCenter || checkBounds) bounds = item.internalBounds;
			res = checkPosition && checkPoint("position") || checkCenter && checkPoint("center", "center") || null;
			if (!res && checkBounds) for (const name in corners) {
				res = checkPoint("bounds", name);
				if (res) break;
			}
			res = filter(res);
		}
		if (!res) res = item._hitTestChildren(localPoint, options, viewMatrix) || checkSelf && filter(item._hitTestSelf(localPoint, options, viewMatrix, item.strokeScaling ? null : viewMatrix._shiftless().invert())) || null;
		if (res?.point && !options.all) res.point = pointMatrix.transform(res.point);
		return res;
	}
	function intersectsItem(item1, item2, matrix) {
		const path1 = item1._asPathItem();
		const path2 = item2._asPathItem();
		const matrix1 = path1._matrix;
		const matrix2 = matrix ?? path2._matrix;
		function contains(path, matrix, other, otherMatrix) {
			for (const child of path._children ?? [path]) {
				const segment = child._segments[0];
				const point = segment && otherMatrix._inverseTransform(matrix._transformPoint(segment._point));
				if (point && other._contains(point)) return true;
			}
			return false;
		}
		return path1.getIntersections(path2, null, matrix, true).length > 0 || contains(path2, matrix2, path1, matrix1) || contains(path1, matrix1, path2, matrix2);
	}

//#endregion
//#region src/item/draw.ts
	function setStyles(item, ctx, param, viewMatrix, strokeMatrix, style = item._style) {
		const matrix = item._matrix;
		if (style.hasFill()) ctx.fillStyle = style.fillColor.toCanvasStyle(ctx, matrix, strokeMatrix);
		if (style.hasStroke()) {
			ctx.strokeStyle = style.strokeColor.toCanvasStyle(ctx, matrix, strokeMatrix);
			ctx.lineWidth = style.strokeWidth;
			const { strokeJoin, strokeCap, miterLimit, dashArray } = style;
			if (strokeJoin) ctx.lineJoin = strokeJoin;
			if (strokeCap) ctx.lineCap = strokeCap;
			if (miterLimit) ctx.miterLimit = miterLimit;
			if (dashArray?.length) {
				ctx.setLineDash(dashArray);
				ctx.lineDashOffset = style.dashOffset;
			}
		}
		if (item._style.hasShadow() && !param.dontShadow) setShadow(item, ctx, param, viewMatrix);
	}
	function paintItem(item, ctx, param, viewMatrix, strokeMatrix) {
		const style = item._style;
		const hasFill = style.hasFill();
		const hasStroke = style.hasStroke();
		if (hasFill || hasStroke) {
			const isStrokeFirst = hasStroke && style.paintOrder === "stroke";
			setStyles(item, ctx, param, viewMatrix, strokeMatrix);
			if (isStrokeFirst) {
				ctx.stroke();
				ctx.shadowColor = "rgba(0,0,0,0)";
			}
			if (hasFill) {
				const fillColor = style.fillColor;
				const ellipse = fillColor._getEllipseMatrix(item._matrix, strokeMatrix);
				if (ellipse) {
					ctx.save();
					ellipse.applyToContext(ctx);
					ctx.fillStyle = fillColor.toCanvasStyle(ctx, null, null, true);
				}
				ctx.fill(style.fillRule);
				if (ellipse) ctx.restore();
				ctx.shadowColor = "rgba(0,0,0,0)";
			}
			if (hasStroke && !isStrokeFirst) ctx.stroke();
		}
	}
	function setShadow(item, ctx, param, viewMatrix) {
		const style = item._style;
		const pixelRatio = param.pixelRatio || 1;
		const mx = viewMatrix._shiftless().prepend(new Matrix().scale(pixelRatio, pixelRatio));
		const blur = mx.transform(new Point(style.shadowBlur, 0));
		const offset = mx.transform(item.shadowOffset);
		ctx.shadowColor = style.shadowColor.toCanvasStyle(ctx);
		ctx.shadowBlur = blur.length;
		ctx.shadowOffsetX = offset.x;
		ctx.shadowOffsetY = offset.y;
	}
	function drawGeometry(item, ctx, parentMatrix) {
		const matrix = item._matrix;
		if (isDrawn(item)) {
			const target = item.getEffectOutput() ?? item;
			if (parentMatrix) target._drawGeometry?.(ctx, parentMatrix.appended(matrix));
			else {
				ctx.save();
				matrix.applyToContext(ctx);
				target._drawGeometry?.(ctx, null);
				ctx.restore();
			}
		}
	}
	function clipToGeometry(item, ctx) {
		if (isDrawn(item)) {
			ctx.beginPath();
			drawGeometry(item, ctx);
			ctx.clip(item.fillRule);
		}
	}
	function drawRectangle(ctx, rect, matrix) {
		if (matrix) {
			const corners = matrix._transformCorners(rect);
			ctx.moveTo(corners[0], corners[1]);
			for (let i = 2; i < 8; i += 2) ctx.lineTo(corners[i], corners[i + 1]);
			ctx.closePath();
		} else ctx.rect(rect.x, rect.y, rect.width, rect.height);
	}
	function isDrawn(item) {
		return item._visible && item._opacity !== 0 && item._matrix.isInvertible();
	}
	function drawItem(item, ctx, param, parentStrokeMatrix) {
		item._updateVersion = item._project._updateVersion;
		if (!item._visible || item._opacity === 0) return;
		const { matrices } = param;
		const matrix = item._matrix;
		const parentMatrix = matrices[matrices.length - 1];
		const globalMatrix = parentMatrix.appended(matrix);
		if (!globalMatrix.isInvertible()) return;
		const viewMatrix = param.viewMatrix ? param.viewMatrix.appended(globalMatrix) : globalMatrix;
		matrices.push(globalMatrix);
		if (param.updateMatrix) {
			item._globalMatrix = globalMatrix;
			item._parentGlobalMatrix = item._parent && parentMatrix;
		}
		const blendMode = item._blendMode;
		const opacity = clamp(item._opacity, 0, 1);
		const normalBlend = blendMode === "normal";
		const nativeBlend = nativeBlendModes[blendMode];
		const style = item._style;
		const shadow = (normalBlend || nativeBlend) && style._get("shadowColor", true) && style.hasShadow() && style.hasFill() && style.hasStroke();
		const direct = !shadow && (normalBlend && opacity === 1 && !(item instanceof Group && item.isolated) || (nativeBlend || normalBlend && opacity < 1) && item._canComposite());
		const pixelRatio = param.pixelRatio || 1;
		let mainCtx;
		let itemOffset;
		let prevOffset;
		let itemSize;
		let buffer;
		let isFresh = false;
		if (!direct) {
			buffer = item._buffered && param.view && !param.clipItem && (item._buffer ??= {});
			const version = item._project._bufferVersion;
			isFresh = buffer && viewMatrix.equals(buffer.matrix) && buffer.version === version;
			let bounds = isFresh ? buffer.bounds : item.getPreviewBounds(viewMatrix);
			if (buffer) {
				buffer.matrix = viewMatrix;
				buffer.version = version;
				buffer.bounds = bounds;
			}
			const { canvas } = ctx;
			bounds = bounds.intersect(new Rectangle(new Point(param.offset), new Size(canvas.width, canvas.height).divide(pixelRatio)));
			if (bounds.width <= 0 || bounds.height <= 0) {
				matrices.pop();
				return;
			}
			prevOffset = param.offset;
			const { left, top, width, height } = bounds;
			itemOffset = param.offset = new Point(left, top).floor();
			itemSize = new Size(width, height).ceil().add(1).multiply(pixelRatio).floor();
			mainCtx = ctx;
			if (buffer) {
				let bufferCanvas = buffer.canvas;
				isFresh = isFresh && itemOffset.equals(buffer.offset) && itemSize.equals(buffer.size);
				if (!bufferCanvas || bufferCanvas.width < itemSize.width || bufferCanvas.height < itemSize.height) {
					bufferCanvas = buffer.canvas = globalThis.OffscreenCanvas ? new OffscreenCanvas(itemSize.width, itemSize.height) : getCanvas(itemSize);
					isFresh = false;
				}
				buffer.offset = itemOffset;
				buffer.size = itemSize;
				ctx = bufferCanvas.getContext("2d");
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				if (!isFresh) ctx.clearRect(0, 0, bufferCanvas.width, bufferCanvas.height);
			} else ctx = getContext(itemSize, { minimum: true });
			if (pixelRatio !== 1) ctx.scale(pixelRatio, pixelRatio);
		}
		ctx.save();
		const strokeMatrix = parentStrokeMatrix ? parentStrokeMatrix.appended(matrix) : item._canScaleStroke && !item._style._get("strokeScaling", true) ? viewMatrix : null;
		const clip = !direct && param.clipItem;
		const event = item.responds("draw") && !isFresh ? new DrawEvent({
			item,
			context: ctx,
			matrix: viewMatrix.clone(),
			pixelRatio,
			view: param.view ?? null
		}) : null;
		const transform = !strokeMatrix || clip || event;
		if (direct) {
			ctx.globalAlpha = opacity;
			if (nativeBlend) ctx.globalCompositeOperation = blendMode;
		} else if (transform) ctx.translate(-itemOffset.x, -itemOffset.y);
		if (clip) {
			(param.viewMatrix ? param.viewMatrix.appended(parentMatrix) : parentMatrix).applyToContext(ctx);
			clipToGeometry(clip, ctx);
			matrix.applyToContext(ctx);
		} else if (transform) (direct ? matrix : viewMatrix).applyToContext(ctx);
		if (event) {
			ctx.save();
			item.emit("draw", event);
			ctx.restore();
		}
		if (strokeMatrix) {
			ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
			const { offset } = param;
			if (offset) ctx.translate(-offset.x, -offset.y);
		}
		if (!isFresh && !event?.prevented) {
			const drawParam = shadow && !direct ? Object.assign(Object.create(param), { dontShadow: true }) : param;
			const output = item.getEffectOutput();
			if (output) drawItem(output, ctx, Object.assign(Object.create(drawParam), { updateMatrix: false }), strokeMatrix);
			else item._draw(ctx, drawParam, viewMatrix, strokeMatrix);
		}
		ctx.restore();
		matrices.pop();
		if (!direct) {
			if (shadow) {
				mainCtx.save();
				setShadow(item, mainCtx, param, viewMatrix);
			}
			blend(blendMode, ctx, mainCtx, opacity, (prevOffset ? itemOffset.subtract(prevOffset) : itemOffset).multiply(pixelRatio), itemSize);
			if (shadow) mainCtx.restore();
			if (!buffer) releaseCanvas(ctx);
			param.offset = prevOffset;
		}
	}
	function isItemUpdated(item, updateVersion) {
		const parent = item._parent;
		if (parent instanceof CompoundPath) return isItemUpdated(parent, updateVersion);
		let updated = item._updateVersion === updateVersion;
		if (!updated && parent?._visible && isItemUpdated(parent, updateVersion)) {
			item._updateVersion = updateVersion;
			updated = true;
		}
		return updated;
	}
	function drawSelection(item, ctx, matrix, size, selectionItems, updateVersion, handlersOnly) {
		const selection = item._selection;
		let itemSelected = selection & ItemSelection.ITEM;
		const boundsSelected = selection & ItemSelection.BOUNDS || itemSelected && item._selectBounds;
		const strokeBoundsSelected = selection & ItemSelection.STROKE_BOUNDS;
		const positionSelected = selection & ItemSelection.POSITION;
		if (!item._drawSelected) itemSelected = false;
		if (selection && isItemUpdated(item, updateVersion) && item.isInserted()) {
			const color = item._style._get("selectedColor", true) || item.layer?._style._get("selectedColor", true);
			const mx = matrix.appended(item._getGlobalMatrix(true));
			const half = size / 2;
			ctx.strokeStyle = ctx.fillStyle = color ? color.toCanvasStyle(ctx) : "#009dec";
			if (item.responds("drawselection")) {
				const event = new DrawEvent({
					item,
					context: ctx,
					matrix: mx.clone(),
					size,
					color: color ?? new Color(ctx.strokeStyle),
					view: item.view
				});
				ctx.save();
				item.emit("drawselection", event);
				ctx.restore();
				if (event.prevented) return;
			}
			if (handlersOnly) return;
			if (itemSelected) item._drawSelected?.(ctx, mx, selectionItems);
			if (positionSelected) {
				const { position } = item;
				const { x, y } = item._parent?.localToGlobal(position) ?? position;
				ctx.beginPath();
				ctx.arc(x, y, half, 0, Math.PI * 2, true);
				ctx.stroke();
				const deltas = [
					[0, -1],
					[1, 0],
					[0, 1],
					[-1, 0]
				];
				const start = half;
				const end = size + 1;
				for (const [dx, dy] of deltas) {
					ctx.moveTo(x + dx * start, y + dy * start);
					ctx.lineTo(x + dx * end, y + dy * end);
					ctx.stroke();
				}
			}
			const drawBounds = (bounds) => {
				const coords = mx._transformCorners(bounds);
				ctx.beginPath();
				for (let i = 0; i < 8; i++) ctx[!i ? "moveTo" : "lineTo"](coords[i], coords[++i]);
				ctx.closePath();
				ctx.stroke();
				for (let i = 0; i < 8; i++) ctx.fillRect(coords[i] - half, coords[++i] - half, size, size);
			};
			if (boundsSelected) drawBounds(item.internalBounds);
			if (strokeBoundsSelected) drawBounds(item.getBounds({
				internal: true,
				stroke: true
			}));
		}
	}

//#endregion
//#region src/item/bounds.ts
	function getItemBounds(item, matrix, options) {
		const hasMatrix = options || matrix instanceof Matrix;
		const opts = {
			...hasMatrix ? options : matrix,
			...item._boundsOptions
		};
		if (!opts.stroke || item.strokeScaling) opts.cacheItem = item;
		return item._getCachedBounds(hasMatrix ? matrix : null, opts).rect;
	}
	/**
	* Deals with the calling of _getBounds(), recursive matrix concatenation and
	* all the caching, behind Item#_getCachedBounds(), which hosted shells
	* override.
	*
	* @private
	*/
	function getCachedBounds(item, matrix, options, noInternal) {
		const internal = options.internal && !noInternal;
		const { cacheItem } = options;
		const _matrix = internal ? null : item._matrix._orNullIfIdentity();
		const transform = matrix ? matrix._orNullIfIdentity() : _matrix;
		const cacheKey = cacheItem && !isInheritingStyle() && (transform ? transform.equals(_matrix) : !_matrix) && getBoundsCacheKey(options, internal);
		const isIntermediate = cacheKey && cacheItem !== item && (item._children || item._definition);
		let bounds = item._bounds;
		updateBoundsCache(item._parent || item._symbol, cacheItem);
		if (isIntermediate) updateBoundsCache(item, cacheItem);
		if (cacheKey && bounds && cacheKey in bounds) {
			const cached = bounds[cacheKey];
			return {
				rect: cached.rect.clone(),
				nonscaling: cached.nonscaling
			};
		}
		const res = item._getBounds(transform, isIntermediate ? {
			...options,
			cacheItem: item
		} : options);
		let rect = res instanceof Rectangle ? res : res.rect;
		if (options.shadow) rect = uniteShadow(item, rect, transform);
		const style = item._style;
		const nonscaling = !(res instanceof Rectangle) && res.nonscaling || style.hasStroke() && !style.strokeScaling;
		if (cacheKey) {
			if (!bounds) item._bounds = bounds = {};
			bounds[cacheKey] = {
				rect: rect.clone(),
				nonscaling,
				stroke: options.stroke,
				shadow: options.shadow,
				internal
			};
		}
		return {
			rect,
			nonscaling
		};
	}
	function getBoundsCacheKey(options, internal) {
		return [
			options.stroke ? 1 : 0,
			options.handle ? 1 : 0,
			options.shadow ? 1 : 0,
			internal ? 1 : 0
		].join("");
	}
	/**
	* Returns to correct matrix to use to transform stroke related geometries
	* when calculating bounds: the item's matrix if {@link Item#strokeScaling} is
	* `true`, otherwise the parent's inverted view matrix. The returned matrix
	* is always shiftless, meaning its translation vector is reset to zero.
	*
	* @private
	*/
	function getStrokeMatrix(item, matrix, options) {
		const parent = item.strokeScaling ? null : options?.internal ? item : item._parent ?? item._symbol?._item;
		let mx = parent ? parent.viewMatrix.invert() : matrix;
		const transform = !parent && options?.transform;
		if (transform) {
			for (let owner = item; owner?._applyMatrix; owner = owner._parent) if (owner === transform.item) {
				mx = transform.matrix.inverted()?.appended(mx) ?? null;
				break;
			}
		}
		return mx?._shiftless() ?? null;
	}
	const maxSolverSteps = 16;
	const derivativeStep = 1e-6;
	function setStrokeBounds(item, rect) {
		const bounds = item.getBounds();
		const { center } = bounds;
		const signX = rect.width < 0 ? -1 : 1;
		const signY = rect.height < 0 ? -1 : 1;
		const width = Math.abs(rect.width);
		const height = Math.abs(rect.height);
		const canScaleX = !!bounds.width;
		const canScaleY = !!bounds.height;
		const min = EPSILON;
		const epsilon = GEOMETRIC_EPSILON;
		let sx = 1;
		let sy = 1;
		const getMatrix = (sx, sy) => new Matrix().scale(signX * sx, signY * sy, center);
		const getStrokeBounds = (sx, sy) => {
			const matrix = getMatrix(sx, sy);
			return item.getBounds(matrix.appended(item._matrix), {
				stroke: true,
				transform: {
					matrix,
					item
				}
			});
		};
		for (let i = 0; i < maxSolverSteps; i++) {
			const { size } = getStrokeBounds(sx, sy);
			const fx = canScaleX ? size.width - width : 0;
			const fy = canScaleY ? size.height - height : 0;
			if (Math.abs(fx) < epsilon && Math.abs(fy) < epsilon) break;
			const hx = Math.max(sx, 1) * derivativeStep;
			const hy = Math.max(sy, 1) * derivativeStep;
			const sizeX = getStrokeBounds(sx + hx, sy).size;
			const sizeY = getStrokeBounds(sx, sy + hy).size;
			const a = canScaleX ? (sizeX.width - size.width) / hx : 1;
			const b = canScaleX && canScaleY ? (sizeY.width - size.width) / hy : 0;
			const c = canScaleX && canScaleY ? (sizeX.height - size.height) / hx : 0;
			const d = canScaleY ? (sizeY.height - size.height) / hy : 1;
			const det = a * d - b * c;
			if (!det) break;
			const nx = Math.max(sx - (fx * d - fy * b) / det, min);
			const ny = Math.max(sy - (fy * a - fx * c) / det, min);
			if (nx === sx && ny === sy) break;
			sx = nx;
			sy = ny;
		}
		item.transform(new Matrix().translate(rect.center.subtract(getStrokeBounds(sx, sy).center)).append(getMatrix(sx, sy)));
	}
	/**
	* Set up a boundsCache structure that keeps track of items that keep
	* cached bounds that depend on an item. We store this in the parent,
	* for multiple reasons:
	* The parent receives CHILDREN change notifications for when its
	* children are added or removed and can thus clear the cache, and we
	* save a lot of memory, e.g. when grouping 100 items and asking the
	* group for its bounds. If stored on the children, we would have 100
	* times the same structure.
	*
	* @private
	*/
	function updateBoundsCache(parent, item) {
		if (parent && item) {
			const { id } = item;
			const ref = parent._boundsCache ??= {
				ids: {},
				list: []
			};
			if (!ref.ids[id]) {
				ref.list.push(item);
				ref.ids[id] = item;
			}
		}
	}
	/**
	* Clears cached bounds of all items that the children of the item are
	* contributing to. See updateBoundsCache() for an explanation why this
	* information is stored on parents, not the children themselves.
	*
	* @private
	*/
	function clearBoundsCache(item) {
		const cache = item._boundsCache;
		if (cache) {
			item._bounds = item._position = item._boundsCache = void 0;
			for (const other of cache.list) if (other !== item) {
				other._bounds = other._position = void 0;
				if (other._boundsCache) clearBoundsCache(other);
			}
		}
	}
	/**
	* Gets the combined bounds of all specified items, transformed by the
	* matrix, or in project coordinates if global is set.
	*
	* @private
	*/
	function getCombinedBounds(items, matrix, options, global) {
		let x1 = Infinity;
		let x2 = -x1;
		let y1 = x1;
		let y2 = x2;
		let nonscaling = false;
		const opts = options ?? {};
		for (const item of items) if (item._visible && !item.isEmpty(true)) {
			const bounds = item._getCachedBounds(global ? item._getGlobalMatrix(true) : matrix?.appended(item._matrix) ?? null, opts, true);
			const { rect } = bounds;
			x1 = Math.min(rect.x, x1);
			y1 = Math.min(rect.y, y1);
			x2 = Math.max(rect.x + rect.width, x2);
			y2 = Math.max(rect.y + rect.height, y2);
			if (bounds.nonscaling) nonscaling = true;
		}
		return {
			rect: isFinite(x1) ? new Rectangle(x1, y1, x2 - x1, y2 - y1) : new Rectangle(),
			nonscaling
		};
	}
	function uniteShadow(item, rect, matrix) {
		const style = item._style;
		if (item._castsShadow && style._get("shadowColor", true) && !item.isEmpty()) {
			const mx = matrix?._shiftless() ?? new Matrix();
			const offset = mx.transform(style._get("shadowOffset", true));
			const blur = mx.transform(new Point(style._get("shadowBlur", true), 0));
			return rect.unite(new Rectangle(rect.point.add(offset), rect.size).expand(blur.length * 3));
		} else return rect;
	}

//#endregion
//#region src/item/transform.ts
	function transformItem(item, matrix, options) {
		const { _matrix } = item;
		const recursively = options?.recursively;
		const setApplyMatrix = options?.setApplyMatrix;
		const isKept = !options?.isDirect && !_matrix.isIdentity();
		const transformMatrix = matrix && !matrix.isIdentity();
		let applyMatrix = setApplyMatrix && item._canApplyMatrix || item._applyMatrix && (transformMatrix || !_matrix.isIdentity() || recursively && item._children);
		if (!transformMatrix && !applyMatrix) return item;
		if (transformMatrix) {
			if (!matrix.isInvertible() && _matrix.isInvertible()) _matrix._backup = _matrix.values;
			prependMatrix(_matrix._values, matrix._values);
			item._style._transformColors(matrix, options);
		}
		if (applyMatrix && (applyMatrix = item._transformContent(_matrix, isKept && !options?.strokes ? {
			...options,
			strokes: true
		} : options))) {
			const pivot = item._pivot;
			if (pivot) _matrix._transformPoint(pivot, pivot);
			resetMatrix(_matrix._values);
			if (setApplyMatrix && item._canApplyMatrix) item._applyMatrix = true;
		}
		const bounds = item._bounds;
		const boundsCache = item._boundsCache;
		const position = item._position;
		if (transformMatrix || applyMatrix) item._changed(Change.MATRIX);
		const decomposed = transformMatrix && bounds && matrix.decompose();
		if (decomposed && decomposed.skewing.isZero() && decomposed.rotation % 90 === 0) {
			for (const key in bounds) {
				const cache = bounds[key];
				if (cache.nonscaling || applyMatrix && (cache.stroke && !decomposed.scaling.abs().equals([1, 1]) || cache.shadow && !matrix._shiftless().isIdentity())) delete bounds[key];
				else if (applyMatrix || !cache.internal) {
					const { rect } = cache;
					matrix._transformBounds(rect, rect);
				}
			}
			item._bounds = bounds;
			item._boundsCache = boundsCache;
			const cached = bounds[getBoundsCacheKey(item._boundsOptions ?? {})];
			if (cached) item._position = item._getPositionFromBounds(cached.rect);
		} else if (transformMatrix && position && item._pivot) item._position = matrix._transformPoint(position, position);
		return item;
	}

//#endregion
//#region src/item/effects.ts
/**
	* The live effects of items, for `use(effects)` with `paper/core`, see the
	* `use()` function there.
	*/
	const effects$1 = { feature: {
		name: "effects",
		Effect,
		insertEffects,
		removeEffects,
		getEffectOutput,
		getPreviewBounds
	} };
	function insertEffects(item, index, effects) {
		const list = item._effects ??= [];
		const inserted = effects.map((effect) => {
			const instance = new EffectInstance(effect);
			instance._item = item;
			return instance;
		});
		splice(list, inserted, index, 0);
		item._changed(Change.ATTRIBUTE);
		return inserted;
	}
	function removeEffects(item, start = 0, end) {
		const list = item._effects;
		let removed = [];
		if (list) {
			removed = splice(list, null, start, (end ?? list.length) - start);
			for (const instance of removed) instance._item = instance._index = null;
			if (removed.length) item._changed(Change.ATTRIBUTE);
			if (!list.length) item._effects = null;
		}
		return removed;
	}
	function getEffectOutput(item) {
		let output = item._effectOutput;
		if (output === void 0 || item._effectVersion !== Effect._version) {
			const art = item._hasEffects() && getEffectArt(item);
			output = art ? item._applyEffects(art) ?? art : null;
			item._effectOutput = output;
			item._effectVersion = Effect._version;
		}
		return output;
	}
	function getEffectArt(item) {
		const art = item.clone({ insert: false });
		art.effects = null;
		art.matrix = new Matrix();
		art.opacity = 1;
		art.blendMode = "normal";
		function expand(source, copy) {
			const children = source._children;
			for (let i = 0, l = children ? children.length : 0; i < l; i++) {
				const child = children[i];
				let output = getEffectOutput(child);
				if (output) {
					output = output.clone({ insert: false });
					output.transform(child._matrix);
					copy._children[i].replaceWith(output);
				} else expand(child, copy._children[i]);
			}
		}
		expand(item, art);
		return art;
	}
	function getPreviewBounds(item, matrix) {
		const output = getEffectOutput(item);
		const children = item._children;
		if (output || children && hasEffects(item)) {
			let bounds = null;
			if (output) bounds = output.getBounds({
				stroke: true,
				shadow: true
			});
			else for (const child of children) if (child._visible) {
				const rect = getPreviewBounds(child);
				bounds = bounds ? bounds.unite(rect) : rect;
			}
			if (bounds) return (matrix ? matrix.appended(item._matrix) : item._matrix)._transformBounds(bounds);
		}
		return item.getBounds(matrix, {
			stroke: true,
			shadow: true
		});
	}
	function hasEffects(item) {
		return item._hasEffects() || !!item._children?.some((child) => hasEffects(child));
	}

//#endregion
//#region src/item/expand.ts
	function expandItem(item, options) {
		const { strokes, fills } = options;
		let result = item;
		if (item._hasEffects() && !(item instanceof Layer)) result = getEffectReplacement(item);
		else if (item instanceof SymbolItem) result = item._createEmbedded();
		else if (item instanceof Shape) result = item.toPath(false);
		else if (item instanceof PathItem && !item._clipMask) {
			const isStroke = strokes && item.hasStroke();
			if (isStroke || fills && item.fillColor?.type === "pattern") {
				const path = item.clone({ insert: false });
				path.opacity = 1;
				path.blendMode = "normal";
				path.name = null;
				path._data = null;
				result = isStroke ? expandStroke(path) : expandFill(path);
				result._combineAppearance(item);
			}
		}
		if (result !== item) return expandItem(result, options);
		if (!(item instanceof CompoundPath)) for (const child of [...item._children ?? []]) {
			const expanded = expandItem(child, options);
			if (expanded !== child) child.replaceWith(expanded);
		}
		return item;
	}
	function getEffectReplacement(item) {
		const output = item.getEffectOutput()?.clone({ insert: false });
		if (output) {
			output.transform(item._matrix);
			output._combineAppearance(item);
		}
		return output ?? null;
	}
	function expandFill(path) {
		const { pattern, matrix } = path.fillColor;
		const mask = path.clone({ insert: false });
		const tiles = pattern._getTiles(path.internalBounds, matrix);
		tiles.transform(path._matrix);
		const fill = new Group({
			children: [mask, tiles],
			clipped: true,
			insert: false
		});
		path.fillColor = null;
		return path.hasStroke() ? new Group({
			children: [fill, path],
			insert: false
		}) : fill;
	}

//#endregion
//#region src/path/SegmentPoint.ts
/**
	* An internal version of Point that notifies its segment of each change
	*
	* @private
	* @internal
	*/
	var SegmentPoint = class extends Point {
		_x;
		_y;
		#owner;
		constructor(point, owner, key) {
			super();
			let x = 0;
			let y = 0;
			let selected = false;
			if (Array.isArray(point)) {
				x = point[0];
				y = point[1];
			} else if (point != null) {
				let pt = point;
				if ((x = pt.x) === void 0) {
					pt = Point.from(point);
					x = pt.x;
				}
				y = pt.y;
				selected = pt.selected;
			}
			this._x = x;
			this._y = y;
			this.#owner = owner;
			owner[key] = this;
			if (selected) this.selected = true;
		}
		_set(x, y) {
			if (#owner in this) {
				this._x = x;
				this._y = y;
				this.#owner._changed(this);
			}
			return this;
		}
		get x() {
			return this._x;
		}
		set x(x) {
			this._x = x;
			this.#owner._changed(this);
		}
		get y() {
			return this._y;
		}
		set y(y) {
			this._y = y;
			this.#owner._changed(this);
		}
		isZero() {
			return isZero(this._x) && isZero(this._y);
		}
		get selected() {
			return !!(this.#owner._selection & this.#getSelection());
		}
		set selected(selected) {
			this.#owner._changeSelection(this.#getSelection(), selected);
		}
		#getSelection() {
			const owner = this.#owner;
			return this === owner._point ? SegmentSelection.POINT : this === owner._handleIn ? SegmentSelection.HANDLE_IN : this === owner._handleOut ? SegmentSelection.HANDLE_OUT : 0;
		}
	};

//#endregion
//#region src/path/Segment.ts
/**
	* The Segment object represents the points of a path through which its
	* {@link Curve} objects pass. The segments of a path can be accessed through
	* its {@link Path#segments} array.
	*
	* Each segment consists of an anchor point ({@link Segment#point}) and
	* optionally an incoming and an outgoing handle ({@link Segment#handleIn} and
	* {@link Segment#handleOut}), describing the tangents of the two {@link Curve}
	* objects that are connected by this segment.
	*/
	var Segment = class Segment extends Base {
		/** @internal */
		_point;
		/** @internal */
		_handleIn;
		/** @internal */
		_handleOut;
		_path = null;
		_index = null;
		constructor(arg0, arg1, arg2, arg3) {
			super();
			const props = arg0 && typeof arg0 === "object" && "point" in arg0 ? arg0 : {
				point: arg0,
				handleIn: arg1,
				handleOut: arg2,
				selection: arg3
			};
			const { point, handleIn, handleOut, selection, name } = props;
			const data = props instanceof Segment ? props._data && clone(props._data) : props.data;
			new SegmentPoint(point, this, "_point");
			new SegmentPoint(handleIn, this, "_handleIn");
			new SegmentPoint(handleOut, this, "_handleOut");
			if (selection) this.selection = selection;
			if (name) this.name = name;
			if (data) this._data = data;
		}
		_serialize(options, dictionary) {
			const point = this._point;
			const selection = this._selection;
			const name = this._name;
			const data = this._data;
			const hasData = data && !equals(data, {});
			if (name || hasData) {
				const props = serialize({
					point,
					handleIn: this._handleIn,
					handleOut: this._handleOut,
					selection
				}, options, true, dictionary);
				if (name) props.name = name;
				if (hasData) props.data = serialize(data, options, false, dictionary);
				return [props];
			} else {
				const obj = selection || this.hasHandles() ? [
					point,
					this._handleIn,
					this._handleOut
				] : point;
				if (selection) obj.push(selection);
				return serialize(obj, options, true, dictionary);
			}
		}
		/** @internal */
		_changed(point) {
			const path = this._path;
			if (path) {
				const curves = path._curves;
				const index = this._index;
				let curve;
				if (curves) {
					if ((!point || point === this._point || point === this._handleIn) && (curve = index > 0 ? curves[index - 1] : path._closed ? curves[curves.length - 1] : null)) curve._changed();
					if ((!point || point === this._point || point === this._handleOut) && (curve = curves[index])) curve._changed();
				}
				path._changed(Change.SEGMENTS);
			}
		}
		/**
		* The name of the segment. If the segment has a name, it can be accessed
		* by name through its path's segments list. If several segments share a
		* name, the first one is found.
		*
		* The name is stored in JSON, and in SVG in the `data-paper-segments`
		* attribute of the path, see {@link Segment#data}.
		*
		* @example
		* var path = new Path([10, 10], [50, 10], [50, 50]);
		* path.segments[1].name = 'corner';
		* console.log(path.segments['corner'].point); // { x: 50, y: 10 }
		*/
		get name() {
			return this._name ?? null;
		}
		set name(name) {
			const path = this._path;
			const named = path?._namedSegments;
			if (this._name && named) removeNamed(path._segments, named, this._name, this);
			if (name === +name + "") throw new Error("Names consisting only of numbers are not supported.");
			if (name && path) addNamed(path._segments, named || (path._namedSegments = {}), name, this);
			this._name = name || void 0;
		}
		/**
		* A plain javascript object which can be used to store arbitrary data on
		* the segment.
		*
		* The data is stored in JSON, and in SVG in the `data-paper-segments`
		* attribute of the path, keyed by the index of the segment. Paper.js drops
		* it on import if the indices don't fit the path anymore, as happens when
		* another editor removes segments.
		*
		* @example
		* var segment = new Segment([100, 100]);
		* segment.data.isCorner = true;
		*
		* @example
		* var segment = new Segment({
		*     point: [100, 50],
		*     handleOut: [80, 100],
		*     data: {
		*         isCorner: true
		*     }
		* });
		* console.log(segment.data.isCorner); // true
		*/
		get data() {
			return this._data ??= {};
		}
		set data(data) {
			this._data = data;
		}
		/**
		* The anchor point of the segment.
		*/
		get point() {
			return this._point;
		}
		set point(point) {
			this._point.set(point);
		}
		/**
		* The handle point relative to the anchor point of the segment that
		* describes the in tangent of the segment.
		*/
		get handleIn() {
			return this._handleIn;
		}
		set handleIn(point) {
			this._handleIn.set(point);
		}
		/**
		* The handle point relative to the anchor point of the segment that
		* describes the out tangent of the segment.
		*/
		get handleOut() {
			return this._handleOut;
		}
		set handleOut(point) {
			this._handleOut.set(point);
		}
		/**
		* Checks if the segment has any curve handles set. Handles of which both
		* coordinates are 0 within a tolerance of 1e-12 count as not set, see
		* {@link Point#isZero()}.
		*
		* @return {@true if the segment has handles set}
		* @see Segment#handleIn
		* @see Segment#handleOut
		* @see Curve#hasHandles()
		* @see Path#hasHandles()
		*/
		hasHandles() {
			return !this._handleIn.isZero() || !this._handleOut.isZero();
		}
		/**
		* Checks if the segment connects two curves smoothly, meaning that its two
		* handles are collinear and segment does not form a corner.
		*
		* @return {@true if the segment is smooth}
		* @see Point#isCollinear()
		*/
		isSmooth() {
			const handleIn = this._handleIn;
			const handleOut = this._handleOut;
			return !handleIn.isZero() && !handleOut.isZero() && handleIn.isCollinear(handleOut);
		}
		/**
		* Clears the segment's handles by setting their coordinates to zero,
		* turning the segment into a corner.
		*/
		clearHandles() {
			this._handleIn._set(0, 0);
			this._handleOut._set(0, 0);
		}
		get selection() {
			return this._selection;
		}
		set selection(selection) {
			const oldSelection = this._selection;
			const path = this._path;
			this._selection = selection ||= 0;
			if (path && selection !== oldSelection) {
				path._updateSelection(this, oldSelection, selection);
				const project = path._project;
				if (project) project._changed(Change.ATTRIBUTE, path._getChangeOwner());
			}
		}
		_changeSelection(flag, selected) {
			const selection = this._selection;
			this.selection = selected ? selection | flag : selection & ~flag;
		}
		/**
		* Specifies whether the segment is selected.
		*
		* @example {@paperscript}
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 40
		* });
		*
		* // Select the third segment point:
		* path.segments[2].selected = true;
		*/
		get selected() {
			return !!(this._selection & SegmentSelection.ALL);
		}
		set selected(selected) {
			this._changeSelection(SegmentSelection.ALL, selected);
		}
		/**
		* {@grouptitle Hierarchy}
		*
		* The index of the segment in the {@link Path#segments} array that the
		* segment belongs to.
		*/
		get index() {
			return this._index ?? null;
		}
		/**
		* The path that the segment belongs to.
		*/
		get path() {
			return this._path ?? null;
		}
		/**
		* The curve that the segment belongs to. For the last segment of an open
		* path, the previous segment is returned.
		*/
		get curve() {
			const path = this._path;
			let index = this._index;
			if (path) {
				if (index > 0 && !path._closed && index === path._segments.length - 1) index--;
				return path.curves[index] ?? null;
			}
			return null;
		}
		/**
		* The curve location that describes this segment's position on the path.
		*/
		get location() {
			const { curve } = this;
			return curve ? new CurveLocation(curve, this === curve._segment1 ? 0 : 1) : null;
		}
		/**
		* {@grouptitle Sibling Segments}
		*
		* The next segment in the {@link Path#segments} array that the segment
		* belongs to. If the segment belongs to a closed path, the first segment
		* is returned for the last segment of the path.
		*/
		get next() {
			const path = this._path;
			const segments = path?._segments;
			return segments && (segments[this._index + 1] || path._closed && segments[0]) || null;
		}
		/**
		* Smooths the bezier curves that pass through this segment by taking into
		* account the segment's position and distance to the neighboring segments
		* and changing the direction and length of the segment's handles
		* accordingly without moving the segment itself.
		*
		* Two different smoothing methods are available:
		*
		* - `'catmull-rom'` uses the Catmull-Rom spline to smooth the segment.
		*
		*     The optionally passed factor controls the knot parametrization of the
		*     algorithm:
		*
		*     - `0.0`: the standard, uniform Catmull-Rom spline
		*     - `0.5`: the centripetal Catmull-Rom spline, guaranteeing no
		*         self-intersections
		*     - `1.0`: the chordal Catmull-Rom spline
		*
		* - `'geometric'` use a simple heuristic and empiric geometric method to
		*     smooth the segment's handles. The handles were weighted, meaning that
		*     big differences in distances between the segments will lead to
		*     probably undesired results.
		*
		*     The optionally passed factor defines the tension parameter (`0...1`),
		*     controlling the amount of smoothing as a factor by which to scale
		*     each handle.
		*
		* @option [options.type='catmull-rom'] {String} the type of smoothing
		*     method: {@values 'catmull-rom', 'geometric'}
		* @option options.factor {Number} the factor parameterizing the smoothing
		*     method — default: `0.5` for `'catmull-rom'`, `0.4` for `'geometric'`
		*
		* @param options the smoothing options
		*
		* @see PathItem#smooth([options])
		*/
		smooth(options, _first, _last) {
			const { previous, next } = this;
			const { _x: x, _y: y } = this._point;
			const getValues = (segment) => segment && [segment._point._x, segment._point._y];
			const { handleIn, handleOut } = getSmoothHandles(getValues(previous), [x, y], getValues(next), options ?? {}, _first, _last);
			if (handleIn) this.handleIn = handleIn;
			if (handleOut) this.handleOut = handleOut;
		}
		/**
		* The previous segment in the {@link Path#segments} array that the
		* segment belongs to. If the segment belongs to a closed path, the last
		* segment is returned for the first segment of the path.
		*/
		get previous() {
			const path = this._path;
			const segments = path?._segments;
			return segments && (segments[this._index - 1] || path._closed && segments.at(-1)) || null;
		}
		/**
		* Checks if this is the first segment in the {@link Path#segments}
		* array.
		*
		* @return {@true if this is the first segment}
		*/
		isFirst() {
			return !this._index;
		}
		/**
		* Checks if this is the last segment in the {@link Path#segments}
		* array.
		*
		* @return {@true if this is the last segment}
		*/
		isLast() {
			const path = this._path;
			return path && this._index === path._segments.length - 1 || false;
		}
		/**
		* Reverses the {@link #handleIn} and {@link #handleOut} vectors of this
		* segment, modifying the actual segment without creating a copy.
		*
		* @return this segment itself, so calls can be chained
		* @chainable
		*/
		reverse() {
			const handleIn = this._handleIn;
			const handleOut = this._handleOut;
			const tmp = handleIn.clone();
			handleIn.set(handleOut);
			handleOut.set(tmp);
			return this;
		}
		/**
		* Returns a reversed copy of the segment, without modifying the segment
		* itself.
		*
		* @return the reversed segment
		*/
		reversed() {
			return new Segment(this._point, this._handleOut, this._handleIn);
		}
		/**
		* Removes the segment from the path that it belongs to.
		* @return {@true if the segment was removed}
		*/
		remove() {
			return this._path ? !!this._path.removeSegment(this._index) : false;
		}
		/**
		* Returns a copy of the segment, with its name and data.
		*
		* @return a copy of the segment
		*/
		clone() {
			const segment = new Segment(this._point, this._handleIn, this._handleOut);
			const name = this._name;
			const data = this._data;
			if (name) segment._name = name;
			if (data) segment._data = clone(data);
			return segment;
		}
		equals(segment) {
			return segment === this || segment && this.className === segment.className && this._point.equals(segment._point) && this._handleIn.equals(segment._handleIn) && this._handleOut.equals(segment._handleOut) || false;
		}
		/**
		* Returns a string representation of the segment.
		*
		* @return a string representation of the segment
		*/
		toString() {
			const parts = [`point: ${this._point}`];
			if (!this._handleIn.isZero()) parts.push(`handleIn: ${this._handleIn}`);
			if (!this._handleOut.isZero()) parts.push(`handleOut: ${this._handleOut}`);
			return `{ ${parts.join(", ")} }`;
		}
		/**
		* Transforms the segment by the specified matrix.
		*
		* @param matrix the matrix to transform the segment by
		*/
		transform(matrix) {
			this._transformCoordinates(matrix, new Array(6), true);
			this._changed();
		}
		/**
		* Interpolates between the two specified segments and sets the point and
		* handles of this segment accordingly.
		*
		* @param from the segment defining the geometry when `factor` is
		*     `0`
		* @param to the segment defining the geometry when `factor` is
		*     `1`
		* @param factor the interpolation coefficient, typically between
		*     `0` and `1`, but extrapolation is possible too
		*/
		interpolate(from, to, factor) {
			const u = 1 - factor;
			const v = factor;
			const interpolate = (point, point1, point2) => {
				point._x = u * point1._x + v * point2._x;
				point._y = u * point1._y + v * point2._y;
			};
			interpolate(this._point, from._point, to._point);
			interpolate(this._handleIn, from._handleIn, to._handleIn);
			interpolate(this._handleOut, from._handleOut, to._handleOut);
			this._changed();
		}
		_transformCoordinates(matrix, coords, change) {
			const point = this._point;
			const handleIn = !change || !this._handleIn.isZero() ? this._handleIn : null;
			const handleOut = !change || !this._handleOut.isZero() ? this._handleOut : null;
			let x = point._x;
			let y = point._y;
			let i = 2;
			coords[0] = x;
			coords[1] = y;
			if (handleIn) {
				coords[i++] = handleIn._x + x;
				coords[i++] = handleIn._y + y;
			}
			if (handleOut) {
				coords[i++] = handleOut._x + x;
				coords[i++] = handleOut._y + y;
			}
			if (matrix) {
				matrix._transformCoordinates(coords, coords, i / 2);
				x = coords[0];
				y = coords[1];
				if (change) {
					point._x = x;
					point._y = y;
					i = 2;
					if (handleIn) {
						handleIn._x = coords[i++] - x;
						handleIn._y = coords[i++] - y;
					}
					if (handleOut) {
						handleOut._x = coords[i++] - x;
						handleOut._y = coords[i++] - y;
					}
				} else {
					if (!handleIn) {
						coords[i++] = x;
						coords[i++] = y;
					}
					if (!handleOut) {
						coords[i++] = x;
						coords[i++] = y;
					}
				}
			}
			return coords;
		}
		/**
		* Returns the passed segment if it is one already, or else a new segment
		* created from the passed value: an array of a point and its handles, a
		* flat array of their coordinates, `[x, y, inX, inY, outX, outY]`, or
		* anything that {@link Segment()} reads.
		*
		* @param segment the segment, or the value to create one from
		* @return the passed or the newly created segment
		*/
		static from(segment) {
			if (segment instanceof Segment) return segment;
			else if (Array.isArray(segment)) {
				const points = typeof segment[0] === "number" ? [
					0,
					2,
					4
				].filter((index) => index < segment.length).map((index) => segment.slice(index, index + 2)) : segment;
				return new Segment(...points);
			} else return new Segment(segment);
		}
		static {
			registerClasses$1({ Segment: this });
			this.prototype._selection = 0;
			this.prototype._name = null;
		}
	};

//#endregion
//#region src/path/CurveLocation.ts
/**
	* CurveLocation objects describe a location on {@link Curve} objects, as
	*     defined by the curve-time {@link #time}, a value between `0` (beginning
	*     of the curve) and `1` (end of the curve). If the curve is part of a
	*     {@link Path} item, its {@link #index} inside the {@link Path#curves}
	*     array is also provided.
	*
	* The class is in use in many places, such as
	* {@link Path#getLocationAt(offset)},
	* {@link Path#getLocationOf(point)},
	* {@link PathItem#getNearestLocation(point)},
	* {@link PathItem#getIntersections(path)},
	* etc.
	*/
	var CurveLocation = class CurveLocation extends Base {
		_intersection;
		_distance;
		#curve;
		#time;
		#point;
		#overlap;
		#path;
		#version;
		#segment;
		#segment1;
		#segment2;
		#offset = null;
		#curveOffset = null;
		constructor(curve, time, point, _overlap, _distance) {
			super();
			if (time >= 1 - 1e-8) {
				const { next } = curve;
				if (next) {
					time = 0;
					curve = next;
				}
			}
			this.#setCurve(curve);
			this.#time = time;
			this.#point = point ?? getCurvePoint(curve.values, time);
			this.#overlap = _overlap;
			this._distance = _distance;
			this._intersection = null;
		}
		#setPath(path) {
			this.#path = path;
			this.#version = path?._version ?? 0;
		}
		#setCurve(curve) {
			this.#setPath(curve._path);
			this.#curve = curve;
			this.#segment = null;
			this.#segment1 = curve._segment1;
			this.#segment2 = curve._segment2;
		}
		#setSegment(segment) {
			const { curve } = segment;
			if (curve) this.#setCurve(curve);
			else {
				this.#setPath(segment._path);
				this.#segment1 = segment;
				this.#segment2 = null;
			}
			this.#segment = segment;
			this.#time = segment === this.#segment1 ? 0 : 1;
			this.#point = segment._point.clone();
		}
		/**
		* The segment of the curve which is closer to the described location.
		*/
		get segment() {
			let segment = this.#segment;
			if (!segment) {
				const { curve, time } = this;
				if (time === 0) segment = curve._segment1;
				else if (time === 1) segment = curve._segment2;
				else segment = curve.getPartLength(0, time) < curve.getPartLength(time, 1) ? curve._segment1 : curve._segment2;
				this.#segment = segment;
			}
			return segment;
		}
		/**
		* The curve that this location belongs to.
		*/
		get curve() {
			const path = this.#path;
			if (path && path._version !== this.#version) this.#time = this.#offset = this.#curveOffset = this.#curve = null;
			const trySegment = (segment) => {
				const curve = segment?.curve;
				if (curve && (this.#time = curve.getTimeOf(this.#point)) != null) {
					this.#setCurve(curve);
					return curve;
				}
			};
			return this.#curve || trySegment(this.#segment) || trySegment(this.#segment1) || trySegment(this.#segment2?.previous ?? null);
		}
		/**
		* The path that this location is situated on.
		*/
		get path() {
			const { curve } = this;
			return curve?._path ?? null;
		}
		/**
		* The index of the {@link #curve} within the {@link Path#curves} list, if
		* it is part of a {@link Path} item.
		*/
		get index() {
			const { curve } = this;
			return curve?.index ?? null;
		}
		/**
		* The curve-time parameter, as used by various bezier curve calculations.
		* It is a value between `0` (beginning of the curve) and `1` (end of the
		* curve).
		*/
		get time() {
			const { curve } = this;
			const time = this.#time;
			return curve && time == null ? this.#time = curve.getTimeOf(this.#point) : time;
		}
		/**
		* The point which is defined by the {@link #curve} and
		* {@link #time}.
		*/
		get point() {
			return this.#point;
		}
		/**
		* The length of the path from its beginning up to the location described
		* by this object. If the curve is not part of a path, then the length
		* within the curve is returned instead.
		*/
		get offset() {
			let offset = this.#offset;
			if (offset == null) {
				offset = 0;
				const { path, index } = this;
				if (path && index != null) {
					const { curves } = path;
					for (let i = 0; i < index; i++) offset += curves[i].length;
				}
				this.#offset = offset += this.curveOffset;
			}
			return offset;
		}
		/**
		* The length of the curve from its beginning up to the location described
		* by this object.
		*/
		get curveOffset() {
			let offset = this.#curveOffset;
			if (offset == null) {
				const { curve, time } = this;
				this.#curveOffset = offset = curve.getPartLength(0, time);
			}
			return offset;
		}
		/**
		* The curve location on the intersecting curve, if this location is the
		* result of a call to {@link PathItem#getIntersections(path)} /
		* {@link Curve#getIntersections(curve)}.
		*/
		get intersection() {
			return this._intersection;
		}
		/**
		* The distance from the queried point to the returned location.
		*
		* @see Curve#getNearestLocation(point)
		* @see PathItem#getNearestLocation(point)
		*/
		get distance() {
			return this._distance;
		}
		/**
		* Divides the curve at the location, inserting a segment there, which the
		* location then lies on, see {@link Curve#divideAtTime(time)}.
		*
		* @return the second part of the divided curve, or `null` if the location
		*     lies at one of the curve's ends, where it can't be divided
		*/
		divide() {
			const { curve } = this;
			const res = curve?.divideAtTime(this.time) ?? null;
			if (res) this.#setSegment(res._segment1);
			return res;
		}
		/**
		* Splits the path at the location, see {@link Curve#splitAtTime(time)}.
		*
		* @return the newly created path after splitting, if any
		*/
		split() {
			const { curve } = this;
			const path = curve._path;
			const res = curve?.splitAtTime(this.time) ?? null;
			if (res) this.#setSegment(path.lastSegment);
			return res;
		}
		equals(location, _ignoreOther) {
			let res = this === location;
			if (!res && location instanceof CurveLocation) {
				const c1 = this.curve;
				const c2 = location.curve;
				const p1 = c1._path;
				if (p1 === c2._path) {
					const { abs } = Math;
					const epsilon = GEOMETRIC_EPSILON;
					const i1 = !_ignoreOther && this._intersection;
					const i2 = !_ignoreOther && location._intersection;
					const diff = this.point.isClose(location.point, epsilon) ? abs(this.offset - location.offset) : Infinity;
					res = (diff < epsilon || !!p1 && abs(p1.length - diff) < epsilon) && (!i1 && !i2 || !!i1 && !!i2 && i1.equals(i2, true));
				}
			}
			return res;
		}
		/**
		* Returns a string representation of the curve location.
		*
		* @return a string representation of the curve location
		*/
		toString() {
			const parts = [];
			const { point, index, time } = this;
			const formatter = Formatter.instance;
			if (point) parts.push(`point: ${point}`);
			if (index != null) parts.push(`index: ${index}`);
			if (time != null) parts.push(`time: ${formatter.number(time)}`);
			if (this._distance != null) parts.push(`distance: ${formatter.number(this._distance)}`);
			return `{ ${parts.join(", ")} }`;
		}
		/**
		* {@grouptitle Tests}
		* Checks if the location is an intersection with another curve and is
		* merely touching the other curve, as opposed to crossing it.
		*
		* @return {@true if the location is an intersection that is
		* merely touching another curve}
		* @see #isCrossing()
		*/
		isTouching() {
			const inter = this._intersection;
			if (inter && this.tangent.isCollinear(inter.tangent)) {
				const curve1 = this.curve;
				const curve2 = inter.curve;
				return !(curve1.isStraight() && curve2.isStraight() && curve1.line.intersect(curve2.line));
			}
			return false;
		}
		/**
		* Checks if the location is an intersection with another curve and is
		* crossing the other curve, as opposed to just touching it.
		*
		* @return {@true if the location is an intersection that is
		* crossing another curve}
		* @see #isTouching()
		*/
		isCrossing() {
			return isCrossing(this);
		}
		/**
		* Checks if the location is an intersection with another curve and is
		* part of an overlap between the two involved paths.
		*
		* @return {@true if the location is an intersection that is
		* part of an overlap between the two involved paths}
		* @see #isCrossing()
		* @see #isTouching()
		*/
		hasOverlap() {
			return !!this.#overlap;
		}
		static insert(locations, location, merge) {
			const { length } = locations;
			let l = 0;
			let r = length - 1;
			function search(index, dir) {
				for (let i = index + dir; i >= -1 && i <= length; i += dir) {
					const location2 = locations[(i % length + length) % length];
					if (!location.point.isClose(location2.point, 1e-7)) break;
					if (location.equals(location2)) return location2;
				}
				return null;
			}
			while (l <= r) {
				const m = l + r >>> 1;
				const location2 = locations[m];
				const found = merge && (location.equals(location2) ? location2 : search(m, -1) ?? search(m, 1));
				if (found) {
					if (location.#overlap) found.#overlap = found._intersection.#overlap = true;
					return found;
				}
				const path1 = location.path;
				const path2 = location2.path;
				if ((path1 !== path2 ? path1.id - path2.id : location.index + location.time - (location2.index + location2.time)) < 0) r = m - 1;
				else l = m + 1;
			}
			locations.splice(l, 0, location);
			return location;
		}
		/**
		* The tangential vector to the {@link #curve} at the given location.
		*/
		get tangent() {
			return this.#evaluate(getCurveTangent);
		}
		/**
		* The normal vector to the {@link #curve} at the given location.
		*/
		get normal() {
			return this.#evaluate(getCurveNormal);
		}
		/**
		* The weighted tangential vector to the {@link #curve} at the given
		* location, its length reflecting the curve velocity at that location.
		*/
		get weightedTangent() {
			return this.#evaluate(getWeightedCurveTangent);
		}
		/**
		* The weighted normal vector to the {@link #curve} at the given location,
		* its length reflecting the curve velocity at that location.
		*/
		get weightedNormal() {
			return this.#evaluate(getWeightedCurveNormal);
		}
		/**
		* The curvature of the {@link #curve} at the given location.
		*/
		get curvature() {
			return this.#evaluate(getCurvature);
		}
		#evaluate(evaluate) {
			const { curve, time } = this;
			return time != null && curve ? evaluate(curve.values, time) : null;
		}
		static {
			registerClasses$1({ CurveLocation: this });
		}
	};

//#endregion
//#region src/path/StrokeProfileStop.ts
/**
	* A stop of the stroke profile of a path, see {@link Path#strokeProfile}: the
	* pen that draws its stroke at an offset along the path, an ellipse with a
	* width, an aspect and an angle. Between the stops, each of them changes along
	* the path, in curves through smooth stops and in straight lines from the
	* others, see {@link #smooth}. A stop can set only some of them, and leave the
	* others to the stops around it.
	*/
	var StrokeProfileStop = class StrokeProfileStop extends Base {
		_path;
		_index;
		#offset;
		#width;
		#aspect;
		#angle;
		#smooth;
		/**
		* Creates a stroke profile stop.
		*
		* @param object the properties of the stop, its `offset`, `width`,
		*     `aspect`, `angle` and `smooth`
		*
		* @example
		* var path = Path.line([20, 50], [180, 50]);
		* path.strokeColor = 'black';
		* path.strokeWidth = 10;
		* path.strokeProfile = [
		*     new StrokeProfileStop({ offset: 0, width: 0.5 }),
		*     new StrokeProfileStop({ offset: 160, width: 2 })
		* ];
		*/
		constructor(object) {
			super();
			const { index, offset, width, aspect, angle, smooth } = object ?? {};
			this._path = null;
			this._index = index ?? null;
			this.#offset = offset || 0;
			this.#width = width ?? null;
			this.#aspect = aspect ?? null;
			this.#angle = angle ?? null;
			this.#smooth = smooth !== false;
		}
		/**
		* Returns a copy of the stop, without a path.
		*
		* @return a copy of the stop, without a path
		*/
		clone() {
			return new StrokeProfileStop({
				offset: this.offset,
				width: this.#width,
				aspect: this.#aspect,
				angle: this.#angle,
				smooth: this.#smooth
			});
		}
		_serialize(options, dictionary) {
			const props = { index: this._index };
			for (const key of [
				"width",
				"aspect",
				"angle"
			]) {
				const value = this[key];
				if (value != null) props[key] = value;
			}
			if (!this.#smooth) props.smooth = false;
			return serialize(props, options, true, dictionary);
		}
		_attach(path, profile) {
			this._index ??= profile.getIndexAt(this.#offset);
			this._path = path;
		}
		_detach() {
			this.#offset = this.offset;
			this._index = this._path = null;
		}
		#changed() {
			this._path?._changed(Change.STROKE);
		}
		/**
		* The path whose stroke profile the stop is part of.
		*/
		get path() {
			return this._path;
		}
		/**
		* The offset of the stop along its path, as in
		* {@link Path#getPointAt(offset)}. Unlike the offset of gradient stops, it
		* is a length, not a fraction. The stop stays between the same segments
		* when they move, so its offset changes with the lengths of the curves
		* before it.
		*/
		get offset() {
			const profile = this._path?._strokeProfile;
			return profile ? profile.getOffsetAt(this._index) : this.#offset;
		}
		set offset(offset) {
			const profile = this._path?._strokeProfile;
			if (profile) {
				this._index = profile.getIndexAt(offset);
				profile.sort();
				this.#changed();
			} else this.#offset = offset;
		}
		/**
		* The width of the pen at the stop, as a factor of the path's
		* {@link Style#strokeWidth}: `1` for the stroke width, `2` for twice
		* as wide. Stops without a width leave it to the stops around them, and
		* without any, it is `1`.
		*/
		get width() {
			return this.#width;
		}
		set width(width) {
			this.#width = width;
			this.#changed();
		}
		/**
		* The aspect of the pen at the stop: its height as a factor of its width,
		* `1` for a round pen, less for a flat nib. Stops without an aspect leave
		* it to the stops around them, and without any, it is `1`.
		*/
		get aspect() {
			return this.#aspect;
		}
		set aspect(aspect) {
			this.#aspect = aspect;
			this.#changed();
		}
		/**
		* The angle of the pen at the stop, in degrees, in the path's coordinates.
		* Angles aren't wrapped: from `0` at one stop to `720` at the next, the
		* pen turns twice. Stops without an angle leave it to the stops around
		* them, and without any, it is `0`.
		*/
		get angle() {
			return this.#angle;
		}
		set angle(angle) {
			this.#angle = angle;
			this.#changed();
		}
		/**
		* Specifies whether the values pass through the stop in a curve. Where a
		* value rises or falls through the stop, between a smaller and a larger
		* one, it passes it at a slant. Where it turns at the stop, as at a peak, and
		* at the first and the last stop of an open path, it arrives and leaves
		* flat. Between two smooth stops, a value follows a cubic from one to the
		* other, without overshooting them. Without smoothing, the values change in
		* straight lines to the stops on either side.
		*
		* @default true
		*/
		get smooth() {
			return this.#smooth;
		}
		set smooth(smooth) {
			this.#smooth = !!smooth;
			this.#changed();
		}
		/**
		* Checks whether the stop is equal to the supplied one.
		*
		* @param stop the stop to compare with
		* @return {@true if they are equal}
		*/
		equals(stop) {
			return stop === this || stop instanceof StrokeProfileStop && this.#width === stop.#width && this.#aspect === stop.#aspect && this.#angle === stop.#angle && this.#smooth === stop.#smooth && (this._path ? this._index === stop._index : this.#offset === stop.#offset) || false;
		}
		static {
			registerClasses$1({ StrokeProfileStop: this });
			this.prototype._compactSerialize = true;
		}
	};

//#endregion
//#region src/path/Curve.ts
/**
	* The Curve object represents the parts of a path that are connected by
	* two following {@link Segment} objects. The curves of a path can be accessed
	* through its {@link Path#curves} array.
	*
	* While a segment describe the anchor point and its incoming and outgoing
	* handles, a Curve object describes the curve passing between two such
	* segments. Curves and segments represent two different ways of looking at the
	* same thing, but focusing on different aspects. Curves for example offer many
	* convenient ways to work with parts of the path, finding lengths, positions or
	* tangents at given offsets.
	*/
	var Curve = class Curve extends Base {
		_path = null;
		_segment1;
		_segment2;
		#length;
		#bounds;
		constructor(arg0, arg1, arg2, arg3) {
			super();
			const count = arguments.length;
			let segment1;
			let segment2;
			let point1;
			let point2;
			let handle1;
			let handle2;
			if (count === 3) {
				this._path = arg0;
				segment1 = arg1;
				segment2 = arg2;
			} else if (!count) {
				segment1 = new Segment();
				segment2 = new Segment();
			} else if (count === 1) {
				if ("segment1" in arg0) {
					segment1 = new Segment(arg0.segment1);
					segment2 = new Segment(arg0.segment2);
				} else if ("point1" in arg0) {
					point1 = arg0.point1;
					handle1 = arg0.handle1;
					handle2 = arg0.handle2;
					point2 = arg0.point2;
				} else if (Array.isArray(arg0)) {
					point1 = [arg0[0], arg0[1]];
					point2 = [arg0[6], arg0[7]];
					handle1 = [arg0[2] - arg0[0], arg0[3] - arg0[1]];
					handle2 = [arg0[4] - arg0[6], arg0[5] - arg0[7]];
				}
			} else if (count === 2) {
				segment1 = new Segment(arg0);
				segment2 = new Segment(arg1);
			} else if (count === 4) {
				point1 = arg0;
				handle1 = arg1;
				handle2 = arg2;
				point2 = arg3;
			}
			this._segment1 = segment1 ?? new Segment(point1, null, handle1);
			this._segment2 = segment2 ?? new Segment(point2, handle2, null);
		}
		_serialize(options, dictionary) {
			return serialize(this.hasHandles() ? [
				this.point1,
				this.handle1,
				this.handle2,
				this.point2
			] : [this.point1, this.point2], options, true, dictionary);
		}
		_changed() {
			this.#length = this.#bounds = void 0;
		}
		/**
		* Returns a copy of the curve.
		*/
		clone() {
			return new Curve(this._segment1, this._segment2);
		}
		/**
		* Returns a string representation of the curve.
		*
		* @return a string representation of the curve
		*/
		toString() {
			const parts = [`point1: ${this._segment1._point}`];
			if (!this._segment1._handleOut.isZero()) parts.push(`handle1: ${this._segment1._handleOut}`);
			if (!this._segment2._handleIn.isZero()) parts.push(`handle2: ${this._segment2._handleIn}`);
			parts.push(`point2: ${this._segment2._point}`);
			return `{ ${parts.join(", ")} }`;
		}
		/**
		* Determines the type of cubic Bézier curve via discriminant
		* classification, as well as the curve-time parameters of the associated
		* points of inflection, loops, cusps, etc.
		*
		* @return the curve classification information as an object, see
		*     options
		* @result info.type {String} the type of Bézier curve, possible values are:
		*     {@values 'line', 'quadratic', 'serpentine', 'cusp', 'loop', 'arch'}
		* @result info.roots {Number[]} the curve-time parameters of the
		*     associated points of inflection for serpentine curves, loops, cusps,
		etc
		*/
		classify() {
			return classifyCurve(this.values);
		}
		/**
		* Removes the curve from the path that it belongs to, by removing its
		* second segment and merging its handle with the first segment.
		* @return {@true if the curve was removed}
		*/
		remove() {
			let removed = false;
			if (this._path) {
				const segment2 = this._segment2;
				const handleOut = segment2._handleOut;
				removed = segment2.remove();
				if (removed) this._segment1._handleOut.set(handleOut);
			}
			return removed;
		}
		/**
		* The first anchor point of the curve.
		*/
		get point1() {
			return this._segment1._point;
		}
		set point1(point) {
			this._segment1._point.set(point);
		}
		/**
		* The second anchor point of the curve.
		*/
		get point2() {
			return this._segment2._point;
		}
		set point2(point) {
			this._segment2._point.set(point);
		}
		/**
		* The handle point that describes the tangent in the first anchor point.
		*/
		get handle1() {
			return this._segment1._handleOut;
		}
		set handle1(point) {
			this._segment1._handleOut.set(point);
		}
		/**
		* The handle point that describes the tangent in the second anchor point.
		*/
		get handle2() {
			return this._segment2._handleIn;
		}
		set handle2(point) {
			this._segment2._handleIn.set(point);
		}
		/**
		* The first segment of the curve.
		*/
		get segment1() {
			return this._segment1;
		}
		/**
		* The second segment of the curve.
		*/
		get segment2() {
			return this._segment2;
		}
		/**
		* The path that the curve belongs to.
		*/
		get path() {
			return this._path;
		}
		/**
		* The index of the curve in the {@link Path#curves} array.
		*/
		get index() {
			return this._segment1._index;
		}
		/**
		* The next curve in the {@link Path#curves} array that the curve
		* belongs to.
		*/
		get next() {
			const path = this._path;
			const curves = path?._curves;
			return curves && (curves[this._segment1._index + 1] || path._closed && curves[0]) || null;
		}
		/**
		* The previous curve in the {@link Path#curves} array that the curve
		* belongs to.
		*/
		get previous() {
			const path = this._path;
			const curves = path?._curves;
			return curves && (curves[this._segment1._index - 1] || path._closed && curves.at(-1)) || null;
		}
		/**
		* Checks if this is the first curve in the {@link Path#curves} array.
		*
		* @return {@true if this is the first curve}
		*/
		isFirst() {
			return !this._segment1._index;
		}
		/**
		* Checks if this is the last curve in the {@link Path#curves} array.
		*
		* @return {@true if this is the last curve}
		*/
		isLast() {
			const path = this._path;
			return path && this._segment1._index === path._curves.length - 1 || false;
		}
		/**
		* Specifies whether the points and handles of the curve are selected.
		*/
		get selected() {
			return this.point1.selected && this.handle1.selected && this.handle2.selected && this.point2.selected;
		}
		set selected(selected) {
			this.point1.selected = selected;
			this.handle1.selected = selected;
			this.handle2.selected = selected;
			this.point2.selected = selected;
		}
		/**
		* An array of 8 float values, describing this curve's geometry in four
		* absolute x/y pairs (point1, handle1, handle2, point2), as a new array on
		* each read. This format is used internally for efficient processing of
		* curve geometries, e.g. when calculating intersections or bounds.
		*
		* Note that the handles are converted to absolute coordinates.
		*/
		get values() {
			return getCurveValues(this._segment1, this._segment2);
		}
		/**
		* An array of 4 point objects, describing this curve's geometry in absolute
		* coordinates (point1, handle1, handle2, point2).
		*
		* Note that the handles are converted to absolute coordinates.
		*/
		get points() {
			const coords = this.values;
			const points = [];
			for (let i = 0; i < 8; i += 2) points.push(new Point(coords[i], coords[i + 1]));
			return points;
		}
		/**
		* The approximated length of the curve.
		*/
		get length() {
			this.#length ??= getCurveLength(this.values, 0, 1);
			return this.#length;
		}
		/**
		* The area that the curve's geometry is covering.
		*/
		get area() {
			return getCurveArea(this.values);
		}
		/**
		* @private
		*/
		get line() {
			return new Line(this._segment1._point, this._segment2._point);
		}
		/**
		* Creates a new curve as a sub-curve from this curve, its range defined by
		* the given curve-time parameters. If `from` is larger than `to`, then
		* the resulting curve will have its direction reversed.
		*
		* @param from the curve-time parameter at which the sub-curve
		* starts
		* @param to the curve-time parameter at which the sub-curve
		* ends
		* @return the newly created sub-curve
		*/
		getPart(from, to) {
			return new Curve(getCurvePart(this.values, from, to));
		}
		/**
		* Returns the length of the part of the curve between the given
		* curve-time parameters.
		*
		* @param from the curve-time parameter at which the part starts
		* @param to the curve-time parameter at which the part ends
		* @return the length of the part
		*/
		getPartLength(from, to) {
			return getCurveLength(this.values, from, to);
		}
		/**
		* Divides the curve into two curves at the given offset or location. The
		* curve itself is modified and becomes the first part, the second part is
		* returned as a new curve. If the curve belongs to a path item, a new
		* segment is inserted into the path at the given location, and the second
		* part becomes a part of the path as well.
		*
		* @param location the offset or location on the
		*     curve at which to divide
		* @return the second part of the divided curve if the location is
		*     valid, `null` otherwise
		* @see #divideAtTime(time)
		*/
		divideAt(location) {
			const time = getLocationTime(this, location);
			return time == null ? null : this.divideAtTime(time);
		}
		/**
		* Divides the curve into two curves at the given curve-time parameter. The
		* curve itself is modified and becomes the first part, the second part is
		* returned as a new curve. If the modified curve belongs to a path item,
		* the second part is also added to the path.
		*
		* @param time the curve-time parameter on the curve at which to
		*     divide
		* @return the second part of the divided curve, if the offset is
		*     within the valid range, `null` otherwise.
		* @see #divideAt(location)
		*/
		divideAtTime(time) {
			const tMin = CURVETIME_EPSILON;
			const tMax = 1 - tMin;
			let res = null;
			if (time >= tMin && time <= tMax) {
				const [left, right] = subdivideCurve(this.values, time);
				const setHandles = this.hasHandles();
				const segment1 = this._segment1;
				const segment2 = this._segment2;
				const path = this._path;
				if (setHandles) {
					segment1._handleOut._set(left[2] - left[0], left[3] - left[1]);
					segment2._handleIn._set(right[4] - right[6], right[5] - right[7]);
				}
				const x = left[6];
				const y = left[7];
				const segment = new Segment(new Point(x, y), setHandles ? new Point(left[4] - x, left[5] - y) : null, setHandles ? new Point(right[2] - x, right[3] - y) : null);
				if (path) {
					path.insert(segment1._index + 1, segment);
					res = this.next;
				} else {
					this._segment2 = segment;
					this._changed();
					res = new Curve(segment, segment2);
				}
			}
			return res;
		}
		/**
		* Splits the path this curve belongs to at the given offset. After
		* splitting, the path will be open. If the path was open already, splitting
		* will result in two paths.
		*
		* @param location the offset or location on the
		*     curve at which to split
		* @return the newly created path after splitting, if any
		* @see Path#splitAt(location)
		*/
		splitAt(location) {
			return this._path?.splitAt(location) ?? null;
		}
		/**
		* Splits the path this curve belongs to at the given curve-time parameter.
		* After splitting, the path will be open. If the path was open already,
		* splitting will result in two paths.
		*
		* @param time the curve-time parameter on the curve at which to
		*     split
		* @return the newly created path after splitting, if any
		* @see Path#splitAt(location)
		*/
		splitAtTime(time) {
			const location = this.getLocationAtTime(time);
			return location && this.splitAt(location);
		}
		/**
		* Returns a reversed version of the curve, without modifying the curve
		* itself.
		*
		* @return a reversed version of the curve
		*/
		reversed() {
			return new Curve(this._segment2.reversed(), this._segment1.reversed());
		}
		/**
		* Clears the curve's handles by setting their coordinates to zero,
		* turning the curve into a straight line.
		*/
		clearHandles() {
			this._segment1._handleOut._set(0, 0);
			this._segment2._handleIn._set(0, 0);
		}
		/**
		* {@grouptitle Bounding Boxes}
		*
		* The bounding rectangle of the curve excluding stroke width.
		*/
		get bounds() {
			return this.#getBounds(false);
		}
		/**
		* The bounding rectangle of the curve including stroke width.
		*/
		get strokeBounds() {
			return this.#getBounds(true);
		}
		#getBounds(stroke) {
			this.#bounds ??= {};
			const key = stroke ? "strokeBounds" : "bounds";
			let bounds = this.#bounds[key];
			if (!bounds) {
				const path = this._path;
				const segments = [this._segment1, this._segment2];
				bounds = this.#bounds[key] = path && stroke ? getSegmentStrokeBounds(segments, false, path) : getSegmentBounds(segments, false, path);
			}
			return bounds.clone();
		}
		/**
		* The bounding rectangle of the curve including handles.
		*/
		get handleBounds() {
			const v = this.values;
			const x1 = Math.min(v[0], v[2], v[4], v[6]);
			const y1 = Math.min(v[1], v[3], v[5], v[7]);
			const x2 = Math.max(v[0], v[2], v[4], v[6]);
			const y2 = Math.max(v[1], v[3], v[5], v[7]);
			return new Rectangle(x1, y1, x2 - x1, y2 - y1);
		}
		/**
		* {@grouptitle Curve Tests}
		*
		* Checks if this curve has any curve handles set. Handles of which both
		* coordinates are 0 within a tolerance of 1e-12 count as not set, see
		* {@link Point#isZero()}.
		*
		* @return {@true if the curve has handles set}
		* @see Curve#handle1
		* @see Curve#handle2
		* @see Segment#hasHandles()
		* @see Path#hasHandles()
		*/
		hasHandles() {
			return !this._segment1._handleOut.isZero() || !this._segment2._handleIn.isZero();
		}
		/**
		* Checks if this curve has any length.
		*
		* @param [epsilon=0] the epsilon against which to compare the
		*     curve's length
		* @return {@true if the curve is longer than the given epsilon}
		*/
		hasLength(epsilon) {
			return (!this.point1.equals(this.point2) || this.hasHandles()) && this.length > (epsilon || 0);
		}
		/**
		* Checks if the two curves describe straight lines that are
		* collinear, meaning they run in parallel.
		*
		* @param curve the other curve to check against
		* @return {@true if the two lines are collinear}
		*/
		isCollinear(curve) {
			return !!curve && this.isStraight() && curve.isStraight() && this.line.isCollinear(curve.line);
		}
		/**
		* Checks if the curve is a straight horizontal line.
		*
		* @return {@true if the line is horizontal}
		*/
		isHorizontal() {
			return this.isStraight() && Math.abs(getCurveTangent(this.values, .5).y) < 1e-8;
		}
		/**
		* Checks if the curve is a straight vertical line.
		*
		* @return {@true if the line is vertical}
		*/
		isVertical() {
			return this.isStraight() && Math.abs(getCurveTangent(this.values, .5).x) < 1e-8;
		}
		/**
		* {@grouptitle Positions on Curves}
		*
		* Calculates the curve location at the specified offset on the curve, or
		* `null` if the offset exceeds the length of the curve.
		*
		* @param offset the offset on the curve
		* @return the curve location at the specified offset
		*/
		getLocationAt(offset) {
			return this.getLocationAtTime(this.getTimeAt(offset));
		}
		/**
		* Calculates the curve location at the specified curve-time parameter on
		* the curve, or `null` if the parameter lies outside of `0..1`.
		*
		* @param time the curve-time parameter on the curve
		* @return the curve location at the specified curve-time parameter
		*/
		getLocationAtTime(time) {
			return time != null && time >= 0 && time <= 1 ? new CurveLocation(this, time) : null;
		}
		/**
		* Calculates the curve-time parameter of the specified offset on the path,
		* relative to the provided start parameter. If offset is a negative value,
		* the parameter is searched to the left of the start parameter. If no start
		* parameter is provided, a default of `0` for positive values of `offset`
		* and `1` for negative values of `offset`.
		*
		* @param offset the offset at which to find the curve-time, in
		*     curve length units
		* @param [start] the curve-time in relation to which the offset is
		*     determined
		* @return the curve-time parameter at the specified location, or
		*     `null` if the offset exceeds the length of the curve
		*/
		getTimeAt(offset, start) {
			return getCurveTimeAt(this.values, offset, start);
		}
		/**
		* Calculates the curve-time parameters where the curve is tangential to
		* provided tangent. Note that tangents at the start or end are included.
		*
		* @param tangent the tangent to which the curve must be tangential
		* @return at most two curve-time parameters, where the curve is
		* tangential to the given tangent
		*/
		getTimesWithTangent(tangent, y) {
			const vector = Point.from(tangent, y);
			return vector.isZero() ? [] : getCurveTimesWithTangent(this.values, vector);
		}
		/**
		* Returns the curve-time parameters of the peaks of the curve: where its
		* first derivative is perpendicular to its second, so that its speed is
		* the least or the most. They are similar to the extrema of its curvature,
		* and cheaper to find.
		*
		* @return the curve-time parameters of the peaks
		*/
		getPeaks() {
			return getCurvePeaks(this.values);
		}
		/**
		* Calculates the curve offset at the specified curve-time parameter on
		* the curve.
		*
		* @param time the curve-time parameter on the curve
		* @return the curve offset at the specified curve-time parameter
		*/
		getOffsetAtTime(time) {
			return this.getPartLength(0, time);
		}
		/**
		* Returns the curve location of the specified point if it lies on the
		* curve, `null` otherwise.
		*
		* @param point the point on the curve
		* @return the curve location of the specified point
		*/
		getLocationOf(point, y) {
			return this.getLocationAtTime(this.getTimeOf(point, y));
		}
		/**
		* Returns the length of the path from its beginning up to the
		* specified point if it lies on the path, `null` otherwise.
		*
		* @param point the point on the path
		* @return the length of the path up to the specified point
		*/
		getOffsetOf(point, y) {
			return this.getLocationOf(point, y)?.offset ?? null;
		}
		/**
		* Returns the curve-time parameter of the specified point if it lies on the
		* curve, `null` otherwise.
		* Note that if there is more than one possible solution in a
		* self-intersecting curve, the first found result is returned.
		*
		* @param point the point on the curve
		* @return the curve-time parameter of the specified point
		*/
		getTimeOf(point, y) {
			return getCurveTimeOf(this.values, Point.from(point, y));
		}
		/**
		* Returns the nearest location on the curve to the specified point.
		*
		* @param point the point for which we search the nearest location
		* @return the location on the curve that's the closest to
		* the specified point
		*/
		getNearestLocation(point, y) {
			const target = Point.from(point, y);
			const { values } = this;
			const t = getNearestCurveTime(values, target);
			const pt = getCurvePoint(values, t);
			return new CurveLocation(this, t, pt, void 0, target.getDistance(pt));
		}
		/**
		* Returns the nearest point on the curve to the specified point.
		*
		* @param point the point for which we search the nearest point
		* @return the point on the curve that's the closest to the
		* specified point
		*/
		getNearestPoint(point, y) {
			return this.getNearestLocation(point, y)?.point ?? null;
		}
		static getIntersections(curves1, curves2, include, matrix1, matrix2, _returnFirst) {
			const self = !curves2;
			const others = curves2 ?? curves1;
			const length1 = curves1.length;
			const length2 = others.length;
			const values1 = new Array(length1);
			const values2 = self ? values1 : new Array(length2);
			const locations = [];
			for (let i = 0; i < length1; i++) values1[i] = getCurveValues(curves1[i]._segment1, curves1[i]._segment2, matrix1);
			if (!self) for (let i = 0; i < length2; i++) values2[i] = getCurveValues(others[i]._segment1, others[i]._segment2, matrix2);
			const boundsCollisions = findCurveBoundsCollisions(values1, values2, GEOMETRIC_EPSILON);
			for (let index1 = 0; index1 < length1; index1++) {
				const curve1 = curves1[index1];
				const v1 = values1[index1];
				if (self) addIntersections(locations, include, curve1, v1);
				const collisions1 = boundsCollisions[index1];
				if (collisions1) for (let j = 0; j < collisions1.length; j++) {
					if (_returnFirst && locations.length) return locations;
					const index2 = collisions1[j];
					if (!self || index2 > index1) addIntersections(locations, include, curve1, v1, others[index2], values2[index2]);
				}
			}
			return locations;
		}
		/**
		* Returns all intersections between two {@link Curve} objects as an
		* array of {@link CurveLocation} objects.
		*
		* @param curve the other curve to find the intersections with
		*     (if the curve itself or `null` is passed, the self intersection
		*     of the curve is returned, if it exists)
		* @return the locations of all intersections between
		*     the curves
		*/
		getIntersections(curve) {
			const locations = [];
			if (curve && curve !== this) addIntersections(locations, null, this, this.values, curve, curve.values);
			else addIntersections(locations, null, this, this.values);
			return locations;
		}
		/**
		* Checks if this curve appears as a straight line. This can mean that
		* it has no handles defined, or that the handles run collinear with the
		* line that connects the curve's start and end point, not falling
		* outside of the line.
		*
		* @return {@true if the curve is straight}
		*/
		isStraight() {
			return this.#testHandles(hasStraightHandles);
		}
		/**
		* Checks if this curve is parametrically linear, meaning that it is
		* straight and its handles are positioned at 1/3 and 2/3 of the total
		* length of the curve.
		*
		* @return {@true if the curve is parametrically linear}
		*/
		isLinear() {
			return this.#testHandles(hasLinearHandles);
		}
		#testHandles(test) {
			const p1 = this._segment1._point;
			const h1 = this._segment1._handleOut;
			const h2 = this._segment2._handleIn;
			const p2 = this._segment2._point;
			return test(p1._x, p1._y, h1._x, h1._y, h2._x, h2._y, p2._x, p2._y);
		}
		/**
		* Calculates the point on the curve at the given location.
		*
		* @param location the offset or location on the
		*     curve
		* @return the point on the curve at the given location, or `null` if the
		*     location isn't on the curve
		*/
		getPointAt(location) {
			return evaluateAt(this, location, getCurvePoint);
		}
		/**
		* Calculates the point on the curve at the given curve-time parameter.
		*
		* @param time the curve-time parameter on the curve
		* @return the point on the curve at the given curve-time parameter, or `null`
		*     for times outside 0 to 1
		*/
		getPointAtTime(time) {
			return evaluateAtTime(this, time, getCurvePoint);
		}
		/**
		* Calculates the normalized tangent vector of the curve at the given
		* location.
		*
		* @param location the offset or location on the
		*     curve
		* @return the normalized tangent of the curve at the given location, or
		*     `null` if the location isn't on the curve
		*/
		getTangentAt(location) {
			return evaluateAt(this, location, getCurveTangent);
		}
		/**
		* Calculates the normalized tangent vector of the curve at the given
		* curve-time parameter.
		*
		* @param time the curve-time parameter on the curve
		* @return the normalized tangent of the curve at the given curve-time
		*     parameter, or `null` for times outside 0 to 1
		*/
		getTangentAtTime(time) {
			return evaluateAtTime(this, time, getCurveTangent);
		}
		/**
		* Calculates the normal vector of the curve at the given location.
		*
		* @param location the offset or location on the
		*     curve
		* @return the normal of the curve at the given location, or `null` if the
		*     location isn't on the curve
		*/
		getNormalAt(location) {
			return evaluateAt(this, location, getCurveNormal);
		}
		/**
		* Calculates the normal vector of the curve at the given curve-time
		* parameter.
		*
		* @param time the curve-time parameter on the curve
		* @return the normal of the curve at the given curve-time parameter, or
		*     `null` for times outside 0 to 1
		*/
		getNormalAtTime(time) {
			return evaluateAtTime(this, time, getCurveNormal);
		}
		/**
		* Calculates the weighted tangent vector of the curve at the given
		* location, its length reflecting the curve velocity at that location.
		*
		* @param location the offset or location on the
		*     curve
		* @return the weighted tangent of the curve at the given location, or `null`
		*     if the location isn't on the curve
		*/
		getWeightedTangentAt(location) {
			return evaluateAt(this, location, getWeightedCurveTangent);
		}
		/**
		* Calculates the weighted tangent vector of the curve at the given
		* curve-time parameter, its length reflecting the curve velocity there.
		*
		* @param time the curve-time parameter on the curve
		* @return the weighted tangent of the curve at the given curve-time
		*     parameter, or `null` for times outside 0 to 1
		*/
		getWeightedTangentAtTime(time) {
			return evaluateAtTime(this, time, getWeightedCurveTangent);
		}
		/**
		* Calculates the weighted normal vector of the curve at the given location,
		* its length reflecting the curve velocity at that location.
		*
		* @param location the offset or location on the
		*     curve
		* @return the weighted normal of the curve at the given location, or `null`
		*     if the location isn't on the curve
		*/
		getWeightedNormalAt(location) {
			return evaluateAt(this, location, getWeightedCurveNormal);
		}
		/**
		* Calculates the weighted normal vector of the curve at the given
		* curve-time parameter, its length reflecting the curve velocity there.
		*
		* @param time the curve-time parameter on the curve
		* @return the weighted normal of the curve at the given curve-time parameter,
		*     or `null` for times outside 0 to 1
		*/
		getWeightedNormalAtTime(time) {
			return evaluateAtTime(this, time, getWeightedCurveNormal);
		}
		/**
		* Calculates the curvature of the curve at the given location. Curvatures
		* indicate how sharply a curve changes direction. A straight line has zero
		* curvature, where as a circle has a constant curvature. The curve's radius
		* at the given location is the reciprocal value of its curvature.
		*
		* @param location the offset or location on the
		*     curve
		* @return the curvature of the curve at the given location, or `null` if the
		*     location isn't on the curve
		*/
		getCurvatureAt(location) {
			return evaluateAt(this, location, getCurvature);
		}
		/**
		* Calculates the curvature of the curve at the given curve-time
		* parameter. Curvatures indicate how sharply a curve changes direction. A
		* straight line has zero curvature, where as a circle has a constant
		* curvature. The curve's radius at the given curve-time parameter is the
		* reciprocal value of its curvature.
		*
		* @param time the curve-time parameter on the curve
		* @return the curvature of the curve at the given curve-time parameter, or
		*     `null` for times outside 0 to 1
		*/
		getCurvatureAtTime(time) {
			return evaluateAtTime(this, time, getCurvature);
		}
		static {
			registerClasses$1({ Curve: this });
		}
	};
	function addIntersections(locations, include, curve1, v1, curve2, v2) {
		const intersections = curve2 && v2 ? getCurveIntersections(v1, v2, {
			sharesStart: curve1.previous === curve2,
			sharesEnd: curve1.next === curve2
		}) : getCurveSelfIntersection(v1, curve1.previous === curve1);
		for (const [time1, time2, overlap] of intersections) {
			const location1 = new CurveLocation(curve1, time1, null, overlap);
			const location2 = new CurveLocation(curve2 ?? curve1, time2, null, overlap);
			location1._intersection = location2;
			location2._intersection = location1;
			if (!include || include(location1)) CurveLocation.insert(locations, location1, true);
		}
	}
	function getCurveValues(segment1, segment2, matrix, straight) {
		const p1 = segment1._point;
		const h1 = segment1._handleOut;
		const h2 = segment2._handleIn;
		const p2 = segment2._point;
		const x1 = p1.x;
		const y1 = p1.y;
		const x2 = p2.x;
		const y2 = p2.y;
		const values = straight ? [
			x1,
			y1,
			x1,
			y1,
			x2,
			y2,
			x2,
			y2
		] : [
			x1,
			y1,
			x1 + h1._x,
			y1 + h1._y,
			x2 + h2._x,
			y2 + h2._y,
			x2,
			y2
		];
		if (matrix) matrix._transformCoordinates(values, values, 4);
		return values;
	}
	function getLocationTime(curve, location) {
		return location?.curve === curve ? location.time : curve.getTimeAt(location);
	}
	function evaluateAt(curve, location, evaluate) {
		const time = getLocationTime(curve, location);
		return time == null ? null : evaluate(curve.values, time);
	}
	function evaluateAtTime(curve, time, evaluate) {
		return time >= 0 && time <= 1 ? evaluate(curve.values, time) : null;
	}

//#endregion
//#region src/path/PathItem.ts
/**
	* The PathItem class is the base for any items that describe paths and
	* offer standardised methods for drawing and path manipulation, such as
	* {@link Path} and {@link CompoundPath}.
	*/
	var PathItem = class extends Item {
		_scaleStroke(matrix) {
			const style = this._style;
			if (style.strokeScaling) {
				const scale = matrix._getMeanScale();
				style.strokeWidth *= scale;
				style.dashOffset *= scale;
				style.dashArray = style.dashArray.map((length) => length * scale);
			}
		}
		static create(arg) {
			let data;
			let segments;
			let compound = false;
			if (isPlainObject(arg)) {
				segments = arg.segments;
				data = arg.pathData;
			} else if (Array.isArray(arg)) segments = arg;
			else if (typeof arg === "string") data = arg;
			if (segments) {
				const first = segments[0];
				compound = first && Array.isArray(first[0]);
			} else if (data) compound = (data.match(/m/gi) ?? []).length > 1 || /z\s*\S+/i.test(data);
			return new (compound ? CompoundPath : Path)(arg);
		}
		_asPathItem() {
			return this;
		}
		/**
		* Specifies whether the path as a whole is oriented clock-wise, by looking
		* at the path's area.
		* Note that self-intersecting paths and sub-paths of different orientation
		* can result in areas that cancel each other out.
		*
		* @see Path#area
		* @see CompoundPath#area
		*/
		get clockwise() {
			return this.area >= 0;
		}
		set clockwise(clockwise) {
			if (this.clockwise !== !!clockwise) this.reverse();
		}
		/**
		* The path's geometry, formatted as SVG style path data.
		*/
		get pathData() {
			return getPathData(this);
		}
		set pathData(data) {
			this.clear();
			readSVGPath(data, this);
		}
		_hasEffects() {
			return super._hasEffects() || this._hasStrokeProfile() && !(this._parent instanceof CompoundPath);
		}
		_applyEffects(art) {
			let output = super._applyEffects(art);
			if (this._hasStrokeProfile()) {
				if (output) output = getFeature("effects").Effect.get("outline")?.onApply?.({
					art: output,
					item: this
				}) || output;
				else {
					const outline = this._getStrokeOutline().clone({ insert: false });
					outline.set({
						fillColor: this.strokeColor,
						strokeColor: null
					});
					if (art.hasFill()) {
						art.strokeColor = null;
						output = new Group({
							children: this.paintOrder === "stroke" ? [outline, art] : [art, outline],
							insert: false
						});
					} else output = outline;
				}
			}
			return output;
		}
		_canComposite() {
			return !(this.hasFill() && this.hasStroke());
		}
		_contains(point) {
			if (point.isInside(this.getBounds({
				internal: true,
				handle: true
			}))) {
				const curves = [];
				for (const path of this._getPaths()) {
					const segments = path._segments;
					for (const curve of path.curves) curves.push(curve.values);
					if (!path._closed && segments.length > 1) curves.push(getCurveValues(segments.at(-1), segments[0], null, true));
				}
				return containsPoint(curves, this.fillRule, point);
			} else return false;
		}
		/**
		* {@grouptitle Path Intersections and Locations}
		*
		* Returns all intersections between two {@link PathItem} items as an array
		* of {@link CurveLocation} objects. {@link CompoundPath} items are also
		* supported.
		*
		* @param path the other item to find the intersections with
		* @param include a callback function that can be used to
		*     filter out undesired locations right while they are collected. When
		*     defined, it shall return {@true to include a location}.
		* @return the locations of all intersection between the
		*     paths
		* @see #getCrossings(path)
		* @example {@paperscript} // Finding the intersections between two paths
		* var path = Path.rectangle(new Point(30, 25), new Size(50, 50));
		* path.strokeColor = 'black';
		*
		* var secondPath = path.clone();
		* var intersectionGroup = new Group();
		*
		* function onFrame(event) {
		*     secondPath.rotate(1);
		*
		*     var intersections = path.getIntersections(secondPath);
		*     intersectionGroup.removeChildren();
		*
		*     for (var i = 0; i < intersections.length; i++) {
		*         var intersectionPath = Path.circle({
		*             center: intersections[i].point,
		*             radius: 4,
		*             fillColor: 'red',
		*             parent: intersectionGroup
		*         });
		*     }
		* }
		*/
		getIntersections(path, include, _matrix, _returnFirst) {
			const self = !path || this === path;
			const matrix1 = this._matrix._orNullIfIdentity();
			const matrix2 = self ? matrix1 : (_matrix ?? path._matrix)._orNullIfIdentity();
			if (!self) {
				const bounds1 = this.getBounds(matrix1);
				const bounds2 = path.getBounds(matrix2);
				const { abs, max } = Math;
				const epsilon = getEpsilon(max(abs(bounds1.left), abs(bounds1.right), abs(bounds1.top), abs(bounds1.bottom), abs(bounds2.left), abs(bounds2.right), abs(bounds2.top), abs(bounds2.bottom)));
				if (!bounds1.intersects(bounds2, epsilon)) return [];
			}
			return Curve.getIntersections(this.curves, self ? null : path.curves, include, matrix1, matrix2, _returnFirst);
		}
		/**
		* Returns all crossings between two {@link PathItem} items as an array of
		* {@link CurveLocation} objects. {@link CompoundPath} items are also
		* supported. Crossings are intersections where the paths actually are
		* crossing each other, as opposed to simply touching.
		*
		* @param path the other item to find the crossings with
		* @return the locations of all crossings between the
		*     paths
		* @see #getIntersections(path)
		*/
		getCrossings(path) {
			return this.getIntersections(path, (location) => location.isCrossing());
		}
		/**
		* Returns the nearest location on the path item to the specified point.
		*
		* @param point the point for which we search the nearest location
		* @return the location on the path that's the closest to
		* the specified point
		*/
		getNearestLocation(point, y) {
			const target = Point.from(point, y);
			let minDistance = Infinity;
			let minLocation = null;
			for (const curve of this.curves) {
				const location = curve.getNearestLocation(target);
				const distance = location._distance;
				if (distance < minDistance) {
					minDistance = distance;
					minLocation = location;
				}
			}
			return minLocation;
		}
		/**
		* Returns the nearest point on the path item to the specified point.
		*
		* @param point the point for which we search the nearest point
		* @return the point on the path that's the closest to the specified
		* point
		*
		* @example {@paperscript height=200}
		* var star = Path.star({
		*     center: view.center,
		*     points: 10,
		*     radius1: 30,
		*     radius2: 60,
		*     strokeColor: 'black'
		* });
		*
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 3,
		*     fillColor: 'red'
		* });
		*
		* function onMouseMove(event) {
		*     // Get the nearest point from the mouse position
		*     // to the star shaped path:
		*     var nearestPoint = star.getNearestPoint(event.point);
		*
		*     // Move the red circle to the nearest point:
		*     circle.position = nearestPoint;
		* }
		*/
		getNearestPoint(point, y) {
			return this.getNearestLocation(point, y)?.point ?? null;
		}
		/**
		* Interpolates between the two specified path items and uses the result
		* as the geometry for this path item. The number of children and
		* segments in the two paths involved in the operation should be the same.
		* The stroke profiles of the paths are blended too, see
		* {@link Path#strokeProfile}.
		*
		* @param from the path item defining the geometry when `factor`
		*     is `0`
		* @param to the path item defining the geometry when `factor`
		*     is `1`
		* @param factor the interpolation coefficient, typically between
		*     `0` and `1`, but extrapolation is possible too
		*/
		interpolate(from, to, factor) {
			const isPath = !this._children;
			const name = isPath ? "_segments" : "_children";
			const itemsFrom = from[name];
			const itemsTo = to[name];
			const self = this;
			const items = self[name];
			if (!itemsFrom || !itemsTo || itemsFrom.length !== itemsTo.length) throw new Error(`Invalid operands in interpolate() call: ${from}, ${to}`);
			const profile = isPath ? interpolateStrokeProfiles(from, to, factor) : null;
			const current = items.length;
			const { length } = itemsTo;
			if (current < length) for (let i = current; i < length; i++) self[isPath ? "add" : "addChild"](isPath ? new Segment() : new Path(Item.NO_INSERT));
			else if (current > length) self[isPath ? "removeSegments" : "removeChildren"](length, current);
			for (let i = 0; i < length; i++) items[i].interpolate(itemsFrom[i], itemsTo[i], factor);
			if (isPath) {
				this.closed = from.closed;
				this.strokeProfile = profile;
				this._changed(Change.GEOMETRY);
			}
		}
		/**
		* Compares the geometry of two paths to see if they describe the same
		* shape, detecting cases where paths start in different segments or even
		* use different amounts of curves to describe the same shape, as long as
		* their orientation is the same, and their segments and handles really
		* result in the same visual appearance of curves.
		*
		* @param path the path to compare this path's geometry with
		* @return {@true if two paths describe the same shape}
		*/
		compare(path) {
			let ok = false;
			if (path) {
				const paths1 = this._getPaths();
				const paths2 = [...path._getPaths()];
				const length1 = paths1.length;
				const length2 = paths2.length;
				const matched = [];
				let count = 0;
				ok = true;
				const boundsOverlaps = findItemBoundsCollisions(paths1, paths2, GEOMETRIC_EPSILON);
				for (let i1 = length1 - 1; i1 >= 0 && ok; i1--) {
					const path1 = paths1[i1];
					ok = false;
					const pathBoundsOverlaps = boundsOverlaps[i1];
					if (pathBoundsOverlaps) {
						for (let i2 = pathBoundsOverlaps.length - 1; i2 >= 0 && !ok; i2--) if (path1.compare(paths2[pathBoundsOverlaps[i2]])) {
							if (!matched[pathBoundsOverlaps[i2]]) {
								matched[pathBoundsOverlaps[i2]] = true;
								count++;
							}
							ok = true;
						}
					}
				}
				ok = ok && count === length2;
			}
			return ok;
		}
		static _createGraph(path1, path2) {
			const { createGraph } = getFeature("boolean");
			return createGraph(getOperands(path1, path2).map(getRegion));
		}
		/**
		* {@grouptitle Boolean Path Operations}
		*
		* Unites the geometry of the specified path with this path's geometry
		* and returns the result as a new path item. With an array of paths,
		* the result covers the areas inside any of them or this path. Each
		* path keeps its own fill rule.
		*
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above all paths
		*     involved in the operation
		*
		* @param path the path or paths to unite with
		* @param options the boolean operation options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var result = Path.regularPolygon([50, 50], 3, 40)
		*     .unite(Path.circle([50, 50], 25));
		* result.fillColor = 'red';
		*
		* @example {@paperscript}
		* // Uniting many paths at once:
		* var circles = [];
		* for (var i = 0; i < 6; i++) {
		*     circles.push(Path.circle([30 + i * 20, 50], 20));
		* }
		* var result = circles[0].unite(circles.slice(1));
		* result.fillColor = 'red';
		*/
		unite(path, options) {
			return traceBoolean(this, path, "unite", options);
		}
		/**
		* Intersects the geometry of the specified path with this path's
		* geometry and returns the result as a new path item. With an array of
		* paths, the result covers the areas inside all of them and this path.
		* Each path keeps its own fill rule.
		*
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above all paths
		*     involved in the operation
		* @option [options.trace=true] {Boolean} whether the tracing method is
		*     used, treating all paths as areas when determining which parts
		*     of the paths are to be kept in the result, or whether the first
		*     path is only to be split at intersections, keeping the parts of
		*     the curves that intersect with the areas of all other paths.
		*
		* @param path the path or paths to intersect
		*     with
		* @param options the boolean operation options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var result = Path.regularPolygon([50, 50], 3, 40)
		*     .intersect(Path.circle([50, 50], 25));
		* result.fillColor = 'red';
		*/
		intersect(path, options) {
			return traceBoolean(this, path, "intersect", options);
		}
		/**
		* Subtracts the geometry of the specified path from this path's
		* geometry and returns the result as a new path item. With an array of
		* paths, the result covers the areas inside this path and outside all
		* of them. Each path keeps its own fill rule.
		*
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above all paths
		*     involved in the operation
		* @option [options.trace=true] {Boolean} whether the tracing method is
		*     used, treating all paths as areas when determining which parts
		*     of the paths are to be kept in the result, or whether the first
		*     path is only to be split at intersections, removing the parts of
		*     the curves that intersect with the area of any other path.
		*
		* @param path the path or paths to subtract
		* @param options the boolean operation options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var result = Path.regularPolygon([50, 50], 3, 40)
		*     .subtract(Path.circle([50, 50], 25));
		* result.fillColor = 'red';
		*/
		subtract(path, options) {
			return traceBoolean(this, path, "subtract", options);
		}
		/**
		* Excludes the intersection of the geometry of the specified path with
		* this path's geometry and returns the result as a new path item. With
		* an array of paths, the result covers the areas inside an odd number
		* of the paths, this one included. Each path keeps its own fill rule.
		*
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above all paths
		*     involved in the operation
		*
		* @param path the path or paths to exclude the
		*     intersection of
		* @param options the boolean operation options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var result = Path.regularPolygon([50, 50], 3, 40)
		*     .exclude(Path.circle([50, 50], 25));
		* result.fillColor = 'red';
		*/
		exclude(path, options) {
			return traceBoolean(this, path, "exclude", options);
		}
		/**
		* Splits the geometry of this path along the geometry of the specified
		* path and returns the result as a new group item. This is equivalent to
		* calling {@link #subtract(path)} and {@link #intersect(path)} and
		* putting the results into a new group.
		*
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above both paths
		*     involved in the operation
		* @option [options.trace=true] {Boolean} whether the tracing method is
		*     used, treating both paths as areas when determining which parts
		*     of the paths are to be kept in the result, or whether the first
		*     path is only to be split at intersections.
		*
		* @param path the path to divide by
		* @param options the boolean operation options
		* @return the resulting path item
		*/
		divide(path, options) {
			return options && (options.trace === false || options.stroke) ? splitBoolean(this, path, "divide", options) : createResult([this.subtract(path, options), this.intersect(path, options)], true, this, path, options);
		}
		resolveCrossings() {
			const children = this._children;
			const paths = tracePaths([closePaths(this.clone(false))], (inside) => inside);
			const { length } = paths;
			let item;
			if (length > 1 && children) {
				if (paths !== children) this.children = paths;
				item = this;
			} else if (length === 1 && !children) {
				const path = this;
				if (paths[0] !== path) {
					const { entries } = takeStrokeProfile(paths[0]);
					path.segments = paths[0].removeSegments();
					path.strokeProfile = entries;
				}
				item = this;
			}
			if (!item) {
				item = new CompoundPath(Item.NO_INSERT);
				item.addChildren(paths);
				item = item.reduce();
				item.copyAttributes(this);
				this.replaceWith(item);
			}
			return item;
		}
		/**
		* Fixes the orientation of the sub-paths of a compound-path, by
		* reorienting them so that they are of different winding direction than
		* their containing paths, except for disjoint sub-paths, i.e. islands,
		* which are oriented so that they have the same winding direction as the
		* biggest path. Sub-paths that touch or cross each other are replaced by
		* the outlines of the area that they fill.
		*
		* @option [options.fillRule=item.fillRule] {String} the fill rule that
		*     decides the area the sub-paths fill: with `'nonzero'`, sub-paths
		*     that do not add to the area are discarded
		*     {@values 'nonzero', 'evenodd'}
		* @option options.clockwise {Boolean} if provided, the orientation of the
		*     root paths, otherwise the orientation of the largest root child is
		*     used
		*
		* @param [options] the options of the reorientation
		* @return a reference to the item itself, reoriented
		*/
		reorient({ fillRule = this.fillRule, clockwise } = {}) {
			if (this._children?.length) this.children = reorientPaths(this.removeChildren(), fillRule, clockwise);
			else if (clockwise !== void 0) this.clockwise = clockwise;
			return this;
		}
		/**
		* {@grouptitle Offsetting and Outlining}
		*
		* Offsets the path item by the given distance and returns the result
		* as a new path item. Closed paths and compound paths grow by positive
		* distances and shrink by negative ones, open paths are offset along
		* their normals for positive distances, and against them for negative
		* ones. As with the boolean operations, the path item's matrix is
		* applied first.
		*
		* @option [options.join='miter'] {String} the shape of the corners
		*     that the offset adds where the path turns away from it:
		*     {@values 'miter', 'round', 'bevel'}
		* @option [options.miterLimit=10] {Number} the limit of miter corners,
		*     see {@link Style#miterLimit}
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above this path
		*
		* @param distance the distance to offset the path item by
		* @param options the offset options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var path = Path.star([50, 50], 5, 20, 40);
		* path.strokeColor = 'black';
		* var result = path.offset(10, { join: 'round' });
		* result.strokeColor = 'red';
		*/
		offset(distance, options) {
			return offsetPathItem(this, distance, options);
		}
		/**
		* Outlines the stroke of the path item, and returns the area that it
		* covers as a new path item, filled with the stroke's color. As with
		* the boolean operations, the path item's matrix is applied first.
		* Dashed strokes are outlined as their dashes, each with the stroke's
		* caps, as the canvas draws them, see {@link #dash(options)}.
		*
		* Paths with a {@link Path#strokeProfile} are outlined as the area
		* that its pens sweep. Their round joins and caps are the pens
		* themselves, and their other joins and caps connect the points where
		* the pens touch the sides of the stroke. Steps in the profile end
		* the parts of the stroke straight across, as butt caps do.
		*
		* @option [options.width=this.strokeWidth] {Number} the width of the
		*     stroke
		* @option [options.join=this.strokeJoin] {String} the shape of the
		*     stroke's corners: {@values 'miter', 'round', 'bevel'}
		* @option [options.cap=this.strokeCap] {String} the shape of the
		*     stroke's ends: {@values 'round', 'square', 'butt'}
		* @option [options.miterLimit=this.miterLimit] {Number} the limit of
		*     miter corners, see {@link Style#miterLimit}
		* @option [options.dashArray=this.dashArray] {Number[]} the lengths of
		*     the stroke's dashes and gaps
		* @option [options.dashOffset=this.dashOffset] {Number} the offset of
		*     the dashes
		* @option [options.insert=true] {Boolean} whether the resulting item
		*     should be inserted back into the scene graph, above this path
		*
		* @param options the outline options
		* @return the resulting path item
		*
		* @example {@paperscript}
		* var path = Path.arc([20, 70], [50, 20], [80, 70]);
		* path.strokeColor = 'black';
		* path.strokeWidth = 20;
		* path.strokeCap = 'round';
		* var result = path.outline();
		* result.strokeColor = 'red';
		* result.strokeWidth = 1;
		* path.remove();
		*/
		outline(options) {
			return outlinePathItem(this, options);
		}
		/**
		* Cuts the stroke of the path item into its dashes, as the canvas draws
		* them with the {@link Style#dashArray} and {@link Style#dashOffset}
		* of the path item or those of the options, and returns them as a new
		* group of open paths with the path item's style, without its dash
		* pattern. The pattern starts over on each path of a compound path,
		* and the dashes keep the parts of the paths' stroke profiles. As with
		* the boolean operations, the path item's matrix is applied first.
		*
		* @option [options.dashArray=this.dashArray] {Number[]} the lengths of
		*     the dashes and the gaps between them
		* @option [options.dashOffset=this.dashOffset] {Number} the offset
		*     into the pattern at which the dashes start
		* @option [options.insert=true] {Boolean} whether the resulting group
		*     should be inserted back into the scene graph, above this path
		*     item
		*
		* @param options the dash options
		* @return the dashes, as a new group of paths
		*
		* @example {@paperscript}
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35,
		*     strokeColor: 'black',
		*     strokeWidth: 4,
		*     dashArray: [12, 6]
		* });
		* // Turn every other dash red:
		* var dashes = path.dash();
		* dashes.children.forEach(function(dash, i) {
		*     if (i % 2)
		*         dash.strokeColor = 'red';
		* });
		* path.remove();
		*/
		dash(options) {
			const isScaling = this.strokeScaling;
			const path = isScaling ? getLocalCopy(this) : getAppliedCopy(this);
			let result = new Group({
				children: getDashes(path._getPaths(), options?.dashArray ?? this.dashArray, options?.dashOffset ?? this.dashOffset),
				insert: false
			});
			result = placeResult(this, result, options);
			result.dashArray = [];
			if (isScaling) result.transform(this._matrix);
			return result;
		}
		static {
			registerClasses$1({ PathItem: this });
			Object.assign(this.prototype, {
				_selectBounds: false,
				_canScaleStroke: true
			});
		}
	};
	function getPathData(item, precision) {
		const formatter = new Formatter(precision);
		return item._getPaths().map(({ _segments: segments, _closed: closed }) => writeSVGPath(segments.length, closed, (index, coords) => segments[index]._transformCoordinates(null, coords), formatter)).join("");
	}
	function getDashes(paths, dashArray, dashOffset) {
		return paths.flatMap((path) => {
			const dashes = getPathDashes(getPathValues(path), dashArray, dashOffset);
			if (!dashes) return path;
			const profile = path._strokeProfile && takeStrokeProfile(path);
			return dashes.map(({ path: { segments }, from, to }) => {
				const dash = new Path({
					segments,
					insert: false
				});
				if (profile) setStrokeProfileRuns(dash, [{
					part: profile,
					start: from,
					length: to - from
				}]);
				return dash;
			});
		});
	}

//#endregion
//#region src/path/StrokeProfile.ts
	const tMin = CURVETIME_EPSILON;
	const tMax = 1 - tMin;
	/**
	* The stroke profile of a path, see {@link Path#strokeProfile}. Each stop
	* keeps its position as the index of the segment before it plus the fraction
	* of the arc length to the next segment, so that it stays between the same
	* segments when they move. The path updates the indices when it inserts,
	* removes or reverses segments, and the methods that keep its shape,
	* {@link Path#splitAt()} and {@link Path#join()}, move the stops by their
	* offsets.
	*
	* @private
	*/
	var StrokeProfile = class {
		#path;
		_stops;
		constructor(path, stops) {
			this.#path = path;
			this._stops = stops.map((value) => {
				const stop = value instanceof StrokeProfileStop ? value._path && value._path !== path ? value.clone() : value : new StrokeProfileStop(value);
				if (stop._path !== path) stop._attach(path, this);
				return stop;
			});
			this.sort();
		}
		getIndexAt(offset) {
			const path = this.#path;
			const { length } = path;
			offset = path._closed ? length ? (offset % length + length) % length : 0 : clamp(offset, 0, length);
			const loc = path.getLocationAt(offset);
			if (loc) {
				const { time } = loc;
				const curveLength = loc.curve.length;
				return loc.index + (time < tMin || !curveLength ? 0 : time > tMax ? 1 : loc.curveOffset / curveLength);
			}
			return path.curves.length;
		}
		getOffsetAt(index) {
			const { curves } = this.#path;
			const i = Math.floor(index);
			let offset = 0;
			for (let j = 0, l = Math.min(i, curves.length); j < l; j++) offset += curves[j].length;
			return i < curves.length ? offset + (index - i) * curves[i].length : offset;
		}
		sort() {
			this._stops.sort((a, b) => a._index - b._index);
		}
		filter(callback) {
			const path = this.#path;
			const stops = this._stops.filter(callback);
			this.release(stops);
			this._stops = stops;
			if (!stops.length) path._strokeProfile = null;
			path._changed(Change.STROKE);
		}
		release(stops) {
			for (const stop of this._stops) if (!stops.includes(stop)) stop._detach();
		}
		insert(index, amount) {
			const path = this.#path;
			const count = path._segments.length - amount;
			const divided = path._closed ? (index + count - 1) % count : index > 0 && index < count ? index - 1 : -1;
			const start = divided < index ? divided : divided + amount;
			if (count) {
				for (const stop of this._stops) {
					const x = stop._index;
					if (divided >= 0 && x > divided && x < divided + 1) stop._index = getSpanIndex(path, start, amount + 1, x - divided);
					else if (x >= index) stop._index = x + amount;
				}
				this.sort();
			}
		}
		remove(start, end) {
			const path = this.#path;
			const count = path._segments.length;
			const closed = path._closed;
			const amount = end - start;
			const { curves } = path;
			const before = closed ? (start + count - 1) % count : start - 1;
			const index = before < start ? before : before - amount;
			const span = amount + 1;
			function isKept(stop) {
				const x = stop._index;
				return closed ? amount < count : start ? end < count || x <= before : x >= end;
			}
			this.filter(isKept);
			for (const stop of this._stops) {
				const x = stop._index;
				const d = closed ? (x - before + count) % count : x - before;
				if (before >= 0 && d > 0 && d < span) {
					let position = 0;
					let total = 0;
					for (let j = 0; j < span; j++) {
						const { length } = curves[(before + j) % curves.length];
						if (j < Math.floor(d)) position += length;
						else if (j === Math.floor(d)) position += (d - j) * length;
						total += length;
					}
					stop._index = index + (total ? position / total : d / span);
				} else if (x >= end) stop._index = x - amount;
			}
			this.sort();
		}
		reverse() {
			const path = this.#path;
			const count = path._segments.length;
			for (const stop of this._stops) stop._index = path._closed ? (2 * count - 1 - stop._index) % count : count - 1 - stop._index;
			this._stops.reverse();
			this.sort();
		}
	};
	/**
	* Returns the pen of the path's stroke profile at the offset, see
	* {@link Path#getStrokeProfileAt()}.
	*
	* @private
	*/
	function getStrokeProfileAt(path, offset) {
		return new StrokeProfileStop(setPenFallbacks(getPenAt(getStrokeProfileEntries(path), offset, path.length, path._closed, true), penDefaults));
	}
	/**
	* Returns the stops of the profiles of two paths with the same segments,
	* blended by the factor, see {@link PathItem#interpolate()}: at the indices
	* of the stops of both, with the values of both profiles there blended, a
	* step where either has one, and smooth where all stops there are. Paths
	* without a profile count as drawn with the defaults.
	*
	* @private
	*/
	function interpolateStrokeProfiles(from, to, factor) {
		const paths = [from, to];
		const entries = paths.map((path) => getStrokeProfileEntries(path));
		const stops = paths.flatMap((path) => path._strokeProfile?._stops ?? []).sort((a, b) => a._index - b._index);
		const result = [];
		for (let i = 0, l = stops.length; i < l;) {
			const index = stops[i]._index;
			const group = [];
			while (i < l && stops[i]._index === index) group.push(stops[i++]);
			const isStep = paths.some((path) => group.filter((stop) => stop._path === path).length > 1);
			const smooth = group.every((stop) => stop.smooth);
			for (const after of isStep ? [false, true] : [true]) {
				const [values1, values2] = paths.map((path, j) => {
					const offset = path._strokeProfile?.getOffsetAt(index) ?? 0;
					return getPenAt(entries[j], offset, path.length, path._closed, after);
				});
				const stop = {
					index,
					smooth
				};
				for (const key of penKeys) {
					const value = penDefaults[key];
					const value1 = values1[key];
					const value2 = values2[key];
					stop[key] = value1 == null && value2 == null ? null : (1 - factor) * (value1 ?? value) + factor * (value2 ?? value);
				}
				result.push(stop);
			}
		}
		return result;
	}
	/**
	* Takes the stroke profile off the path, as entries by offset, for the
	* methods that move it by offsets, see {@link setStrokeProfileRuns()}.
	*
	* @private
	*/
	function takeStrokeProfile(path) {
		const part = getStrokeProfilePart(path);
		if (path._strokeProfile) path.strokeProfile = null;
		return part;
	}
	/**
	* Returns the stroke profile of the path as entries by offset, for the
	* methods that build other paths from parts of it, see
	* {@link setStrokeProfileRuns()}.
	*
	* @private
	*/
	function getStrokeProfilePart(path) {
		return {
			entries: getStrokeProfileEntries(path),
			length: path.length,
			closed: path._closed
		};
	}
	/**
	* Sets the stroke profile of the path from runs of the profiles of paths,
	* which follow each other all along the path, as it follows these paths.
	* Where a run meets another one that doesn't continue it, or ends within
	* its profile, it keeps its values there as a stop.
	*
	* @private
	*/
	function setStrokeProfileRuns(path, runs) {
		const closed = path._closed;
		const fallbacks = getPenFallbacks(runs);
		const isContinued = (run1, run2) => {
			const { part, reversed } = run1;
			const gap = reversed ? run2.start + run2.length - run1.start : run1.start + run1.length - run2.start;
			const epsilon = part ? GEOMETRIC_EPSILON * part.length : 0;
			return part && run2.part === part && !run2.reversed === !reversed && (Math.abs(gap) < epsilon || part.closed && Math.abs(gap - part.length) < epsilon);
		};
		const joined = [];
		for (const run of runs) {
			const last = joined.at(-1);
			if (last && isContinued(last, run)) {
				last.length += run.length;
				if (run.reversed) last.start = run.start;
			} else joined.push({ ...run });
		}
		const count = joined.length;
		const isCyclic = closed && count > 0 && !!isContinued(joined[count - 1], joined[0]);
		const entries = [];
		let offset = 0;
		for (let i = 0; i < count; i++) {
			const { part, start, length, reversed } = joined[i];
			const end = start + length;
			const before = closed || i > 0 ? !(isCyclic && i === 0) : null;
			const after = closed || i < count - 1 ? !(isCyclic && i === count - 1) : null;
			const list = part ? getProfileEntries(part.entries, start, end, part.length, part.closed, (reversed ? after : before) ?? (part.closed || start > 0), (reversed ? before : after) ?? (part.closed || end < part.length), fallbacks) : [];
			if (reversed) list.reverse();
			for (const entry of list) {
				entry.offset = offset + (reversed ? length - entry.offset : entry.offset);
				entries.push(entry);
			}
			offset += length;
		}
		if (isCyclic && count > 1) while (entries.length && entries.at(-1).offset >= offset) entries.pop();
		const factor = offset ? path.length / offset : 1;
		for (const entry of entries) entry.offset *= factor;
		if (closed && !isCyclic && entries.length) entries.unshift({
			...entries.pop(),
			offset: 0
		});
		path.strokeProfile = runs.some((run) => run.part?.entries.length) ? entries : null;
	}
	function getStrokeProfileEntries(path) {
		return (path._strokeProfile?._stops ?? []).map((stop) => ({
			offset: stop.offset,
			width: stop.width,
			aspect: stop.aspect,
			angle: stop.angle,
			smooth: stop.smooth
		}));
	}
	function getSpanIndex(path, start, count, fraction) {
		const { curves } = path;
		const lengths = [];
		let total = 0;
		for (let i = 0; i < count; i++) {
			const { length } = curves[(start + i) % curves.length];
			lengths.push(length);
			total += length;
		}
		let rest = fraction * total;
		let i = 0;
		while (i < count - 1 && rest >= lengths[i]) rest -= lengths[i++];
		const index = start + i + (lengths[i] ? Math.min(rest / lengths[i], 1) : 0);
		return path._closed ? index % curves.length : index;
	}

//#endregion
//#region src/path/Path.ts
/**
	* The path item represents a path in a Paper.js project. Paths are created
	* with `new Path()` or {@link PathItem.create(segments)}, and shapes with
	* factories such as {@link Path.circle(center, radius)}. Unless their
	* {@link Item#applyMatrix} is turned off, paths apply transformations to
	* their segments right away, so their {@link Item#matrix} stays the identity.
	*/
	var Path = class Path extends PathItem {
		constructor(...args) {
			const [arg] = args;
			const isSegment = !!arg && arg.size === void 0 && (arg.x !== void 0 || arg.point !== void 0);
			const isSegmentObject = isSegment && args.length === 1 && isPlainObject(arg);
			const { x, y, point, handleIn, handleOut, ...props } = isSegmentObject ? arg : {};
			const segments = Array.isArray(arg) ? typeof arg[0] !== "number" ? arg : args : isSegmentObject ? [point !== void 0 ? {
				point,
				handleIn,
				handleOut
			} : {
				x,
				y
			}] : isSegment ? args : null;
			super(segments ? {
				...props,
				segments
			} : typeof arg === "string" ? { pathData: arg } : arg);
		}
		static line(...args) {
			return createLinePath(...args);
		}
		static circle(...args) {
			return createCirclePath(...args);
		}
		static rectangle(arg0, arg1) {
			return createRectanglePath(arg0, arg1);
		}
		static ellipse(rectangle) {
			return createEllipsePath(rectangle);
		}
		static arc(...args) {
			return createArcPath(...args);
		}
		static regularPolygon(...args) {
			return createRegularPolygonPath(...args);
		}
		static star(...args) {
			return createStarPath(...args);
		}
		_initializeContent(project) {
			super._initializeContent(project);
			this._closed = false;
			this._segments = [];
			this._version = 0;
			this._curves = void 0;
			this._segmentSelection = 0;
			this._strokeProfile = null;
		}
		_equals(item) {
			return this._closed === item._closed && equals(this._segments, item._segments) && equals(this.strokeProfile, item.strokeProfile);
		}
		copyContent(source) {
			const profile = source.strokeProfile;
			this.segments = source._segments;
			this._closed = source._closed;
			if (profile || this._strokeProfile) this.strokeProfile = profile?.map((stop) => ({
				index: stop._index,
				width: stop.width,
				aspect: stop.aspect,
				angle: stop.angle,
				smooth: stop.smooth
			})) ?? null;
		}
		_changed(flags) {
			super._changed(flags);
			if (flags & ChangeFlag.GEOMETRY) {
				this._length = this._area = void 0;
				if (flags & ChangeFlag.SEGMENTS) this._version++;
				else if (this._curves) for (let i = 0, l = this._curves.length; i < l; i++) this._curves[i]._changed();
			}
			if (flags & (ChangeFlag.GEOMETRY | ChangeFlag.STROKE)) this._strokeOutline = void 0;
		}
		_getPaths() {
			return [this];
		}
		_hasStrokeProfile() {
			return !!this._strokeProfile && this.hasStroke();
		}
		get style() {
			const parent = this._parent;
			return (parent instanceof CompoundPath ? parent : this)._style;
		}
		set style(style) {
			super.style = style;
		}
		/**
		* The segments contained within the path. Segments that define a
		* {@link Segment#name} can also be accessed by name.
		*
		* @example {@paperscript}
		* // Accessing segments by name:
		* var path = new Path([20, 80], [50, 20], [80, 80]);
		* path.strokeColor = 'black';
		*
		* // Set the name of the top segment:
		* path.segments[1].name = 'top';
		*
		* // The segment can be accessed by name:
		* path.segments['top'].point.y += 20;
		*/
		get segments() {
			return this._segments;
		}
		set segments(segments) {
			const { fullySelected } = this;
			let length = segments?.length;
			const named = this._namedSegments;
			const profile = this._strokeProfile;
			let pathLength = profile && this.length;
			const fractions = profile?._stops.map((stop) => pathLength ? stop.offset / pathLength : 0);
			this._strokeProfile = null;
			if (named) {
				for (const name in named) delete this._segments[name];
				this._namedSegments = null;
			}
			this._segments.length = 0;
			this._segmentSelection = 0;
			this._curves = void 0;
			if (length) {
				const last = segments[length - 1];
				if (typeof last === "boolean") {
					this.closed = last;
					length--;
				}
				this._add(readSegments(segments, 0, length));
			}
			if (fullySelected) this.fullySelected = true;
			if (profile && fractions) {
				this._strokeProfile = profile;
				pathLength = this.length;
				const stops = profile._stops;
				for (let i = 0, l = stops.length; i < l; i++) stops[i]._index = profile.getIndexAt(fractions[i] * pathLength);
				profile.sort();
			}
		}
		/**
		* The first Segment contained within the path.
		*/
		get firstSegment() {
			return this._segments[0];
		}
		/**
		* The last Segment contained within the path.
		*/
		get lastSegment() {
			return this._segments[this._segments.length - 1];
		}
		/**
		* The curves contained within the path.
		*/
		get curves() {
			let curves = this._curves;
			const segments = this._segments;
			if (!curves) {
				const length = this._countCurves();
				curves = this._curves = new Array(length);
				for (let i = 0; i < length; i++) curves[i] = new Curve(this, segments[i], segments[i + 1] ?? segments[0]);
			}
			return curves;
		}
		/**
		* The first Curve contained within the path.
		*/
		get firstCurve() {
			return this.curves[0];
		}
		/**
		* The last Curve contained within the path.
		*/
		get lastCurve() {
			const { curves } = this;
			return curves[curves.length - 1];
		}
		/**
		* Specifies whether the path is closed. If it is closed, Paper.js connects
		* the first and last segments.
		*
		* @example {@paperscript}
		* var myPath = new Path();
		* myPath.strokeColor = 'black';
		* myPath.add(new Point(50, 75));
		* myPath.add(new Point(100, 25));
		* myPath.add(new Point(150, 75));
		*
		* // Close the path:
		* myPath.closed = true;
		*/
		get closed() {
			return this._closed;
		}
		set closed(closed) {
			const isClosed = !!closed;
			if (this._closed !== isClosed) {
				if (!isClosed && this._strokeProfile) {
					const last = this._segments.length - 1;
					this._strokeProfile.filter((stop) => stop._index <= last);
				}
				this._closed = isClosed;
				if (this._curves) {
					const length = this._curves.length = this._countCurves();
					if (isClosed) this._curves[length - 1] = new Curve(this, this._segments[length - 1], this._segments[0]);
				}
				this._changed(Change.SEGMENTS);
			}
		}
		isEmpty() {
			return !this._segments.length;
		}
		_transformContent(matrix, options) {
			const segments = this._segments;
			const coords = new Array(6);
			for (let i = 0, l = segments.length; i < l; i++) segments[i]._transformCoordinates(matrix, coords, true);
			if (options?.strokes) this._scaleStroke(matrix);
			return true;
		}
		/**
		* Private method that adds segments to the segment list. It assumes that
		* the passed object is an array of segments already and does not perform
		* any checks. If a curves list was requested, it will be kept in sync with
		* the segments list automatically.
		*/
		_add(segs, index) {
			let i;
			let l;
			const segments = this._segments;
			const curves = this._curves;
			const amount = segs.length;
			const append = index == null;
			index ??= segments.length;
			for (i = 0; i < amount; i++) {
				let segment = segs[i];
				if (segment._path) segment = segs[i] = segment.clone();
				segment._path = this;
				segment._index = index + i;
				if (segment._name) segment.name = segment._name;
				if (segment._selection) this._updateSelection(segment, 0, segment._selection);
			}
			if (append) push(segments, segs);
			else {
				segments.splice(index, 0, ...segs);
				for (i = index + amount, l = segments.length; i < l; i++) segments[i]._index = i;
			}
			if (curves) {
				const total = this._countCurves();
				const start = index > 0 && index + amount - 1 === total ? index - 1 : index;
				let insert = start;
				const end = Math.min(start + amount, total);
				if (segs._curves) {
					curves.splice(start, 0, ...segs._curves);
					insert += segs._curves.length;
				}
				for (i = insert; i < end; i++) curves.splice(i, 0, new Curve(this, null, null));
				this._adjustCurves(start, end);
			}
			this._strokeProfile?.insert(index, amount);
			this._changed(Change.SEGMENTS);
			return segs;
		}
		/**
		* Adjusts segments of curves before and after inserted / removed segments.
		*/
		_adjustCurves(start, end) {
			const segments = this._segments;
			const curves = this._curves;
			let curve;
			for (let i = start; i < end; i++) {
				curve = curves[i];
				curve._path = this;
				curve._segment1 = segments[i];
				curve._segment2 = segments[i + 1] ?? segments[0];
				curve._changed();
			}
			if (curve = curves[this._closed && !start ? segments.length - 1 : start - 1]) {
				curve._segment2 = segments[start] ?? segments[0];
				curve._changed();
			}
			if (curve = curves[end]) {
				curve._segment1 = segments[end];
				curve._changed();
			}
		}
		/**
		* Returns the amount of curves this path item is supposed to have, based
		* on its amount of #segments and #closed state.
		*/
		_countCurves() {
			const { length } = this._segments;
			return !this._closed && length > 0 ? length - 1 : length;
		}
		add(...segments) {
			return segments.length > 1 ? this._add(readSegments(segments)) : this._add([Segment.from(segments[0])])[0];
		}
		insert(index, ...segments) {
			return segments.length > 1 ? this._add(readSegments(segments), index) : this._add([Segment.from(segments[0])], index)[0];
		}
		addSegment(segment) {
			return this._add([Segment.from(segment)])[0];
		}
		insertSegment(index, segment) {
			return this._add([Segment.from(segment)], index)[0];
		}
		/**
		* Adds an array of segments (or types that can be converted to segments)
		* to the end of the {@link #segments} array.
		*
		* @param segments the segments to be added
		* @return an array of the added segments. These segments are
		* not necessarily the same objects, e.g. if the segment to be added already
		* belongs to another path
		*
		* @example {@paperscript}
		* // Adding an array of Point objects:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		* var points = [new Point(30, 50), new Point(170, 50)];
		* path.addSegments(points);
		*
		* @example {@paperscript}
		* // Adding an array of [x, y] arrays:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		* var array = [[30, 75], [100, 20], [170, 75]];
		* path.addSegments(array);
		*
		* @example {@paperscript}
		* // Adding segments from one path to another:
		*
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		* path.addSegments([[30, 75], [100, 20], [170, 75]]);
		*
		* var path2 = new Path();
		* path2.strokeColor = 'red';
		*
		* // Add the second and third segments of path to path2:
		* path2.add(path.segments[1], path.segments[2]);
		*
		* // Move path2 30pt to the right:
		* path2.position.x += 30;
		*/
		addSegments(segments) {
			return this._add(readSegments(segments));
		}
		/**
		* Inserts an array of segments at a given index in the path's
		* {@link #segments} array.
		*
		* @param index the index at which to insert the segments
		* @param segments the segments to be inserted
		* @return an array of the added segments. These segments are
		* not necessarily the same objects, e.g. if the segment to be added already
		* belongs to another path
		*/
		insertSegments(index, segments) {
			return this._add(readSegments(segments), index);
		}
		/**
		* Removes the segment at the specified index of the path's
		* {@link #segments} array.
		*
		* @param index the index of the segment to be removed
		* @return the removed segment
		*
		* @example {@paperscript}
		* // Removing a segment from a path:
		*
		* // Create a circle shaped path at { x: 80, y: 50 }
		* // with a radius of 35:
		* var path = Path.circle({
		*     center: new Point(80, 50),
		*     radius: 35,
		*     strokeColor: 'black'
		* });
		*
		* // Remove its second segment:
		* path.removeSegment(1);
		*
		* // Select the path, so we can see its segments:
		* path.selected = true;
		*/
		removeSegment(index) {
			return this.removeSegments(index, index + 1)[0] ?? null;
		}
		removeSegments(from, to, _includeCurves) {
			let i;
			let l;
			const start = from || 0;
			const end = to !== void 0 ? to : this._segments.length;
			if (start > end && this._closed) return this.removeSegments(start).concat(this.removeSegments(0, end));
			const segments = this._segments;
			const count = segments.length;
			if (this._strokeProfile && start < Math.min(end, count)) this._strokeProfile.remove(start, Math.min(end, count));
			let curves = this._curves;
			const removed = segments.splice(start, end - start);
			const amount = removed.length;
			if (!amount) return removed;
			for (i = 0; i < amount; i++) {
				const segment = removed[i];
				if (segment._selection) this._updateSelection(segment, segment._selection, 0);
				if (segment._name) removeNamed(segments, this._namedSegments, segment._name, segment);
				segment._index = segment._path = null;
			}
			for (i = start, l = segments.length; i < l; i++) segments[i]._index = i;
			if (curves) {
				const index = start > 0 && end === count + (this._closed ? 1 : 0) ? start - 1 : start;
				curves = curves.splice(index, amount);
				for (i = curves.length - 1; i >= 0; i--) curves[i]._path = null;
				if (_includeCurves) removed._curves = curves.slice(1);
				this._adjustCurves(index, index);
			}
			this._changed(Change.SEGMENTS);
			return removed;
		}
		/**
		* Removes all segments of the path, as {@link #removeSegments()} does.
		*
		* @return the removed segments
		*/
		clear() {
			return this.removeSegments();
		}
		/**
		* Checks if any of the curves in the path have curve handles set. Handles
		* of which both coordinates are 0 within a tolerance of 1e-12 count as not
		* set, see {@link Point#isZero()}.
		*
		* @return {@true if the path has curve handles set}
		* @see Segment#hasHandles()
		* @see Curve#hasHandles()
		*/
		hasHandles() {
			const segments = this._segments;
			for (let i = 0, l = segments.length; i < l; i++) if (segments[i].hasHandles()) return true;
			return false;
		}
		/**
		* Clears the path's handles by setting their coordinates to zero,
		* turning the path into a polygon (or a polyline if it isn't closed).
		*/
		clearHandles() {
			const segments = this._segments;
			for (let i = 0, l = segments.length; i < l; i++) segments[i].clearHandles();
		}
		/**
		* The approximate length of the path.
		*/
		get length() {
			if (this._length == null) {
				const { curves } = this;
				let length = 0;
				for (let i = 0, l = curves.length; i < l; i++) length += curves[i].length;
				this._length = length;
			}
			return this._length;
		}
		/**
		* The area that the path's geometry is covering. Self-intersecting paths
		* can contain sub-areas that cancel each other out.
		*/
		get area() {
			let area = this._area;
			if (area == null) {
				const segments = this._segments;
				const closed = this._closed;
				area = 0;
				for (let i = 0, l = segments.length; i < l; i++) {
					const last = i + 1 === l;
					area += getCurveArea(getCurveValues(segments[i], segments[last ? 0 : i + 1], null, last && !closed));
				}
				this._area = area;
			}
			return area;
		}
		/**
		* Specifies whether the path and all its segments are selected. Cannot be
		* `true` on an empty path.
		*
		* @example {@paperscript}
		* // A path is fully selected, if all of its segments are selected:
		* var path = Path.circle({
		*     center: [80, 50],
		*     radius: 35
		* });
		* path.fullySelected = true;
		*
		* var path2 = Path.circle({
		*     center: [180, 50],
		*     radius: 35
		* });
		*
		* // Deselect the second segment of the second path:
		* path2.segments[1].selected = false;
		*
		* // If the path is fully selected (which it is),
		* // set its fill color to red:
		* if (path.fullySelected) {
		*     path.fillColor = 'red';
		* }
		*
		* // If the second path is fully selected (which it isn't, since we just
		* // deselected its second segment),
		* // set its fill color to red:
		* if (path2.fullySelected) {
		*     path2.fillColor = 'red';
		* }
		*/
		get fullySelected() {
			const { length } = this._segments;
			return this.selected && length > 0 && this._segmentSelection === length * SegmentSelection.ALL;
		}
		set fullySelected(selected) {
			if (selected) this._selectSegments(true);
			this.selected = selected;
		}
		get selection() {
			return super.selection;
		}
		set selection(selection) {
			if (!(selection & ItemSelection.ITEM)) this._selectSegments(false);
			super.selection = selection;
		}
		_selectSegments(selected) {
			const segments = this._segments;
			const { length } = segments;
			const selection = selected ? SegmentSelection.ALL : 0;
			this._segmentSelection = selection * length;
			for (let i = 0; i < length; i++) segments[i]._selection = selection;
		}
		_updateSelection(segment, oldSelection, newSelection) {
			segment._selection = newSelection;
			if ((this._segmentSelection += newSelection - oldSelection) > 0) this.selected = true;
		}
		/**
		* Divides the path on the curve at the given offset or location into two
		* curves, by inserting a new segment at the given location.
		*
		* @param location the offset or location on the
		*     path at which to divide the existing curve by inserting a new segment
		* @return the newly inserted segment if the location is valid,
		*     `null` otherwise
		* @see Curve#divideAt(location)
		*/
		divideAt(location) {
			const loc = this.getLocationAt(location);
			let curve;
			return loc && (curve = loc.curve.divideAt(loc.curveOffset)) ? curve._segment1 : null;
		}
		/**
		* Splits the path at the given offset or location. After splitting, the
		* path will be open. If the path was open already, splitting will result in
		* two paths.
		*
		* @param location the offset or location at which to
		*     split the path
		* @return the newly created path after splitting, if any
		*
		* @example {@paperscript}
		* var path = Path.circle({
		*     center: view.center,
		*     radius: 40,
		*     strokeColor: 'black'
		* });
		*
		* var pointOnCircle = view.center + {
		*     length: 40,
		*     angle: 30
		* };
		*
		* var location = path.getNearestLocation(pointOnCircle);
		*
		* path.splitAt(location);
		* path.lastSegment.selected = true;
		*
		* @example {@paperscript} // Splitting an open path
		* // Draw a V shaped path:
		* var path = new Path([20, 20], [50, 80], [80, 20]);
		* path.strokeColor = 'black';
		*
		* // Split the path half-way:
		* var path2 = path.splitAt(path.length / 2);
		*
		* // Give the resulting path a red stroke-color
		* // and move it 20px to the right:
		* path2.strokeColor = 'red';
		* path2.position.x += 20;
		*
		* @example {@paperscript} // Splitting a closed path
		* var path = Path.rectangle({
		*     from: [20, 20],
		*     to: [80, 80],
		*     strokeColor: 'black'
		* });
		*
		* // Split the path half-way:
		* path.splitAt(path.length / 2);
		*
		* // Move the first segment, to show where the path
		* // was split:
		* path.firstSegment.point.x += 20;
		*
		* // Select the first segment:
		* path.firstSegment.selected = true;
		*/
		splitAt(location) {
			const loc = this.getLocationAt(location);
			if (!loc) return null;
			let index = loc.index;
			let { time } = loc;
			const tMin = CURVETIME_EPSILON;
			const tMax = 1 - tMin;
			if (time > tMax) {
				index++;
				time = 0;
			}
			const { curves } = this;
			if (index < curves.length) {
				const cut = loc.offset;
				const profile = this._strokeProfile && takeStrokeProfile(this);
				if (time >= tMin) curves[index++].divideAtTime(time);
				const segs = this.removeSegments(index, this._segments.length, true);
				let path;
				if (this._closed) {
					this.closed = false;
					path = this;
				} else {
					path = new Path(Item.NO_INSERT);
					path.insertAbove(this);
					path.copyAttributes(this);
				}
				path._add(segs, 0);
				this.addSegment(segs[0]);
				if (profile) {
					const { length } = profile;
					if (path === this) setStrokeProfileRuns(this, [{
						part: profile,
						start: cut,
						length
					}]);
					else {
						setStrokeProfileRuns(this, [{
							part: profile,
							start: 0,
							length: cut
						}]);
						setStrokeProfileRuns(path, [{
							part: profile,
							start: cut,
							length: length - cut
						}]);
					}
				}
				return path;
			}
			return null;
		}
		/**
		* Joins the path with the other specified path, which will be removed in
		* the process. They can be joined if the first or last segments of either
		* path lie in the same location. Locations are optionally compared with a
		* provided `tolerance` value.
		*
		* If `null` or `this` is passed as the other path, the path will be joined
		* with itself if the first and last segment are in the same location.
		*
		* @param path the path to join this path with; `null` or `this` to
		*     join the path with itself
		* @param [tolerance=0] the tolerance with which to decide if two
		*     segments are to be considered the same location when joining
		*
		* @example {@paperscript}
		* // Joining two paths:
		* var path = new Path({
		*     segments: [[30, 25], [30, 75]],
		*     strokeColor: 'black'
		* });
		*
		* var path2 = new Path({
		*     segments: [[200, 25], [200, 75]],
		*     strokeColor: 'black'
		* });
		*
		* // Join the paths:
		* path.join(path2);
		*
		* @example {@paperscript}
		* // Joining two paths that share a point at the start or end of their
		* // segments array:
		* var path = new Path({
		*     segments: [[30, 25], [30, 75]],
		*     strokeColor: 'black'
		* });
		*
		* var path2 = new Path({
		*     segments: [[30, 25], [80, 25]],
		*     strokeColor: 'black'
		* });
		*
		* // Join the paths:
		* path.join(path2);
		*
		* // After joining, path with have 3 segments, since it
		* // shared its first segment point with the first
		* // segment point of path2.
		*
		* // Select the path to show that they have joined:
		* path.selected = true;
		*
		* @example {@paperscript}
		* // Joining two paths that connect at two points:
		* var path = new Path({
		*     segments: [[30, 25], [80, 25], [80, 75]],
		*     strokeColor: 'black'
		* });
		*
		* var path2 = new Path({
		*     segments: [[30, 25], [30, 75], [80, 75]],
		*     strokeColor: 'black'
		* });
		*
		* // Join the paths:
		* path.join(path2);
		*
		* // Because the paths were joined at two points, the path is closed
		* // and has 4 segments.
		*
		* // Select the path to show that they have joined:
		* path.selected = true;
		*/
		join(path, tolerance) {
			const epsilon = tolerance || 0;
			let parts = null;
			if (path && path !== this) {
				const segments = path._segments;
				const last1 = this.lastSegment;
				let last2 = path.lastSegment;
				if (!last2) return this;
				if (this._strokeProfile || path._strokeProfile) parts = [takeStrokeProfile(this)];
				if (last1?._point.isClose(last2._point, epsilon)) path.reverse();
				const first2 = path.firstSegment;
				if (last1?._point.isClose(first2._point, epsilon)) {
					if (parts) parts.push(takeStrokeProfile(path));
					last1.handleOut = first2._handleOut;
					this._add(segments.slice(1));
				} else {
					const first1 = this.firstSegment;
					if (first1?._point.isClose(first2._point, epsilon)) path.reverse();
					last2 = path.lastSegment;
					if (parts) parts.push(takeStrokeProfile(path));
					if (first1?._point.isClose(last2._point, epsilon)) {
						if (parts) parts.reverse();
						first1.handleIn = last2._handleIn;
						this._add(segments.slice(0, segments.length - 1), 0);
					} else this._add(segments.slice());
				}
				if (path._closed) this._add([segments[0]]);
				path.remove();
			}
			const first = this.firstSegment;
			const last = this.lastSegment;
			if (first !== last && first._point.isClose(last._point, epsilon)) {
				if (!parts && this._strokeProfile) parts = [takeStrokeProfile(this)];
				first.handleIn = last._handleIn;
				last.remove();
				this.closed = true;
			}
			if (parts) {
				const runs = parts.map((part) => ({
					part,
					start: 0,
					length: part.length
				}));
				if (runs.length > 1) {
					const gap = this.length - runs[0].length - runs[1].length;
					runs.splice(1, 0, {
						part: null,
						start: 0,
						length: Math.max(gap, 0)
					});
				}
				setStrokeProfileRuns(this, runs);
			}
			return this;
		}
		/**
		* Reduces the path by removing straight curves that have a length of 0.
		* With `options.simplify`, it also removes straight curves that are almost
		* 0 in length, and unnecessary segments between two collinear straight
		* curves.
		*
		* @option [options.simplify=false] {Boolean} also remove almost zero-length
		*     curves and segments between collinear straight curves
		*
		* @param options the reduce options
		* @return the reduced path
		*/
		reduce(options) {
			const { curves } = this;
			const simplify = options?.simplify;
			const tolerance = simplify ? GEOMETRIC_EPSILON : 0;
			for (let i = curves.length - 1; i >= 0; i--) {
				const curve = curves[i];
				if (!curve.hasHandles() && (!curve.hasLength(tolerance) || simplify && curve.isCollinear(curve.next))) curve.remove();
			}
			return this;
		}
		reverse() {
			this._segments.reverse();
			for (let i = 0, l = this._segments.length; i < l; i++) {
				const segment = this._segments[i];
				const handleIn = segment._handleIn;
				segment._handleIn = segment._handleOut;
				segment._handleOut = handleIn;
				segment._index = i;
			}
			this._curves = void 0;
			this._strokeProfile?.reverse();
			this._changed(Change.GEOMETRY);
			return this;
		}
		flatten(flatness) {
			const { parts } = new PathFlattener(this, flatness, 256, true);
			const { length } = parts;
			const segments = [];
			for (let i = 0; i < length; i++) segments.push(new Segment(parts[i].curve.slice(0, 2)));
			if (!this._closed && length > 0) segments.push(new Segment(parts[length - 1].curve.slice(6)));
			this.segments = segments;
			return this;
		}
		simplify(options) {
			return simplifyPath(this, options);
		}
		smooth(options) {
			smoothPath(this, options);
			return this;
		}
		/**
		* Attempts to create a new shape item with same geometry as this path item,
		* and inherits all settings from it, similar to {@link Item#clone()}.
		*
		* @param [insert=true] specifies whether the new shape should be
		* inserted into the scene graph. When set to `true`, it is inserted above
		* the path item
		* @return the newly created shape item with the same geometry as
		* this path item if it can be matched, `null` otherwise
		* @see Shape#toPath(insert)
		*/
		toShape(insert) {
			return createShape(this, insert);
		}
		toPath(insert) {
			return this.clone(insert);
		}
		compare(path) {
			return !path || path instanceof CompoundPath ? super.compare(path) : compareCurves(this.curves.map((curve) => curve.values), path.curves.map((curve) => curve.values));
		}
		_hitTestSelf(point, options, viewMatrix, strokeMatrix) {
			return hitTestPath(this, point, options, viewMatrix, strokeMatrix);
		}
		/**
		* {@grouptitle Positions on Paths and Curves}
		*
		* Returns the curve location of the specified point if it lies on the
		* path, `null` otherwise.
		*
		* @param point the point on the path
		* @return the curve location of the specified point
		*/
		getLocationOf(point, y) {
			const target = Point.from(point, y);
			const { curves } = this;
			for (let i = 0, l = curves.length; i < l; i++) {
				const loc = curves[i].getLocationOf(target);
				if (loc) return loc;
			}
			return null;
		}
		/**
		* Returns the length of the path from its beginning up to the
		* specified point if it lies on the path, `null` otherwise.
		*
		* @param point the point on the path
		* @return the length of the path up to the specified point
		*/
		getOffsetOf(point, y) {
			return this.getLocationOf(point, y)?.offset ?? null;
		}
		/**
		* Returns the curve location of the specified offset on the path, or
		* `null` if the offset exceeds the length of the path.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the curve location at the specified offset
		*/
		getLocationAt(offset) {
			if (typeof offset === "number") {
				const { curves } = this;
				let length = 0;
				for (let i = 0, l = curves.length; i < l; i++) {
					const start = length;
					const curve = curves[i];
					length += curve.length;
					if (length > offset) return curve.getLocationAt(offset - start);
				}
				if (curves.length > 0 && offset <= this.length) return new CurveLocation(curves[curves.length - 1], 1);
			} else if (offset instanceof CurveLocation && offset.path === this) return offset;
			return null;
		}
		/**
		* Calculates path offsets where the path is tangential to the provided
		* tangent. Note that tangents at the start or end are included. Tangents at
		* segment points are returned even if only one of their handles is
		* collinear with the provided tangent.
		*
		* @param tangent the tangent to which the path must be tangential
		* @return path offsets where the path is tangential to the
		* provided tangent
		*/
		getOffsetsWithTangent(tangent, y) {
			const vector = Point.from(tangent, y);
			if (vector.isZero()) return [];
			const offsets = [];
			let curveStart = 0;
			const { curves } = this;
			for (let i = 0, l = curves.length; i < l; i++) {
				const curve = curves[i];
				const curveTimes = curve.getTimesWithTangent(vector);
				for (let j = 0, m = curveTimes.length; j < m; j++) {
					const offset = curveStart + curve.getOffsetAtTime(curveTimes[j]);
					if (offsets.indexOf(offset) < 0) offsets.push(offset);
				}
				curveStart += curve.length;
			}
			return offsets;
		}
		_draw(ctx, param, viewMatrix, strokeMatrix) {
			drawPath(this, ctx, param, viewMatrix, strokeMatrix);
		}
		_drawGeometry(ctx, matrix) {
			drawPathGeometry(this, ctx, matrix);
		}
		_drawSelected(ctx, matrix) {
			drawPathSelection(this, ctx, matrix);
		}
		moveTo(point, y) {
			const segments = this._segments;
			if (segments.length === 1) this.removeSegment(0);
			if (!segments.length) this._add([new Segment(Point.from(point, y))]);
			return this;
		}
		moveBy() {
			throw new Error("moveBy() is unsupported on Path items.");
		}
		lineTo(point, y) {
			this._add([new Segment(Point.from(point, y))]);
			return this;
		}
		cubicCurveTo(...args) {
			const [handle1, handle2, end] = getCommandPoints(args, 3);
			const current = getCurrentSegment(this);
			current.handleOut = handle1.subtract(current._point);
			this._add([new Segment(end, handle2.subtract(end))]);
			return this;
		}
		quadraticCurveTo(...args) {
			const [control, end] = getCommandPoints(args, 2);
			const current = getCurrentSegment(this)._point;
			this.cubicCurveTo(control.add(current.subtract(control).multiply(1 / 3)), control.add(end.subtract(control).multiply(1 / 3)), end);
			return this;
		}
		curveTo(through, to, time = .5) {
			const end = Point.from(to);
			const t = time;
			const t1 = 1 - t;
			const current = getCurrentSegment(this)._point;
			const handle = Point.from(through).subtract(current.multiply(t1 * t1)).subtract(end.multiply(t * t)).divide(2 * t * t1);
			if (handle.isNaN()) throw new Error(`Cannot put a curve through points with parameter = ${t}`);
			this.quadraticCurveTo(handle, end);
			return this;
		}
		arcTo(to, arg, rotation, clockwise, large) {
			const from = getCurrentSegment(this)._point;
			const end = Point.from(to);
			const direction = arg !== void 0 ? arg : true;
			if (typeof direction === "boolean") {
				const middle = from.add(end).divide(2);
				const through = middle.add(middle.subtract(from).rotate(direction ? -90 : 90));
				addArc(this, createArcThrough(from, through, end));
			} else if (rotation === void 0) addArc(this, createArcThrough(from, end, Point.from(direction)));
			else {
				const radius = Size.from(direction);
				addArc(this, createEllipticArc(from, end, radius, rotation, !!clockwise, !!large));
			}
			return this;
		}
		arcAround(center, angle) {
			const from = getCurrentSegment(this)._point;
			addArc(this, createArcAround(from, Point.from(center), angle));
			return this;
		}
		arcTowards(point, y) {
			const current = getCurrentSegment(this);
			const { previous } = current;
			const tangent = previous ? getCurveTangent(getCurveValues(previous, current), 1) : new Point();
			addArc(this, createArcTowards(current._point, tangent, Point.from(point, y)));
			return this;
		}
		lineBy(point, y) {
			const current = getCurrentSegment(this)._point;
			this.lineTo(current.add(Point.from(point, y)));
			return this;
		}
		curveBy(through, to, time) {
			const current = getCurrentSegment(this)._point;
			this.curveTo(current.add(through), current.add(to), time);
			return this;
		}
		cubicCurveBy(...args) {
			const current = getCurrentSegment(this)._point;
			const [handle1, handle2, to] = getCommandPoints(args, 3);
			this.cubicCurveTo(current.add(handle1), current.add(handle2), current.add(to));
			return this;
		}
		quadraticCurveBy(...args) {
			const current = getCurrentSegment(this)._point;
			const [handle, to] = getCommandPoints(args, 2);
			this.quadraticCurveTo(current.add(handle), current.add(to));
			return this;
		}
		arcBy(point, arg) {
			const current = getCurrentSegment(this)._point;
			const to = current.add(point);
			const direction = arg !== void 0 ? arg : true;
			if (typeof direction === "boolean") this.arcTo(to, direction);
			else this.arcTo(to, current.add(direction));
			return this;
		}
		closePath(tolerance) {
			this.closed = true;
			this.join(this, tolerance);
			return this;
		}
		_getBounds(matrix, options) {
			const segments = this._segments;
			const closed = this._closed;
			return options.handle ? getSegmentHandleBounds(segments, closed, this, matrix, options) : options.stroke ? this._hasStrokeProfile() ? this._getStrokeOutline().getBounds(matrix) : getSegmentStrokeBounds(segments, closed, this, matrix, options) : getSegmentBounds(segments, closed, this, matrix, options);
		}
		_getStrokeOutline() {
			return this._strokeOutline ??= getStrokeOutline(this);
		}
		/**
		* {@grouptitle Stroke Profile}
		*
		* The stroke profile of the path: the stops along it that set the pen
		* that draws its stroke, an ellipse with a width, as a factor of its
		* {@link Style#strokeWidth}, an aspect and an angle, see
		* {@link StrokeProfileStop}. The stops are sorted by their offsets.
		* Between the stops that set a value, it changes along the path,
		* easing into and out of smooth stops and in straight lines from the
		* others, see {@link StrokeProfileStop#smooth}, and beyond the ends
		* of open paths, it stays as at the first and last of them. Two stops
		* at the same offset make a step. The stops stay between the same
		* segments when they move. Without a stroke profile, the stroke is
		* drawn with a round pen of the stroke width all along.
		*
		* It is a property of the path, not of its style, as it is tied to
		* its segments. It can be set to stops or plain objects describing
		* them, `{ offset, width, aspect, angle, smooth }`, and JSON stores
		* them with the indices that tie them to the segments instead of
		* their offsets, `{ index, width, aspect, angle, smooth }`. Changing
		* the returned array directly isn't tracked, as with
		* {@link #segments}.
		*
		* The path draws its stroke as the area that the pens sweep, filled
		* with the stroke color, as {@link PathItem#outline()} returns it,
		* and {@link Item#strokeBounds} and hit-testing measure that area.
		* The children of compound paths are drawn with the stroke of their
		* parent, each with its own profile. With {@link Style#strokeScaling}
		* off, the profile scales with the view. The boolean operations and
		* {@link PathItem#resolveCrossings()} return paths with the profile
		* of each path that they run along, with a step where two of them
		* meet, and {@link PathItem#offset()} carries each stop over along
		* its normal. {@link PathItem#interpolate()} blends the profiles of
		* both paths at the stops of each. SVG export returns paths without the
		* profile.
		*
		* @example
		* var path = Path.line([20, 50], [180, 50]);
		* path.strokeColor = 'black';
		* path.strokeWidth = 10;
		* // Taper the stroke from half its width to twice its width:
		* path.strokeProfile = [
		*     { offset: 0, width: 0.5 },
		*     { offset: path.length, width: 2 }
		* ];
		* console.log(path.getStrokeProfileAt(80).width); // 1.25
		*/
		get strokeProfile() {
			return this._strokeProfile?._stops ?? null;
		}
		set strokeProfile(stops) {
			const profile = stops?.length ? new StrokeProfile(this, stops) : null;
			this._strokeProfile?.release(profile?._stops ?? []);
			this._strokeProfile = profile;
			this._changed(Change.STROKE);
		}
		/**
		* Returns the pen of the {@link #strokeProfile} at the given offset
		* along the path, as a stop that isn't on the path, with all its
		* values: its width as a factor of the {@link Style#strokeWidth}, its
		* aspect and its angle, `1`, `1` and `0` where no stop sets them.
		* Where the profile has a step, it returns the values after it. Adding
		* the stop to the profile keeps the values at the offset, and where
		* they change in straight lines, also around it if the stop isn't
		* smooth. As a smooth stop, the values ease into it and out of it.
		*
		* @param offset the offset on the path, where `0` is at the
		*     beginning of the path and {@link Path#length} at the end
		* @return the pen at the offset
		*
		* @example
		* var path = Path.line([20, 50], [180, 50]);
		* path.strokeProfile = [
		*     { offset: 0, width: 0.5 },
		*     { offset: path.length, width: 2, angle: 90 }
		* ];
		* // Add a stop halfway, with the values there:
		* var stop = path.getStrokeProfileAt(path.length / 2);
		* console.log(stop.width, stop.aspect, stop.angle); // 1.25 1 90
		* path.strokeProfile = path.strokeProfile.concat(stop);
		*/
		getStrokeProfileAt(offset) {
			return getStrokeProfileAt(this, offset);
		}
		/**
		* Calculates the point on the path at the given offset.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the point at the given offset
		*
		* @example {@paperscript height=150}
		* // Finding the point on a path at a given offset:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* // We're going to be working with a third of the length
		* // of the path as the offset:
		* var offset = path.length / 3;
		*
		* // Find the point on the path:
		* var point = path.getPointAt(offset);
		*
		* // Create a small circle shaped path at the point:
		* var circle = Path.circle({
		*     center: point,
		*     radius: 3,
		*     fillColor: 'red'
		* });
		*
		* @example {@paperscript height=150}
		* // Iterating over the length of a path:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* var amount = 5;
		* var length = path.length;
		* for (var i = 0; i < amount + 1; i++) {
		*     var offset = i / amount * length;
		*
		*     // Find the point on the path at the given offset:
		*     var point = path.getPointAt(offset);
		*
		*     // Create a small circle shaped path at the point:
		*     var circle = Path.circle({
		*         center: point,
		*         radius: 3,
		*         fillColor: 'red'
		*     });
		* }
		*/
		getPointAt(offset) {
			return this.getLocationAt(offset)?.point ?? null;
		}
		/**
		* Calculates the normalized tangent vector of the path at the given offset.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the normalized tangent vector at the given offset
		*
		* @example {@paperscript height=150}
		* // Working with the tangent vector at a given offset:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* // We're going to be working with a third of the length
		* // of the path as the offset:
		* var offset = path.length / 3;
		*
		* // Find the point on the path:
		* var point = path.getPointAt(offset);
		*
		* // Find the tangent vector at the given offset
		* // and give it a length of 60:
		* var tangent = path.getTangentAt(offset) * 60;
		*
		* var line = new Path({
		*     segments: [point, point + tangent],
		*     strokeColor: 'red'
		* })
		*
		* @example {@paperscript height=200}
		* // Iterating over the length of a path:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* var amount = 6;
		* var length = path.length;
		* for (var i = 0; i < amount + 1; i++) {
		*     var offset = i / amount * length;
		*
		*     // Find the point on the path at the given offset:
		*     var point = path.getPointAt(offset);
		*
		*     // Find the tangent vector on the path at the given offset
		*     // and give it a length of 60:
		*     var tangent = path.getTangentAt(offset) * 60;
		*
		*     var line = new Path({
		*         segments: [point, point + tangent],
		*         strokeColor: 'red'
		*     })
		* }
		*/
		getTangentAt(offset) {
			return this.getLocationAt(offset)?.tangent ?? null;
		}
		/**
		* Calculates the normal vector of the path at the given offset.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the normal vector at the given offset
		*
		* @example {@paperscript height=150}
		* // Working with the normal vector at a given offset:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* // We're going to be working with a third of the length
		* // of the path as the offset:
		* var offset = path.length / 3;
		*
		* // Find the point on the path:
		* var point = path.getPointAt(offset);
		*
		* // Find the normal vector on the path at the given offset
		* // and give it a length of 30:
		* var normal = path.getNormalAt(offset) * 30;
		*
		* var line = new Path({
		*     segments: [point, point + normal],
		*     strokeColor: 'red'
		* });
		*
		* @example {@paperscript height=200}
		* // Iterating over the length of a path:
		*
		* // Create an arc shaped path:
		* var path = new Path({
		*     strokeColor: 'black'
		* });
		*
		* path.add(new Point(40, 100));
		* path.arcTo(new Point(150, 100));
		*
		* var amount = 10;
		* var length = path.length;
		* for (var i = 0; i < amount + 1; i++) {
		*     var offset = i / amount * length;
		*
		*     // Find the point on the path at the given offset:
		*     var point = path.getPointAt(offset);
		*
		*     // Find the normal vector on the path at the given offset
		*     // and give it a length of 30:
		*     var normal = path.getNormalAt(offset) * 30;
		*
		*     var line = new Path({
		*         segments: [point, point + normal],
		*         strokeColor: 'red'
		*     });
		* }
		*/
		getNormalAt(offset) {
			return this.getLocationAt(offset)?.normal ?? null;
		}
		/**
		* Calculates the weighted tangent vector of the path at the given offset.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the weighted tangent vector at the given offset, or `null` if the
		*     offset is beyond the path
		*/
		getWeightedTangentAt(offset) {
			return this.getLocationAt(offset)?.weightedTangent ?? null;
		}
		/**
		* Calculates the weighted normal vector of the path at the given offset.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the weighted normal vector at the given offset, or `null` if the
		*     offset is beyond the path
		*/
		getWeightedNormalAt(offset) {
			return this.getLocationAt(offset)?.weightedNormal ?? null;
		}
		/**
		* Calculates the curvature of the path at the given offset. Curvatures
		* indicate how sharply a path changes direction. A straight line has zero
		* curvature, where as a circle has a constant curvature. The path's radius
		* at the given offset is the reciprocal value of its curvature.
		*
		* @param offset the offset on the path, where `0` is at
		* the beginning of the path and {@link Path#length} at the end
		* @return the curvature at the given offset, or `null` if the offset is
		*     beyond the path
		*/
		getCurvatureAt(offset) {
			return this.getLocationAt(offset)?.curvature ?? null;
		}
		static {
			registerClasses$1({ Path: this });
			Object.assign(this.prototype, {
				_strokeProfile: null,
				_serializeFields: {
					...PathItem.prototype._serializeFields,
					segments: [],
					closed: false,
					strokeProfile: null
				},
				_prioritize: [
					"applyMatrix",
					"segments",
					"closed"
				]
			});
		}
	};
	function readSegments(list, start = 0, end = list.length) {
		const segments = new Array(end - start);
		for (let i = start; i < end; i++) segments[i - start] = Segment.from(list[i]);
		return segments;
	}
	/**
	* Helper method that returns the current segment and checks if a moveTo()
	* command is required first.
	*/
	function getCurrentSegment(path) {
		const segments = path._segments;
		if (!segments.length) throw new Error("Use a moveTo() command first");
		return segments[segments.length - 1];
	}
	function getCommandPoints(args, count) {
		if (typeof args[0] === "number") {
			if (args.length !== count * 2) throw new TypeError(`Invalid coordinates: expected ${count * 2} numbers.`);
			const points = [];
			for (let i = 0; i < args.length; i += 2) points.push(Point.from(args[i], args[i + 1]));
			return points;
		}
		return args.map((arg) => Point.from(arg));
	}
	function addArc(path, [first, ...segments]) {
		if (first) {
			getCurrentSegment(path).handleOut = first[2];
			path.addSegments(segments);
		}
	}

//#endregion
//#region src/path/CompoundPath.ts
/**
	* A compound path is a complex path that is made up of one or more
	* simple sub-paths. It can have the `nonzero` fill rule, or the `evenodd` rule
	* applied. Both rules use mathematical equations to determine if any region is
	* outside or inside the final shape. The `evenodd` rule is more predictable:
	* Every other region within a such a compound path is a hole, regardless of
	* path direction.
	*
	* All the paths in a compound path take on the style of the compound path and
	* can be accessed through its {@link Item#children} list.
	*/
	var CompoundPath = class CompoundPath extends PathItem {
		constructor(...args) {
			const [arg] = args;
			super(!args.length || isPlainObject(arg) ? arg : typeof arg === "string" ? { pathData: arg } : { children: Array.isArray(arg) ? arg : args });
		}
		_initializeContent(project) {
			this._children = [];
			this._namedChildren = {};
			super._initializeContent(project);
		}
		_transformContent(matrix, options) {
			if (options?.strokes) this._scaleStroke(matrix);
			return super._transformContent(matrix, options);
		}
		_getPaths() {
			return this._children;
		}
		insertChildren(index, items) {
			let list = items;
			const [first] = list;
			if (first && typeof first[0] === "number") list = [list];
			for (let i = list.length - 1; i >= 0; i--) {
				const item = list[i];
				if (list === items && !(item instanceof Path)) list = list.slice();
				if (Array.isArray(item)) list[i] = new Path({
					segments: item,
					insert: false
				});
				else if (item instanceof CompoundPath) {
					list.splice(i, 1, ...item.removeChildren());
					item.remove();
				}
			}
			return super.insertChildren(index, list);
		}
		/**
		* Reduces the compound path: reduces its paths, see
		* {@link Path#reduce(options)}, and removes the empty ones. A compound path
		* left with one path is replaced by that path, and one left with none by an
		* empty path, both with the compound path's attributes.
		*
		* @param [options] the options passed on to {@link Path#reduce(options)}
		* @return the reduced item
		*/
		reduce(options) {
			const children = this._children;
			for (let i = children.length - 1; i >= 0; i--) {
				const path = children[i].reduce(options);
				if (path.isEmpty()) path.remove();
			}
			if (!children.length) {
				const path = new Path(Item.NO_INSERT);
				path.copyAttributes(this);
				path.insertAbove(this);
				this.remove();
				return path;
			}
			const item = super.reduce();
			if (item !== this) item.copyAttributes(this, true);
			return item;
		}
		/**
		* Specifies whether the compound-path is fully closed, meaning all its
		* contained sub-paths are closed.
		*
		* @see Path#closed
		*/
		get closed() {
			return this._children.every((child) => child._closed);
		}
		set closed(closed) {
			for (const child of this._children) child.closed = closed;
		}
		/**
		* The first Segment contained within the compound-path, a short-cut to
		* calling {@link Path#firstSegment} on {@link Item#firstChild}.
		*/
		get firstSegment() {
			return this.firstChild?.firstSegment ?? null;
		}
		/**
		* The last Segment contained within the compound-path, a short-cut to
		* calling {@link Path#lastSegment} on {@link Item#lastChild}.
		*/
		get lastSegment() {
			return this.lastChild?.lastSegment ?? null;
		}
		/**
		* All the curves contained within the compound-path, from all its child
		* {@link Path} items.
		*/
		get curves() {
			const curves = [];
			for (const child of this._children) push(curves, child.curves);
			return curves;
		}
		/**
		* The first Curve contained within the compound-path, a short-cut to
		* calling {@link Path#firstCurve} on {@link Item#firstChild}.
		*/
		get firstCurve() {
			return this.firstChild?.firstCurve ?? null;
		}
		/**
		* The last Curve contained within the compound-path, a short-cut to
		* calling {@link Path#lastCurve} on {@link Item#lastChild}.
		*/
		get lastCurve() {
			return this.lastChild?.lastCurve ?? null;
		}
		/**
		* The area that the compound-path's geometry is covering, calculated by
		* getting the {@link Path#area} of each sub-path and adding them up.
		* Note that self-intersecting paths and sub-paths of different orientation
		* can result in areas that cancel each other out.
		*/
		get area() {
			let area = 0;
			for (const child of this._children) area += child.area;
			return area;
		}
		/**
		* The total length of all sub-paths in this compound-path, calculated by
		* getting the {@link Path#length} of each sub-path and adding them up.
		*/
		get length() {
			let length = 0;
			for (const child of this._children) length += child.length;
			return length;
		}
		_changed(flags) {
			super._changed(flags);
			if (flags & ChangeFlag.STROKE) for (const child of this._children) child._bounds = child._strokeOutline = void 0;
		}
		_hasStrokeProfile() {
			return this.hasStroke() && this._children.some((child) => child._strokeProfile);
		}
		_getStrokeOutline() {
			return getStrokeOutline(this);
		}
		_hitTestChildren(point, options, viewMatrix) {
			return super._hitTestChildren(point, options.class === Path || options.type === "path" ? options : Object.assign(Object.create(options), { fill: false }), viewMatrix);
		}
		_draw(ctx, param, viewMatrix, strokeMatrix) {
			if (this._children.length) {
				ctx.beginPath();
				this._drawGeometry(ctx, strokeMatrix ?? null);
				paintItem(this, ctx, param, viewMatrix, strokeMatrix);
			}
		}
		_drawGeometry(ctx, matrix) {
			for (const child of this._children) drawGeometry(child, ctx, matrix);
		}
		_drawSelected(ctx, matrix, selectionItems) {
			for (const child of this._children) {
				const childMatrix = child._matrix;
				if (!selectionItems[child.id]) child._drawSelected(ctx, childMatrix.isIdentity() ? matrix : matrix.appended(childMatrix));
			}
		}
		moveTo(point, y) {
			const current = getCurrentPath(this);
			const path = current?.isEmpty() ? current : new Path(Item.NO_INSERT);
			if (path !== current) this.addChild(path);
			path.moveTo(point, y);
			return this;
		}
		moveBy(point, y) {
			const last = getCurrentPath(this, true).lastSegment;
			const vector = Point.from(point, y);
			return this.moveTo(last ? vector.add(last._point) : vector);
		}
		closePath(tolerance) {
			getCurrentPath(this, true).closePath(tolerance);
			return this;
		}
		lineTo(point, y) {
			getCurrentPath(this, true).lineTo(point, y);
			return this;
		}
		cubicCurveTo(...args) {
			const [handle1, handle2, to] = getCommandPoints(args, 3);
			getCurrentPath(this, true).cubicCurveTo(handle1, handle2, to);
			return this;
		}
		quadraticCurveTo(...args) {
			const [handle, to] = getCommandPoints(args, 2);
			getCurrentPath(this, true).quadraticCurveTo(handle, to);
			return this;
		}
		curveTo(through, to, time) {
			getCurrentPath(this, true).curveTo(through, to, time);
			return this;
		}
		arcTo(to, arg, rotation, clockwise, large) {
			getCurrentPath(this, true).arcTo(to, arg, rotation, clockwise, large);
			return this;
		}
		arcAround(center, angle) {
			getCurrentPath(this, true).arcAround(center, angle);
			return this;
		}
		arcTowards(point, y) {
			getCurrentPath(this, true).arcTowards(point, y);
			return this;
		}
		lineBy(point, y) {
			getCurrentPath(this, true).lineBy(point, y);
			return this;
		}
		curveBy(through, to, time) {
			getCurrentPath(this, true).curveBy(through, to, time);
			return this;
		}
		cubicCurveBy(...args) {
			const [handle1, handle2, to] = getCommandPoints(args, 3);
			getCurrentPath(this, true).cubicCurveBy(handle1, handle2, to);
			return this;
		}
		quadraticCurveBy(...args) {
			const [handle, to] = getCommandPoints(args, 2);
			getCurrentPath(this, true).quadraticCurveBy(handle, to);
			return this;
		}
		arcBy(point, arg) {
			getCurrentPath(this, true).arcBy(point, arg);
			return this;
		}
		reverse() {
			for (const child of this._children) child.reverse();
			return this;
		}
		flatten(flatness) {
			for (const child of this._children) child.flatten(flatness);
			return this;
		}
		smooth(options) {
			for (const child of this._children) child.smooth(options);
			return this;
		}
		simplify(options) {
			let res = false;
			for (const child of this._children) res = child.simplify(options) || res;
			return res;
		}
		static {
			registerClasses$1({ CompoundPath: this });
			Object.assign(this.prototype, { _serializeFields: {
				...PathItem.prototype._serializeFields,
				children: []
			} });
		}
	};
	/**
	* Helper method that returns the current path and checks if a moveTo()
	* command is required first.
	*/
	function getCurrentPath(compoundPath, check) {
		const children = compoundPath._children;
		if (check && !children.length) throw new Error("Use a moveTo() command first");
		return children[children.length - 1];
	}

//#endregion
//#region src/path/boolean.ts
	const { abs: abs$1 } = Math;
	function getLocalCopy(item) {
		const copy = item.clone({ insert: false });
		copy.matrix.reset();
		return copy.reduce();
	}
	function getAppliedCopy(item, options) {
		const copy = item.clone({ insert: false }).reduce(options);
		return transformItem(copy, null, {
			recursively: true,
			setApplyMatrix: true
		});
	}
	function closePaths(item) {
		const paths = item._getPaths();
		for (let i = 0, l = paths.length; i < l; i++) {
			const path = paths[i];
			if (!path._closed && !path.isEmpty()) {
				const count = path._segments.length;
				path.closePath(EPSILON);
				if (path._segments.length === count) {
					path.firstSegment.handleIn = [0, 0];
					path.lastSegment.handleOut = [0, 0];
				}
			}
		}
		return item;
	}
	function tracePaths(operands, operator) {
		const sources = operands.map((operand) => operand._getPaths());
		const hasProfiles = sources.some((paths) => paths.some((path) => path._strokeProfile));
		const profiles = {};
		const getProfile = (path) => {
			let offset = 0;
			return profiles[path.id] ??= {
				part: getStrokeProfilePart(path),
				offsets: path.curves.map((curve) => {
					const start = offset;
					offset += curve.length;
					return start;
				})
			};
		};
		const { traceGraph } = getFeature("boolean");
		const paths = [];
		for (const traced of traceGraph(operands.map(getRegion), operator)) {
			const path = new Path(Item.NO_INSERT);
			path.segments = traced.segments;
			path.closed = true;
			if (hasProfiles) setStrokeProfileRuns(path, traced.sources.map(({ operand, path, curve, time1, time2 }) => {
				const source = sources[operand][path];
				const { part, offsets } = getProfile(source);
				const reversed = time1 > time2;
				const from = reversed ? time2 : time1;
				const { curves } = source;
				return {
					part,
					start: offsets[curve] + curves[curve].getPartLength(0, from),
					length: curves[curve].getPartLength(from, reversed ? time1 : time2),
					reversed
				};
			}));
			if (path.area !== 0) paths.push(path);
		}
		return paths;
	}
	function createResult(paths, simplify, path1, path2, options) {
		let result = new CompoundPath(Item.NO_INSERT);
		result.addChildren(paths);
		result = result.reduce({ simplify });
		return placeResult(path1, result, options, [].concat(path2 ?? []));
	}
	function placeResult(item, result, options, others = []) {
		const { insert = getScope().settings.insertItems } = options ?? {};
		if (insert) {
			let above = item;
			for (const other of others) if (item.isSibling(other) && other.index > above.index) above = other;
			result.insertAbove(above);
		}
		result.copyAttributes(item, true);
		return result;
	}
	function traceBoolean(path1, path2, operation, options) {
		if (options && (options.trace === false || options.stroke) && /^(subtract|intersect)$/.test(operation)) return splitBoolean(path1, path2, operation, options);
		const { booleanOperators } = getFeature("boolean");
		let paths;
		if (operation === "exclude" && Array.isArray(path2) && path2.length > 1) {
			const items = [path1].concat(path2);
			const compound = new CompoundPath(Item.NO_INSERT);
			compound.fillRule = "evenodd";
			for (let i = 0, l = items.length; i < l; i++) compound.addChildren(tracePaths([closePaths(getAppliedCopy(items[i], { simplify: true }))], booleanOperators.unite));
			paths = tracePaths([compound], booleanOperators.unite);
		} else paths = tracePaths(getOperands(path1, combinePaths(path2, operation)), booleanOperators[operation]);
		return createResult(paths, true, path1, path2, options);
	}
	function combinePaths(paths, operation) {
		const list = [].concat(paths ?? []);
		const { booleanOperators, combineBalanced, traceRegions } = getFeature("boolean");
		const isUnite = operation === "unite" || operation === "subtract";
		const combination = isUnite ? "unite" : "intersect";
		return list.length < 2 ? list[0] ?? null : list.some((item) => item._getPaths().some((path) => path._strokeProfile)) ? combineBalanced(list, (path1, path2) => traceBoolean(path1, path2, combination, { insert: false }), isUnite ? (path) => path.bounds : void 0) : createPathItem(combineBalanced(list.map((path) => getRegion(closePaths(getAppliedCopy(path, { simplify: true })))), (region1, region2) => traceRegions(region1, region2, booleanOperators[combination]), isUnite ? getRegionBounds : void 0));
	}
	function splitBoolean(path1, path2, operation, options) {
		const _path1 = getAppliedCopy(path1, { simplify: true });
		const _path2 = getAppliedCopy(combinePaths(path2, operation), { simplify: true });
		const sources = _path1._getPaths();
		const parts = {};
		const paths = [];
		const { splitGraph } = getFeature("boolean");
		for (const piece of splitGraph(getRegion(_path1).paths, getRegion(_path2))) if (operation === "divide" || piece.isInside !== (operation === "subtract")) {
			const source = sources[piece.source];
			if (piece.isWhole) paths.push(source);
			else {
				const path = new Path({
					segments: piece.segments,
					insert: false
				});
				if (source._strokeProfile) setStrokeProfileRuns(path, [{
					part: parts[piece.source] ??= getStrokeProfilePart(source),
					start: piece.offset,
					length: path.length
				}]);
				paths.push(path);
			}
		}
		return createResult(paths, false, path1, path2, options);
	}
	function reorientPaths(paths, fillRule, clockwise) {
		if (paths.length) {
			clockwise ??= paths.reduce((largest, path) => abs$1(path.area) > abs$1(largest.area) ? path : largest).clockwise;
			const outlines = getFeature("boolean").traceGraph([{
				fillRule,
				paths: paths.map((path) => ({
					...getPathValues(path),
					closed: true
				}))
			}], (inside) => inside);
			const counts = paths.map(() => 0);
			for (const { sources } of outlines) for (const index of new Set(sources.map((source) => source.path))) counts[index]++;
			const results = paths.map(() => []);
			for (const { segments, sources } of outlines) {
				const indices = [...new Set(sources.map((source) => source.path))];
				const index = Math.min(...indices);
				let path = paths[index];
				if (indices.length === 1 && counts[index] === 1) {
					const { time1, time2 } = sources[0];
					if (time1 > time2 === clockwise) path.reverse();
				} else {
					path = new Path(Item.NO_INSERT);
					path.segments = segments;
					path.closed = true;
					path.clockwise = path.clockwise === clockwise;
				}
				results[index].push(path);
			}
			return results.flat();
		} else return paths;
	}
	function getOperands(path1, path2) {
		const operands = [closePaths(getAppliedCopy(path1, { simplify: true }))];
		if (path2) operands.push(closePaths(getAppliedCopy(path2, { simplify: true })));
		return operands;
	}

//#endregion
//#region src/path/offset.ts
	const { abs } = Math;
	function offsetPathItem(item, distance, options) {
		const { offsetRegion, offsetPath } = getFeature("offset");
		const path = getAppliedCopy(item);
		const paths = path._getPaths();
		const stops = distance ? takeProfileStops(paths) : [];
		let result;
		if (!distance) result = path;
		else if (item._children || item._closed) result = createPathItem(offsetRegion(getRegion(path), distance, options ?? {})).reduce();
		else result = createPathItem({
			paths: offsetPath(getPathValues(paths[0]), distance, options ?? {}),
			fillRule: path.fillRule
		}).reduce();
		if (stops.length) setOffsetProfiles(result, stops, abs(distance));
		return placeResult(item, result, options);
	}
	function outlinePathItem(item, options) {
		const { width, join, cap, miterLimit, dashArray, dashOffset } = options ?? {};
		const isScaling = item.strokeScaling;
		let result;
		if (!item._children && (isScaling || item._matrix.isIdentity()) && width == null && join == null && cap == null && miterLimit == null && dashArray == null && dashOffset == null) result = item._getStrokeOutline().clone({ insert: false });
		else {
			const { style } = item;
			result = outlinePaths(isScaling ? getLocalCopy(item) : getAppliedCopy(item), {
				strokeWidth: width ?? style.strokeWidth,
				strokeJoin: join ?? style.strokeJoin,
				strokeCap: cap ?? style.strokeCap,
				miterLimit: miterLimit ?? style.miterLimit,
				dashArray: dashArray ?? style.dashArray,
				dashOffset: dashOffset ?? style.dashOffset
			});
		}
		if (isScaling) result.transform(item._matrix);
		result = placeResult(item, result, options);
		result.fillColor = item.strokeColor;
		result.strokeColor = null;
		return result;
	}
	function expandStroke(path) {
		if (!path.hasStroke()) return path;
		const outline = path.outline({ insert: false });
		if (!path.hasFill()) return outline;
		path.strokeColor = null;
		return new Group({
			children: [path, outline],
			insert: false
		});
	}
	function getStrokeOutline(item) {
		return outlinePaths(getLocalCopy(item), item.style);
	}
	function outlinePaths(item, style) {
		const region = getFeature("offset").outline(item._getPaths().map((path) => ({
			...getPathValues(path),
			profile: path._strokeProfile ? getStrokeProfileEntries(path) : void 0
		})), {
			width: style.strokeWidth,
			join: style.strokeJoin,
			cap: style.strokeCap,
			miterLimit: style.miterLimit,
			dashArray: style.dashArray,
			dashOffset: style.dashOffset
		});
		return (region.paths.length ? createPathItem(region) : new Path({ insert: false })).reduce();
	}
	function takeProfileStops(paths) {
		const stops = [];
		for (const path of paths) {
			for (const stop of path.strokeProfile ?? []) {
				const { point, normal } = path.getLocationAt(stop.offset);
				stops.push({
					stop: stop.clone(),
					point,
					normal
				});
			}
			path.strokeProfile = null;
		}
		return stops;
	}
	function setOffsetProfiles(result, stops, distance) {
		const profiles = {};
		for (const { stop, point, normal } of stops) {
			const vector = normal.multiply(distance);
			const loc1 = result.getNearestLocation(point.add(vector));
			const loc2 = result.getNearestLocation(point.subtract(vector));
			const loc = (loc1?.distance ?? Infinity) < (loc2?.distance ?? Infinity) ? loc1 : loc2 ?? loc1;
			if (loc) {
				stop.offset = loc.offset;
				(profiles[loc.path.id] ??= []).push(stop);
			}
		}
		for (const path of result._getPaths()) path.strokeProfile = profiles[path.id] ?? null;
	}

//#endregion
//#region src/path/bounds.ts
/**
	* Returns the bounding rectangle of the item excluding stroke width.
	*
	* @private
	*/
	function getSegmentBounds(segments, closed, path, matrix, options, strokePadding) {
		const first = segments[0];
		if (!first) return new Rectangle();
		let coords = new Array(6);
		let prevCoords = first._transformCoordinates(matrix, new Array(6));
		const min = prevCoords.slice(0, 2);
		const max = min.slice();
		const roots = new Array(2);
		function processSegment(segment) {
			segment._transformCoordinates(matrix, coords);
			for (let i = 0; i < 2; i++) addCurveBounds(prevCoords[i], prevCoords[i + 4], coords[i + 2], coords[i], i, strokePadding?.[i] ?? 0, min, max, roots);
			const tmp = prevCoords;
			prevCoords = coords;
			coords = tmp;
		}
		for (let i = 1, l = segments.length; i < l; i++) processSegment(segments[i]);
		if (closed) processSegment(first);
		return new Rectangle(min[0], min[1], max[0] - min[0], max[1] - min[1]);
	}
	/**
	* Returns the bounding rectangle of the item including stroke width.
	*
	* @private
	*/
	function getSegmentStrokeBounds(segments, closed, path, matrix, options) {
		const { style } = path;
		const stroke = style.hasStroke();
		const strokeRadius = style.strokeWidth / 2;
		if (!stroke) return getSegmentBounds(segments, closed, path, matrix, options);
		const strokeMatrix = getStrokeMatrix(path, matrix, options);
		const strokePadding = Matrix._getCircleExtents(strokeRadius, strokeMatrix);
		let bounds = getSegmentBounds(segments, closed, path, matrix, options, strokePadding);
		const join = style.strokeJoin;
		const cap = style.strokeCap;
		const { miterLimit } = style;
		const joinBounds = new Rectangle(new Size(strokePadding).multiply(2));
		function addPoint(point) {
			bounds = bounds.include(point);
		}
		function addRound(segment) {
			joinBounds.center = segment._point.transform(matrix);
			bounds = bounds.unite(joinBounds);
		}
		function addJoin(segment, join) {
			if (join === "round" || segment.isSmooth()) addRound(segment);
			else addBevelJoin(segment, join, strokeRadius, miterLimit, matrix, strokeMatrix, addPoint);
		}
		function addCap(segment, cap) {
			if (cap === "round") addRound(segment);
			else addSquareCap(segment, cap, strokeRadius, matrix, strokeMatrix, addPoint);
		}
		const length = segments.length - (closed ? 0 : 1);
		if (length > 0) {
			for (let i = 1; i < length; i++) addJoin(segments[i], join);
			if (closed) addJoin(segments[0], join);
			else {
				addCap(segments[0], cap);
				addCap(segments.at(-1), cap);
			}
		}
		return bounds;
	}
	function addBevelJoin(segment, join, radius, miterLimit, matrix, strokeMatrix, addPoint, isArea) {
		const curve2 = segment.curve;
		const curve1 = curve2.previous;
		const point = curve2.point1.transform(matrix);
		let normal1 = getStrokeNormal(curve1, 1, radius, matrix, strokeMatrix);
		let normal2 = getStrokeNormal(curve2, 0, radius, matrix, strokeMatrix);
		const angle = normal1.getDirectedAngle(normal2);
		if (angle < 0 || angle >= 180) {
			normal1 = normal1.negate();
			normal2 = normal2.negate();
		}
		if (isArea) addPoint(point);
		addPoint(point.add(normal1.transform(strokeMatrix)));
		if (join === "miter") {
			const corner = Line.intersect(normal1.x, normal1.y, -normal1.y, normal1.x, normal2.x, normal2.y, -normal2.y, normal2.x, true, true, true);
			if (corner && corner.length <= miterLimit * radius) addPoint(point.add(corner.transform(strokeMatrix)));
		}
		addPoint(point.add(normal2.transform(strokeMatrix)));
	}
	function addSquareCap(segment, cap, radius, matrix, strokeMatrix, addPoint, isArea) {
		let point = segment._point.transform(matrix);
		const loc = segment.location;
		const { time } = loc;
		const vector = getStrokeNormal(loc.curve, time, time === 0 ? radius : -radius, matrix, strokeMatrix);
		const normal = vector.transform(strokeMatrix);
		if (cap === "square") {
			if (isArea) {
				addPoint(point.subtract(normal));
				addPoint(point.add(normal));
			}
			point = point.add(vector.rotate(-90).transform(strokeMatrix));
		}
		addPoint(point.add(normal));
		addPoint(point.subtract(normal));
	}
	/**
	* Returns the bounding rectangle of the item including handles.
	*
	* @private
	*/
	function getSegmentHandleBounds(segments, closed, path, matrix, options) {
		if (!segments.length) return new Rectangle();
		const { style } = path;
		const stroke = options.stroke && style.hasStroke();
		let strokePadding;
		let joinPadding;
		if (stroke) {
			const strokeMatrix = getStrokeMatrix(path, matrix, options);
			const strokeRadius = style.strokeWidth / 2;
			let joinRadius = strokeRadius;
			if (style.strokeJoin === "miter") joinRadius = strokeRadius * style.miterLimit;
			if (style.strokeCap === "square") joinRadius = Math.max(joinRadius, strokeRadius * Math.SQRT2);
			strokePadding = Matrix._getCircleExtents(strokeRadius, strokeMatrix);
			joinPadding = Matrix._getCircleExtents(joinRadius, strokeMatrix);
		}
		const coords = new Array(6);
		let x1 = Infinity;
		let x2 = -x1;
		let y1 = x1;
		let y2 = x2;
		for (let i = 0, l = segments.length; i < l; i++) {
			segments[i]._transformCoordinates(matrix, coords);
			for (let j = 0; j < 6; j += 2) {
				const padding = !j ? joinPadding : strokePadding;
				const paddingX = padding?.[0] ?? 0;
				const paddingY = padding?.[1] ?? 0;
				const x = coords[j];
				const y = coords[j + 1];
				const xn = x - paddingX;
				const xx = x + paddingX;
				const yn = y - paddingY;
				const yx = y + paddingY;
				if (xn < x1) x1 = xn;
				if (xx > x2) x2 = xx;
				if (yn < y1) y1 = yn;
				if (yx > y2) y2 = yx;
			}
		}
		return new Rectangle(x1, y1, x2 - x1, y2 - y1);
	}
	/**
	* Returns the normal of the curve at the given time with the length of the
	* stroke's radius, in the space where the stroke is drawn with a round pen,
	* from the curve's tangent transformed into it, as the matrices don't
	* preserve angles (#2065). For strokes that scale with the matrix, this is
	* the curve's own space.
	*/
	function getStrokeNormal(curve, time, radius, matrix, strokeMatrix) {
		const shiftless = matrix?._shiftless() ?? new Matrix();
		const inverse = strokeMatrix?.inverted();
		const tangent = getCurveTangent(curve.values, time).transform(inverse?.append(shiftless) ?? shiftless);
		return new Point(tangent.y, -tangent.x).normalize(radius);
	}

//#endregion
//#region src/path/hitTest.ts
/**
	* Hit-tests the path, see Item#hitTest().
	*
	* @private
	*/
	function hitTestPath(path, point, options, viewMatrix, strokeMatrix) {
		let i;
		let l;
		const { style } = path;
		const tolerance = options.tolerance;
		const segments = path._segments;
		const numSegments = segments.length;
		const closed = path._closed;
		const strokeSpace = strokeMatrix?.inverted();
		const strokePoint = point.transform(strokeSpace);
		const tolerancePadding = strokeSpace ? new Size(Matrix._getCircleExtents(Math.max(tolerance, EPSILON), path.view._matrix._shiftless())) : options._tolerancePadding;
		let strokePadding = tolerancePadding;
		let join = "round";
		let cap = "round";
		let miterLimit = 0;
		let loc = null;
		let res;
		const hits = options.all ? [] : null;
		const hitStroke = options.stroke && style.hasStroke();
		const hitFill = options.fill && !!style.fillColor;
		const hitCurves = options.curves;
		const strokeRadius = hitStroke ? style.strokeWidth / 2 : hitFill && tolerance > 0 || hitCurves ? 0 : null;
		if (strokeRadius !== null) {
			if (strokeRadius > 0) {
				join = style.strokeJoin;
				cap = style.strokeCap;
				miterLimit = style.miterLimit;
				strokePadding = strokePadding.add(strokeRadius);
			}
		}
		function isCloseEnough(pt, padding) {
			return strokePoint.subtract(pt).divide(padding).length <= 1;
		}
		function checkSegmentPoint(seg, pt, name) {
			if (!options.selected || pt.selected) {
				const anchor = seg._point;
				const point = pt === anchor ? pt : pt.add(anchor);
				if (isCloseEnough(point.transform(strokeSpace), strokePadding)) {
					const hit = new HitResult(name, path, {
						segment: seg,
						point
					});
					if (!hits) return hit;
					hits.push(hit);
				}
			}
		}
		function checkSegmentPoints(seg, ends) {
			return (ends || options.segments) && checkSegmentPoint(seg, seg._point, "segment") || !ends && options.handles && (checkSegmentPoint(seg, seg._handleIn, "handle-in") || checkSegmentPoint(seg, seg._handleOut, "handle-out"));
		}
		function getJoinTangent(curve, forward) {
			for (let i = 0; curve && i < numSegments; i++) {
				if (curve.hasLength()) return curve.getTangentAtTime(forward ? 0 : 1);
				curve = forward ? curve.next : curve.previous;
			}
		}
		function isFlatJoin(segment) {
			const curve = segment.curve;
			const tangent1 = getJoinTangent(curve.previous, false);
			const tangent2 = getJoinTangent(curve, true);
			return tangent1 && tangent2 && tangent1.isCollinear(tangent2) && tangent1.dot(tangent2) > 0;
		}
		function checkSegmentStroke(segment, radius) {
			const isJoin = closed || segment._index > 0 && segment._index < numSegments - 1;
			if (isJoin && (segment.isSmooth() || isFlatJoin(segment)) || (isJoin ? join : cap) === "round") return isCloseEnough(segment._point.transform(strokeSpace), strokePadding);
			else {
				const area = new Path({
					internal: true,
					closed: true
				});
				const addToArea = (point) => area.add(point);
				if (isJoin) addBevelJoin(segment, join, radius, miterLimit, strokeSpace, null, addToArea, true);
				else addSquareCap(segment, cap, radius, strokeSpace, null, addToArea, true);
				if (!area.isEmpty()) {
					let loc;
					return area.contains(strokePoint) || (loc = area.getNearestLocation(strokePoint)) && isCloseEnough(loc.point, tolerancePadding);
				}
			}
		}
		if (options.ends && !options.segments && !closed) {
			if (res = checkSegmentPoints(segments[0], true) || checkSegmentPoints(segments[numSegments - 1], true)) return res;
		} else if (options.segments || options.handles) {
			for (i = 0; i < numSegments; i++) if (res = checkSegmentPoints(segments[i])) return res;
		}
		if (strokeRadius !== null) {
			const { curves } = path;
			let minDistance = Infinity;
			let nearest;
			for (i = 0, l = curves.length; i < l; i++) {
				const { _segment1, _segment2 } = curves[i];
				const values = getCurveValues(_segment1, _segment2, strokeSpace);
				const t = getNearestCurveTime(values, strokePoint);
				const pt = getCurvePoint(values, t);
				const distance = pt.getDistance(strokePoint);
				if (distance < minDistance) {
					minDistance = distance;
					loc = new CurveLocation(curves[i], t);
					nearest = pt;
				}
			}
			const outline = hitStroke && path._hasStrokeProfile() && path._getStrokeOutline();
			if (loc && outline) {
				if (!outline.contains(strokePoint) && !isCloseEnough(outline.getNearestPoint(strokePoint), tolerancePadding)) loc = null;
			} else if (loc) {
				const { time } = loc;
				if (time === 0 || time === 1 && numSegments > 1) {
					if (!checkSegmentStroke(loc.segment, strokeRadius)) loc = null;
				} else if (!isCloseEnough(nearest, strokePadding)) loc = null;
			}
			if (!loc && !outline && join === "miter" && numSegments > 1) for (i = 0; i < numSegments; i++) {
				const segment = segments[i];
				if (strokePoint.getDistance(segment._point.transform(strokeSpace)) <= miterLimit * strokeRadius && checkSegmentStroke(segment, strokeRadius)) {
					loc = segment.location;
					break;
				}
			}
		}
		res = !loc && hitFill && path._contains(point) || loc && !hitStroke && !hitCurves ? new HitResult("fill", path) : loc ? new HitResult(hitStroke ? "stroke" : "curve", path, {
			location: loc,
			point: loc.point
		}) : null;
		if (hits) {
			hits.sort((hit1, hit2) => hit1.point.getDistance(point) - hit2.point.getDistance(point));
			if (res) hits.push(res);
			return hits;
		}
		return res;
	}

//#endregion
//#region src/path/shapes.ts
	function createLinePath(...args) {
		const { from, to, ...props } = getNamedArguments(args, ["from", "to"]);
		return createPath([new Segment(from), new Segment(to)], false, props);
	}
	function createCirclePath(...args) {
		const { center, radius, ...props } = getNamedArguments(args, ["center", "radius"]);
		return createEllipsePath({
			center,
			radius: Size.coerce(radius),
			...props
		});
	}
	function createRectanglePath(arg0, arg1) {
		const { radius: corner, ...object } = arg1 === void 0 ? isPlainObject(arg0) ? arg0 : { rectangle: arg0 } : isRectangle(arg0) ? {
			rectangle: arg0,
			radius: arg1
		} : { rectangle: new Rectangle(arg0, arg1) };
		const [rect, props] = readRectangle(object);
		const radius = corner ? Size.coerce(corner) : new Size();
		return createPath(createRectangle(rect, radius).map((segment) => new Segment(...segment)), true, props);
	}
	function createEllipsePath(rectangle) {
		const object = isPlainObject(rectangle) ? rectangle : { rectangle };
		const { center, radius, props } = readEllipse(object);
		return createPath(createEllipse(center, radius).map((segment) => new Segment(...segment)), true, props);
	}
	function createArcPath(...args) {
		const { from, through, to, ...props } = getNamedArguments(args, [
			"from",
			"through",
			"to"
		]);
		const arc = new Path(Item.NO_INSERT);
		arc.moveTo(from);
		arc.arcTo(through, to);
		return createPath(arc._segments, false, props);
	}
	function createRegularPolygonPath(...args) {
		const { center, sides, radius, ...props } = getNamedArguments(args, [
			"center",
			"sides",
			"radius"
		]);
		const centerPoint = Point.from(center);
		const step = -360 / sides;
		const offset = sides % 2 ? 0 : -.5;
		const vector = new Point(0, -radius);
		const segments = new Array(sides);
		for (let i = 0; i < sides; i++) segments[i] = new Segment(centerPoint.add(vector.rotate((i + offset) * step)));
		return createPath(segments, true, props);
	}
	function createStarPath(...args) {
		const { center, points, radius1, radius2, ...props } = getNamedArguments(args, [
			"center",
			"points",
			"radius1",
			"radius2"
		]);
		const centerPoint = Point.from(center);
		const count = points * 2;
		const step = 360 / count;
		const vector = new Point(0, -1);
		const segments = new Array(count);
		for (let i = 0; i < count; i++) segments[i] = new Segment(centerPoint.add(vector.rotate(step * i).multiply(i % 2 ? radius2 : radius1)));
		return createPath(segments, true, props);
	}
	function getNamedArguments(args, names) {
		return args.length === 1 && isPlainObject(args[0]) ? args[0] : Object.fromEntries(names.map((name, index) => [name, args[index]]));
	}
	function createPath(segments, closed, { insert, project, parent, ...props }) {
		const path = new Path({
			insert,
			project,
			parent
		});
		path._add(segments);
		path._closed = closed;
		return path.set(props);
	}
	function createShape(path, insert) {
		if (!path._closed) return null;
		const segments = path._segments;
		let create;
		let size;
		let radius;
		let topCenter;
		function isCollinear(i, j) {
			const seg1 = segments[i];
			const seg2 = seg1.next;
			const seg3 = segments[j];
			const seg4 = seg3.next;
			return seg1._handleOut.isZero() && seg2._handleIn.isZero() && seg3._handleOut.isZero() && seg4._handleIn.isZero() && seg2._point.subtract(seg1._point).isCollinear(seg4._point.subtract(seg3._point));
		}
		function isOrthogonal(i) {
			const seg2 = segments[i];
			const seg1 = seg2.previous;
			const seg3 = seg2.next;
			return seg1._handleOut.isZero() && seg2._handleIn.isZero() && seg2._handleOut.isZero() && seg3._handleIn.isZero() && seg2._point.subtract(seg1._point).isOrthogonal(seg3._point.subtract(seg2._point));
		}
		function isArc(i) {
			const seg1 = segments[i];
			const seg2 = seg1.next;
			const handle1 = seg1._handleOut;
			const handle2 = seg2._handleIn;
			const kappa = KAPPA;
			if (handle1.isOrthogonal(handle2)) {
				const pt1 = seg1._point;
				const pt2 = seg2._point;
				const corner = Line.intersect(pt1.x, pt1.y, handle1.x, handle1.y, pt2.x, pt2.y, handle2.x, handle2.y, true, true, true);
				return corner && isZero(handle1.length / corner.subtract(pt1).length - kappa) && isZero(handle2.length / corner.subtract(pt2).length - kappa);
			}
			return false;
		}
		function getDistance(i, j) {
			return segments[i]._point.getDistance(segments[j]._point);
		}
		if (!path.hasHandles() && segments.length === 4 && isCollinear(0, 2) && isCollinear(1, 3) && isOrthogonal(1)) {
			create = Shape.rectangle;
			size = new Size(getDistance(0, 1), getDistance(0, 3));
			topCenter = segments[0]._point.add(segments[1]._point).divide(2);
		} else if (segments.length === 8 && isArc(1) && isArc(3) && isArc(5) && isArc(7) && isCollinear(0, 4) && isCollinear(2, 6)) {
			create = Shape.rectangle;
			size = new Size(getDistance(7, 2), getDistance(0, 5));
			radius = size.subtract(new Size(getDistance(0, 1), getDistance(2, 3))).divide(2);
			topCenter = segments[0]._point.add(segments[1]._point).divide(2);
		} else if (segments.length === 4 && isArc(0) && isArc(1) && isArc(2) && isArc(3)) {
			if (isZero(getDistance(0, 2) - getDistance(1, 3))) {
				create = Shape.circle;
				radius = getDistance(0, 2) / 2;
			} else {
				create = Shape.ellipse;
				radius = new Size(getDistance(2, 0) / 2, getDistance(3, 1) / 2);
			}
			topCenter = segments[3]._point;
		}
		if (create) {
			const { center } = path.getBounds({ internal: true });
			const shape = create({
				center,
				size,
				radius,
				insert: false
			});
			shape.rotate(topCenter.subtract(center).angle + 90, center);
			shape._matrix.prepend(path._matrix);
			shape.copyAttributes(path, true);
			if (insert !== void 0 ? insert : getScope().settings.insertItems) shape.insertAbove(path);
			return shape;
		}
		return null;
	}

//#endregion
//#region src/path/draw.ts
	function drawPath(path, ctx, param, viewMatrix, strokeMatrix) {
		ctx.beginPath();
		if (path.hasFill() || path.hasStroke()) drawPathGeometry(path, ctx, strokeMatrix);
		paintItem(path, ctx, param, viewMatrix, strokeMatrix);
	}
	function drawPathGeometry(path, ctx, matrix) {
		drawSegments(ctx, path, matrix);
		if (path._closed) ctx.closePath();
	}
	function drawPathSelection(path, ctx, matrix) {
		ctx.beginPath();
		drawSegments(ctx, path, matrix);
		ctx.stroke();
		const { handleSize, segmentSize } = path._project._scope.settings;
		drawHandles(ctx, path._segments, matrix, handleSize, segmentSize != null ? segmentSize : handleSize);
	}
	function drawHandles(ctx, segments, matrix, handleSize, segmentSize) {
		const handleHalf = handleSize / 2;
		const half = segmentSize / 2;
		const miniSize = segmentSize - 2;
		const miniHalf = half - 1;
		const coords = new Array(6);
		let pX;
		let pY;
		function drawHandle(index) {
			const hX = coords[index];
			const hY = coords[index + 1];
			if (handleSize > 0 && (pX !== hX || pY !== hY)) {
				ctx.beginPath();
				ctx.moveTo(pX, pY);
				ctx.lineTo(hX, hY);
				ctx.stroke();
				ctx.beginPath();
				ctx.arc(hX, hY, handleHalf, 0, Math.PI * 2, true);
				ctx.fill();
			}
		}
		for (let i = 0, l = segments.length; i < l; i++) {
			const segment = segments[i];
			const selection = segment._selection;
			segment._transformCoordinates(matrix, coords);
			pX = coords[0];
			pY = coords[1];
			if (selection & SegmentSelection.HANDLE_IN) drawHandle(2);
			if (selection & SegmentSelection.HANDLE_OUT) drawHandle(4);
			if (segmentSize > 0) {
				ctx.fillRect(pX - half, pY - half, segmentSize, segmentSize);
				if (miniSize > 0 && !(selection & SegmentSelection.POINT)) {
					const { fillStyle } = ctx;
					ctx.fillStyle = "#ffffff";
					ctx.fillRect(pX - miniHalf, pY - miniHalf, miniSize, miniSize);
					ctx.fillStyle = fillStyle;
				}
			}
		}
	}
	function drawSegments(ctx, path, matrix) {
		const segments = path._segments;
		const { length } = segments;
		const coords = new Array(6);
		let first = true;
		let curX;
		let curY;
		let prevX;
		let prevY;
		let inX;
		let inY;
		let outX;
		let outY;
		function drawSegment(segment) {
			let handle;
			if (matrix) {
				segment._transformCoordinates(matrix, coords);
				curX = coords[0];
				curY = coords[1];
			} else {
				const point = segment._point;
				curX = point._x;
				curY = point._y;
			}
			if (first) {
				ctx.moveTo(curX, curY);
				first = false;
			} else {
				if (matrix) {
					inX = coords[2];
					inY = coords[3];
				} else {
					handle = segment._handleIn;
					inX = curX + handle._x;
					inY = curY + handle._y;
				}
				if (inX === curX && inY === curY && outX === prevX && outY === prevY) ctx.lineTo(curX, curY);
				else ctx.bezierCurveTo(outX, outY, inX, inY, curX, curY);
			}
			prevX = curX;
			prevY = curY;
			if (matrix) {
				outX = coords[4];
				outY = coords[5];
			} else {
				handle = segment._handleOut;
				outX = prevX + handle._x;
				outY = prevY + handle._y;
			}
		}
		for (let i = 0; i < length; i++) drawSegment(segments[i]);
		if (path._closed && length > 0) drawSegment(segments[0]);
	}

//#endregion
//#region src/path/smooth.ts
	function simplifyPath(path, options) {
		const opts = typeof options === "number" ? { tolerance: options } : options ?? {};
		const segments = path._segments;
		const { length } = segments;
		if (!length) return false;
		const { fitted, from, to, loop } = fitRange(getSegmentValues(path), path._closed, {
			tolerance: opts.tolerance,
			...getIndices(path, opts)
		});
		const created = fitted.map(([point, handleIn, handleOut]) => new Segment(point, handleIn, handleOut));
		const first = segments[from < 0 ? from + length : from];
		const last = segments[to];
		if (loop || !first.previous && !last.next) path.segments = created;
		else {
			const { fullySelected } = path;
			if (from < 0) {
				path.removeSegments(from + length);
				path.removeSegments(0, to + 1);
				path.addSegments(created);
			} else {
				path.removeSegments(from, to + 1);
				path.insertSegments(from, created);
			}
			if (fullySelected) path.fullySelected = true;
		}
		return true;
	}
	function smoothPath(path, options) {
		const opts = options ?? {};
		const segments = path._segments;
		const { length } = segments;
		if (length) {
			const indices = getIndices(path, opts);
			const smoothed = smoothSegments(getSegmentValues(path), path._closed, {
				type: opts.type,
				factor: opts.factor,
				...indices
			});
			const { from, to } = getRange(length, path._closed, indices.from, indices.to);
			for (let i = from; i <= to; i++) {
				const index = i < 0 ? i + length : i;
				const [, handleIn, handleOut] = smoothed[index];
				const segment = segments[index];
				segment.handleIn = handleIn;
				segment.handleOut = handleOut;
			}
		}
	}
	function getIndices(path, { from, to }) {
		const getIndex = (value, isEnd) => {
			const index = value?.index;
			if (index == null) return typeof value === "number" ? value : void 0;
			const owner = value.path;
			if (owner && owner !== path) throw new Error(`${value.className} ${index} of ${owner} is not part of ${path}`);
			return isEnd && value instanceof Curve ? index + 1 : index;
		};
		return {
			from: getIndex(from, false),
			to: getIndex(to, true)
		};
	}

//#endregion
//#region src/path/values.ts
	function getSegmentValues(path) {
		return path._segments.map(({ _point, _handleIn, _handleOut }) => [
			[_point._x, _point._y],
			[_handleIn._x, _handleIn._y],
			[_handleOut._x, _handleOut._y]
		]);
	}
	function getPathValues(path) {
		return {
			closed: path._closed,
			segments: getSegmentValues(path)
		};
	}
	function getRegion(item) {
		return {
			fillRule: item.fillRule,
			paths: item._getPaths().map(getPathValues)
		};
	}
	function createPathItem({ paths, fillRule }) {
		const create = ({ segments, closed }) => new Path({
			segments,
			closed,
			insert: false
		});
		const item = paths.length === 1 ? create(paths[0]) : new CompoundPath({
			children: paths.map(create),
			insert: false
		});
		item.fillRule = fillRule;
		return item;
	}

//#endregion
//#region src/path/crossing.ts
	const lengthFraction = 1 / 32;
	function isCrossing(location) {
		const inter = location._intersection;
		if (!inter) return false;
		const t1 = location.time;
		const t2 = inter.time;
		const tMin = CURVETIME_EPSILON;
		const tMax = 1 - tMin;
		const t1Inside = t1 >= tMin && t1 <= tMax;
		const t2Inside = t2 >= tMin && t2 <= tMax;
		if (t1Inside && t2Inside) return !location.isTouching();
		let c2 = location.curve;
		const c1 = c2 && t1 < tMin ? c2.previous : c2;
		let c4 = inter.curve;
		const c3 = c4 && t2 < tMin ? c4.previous : c4;
		if (t1 > tMax) c2 = c2.next;
		if (t2 > tMax) c4 = c4.next;
		if (!c1 || !c2 || !c3 || !c4) return false;
		const offsets = [];
		function addOffsets(curve, end) {
			const v = curve.values;
			const roots = classifyCurve(v).roots ?? getCurvePeaks(v);
			const count = roots.length;
			const offset = getCurveLength(v, end && count ? roots[count - 1] : 0, !end && count ? roots[0] : 1);
			offsets.push(count ? offset : offset * lengthFraction);
		}
		function isInRange(angle, min, max) {
			return min < max ? angle > min && angle < max : angle > min || angle < max;
		}
		if (!t1Inside) {
			addOffsets(c1, true);
			addOffsets(c2, false);
		}
		if (!t2Inside) {
			addOffsets(c3, true);
			addOffsets(c4, false);
		}
		const pt = location.point;
		const offset = Math.min(...offsets);
		const v2 = t1Inside ? getCurveTangent(c2.values, t1) : c2.getPointAt(offset).subtract(pt);
		const v1 = t1Inside ? v2.negate() : c1.getPointAt(-offset).subtract(pt);
		const v4 = t2Inside ? getCurveTangent(c4.values, t2) : c4.getPointAt(offset).subtract(pt);
		const v3 = t2Inside ? v4.negate() : c3.getPointAt(-offset).subtract(pt);
		const a1 = v1.angle;
		const a2 = v2.angle;
		const a3 = v3.angle;
		const a4 = v4.angle;
		return !!(t1Inside ? isInRange(a1, a3, a4) !== isInRange(a2, a3, a4) && isInRange(a1, a4, a3) !== isInRange(a2, a4, a3) : isInRange(a3, a1, a2) !== isInRange(a4, a1, a2) && isInRange(a3, a2, a1) !== isInRange(a4, a2, a1));
	}

//#endregion
//#region src/path/PathFlattener.ts
	const defaultFlatness = .25;
	const defaultRecursion = 32;
	/**
	* @private
	*/
	var PathFlattener = class extends Base {
		#curves;
		parts;
		length;
		#index;
		/**
		* Creates a path flattener for the given path. The flattener converts
		* curves into a sequence of straight lines by the use of curve-subdivision
		* with an allowed maximum error to create a lookup table that maps curve-
		* time to path offsets, and can be used for efficient iteration over the
		* full length of the path, and getting points / tangents / normals and
		* curvature in path offset space.
		*
		* @param path the path to create the flattener for
		* @param [flatness=0.25] the maximum error allowed for the
		*     straight lines to deviate from the original curves
		* @param [maxRecursion=32] the maximum amount of recursion in
		*     curve subdivision when mapping offsets to curve parameters
		* @param [ignoreStraight=false] if only interested in the result
		*     of the sub-division (e.g. for path flattening), passing `true` will
		*     protect straight curves from being subdivided for curve-time
		*     translation
		* @param [matrix] the matrix by which to transform the path's
		*     coordinates without modifying the actual path.
		* @return the newly created path flattener
		*/
		constructor(path, flatness, maxRecursion, ignoreStraight, matrix) {
			super();
			const curves = [];
			const parts = [];
			let length = 0;
			const minSpan = 1 / (maxRecursion || defaultRecursion);
			const segments = path._segments;
			let segment1 = segments[0];
			let segment2;
			function addCurve(segment1, segment2) {
				const curve = getCurveValues(segment1, segment2, matrix);
				curves.push(curve);
				computeParts(curve, segment1._index, 0, 1);
			}
			function computeParts(curve, index, t1, t2) {
				if (t2 - t1 > minSpan && !(ignoreStraight && isStraightCurve(curve)) && !isFlatCurve(curve, flatness || defaultFlatness)) {
					const halves = subdivideCurve(curve, .5);
					const tMid = (t1 + t2) / 2;
					computeParts(halves[0], index, t1, tMid);
					computeParts(halves[1], index, tMid, t2);
				} else {
					const dx = curve[6] - curve[0];
					const dy = curve[7] - curve[1];
					const distance = Math.sqrt(dx * dx + dy * dy);
					if (distance > 0) {
						length += distance;
						parts.push({
							offset: length,
							curve,
							index,
							time: t2,
							isStraight: isStraightCurve(curve)
						});
					}
				}
			}
			for (let i = 1, l = segments.length; i < l; i++) {
				segment2 = segments[i];
				addCurve(segment1, segment2);
				segment1 = segment2;
			}
			if (path._closed) addCurve(segment2 || segment1, segments[0]);
			this.#curves = curves;
			this.parts = parts;
			this.length = length;
			this.#index = 0;
		}
		#get(offset) {
			const { parts } = this;
			const { length } = parts;
			let i;
			let j = this.#index;
			for (;;) {
				i = j;
				if (!j || parts[--j].offset < offset) break;
			}
			for (; i < length; i++) {
				const part = parts[i];
				if (part.offset >= offset) {
					this.#index = i;
					const previous = parts[i - 1];
					const previousTime = previous?.index === part.index ? previous.time : 0;
					const previousOffset = previous?.offset ?? 0;
					let factor = (offset - previousOffset) / (part.offset - previousOffset);
					if (part.isStraight) {
						const v = part.curve;
						factor = getCurveTimeOf(v, new Point(v[0] + (v[6] - v[0]) * factor, v[1] + (v[7] - v[1]) * factor));
					}
					return {
						index: part.index,
						time: previousTime + (part.time - previousTime) * factor
					};
				}
			}
			return {
				index: parts[length - 1].index,
				time: 1
			};
		}
		getPointAt(offset) {
			return this.#evaluate(offset, getCurvePoint);
		}
		getTangentAt(offset) {
			return this.#evaluate(offset, getCurveTangent);
		}
		getNormalAt(offset) {
			return this.#evaluate(offset, getCurveNormal);
		}
		getWeightedTangentAt(offset) {
			return this.#evaluate(offset, getWeightedCurveTangent);
		}
		getWeightedNormalAt(offset) {
			return this.#evaluate(offset, getWeightedCurveNormal);
		}
		getCurvatureAt(offset) {
			return this.#evaluate(offset, getCurvature);
		}
		#evaluate(offset, evaluate) {
			const { index, time } = this.#get(offset);
			return evaluate(this.#curves[index], time);
		}
		static {
			registerClasses$1({ PathFlattener: this });
		}
	};

//#endregion
//#region src/text/TextItem.ts
	const thicknessDivisor = 15;
	const underlineDivisor = 8;
	const strikethroughRise = .3;
	/**
	* The TextItem type allows you to create typography. Its functionality is
	* inherited by different text item types such as {@link PointText},
	* {@link PathText} and {@link AreaText}. They each add a layer of
	* functionality that is unique to their type, but share the underlying
	* properties and functions that they inherit from TextItem.
	*/
	var TextItem = class extends Item {
		_initializeContent(project) {
			this._story = new TextStory([this]);
			super._initializeContent(project);
		}
		_serialize(options, dictionary) {
			const json = super._serialize(options, dictionary);
			const props = json[1];
			const story = this._story;
			const content = story._content;
			const runs = story._getRuns();
			const paragraphs = story._paragraphs;
			const keys = story._paragraphKeys;
			const itemKeys = story._itemKeys;
			function serializeValue(json, style, key) {
				const value = style._get(key);
				if (value !== void 0 && !equals(value, style._defaults[key])) json[key] = serialize(value, options, false, dictionary);
			}
			if (runs.length > 1) {
				props.runs = runs.map((run) => {
					const { style } = run;
					const values = style._values;
					const json = { content: content.slice(run.start, run.end) };
					for (const key in style._defaults) if (key in values && !(key in keys || key in itemKeys)) serializeValue(json, style, key);
					return json;
				});
				delete props.content;
			}
			if (paragraphs.some((style) => !style.equals(paragraphs[0]))) props.paragraphs = paragraphs.map((style) => {
				const json = {};
				for (const key in keys) serializeValue(json, style, key);
				return json;
			});
			return json;
		}
		_equals(item) {
			const story1 = this._story;
			const story2 = item._story;
			const runs1 = story1._getRuns();
			const runs2 = story2._getRuns();
			const paragraphs1 = story1._paragraphs;
			const paragraphs2 = story2._paragraphs;
			return story1._content === story2._content && runs1.length === runs2.length && runs1.every((run, i) => {
				const other = runs2[i];
				return run.end === other.end && run.style.equals(other.style);
			}) && paragraphs1.length === paragraphs2.length && paragraphs1.every((style, i) => style.equals(paragraphs2[i]));
		}
		_changed(flags) {
			super._changed(flags);
			if (flags & (ChangeFlag.GEOMETRY | ChangeFlag.STYLE)) {
				this._layout = this._fontMetrics = null;
				const next = this.nextTextItem;
				if (next) next._changed(Change.GEOMETRY);
			}
		}
		copyContent(source) {
			super.copyContent(source);
			this._story = source._story._clone([this]);
			this._orientation = source._orientation;
			for (const name in this._layoutFields) {
				const key = `_${name}`;
				this[key] = source[key];
			}
			this._changed(Change.CONTENT);
		}
		_getStyleDefaults() {
			return textStyleDefaults;
		}
		_getStyles(style, key) {
			const story = this._story;
			return !(key in story._itemKeys) ? key in story._paragraphKeys ? story._paragraphs : story._runs.map((run) => run.style) : null;
		}
		/**
		* The direction the text's lines run in: `'horizontal'`, or `'vertical'`
		* from top to bottom, with the lines from right to left.
		*
		* @values 'horizontal', 'vertical'
		* @default 'horizontal'
		*/
		get orientation() {
			return this._orientation;
		}
		set orientation(orientation) {
			if (orientation !== this._orientation) {
				this._orientation = orientation;
				this._changed(Change.GEOMETRY);
			}
		}
		/**
		* The path that the text flows in ({@link AreaText}) or along
		* ({@link PathText}). It guides the text and isn't drawn itself.
		*/
		get textPath() {
			return this._children && this._children[0] || null;
		}
		set textPath(path) {
			this.removeChildren();
			if (path) this.addChild(path);
			this._changed(Change.GEOMETRY);
		}
		get children() {
			return null;
		}
		set children(items) {
			super.children = items;
		}
		get firstChild() {
			return null;
		}
		get lastChild() {
			return null;
		}
		_hitTestChildren() {
			return null;
		}
		/**
		* {@grouptitle Linking}
		*
		* The story the text item shows: the text of all the text items linked
		* with it.
		*/
		get story() {
			return this._story;
		}
		/**
		* Links the text item `next` after this one, so the story flows on into
		* it. Its own story joins the end of this one.
		*
		* @param next the text item to link
		* @return {@true if the text item was linked}
		*/
		link(next) {
			const story = this._story;
			const other = next._story;
			if (other === story) return false;
			const items = story._items;
			const joined = other._items;
			story._append(other);
			items.splice(items.indexOf(this) + 1, 0, ...joined);
			for (let i = 0, l = joined.length; i < l; i++) joined[i]._story = story;
			story._changed(Change.CONTENT);
			return true;
		}
		/**
		* Checks whether the text item is linked with others.
		*
		* @return {@true if the text item is linked with others}
		*/
		isLinked() {
			return this._story._items.length > 1;
		}
		/**
		* Unlinks the text item: `'both'` takes it out of its story, which flows
		* on through the others, `'before'` and `'after'` break the story into
		* two there.
		*
		* @param [which='both'] `'both'`, `'before'` or `'after'`
		* @return {@true if the text item was unlinked}
		*/
		unlink(which) {
			const story = this._story;
			const items = story._items;
			const index = items.indexOf(this);
			which ||= "both";
			if (items.length > 1 && !(which === "before" && index === 0 || which === "after" && index === items.length - 1)) {
				if (which === "both") {
					const start = this.visibleRange._start;
					const own = new TextStory([this]);
					own._runs[0].style = new Style(story._getRangeStyles("fontSize", start, start)[0], own);
					items.splice(index, 1);
					this._story = own;
					story._changed(Change.CONTENT);
					this._changed(Change.CONTENT);
				} else {
					const at = which === "before" ? index : index + 1;
					const start = items[at].visibleRange._start;
					const moved = items.splice(at, items.length - at);
					const rest = story._extract(start, moved);
					for (let i = 0, l = moved.length; i < l; i++) moved[i]._story = rest;
					story._changed(Change.CONTENT);
					rest._changed(Change.CONTENT);
				}
				return true;
			}
			return false;
		}
		/**
		* The text item after this one in its story, if any.
		*/
		get nextTextItem() {
			const items = this._story._items;
			return items[items.indexOf(this) + 1] ?? null;
		}
		/**
		* The text item before this one in its story, if any.
		*/
		get previousTextItem() {
			const items = this._story._items;
			return items[items.indexOf(this) - 1] ?? null;
		}
		/**
		* The range of the story that this text item shows, as its layout flows
		* the story through the linked text items: without the overflow, and
		* without what the ones before it show.
		*/
		get visibleRange() {
			const [start, end] = this._getVisibleRange();
			return new TextRange(this._story, start, end);
		}
		_getVisibleRange() {
			this._getLayout();
			return [this._getStart(), this._visibleEnd];
		}
		_getLayout() {
			return this._layout ??= this._project?._hosting?.layOut(this) ?? this._layOut();
		}
		_layOut() {
			return [];
		}
		_getStart() {
			return this.previousTextItem?._getVisibleRange()[1] ?? 0;
		}
		isEmpty() {
			return !this._story._content;
		}
		/**
		* The lines of the text, as its layout breaks them: each a range of its
		* story, with its `baseline`, a {@link Line} along it, and its `bounds`,
		* in the text item's own coordinates. A {@link PathText}'s one line
		* follows its path: these describe it laid out straight.
		*/
		get lines() {
			const story = this._story;
			return this._getLayout().map((line) => {
				const range = new TextRange(story, line.start, line.end);
				range.baseline = new Line(new Point(line.x, line.y), new Point(line.x + line.width, line.y));
				range.bounds = getTextBox(line, line.x, line.y);
				return range;
			});
		}
		_drawGeometry(ctx, matrix) {
			drawRectangle(ctx, this.internalBounds, matrix);
		}
		_draw(ctx, param, viewMatrix) {
			if (this._story._content) {
				const story = this._story;
				const lines = this._getLayout();
				let paragraph = null;
				const scale = !this._style.strokeScaling && viewMatrix._getMeanScale();
				ctx.textAlign = "left";
				for (let i = 0, l = lines.length; i < l; i++) {
					const line = lines[i];
					const { pieces } = line;
					if (!paragraph || line.start > paragraph.end) {
						paragraph = story._getParagraph(line.start);
						const { direction } = paragraph.style;
						if (ctx.direction !== direction) ctx.direction = direction;
					}
					for (let j = 0, m = pieces.length; j < m; j++) {
						const piece = pieces[j];
						const { style, size } = piece;
						const hasFill = style.hasFill();
						const hasStroke = style.hasStroke();
						const isStrokeFirst = hasStroke && style.paintOrder === "stroke";
						let x = piece.dx || 0;
						setStyles(this, ctx, param, viewMatrix, null, style);
						if (hasStroke && scale) {
							ctx.lineWidth /= scale;
							ctx.setLineDash(ctx.getLineDash().map((dash) => dash / scale));
							ctx.lineDashOffset /= scale;
						}
						ctx.save();
						ctx.translate(piece.x, line.y + piece.y);
						if (piece.rotation) ctx.rotate(piece.rotation * Math.PI / 180);
						if (hasFill) {
							const thickness = size / thicknessDivisor;
							if (style.underline) ctx.fillRect(x, size / underlineDivisor, piece.width, thickness);
							if (style.strikethrough) ctx.fillRect(x, -size * strikethroughRise, piece.width, thickness);
						}
						ctx.scale(piece.scale.x, piece.scale.y);
						x /= piece.scale.x;
						ctx.font = piece.font;
						ctx.letterSpacing = piece.tracking;
						if (isStrokeFirst) {
							ctx.strokeText(piece.content, x, 0);
							ctx.shadowColor = "rgba(0,0,0,0)";
						}
						if (hasFill) {
							ctx.fillText(piece.content, x, 0);
							ctx.shadowColor = "rgba(0,0,0,0)";
						}
						if (hasStroke && !isStrokeFirst) ctx.strokeText(piece.content, x, 0);
						ctx.restore();
					}
				}
			}
		}
		_hitTestSelf(point, options) {
			if (options.fill) {
				const lines = this._getLayout();
				for (let i = 0, l = lines.length; i < l; i++) {
					const line = lines[i];
					const { pieces } = line;
					for (let j = 0, m = pieces.length; j < m; j++) {
						const piece = pieces[j];
						const local = point.subtract(piece.x, line.y + piece.y).rotate(-piece.rotation);
						const { left, top, right, bottom } = getTextBox(piece, piece.dx || 0, 0);
						const closest = local.clamp(new Point(left, top), new Point(right, bottom));
						if (piece.style.fillColor) {
							if (local.subtract(closest).divide(options._tolerancePadding).length <= 1) return new HitResult("fill", this);
						}
					}
				}
			}
			return null;
		}
		/**
		* {@grouptitle Content}
		*
		* The text of the item's story, see {@link TextStory#content}.
		*/
		get content() {
			return this._story.content;
		}
		set content(content) {
			this._story.content = content;
		}
		/**
		* Replaces the content from `start` to `end` of the item's story, see
		* {@link TextStory#replace(content, start, end)}.
		*
		* @param content the new content
		* @param start the index of the first character to replace
		* @param end the index after the last character to replace
		*/
		replace(content, start, end) {
			this._story.replace(content, start, end);
		}
		/**
		* Returns the range of the item's story from `start` to `end`.
		*
		* @param start the index of its first character
		* @param end the index after its last character
		* @return the range of the item's story
		*/
		getRange(start, end) {
			return this._story.getRange(start, end);
		}
		/**
		* The runs of the item's story, see {@link TextStory#runs}.
		*/
		get runs() {
			return this._story.runs;
		}
		set runs(runs) {
			this._story.runs = runs;
		}
		/**
		* The paragraphs of the item's story, see {@link TextStory#paragraphs}.
		*/
		get paragraphs() {
			return this._story.paragraphs;
		}
		set paragraphs(paragraphs) {
			this._story.paragraphs = paragraphs;
		}
		/**
		* The words of the item's story, see {@link TextStory#words}.
		*/
		get words() {
			return this._story.words;
		}
		/**
		* The letters of the item's story, see {@link TextStory#letters}.
		*/
		get letters() {
			return this._story.letters;
		}
		_setLayoutField(key, value) {
			this[key] = value;
			this._changed(Change.GEOMETRY);
		}
		static {
			registerClasses$1({ TextItem: this });
			Object.assign(this.prototype, {
				_applyMatrix: false,
				_canApplyMatrix: false,
				_serializeFields: {
					...Item.prototype._serializeFields,
					content: null,
					orientation: "horizontal"
				},
				_prioritize: [
					"applyMatrix",
					"content",
					"runs"
				],
				_orientation: "horizontal",
				_boundsOptions: { handle: false }
			});
		}
	};
	function defineLayoutFields(ctor, fields) {
		const proto = ctor.prototype;
		for (const [name, value] of Object.entries(fields)) proto[`_${name}`] = value;
		proto._layoutFields = fields;
		proto._serializeFields = {
			...TextItem.prototype._serializeFields,
			textPath: null,
			...fields
		};
	}

//#endregion
//#region src/text/measure.ts
	function getPixelSize(view, size) {
		return measure(view, `${size} serif`, (ctx) => parseFloat(ctx.font), parseFloat(size));
	}
	function getTextWidth(view, font, text, letterSpacing, direction) {
		return measure(view, font, (ctx) => {
			ctx.letterSpacing = letterSpacing;
			ctx.direction = direction || "ltr";
			return ctx.measureText(text).width;
		}, 0);
	}
	function getFontMetrics(view, font) {
		return measure(view, font, (ctx) => {
			const measured = ctx.measureText("H");
			const [ascent, descent] = measured.fontBoundingBoxAscent !== void 0 ? [measured.fontBoundingBoxAscent, measured.fontBoundingBoxDescent] : [measured.emHeightAscent, measured.emHeightDescent];
			return ascent !== void 0 ? {
				ascent,
				descent
			} : null;
		}, null);
	}
	function measure(view, font, callback, fallback) {
		const ctx = view._context ?? getContext({
			width: 1,
			height: 1
		});
		if (ctx) {
			ctx.save();
			ctx.font = font;
			const result = callback(ctx);
			ctx.restore();
			if (ctx !== view._context) releaseCanvas(ctx);
			return result;
		} else return fallback;
	}

//#endregion
//#region src/text/layout.ts
	function measureLine(item, start, end, direction, byLetter) {
		const { view } = item;
		const story = item._story;
		const content = story._content;
		const runs = story._runs;
		let letters = null;
		let index = 0;
		const pieces = [];
		let total = 0;
		let lineHeight = 0;
		let ascent = 0;
		let descent = 0;
		let group = "";
		let groupWidth = 0;
		let previous = null;
		function advance(piece, text) {
			if (!(previous?.font === piece.font && previous.tracking === piece.tracking && previous.scale.equals(piece.scale) && previous.y === piece.y)) {
				group = "";
				groupWidth = 0;
			}
			const before = groupWidth;
			group += text;
			groupWidth = getTextWidth(view, piece.font, group, piece.tracking, direction) * piece.scale.x;
			return groupWidth - before;
		}
		function add(piece, text, from, to, extra) {
			const shown = piece.isUppercase ? text.toUpperCase() : text;
			const width = advance(piece, shown) + extra;
			pieces.push(previous = {
				...piece,
				content: shown,
				start: from,
				end: to,
				x: total,
				width
			});
			total += width;
		}
		for (let i = 0, l = runs.length, pos = 0; i < l; i++) {
			const run = runs[i];
			const next = pos + run.length;
			const from = Math.max(pos, start);
			const to = Math.min(next, end);
			if (from < to || start === end && from === to && !lineHeight) {
				const { style } = run;
				const piece = getTextSetting(item, style);
				const kerning = style.letterKerning;
				if (byLetter || kerning != null || piece.rotation) {
					letters ??= story._getLetters();
					while (index < letters.length && letters[index]._start < to) {
						const letter = letters[index++];
						if (letter._start >= from) {
							if (kerning != null) previous = null;
							add(piece, letter.content, letter._start, letter._end, (kerning || 0) / 1e3 * piece.size);
						}
					}
				} else add(piece, content.slice(from, to), from, to, 0);
				lineHeight = Math.max(lineHeight, piece.lineHeight);
				ascent = Math.max(ascent, piece.ascent - piece.y);
				descent = Math.max(descent, piece.descent + piece.y);
			}
			pos = next;
		}
		return {
			pieces,
			start,
			end,
			x: 0,
			y: 0,
			width: total,
			lineHeight,
			ascent,
			descent
		};
	}
	const fallbackAscent = .75;
	const fallbackDescent = .25;
	function getTextSetting(item, style) {
		const size = style._getFontSize();
		const font = style._getCanvasFont();
		const position = style.baselinePosition;
		const scale = Point.coerce(style.letterScaling);
		const cache = item._fontMetrics ??= {};
		const metrics = cache[font] || (cache[font] = getFontMetrics(item.view, font) || {
			ascent: fallbackAscent * size,
			descent: fallbackDescent * size
		});
		return {
			style,
			font,
			tracking: style._getCanvasLetterSpacing(),
			size,
			ascent: metrics.ascent * scale.y,
			descent: metrics.descent * scale.y,
			lineHeight: style._getLineHeight(),
			y: -style.baselineShift - (position === "subscript" ? -1 : 1) * size * baselinePositions[position].position,
			scale,
			rotation: style.letterRotation,
			isUppercase: style.letterCase === "uppercase"
		};
	}
	function getTextBox(entry, x, y) {
		const leading = (entry.lineHeight - entry.ascent - entry.descent) / 2;
		return new Rectangle(x, y - entry.ascent - leading, entry.width, entry.lineHeight);
	}
	function indentRoom(paragraph, isFirst, left, right) {
		const isRightToLeft = paragraph.direction === "rtl";
		const start = paragraph.indentStart + (isFirst ? paragraph.indentFirstLine : 0);
		const end = paragraph.indentEnd;
		return [left + (isRightToLeft ? end : start), right - (isRightToLeft ? start : end)];
	}
	function placeLine(item, line, paragraph, isLast, room) {
		const { justification, justificationLast, direction } = paragraph;
		const side = getJustificationSide(justification === "justify" && isLast && justificationLast !== "justify" ? justificationLast : justification, direction);
		const [left, right] = room;
		if (side === "justify") justifyLine(item, line, right - left, direction);
		if (direction === "rtl") mirrorPieces(line.pieces, line.width);
		shiftLine(line, side === "right" ? right - line.width : side === "center" ? (left + right - line.width) / 2 : left, 0);
	}
	function justifyLine(item, line, width, direction) {
		const { pieces } = line;
		const spaces = (item._story._content.slice(pieces.length ? pieces[0].start : 0, pieces.length ? pieces.at(-1).end : 0).match(/\s+/g) ?? []).length;
		if (spaces && width > line.width) {
			const extra = (width - line.width) / spaces;
			let moved = 0;
			const result = [];
			for (let i = 0, l = pieces.length; i < l; i++) {
				const piece = pieces[i];
				const parts = piece.content.split(/(\s+)/);
				let from = piece.start;
				let { x } = piece;
				if (parts.length === 1) result.push({
					...piece,
					x: x + moved
				});
				else for (let j = 0, m = parts.length; j < m; j++) {
					const part = parts[j];
					if (part) {
						const advance = measureLine(item, from, from + part.length, direction).width;
						if (/^\s+$/.test(part)) moved += extra;
						else result.push({
							...piece,
							content: part,
							start: from,
							end: from + part.length,
							x: x + moved,
							width: advance
						});
						x += advance;
						from += part.length;
					}
				}
			}
			line.pieces = result;
			line.width = width;
		}
	}
	function mirrorPieces(pieces, width) {
		for (let i = 0, l = pieces.length; i < l; i++) {
			const piece = pieces[i];
			piece.x = width - piece.x - piece.width;
		}
	}
	function shiftLine(line, x, y) {
		const { pieces } = line;
		line.x = (line.x || 0) + x;
		line.y += y;
		for (let i = 0, l = pieces.length; i < l; i++) pieces[i].x += x;
	}
	function getJustificationSide(justification, direction) {
		const isRightToLeft = direction === "rtl";
		return justification === "start" ? isRightToLeft ? "right" : "left" : justification === "end" ? isRightToLeft ? "left" : "right" : justification;
	}

//#endregion
//#region src/text/areaLayout.ts
	const balancePrecision = .5;
	const alignPrecision = .01;
	function layOutArea(areaText) {
		const story = areaText._story;
		const content = story._content;
		const regions = getRegions(areaText);
		const wraps = getTextWraps(areaText);
		const offsets = regions.map(() => 0);
		let state;
		const lay = (getCut) => {
			let { pos, region, y } = state;
			const paragraph = story._getParagraph(pos);
			const { style } = paragraph;
			let space = pos === paragraph.start && y !== null ? Math.max(state.spaceAfter, style.spaceBefore) : 0;
			const result = [];
			let isComplete = false;
			while (regions[region]) {
				const bounds = regions[region];
				const next = measureLine(areaText, pos, Math.min(pos + 1, paragraph.end), style.direction);
				const baseline = y === null ? bounds.top + offsets[region] + next.ascent : y + next.lineHeight + space;
				if (!next.lineHeight || next.lineHeight < 0) break;
				if (baseline + next.descent > bounds.bottom) {
					region++;
					y = null;
					continue;
				}
				const spans = getSpans(areaText, bounds, baseline, next, wraps);
				if (style.direction === "rtl") spans.reverse();
				for (let i = 0, l = spans.length; i < l && !isComplete; i++) {
					const span = spans[i];
					const line = breakLine(areaText, pos, paragraph, pos === paragraph.start, span, getCut?.(result.length) ?? 0, span[1] - span[0] >= bounds.width - GEOMETRIC_EPSILON);
					if (line) {
						line.y = baseline;
						line.region = region;
						result.push(line);
						pos = line.end;
						isComplete = pos === paragraph.end;
					}
				}
				y = baseline;
				space = 0;
				if (isComplete) break;
			}
			return {
				lines: result,
				paragraph: style,
				isComplete,
				state: {
					pos,
					region,
					y,
					spaceAfter: style.spaceAfter
				}
			};
		};
		const search = (high, precision, isAbove) => {
			let low = 0;
			while (high - low > precision) {
				const value = (low + high) / 2;
				if (isAbove(value)) high = value;
				else low = value;
			}
			return [low, high];
		};
		const keeps = (attempt, count) => attempt.isComplete && attempt.lines.length === count;
		const balance = (count, from) => {
			const cutFrom = (cut) => (index) => index >= from ? cut : 0;
			const widest = regions.reduce((width, bounds) => Math.max(width, bounds.width), 0);
			const [cut] = search(widest, balancePrecision, (cut) => !keeps(lay(cutFrom(cut)), count));
			return cut > 0 && lay(cutFrom(cut));
		};
		const layAll = () => {
			const layout = [];
			let match;
			state = {
				pos: areaText._getStart(),
				region: 0,
				y: null,
				spaceAfter: 0
			};
			do {
				let result = lay();
				const { lines } = result;
				const count = lines.length;
				const wrap = result.paragraph.lineWrap;
				if (result.isComplete && count > 1) {
					if (wrap === "balance") result = balance(count, 0) || result;
					else if (wrap === "paragraph" && lines[count - 1].width < lines[count - 2].width / 3) result = balance(count, Math.max(0, count - 4)) || result;
				}
				layout.push(...result.lines);
				state = result.state;
				match = result.isComplete && /^(\r\n|\n|\r)/.exec(content.slice(state.pos));
				if (match) state.pos += match[0].length;
			} while (match);
			return layout;
		};
		const getLast = (layout, region) => {
			for (let i = layout.length - 1; i >= 0; i--) {
				const line = layout[i];
				if (line.region === region) return {
					line,
					free: regions[region].bottom - line.y - line.descent
				};
			}
			return null;
		};
		let layout = layAll();
		const align = areaText._verticalAlign;
		if (align !== "top") for (let r = 0, l = regions.length; r < l; r++) {
			const last = getLast(layout, r);
			if (last && last.free > 0) {
				const { end } = last.line;
				const getExcess = (offset) => {
					offsets[r] = offset;
					const moved = getLast(layAll(), r);
					return moved?.line.end === end ? moved.free - (align === "center" ? offset : 0) : null;
				};
				const excess = getExcess(align === "center" ? last.free / 2 : last.free);
				if (excess === null || Math.abs(excess) > alignPrecision) offsets[r] = search(last.free, alignPrecision, (offset) => {
					const excess = getExcess(offset);
					return excess === null || excess < 0;
				})[0];
				layout = layAll();
			}
		}
		areaText._visibleEnd = state.pos;
		return layout;
	}
	function getRegions(areaText) {
		const path = areaText.textPath;
		const regions = [];
		if (path) {
			const bounds = path.bounds.expand(-2 * areaText._inset);
			const gutter = areaText._gutter;
			const rows = Math.max(1, areaText._rows);
			const columns = Math.max(1, areaText._columns);
			const width = (bounds.width - gutter * (columns - 1)) / columns;
			const height = (bounds.height - gutter * (rows - 1)) / rows;
			for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) regions.push(new Rectangle(bounds.x + column * (width + gutter), bounds.y + row * (height + gutter), width, height));
		}
		return regions;
	}
	function getSpans(areaText, region, baseline, line, wraps) {
		const top = baseline - line.ascent;
		const bottom = baseline + line.descent;
		const middle = (top + bottom) / 2;
		const unite = (stretches1, stretches2) => {
			const all = stretches1.concat(stretches2).sort((a, b) => a[0] - b[0]);
			const result = [];
			for (let i = 0, l = all.length; i < l; i++) {
				const last = result.at(-1);
				const stretch = all[i];
				if (last && stretch[0] <= last[1]) last[1] = Math.max(last[1], stretch[1]);
				else result.push(stretch.slice());
			}
			return result;
		};
		const intersect = (stretches1, stretches2) => {
			const result = [];
			for (let i = 0, l = stretches1.length; i < l; i++) for (let j = 0, m = stretches2.length; j < m; j++) {
				const left = Math.max(stretches1[i][0], stretches2[j][0]);
				const right = Math.min(stretches1[i][1], stretches2[j][1]);
				if (right > left) result.push([left, right]);
			}
			return result;
		};
		const subtract = (stretches1, stretches2) => intersect(stretches1, stretches2.reduce((outside, stretch) => {
			const last = outside.pop();
			return outside.concat([[last[0], stretch[0]], [stretch[1], last[1]]]);
		}, [[-Infinity, Infinity]]));
		const inside = (paths, y) => {
			const stretches = [];
			for (let i = 0, l = paths.length; i < l; i++) {
				const path = paths[i];
				const { bounds } = path;
				const xs = path.getIntersections(Path.line({
					from: [bounds.left - 1, y],
					to: [bounds.right + 1, y],
					insert: false
				})).map((location) => location.point.x).sort((a, b) => a - b);
				for (let j = 0; j + 1 < xs.length; j += 2) stretches.push([xs[j], xs[j + 1]]);
			}
			return unite(stretches, []);
		};
		let spans = [
			top,
			middle,
			bottom
		].reduce((spans, y) => intersect(spans, inside([areaText.textPath], y)), [[region.left, region.right]]);
		for (let i = 0, l = wraps.length; i < l; i++) {
			const { offset, invert, paths } = wraps[i];
			const covered = [
				top - offset,
				top,
				middle,
				bottom,
				bottom + offset
			].reduce((covered, y) => {
				const stretches = inside(paths, y);
				return covered ? invert ? intersect(covered, stretches) : unite(covered, stretches) : stretches;
			}, null).map((stretch) => invert ? [stretch[0] + offset, stretch[1] - offset] : [stretch[0] - offset, stretch[1] + offset]);
			spans = invert ? intersect(spans, covered) : subtract(spans, unite(covered, []));
		}
		return spans;
	}
	function getTextWraps(areaText) {
		const { layer } = areaText;
		const items = layer?._textWrapItems;
		const toText = areaText._getGlobalMatrix(true).inverted();
		const wraps = [];
		const isShown = (item) => {
			for (; item && item !== layer; item = item._parent) if (!item._visible) return false;
			return true;
		};
		const getOutline = (item, paths) => {
			const matrix = toText.appended(item._parent._getGlobalMatrix(true));
			if (item instanceof PathItem) {
				const path = item.clone({
					insert: false,
					deep: true
				});
				path.transform(matrix);
				paths.push(path);
			} else if (item instanceof Group) {
				const clipItem = item._getClipItem();
				const children = clipItem ? [clipItem] : item._children;
				for (let i = 0, l = children.length; i < l; i++) if (children[i]._visible) getOutline(children[i], paths);
			} else paths.push(Path.rectangle({
				rectangle: item.getBounds(matrix),
				insert: false
			}));
			return paths;
		};
		for (const id in items) {
			const item = items[id];
			if (item !== areaText && item.isAbove(areaText) && isShown(item)) wraps.push({
				paths: getOutline(item, []),
				...item._textWrap
			});
		}
		return wraps;
	}
	function breakLine(areaText, start, paragraph, isFirst, room, cut, canForce) {
		const content = areaText._story._content;
		const { style } = paragraph;
		const { direction } = style;
		const indented = indentRoom(style, isFirst, room[0], room[1]);
		const words = style.hyphenation === "none" ? /\S+\s*|\s+/g : /[^\s\u00ad]*\u00ad|\S+\s*|\s+/g;
		const text = content.slice(start, paragraph.end);
		const ends = [];
		let match;
		const measure = (end) => {
			const line = measureLine(areaText, start, start + content.slice(start, end).replace(/\s+$/, "").length, direction);
			if (content[end - 1] === "­") {
				const last = line.pieces.at(-1);
				const width = getTextWidth(areaText.view, last.font, "-", last.tracking, direction) * last.scale.x;
				line.pieces.push({
					...last,
					content: "-",
					start: end,
					end,
					x: last.x + last.width,
					width
				});
				line.width += width;
			}
			return line;
		};
		while (match = words.exec(text)) ends.push(start + match.index + match[0].length);
		const width = indented[1] - indented[0] - cut;
		const fits = (index) => measure(ends[index]).width <= width;
		let low = -1;
		let high = 0;
		while (high < ends.length && fits(high)) {
			low = high;
			high = 2 * high + 1;
		}
		high = Math.min(high, ends.length);
		while (high - low > 1) {
			const middle = low + high >> 1;
			if (fits(middle)) low = middle;
			else high = middle;
		}
		let end = low >= 0 ? ends[low] : start;
		if (end === start && ends.length) {
			if (!canForce) return null;
			end = ends[0];
		}
		const line = measure(end);
		placeLine(areaText, line, style, end === paragraph.end, indented);
		line.end = end;
		return line;
	}

//#endregion
//#region src/text/pathLayout.ts
	function layOutPath(pathText) {
		const path = pathText.textPath;
		const story = pathText._story;
		const start = pathText._getStart();
		const flatteners = (path?._getPaths() ?? []).map((child) => new PathFlattener(child, void 0, void 0, false, child === path ? path._matrix : path._matrix.appended(child._matrix)));
		const lengths = flatteners.map((flattener) => flattener.length);
		const length = lengths.reduce((sum, length) => sum + length, 0);
		const from = clamp(pathText._startOffset, 0, length);
		const to = pathText._endOffset == null ? length : clamp(pathText._endOffset, from, length);
		const spacing = pathText._spacing;
		const paragraph = story._getParagraph(start).style;
		const measured = measureLine(pathText, start, story._content.length, paragraph.direction, true);
		const letters = measured.pieces;
		const pieces = [];
		let width = 0;
		for (let i = 0, l = letters.length; i < l; i++) {
			const piece = letters[i];
			if (width + piece.width > to - from) break;
			piece.x = width;
			pieces.push(piece);
			width += piece.width + spacing;
		}
		width -= pieces.length ? spacing : 0;
		if (paragraph.direction === "rtl") mirrorPieces(pieces, width);
		const side = getJustificationSide(paragraph.justification, paragraph.direction);
		const offset = side === "right" ? to - width : side === "center" ? from + (to - from - width) / 2 : from;
		const alignment = pathText._alignment;
		const below = alignment === "ascender" ? measured.ascent : alignment === "descender" ? -measured.descent : alignment === "center" ? (measured.ascent - measured.descent) / 2 : 0;
		for (let i = 0, l = pieces.length; i < l; i++) {
			const piece = pieces[i];
			let middle = offset + piece.x + piece.width / 2;
			let index = 0;
			while (index < lengths.length - 1 && middle > lengths[index]) {
				middle -= lengths[index];
				index++;
			}
			const flattener = flatteners[index];
			const tangent = flattener.getTangentAt(middle).normalize();
			const point = flattener.getPointAt(middle).add(tangent.rotate(90).multiply(below + piece.y));
			piece.x = point.x;
			piece.y = point.y;
			piece.dx = -piece.width / 2;
			piece.rotation += tangent.angle;
		}
		pathText._visibleEnd = pieces.at(-1)?.end ?? start;
		return [Object.assign(measured, {
			pieces,
			end: pathText._visibleEnd,
			width
		})];
	}

//#endregion
//#region src/text/PointText.ts
/**
	* A PointText item represents a piece of typography in your Paper.js project
	* which starts from a certain point and extends by the amount of characters
	* contained in it.
	*/
	var PointText = class extends TextItem {
		static {
			registerClasses$1({ PointText: this });
		}
		constructor(arg) {
			const hasProps = isPlainObject(arg) && arg.x === void 0 && arg.y === void 0;
			super(hasProps ? arg : void 0, hasProps ? void 0 : Point.from(arg));
		}
		/**
		* The PointText's anchor point.
		*/
		get point() {
			const { x, y } = this._matrix.translation;
			return new LinkedPoint(x, y, this, "point");
		}
		set point(point) {
			this.translate(Point.from(point).subtract(this._matrix.translation));
		}
		_layOut() {
			const story = this._story;
			const { length } = story._content;
			const { paragraphs } = new TextRange(story, this._getStart(), length);
			const lines = [];
			let y = 0;
			let spaceAfter = 0;
			for (let i = 0, l = paragraphs.length; i < l; i++) {
				const range = paragraphs[i];
				const paragraph = story._getParagraph(range._start).style;
				const line = measureLine(this, range._start, range._end, paragraph.direction);
				if (i > 0) y += line.lineHeight + Math.max(spaceAfter, paragraph.spaceBefore);
				spaceAfter = paragraph.spaceAfter;
				line.y = y;
				placeLine(this, line, paragraph, true, indentRoom(paragraph, true, 0, 0));
				lines.push(line);
			}
			this._visibleEnd = length;
			return lines;
		}
		_getBounds(matrix, options) {
			const lines = this._getLayout();
			let rect = new Rectangle();
			let strokeWidth = 0;
			for (let i = 0, l = lines.length; i < l; i++) {
				const line = lines[i];
				const box = getTextBox(line, line.x, line.y);
				rect = i ? rect.unite(box) : box;
				for (let j = 0, m = line.pieces.length; j < m; j++) {
					const { style } = line.pieces[j];
					if (style.hasStroke()) strokeWidth = Math.max(strokeWidth, style.strokeWidth);
				}
			}
			if (options.stroke && strokeWidth) rect = rect.expand(strokeWidth);
			return matrix?._transformBounds(rect, rect) ?? rect;
		}
	};

//#endregion
//#region src/text/PathText.ts
	const fields$1 = {
		startOffset: 0,
		endOffset: null,
		alignment: "baseline",
		spacing: 0
	};
	/**
	* A PathText item represents text that runs along a path, its
	* {@link #textPath}, each letter turned to the path's direction where it
	* sits. On a compound path, the text runs along one of its paths after the
	* other. What doesn't fit between {@link #startOffset} and
	* {@link #endOffset} flows on into the next linked text item. When its first
	* paragraph runs right to left, its letters follow each other backwards
	* along the path. Each letter is drawn on its own, so scripts that join their
	* letters, as Arabic, lose their joined forms.
	*/
	var PathText = class extends TextItem {
		constructor(path, orientation) {
			super(isPlainObject(path) ? path : {
				textPath: path,
				orientation
			});
		}
		_initializeContent(project) {
			super._initializeContent(project);
			this._children = [];
		}
		_layOut() {
			return layOutPath(this);
		}
		_getBounds(matrix) {
			const { pieces } = this._getLayout()[0];
			let bounds = null;
			for (let i = 0, l = pieces.length; i < l; i++) {
				const piece = pieces[i];
				let rect = getTextBox(piece, piece.dx ?? 0, 0);
				const local = new Matrix().translate(piece.x, piece.y).rotate(piece.rotation);
				if (matrix) local.prepend(matrix);
				rect = local._transformBounds(rect, rect);
				bounds = bounds ? bounds.unite(rect) : rect;
			}
			return bounds ?? new Rectangle();
		}
		/**
		* The length along the path where the text starts.
		*
		* @default 0
		*/
		get startOffset() {
			return this._startOffset;
		}
		set startOffset(startOffset) {
			this._setLayoutField("_startOffset", startOffset);
		}
		/**
		* The length along the path where the text ends, or `null` for its end.
		*
		* @default null
		*/
		get endOffset() {
			return this._endOffset;
		}
		set endOffset(endOffset) {
			this._setLayoutField("_endOffset", endOffset);
		}
		/**
		* Which part of the letters sits on the path.
		*
		* @values 'baseline', 'ascender', 'descender', 'center'
		* @default 'baseline'
		*/
		get alignment() {
			return this._alignment;
		}
		set alignment(alignment) {
			this._setLayoutField("_alignment", alignment);
		}
		/**
		* The space added between the letters, which keeps them apart where the
		* path bends tightly.
		*
		* @default 0
		*/
		get spacing() {
			return this._spacing;
		}
		set spacing(spacing) {
			this._setLayoutField("_spacing", spacing);
		}
		static {
			registerClasses$1({ PathText: this });
			defineLayoutFields(this, fields$1);
		}
	};

//#endregion
//#region src/text/AreaText.ts
	const fields = {
		columns: 1,
		rows: 1,
		gutter: 18,
		inset: 0,
		verticalAlign: "top"
	};
	const maxDoublings = 32;
	const heightPrecision = .01;
	/**
	* An AreaText item represents text that flows inside an area, its
	* {@link #textPath}: any path, with holes too, divided into {@link #columns}
	* and {@link #rows}. Its lines break between words to fit the area's width
	* where they sit. What doesn't fit flows on into the next linked text item.
	*/
	var AreaText = class extends TextItem {
		constructor(area, orientation) {
			super(isPlainObject(area) && area.width === void 0 ? area : {
				textPath: area instanceof PathItem ? area : Path.rectangle({
					rectangle: Rectangle.from(area),
					insert: false
				}),
				orientation
			});
		}
		_initializeContent(project) {
			super._initializeContent(project);
			this._children = [];
		}
		_installEvents(install) {
			super._installEvents(install);
			this._layout = null;
		}
		/**
		* Sets the area's height to the smallest that holds all of its text,
		* scaling its {@link #textPath} vertically from its top. An area without
		* a height, which holds nothing, becomes a rectangle as wide as it.
		*
		* @return this area text
		*
		* @example {@paperscript}
		* var text = new AreaText(new Rectangle(20, 20, 160, 0));
		* text.content = 'The area grows to hold all of its text.';
		* text.fitHeight();
		*/
		fitHeight() {
			const { textPath } = this;
			if (textPath) {
				const { bounds } = textPath;
				const path = bounds.height ? textPath : Path.rectangle({
					rectangle: new Rectangle(bounds.x, bounds.y, bounds.width, 1),
					insert: false
				});
				if (path !== textPath) this.textPath = path;
				const top = bounds.topCenter;
				const fits = (height) => {
					path.scale(1, height / path.bounds.height, top);
					return this._getVisibleRange()[1] === this._story._content.length;
				};
				let low = 0;
				let high = path.bounds.height;
				let count = 0;
				while (!fits(high) && count++ < maxDoublings) {
					low = high;
					high *= 2;
				}
				if (count <= maxDoublings) {
					while (high - low > heightPrecision) {
						const height = (low + high) / 2;
						if (fits(height)) high = height;
						else low = height;
					}
					fits(high);
				} else fits(bounds.height || 1);
			}
			return this;
		}
		_getLayout() {
			const { layer } = this;
			const version = layer?._textWrapVersion;
			if (this._textWrapVersion !== version) {
				this._textWrapVersion = version;
				this._layout = null;
			}
			return super._getLayout();
		}
		_layOut() {
			return layOutArea(this);
		}
		/**
		* The number of columns that the area is divided into, from left to
		* right, which the text fills one after the other.
		*
		* @default 1
		*/
		get columns() {
			return this._columns;
		}
		set columns(columns) {
			this._setLayoutField("_columns", columns);
		}
		/**
		* The number of rows that the area is divided into, from top to bottom,
		* each with its columns.
		*
		* @default 1
		*/
		get rows() {
			return this._rows;
		}
		set rows(rows) {
			this._setLayoutField("_rows", rows);
		}
		/**
		* The space between the columns and between the rows.
		*
		* @default 18
		*/
		get gutter() {
			return this._gutter;
		}
		set gutter(gutter) {
			this._setLayoutField("_gutter", gutter);
		}
		/**
		* The space between the area's edges and the text.
		*
		* @default 0
		*/
		get inset() {
			return this._inset;
		}
		set inset(inset) {
			this._setLayoutField("_inset", inset);
		}
		/**
		* Where the lines sit in each column, from top to bottom.
		*
		* @values 'top', 'center', 'bottom'
		* @default 'top'
		*/
		get verticalAlign() {
			return this._verticalAlign;
		}
		set verticalAlign(verticalAlign) {
			this._setLayoutField("_verticalAlign", verticalAlign);
		}
		static {
			registerClasses$1({ AreaText: this });
			defineLayoutFields(this, fields);
		}
	};

//#endregion
//#region src/text/TextStory.ts
/**
	* The text of one or more linked {@link TextItem}s, which it flows through in
	* order: its content, kept in runs of characters that share a style, and the
	* styles of its paragraphs. A text item that isn't linked has a story of its
	* own.
	*/
	var TextStory = class TextStory extends Base {
		_content;
		_runs;
		_paragraphs;
		_items;
		#letters = [];
		#lettersOf;
		constructor(items) {
			super();
			this._content = "";
			this._runs = [{
				length: 0,
				style: new Style(null, this)
			}];
			this._paragraphs = [new Style(null, this)];
			this._items = items ?? [];
		}
		/**
		* The text items that the story flows through, in order.
		*/
		get textItems() {
			return this._items.slice();
		}
		_clone(items) {
			const story = new TextStory(items);
			story._content = this._content;
			story._runs = this._runs.map((run) => ({
				length: run.length,
				style: new Style(run.style, story)
			}));
			story._paragraphs = this._paragraphs.map((style) => new Style(style, story));
			return story;
		}
		_append(other) {
			const runs = other._runs.map((run) => ({
				length: run.length,
				style: new Style(run.style, this)
			}));
			this._content += other._content;
			this._runs = this._runs.concat(runs).filter((run) => run.length > 0);
			if (!this._runs.length) this._runs = [runs[0]];
			this._paragraphs = this._paragraphs.concat(other._paragraphs.slice(1).map((style) => new Style(style, this)));
		}
		_extract(start, items) {
			const rest = this._clone(items);
			const content = this._content;
			const paragraph = this._paragraphs[this.#countBreaks(content.slice(0, start))];
			rest.replace("", 0, start);
			rest._paragraphs[0] = new Style(paragraph, rest);
			this.replace("", start, content.length);
			return rest;
		}
		_getStyleDefaults() {
			return textStyleDefaults;
		}
		_getStyles() {
			return null;
		}
		_changed(flags) {
			const items = this._items;
			for (let i = 0, l = items.length; i < l; i++) items[i]._changed(flags);
		}
		/**
		* The text of the story, from the first of its text items to the last.
		*
		* @example {@paperscript}
		* // Setting the content of a PointText item:
		*
		* // Create a point-text item at {x: 30, y: 30}:
		* var text = new PointText(new Point(30, 30));
		* text.fillColor = 'black';
		*
		* // Set the content of the text item:
		* text.content = 'Hello world';
		*
		* @example {@paperscript}
		* // Interactive example, move your mouse over the view below:
		*
		* // Create a point-text item at {x: 30, y: 30}:
		* var text = new PointText(new Point(30, 30));
		* text.fillColor = 'black';
		*
		* text.content = 'Move your mouse over the view, to see its position';
		*
		* function onMouseMove(event) {
		*     // Each time the mouse is moved, set the content of
		*     // the point text to describe the position of the mouse:
		*     text.content = 'Your position is: ' + event.point.toString();
		* }
		*/
		get content() {
			return this._content;
		}
		set content(content) {
			this.replace(content, 0, this._content.length);
		}
		/**
		* Replaces the content from `start` to `end`, or of a range, with new
		* content, which takes the style of the content it replaces, or of the
		* character before it when it's inserted.
		*
		* @param content the new content
		* @param start the index of the first character to replace, or the range
		*     to replace
		* @param end the index after the last character to replace
		*/
		replace(content, start, end) {
			const range = typeof start === "number" ? {
				start,
				end: end ?? start
			} : start;
			const old = this._content;
			const { length } = old;
			const runs = this._runs;
			const paragraphs = this._paragraphs;
			const text = "" + content;
			const from = clamp(range.start, 0, length);
			const to = clamp(range.end, from, length);
			const i = this.#split(from);
			const j = this.#split(to);
			const source = (i < j ? runs[i] : runs[i - 1] || runs[i]).style;
			runs.splice(i, j - i, {
				length: text.length,
				style: new Style(source, this)
			});
			this._runs = runs.filter((run) => run.length > 0);
			if (!this._runs.length) this._runs = [runs[i]];
			const first = this.#countBreaks(old.slice(0, from));
			const removed = this.#countBreaks(old.slice(from, to));
			const added = this.#countBreaks(text);
			const style = paragraphs[first];
			const inserted = [];
			for (let k = 0; k < added; k++) inserted.push(new Style(style, this));
			paragraphs.splice(first + 1, removed, ...inserted);
			this._content = old.slice(0, from) + text + old.slice(to);
			this._changed(Change.CONTENT);
		}
		_getParagraph(pos) {
			const content = this._content;
			const before = content.slice(0, pos);
			const start = /(\r\n|\n|\r)[^\r\n]*$/.exec(before);
			const end = /\r\n|\n|\r/.exec(content.slice(pos));
			return {
				style: this._paragraphs[this.#countBreaks(before)],
				start: start ? start.index + start[1].length : 0,
				end: end ? pos + end.index : content.length
			};
		}
		#countBreaks(content) {
			return content.match(/\r\n|\n|\r/g)?.length ?? 0;
		}
		#split(index) {
			const runs = this._runs;
			for (let i = 0, l = runs.length, start = 0; i < l; i++) {
				const run = runs[i];
				if (start === index) return i;
				if (index < start + run.length) {
					runs.splice(i + 1, 0, {
						length: start + run.length - index,
						style: new Style(run.style, this)
					});
					run.length = index - start;
					return i + 1;
				}
				start += run.length;
			}
			return runs.length;
		}
		_getRangeStyles(key, start, end, setting) {
			const runs = this._runs;
			if (key in this._itemKeys) return [];
			else if (key in this._paragraphKeys) {
				const content = this._content;
				const first = this.#countBreaks(content.slice(0, start));
				const last = this.#countBreaks(content.slice(0, Math.max(start, end - 1)));
				return this._paragraphs.slice(first, last + 1);
			} else if (setting) {
				const i = this.#split(start);
				return runs.slice(i, this.#split(end)).map((run) => run.style);
			} else {
				const from = start < end ? start : Math.max(0, start - 1);
				const to = start < end ? end : from + 1;
				const styles = [];
				for (let i = 0, l = runs.length, pos = 0; i < l; i++) {
					const run = runs[i];
					const next = pos + run.length;
					if (from < next && to > pos) styles.push(run.style);
					pos = next;
				}
				return styles.length ? styles : [runs[0].style];
			}
		}
		/**
		* Returns the range of the text from `start` to `end`.
		*
		* @param start the index of its first character
		* @param end the index after its last character
		* @return the range of the text
		*/
		getRange(start, end) {
			return new TextRange(this, start, end);
		}
		/**
		* The runs of the text: its ranges that each have one style throughout.
		* Set it to plain objects with a `content` and style properties, which
		* then make the whole text.
		*/
		get runs() {
			return this._getRuns().map((run) => new TextRange(this, run.start, run.end));
		}
		set runs(runs) {
			const objects = runs.map((run) => run instanceof TextRange ? run.toJSON() : run);
			this.content = objects.map((run) => run.content || "").join("");
			this._runs = objects.map((run) => {
				const style = new Style(this._runs[0].style, this);
				style.set(run);
				return {
					length: (run.content || "").length,
					style
				};
			}).filter((run) => run.length > 0);
			if (!this._runs.length) this._runs = [{
				length: 0,
				style: new Style(null, this)
			}];
			this._changed(Change.CONTENT);
		}
		_getRuns() {
			const runs = this._runs;
			const joined = [];
			for (let i = 0, l = runs.length, start = 0, end = 0; i < l; i++) {
				const run = runs[i];
				const next = runs[i + 1];
				end += run.length;
				if (!next || !run.style.equals(next.style)) {
					joined.push({
						start,
						end,
						style: run.style
					});
					start = end;
				}
			}
			return joined;
		}
		/**
		* The paragraphs of the text, without their line breaks. Set it to plain
		* objects with paragraph style properties, one per paragraph.
		*/
		get paragraphs() {
			const ranges = [];
			const breaks = /\r\n|\n|\r/g;
			const content = this._content;
			let start = 0;
			let match;
			while (match = breaks.exec(content)) {
				ranges.push(new TextRange(this, start, match.index));
				start = match.index + match[0].length;
			}
			ranges.push(new TextRange(this, start, content.length));
			return ranges;
		}
		set paragraphs(paragraphs) {
			const styles = this._paragraphs;
			const keys = this._paragraphKeys;
			for (let i = 0, l = Math.min(paragraphs.length, styles.length); i < l; i++) {
				const paragraph = paragraphs[i];
				const style = styles[i];
				for (const key in keys) {
					const value = paragraph[key];
					if (value !== void 0) style._set(key, value);
				}
			}
		}
		/**
		* The words of the text, as the browser finds them (Intl.Segmenter), or
		* else separated by white space.
		*/
		get words() {
			return this.#segment("word", /\S+/g);
		}
		/**
		* The letters of the text, each as readers see one (a grapheme: an emoji,
		* or a letter with its accents), spaces and punctuation included.
		*/
		get letters() {
			return this.#segment("grapheme", /[\s\S]/g);
		}
		_getLetters() {
			if (this.#lettersOf !== this._content) {
				this.#letters = this.letters;
				this.#lettersOf = this._content;
			}
			return this.#letters;
		}
		#segment(granularity, pattern) {
			const content = this._content;
			const ranges = [];
			const Segmenter = typeof Intl !== "undefined" && Intl.Segmenter;
			if (Segmenter) {
				const iterator = new Segmenter(void 0, { granularity }).segment(content)[Symbol.iterator]();
				let step;
				while (!(step = iterator.next()).done) {
					const segment = step.value;
					if (granularity !== "word" || segment.isWordLike) ranges.push(new TextRange(this, segment.index, segment.index + segment.segment.length));
				}
			} else {
				let match;
				while (match = pattern.exec(content)) ranges.push(new TextRange(this, match.index, match.index + match[0].length));
			}
			return ranges;
		}
		static {
			registerClasses$1({ TextStory: this });
			Object.assign(this.prototype, {
				_paragraphKeys: {
					justification: true,
					justificationLast: true,
					justificationRanges: true,
					indentStart: true,
					indentEnd: true,
					indentFirstLine: true,
					spaceBefore: true,
					spaceAfter: true,
					hyphenation: true,
					lineWrap: true,
					tabStops: true,
					direction: true
				},
				_itemKeys: {
					fillRule: true,
					strokeScaling: true,
					shadowColor: true,
					shadowBlur: true,
					shadowOffset: true,
					selectedColor: true
				}
			});
		}
	};

//#endregion
//#region src/text/TextRange.ts
/**
	* A part of a {@link TextStory}'s content, from its {@link #start} to its
	* {@link #end}, whose style is that of its letters and paragraphs: read, a
	* property is the one they share, or `undefined`; set, it changes them. It
	* has the same style properties as items, e.g. `text.words[0].fontSize = 24`.
	* A range is a snapshot of two indices: changing styles never moves it, but
	* changing the content leaves ranges taken before out of date, as indices
	* into any string.
	*
	* @classexample {@paperscript}
	* var text = new PointText({
	*     point: [20, 50],
	*     content: 'Every word its size',
	*     fillColor: 'black'
	* });
	* text.words.forEach(function(word) {
	*     word.fontSize = 8 + word.content.length * 3;
	* });
	*/
	var TextRange = class TextRange extends Base {
		_story;
		_start;
		_end;
		_style;
		constructor(story, start, end) {
			super();
			const { length } = story._content;
			this._story = story;
			this._start = clamp(start, 0, length);
			this._end = clamp(end, this._start, length);
			this._style = new Style(null, this);
		}
		/**
		* Sets the properties of the passed object literal on the range, e.g. its
		* style properties.
		*
		* @param props an object describing the properties to set
		*/
		set(props) {
			Object.assign(this, props);
			return this;
		}
		/**
		* The story the range is part of.
		*/
		get story() {
			return this._story;
		}
		/**
		* The index of the range's first character.
		*/
		get start() {
			return this._start;
		}
		/**
		* The index after the range's last character.
		*/
		get end() {
			return this._end;
		}
		/**
		* The content of the range.
		*/
		get content() {
			return this._story._content.slice(this._start, this._end);
		}
		/**
		* The style of the range: of its characters, and of the paragraphs it
		* touches.
		*/
		get style() {
			return this._style;
		}
		set style(style) {
			this._style.set(style);
		}
		_getStyleDefaults() {
			return textStyleDefaults;
		}
		_getStyles(style, key, setting) {
			return this._story._getRangeStyles(key, this._start, this._end, setting);
		}
		_changed(flags) {
			this._story._changed(flags);
		}
		toJSON() {
			const style = this._style;
			const defaults = style._defaults;
			const json = {
				start: this._start,
				end: this._end,
				content: this.content
			};
			for (const key in defaults) {
				const value = style._get(key);
				if (value !== void 0 && !equals(value, defaults[key])) json[key] = serialize(value);
			}
			return json;
		}
		/**
		* Returns the content of the range, as {@link #content}.
		*
		* @return the content of the range
		*/
		toString() {
			return this.content;
		}
		/**
		* The runs of the story within the range, clipped to it.
		*/
		get runs() {
			return this.#getWithin(this._story.runs);
		}
		/**
		* The paragraphs of the story within the range, clipped to it. An empty
		* paragraph is within it where the range holds its place.
		*/
		get paragraphs() {
			return this.#getWithin(this._story.paragraphs);
		}
		/**
		* The words of the story within the range, clipped to it.
		*/
		get words() {
			return this.#getWithin(this._story.words);
		}
		/**
		* The letters of the story within the range, clipped to it.
		*/
		get letters() {
			return this.#getWithin(this._story.letters);
		}
		#getWithin(ranges) {
			const start = this._start;
			const end = this._end;
			return ranges.filter((range) => range._start < end && range._end > start || range._start === range._end && range._start >= start && range._start <= end).map((range) => new TextRange(this._story, Math.max(range._start, start), Math.min(range._end, end)));
		}
		static {
			registerClasses$1({ TextRange: this });
			defineStyleAccessors(this);
		}
	};

//#endregion
//#region src/view/View.ts
/**
	* The View object wraps an HTML element and handles drawing and user
	* interaction through mouse and keyboard for it. It offers means to scroll the
	* view, find the currently visible bounds in project coordinates, or the
	* center, both useful for constructing artwork that should appear centered on
	* screen.
	*
	* If the canvas element has a `resize` or `data-paper-resize` attribute, the
	* view adjusts its size to the size of the element whenever the window is
	* resized. The element itself needs to be sized through CSS, e.g. with
	* `html, body { height: 100%; }` and `canvas[resize] { width: 100%; height:
	* 100%; }` for a canvas that fills the window. Without such CSS, the view does
	* not follow the window, and on HiDPI screens it grows with each resize.
	* Without the attribute, the view sets the element's CSS width and height to
	* its own size, see {@link #viewSize}.
	*
	* If the canvas element has an `input="off"` or `data-paper-input="off"`
	* attribute, the view doesn't handle the user's input: it installs no
	* listeners for the pointer and the keyboard, and never takes the keyboard's
	* focus. Its drawing, {@link #onFrame}, {@link #onResize}, hit-tests and
	* {@link #dispatchMouseEvent()} work as before.
	*/
	var View = class View extends Emitter {
		static _focused = null;
		_project;
		_element;
		_context;
		_pixelRatio;
		_viewSize;
		_matrix;
		_autoUpdate;
		_needsUpdate = false;
		_requested = false;
		_hasInput = false;
		_input = new ViewInput(this);
		#scope;
		#windowEvents;
		#stats;
		#bounds;
		#decomposed;
		#frameItems = {};
		#frameItemCount = 0;
		#animate = false;
		#time = 0;
		#count = 0;
		#last = 0;
		constructor(project, element) {
			super();
			const window = getWindow();
			let size;
			if (window && element) {
				const canvas = element;
				const getSizeAttribute = (name) => canvas[name] || parseInt(canvas.getAttribute(name) ?? "", 10);
				const getCanvasSize = () => {
					const size = new Size(canvas.offsetWidth, canvas.offsetHeight);
					return size.isNaN() || size.isZero() ? new Size(getSizeAttribute("width"), getSizeAttribute("height")) : size.subtract(getInsets(canvas));
				};
				const isOff = (name) => /^(off|false)$/.test(getPaperAttribute(canvas, name) ?? "");
				this._hasInput = !isOff("input");
				installEvents(this._hasInput);
				if (this._hasInput) {
					addEvents(canvas, viewEvents);
					const none = "none";
					setPrefixed(canvas.style, {
						userDrag: none,
						userSelect: none,
						touchCallout: none,
						tapHighlightColor: "rgba(0,0,0,0)"
					});
				}
				if (hasPaperAttribute(canvas, "resize")) {
					this.#windowEvents = { resize: () => {
						this.viewSize = getCanvasSize();
					} };
					addEvents(window, this.#windowEvents);
				}
				size = getCanvasSize();
				if (hasPaperAttribute(canvas, "stats") && typeof Stats !== "undefined") {
					this.#stats = new Stats();
					const stats = this.#stats.domElement;
					const { style } = stats;
					const offset = getOffset(canvas);
					style.position = "absolute";
					style.left = `${offset.x}px`;
					style.top = `${offset.y}px`;
					getDocument().body.appendChild(stats);
				}
				this._element = canvas;
				this._context = canvas.getContext("2d");
				this._pixelRatio = isOff("hidpi") ? 1 : window.devicePixelRatio || 1;
			} else {
				installEvents(false);
				size = new Size(element);
				this._element = null;
				this._context = null;
				this._pixelRatio = 1;
			}
			this._project = project;
			this.#scope = project._scope;
			this._setElementSize(size.width, size.height);
			this._viewSize = size;
			views.push(this);
			if (this._element) viewsByElement.set(this._element, this);
			this._matrix = new Matrix();
			this._matrix._owner = this;
			if (this._hasInput) View._focused ??= this;
			this._autoUpdate = hasDisplay();
		}
		/**
		* Removes this view from the project and frees the associated element.
		*/
		remove() {
			if (!this._project) return false;
			if (View._focused === this) View._focused = null;
			views.splice(views.indexOf(this), 1);
			if (this._element) viewsByElement.delete(this._element);
			const project = this._project;
			if (project._view === this) project._view = null;
			if (this._element) removeEvents(this._element, viewEvents);
			if (this.#windowEvents) removeEvents(getWindow(), this.#windowEvents);
			this._element = this._project = null;
			this.off("frame");
			this.#animate = false;
			this.#frameItems = {};
			return true;
		}
		/**
		* Controls whether the view is automatically updated in the next animation
		* frame on changes, or whether you prefer to manually call
		* {@link #update()} or {@link #requestUpdate()} after changes.
		* Note that this is `true` by default, except for Node.js, where manual
		* updates make more sense.
		*/
		get autoUpdate() {
			return this._autoUpdate;
		}
		set autoUpdate(autoUpdate) {
			this._autoUpdate = autoUpdate;
			if (autoUpdate) this.requestUpdate();
		}
		/**
		* Updates the view if there are changes. Note that when using built-in
		* event handlers for interaction, animation and load events, this method is
		* invoked for you automatically at the end.
		*
		* @param [force=false] whether to redraw the view even if nothing
		* has changed, e.g. after a web font used by text items has finished
		* loading, also in buffered groups, see {@link Group#buffered}
		* @return {@true if the view was updated}
		*/
		update(force) {
			return false;
		}
		/**
		* Requests an update of the view if there are changes through the browser's
		* requestAnimationFrame() mechanism for smooth animation. Note that when
		* using built-in event handlers for interaction, animation and load events,
		* updates are invoked for you automatically at the end.
		*/
		requestUpdate() {
			if (!this._requested && hasDisplay()) {
				requestFrame(() => {
					this._requested = false;
					if (this.#animate) {
						this.requestUpdate();
						const element = this._element;
						if (!element || (!getDocument().hidden || getPaperAttribute(element, "keepalive") === "true") && isInView(element)) this.#handleFrame();
					}
					if (this._autoUpdate) this.update();
				});
				this._requested = true;
			}
		}
		/**
		* Makes all animation play by adding the view to the request animation
		* loop.
		*/
		play() {
			this.#animate = true;
			this.requestUpdate();
		}
		/**
		* Makes all animation pause by removing the view from the request animation
		* loop.
		*/
		pause() {
			this.#animate = false;
		}
		#handleFrame() {
			this.#scope.activate();
			const now = Date.now() / 1e3;
			const delta = this.#last ? now - this.#last : 0;
			this.#last = now;
			this.emit("frame", {
				delta,
				time: this.#time += delta,
				count: this.#count++
			});
			this.#stats?.update();
		}
		_animateItem(item, animate) {
			const items = this.#frameItems;
			if (animate) {
				items[item.id] = {
					item,
					time: 0,
					count: 0
				};
				if (++this.#frameItemCount === 1) this.on("frame", this.#handleFrameItems);
			} else {
				delete items[item.id];
				if (--this.#frameItemCount === 0) this.off("frame", this.#handleFrameItems);
			}
		}
		#handleFrameItems(event) {
			for (const entry of Object.values(this.#frameItems)) entry.item.emit("frame", {
				...event,
				time: entry.time += event.delta,
				count: entry.count++
			});
		}
		_matrixChanged() {
			this._changed();
		}
		_changed() {
			this._project?._changed(Change.VIEW);
			this.#bounds = this.#decomposed = void 0;
		}
		/**
		* The underlying native element.
		*/
		get element() {
			return this._element;
		}
		/**
		* The project that this view displays.
		*/
		get project() {
			return this._project;
		}
		/**
		* The scope that this view belongs to.
		*/
		get scope() {
			return this.#scope;
		}
		/**
		* The ratio between physical pixels and device-independent pixels (DIPs)
		* of the underlying canvas / device.
		* It is `1` for normal displays, and `2` or more for
		* high-resolution displays.
		*/
		get pixelRatio() {
			return this._pixelRatio;
		}
		/**
		* The resolution of the underlying canvas / device in pixel per inch (DPI).
		* It is `72` for normal displays, and `144` for high-resolution
		* displays with a pixel-ratio of `2`.
		*/
		get resolution() {
			return this._pixelRatio * 72;
		}
		/**
		* The size of the view. Changing the view's size will resize its
		* underlying element.
		*/
		get viewSize() {
			const { width, height } = this._viewSize;
			return new LinkedSize(width, height, this, "viewSize");
		}
		set viewSize(size) {
			const viewSize = Size.from(size);
			const delta = viewSize.subtract(this._viewSize);
			if (delta.isZero()) return;
			this._setElementSize(viewSize.width, viewSize.height);
			this._viewSize.set(viewSize);
			this._changed();
			this.emit("resize", {
				size: viewSize,
				delta
			});
			if (this._autoUpdate) this.update();
		}
		/**
		* Private method, overridden in CanvasView for HiDPI support.
		*/
		_setElementSize(width, height) {
			const element = this._element;
			if (element) {
				if (element.width !== width) element.width = width;
				if (element.height !== height) element.height = height;
			}
		}
		/**
		* The bounds of the currently visible area in project coordinates.
		* Setting them fits the view to the given rectangle, as
		* {@link #fitBounds(rectangle)} does. Since the view keeps its aspect
		* ratio, the bounds read back can be larger than the rectangle in one
		* direction.
		*/
		get bounds() {
			this.#bounds ??= this._matrix.inverted()._transformBounds(new Rectangle(new Point(), this._viewSize));
			return this.#bounds;
		}
		set bounds(rect) {
			this.fitBounds(rect);
		}
		/**
		* The size of the visible area in project coordinates.
		*/
		get size() {
			return this.bounds.size;
		}
		/**
		* Checks whether the view is currently visible within the current browser
		* viewport.
		*
		* @return {@true if the view is visible}
		*/
		isVisible() {
			return !!this._element && isInView(this._element);
		}
		/**
		* Checks whether the view is inserted into the browser DOM.
		*
		* @return  {@true if the view is inserted}
		*/
		isInserted() {
			return !!this._element && isInserted(this._element);
		}
		#decompose() {
			this.#decomposed ??= this._matrix.decompose();
			return this.#decomposed;
		}
		/**
		* {@grouptitle Transform Functions}
		*
		* Translates (scrolls) the view by the given offset vector.
		*
		* @param delta the offset to translate the view by, or one distance for
		*     both directions
		*/
		translate(delta, y) {
			this.transform(new Matrix().translate(Point.coerce(delta, y)));
		}
		/**
		* The center of the visible area in project coordinates.
		*/
		get center() {
			return this.bounds.center;
		}
		set center(center) {
			this.translate(this.center.subtract(Point.from(center)));
		}
		/**
		* The view's zoom factor by which the project coordinates are magnified.
		* Setting it to a value that isn't a positive number has no effect.
		*
		* @see #scaling
		*/
		get zoom() {
			const { scaling } = this.#decompose();
			return (Math.abs(scaling.x) + Math.abs(scaling.y)) / 2;
		}
		set zoom(zoom) {
			if (zoom > 0 && isFinite(zoom)) this.transform(new Matrix().scale(zoom / this.zoom, this.center));
		}
		/**
		* The current rotation angle of the view, as described by its
		* {@link #matrix}.
		*/
		get rotation() {
			return this.#decompose().rotation;
		}
		set rotation(rotation) {
			const current = this.rotation;
			if (current != null && rotation != null) this._matrix.prepend(new Matrix().rotate(rotation - current, this.projectToView(this.center)));
		}
		/**
		* The current scale factor of the view, as described by its
		* {@link #matrix}.
		*
		* @see #zoom
		*/
		get scaling() {
			const { scaling } = this.#decompose();
			return new LinkedPoint(scaling.x, scaling.y, this, "scaling");
		}
		set scaling(scaling) {
			if (scaling != null) {
				const current = this.scaling;
				const { x, y } = Point.coerce(scaling);
				this.scale(x / current.x, y / current.y);
			}
		}
		/**
		* The view's transformation matrix, defining the view onto the project's
		* contents (position, zoom level, rotation, etc).
		*/
		get matrix() {
			return this._matrix;
		}
		set matrix(matrix) {
			this._matrix.set(matrix);
		}
		/**
		* Transform the view.
		*
		* @param matrix the matrix by which the view shall be transformed
		*/
		transform(matrix) {
			this._matrix.append(matrix);
		}
		/**
		* Rotates the view by a given angle around the given center point.
		*
		* Angles are oriented clockwise and measured in degrees.
		*
		* @param angle the rotation angle
		* @param [center={@link View#center}]
		* @see Matrix#rotate(angle[, center])
		*/
		rotate(angle, center) {
			this.transform(new Matrix().rotate(angle, center ?? this.center));
		}
		scale(value, ver, center) {
			this.transform(createTransform("scale", value, ver, center, this.center));
		}
		shear(value, ver, center) {
			this.transform(createTransform("shear", value, ver, center, this.center));
		}
		skew(value, ver, center) {
			this.transform(createTransform("skew", value, ver, center, this.center));
		}
		/**
		* Transform the view so that the specified rectangle is centered in it
		* and fitted to it as described by `fit`, keeping the view's rotation and
		* mirroring.
		*
		* @param rectangle the rectangle to fit, in project
		* coordinates
		* @param [fit='contain'] how to fit the rectangle, as in CSS's
		* `object-fit`: `'contain'` shows all of it, and `'cover'` fills the
		* whole view with it, cropping the parts that don't fit
		*
		* @example {@paperscript height=100}
		* // Fitting the view to the bounds of an item:
		*
		* // Create a circle shaped path around the top left corner of the view:
		* var path = Path.circle({
		*     center: [0, 0],
		*     radius: 50,
		*     fillColor: 'orange'
		* });
		*
		* // Make the view show the whole circle:
		* view.fitBounds(path.bounds);
		*/
		fitBounds(rectangle, fit) {
			const rect = Rectangle.from(rectangle);
			const matrix = this._matrix;
			const size = this._viewSize;
			const bounds = matrix._transformBounds(rect);
			const scaleX = new Point(matrix.a, matrix.c).length;
			const scaleY = new Point(matrix.b, matrix.d).length;
			const ratios = [size.width / bounds.width * scaleX, size.height / bounds.height * scaleY].filter((ratio) => ratio > 0 && isFinite(ratio));
			this.center = rect.center;
			if (ratios.length) {
				const amount = fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
				matrix.prepend(new Matrix().scale(new Point(amount / scaleX, amount / scaleY), size.divide(2)));
			}
		}
		/**
		* Converts the passed point from project coordinate space to view
		* coordinate space, which is measured in browser pixels in relation to the
		* position of the view element.
		*
		* @param point the point in project coordinates to be converted
		* @return the point converted into view coordinates
		*/
		projectToView(point, y) {
			return this._matrix._transformPoint(Point.from(point, y));
		}
		/**
		* Converts the passed point from view coordinate space to project
		* coordinate space.
		*
		* @param point the point in view coordinates to be converted
		* @return the point converted into project coordinates
		*/
		viewToProject(point, y) {
			return this._matrix._inverseTransform(Point.from(point, y));
		}
		/**
		* Determines and returns the event location in project coordinate space.
		*
		* @param event the native event object for which to determine the
		*     location.
		* @return the event point in project coordinates.
		*/
		getEventPoint(event) {
			return getOffsetPoint(this, getEventOffset(event, this._element));
		}
		/**
		* Handles a mouse event that the host provides, for hosts without a
		* DOM, such as workers, or with their own event source. It runs the
		* same handling as the DOM's mouse events: the active tool's handlers,
		* with {@link Tool#minDistance} and the like, then those of the items
		* under the point and of the view, including the events that Paper.js
		* derives itself: `'mousedrag'`, `'click'`, `'doubleclick'`,
		* `'mouseenter'` and `'mouseleave'`. Points outside the view's bounds
		* are handled too, since the host decides which events belong to its
		* drawing surface.
		*
		* @option [options.modifiers] {Object} the state of the modifier keys,
		*     see {@link Key.modifiers}
		* @option [options.button=0] {Number} the mouse button, see
		*     {@link MouseEvent#button}
		* @option [options.buttons] {Number} the buttons that are down, see
		*     {@link MouseEvent#buttons}. By default, the main button from
		*     mousedown to mouseup
		* @option [options.pointerType='mouse'] {String} the kind of pointer:
		*     {@values 'mouse', 'touch', 'pen'}
		* @option [options.pressure] {Number} the pressure of the pointer, see
		*     {@link MouseEvent#pressure}
		* @option [options.time=Date.now() / 1000] {Number} the time of the
		*     event in seconds, see {@link Event#time}
		*
		* @param type the type of the event: {@values 'mousedown',
		*     'mousemove', 'mouseup'}
		* @param point the location of the mouse in project coordinates
		* @param [options] the details of the event
		* @return {@true if a handler prevented the event's default}
		*/
		dispatchMouseEvent(type, point, options) {
			if (!/^mouse(down|move|up)$/.test(type)) throw new Error(`Unknown mouse event type: '${type}'.`);
			const event = createEvent(type, options || {}, this);
			if (type === "mousedown") {
				View._focused = this;
				this._input.dragging = true;
			}
			this._input.handleMouseEvent(type, event, new Point(point), true);
			if (type === "mouseup") this._input.dragging = false;
			return event.defaultPrevented;
		}
		/**
		* Handles a key event that the host provides, for hosts without a DOM,
		* such as workers, or with their own event source. It updates
		* {@link Key.modifiers} and {@link Key.isDown(key)}, and calls the
		* view's and the active tool's handlers, as the DOM's key events do.
		*
		* @option [options.character] {String} the character that the key
		*     produces. By default, keydown takes the key itself if it is a
		*     single character, the space, carriage return and tab characters
		*     for 'space', 'enter' and 'tab', and keyup the character of its
		*     keydown
		* @option [options.modifiers] {Object} the state of the modifier keys,
		*     see {@link Key.modifiers}
		* @option [options.time=Date.now() / 1000] {Number} the time of the
		*     event in seconds, see {@link Event#time}
		*
		* @param type the type of the event: {@values 'keydown',
		*     'keyup'}
		* @param key the key, as in {@link KeyEvent#key}
		* @param [options] the details of the event
		* @return {@true if a handler prevented the event's default}
		*/
		dispatchKeyEvent(type, key, options) {
			if (!/^key(down|up)$/.test(type)) throw new Error(`Unknown key event type: '${type}'.`);
			const event = createEvent(type, options || {}, this);
			handleKey(type === "keydown", key, options?.character ?? null, event, this);
			return event.defaultPrevented;
		}
		static _canvasView;
		static create(project, element) {
			const document = getDocument();
			const canvas = document && typeof element === "string" ? document.getElementById(element) : element;
			return new (getWindow() ? View._canvasView ?? CanvasView : View)(project, canvas);
		}
		/**
		* Loops through all views and sets the focus on the first
		* active one.
		*/
		static updateFocus() {
			updateFocus();
		}
		/**
		* Clear the focus that the views share, as each view's input keeps the
		* rest of the state of the events. Made for testing purpose, to have a way to start
		* with a fresh state before each test.
		*
		* @private
		*/
		static _resetState() {
			resetFocus();
		}
		static {
			registerClasses$1({ View: this });
			defineEvents(this, {
				onFrame: {
					install() {
						this.play();
					},
					uninstall() {
						this.pause();
					}
				},
				onResize: {},
				onKeyDown: {},
				onKeyUp: {}
			});
		}
	};

//#endregion
//#region src/view/input.ts
	const doubleClickTime = 300;
	const doubleClickDistance = 3;
	var ViewInput = class {
		#view;
		itemEvents = {
			native: {},
			virtual: {}
		};
		dragging = false;
		isPrevented = false;
		lastPoint = null;
		#called = false;
		#prevented = false;
		#wasInView = false;
		#downPoint = null;
		#downItem = null;
		#overItem = null;
		#dragItem = null;
		#clickItem = null;
		#clickTime = null;
		#dblClick = false;
		constructor(view) {
			this.#view = view;
		}
		handleMouseEvent(type, event, point, dispatched) {
			const { itemEvents } = this;
			const hitItems = itemEvents.native[type];
			const nativeMove = type === "mousemove";
			const { tool } = this.#view.scope;
			const responds = (type) => itemEvents.virtual[type] || this.#view.responds(type) || tool?.responds(type);
			const needsUp = (hitItem) => {
				if (this.#view.responds("mouseup") || tool?.responds("mouseup")) return true;
				for (let item = hitItem; item; item = item._parent) for (const key in itemEventsMap.mouseup) if (item.responds(key)) return true;
				return false;
			};
			if (event.shiftKey !== void 0) Object.assign(Key.modifiers, {
				shift: event.shiftKey,
				control: event.ctrlKey,
				alt: event.altKey,
				meta: event.metaKey
			});
			if (nativeMove && this.dragging && responds("mousedrag")) type = "mousedrag";
			const isLocked = !dispatched && !!this.lastPoint && getDocument().pointerLockElement === this.#view._element;
			point ??= isLocked ? this.lastPoint.add(getOffsetPoint(this.#view, new Point(event.movementX, event.movementY)).subtract(getOffsetPoint(this.#view, new Point()))) : this.#view.getEventPoint(event);
			const inView = dispatched || isLocked || event.type !== "pointerleave" && this.#view.bounds.contains(point);
			const hitItem = (hitItems && inView ? this.#view._project.hitTest(point, {
				tolerance: this.#view.scope.settings.hitTolerance,
				fill: true,
				stroke: true
			}) : null)?.item ?? null;
			let handle = false;
			const mouse = { [type.slice(5)]: true };
			if (hitItems && hitItem !== this.#overItem) {
				if (this.#overItem) this.#emitMouseEvent(this.#overItem, null, "mouseleave", event, point);
				if (hitItem) this.#emitMouseEvent(hitItem, null, "mouseenter", event, point);
				this.#overItem = hitItem;
			}
			const hasCrossed = this.#wasInView !== inView;
			if (hasCrossed) {
				this.#emitMouseEvent(this.#view, null, inView ? "mouseenter" : "mouseleave", event, point);
				handle = true;
			}
			if ((inView || mouse.drag) && !point.equals(this.lastPoint)) {
				this.#emitMouseEvents(hitItem, nativeMove ? type : "mousemove", event, point, this.lastPoint);
				handle = true;
			}
			this.#wasInView = inView;
			if (mouse.down && inView || mouse.up && this.#downPoint) {
				this.#emitMouseEvents(hitItem, type, event, point, this.#downPoint);
				if (mouse.down) {
					const time = Date.now();
					this.#dblClick = !this.#dblClick && hitItem === this.#clickItem && time - this.#clickTime < doubleClickTime && point.getDistance(this.#downPoint) < doubleClickDistance;
					this.#downItem = this.#clickItem = hitItem;
					this.#clickTime = time;
					if (!this.#prevented && hitItem) {
						let item = hitItem;
						while (item && !item.responds("mousedrag")) item = item._parent;
						if (item) this.#dragItem = hitItem;
					}
					this.#downPoint = point;
				} else if (mouse.up) {
					if (!this.#prevented && hitItem === this.#downItem) this.#emitMouseEvents(hitItem, this.#dblClick ? "doubleclick" : "click", event, point, this.#downPoint);
					this.#downItem = this.#dragItem = null;
				}
				handle = true;
			}
			this.lastPoint = point;
			if (handle && tool) {
				if (hasCrossed && inView) tool._handleMouseEvent("mouseenter", event, point, { enter: true });
				this.#called = tool._handleMouseEvent(type, event, point, mouse) || this.#called;
				if (hasCrossed && !inView) tool._handleMouseEvent("mouseleave", event, point, { leave: true });
			}
			if (event.cancelable !== false && (this.#called && !mouse.move || mouse.down && needsUp(hitItem))) event.preventDefault();
		}
		#emitMouseEvent(obj, target, type, event, point, prevPoint, stopItem) {
			let stopped = false;
			let mouseEvent;
			const emit = (obj, type) => {
				if (obj.responds(type)) {
					mouseEvent ??= new MouseEvent(type, event, point, target || obj, prevPoint ? point.subtract(prevPoint) : null);
					if (obj.emit(type, mouseEvent)) {
						this.#called = true;
						if (mouseEvent.prevented) this.#prevented = true;
						if (mouseEvent.stopped) return stopped = true;
					}
				} else {
					const fallback = fallbacks[type];
					if (fallback) return emit(obj, fallback);
				}
				return false;
			};
			while (obj && obj !== stopItem) {
				if (emit(obj, type)) break;
				obj = obj._parent;
			}
			return stopped;
		}
		#emitMouseEvents(hitItem, type, event, point, prevPoint) {
			this.#view._project.removeOn(type);
			this.#prevented = this.#called = false;
			return this.#dragItem && this.#emitMouseEvent(this.#dragItem, null, type, event, point, prevPoint) || hitItem && hitItem !== this.#dragItem && !hitItem.isDescendant(this.#dragItem) && this.#emitMouseEvent(hitItem, null, type === "mousedrag" ? "mousemove" : type, event, point, prevPoint, this.#dragItem) || this.#emitMouseEvent(this.#view, this.#dragItem || hitItem || this.#view, type, event, point, prevPoint);
		}
		handleKeyEvent(type, event, key, character) {
			const { scope } = this.#view;
			const { tool } = scope;
			let keyEvent;
			const emit = (obj) => {
				if (obj.responds(type)) {
					scope.activate();
					keyEvent ??= new KeyEvent(type, event, key, character);
					obj.emit(type, keyEvent);
				}
			};
			emit(this.#view);
			if (tool?.responds(type)) emit(tool);
		}
		countItemEvent(type, sign) {
			const { native, virtual } = this.itemEvents;
			for (const key in itemEventsMap) native[key] = (native[key] || 0) + (itemEventsMap[key][type] || 0) * sign;
			virtual[type] = (virtual[type] || 0) + sign;
		}
	};
	function getOffsetPoint(view, offset) {
		const element = view._element;
		const size = getSize$1(element);
		if (!size.isZero()) {
			const cssSize = new Size(element.offsetWidth, element.offsetHeight);
			offset = offset.multiply(cssSize.divide(size)).subtract(getInsets(element, true)).multiply(view.viewSize.divide(cssSize.subtract(getInsets(element))));
		}
		return view.viewToProject(offset);
	}
	const views = [];
	const viewsByElement = /* @__PURE__ */ new WeakMap();
	let isInstalled$1 = false;
	let hasInputEvents = false;
	let viewEvents = {};
	let prevFocus;
	let tempFocus;
	const fallbacks = {
		doubleclick: "click",
		mousedrag: "mousemove"
	};
	const itemEventsMap = {
		mousedown: {
			mousedown: 1,
			mouseup: 1,
			mousedrag: 1,
			click: 1,
			doubleclick: 1
		},
		mouseup: {
			mouseup: 1,
			mousedrag: 1,
			click: 1,
			doubleclick: 1
		},
		mousemove: {
			mousedrag: 1,
			mousemove: 1,
			mouseenter: 1,
			mouseleave: 1
		}
	};
	function installEvents(hasInput) {
		if (!isInstalled$1) {
			isInstalled$1 = true;
			defineEvents(View, Object.fromEntries(Item._itemHandlers.map((name) => [name, {}])));
			viewEvents = {
				"pointerdown"(event) {
					if (event.isPrimary && !View._focused?._input.dragging) {
						const view = View._focused = getView(event);
						view._input.dragging = true;
						if (event.isTrusted) view._element.setPointerCapture(event.pointerId);
						view._input.handleMouseEvent("mousedown", event);
						view._input.isPrevented = event.defaultPrevented;
					}
				},
				"pointermove"(event) {
					if (event.isPrimary) {
						const view = getView(event);
						if (View._focused?._input.dragging) View._focused._input.handleMouseEvent("mousemove", event);
						else if (!event.buttons || view === View._focused) {
							if (view !== View._focused) {
								prevFocus ??= View._focused;
								View._focused = tempFocus = view;
							}
							view._input.handleMouseEvent("mousemove", event);
						}
					}
				},
				"pointerleave"(event) {
					if (event.isPrimary && !View._focused?._input.dragging) {
						const view = getView(event);
						view._input.handleMouseEvent("mousemove", event, event.pointerType === "touch" ? view._input.lastPoint : void 0);
						if (tempFocus === view) {
							View._focused = prevFocus?.isInserted() ? prevFocus : null;
							prevFocus = null;
							updateFocus();
						}
					}
				},
				"pointerup pointercancel"(event) {
					const view = View._focused;
					if (event.isPrimary && view?._input.dragging) {
						view._input.handleMouseEvent("mouseup", event, event.type === "pointercancel" ? view._input.lastPoint : void 0);
						view._input.dragging = false;
					}
				},
				"touchstart"(event) {
					if (View._focused?._input.isPrevented && event.cancelable) event.preventDefault();
				}
			};
		}
		if (hasInput && !hasInputEvents) {
			hasInputEvents = true;
			installKeyEvents();
			addEvents(getDocument(), { scroll: updateFocus });
			addEvents(getWindow(), { load: updateFocus });
		}
	}
	function getView(event) {
		return viewsByElement.get(event.currentTarget);
	}
	function updateFocus() {
		let view = View._focused;
		if (!view || !view.isVisible()) {
			for (view of views) if (view._hasInput && view.isVisible()) {
				View._focused = tempFocus = view;
				break;
			}
		}
	}
	function createEvent(type, options, view) {
		if (options.modifiers) Object.assign(Key.modifiers, options.modifiers);
		const buttons = options.buttons ?? (type === "mousedown" || type === "mousemove" && view._input.dragging ? 1 : 0);
		return {
			type,
			timeStamp: options.time != null ? options.time * 1e3 : Date.now(),
			button: options.button || 0,
			buttons,
			pointerType: options.pointerType || "mouse",
			pressure: options.pressure ?? (buttons ? .5 : 0),
			cancelable: true,
			defaultPrevented: false,
			preventDefault() {
				this.defaultPrevented = true;
			},
			stopPropagation() {}
		};
	}
	function resetFocus() {
		View._focused = prevFocus = tempFocus = null;
	}

//#endregion
//#region src/view/CanvasView.ts
/**
	* @private
	*/
	var CanvasView = class extends View {
		static {
			registerClasses$1({ CanvasView: this });
		}
		constructor(project, canvas) {
			let element;
			if (canvas instanceof getWindow().HTMLCanvasElement) element = canvas;
			else {
				const size = Size.from(canvas);
				if (size.isZero()) throw new Error(`Cannot create CanvasView with the provided argument: ${canvas}`);
				element = getCanvas(size);
			}
			element.getContext("2d").save();
			super(project, element);
			this._needsUpdate = true;
		}
		remove() {
			this._context.restore();
			return super.remove();
		}
		_setElementSize(width, height) {
			const pixelRatio = this._pixelRatio;
			const element = this._element;
			super._setElementSize(width * pixelRatio, height * pixelRatio);
			if (!hasPaperAttribute(element, "resize")) {
				const { style } = element;
				const insets = getStyles(element).boxSizing === "border-box" ? getInsets(element) : new Size();
				style.width = `${width + insets.width}px`;
				style.height = `${height + insets.height}px`;
			}
			if (pixelRatio !== 1) {
				const ctx = this._context;
				ctx.restore();
				ctx.save();
				ctx.scale(pixelRatio, pixelRatio);
			}
		}
		get context() {
			return this._context;
		}
		/**
		* Updates the view if there are changes. Note that when using built-in
		* event handlers for interaction, animation and load events, this method is
		* invoked for you automatically at the end.
		*
		* @param [force=false] whether to redraw the view even if nothing
		* has changed, e.g. after a web font used by text items has finished
		* loading, also in buffered groups, see {@link Group#buffered}
		* @return {@true if the view was updated}
		*/
		update(force) {
			if (!this._needsUpdate && !force) return false;
			const project = this._project;
			const ctx = this._context;
			const size = this._viewSize;
			ctx.clearRect(0, 0, size.width + 1, size.height + 1);
			if (project) {
				if (force) project._bufferVersion++;
				project.draw(ctx, this._matrix, this._pixelRatio, this);
			}
			this._needsUpdate = false;
			return true;
		}
	};

//#endregion
//#region src/event/Event.ts
/**
	* The Event object is the base class for any of the other event types,
	* such as {@link MouseEvent}, {@link ToolEvent} and {@link KeyEvent}.
	*/
	var Event = class {
		static {
			registerClasses$1({ Event: this });
		}
		event;
		type;
		prevented = false;
		stopped = false;
		#modifiers = new KeyModifiers(Key.modifiers);
		constructor(event) {
			this.event = event;
			this.type = event.type;
		}
		/**
		* Cancels the event if it is cancelable, without stopping further
		* propagation of the event.
		*/
		preventDefault() {
			this.prevented = true;
			this.event.preventDefault();
		}
		/**
		* Prevents further propagation of the current event.
		*/
		stopPropagation() {
			this.stopped = true;
			this.event.stopPropagation();
		}
		/**
		* Cancels the event if it is cancelable, and stops further propagation of
		* the event. This has the same effect as calling both
		* {@link #stopPropagation()} and {@link #preventDefault()}.
		*
		* Any handler can also return `false` to indicate that `stop()` should be
		* called right after.
		*/
		stop() {
			this.stopPropagation();
			this.preventDefault();
		}
		/**
		* The time at which the event was created, in seconds, as the times of
		* frame events are. Browsers count from the page's time origin, as
		* `performance.now()` does, while
		* {@link View#dispatchMouseEvent(type, point[, options])} and
		* {@link View#dispatchKeyEvent(type, key[, options])} use `Date.now()`
		* unless the host passes a time, so only compare the times of events from
		* the same source.
		*/
		get time() {
			return this.event.timeStamp / 1e3;
		}
		/**
		* The state of the keyboard modifiers when the event happened.
		*
		* @see Key.modifiers
		*/
		get modifiers() {
			return this.#modifiers;
		}
	};

//#endregion
//#region src/event/MouseEvent.ts
/**
	* The MouseEvent object is received by the {@link Item}'s mouse event
	* handlers {@link Item#onMouseDown}, {@link Item#onMouseDrag},
	* {@link Item#onMouseMove}, {@link Item#onMouseUp}, {@link Item#onClick},
	* {@link Item#onDoubleClick}, {@link Item#onMouseEnter} and
	* {@link Item#onMouseLeave}. The MouseEvent object is the only parameter passed
	* to these functions and contains information about the mouse event.
	*/
	var MouseEvent = class extends Event {
		static {
			registerClasses$1({ MouseEvent: this });
		}
		/**
		* The position of the mouse in project coordinates when the event was
		* fired.
		*/
		point;
		/**
		* The item that dispatched the event, or the view for the events of views
		* that hit no item. It is different from
		* {@link #currentTarget} when the event handler is called during
		* the bubbling phase of the event.
		*/
		target;
		/**
		* How far the mouse moved: since the previous event for moves and drags,
		* since the mousedown for mouseup, click and doubleclick, and since the
		* previous mousedown for mousedown, or `null` where there is no such
		* point, as for the first mousedown.
		*/
		delta;
		constructor(type, event, point, target, delta) {
			super(event);
			this.type = type;
			this.point = point;
			this.target = target;
			this.delta = delta ?? null;
		}
		/**
		* The button that the event is about: `0` for the main button, usually
		* the left one, `1` for the middle and `2` for the secondary one, and
		* `-1` for moves, during which no button changes.
		*/
		get button() {
			return this.event.button;
		}
		/**
		* The buttons that are down during the event, as the sum of `1` for the
		* main button, `2` for the secondary and `4` for the middle one.
		* Touches and pens in contact count as the main button.
		*/
		get buttons() {
			return this.event.buttons;
		}
		/**
		* The kind of pointer that caused the event.
		*
		* @values 'mouse', 'touch', 'pen'
		*/
		get pointerType() {
			return this.event.pointerType;
		}
		/**
		* The pressure of the pointer, between `0` and `1`. Pointers that
		* don't measure it report `0.5` while a button is down or they are in
		* contact, and `0` otherwise.
		*/
		get pressure() {
			return this.event.pressure;
		}
		/**
		* @return a string representation of the mouse event
		*/
		toString() {
			const delta = this.delta ? `, delta: ${this.delta}` : "";
			return `{ type: '${this.type}', point: ${this.point}, target: ${this.target}${delta}, modifiers: ${this.modifiers} }`;
		}
	};

//#endregion
//#region src/event/KeyEvent.ts
/**
	* The KeyEvent object is received by the {@link Tool}'s keyboard
	* handlers {@link Tool#onKeyDown}, {@link Tool#onKeyUp}. The KeyEvent object is
	* the only parameter passed to these functions and contains information about
	* the keyboard event.
	*/
	var KeyEvent = class extends Event {
		static {
			registerClasses$1({ KeyEvent: this });
		}
		/**
		* The character representation of the key that caused this key event,
		* taking into account the current key-modifiers (e.g. shift, control,
		* caps-lock, etc.)
		*/
		character;
		/**
		* The key that caused this key event, either as a lower-case character or
		* special key descriptor.
		*
		* @values 'enter', 'space', 'shift', 'control', 'alt', 'meta', 'caps-lock',
		*     'left', 'up', 'right', 'down', 'escape', 'delete', ...
		*/
		key;
		constructor(type, event, key, character) {
			super(event);
			this.type = type;
			this.key = key;
			this.character = character;
		}
		/**
		* @return a string representation of the key event
		*/
		toString() {
			return `{ type: '${this.type}', key: '${this.key}', character: '${this.character}', modifiers: ${this.modifiers} }`;
		}
	};

//#endregion
//#region src/event/DrawEvent.ts
/**
	* The DrawEvent object is received by the {@link Item}'s drawing
	* handlers {@link Item#onDraw} and {@link Item#onDrawSelection}, which
	* describe its fields.
	*/
	var DrawEvent = class extends Base {
		static {
			registerClasses$1({ DrawEvent: this });
		}
		prevented = false;
		constructor(props) {
			super();
			Object.assign(this, props);
		}
		/**
		* Skips the item's default drawing, as returning `false` from the handler
		* does.
		*/
		preventDefault() {
			this.prevented = true;
		}
		stop() {
			this.preventDefault();
		}
	};

//#endregion
//#region src/event/Key.ts
/**
	* The state of the keyboard modifiers, see {@link Key.modifiers} and
	* {@link Event#modifiers}.
	*
	* @private
	*/
	var KeyModifiers = class {
		shift = false;
		control = false;
		alt = false;
		meta = false;
		capsLock = false;
		space = false;
		constructor(modifiers) {
			if (modifiers) Object.assign(this, modifiers);
		}
		get option() {
			return this.alt;
		}
		get command() {
			return getAgent().mac ? this.meta : this.control;
		}
		toString() {
			return `{ ${Object.entries(this).map(([key, value]) => `${key}: ${value}`).join(", ")} }`;
		}
	};
	const keyLookup = {
		"	": "tab",
		" ": "space",
		"\xA0": "space",
		"\b": "backspace",
		"": "delete"
	};
	const charLookup = {
		tab: "	",
		space: " ",
		enter: "\r"
	};
	const keyMap = {};
	const charMap = {};
	let metaFixMap;
	let isInstalled = false;
	const modifiers = new KeyModifiers();
	/**
	* The Key object gives access to the state of the keyboard: the modifier keys
	* that are held, and whether a key is pressed.
	*/
	const Key = {
		/**
		* The current state of the keyboard modifiers.
		*
		* @option modifiers.shift {Boolean} {@true if the shift key is
		*     pressed}.
		* @option modifiers.control {Boolean} {@true if the control key is
		*     pressed}.
		* @option modifiers.alt {Boolean} {@true if the alt/option key is
		*     pressed}.
		* @option modifiers.meta {Boolean} {@true if the meta/windows/command
		*     key is pressed}.
		* @option modifiers.capsLock {Boolean} {@true if the caps-lock key is
		*     active}.
		* @option modifiers.space {Boolean} {@true if the space key is
		*     pressed}.
		* @option modifiers.option {Boolean} {@true if the alt/option key is
		*     pressed}. This is the same as `modifiers.alt`
		* @option modifiers.command {Boolean} {@true if the meta key is pressed
		*     on Mac, or the control key is pressed on Windows and Linux}.
		*/
		modifiers,
		/**
		* Checks whether the specified key is pressed.
		*
		* @param key any character or special key descriptor:
		*     {@values 'enter', 'space', 'shift', 'control', 'alt', 'meta',
		*     'caps-lock', 'left', 'up', 'right', 'down', 'escape', 'delete',
		*     ...}
		* @return {@true if the key is pressed}
		*
		* @example
		* // Whenever the user clicks, create a circle shaped path. If the
		* // 'a' key is pressed, fill it with red, otherwise fill it with blue:
		* function onMouseDown(event) {
		*     var path = Path.circle(event.point, 10);
		*     if (Key.isDown('a')) {
		*         path.fillColor = 'red';
		*     } else {
		*         path.fillColor = 'blue';
		*     }
		* }
		*/
		isDown(key) {
			return !!keyMap[key];
		}
	};
	/**
	* Installs the listeners for the DOM's key events, once, with the first
	* {@link View}.
	*
	* @private
	*/
	function installKeyEvents() {
		if (!isInstalled) {
			isInstalled = true;
			addEvents(getDocument(), {
				keydown(event) {
					const { key } = event;
					handleKey(true, getKey(event), isCharacter(key) ? key : null, event);
				},
				keyup(event) {
					const key = getKey(event);
					if (key in charMap) handleKey(false, key, charMap[key], event);
				}
			});
			addEvents(getWindow(), { blur(event) {
				for (const key in charMap) handleKey(false, key, charMap[key], event);
			} });
		}
	}
	/**
	* Handles a key going down or up, from the DOM's key events or from
	* {@link View#dispatchKeyEvent(type, key[, options])}.
	*
	* @private
	*/
	function handleKey(down, key, character, event, view) {
		if (!view) {
			View.updateFocus();
			view = View._focused;
			if (view && !view.isVisible()) view = null;
		}
		if (character == null) character = down ? charLookup[key] || (isCharacter(key) ? key : "") : charMap[key] || "";
		keyMap[key] = down;
		if (down) charMap[key] = character;
		else delete charMap[key];
		const name = !isCharacter(key) && camelize(key);
		if (name && name in modifiers) {
			modifiers[name] = down;
			if (name === "meta" && getAgent().mac) {
				if (down) metaFixMap = {};
				else {
					for (const pressed in metaFixMap) if (pressed in charMap) handleKey(false, pressed, metaFixMap[pressed], event, view);
					metaFixMap = null;
				}
			}
		} else if (down && metaFixMap) metaFixMap[key] = character;
		if (view) view._input.handleKeyEvent(down ? "keydown" : "keyup", event, key, character);
	}
	function isCharacter(key) {
		return /^.$/u.test(key);
	}
	function getKey(event) {
		let { key } = event;
		key = /^Arrow[A-Z]/.test(key) ? key.slice(5) : key === "Unidentified" ? String.fromCharCode(event.keyCode) : key;
		return keyLookup[key] || (isCharacter(key) ? key.toLowerCase() : hyphenate(key));
	}

//#endregion
//#region src/tool/ToolEvent.ts
/**
	* The ToolEvent object is received by the {@link Tool}'s mouse event handlers
	* {@link Tool#onMouseDown}, {@link Tool#onMouseDrag},
	* {@link Tool#onMouseMove} and {@link Tool#onMouseUp}. The ToolEvent
	* object is the only parameter passed to these functions and contains
	* information about the mouse event.
	*/
	var ToolEvent = class extends Event {
		static {
			registerClasses$1({ ToolEvent: this });
		}
		/**
		* The tool that fired the event.
		*/
		tool;
		#point;
		#lastPoint;
		#downPoint;
		#middlePoint;
		#delta;
		#velocity;
		#elapsed;
		#count;
		#item = null;
		constructor(tool, type, event) {
			super(event);
			this.tool = tool;
			this.type = type;
			this.#point = tool._point?.clone() ?? null;
			this.#lastPoint = tool._lastPoint?.clone() ?? null;
			this.#downPoint = tool._downPoint?.clone() ?? null;
			this.#velocity = tool._velocity?.clone() ?? new Point();
			this.#elapsed = tool._elapsed ?? 0;
			this.#count = tool[this.#getCountName()];
		}
		/**
		* The position of the mouse in project coordinates when the event was
		* fired.
		*
		* @example
		* function onMouseDrag(event) {
		*     // the position of the mouse when it is dragged
		*     console.log(event.point);
		* }
		*
		* function onMouseUp(event) {
		*     // the position of the mouse when it is released
		*     console.log(event.point);
		* }
		*/
		get point() {
			return this.#point;
		}
		set point(point) {
			this.#point = point;
		}
		/**
		* The position of the mouse in project coordinates when the previous
		* event was fired.
		*/
		get lastPoint() {
			return this.#lastPoint;
		}
		set lastPoint(lastPoint) {
			this.#lastPoint = lastPoint;
		}
		/**
		* The position of the mouse in project coordinates when the mouse button
		* was last clicked.
		*/
		get downPoint() {
			return this.#downPoint;
		}
		set downPoint(downPoint) {
			this.#downPoint = downPoint;
		}
		/**
		* The point in the middle between {@link #lastPoint} and
		* {@link #point}. This is a useful position to use when creating
		* artwork based on the moving direction of the mouse, as returned by
		* {@link #delta}.
		*/
		get middlePoint() {
			const lastPoint = this.#lastPoint;
			return this.#middlePoint ?? (lastPoint && this.#point.add(lastPoint).divide(2));
		}
		set middlePoint(middlePoint) {
			this.#middlePoint = middlePoint;
		}
		/**
		* The difference between the current position and the last position of the
		* mouse when the event was fired. In case of the mouseup event, the
		* difference to the mousedown position is returned.
		*/
		get delta() {
			const lastPoint = this.#lastPoint;
			return this.#delta ?? (lastPoint && this.#point.subtract(lastPoint));
		}
		set delta(delta) {
			this.#delta = delta;
		}
		/**
		* The velocity of the mouse, in points per second: the distance it moved
		* since the last tool event, divided by the time between them, so it
		* points in the direction of the move, and its length is the speed. It
		* stays even when the system misses a mouse report. The events that
		* {@link Tool#maxDistance} adds along one move share its velocity, and the
		* repeats of {@link Tool#eventInterval} have none. On mousedown, and when
		* no time passed, it's zero.
		*/
		get velocity() {
			return this.#velocity;
		}
		set velocity(velocity) {
			this.#velocity = velocity;
		}
		/**
		* The time since the last tool event, in seconds, measured between the
		* reports of the mouse as {@link #velocity} is: the events that
		* {@link Tool#maxDistance} adds along one move share it, and the repeats
		* of {@link Tool#eventInterval} have the interval. It's zero on the first
		* event.
		*/
		get elapsed() {
			return this.#elapsed;
		}
		set elapsed(elapsed) {
			this.#elapsed = elapsed;
		}
		/**
		* The number of times the mouse event was fired.
		*/
		get count() {
			return this.#count;
		}
		set count(count) {
			this.#count = this.tool[this.#getCountName()] = count;
		}
		#getCountName() {
			return /^mouse(down|up)$/.test(this.type) ? "_downCount" : "_moveCount";
		}
		/**
		* The item at the position of the mouse (if any).
		*
		* If the item is contained within one or more {@link Group} or
		* {@link CompoundPath} items, the most top level group or compound path
		* that it is contained within is returned.
		*/
		get item() {
			if (!this.#item) {
				const result = this.tool.scope.project.hitTest(this.point);
				if (result) {
					let { item } = result;
					let parent = item._parent;
					while (parent && /^(Group|CompoundPath)$/.test(parent.className)) {
						item = parent;
						parent = parent._parent;
					}
					this.#item = item;
				}
			}
			return this.#item;
		}
		set item(item) {
			this.#item = item;
		}
		/**
		* The button that the event is about: `0` for the main button, usually
		* the left one, `1` for the middle and `2` for the secondary one, and
		* `-1` for moves, during which no button changes.
		*/
		get button() {
			return this.event.button;
		}
		/**
		* The buttons that are down during the event, as the sum of `1` for the
		* main button, `2` for the secondary and `4` for the middle one.
		* Touches and pens in contact count as the main button.
		*/
		get buttons() {
			return this.event.buttons;
		}
		/**
		* The kind of pointer that caused the event.
		*
		* @values 'mouse', 'touch', 'pen'
		*/
		get pointerType() {
			return this.event.pointerType;
		}
		/**
		* The pressure of the pointer, between `0` and `1`. Pointers that
		* don't measure it report `0.5` while a button is down or they are in
		* contact, and `0` otherwise.
		*/
		get pressure() {
			return this.event.pressure;
		}
		/**
		* @return a string representation of the tool event
		*/
		toString() {
			return `{ type: ${this.type}, point: ${this.point}, count: ${this.count}, modifiers: ${this.modifiers} }`;
		}
	};

//#endregion
//#region src/tool/Tool.ts
/**
	* The Tool object refers to a script that the user can interact with by
	* using the mouse and keyboard and can be accessed through the global
	* `tool` variable. All its properties are also available in the paper
	* scope.
	*
	* The global `tool` variable only exists in scripts that contain mouse handler
	* functions ({@link #onMouseMove}, {@link #onMouseDown}, {@link #onMouseDrag},
	* {@link #onMouseUp}, {@link #onMouseEnter}, {@link #onMouseLeave}) or a
	* keyboard handler function ({@link #onKeyDown}, {@link #onKeyUp}).
	*
	* @classexample {@paperscript height=300}
	* var path;
	*
	* // Only execute onMouseDrag when the mouse
	* // has moved at least 10 points:
	* tool.minDistance = 10;
	*
	* tool.onMouseDown = function(event) {
	*     // Create a new path every time the mouse is clicked
	*     path = new Path();
	*     path.add(event.point);
	*     path.strokeColor = 'black';
	* }
	*
	* tool.onMouseDrag = function(event) {
	*     // Add a point to the path every time the mouse is dragged
	*     path.add(event.point);
	* }
	*/
	var Tool = class extends PaperScopeItem {
		_point;
		_lastPoint;
		_downPoint;
		_velocity;
		_elapsed;
		_moveCount = -1;
		_downCount = -1;
		#minDistance = null;
		#maxDistance = null;
		#eventInterval = null;
		#time;
		#timer;
		/**
		* Creates a tool, which receives the mouse and keyboard events of the
		* scope's views while it is active, see {@link #activate()}. The first tool
		* of a scope becomes the active one.
		*
		* @param [props] the properties to set on the tool, such as its handlers
		*     and {@link #minDistance}
		*/
		constructor(props) {
			super();
			this.set(props);
		}
		/**
		* Sets the properties of the passed object literal on the tool.
		*
		* @param props an object describing the properties to set
		*/
		set(props) {
			Object.assign(this, props);
			return this;
		}
		/**
		* The minimum distance the mouse has to drag before firing the onMouseDrag
		* event, since the last onMouseDrag event.
		*/
		get minDistance() {
			return this.#minDistance;
		}
		set minDistance(minDistance) {
			this.#minDistance = minDistance;
			if (minDistance != null && this.#maxDistance != null && minDistance > this.#maxDistance) this.#maxDistance = minDistance;
		}
		/**
		* The maximum distance the mouse has to drag before firing the onMouseDrag
		* event, since the last onMouseDrag event.
		*/
		get maxDistance() {
			return this.#maxDistance;
		}
		set maxDistance(maxDistance) {
			this.#maxDistance = maxDistance;
			if (this.#minDistance != null && maxDistance != null && maxDistance < this.#minDistance) this.#minDistance = maxDistance;
		}
		/**
		* The interval in milliseconds at which the onMouseDrag event fires again
		* while the mouse button is held, also when the mouse doesn't move. The
		* repeated events are at the last point, with a zero
		* {@link ToolEvent#delta}. `null`, the default, or anything up to 0 turns
		* it off.
		*
		* @default null
		*
		* @example
		* // Fire the onMouseDrag event 10 times a second, while the mouse button
		* // is held:
		* tool.eventInterval = 100;
		*/
		get eventInterval() {
			return this.#eventInterval;
		}
		set eventInterval(interval) {
			this.#eventInterval = interval;
		}
		/**
		* The fixed distance between the mouse drag events, by setting
		* {@link #minDistance} and {@link #maxDistance} to the same value, or
		* `null` if they differ.
		*
		* @default null
		*/
		get fixedDistance() {
			return this.#minDistance === this.#maxDistance ? this.#minDistance : null;
		}
		set fixedDistance(distance) {
			this.#minDistance = this.#maxDistance = distance;
		}
		/**
		* Private method to handle tool-events.
		*
		* @return {@true if at least one event handler was called}.
		*/
		_handleMouseEvent(type, event, point, mouse) {
			this._scope.activate();
			if (mouse.drag && !this.responds(type)) type = "mousemove";
			const move = mouse.move || mouse.drag;
			const responds = this.responds(type);
			let called = false;
			const time = event.timeStamp / 1e3;
			const elapsed = this.#time != null ? time - this.#time : 0;
			const velocity = !mouse.down && this._point && elapsed > 0 ? point.subtract(this._point).divide(elapsed) : new Point();
			const update = (minDistance, maxDistance) => {
				let current = point;
				const toolPoint = move ? this._point : this._downPoint ?? current;
				if (move) {
					if (this._moveCount >= 0 && current.equals(toolPoint)) return false;
					if (toolPoint && (minDistance != null || maxDistance != null)) {
						const vector = current.subtract(toolPoint);
						const distance = vector.length;
						if (distance < (minDistance || 0)) return false;
						if (maxDistance) current = toolPoint.add(vector.normalize(Math.min(distance, maxDistance)));
					}
					this._moveCount++;
				}
				this._point = current;
				this._lastPoint = toolPoint ?? current;
				this._velocity = velocity;
				this._elapsed = elapsed;
				this.#time = time;
				if (mouse.down) {
					this._moveCount = -1;
					this._downPoint = current;
					this._downCount++;
				}
				return true;
			};
			const emit = () => {
				if (responds) called = this.emit(type, new ToolEvent(this, type, event)) || called;
			};
			if (mouse.enter || mouse.leave) {
				if (responds) {
					const toolEvent = new ToolEvent(this, type, event);
					toolEvent.point = point;
					called = this.emit(type, toolEvent);
				}
			} else if (mouse.down) {
				update();
				emit();
				const interval = this.#eventInterval;
				if (interval && interval > 0) {
					clearInterval(this.#timer);
					this.#timer = setInterval(() => {
						if (this.isActive()) {
							this._scope.activate();
							this._lastPoint = this._point;
							this._velocity = new Point();
							this._elapsed = interval / 1e3;
							this._moveCount++;
							if (this.responds("mousedrag")) this.emit("mousedrag", new ToolEvent(this, "mousedrag", event));
						} else clearInterval(this.#timer);
					}, interval);
				}
			} else if (mouse.up) {
				clearInterval(this.#timer);
				update(null, this.#maxDistance);
				emit();
			} else if (responds) while (update(this.#minDistance, this.#maxDistance)) emit();
			return called;
		}
		static {
			registerClasses$1({ Tool: this });
			Object.assign(this.prototype, {
				_list: "tools",
				_reference: "tool"
			});
			defineEvents(this, {
				onMouseDown: {},
				onMouseUp: {},
				onMouseDrag: {},
				onMouseMove: {},
				onMouseEnter: {},
				onMouseLeave: {},
				onActivate: {},
				onDeactivate: {},
				onEditOptions: {},
				onKeyDown: {},
				onKeyUp: {}
			});
		}
	};

//#endregion
//#region src/anim/Tween.ts
/**
	* Allows tweening `Object` properties between two states for a given
	* duration. To tween properties on Paper.js {@link Item} instances,
	* {@link Item#tween(from, to, options)} can be used, which returns created
	* tween instance.
	*
	* @see Item#tween(from, to, options)
	* @see Item#tween(to, options)
	* @see Item#tween(options)
	* @see Item#tweenTo(to, options)
	* @see Item#tweenFrom(from, options)
	*/
	var Tween = class Tween extends Emitter {
		static easings = {
			linear(t) {
				return t;
			},
			easeInQuad(t) {
				return t * t;
			},
			easeOutQuad(t) {
				return t * (2 - t);
			},
			easeInOutQuad(t) {
				return t < .5 ? 2 * t * t : -1 + 2 * (2 - t) * t;
			},
			easeInCubic(t) {
				return t * t * t;
			},
			easeOutCubic(t) {
				return --t * t * t + 1;
			},
			easeInOutCubic(t) {
				return t < .5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1;
			},
			easeInQuart(t) {
				return t * t * t * t;
			},
			easeOutQuart(t) {
				return 1 - --t * t * t * t;
			},
			easeInOutQuart(t) {
				return t < .5 ? 8 * t * t * t * t : 1 - 8 * --t * t * t * t;
			},
			easeInQuint(t) {
				return t * t * t * t * t;
			},
			easeOutQuint(t) {
				return 1 + --t * t * t * t * t;
			},
			easeInOutQuint(t) {
				return t < .5 ? 16 * t * t * t * t * t : 1 + 16 * --t * t * t * t * t;
			},
			easeInSine(t) {
				return 1 - Math.cos(t * Math.PI / 2);
			},
			easeOutSine(t) {
				return Math.sin(t * Math.PI / 2);
			},
			easeInOutSine(t) {
				return (1 - Math.cos(t * Math.PI)) / 2;
			},
			easeInExpo(t) {
				return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
			},
			easeOutExpo(t) {
				return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
			},
			easeInOutExpo(t) {
				return t === 0 || t === 1 ? t : t < .5 ? Math.pow(2, 20 * t - 10) / 2 : 1 - Math.pow(2, 10 - 20 * t) / 2;
			},
			easeInCirc(t) {
				return 1 - Math.sqrt(1 - t * t);
			},
			easeOutCirc(t) {
				return Math.sqrt(1 - --t * t);
			},
			easeInOutCirc(t) {
				return t < .5 ? (1 - Math.sqrt(1 - 4 * t * t)) / 2 : (1 + Math.sqrt(1 - 4 * --t * t)) / 2;
			}
		};
		object;
		type;
		easing;
		duration;
		running = false;
		#callbacks = [];
		#completed = false;
		#startTime = null;
		#keys;
		#parsedKeys;
		#from;
		#to;
		/**
		* Creates a new tween.
		*
		* @param object the object to tween the properties on
		* @param from the state at the start of the tweening
		* @param to the state at the end of the tweening
		* @param duration the duration of the tweening
		* @param [easing='linear'] the type of the easing
		*     function or the easing function
		* @param [start=true] whether to start tweening automatically
		*/
		constructor(object, from, to, duration, easing, start) {
			super();
			this.object = object;
			const isFunction = typeof easing === "function";
			this.type = isFunction ? "function" : typeof easing === "string" ? easing : "linear";
			this.easing = isFunction ? easing : Tween.easings[this.type];
			this.duration = duration;
			const state = from ?? to;
			this.#keys = state ? Object.keys(state) : [];
			this.#parsedKeys = this.#parseKeys(this.#keys);
			this.#from = state && this.#getState(from);
			this.#to = state && this.#getState(to);
			if (start !== false) this.start();
		}
		/**
		* Calls the function when the tween completes, with the tweened object,
		* and returns a promise of its result, so tweens can be awaited and
		* chained. Unlike the callbacks of promises, the function is called right
		* in the frame that completes the tween, before it is drawn, so that the
		* next tween can follow without a gap.
		*
		* @param [callback] the function to call when the tween completes
		* @return a promise of the result of the function, or of the object
		*
		* @example {@paperscript}
		* // Tweens chaining:
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 40,
		*     fillColor: 'blue'
		* });
		* // Tween color from blue to red.
		* var tween = circle.tweenTo({ fillColor: 'red' }, 2000);
		* // When the first tween completes...
		* tween.then(function() {
		*     // ...tween color back to blue.
		*     circle.tweenTo({ fillColor: 'blue' }, 2000);
		* });
		*/
		then(callback) {
			return new Promise((resolve, reject) => {
				const complete = (object) => {
					try {
						resolve(callback ? callback(object) : object);
					} catch (error) {
						reject(error);
					}
				};
				if (this.#completed) complete(this.object);
				else this.#callbacks.push(complete);
			});
		}
		/**
		* Start tweening.
		*
		* @example {@paperscript}
		* // Manually start tweening.
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 40,
		*     fillColor: 'blue'
		* });
		* var tween = circle.tweenTo(
		*     { fillColor: 'red' },
		*     { duration: 2000, start: false }
		* );
		* tween.start();
		*/
		start() {
			this.#startTime = null;
			this.#completed = false;
			this.running = true;
			return this;
		}
		/**
		* Stop tweening.
		*
		* @example {@paperscript}
		* // Stop a tween before it completes.
		* var circle = Path.circle({
		*     center: view.center,
		*     radius: 40,
		*     fillColor: 'blue'
		* });
		* // Start tweening from blue to red for 2 seconds.
		* var tween = circle.tweenTo({ fillColor: 'red' }, 2000);
		* // After 1 second...
		* setTimeout(function(){
		*     // ...stop tweening.
		*     tween.stop();
		* }, 1000);
		*/
		stop() {
			this.running = false;
			return this;
		}
		/**
		* Sets the tweened properties to their values at the progress, from 0 at
		* the start to 1 at the end, applying the easing, and emits the update
		* event. Progress at or beyond 1 completes the tween. Running tweens call
		* it on each frame; it does nothing on tweens that aren't running.
		*
		* @param progress the progress of the tween, from 0 to 1
		* @return this tween itself, so calls can be chained
		*/
		update(progress) {
			if (this.running) {
				if (progress >= 1) {
					progress = 1;
					this.running = false;
					this.#completed = true;
				}
				const factor = this.easing(progress);
				const getValue = (value) => typeof value === "function" ? value(factor, progress) : value;
				for (const key of this.#keys) {
					const from = getValue(this.#from[key]);
					const to = getValue(this.#to[key]);
					const value = from && to && from.multiply && to.multiply ? to.subtract(from).multiply(factor).add(from) : (to - from) * factor + from;
					this.#setProperty(this.#parsedKeys[key], value);
				}
				if (this.responds("update")) this.emit("update", {
					progress,
					factor
				});
				if (this.#completed) {
					const callbacks = this.#callbacks;
					this.#callbacks = [];
					for (const callback of callbacks) callback(this.object);
				}
			}
			return this;
		}
		_handleFrame(time) {
			this.#startTime ??= time;
			this.update((time - this.#startTime) / this.duration);
		}
		#getState(state) {
			const result = {};
			for (const key of this.#keys) {
				const path = this.#parsedKeys[key];
				const current = this.#getProperty(path);
				let value;
				if (state) {
					const resolved = this.#resolveValue(current, state[key]);
					this.#setProperty(path, resolved);
					value = this.#getProperty(path);
					value = value?.clone ? value.clone() : value;
					this.#setProperty(path, current);
				} else value = current?.clone ? current.clone() : current;
				result[key] = value;
			}
			return result;
		}
		#resolveValue(current, value) {
			if (value) {
				if (Array.isArray(value) && value.length === 2) {
					const operator = value[0];
					return operator?.match?.(/^[+\-*/]=/) ? this.#calculate(current, operator[0], value[1]) : value;
				} else if (typeof value === "string") {
					const match = value.match(/^[+\-*/]=(.*)/);
					if (match) {
						const parsed = JSON.parse(match[1].replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, "\"$2\": "));
						return this.#calculate(current, value[0], parsed);
					}
				}
			}
			return value;
		}
		#calculate(left, operator, right) {
			const name = {
				"+": "add",
				"-": "subtract",
				"*": "multiply",
				"/": "divide"
			}[operator];
			if (name && left?.[name]) return left[name](right);
			switch (operator) {
				case "+": return left + right;
				case "-": return left - right;
				case "*": return left * right;
				case "/": return left / right;
			}
		}
		#parseKeys(keys) {
			const parsed = {};
			for (const key of keys) parsed[key] = key.replace(/\.([^.]*)/g, "/$1").replace(/\[['"]?([^'"\]]*)['"]?\]/g, "/$1").split("/");
			return parsed;
		}
		#getProperty(path, offset = 0) {
			let { object } = this;
			for (let i = 0, l = path.length - offset; i < l && object; i++) object = object[path[i]];
			return object;
		}
		#setProperty(path, value) {
			const destination = this.#getProperty(path, 1);
			if (destination) destination[path[path.length - 1]] = value;
		}
		static {
			registerClasses$1({ Tween: this });
			defineEvents(this, { onUpdate: {} });
		}
	};
	/**
	* The tweens of items, for `use(tween)` with `paper/core`, see the `use()`
	* function there.
	*/
	const tween$1 = { feature: {
		name: "tween",
		Tween
	} };

//#endregion
//#region src/svg/svgStyles.ts
	const entries = {
		fillColor: ["fill", "color"],
		fillRule: ["fill-rule", "string"],
		strokeColor: ["stroke", "color"],
		strokeWidth: ["stroke-width", "number"],
		strokeCap: ["stroke-linecap", "string"],
		strokeJoin: ["stroke-linejoin", "string"],
		strokeScaling: [
			"vector-effect",
			"lookup",
			{
				true: "none",
				false: "non-scaling-stroke"
			},
			function(item, value) {
				return !value && (item instanceof PathItem || item instanceof Shape || item instanceof TextItem);
			}
		],
		miterLimit: ["stroke-miterlimit", "number"],
		dashArray: ["stroke-dasharray", "array"],
		dashOffset: ["stroke-dashoffset", "number"],
		paintOrder: ["paint-order", "order"],
		fontFamily: ["font-family", "string"],
		fontWeight: ["font-weight", "font"],
		fontSize: ["font-size", "number"],
		letterTracking: ["letter-spacing", "tracking"],
		justification: [
			"text-anchor",
			"lookup",
			{
				justify: "start",
				start: "start",
				end: "end",
				left: "start",
				center: "middle",
				right: "end"
			}
		],
		opacity: [
			"opacity",
			"number",
			null,
			function(item, value) {
				return value !== 1;
			}
		],
		blendMode: [
			"mix-blend-mode",
			"style",
			null,
			function(item, value) {
				return value !== "normal";
			}
		]
	};
	/**
	* The style properties that SVG import and export convert, by their names.
	*
	* @private
	*/
	const svgStyles = {};
	for (const [property, entry] of Object.entries(entries)) {
		const [attribute, type, lookup, exportFilter] = entry;
		svgStyles[property] = {
			type,
			property,
			attribute,
			toSVG: lookup ?? null,
			fromSVG: lookup ? Object.fromEntries(Object.entries(lookup).map(([name, value]) => [value, name])) : null,
			exportFilter: exportFilter ?? null
		};
	}

//#endregion
//#region src/svg/svgElement.ts
	const svgNamespace = "http://www.w3.org/2000/svg";
	const xmlnsNamespace = "http://www.w3.org/2000/xmlns";
	const xlinkNamespace = "http://www.w3.org/1999/xlink";
	const attributeNamespace = {
		"href": xlinkNamespace,
		"xlink": xmlnsNamespace,
		"xmlns": xmlnsNamespace + "/",
		"xmlns:xlink": xmlnsNamespace + "/"
	};
	/**
	* Creates an SVG element with the tag and the attributes, with their numbers
	* formatted by the formatter.
	*
	* @private
	*/
	function createSvgElement(tag, attributes, formatter) {
		return setSvgAttributes(getDocument().createElementNS(svgNamespace, tag), attributes ?? {}, formatter);
	}
	/**
	* Returns the value of the node's attribute, read in its namespace if it has
	* one.
	*
	* @private
	*/
	function getSvgAttribute(node, name) {
		const namespace = attributeNamespace[name];
		const value = namespace ? node.getAttribute(name) || node.getAttributeNS(namespace, name) : node.getAttribute(name);
		return value === "null" ? null : value;
	}
	/**
	* Sets the attributes on the node, in their namespaces if they have one, with
	* their numbers formatted by the formatter.
	*
	* @private
	*/
	function setSvgAttributes(node, attributes, formatter) {
		for (const name in attributes) {
			let value = attributes[name];
			const namespace = attributeNamespace[name];
			if (typeof value === "number" && formatter) value = formatter.number(value);
			if (namespace) node.setAttributeNS(namespace, name, value);
			else node.setAttribute(name, value);
		}
		return node;
	}
	const geometryAttributes = [
		"d",
		"points",
		"transform",
		"x",
		"y",
		"width",
		"height",
		"cx",
		"cy",
		"r",
		"rx",
		"ry",
		"x1",
		"y1",
		"x2",
		"y2"
	];
	/**
	* Returns a hash of the geometry of the element and its descendants, which
	* tells svgImport whether another editor changed what svgExport wrote for an
	* item that it restores, see `data-paper-item`.
	*
	* @private
	*/
	function getGeometryHash(node) {
		let hash = 2166136261;
		for (const element of [node, ...node.querySelectorAll("*")]) for (const name of geometryAttributes) {
			const value = element.getAttribute(name);
			if (value != null) for (const char of `${name}=${value};`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
		}
		return (hash >>> 0).toString(16).padStart(8, "0");
	}

//#endregion
//#region src/svg/svgExport.ts
	function getTransform(matrix, options, coordinates, center) {
		const attrs = {};
		let { translation } = matrix;
		if (coordinates) {
			let point;
			if (matrix.isInvertible()) {
				matrix = matrix._shiftless();
				point = matrix._inverseTransform(translation);
				translation = null;
			} else point = new Point();
			attrs[center ? "cx" : "x"] = point.x;
			attrs[center ? "cy" : "y"] = point.y;
		}
		if (!matrix.isIdentity()) {
			const decomposed = matrix.decompose();
			if (decomposed) {
				const parts = [];
				const { rotation: angle, scaling: scale, skewing: skew } = decomposed;
				if (translation && !translation.isZero()) parts.push(`translate(${options.formatter.point(translation)})`);
				if (angle) parts.push(`rotate(${options.formatter.number(angle)})`);
				if (!isZero(scale.x - 1) || !isZero(scale.y - 1)) parts.push(`scale(${options.formatter.point(scale)})`);
				if (skew.x) parts.push(`skewX(${options.formatter.number(skew.x)})`);
				if (skew.y) parts.push(`skewY(${options.formatter.number(skew.y)})`);
				attrs.transform = parts.join(" ");
			} else attrs.transform = `matrix(${matrix.values.join(",")})`;
		}
		options.elementMatrix = matrix;
		return attrs;
	}
	function exportGroup(item, options) {
		const attrs = getTransform(item._matrix, options);
		const node = createSvgElement("g", attrs, options.formatter);
		for (const child of item._children) if (child.clipMask) {
			const clip = exportClip(child, options);
			setDefinition(child, clip, "clip", options);
			setSvgAttributes(node, { "clip-path": `url(#${clip.id})` });
		} else {
			const childNode = exportSVG(child, options);
			if (childNode) node.appendChild(childNode);
		}
		return node;
	}
	function exportClip(item, options) {
		const clip = createSvgElement("clipPath");
		function addItem(item) {
			if (item instanceof Group) {
				for (const child of item._children) if (!child._clipMask) addItem(child);
			} else {
				const node = exportSVG(item, options);
				if (node) clip.appendChild(node);
			}
		}
		if (item instanceof Group) {
			item = item.clone({ insert: false });
			item.matrix.apply(true, true);
		}
		addItem(item);
		return clip;
	}
	function exportRaster(item, options) {
		const attrs = getTransform(item._matrix, options, true);
		const { size, image } = item;
		const href = options.embedImages === false && image && "src" in image && image.src || item.toDataURL();
		attrs.x -= size.width / 2;
		attrs.y -= size.height / 2;
		if (options.reuseImages) {
			let node = getDefinition$1(href, "image", options);
			if (!node) {
				node = createSvgElement("image", {
					width: size.width,
					height: size.height,
					href
				}, options.formatter);
				setDefinition(href, node, "image", options);
			}
			attrs.href = `#${node.id}`;
			return createSvgElement("use", attrs, options.formatter);
		} else {
			attrs.width = size.width;
			attrs.height = size.height;
			attrs.href = href;
			return createSvgElement("image", attrs, options.formatter);
		}
	}
	function exportPath(item, options) {
		const { matchShapes } = options;
		const segmentsData = getSegmentsData(item);
		if (matchShapes && !segmentsData) {
			const shape = item.toShape(false);
			if (shape) return exportShape(shape, options);
		}
		const segments = item._segments;
		const { length } = segments;
		let type;
		const attrs = getTransform(item._matrix, options);
		if (matchShapes && length >= 2 && !item.hasHandles()) {
			if (length > 2) {
				type = item._closed ? "polygon" : "polyline";
				attrs.points = segments.map((segment) => options.formatter.point(segment._point)).join(" ");
			} else {
				type = "line";
				const start = segments[0]._point;
				const end = segments[1]._point;
				Object.assign(attrs, {
					x1: start.x,
					y1: start.y,
					x2: end.x,
					y2: end.y
				});
			}
		} else {
			type = "path";
			attrs.d = getPathData(item, options.precision);
		}
		if (segmentsData) attrs["data-paper-segments"] = segmentsData;
		return createSvgElement(type, attrs, options.formatter);
	}
	function exportShape(item, options) {
		let type = item._type;
		let radius = item._radius;
		const attrs = getTransform(item._matrix, options, true, type !== "rectangle");
		if (type === "rectangle") {
			type = "rect";
			const { width, height } = item._size;
			attrs.x -= width / 2;
			attrs.y -= height / 2;
			attrs.width = width;
			attrs.height = height;
			if (radius.isZero()) radius = null;
		}
		if (radius) {
			if (type === "circle") attrs.r = radius;
			else {
				attrs.rx = radius.width;
				attrs.ry = radius.height;
			}
		}
		return createSvgElement(type, attrs, options.formatter);
	}
	function exportCompoundPath(item, options) {
		const attrs = getTransform(item._matrix, options);
		const data = getPathData(item, options.precision);
		const segmentsData = getSegmentsData(item);
		if (data) attrs.d = data;
		if (segmentsData) attrs["data-paper-segments"] = segmentsData;
		return createSvgElement("path", attrs, options.formatter);
	}
	function getSegmentsData(item) {
		const paths = item._getPaths();
		let entries = null;
		let index = 0;
		for (const path of paths) for (const segment of path._segments) {
			const { _name: name, _data: data } = segment;
			const hasData = data && !equals(data, {});
			if (name || hasData) {
				const entry = {};
				if (name) entry.name = name;
				if (hasData) entry.data = data;
				entries ??= {};
				entries[index] = entry;
			}
			index++;
		}
		return entries && JSON.stringify(entries);
	}
	function exportSymbolItem(item, options) {
		const attrs = getTransform(item._matrix, options, true);
		const definition = item._definition;
		let node = getDefinition$1(definition, "symbol", options);
		const definitionItem = definition._item;
		const bounds = definitionItem.strokeBounds;
		if (!node) {
			node = createSvgElement("symbol", { viewBox: options.formatter.rectangle(bounds) });
			node.appendChild(exportSVG(definitionItem, {
				...options,
				isInSymbol: true
			}));
			setDefinition(definition, node, "symbol", options);
		}
		attrs.href = `#${node.id}`;
		attrs.x += bounds.x;
		attrs.y += bounds.y;
		attrs.width = bounds.width;
		attrs.height = bounds.height;
		attrs.overflow = "visible";
		return createSvgElement("use", attrs, options.formatter);
	}
	function exportGradient(color, options) {
		const inverse = options.elementMatrix.inverted();
		if (inverse && !inverse.isIdentity()) {
			color = color.clone();
			color.transform(inverse);
		}
		let gradientNode = getDefinition$1(color, "color", options);
		if (!gradientNode) {
			const { gradient, origin, destination } = color;
			const radial = gradient._radial;
			let attrs;
			if (radial) {
				const { aspect } = color;
				let { highlight } = color;
				let center = origin;
				attrs = { r: origin.getDistance(destination) };
				if (aspect !== 1) {
					const { angle } = destination.subtract(origin);
					const local = new Matrix().translate(origin).rotate(angle).scale(1, aspect);
					center = new Point();
					if (highlight) highlight = local._inverseTransform(highlight);
					attrs.gradientTransform = `translate(${options.formatter.point(origin)}) rotate(${options.formatter.number(angle)}) scale(1,${options.formatter.number(aspect)})`;
				}
				attrs.cx = center.x;
				attrs.cy = center.y;
				if (highlight) {
					attrs.fx = highlight.x;
					attrs.fy = highlight.y;
				}
			} else attrs = {
				x1: origin.x,
				y1: origin.y,
				x2: destination.x,
				y2: destination.y
			};
			attrs.gradientUnits = "userSpaceOnUse";
			gradientNode = createSvgElement(`${radial ? "radial" : "linear"}Gradient`, attrs, options.formatter);
			const stops = gradient._stops;
			for (let i = 0, l = stops.length; i < l; i++) {
				const { _color: stopColor, _offset: offset } = stops[i];
				const { alpha } = stopColor;
				attrs = { offset: offset == null ? i / (l - 1) : offset };
				if (stopColor) attrs["stop-color"] = stopColor.toCSS(true);
				if (alpha < 1) attrs["stop-opacity"] = alpha;
				gradientNode.appendChild(createSvgElement("stop", attrs, options.formatter));
			}
			setDefinition(color, gradientNode, "color", options);
		}
		return `url(#${gradientNode.id})`;
	}
	function exportPattern(color, options) {
		const matrix = options.elementMatrix;
		const inverse = matrix.inverted();
		if (inverse && !inverse.isIdentity()) {
			color = color.clone();
			color.transform(inverse);
		}
		let patternNode = getDefinition$1(color, "pattern", options);
		if (!patternNode) {
			const { pattern } = color;
			const cell = pattern._getRepeat()?.bounds ?? new Rectangle();
			const { transform } = getTransform(color.matrix, options);
			const attrs = {
				x: cell.x,
				y: cell.y,
				width: cell.width,
				height: cell.height,
				viewBox: options.formatter.rectangle(cell),
				patternUnits: "userSpaceOnUse"
			};
			if (transform) attrs.patternTransform = transform;
			patternNode = createSvgElement("pattern", attrs, options.formatter);
			const content = exportSVG(pattern._item, options);
			for (const offset of pattern._getOffsets(cell)) if (offset.isZero()) patternNode.appendChild(content);
			else {
				const group = createSvgElement("g", getTransform(new Matrix().translate(offset), options), options.formatter);
				group.appendChild(content.cloneNode(true));
				patternNode.appendChild(group);
			}
			setDefinition(color, patternNode, "pattern", options);
		}
		options.elementMatrix = matrix;
		return `url(#${patternNode.id})`;
	}
	function exportShadow(item, options) {
		const box = item.internalBounds;
		if (!box.width || !box.height) return null;
		const { shadowOffset: offset, shadowBlur } = item._style;
		const color = item._style.shadowColor;
		const deviation = shadowBlur / 2;
		const bounds = item.getStrokeBounds(new Matrix());
		const rect = bounds.unite(new Rectangle(bounds.point.add(offset), bounds.size)).expand(6 * deviation);
		const region = new Matrix().scale(100 / box.width, 100 / box.height).translate(box.point.negate())._transformBounds(rect);
		const filter = createSvgElement("filter");
		function add(type, attrs) {
			filter.appendChild(createSvgElement(type, attrs, options.formatter));
		}
		for (const key of [
			"x",
			"y",
			"width",
			"height"
		]) filter.setAttribute(key, `${options.formatter.number(region[key])}%`);
		if (deviation > 0) add("feGaussianBlur", {
			in: "SourceAlpha",
			stdDeviation: deviation,
			result: "blur"
		});
		add("feOffset", {
			in: deviation > 0 ? "blur" : "SourceAlpha",
			dx: offset.x,
			dy: offset.y,
			result: "offset"
		});
		add("feFlood", {
			"flood-color": color.toCSS(true),
			"flood-opacity": color.alpha,
			"result": "color"
		});
		add("feComposite", {
			in: "color",
			in2: "offset",
			operator: "in",
			result: "shadow"
		});
		add("feComposite", {
			in: "SourceGraphic",
			in2: "shadow",
			operator: "over"
		});
		setDefinition(item, filter, "filter", options);
		return `url(#${filter.id})`;
	}
	function exportText(item, options) {
		const attrs = getTransform(item._matrix, options, true);
		const isPointText = item instanceof PointText;
		if (isPointText && item.letterRotation) attrs.rotate = item.letterRotation;
		const node = createSvgElement("text", attrs, options.formatter);
		const story = item._story;
		const lines = item._getLayout();
		function createSpan(content, style, attributes, isParagraph) {
			const spanAttrs = { ...attributes };
			for (const entry of Object.values(svgStyles)) {
				const { property } = entry;
				if (property in story._paragraphKeys === isParagraph && item[property] === void 0) {
					const value = style[property];
					if (value !== void 0) setAttributes(spanAttrs, [], entry, value, options);
				}
			}
			if (isPointText && !isParagraph && item.letterRotation === void 0) spanAttrs.rotate = style.letterRotation;
			const span = createSvgElement("tspan", spanAttrs, options.formatter);
			if (content != null) span.textContent = content;
			return span;
		}
		function addRuns(parent, line) {
			const runs = [];
			for (const piece of line.pieces) {
				const last = runs.at(-1);
				if (last?.style.equals(piece.style)) last.content += piece.content;
				else runs.push({
					content: piece.content,
					style: piece.style
				});
			}
			if (runs.some((run) => createSpan(null, run.style, null, false).attributes.length > 0)) for (const run of runs) parent.appendChild(createSpan(run.content, run.style, null, false));
			else parent.textContent = runs.map((run) => run.content).join("");
		}
		if (isPointText) {
			if (lines.length > 1) for (const line of lines) {
				const paragraph = story._getParagraph(line.start).style;
				const side = getJustificationSide(paragraph.justification, paragraph.direction);
				const span = createSpan(null, paragraph, {
					x: attrs.x + line.x + (side === "right" ? line.width : side === "center" ? line.width / 2 : 0),
					y: attrs.y + line.y
				}, true);
				addRuns(span, line);
				node.appendChild(span);
			}
			else if (lines.length) addRuns(node, lines[0]);
		} else {
			const { justification } = item;
			const anchor = justification && justification !== "left" && { "text-anchor": "start" };
			for (const line of lines) {
				const span = createSvgElement("tspan", Object.assign({
					x: attrs.x + line.x,
					y: attrs.y + line.y
				}, anchor), options.formatter);
				for (const piece of line.pieces) {
					const angle = piece.rotation;
					const origin = new Point(piece.dx || 0, 0).rotate(angle).add(piece.x, line.y + piece.y);
					const pieceAttrs = {
						x: attrs.x + origin.x,
						y: attrs.y + origin.y
					};
					if (angle) pieceAttrs.rotate = angle;
					span.appendChild(createSpan(piece.content, piece.style, pieceAttrs, false));
				}
				node.appendChild(span);
			}
		}
		return node;
	}
	const exporters = {
		Group: exportGroup,
		Layer: exportGroup,
		Raster: exportRaster,
		Path: exportPath,
		Shape: exportShape,
		CompoundPath: exportCompoundPath,
		SymbolItem: exportSymbolItem,
		PointText: exportText,
		PathText: exportText,
		AreaText: exportText
	};
	const cssBlendModes = /* @__PURE__ */ new Set([
		"normal",
		"multiply",
		"screen",
		"overlay",
		"darken",
		"lighten",
		"color-dodge",
		"color-burn",
		"hard-light",
		"soft-light",
		"difference",
		"exclusion",
		"hue",
		"saturation",
		"color",
		"luminosity"
	]);
	function setAttributes(attrs, style, entry, value, options) {
		const { type, attribute } = entry;
		if (type === "color" && value != null) {
			const { alpha } = value;
			if (alpha < 1) attrs[`${attribute}-opacity`] = alpha;
		}
		if (type === "style") {
			if (cssBlendModes.has(value)) style.push(`${attribute}: ${value}`);
			else attrs["data-paper-blend-mode"] = value;
		} else if (type === "font") {
			const font = `${value}`.match(/^(.*?)\s*\b(italic|oblique)\b\s*(.*)$/i);
			attrs[attribute] = font ? `${font[1]} ${font[3]}`.trim() || "normal" : value;
			if (font) attrs["font-style"] = font[2].toLowerCase();
		} else attrs[attribute] = value == null ? "none" : type === "color" ? value.gradient ? exportGradient(value, options) : value.pattern ? exportPattern(value, options) : value.toCSS(true) : type === "array" ? value.join(",") : type === "lookup" ? entry.toSVG[value] : type === "tracking" ? value && `${value / 1e3}em` : value;
	}
	function applyStyle(item, node, options, isRoot) {
		const attrs = {};
		const parent = isRoot ? null : item.parent;
		const parentStyle = parent ? options.parentStyles[parent.id] ??= {} : {};
		const isGroup = item instanceof Group;
		const style = [];
		const values = item;
		const parentValues = parent;
		if (item._name != null) attrs.id = item._name;
		for (const entry of Object.values(svgStyles)) {
			const { property } = entry;
			const value = values[property];
			const isPaintServer = entry.type === "color" && value && (value.gradient || value.pattern);
			if (parent && !(property in parentStyle)) parentStyle[property] = parentValues[property];
			if (value !== void 0 && !(options.isInSymbol && (isGroup || item._style._values[property] === void 0)) && (isPaintServer ? !isGroup : entry.exportFilter ? entry.exportFilter(item, value) : options.reduceAttributes === false || !parent || !equals(parentStyle[property], value))) setAttributes(attrs, style, entry, value, options);
		}
		const filter = item._style._get("shadowColor", true) && item.hasShadow() && exportShadow(item, options);
		if (filter) attrs.filter = filter;
		if (style.length) attrs.style = style.join(";");
		if (!item._visible) attrs.visibility = "hidden";
		return setSvgAttributes(node, attrs, options.formatter);
	}
	function getDefinition$1(item, type, options) {
		return options.definitions.svgs[getDefinitionKey(item, type)];
	}
	function setDefinition(item, node, type, options) {
		const { ids, svgs } = options.definitions;
		const typeId = ids[type] = (ids[type] || 0) + 1;
		node.id = `${options.idPrefix || ""}${type}-${typeId}`;
		svgs[getDefinitionKey(item, type)] = node;
	}
	function getDefinitionKey(item, type) {
		return `${type}-${typeof item === "string" ? item : item._id || item.__id || (item.__id = getUID("svg"))}`;
	}
	function exportDefinitions(node, options) {
		let svg = node;
		const definitions = Object.values(options.definitions.svgs);
		if (definitions.length) {
			if (node.nodeName.toLowerCase() !== "svg") {
				svg = createSvgElement("svg");
				svg.appendChild(node);
			}
			const defs = svg.insertBefore(createSvgElement("defs"), svg.firstChild);
			for (const definition of definitions) defs.appendChild(definition);
		}
		return options.asString ? new (getDocument()).defaultView.XMLSerializer().serializeToString(svg).replace(/<defs>|<\/filter>|<\/defs>/g, "$&\n") : svg;
	}
	function exportSVG(item, options, isRoot) {
		const output = getEffectReplacement(item);
		if (output) {
			const node = exportSVG(output, options, isRoot);
			node?.setAttribute("data-paper-item", JSON.stringify({
				check: getGeometryHash(node),
				item: item.exportJSON({
					asString: false,
					precision: options.precision
				})
			}));
			return node;
		}
		let proto = Object.getPrototypeOf(item);
		while (proto && !Object.hasOwn(exporters, proto.className)) proto = Object.getPrototypeOf(proto);
		let node = proto && exporters[proto.className](item, options);
		if (node) {
			const { processNode } = options;
			if (processNode) node = processNode({
				item,
				node
			}) || node;
			const data = JSON.stringify(item._data);
			if (data && data !== "{}" && data !== "null") node.setAttribute("data-paper-data", data);
			if (item instanceof Layer) node.setAttribute("data-paper-layer", "");
		}
		return node && applyStyle(item, node, options, isRoot);
	}
	function setOptions(options) {
		return {
			...options,
			formatter: new Formatter(options?.precision),
			definitions: {
				ids: {},
				svgs: {}
			},
			parentStyles: {},
			elementMatrix: new Matrix()
		};
	}
	function exportRoot(items, view, bounds, options) {
		const mx = options.matrix || bounds === "view" && view._matrix;
		const matrix = mx ? new Matrix(mx) : null;
		const rect = bounds === "view" ? new Rectangle([0, 0], view.viewSize) : bounds === "content" ? getCombinedBounds(items, matrix, { stroke: true }).rect : bounds && Rectangle.from(bounds);
		const attrs = {
			"version": "1.1",
			"xmlns": svgNamespace,
			"xmlns:xlink": xlinkNamespace
		};
		if (rect) {
			attrs.width = rect.width;
			attrs.height = rect.height;
			if (rect.x || rect.x === 0 || rect.y || rect.y === 0) attrs.viewBox = options.formatter.rectangle(rect);
		}
		const node = createSvgElement("svg", attrs, options.formatter);
		let parent = node;
		if (matrix && !matrix.isIdentity()) parent = node.appendChild(createSvgElement("g", getTransform(matrix, options), options.formatter));
		for (const item of items) parent.appendChild(exportSVG(item, options, true));
		return exportDefinitions(node, options);
	}
	function exportItemSVG(item, exportOptions) {
		const options = setOptions(exportOptions);
		const { bounds } = options;
		return bounds || options.matrix ? exportRoot([item], item.view, bounds, options) : exportDefinitions(exportSVG(item, options, true), options);
	}
	function exportProjectSVG(project, exportOptions) {
		const options = setOptions(exportOptions);
		return exportRoot(project._children, project.view, options.bounds !== void 0 ? options.bounds : "view", options);
	}

//#endregion
//#region src/svg/svgImport.ts
	const units = {
		in: 96,
		pt: 96 / 72,
		pc: 16,
		cm: 96 / 2.54,
		mm: 96 / 25.4
	};
	function parseLength(value) {
		const unit = /(in|pt|pc|cm|mm)\s*$/.exec(value);
		return parseFloat(value) * (unit ? units[unit[1]] : 1);
	}
	function getValue(node, options, name, isString, allowNull, allowPercent, defaultValue) {
		const value = getSvgAttribute(node, name) || defaultValue;
		const res = value == null ? allowNull ? null : isString ? "" : 0 : isString ? value : parseLength(value);
		return value && /%\s*$/.test(value) ? res / 100 * (allowPercent ? 1 : options.rootSize[/x|^width/.test(name) ? "width" : "height"]) : res;
	}
	function getPoint(node, options, nameX, nameY, allowNull, allowPercent, defaultX, defaultY) {
		const x = getValue(node, options, nameX || "x", false, allowNull, allowPercent, defaultX);
		const y = getValue(node, options, nameY || "y", false, allowNull, allowPercent, defaultY);
		return allowNull && (x == null || y == null) ? null : new Point(x, y);
	}
	function getSize(node, options, nameWidth, nameHeight, allowNull, allowPercent) {
		const width = getValue(node, options, nameWidth || "width", false, allowNull, allowPercent);
		const height = getValue(node, options, nameHeight || "height", false, allowNull, allowPercent);
		return allowNull && (width == null || height == null) ? null : new Size(width, height);
	}
	function convertValue(value, type, lookup, options) {
		return value === "none" ? null : type === "number" ? parseLength(value) : type === "array" ? value ? value.split(/[\s,]+/g).map(parseLength) : [] : type === "color" ? getDefinition(value, options) || value : type === "lookup" ? lookup[value] : type === "order" ? /^(markers\s+)?stroke\b/.test(value) ? "stroke" : "fill" : value;
	}
	function importGroup(node, type, options, isRoot) {
		const isClip = type === "clippath" || type === "mask";
		const isDefs = type === "defs";
		const isPattern = type === "pattern";
		let item = new (node.hasAttribute("data-paper-layer") ? Layer : Group)();
		const project = item._project;
		const currentStyle = project._currentStyle;
		const parentSize = options.rootSize;
		const children = [];
		if (!isClip && !isDefs && !isPattern) {
			item = applyAttributes(item, node, options, isRoot);
			project._currentStyle = new Style(item._style);
		}
		try {
			if (type === "svg" && !isRoot) options.rootSize = new Size(getValue(node, options, "width", false, false, false, "100%"), getValue(node, options, "height", false, false, false, "100%"));
			if (isRoot) for (const defs of node.querySelectorAll("defs")) importNode(defs, options, false);
			for (const childNode of node.childNodes) {
				let child;
				if (childNode.nodeType === 1 && !/^defs$/i.test(childNode.nodeName) && (child = importNode(childNode, options, false)) && !(child instanceof SymbolDefinition)) children.push(child);
			}
			item.addChildren(children);
			if (isClip) {
				item = applyAttributes(item.reduce(), node, options, isRoot);
				if (type === "mask" && !isClipMask(item, getSvgAttribute(node, "mask-type") === "alpha")) console.warn(`Approximating SVG mask '${node.id}' as a clipping mask.`);
			}
		} finally {
			project._currentStyle = currentStyle;
			options.rootSize = parentSize;
		}
		if (isClip || isDefs) {
			item.remove();
			return null;
		}
		return item;
	}
	function isClipMask(item, isAlpha) {
		if (item.opacity !== 1) return false;
		if (item instanceof Group) return item._children.every((child) => isClipMask(child, isAlpha));
		const color = item.fillColor;
		return (item instanceof PathItem || item instanceof Shape) && !item.hasStroke() && !!color && !color.gradient && !color.pattern && color.alpha === 1 && (isAlpha || color.brightness === 1 && color.saturation === 0);
	}
	function importPoly(node, type) {
		const coords = node.getAttribute("points")?.match(/[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/g) ?? [];
		const points = [];
		for (let i = 0, l = coords.length; i < l; i += 2) points.push(new Point(parseFloat(coords[i]), parseFloat(coords[i + 1])));
		const path = new Path(points);
		if (type === "polygon") path.closePath();
		return path;
	}
	function importPath(node) {
		return PathItem.create(node.getAttribute("d") ?? "");
	}
	function importGradient(node, type, options) {
		const definition = getDefinitionById((getValue(node, options, "href", true) || "").substring(1), options);
		const radial = type === "radialgradient";
		let gradient;
		if (definition) {
			gradient = definition.gradient;
			if (gradient._radial !== radial) {
				gradient = gradient.clone();
				gradient._radial = radial;
			}
		} else {
			const stops = [];
			for (const child of node.children) stops.push(applyAttributes(new GradientStop(), child, options));
			gradient = new Gradient(stops, radial);
		}
		let origin;
		let destination;
		let highlight = null;
		const scaleToBounds = getValue(node, options, "gradientUnits", true) !== "userSpaceOnUse";
		if (radial) {
			origin = getPoint(node, options, "cx", "cy", false, scaleToBounds, "50%", "50%");
			destination = origin.add(getValue(node, options, "r", false, false, scaleToBounds, "50%"), 0);
			highlight = getPoint(node, options, "fx", "fy", true, scaleToBounds);
		} else {
			origin = getPoint(node, options, "x1", "y1", false, scaleToBounds, "0%", "0%");
			destination = getPoint(node, options, "x2", "y2", false, scaleToBounds, "100%", "0%");
		}
		const color = applyAttributes(new Color(gradient, origin, destination, highlight), node, options);
		color._scaleToBounds = scaleToBounds;
		return null;
	}
	function importPattern(node, type, options) {
		const item = importGroup(node, type, options);
		const tile = new Rectangle(getPoint(node, options), getSize(node, options));
		const viewBox = getValue(node, options, "viewBox", true);
		const matrix = new Matrix().translate(tile.point);
		if (viewBox) {
			const rect = new Rectangle(convertValue(viewBox, "array"));
			matrix.scale(tile.size.divide(rect.size)).translate(rect.point.negate());
		}
		item.transform(matrix);
		const content = tile.contains(item.strokeBounds) ? item : new Group({
			children: [Path.rectangle(tile), item],
			clipped: true,
			insert: false
		});
		applyAttributes(new Color(new PatternDefinition(content, { size: tile.size })), node, options);
		return null;
	}
	const importers = {
		"#document"(node, type, options, isRoot) {
			for (const child of node.childNodes) if (child.nodeType === 1) return importNode(child, options, isRoot);
		},
		"g": importGroup,
		"svg": importGroup,
		"clippath": importGroup,
		"mask": importGroup,
		"polygon": importPoly,
		"polyline": importPoly,
		"path": importPath,
		"lineargradient": importGradient,
		"radialgradient": importGradient,
		"pattern": importPattern,
		"image"(node, type, options) {
			const source = getValue(node, options, "href", true);
			if (options.fetchImages === false && !/^data:/.test(source)) return null;
			const raster = new Raster({
				crossOrigin: options.crossOrigin,
				source
			});
			const align = /none|x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(getValue(node, options, "preserveAspectRatio", true)) || [
				null,
				"Mid",
				"Mid"
			];
			raster.on("load", () => {
				const imageSize = raster.size;
				let size = getSize(node, options, null, null, true) ?? imageSize;
				let point = getPoint(node, options);
				if (align[0] !== "none") {
					const factors = {
						Min: 0,
						Mid: .5,
						Max: 1
					};
					const fitted = imageSize.multiply(Math.min(size.width / imageSize.width, size.height / imageSize.height));
					point = point.add(size.subtract(fitted).multiply([factors[align[1]], factors[align[2]]]));
					size = fitted;
				}
				const center = point.add(size.divide(2));
				raster._matrix.append(new Matrix().translate(center).scale(size.divide(imageSize)));
			});
			return raster;
		},
		"symbol"(node, type, options, isRoot) {
			const { project } = getScope();
			const style = project._currentStyle;
			project._currentStyle = new Style(null, null, project);
			try {
				return new SymbolDefinition(importGroup(node, type, options, isRoot));
			} finally {
				project._currentStyle = style;
			}
		},
		"defs": importGroup,
		"use"(node, type, options) {
			const id = (getValue(node, options, "href", true) || "").substring(1);
			const definition = getDefinitionById(id, options);
			const point = getPoint(node, options);
			let item = null;
			if (definition instanceof SymbolDefinition) item = definition.place(point);
			else if (definition && !options.used[id]) {
				options.used[id] = true;
				const { project } = getScope();
				const currentStyle = project._currentStyle;
				project._currentStyle = new Style(applyAttributes(new Group(), node, options)._style);
				try {
					item = importNode(getElementById(id), options, false).translate(point);
				} finally {
					project._currentStyle = currentStyle;
					delete options.used[id];
				}
			}
			return item;
		},
		"circle"(node, type, options) {
			return Shape.circle(getPoint(node, options, "cx", "cy"), getValue(node, options, "r"));
		},
		"ellipse"(node, type, options) {
			return Shape.ellipse({
				center: getPoint(node, options, "cx", "cy"),
				radius: getSize(node, options, "rx", "ry")
			});
		},
		"rect"(node, type, options) {
			const rx = getValue(node, options, "rx", false, true);
			const ry = getValue(node, options, "ry", false, true);
			return Shape.rectangle(new Rectangle(getPoint(node, options), getSize(node, options)), new Size(rx == null ? ry || 0 : rx, ry == null ? rx || 0 : ry));
		},
		"line"(node, type, options) {
			return Path.line(getPoint(node, options, "x1", "y1"), getPoint(node, options, "x2", "y2"));
		},
		"text": importText,
		"switch": importGroup
	};
	function importText(node, type, options, isRoot) {
		const text = new PointText(getPoint(node, options).add(getPoint(node, options, "dx", "dy")));
		const lineNodes = Array.from(node.children).filter((child) => /^tspan$/i.test(child.nodeName) && child.hasAttribute("y"));
		const lines = lineNodes.length > 1 ? lineNodes : [node];
		const spans = [];
		const addSpans = (parent, position) => {
			for (const child of Array.from(parent.childNodes)) if (child.nodeType === 1) {
				const element = child;
				const span = /^tspan$/i.test(element.nodeName) && {
					node: element,
					start: position,
					end: position
				};
				if (span) spans.push(span);
				position = addSpans(element, position);
				if (span) span.end = position;
			} else position += child.textContent?.length ?? 0;
			return position;
		};
		const contents = [];
		let offset = 0;
		for (const line of lines) {
			const lineText = line.textContent ?? "";
			const trimmed = lineText.trim();
			const from = lineText.length - lineText.trimStart().length;
			const count = spans.length;
			if (line !== node) spans.push({
				node: line,
				start: 0,
				end: lineText.length
			});
			addSpans(line, 0);
			for (let i = count; i < spans.length; i++) {
				const span = spans[i];
				span.start = offset + clamp(span.start - from, 0, trimmed.length);
				span.end = offset + clamp(span.end - from, 0, trimmed.length);
			}
			contents.push(trimmed);
			offset += trimmed.length + 1;
		}
		const content = contents.join("\n");
		text.content = content;
		const applyRotation = (element, start, end) => {
			const angles = (element.getAttribute("rotate") ?? "").split(/[\s,]+/).map(parseFloat).filter(isFinite);
			let index = 0;
			for (let i = start; i < end && index < angles.length;) {
				const size = String.fromCodePoint(content.codePointAt(i)).length;
				const isLast = index === angles.length - 1;
				if (content[i] !== "\n") text.getRange(i, isLast ? end : i + size).letterRotation = angles[index++];
				i += size;
			}
		};
		const item = applyAttributes(text, node, options, isRoot);
		applyRotation(node, 0, content.length);
		for (const { node: span, start, end } of spans) if (start < end) {
			applyAttributes(text.getRange(start, end), span, options);
			if (lines.includes(span) || !(span.hasAttribute("x") || span.hasAttribute("y"))) applyRotation(span, start, end);
		}
		return item;
	}
	function applyTransform(item, value, name, node) {
		if (item.transform) {
			const transforms = (node.getAttribute(name) || "").split(/\)\s*/g);
			const matrix = new Matrix();
			for (const transform of transforms) {
				if (!transform) break;
				const parts = transform.split(/\(\s*/);
				const command = parts[0].trim();
				const v = parts[1].split(/[\s,]+/g).map(parseFloat);
				switch (command) {
					case "matrix":
						matrix.append(new Matrix(v[0], v[1], v[2], v[3], v[4], v[5]));
						break;
					case "rotate":
						matrix.rotate(v[0], new Point(v[1] || 0, v[2] || 0));
						break;
					case "translate":
						matrix.translate(v[0], v[1] || 0);
						break;
					case "scale":
						matrix.scale(v);
						break;
					case "skewX":
						matrix.skew(v[0], 0);
						break;
					case "skewY": matrix.skew(0, v[0]);
				}
			}
			item.transform(matrix);
		}
	}
	function applyClipMask(item, value, name, node, styles, options) {
		let clip = getDefinition(value, options);
		if (clip) {
			clip = clip.clone();
			clip.clipMask = true;
			if (item instanceof Group) item.insertChild(0, clip);
			else return new Group([clip, item]);
		}
	}
	function applyOpacity(item, value, name) {
		const color = item[name === "fill-opacity" ? "fillColor" : "strokeColor"];
		if (color) color.alpha = parseFloat(value);
	}
	const shadowPrimitives = "feOffset,feFlood,feComposite,feComposite";
	function getFilterShadow(filter) {
		const nodes = Array.from(filter?.children ?? []);
		const names = nodes.map((node) => node.nodeName).join();
		const blur = names === `feGaussianBlur,${shadowPrimitives}` && nodes.shift();
		if (!blur && names !== shadowPrimitives) return null;
		const [offset, flood] = nodes;
		const color = new Color(flood.getAttribute("flood-color") || "black");
		const opacity = flood.getAttribute("flood-opacity");
		if (opacity) color.alpha *= parseFloat(opacity);
		return {
			color,
			blur: blur ? 2 * parseFloat(blur.getAttribute("stdDeviation") ?? "") : 0,
			offset: new Point(parseFloat(offset.getAttribute("dx") ?? "") || 0, parseFloat(offset.getAttribute("dy") ?? "") || 0)
		};
	}
	function getCssShadow(value) {
		const match = value.match(/^\s*drop-shadow\((.*)\)\s*$/);
		const color = match?.[1].match(/(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]+|\b[a-z]+\b/i);
		const lengths = match?.[1].replace(color?.[0] ?? "", "").match(/-?[\d.]+/g);
		return lengths && lengths.length >= 2 ? {
			color: new Color(color?.[0] ?? "black"),
			blur: parseFloat(lengths[2]) || 0,
			offset: new Point(parseFloat(lengths[0]), parseFloat(lengths[1]))
		} : null;
	}
	const attributes = {};
	const inheritedAttributes = /* @__PURE__ */ new Set();
	for (const entry of Object.values(svgStyles)) {
		const { attribute, property, type, fromSVG } = entry;
		if (property in Style.prototype) inheritedAttributes.add(attribute);
		attributes[attribute] = function(item, value, name, node, styles, options) {
			if (property in item) {
				item[property] = convertValue(value, type, fromSVG, options);
				if (type === "color") {
					const color = item[property];
					if (color?._scaleToBounds) {
						const { bounds } = item;
						color.transform(new Matrix().translate(bounds.point).scale(bounds.size));
					}
				}
			}
		};
	}
	Object.assign(attributes, {
		"id"(item, value, name, node, styles, options) {
			options.definitions[value] = item;
			if ("name" in item && value !== +value + "") item.name = value;
		},
		"clip-path": applyClipMask,
		"mask": applyClipMask,
		"gradientTransform": applyTransform,
		"patternTransform": applyTransform,
		"transform": applyTransform,
		"fill-opacity": applyOpacity,
		"stroke-opacity": applyOpacity,
		"visibility"(item, value) {
			if ("visible" in item) item.visible = value === "visible";
		},
		"display"(item, value) {
			if ("visible" in item) item.visible = value !== null;
		},
		"filter"(item, value) {
			const shadow = value && !(item instanceof Group) && "shadowColor" in item && (/^url\(/.test(value) ? getFilterShadow(getElementById(getDefinitionId(value))) : getCssShadow(value));
			if (shadow) {
				item.shadowColor = shadow.color;
				item.shadowBlur = shadow.blur;
				item.shadowOffset = shadow.offset;
			}
		},
		"data-paper-blend-mode"(item, value) {
			if ("blendMode" in item) item.blendMode = value;
		},
		"font-style"(item, value) {
			if ("fontWeight" in item && /^(italic|oblique)$/.test(value)) {
				const weight = `${item.fontWeight}`.replace(/\s*\b(italic|oblique)\b/gi, "");
				item.fontWeight = /^(normal|400)$/.test(weight) ? value : `${weight} ${value}`;
			}
		},
		"letter-spacing"(item, value) {
			if ("letterTracking" in item) {
				const amount = parseFloat(value) || 0;
				item.letterTracking = 1e3 * (/em$/.test(value) ? amount : amount / parseFloat(item.fontSize));
			}
		},
		"stop-color"(item, value) {
			if ("color" in item) item.color = value;
		},
		"stop-opacity"(item, value) {
			if (item._color) item._color.alpha = parseFloat(value);
		},
		"offset"(item, value) {
			if ("offset" in item) {
				const percent = value.match(/(.*)%$/);
				item.offset = percent ? percent[1] / 100 : parseFloat(value);
			}
		},
		"viewBox"(item, value, name, node, styles, options) {
			const rect = new Rectangle(convertValue(value, "array"));
			const size = getSize(node, options, null, null, true);
			let group;
			let matrix;
			if (item instanceof Group) {
				const scale = size?.divide(rect.size) ?? 1;
				matrix = new Matrix().scale(scale).translate(rect.point.negate());
				group = item;
			} else if (item instanceof SymbolDefinition) {
				if (size) rect.size = size;
				group = item._item;
			}
			if (group) {
				if (getAttribute(node, "overflow", styles) !== "visible") {
					const clip = Shape.rectangle(rect);
					clip.clipMask = true;
					group.addChild(clip);
				}
				if (matrix) group.transform(matrix);
			}
		}
	});
	function getAttribute(node, name, styles) {
		const style = camelize(name);
		let value = node.style?.[style];
		if (!value) {
			value = node.attributes[name]?.value;
			if (!value && node.style && styles.node[style] !== styles.parent[style]) value = styles.node[style];
		}
		return !value ? void 0 : value === "none" ? null : value;
	}
	/**
	* Converts various SVG styles and attributes into Paper.js styles and
	* attributes and applies them to the passed item.
	*
	* @param node an SVG node to read style and attributes from
	* @param item the item to apply the style and attributes to
	*/
	function applyAttributes(item, node, options, isRoot, isInherited) {
		const parent = node.parentNode;
		const styles = {
			node: getStyles(node) ?? {},
			parent: !isRoot && getStyles(parent) || {}
		};
		if (isRoot && !styles.node.fill && "fillColor" in item) item.fillColor = "black";
		for (const [name, apply] of Object.entries(attributes)) {
			const value = isInherited && inheritedAttributes.has(name) ? void 0 : getAttribute(node, name, styles);
			item = value !== void 0 && apply(item, value, name, node, styles, options) || item;
		}
		return item;
	}
	function getDefinitionById(id, options) {
		if (id && !options.definitions[id]) {
			const node = getElementById(id);
			if (node) importNode(node, options, false);
		}
		return options.definitions[id];
	}
	function getDefinitionId(value) {
		const name = (value?.match(/\((?:["'#]*)([^"')]+)/))?.[1];
		const window = getWindow();
		return name && window ? name.replace(window.location.href.split("#")[0] + "#", "") : name;
	}
	function getDefinition(value, options) {
		const id = getDefinitionId(value);
		let res = id && getDefinitionById(id, options);
		if (res?._scaleToBounds) {
			res = res.clone();
			res._scaleToBounds = true;
		}
		return res;
	}
	function getData(node) {
		let data = null;
		const json = node.getAttribute("data-paper-data");
		for (const { name, value } of node.attributes) {
			const match = name.match(/^data-(?!paper-)(.+)$/);
			if (match) {
				data ??= {};
				data[camelize(match[1])] = value;
			}
		}
		return json ? Object.assign(data ?? {}, JSON.parse(json)) : data;
	}
	function setSegmentsData(item, node) {
		const json = node.getAttribute("data-paper-segments");
		if (json) {
			const entries = JSON.parse(json);
			const segments = item._getPaths().flatMap((path) => path._segments);
			if (Math.max(...Object.keys(entries).map(Number)) < segments.length) for (const [index, entry] of Object.entries(entries)) {
				const segment = segments[+index];
				if (entry.name) segment.name = entry.name;
				if (entry.data) segment._data = entry.data;
			}
		}
	}
	function restoreItem(node) {
		const json = node.getAttribute("data-paper-item");
		if (json) {
			const { check, item } = JSON.parse(json);
			if (check === getGeometryHash(node)) return Base.importJSON(item);
		}
		return null;
	}
	let sandbox;
	function getSandbox() {
		if (!sandbox?.contentDocument) {
			const document = getDocument();
			sandbox = document.createElement("iframe");
			sandbox.setAttribute("sandbox", "allow-same-origin");
			sandbox.style.cssText = "position: absolute; visibility: hidden; width: 0; height: 0; border: 0";
			document.body.appendChild(sandbox);
			const doc = sandbox.contentDocument;
			const meta = doc.createElement("meta");
			meta.httpEquiv = "Content-Security-Policy";
			meta.content = "default-src 'none'; style-src 'unsafe-inline'";
			doc.head.appendChild(meta);
		}
		return sandbox.contentDocument.body;
	}
	function getElementById(id) {
		return getSandbox().ownerDocument.getElementById(id);
	}
	function importNode(node, options, isRoot) {
		const type = node.nodeName.toLowerCase();
		const isElement = type !== "#document";
		let container;
		let parent = null;
		let next = null;
		if (isRoot && isElement) {
			options.rootSize = getScope().view.size;
			options.rootSize = getSize(node, options, null, null, true) ?? options.rootSize;
			container = createSvgElement("svg", { style: "stroke-width: 1px; stroke-miterlimit: 10" });
			parent = node.parentNode;
			next = node.nextSibling;
			container.appendChild(node);
			getSandbox().appendChild(container);
		}
		const { settings } = getScope();
		const { applyMatrix, insertItems } = settings;
		const importer = importers[type];
		let item = null;
		try {
			settings.applyMatrix = false;
			settings.insertItems = false;
			let restored = null;
			try {
				restored = isElement ? restoreItem(node) : null;
				item = restored ?? importer?.(node, type, options, isRoot) ?? null;
			} finally {
				settings.insertItems = insertItems;
				settings.applyMatrix = applyMatrix;
			}
			if (item && !restored) {
				if (isElement && item instanceof PathItem) setSegmentsData(item, node);
				if (isElement && importer !== importGroup && importer !== importText) item = applyAttributes(item, node, options, isRoot, type === "use" && !(item instanceof SymbolItem));
				const data = isElement && getData(node);
				if (data) item._data = data;
			}
			if (item) {
				const { processItem } = options;
				if (isElement && processItem) item = processItem({
					item,
					node
				}) || item;
				if (options.expandShapes && item instanceof Shape) {
					item.remove();
					item = item.toPath();
				}
			}
		} finally {
			if (container) {
				container.parentNode.removeChild(container);
				if (parent) {
					if (next) parent.insertBefore(node, next);
					else parent.appendChild(node);
				}
			}
		}
		if (isRoot && item && (options.applyMatrix ?? applyMatrix)) item.matrix.apply(true, true);
		return item;
	}
	function takeLayers(root) {
		let layers = null;
		if (isPlainGroup(root)) {
			let group = root;
			const matrix = root._matrix.clone();
			let content = getContent(group);
			while (content.length === 1 && isPlainGroup(content[0])) {
				group = content[0];
				matrix.append(group._matrix);
				content = getContent(group);
			}
			if (content.some((child) => child instanceof Layer)) {
				group.removeChildren();
				const others = content.filter((child) => !(child instanceof Layer));
				layers = content.filter((child) => child instanceof Layer);
				if (others.length) layers.unshift(new Layer({
					children: others,
					insert: false
				}));
				if (!matrix.isIdentity()) for (const layer of layers) layer.transform(matrix);
			}
		}
		return layers;
	}
	function getContent(group) {
		return group._children.filter((child) => !child.clipMask);
	}
	function isPlainGroup(item) {
		return item instanceof Group && !(item instanceof Layer);
	}
	function importSVG(source, options, owner) {
		if (!source) return null;
		const importOptions = {
			...options,
			definitions: {},
			used: {}
		};
		let node = source;
		if (typeof source === "string") {
			node = /^[\s\S]*</.test(source) ? new (getDocument()).defaultView.DOMParser().parseFromString(source.trim(), "image/svg+xml") : getDocument().getElementById(source);
			if (!node) throw new Error(`Unable to find the SVG element '${source}', use loadSVG() to load files.`);
		}
		if (!node.nodeName) throw new Error(`Unsupported SVG source: ${source}`);
		let item = importNode(node, importOptions, true);
		const layers = owner instanceof Project ? takeLayers(item) : null;
		item = layers || item;
		if (importOptions.insert !== false) for (const child of layers || [item]) owner._insertItem(void 0, child);
		return item;
	}
	async function loadSVG(source, options, owner) {
		const scope = getScope();
		const svg = typeof source === "string" ? await fetchText(source) : await source.text();
		scope.activate();
		return importSVG(svg, options, owner);
	}

//#endregion
//#region src/core.ts
	var core_exports = /* @__PURE__ */ __exportAll({
		AreaText: () => AreaText,
		Base: () => Base,
		CanvasView: () => CanvasView,
		ChangeFlag: () => ChangeFlag,
		Color: () => Color,
		CompoundPath: () => CompoundPath,
		Curve: () => Curve,
		CurveLocation: () => CurveLocation,
		DrawEvent: () => DrawEvent,
		Effect: () => Effect,
		EffectInstance: () => EffectInstance,
		Event: () => Event,
		Gradient: () => Gradient,
		GradientStop: () => GradientStop,
		Group: () => Group,
		HitResult: () => HitResult,
		Item: () => Item,
		Key: () => Key,
		KeyEvent: () => KeyEvent,
		Layer: () => Layer,
		Line: () => Line,
		Matrix: () => Matrix,
		MouseEvent: () => MouseEvent,
		Numerical: () => numerical_exports,
		PaperScope: () => PaperScope,
		Path: () => Path,
		PathFlattener: () => PathFlattener,
		PathItem: () => PathItem,
		PathText: () => PathText,
		PatternDefinition: () => PatternDefinition,
		Point: () => Point,
		PointText: () => PointText,
		Project: () => Project,
		Raster: () => Raster,
		Rectangle: () => Rectangle,
		Segment: () => Segment,
		Shape: () => Shape,
		Size: () => Size,
		StrokeProfileStop: () => StrokeProfileStop,
		Style: () => Style,
		SymbolDefinition: () => SymbolDefinition,
		SymbolItem: () => SymbolItem,
		TextItem: () => TextItem,
		TextRange: () => TextRange,
		TextStory: () => TextStory,
		Tool: () => Tool,
		ToolEvent: () => ToolEvent,
		Tween: () => Tween,
		View: () => View,
		effects: () => effects$1,
		raster: () => raster$1,
		registerClasses: () => registerClasses$1,
		tween: () => tween$1,
		use: () => use$1
	});

//#endregion
//#region src/boolean/index.ts
/**
	* The boolean operations of path items, for `use(boolean)` with
	* `paper/core`, see the `use()` function there.
	*/
	const boolean = { feature: {
		name: "boolean",
		booleanOperators,
		combineBalanced,
		createGraph,
		splitGraph,
		traceGraph,
		traceRegions
	} };

//#endregion
//#region src/offset/index.ts
/**
	* Returns the region grown by the distance, or shrunk where it is negative.
	*
	* @param region the region to offset
	* @param distance the distance to offset it by
	* @param options the join at corners, `'miter'`, `'round'` or `'bevel'`,
	*     and the miter limit, as with {@link PathItem#offset()}
	* @return the offset region
	*/
	function offset(region, distance, options) {
		return offsetRegion(region, distance, options);
	}
	offset.feature = {
		name: "offset",
		offsetRegion,
		offsetPath,
		outline
	};
	/**
	* Returns the outline of the strokes of the paths, as the region that they
	* cover.
	*
	* @param paths the paths to outline, each with its stroke profile as
	*     `profile`, if it has one
	* @param options the width of the strokes, their join, cap and miter limit,
	*     and their dashes as a dash array with its offset, as with
	*     {@link PathItem#outline()}
	* @return the region of the outline
	*/
	function outline(paths, { width = 1, join = "miter", cap = "butt", miterLimit = 10, dashArray = [], dashOffset } = {}) {
		const strokes = paths.flatMap((path) => {
			const { closed } = path;
			const profile = path.profile?.map((stop) => ({
				...stop,
				smooth: stop.smooth !== false
			}));
			const dashes = getPathDashes(path, dashArray, dashOffset);
			if (!profile) return dashes ? dashes.map((dash) => dash.path) : path;
			const length = getPathLength(path);
			return dashes ? dashes.map(({ path: dash, from, to }) => ({
				...dash,
				pens: getProfilePens(getProfileEntries(profile, from, to, length, closed, closed || from > 0, closed || to < length), getPathLength(dash), false)
			})) : {
				...path,
				pens: getProfilePens(profile, length, closed)
			};
		});
		return outlineStroke(strokes, width / 2, join, cap, miterLimit);
	}

//#endregion
//#region src/svg/index.ts
/**
	* The import and export of SVG, for `use(svg)` with `paper/core`, see the
	* `use()` function there.
	*/
	const svg = { feature: {
		name: "svg",
		exportItemSVG,
		exportProjectSVG,
		importSVG,
		loadSVG
	} };

//#endregion
//#region src/index.ts
	use$1(boolean, offset, svg, effects$1, raster$1, tween$1);
	const { registerClasses, use, effects, raster, tween, ...classes } = core_exports;
	const members = {
		...classes,
		get document() {
			return getDocument();
		},
		get window() {
			return getWindow();
		}
	};
	inject(PaperScope.prototype, members, { enumerable: true });
	/**
	* The first scope, which is also the active one until another is created or
	* activated, see {@link PaperScope#activate()}.
	*/
	const paper = new PaperScope();

//#endregion
//#region \0paper-slim
	var _paper_slim_default = paper;

//#endregion
return _paper_slim_default;
})();