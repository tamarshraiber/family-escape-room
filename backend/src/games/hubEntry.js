/**
 * What the hub needs to draw one game's card: the manifest plus the title and
 * description in every language the game has, and whether it can be played yet.
 * Built once at startup from the loaded packs, so the hub is data-driven: a new
 * game folder gives a new card with no code change.
 */

/**
 * @param {import('./loadGamePack.js').GamePack} pack
 */
export function toHubEntry({ manifest, locales, plan }) {
  const texts = Object.fromEntries(
    manifest.languages.map((language) => [
      language,
      {
        title: locales[language].strings[manifest.titleKey],
        description: locales[language].strings[manifest.descriptionKey],
      },
    ]),
  );
  // A game without a plan shows as "coming soon" instead of failing when someone tries to start it.
  return { ...manifest, texts, playable: plan !== null };
}
