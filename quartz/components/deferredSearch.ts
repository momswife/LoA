import type { QuartzEmitterPluginInstance } from "../plugins/types"
import { archiveRoot, publicDivisions } from "../util/archiveDivisions"

export function deferredSearchScript(script: unknown, activate: string): string {
  // The pinned community plugin registers one handler for nav and render.
  // Check this seam so a plugin upgrade cannot silently restore eager search.
  const lifecycle =
    /document\.addEventListener\(["']nav["'],\s*([\w$]+)\);\s*document\.addEventListener\(["']render["'],\s*\1\);\s*$/u
  const render = typeof script === "string" ? lifecycle.exec(script)?.[1] : undefined
  if (typeof script !== "string" || !render) {
    throw new Error("Quartz Search lifecycle changed. Review the deferred Search adapter.")
  }
  const init = /async function ([\w$]+)\(\)\{([\w$]+\(\),)await ([\w$]+)\(\),await /gu
  const setup = [...script.matchAll(init)].find((match) => match[1] === render)
  if (!setup)
    throw new Error("Quartz Search lifecycle changed. Review the deferred Search adapter.")
  const [setupStart, , cleanup, prepareIndex] = setup
  // These anchors belong to the locked Search bundle. Scope candidates before
  // Quartz formats and caps the results, without changing ranking or tag search.
  const queryStart = /async ([\w$]+)=>\{let ([\w$]+)=\1\.target\.value;/u
  const textLimit = /limit:([\w$]+\.tags\.length>0\?1e4:[\w$]+),index:\["title","content"\]/u
  const candidates =
    /(\.filter\(([\w$]+)=>\{)(if\([\w$]+\.tags\.length===0\)return!0;let [\w$]+=([\w$]+)\[\2\];)/u
  const lookup = /let ([\w$]+);([\w$]+)\.query\?\1=await /u
  const display =
    /await ([\w$]+)\(([\w$]+)\.slice\(0,([\w$]+)\)\);let ([\w$]+)=([\w$]+)\(\);([\w$]+)\(\4\[0\]\?\?null\)/u
  const query = queryStart.exec(script)
  const engineQuery = lookup.exec(script)
  const results = display.exec(script)
  if (!query || !engineQuery || !results || !textLimit.test(script) || !candidates.test(script)) {
    throw new Error("Quartz Search query changed. Review the division filter adapter.")
  }

  const [start, event, queryValue] = query
  const [lookupStart, , parsed] = engineQuery
  const [resultRender, showResults, fullResults, maxResults, , resultCards, selectCard] = results
  const deferred = script
    .replace(setupStart, `async function ${render}(){${cleanup}await `)
    .replace(
      queryStart,
      `${start}
      const vaultInput = ${event}.target;
      const vaultSpace = vaultInput.closest(".search-space");
      const vaultSelect = vaultSpace?.querySelector("[data-search-division]");
      const vaultSelection = vaultSelect?.value ?? "";
      const vaultPrefix = vaultDivisionPrefixes.get(vaultSelection);
      const vaultVersion = Symbol();
      vaultSearchVersions.set(vaultInput, vaultVersion);
      const vaultIsCurrent = () => vaultInput.isConnected && vaultInput.value === ${queryValue} &&
        (vaultSelect?.value ?? "") === vaultSelection && vaultSearchVersions.get(vaultInput) === vaultVersion;
      const vaultStatus = vaultSpace?.querySelector(".vault-search-status");
      const vaultReport = (message) => { if (vaultStatus) vaultStatus.textContent = message; };
      if (!${queryValue}.trim()) vaultReport("");
      if (!vaultSearchReady && ${queryValue}.trim() === "#") {
        vaultReport("Loading tag search…");
        const ready = await vaultPrepareFullSearch();
        if (!vaultIsCurrent()) return;
        vaultReport(ready ? "" : "Tag search could not load. Try again.");
        if (!ready) return;
      }
    `,
    )
    .replace(
      lookupStart,
      `
      const vaultQuick = ${parsed}.query && !${parsed}.tags.length
        ? await fetchSearchTitles().then(titles => vaultMatchTitles(titles, ${parsed}.query, vaultPrefix), () => [])
        : [];
      if (!vaultIsCurrent()) return;
      if (!vaultSearchReady) {
        vaultReport("Loading full-text results…");
        if (vaultQuick.length) await ${showResults}(vaultQuick);
        else vaultSpace?.querySelector(".results-container")?.replaceChildren();
        if (!vaultIsCurrent()) return;
        ${selectCard}(${resultCards}()[0] ?? null);
        const ready = await vaultPrepareFullSearch();
        if (!vaultIsCurrent()) return;
        vaultReport(ready ? "" : "Full-text search could not load. Try again or use title results.");
        if (!ready) return;
      }
      ${lookupStart}`,
    )
    .replace(
      textLimit,
      (_, limit: string) => `limit:vaultPrefix?1e4:(${limit}),index:["title","content"]`,
    )
    .replace(
      candidates,
      (_, head: string, id: string, tags: string, slugs: string) =>
        `${head}if(vaultPrefix&&!${slugs}[${id}]?.startsWith(vaultPrefix))return!1;${tags}`,
    )
    .replace(
      resultRender,
      `
      if (!vaultIsCurrent()) return;
      const vaultSelected = vaultSpace?.querySelector(".result-card.focus")?.id;
      const vaultMatchedSlugs = new Set(vaultQuick.map(match => match.slug));
      await ${showResults}([...vaultQuick, ...${fullResults}.filter(match => !vaultMatchedSlugs.has(match.slug))].slice(0, ${maxResults}));
      const vaultCards = ${resultCards}();
      ${selectCard}(vaultCards.find(card => card.id === vaultSelected) ?? vaultCards[0] ?? null);
    `,
    )
    .replace(lifecycle, (_, handler: string) => `{ const renderSearch = ${handler}; ${activate} }`)
  const prefixes = publicDivisions.map(({ folder }) => [folder, `${archiveRoot}/${folder}/`])
  return `;(() => {
    let vaultSearchIndex = {};
    let vaultMatchTitles;
    let vaultSearchReady = false;
    let vaultIndexRequest;
    const vaultSearchVersions = new WeakMap();
    const vaultPrepareFullSearch = () => vaultIndexRequest ??= ${prepareIndex}().then(() => {
      vaultSearchReady = true;
      return true;
    }, () => {
      vaultIndexRequest = undefined;
      return false;
    });
    const fetchData = { then: (resolve, reject) => fetchSearchData().then(index => {
      vaultSearchIndex = index;
      resolve(index);
    }, reject) };
    const vaultDivisionPrefixes = new Map(${JSON.stringify(prefixes)});
    ${deferred}
  })();`
}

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
