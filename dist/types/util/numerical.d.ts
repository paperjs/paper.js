/**
 * Returns a number whose value is clamped by the given range.
 *
 * @param value the value to be clamped
 * @param min the lower boundary of the range
 * @param max the upper boundary of the range
 * @return a number in the range of [min, max]
 */
export declare function clamp(value: number, min: number, max: number): number;
/**
 * Returns the remainder of the division of `value` by `divisor`, in the range
 * of [0, divisor), also for negative values.
 */
export declare function modulo(value: number, divisor: number): number;
/**
 * A very small absolute value used to check if a value is very close to
 * zero. The value should be large enough to offset any floating point
 * noise, but small enough to be meaningful in computation in a nominal
 * range (see MACHINE_EPSILON).
 *
 * http://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html
 * http://www.cs.berkeley.edu/~wkahan/Math128/Cubic.pdf
 */
export declare const EPSILON = 1e-12;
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
export declare const MACHINE_EPSILON = 1.12e-16;
/**
 * The epsilon to be used when handling curve-time parameters. This
 * cannot be smaller, because errors add up to around 2e-7 in the bezier
 * fat-line clipping code as a result of recursive sub-division.
 */
export declare const CURVETIME_EPSILON = 1e-8;
/**
 * The epsilon to be used when performing "geometric" checks, such as
 * distances between points and lines.
 */
export declare const GEOMETRIC_EPSILON = 1e-7;
/**
 * The epsilon to be used when performing "trigonometric" checks, such
 * as examining cross products to check for collinearity.
 */
export declare const TRIGONOMETRIC_EPSILON = 1e-8;
/**
 * The epsilon to be used when performing angular checks in degrees,
 * e.g. in `arcTo()`.
 */
export declare const ANGULAR_EPSILON = 0.00001;
/**
 * Kappa is the value by which to scale the curve handles when
 * drawing a circle with bezier curves.
 *
 * http://whizkidtech.redprince.net/bezier/circle/kappa/
 */
export declare const KAPPA: number;
/**
 * Returns the tolerance for comparing coordinates up to the given
 * magnitude: EPSILON or the optional epsilon if larger, or
 * two units in the last place where that is below the resolution of
 * the coordinates, so that touching values still compare as touching
 * (#1940).
 */
export declare function getEpsilon(magnitude: number, epsilon?: number): number;
/**
 * Checks if the value is 0, within a tolerance defined by
 * EPSILON.
 */
export declare function isZero(value: number): boolean;
export declare function isMachineZero(value: number): boolean;
/**
 * Integrates through adaptive Gauss-Kronrod numerical integration, to the
 * tolerance relative to the integral.
 */
export declare function integrate(f: (x: number) => number, a: number, b: number, tolerance: number): number;
/**
 * Integrates through Gauss-Legendre numerical integration with 7 points, for
 * integrands that are known to be smooth enough for it.
 */
export declare function gauss(f: (x: number) => number, a: number, b: number): number;
/**
 * Finds a root through the Newton-Raphson method combined with bisection.
 */
export declare function findRoot(f: (x: number) => number, df: (x: number) => number, x: number, a: number, b: number, n: number, tolerance: number): number;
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
export declare function findSignChange(f: (x: number) => number, a: number, b: number, fa: number, fb: number, tolerance: number): number;
/**
 * Solves a quadratic equation in a numerically robust manner;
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
export declare function solveQuadratic(a: number, b: number, c: number, roots: number[], min?: number, max?: number): number;
/**
 * Solves a cubic equation, using numerically stable methods,
 * given an equation of the form ax³ + bx² + cx + d = 0.
 *
 * This algorithm avoids the trigonometric/inverse trigonometric
 * calculations required by the "Italians'" formula. Cardano's method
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
export declare function solveCubic(a: number, b: number, c: number, d: number, roots: number[], min?: number, max?: number): number;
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
export declare function solveQuartic(a: number, b: number, c: number, d: number, e: number, roots: number[], min?: number, max?: number): number;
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
export declare function solveBernstein(coefficients: number[], errors: number[], roots: number[], width: number): number;
