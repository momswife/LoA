export function deferredSearchScript(script: unknown, activate: string): string {
  // The pinned community plugin registers one handler for nav and render.
  // Check this seam so a plugin upgrade cannot silently restore eager search.
  const lifecycle =
    /document\.addEventListener\(["']nav["'],\s*([\w$]+)\);\s*document\.addEventListener\(["']render["'],\s*\1\);\s*$/u
  if (typeof script !== "string" || !lifecycle.test(script)) {
    throw new Error("Quartz Search lifecycle changed. Review the deferred Search adapter.")
  }
  const deferred = script.replace(lifecycle, (_, handler: string) => {
    return `{ const renderSearch = ${handler}; ${activate} }`
  })
  return `;(() => {
    const fetchData = { then: (resolve, reject) => fetchSearchData().then(resolve, reject) };
    ${deferred}
  })();`
}
import type { QuartzEmitterPluginInstance } from "../plugins/types"

export function deferSearchResources(
  dispatcher: QuartzEmitterPluginInstance,
  original: unknown,
  activation: string,
) {
  const getComponents = dispatcher.getQuartzComponents
  if (!getComponents) throw new Error("Deferred Search requires Quartz's page component resources")
  const deferred = deferredSearchScript(original, activation)

  // Layouts can instantiate Search independently. Replace the shared script
  // before resource collection so even Canvas and Bases use the same loader.
  dispatcher.getQuartzComponents = (ctx) => {
    const components = getComponents(ctx)
    for (const component of components) {
      const scripts = component.afterDOMLoaded
      if (scripts === original) {
        component.afterDOMLoaded = deferred
      } else if (Array.isArray(scripts) && scripts.some((script) => script === original)) {
        component.afterDOMLoaded = scripts.map((script) =>
          script === original ? deferred : script,
        )
      }
    }
    return components
  }
}
