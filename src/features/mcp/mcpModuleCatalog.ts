import moduleCatalog from "../../../config/modules.json" with { type: "json" };

export const registeredModules = moduleCatalog.modules;
const cards =
  typeof import.meta.glob === "function"
    ? import.meta.glob<string>(
        ["/src/**/MODULE.md", "/packages/**/MODULE.md"],
        {
          query: "?raw",
          import: "default",
        },
      )
    : {};

/** The caller supplies a registry card, never a user-provided filesystem path. */
export async function readRegisteredModuleCard(
  card: string,
): Promise<string | undefined> {
  if (!registeredModules.some((module) => module.card === card))
    return undefined;
  return cards[`/${card}`]?.();
}
