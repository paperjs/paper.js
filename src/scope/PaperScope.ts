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

import {
  Base,
  Project,
  getCanvas,
  nativeBlendModes,
  registerClasses
} from '../internal.ts'
import type { TransformOptions } from '../item/Item.ts'
import type { Tool } from '../tool/Tool.ts'
import type { View } from '../view/View.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { RendererPreference } from '../core/renderers.ts'
import type { BlendMode } from '../canvas/blendModes.ts'
import packageJson from '../../package.json' with { type: 'json' }

/**
 * The currently active scope, which PaperScope#activate() sets.
 */
export let paper: PaperScope | null = null

/**
 * Returns the active scope, and creates one on first use if there is none
 * yet, as importing `paper/core` creates none.
 *
 * @private
 */
export function getScope(): PaperScope {
  return paper ?? new PaperScope()
}

// The platform and browser, each also set to true by its name:
type Agent = {
  [name: string]: string | number | true | undefined
  platform?: string
  name?: string
  version?: string
  versionNumber?: number
}

// The agent, as detected once on first use, see getAgent():
let agent: Agent

/**
 * What the entries of the library add to every scope: the classes, namespaces
 * and functions, each entry by declaring its own here.
 */
export interface ScopeMembers {}

export interface PaperScope extends ScopeMembers {}

/**
 * The `PaperScope` class represents the scope associated with a Paper
 * context. When working with PaperScript, these scopes are automatically
 * created for us, and through clever scoping the properties and methods of
 * the active scope seem to become part of the global scope.
 *
 * When working with normal JavaScript code, `PaperScope` objects need to be
 * manually created and handled.
 *
 * In JavaScript, the Paper classes are imported from the `paper` module. The
 * full library also puts them on every scope, so in PaperScript they are
 * global, and {@link PaperScope#install(scope)} can install them and the
 * scope's objects on another scope, such as `window`, PaperScript-style.
 * Note that when working with more than one scope, this still works for
 * classes, but not for objects like {@link PaperScope#project}, since they
 * are not updated in the injected scope if scopes are switched.
 *
 * The global {@link paper} object is a reference to the currently active
 * `PaperScope`.
 */
export class PaperScope extends Base {
  static #scopes: Record<number, PaperScope> = {}
  static #nextId = 0

  /**
   * The version of Paper.js, as a string.
   */
  readonly version: string = packageJson.version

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
   *     tests, when no value is specified, and for the mouse events of items,
   *     as a distance in the view, which stays the same at any zoom
   * @option [settings.transform={}] {Object} the defaults of the options of
   *     {@link Item#transform(matrix, options)}, `strokes`, `gradients` and
   *     `patterns`, for all transformations of items that leave them out,
   *     e.g. `settings.transform.patterns = false`
   * @option [settings.unfocusedOpacity=0.5] {Number} the opacity with which
   *     views draw all around the {@link Project#focusedGroup}, between `0` and
   *     `1`, used the next time that they draw all
   */
  settings = {
    applyMatrix: true,
    insertItems: true,
    handleSize: 4,
    segmentSize: null as number | null,
    hitTolerance: 0,
    transform: {} as TransformOptions,
    unfocusedOpacity: 0.5
  }

  /**
   * The list of all open projects within the current Paper.js context.
   */
  projects: Project[] = []

  // Typed as set, as the scope's current project, view and tool are in the
  // apps that use them, sparing them a check on each use:
  /**
   * The reference to the active tool.
   */
  tool: Tool = null!

  /**
   * The list of available tools.
   */
  tools: Tool[] = []

  #project: Project | null = null
  // Assign a unique id to each scope.
  _id = PaperScope.#nextId++

  /**
   * Creates a PaperScope object.
   */
  constructor() {
    super()
    PaperScope.#scopes[this._id] = this
    // Whenever a PaperScope is created, it becomes the active one.
    this.activate()
  }

  /**
   * The currently active project.
   */
  get project(): Project {
    // Typed as set, as the tool above:
    return this.#project!
  }

  set project(project: Project) {
    this.#project = project
  }

  /**
   * The reference to the active project's view.
   */
  get view(): View {
    // Typed as set, as the tool above:
    return this.#project?._view as View
  }

  /**
   * A reference to the local scope. This is required, so `paper` will always
   * refer to the local scope, even when calling into it from another scope.
   * `paper.activate();` will have to be called in such a situation.
   *
   * @private
   */
  get paper(): PaperScope {
    return this
  }

  /**
   * An object containing properties that describe the support of various
   * features.
   */
  get support(): { nativeBlendModes: Record<BlendMode, boolean> } {
    return { nativeBlendModes }
  }

  /**
   * The platform and browser that Paper.js runs in, detected from the user
   * agent, e.g. `{ platform: 'mac', mac: true, name: 'chrome', chrome: true,
   * version: '130.0', versionNumber: 130 }`.
   */
  get agent(): Agent {
    return getAgent()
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
  install(scope: Record<string, any>) {
    // Define project, view and tool as getters that redirect to these values
    // on the PaperScope, so they are kept up to date
    for (const key of ['project', 'view', 'tool'] as const) {
      Object.defineProperty(scope, key, {
        configurable: true,
        get: () => this[key]
      })
    }
    // Copy over all fields from this scope to the destination, except the
    // hidden ones and the names that the destination has already, such as the
    // native Event, MouseEvent and Symbol (#1832). Use for…in, since we also
    // want to enumerate over fields on PaperScope.prototype, e.g. all classes:
    for (const key in this) {
      if (!key.startsWith('_') && this[key] && !(key in scope)) {
        scope[key] = this[key]
      }
    }
  }

  /**
   * Sets up an empty project for us. If a canvas is provided, it also creates
   * a {@link View} for it, both linked to this scope.
   *
   * @param element the HTML canvas element this scope should be associated
   * with, or an ID string by which to find the element, or the size of the
   * canvas to be created for usage in a web worker.
   */
  setup(
    element: HTMLCanvasElement | OffscreenCanvas | string | SizeLike,
    options?: { renderer?: RendererPreference }
  ): this {
    // Make sure this is the active scope, so the created project and view are
    // automatically associated with it.
    this.activate()
    // Create an empty project for the scope.
    this.project = new Project(element, options)
    return this
  }

  /**
   * Creates a canvas of the given size, or reuses one that was released
   * internally.
   *
   * @param width the width of the canvas
   * @param height the height of the canvas
   * @return the canvas
   */
  createCanvas(width: number, height: number): HTMLCanvasElement {
    return getCanvas({ width, height }) as HTMLCanvasElement
  }

  /**
   * Activates this PaperScope, so all newly created items will be placed
   * in its active project.
   */
  activate() {
    paper = this
  }

  /**
   * Removes all projects, views and tools of this scope, along with their
   * installed event handlers.
   */
  clear() {
    for (const project of [...this.projects].reverse()) {
      project.remove()
    }
    for (const tool of [...this.tools].reverse()) {
      tool.remove()
    }
  }

  /**
   * Clears this scope and removes it from the list of scopes.
   */
  remove() {
    this.clear()
    delete PaperScope.#scopes[this._id]
  }

  /**
   * Retrieves a PaperScope object with the given scope id.
   *
   * @param id
   * @return the scope, or `null` if there is none with the id
   */
  static get(id: number): PaperScope | null {
    return PaperScope.#scopes[id] ?? null
  }

  // Returns all scopes, for what changes across them, see fonts.add() in
  // paper/fontkit:
  static _getScopes(): PaperScope[] {
    return Object.values(PaperScope.#scopes)
  }

  static {
    registerClasses({ PaperScope: this })
    // Enumerate the accessors that scripts use as globals, since #install()
    // and PaperScript take what a scope holds through for…in:
    for (const key of ['project', 'view', 'paper']) {
      Object.defineProperty(this.prototype, key, { enumerable: true })
    }
  }
}

/**
 * Returns the platform and browser that Paper.js runs in, see
 * {@link PaperScope#agent}, detected once on first use.
 *
 * @private
 */
export function getAgent(): Agent {
  if (!agent) {
    const user = (globalThis.navigator?.userAgent || '').toLowerCase()
    // Detect basic platforms, of which only mac is required internally.
    const os = (/(darwin|win|mac|linux|freebsd|sunos)/.exec(user) ?? [])[0]
    const platform = os === 'darwin' ? 'mac' : os
    agent = { platform }
    if (platform) {
      agent[platform] = true
    }
    const matches = user.matchAll(
      /(chrome|safari|webkit|firefox|node)(?:\.js)?\/([.\d]+)/g
    )
    for (const [, name, version] of matches) {
      // Do not set additional browsers once chrome is detected.
      if (!agent.chrome) {
        agent.version = version
        agent.versionNumber = parseFloat(version)
        agent.name = name
        agent[name] = true
      }
    }
    if (agent.chrome) {
      delete agent.webkit
    }
  }
  return agent
}
