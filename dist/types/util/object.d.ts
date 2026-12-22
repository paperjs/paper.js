export declare function isPlainObject(arg: any): boolean;
/**
 * Checks if two values or objects are equal to each other, by using their
 * equals() methods if available, and also comparing elements of arrays and
 * properties of objects.
 */
export declare function equals(obj1: any, obj2: any): any;
/**
 * Returns a copy of values that can clone themselves, and others as they are.
 */
export declare function cloneValue<T>(value: T): T;
/**
 * Returns a deeply frozen copy of arrays and plain objects, and other values,
 * or those that are frozen already, as they are.
 */
export declare function getFrozenCopy<T>(value: T): T;
/**
 * Creates a shallow copy of an object, array or instance, keeping its class.
 */
export declare function clone<T extends object>(obj: T): T;
/**
 * Defines the members of the source on the target the way a class body does:
 * not enumerable unless asked for, and with accessors copied rather than
 * evaluated.
 */
export declare function inject<T extends object>(target: T, source: object & ThisType<T>, { enumerable }?: {
    enumerable?: boolean | undefined;
}): T;
