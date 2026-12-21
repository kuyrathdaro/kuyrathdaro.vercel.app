import { useState } from 'react'
import outfits from '../data/outfits.json'

const STORAGE_KEY = 'outfit'
/**
 * Outfits a visitor can pick in the wardrobe. Entries marked "wardrobe": false (the pyjamas) are
 * worn only during an action, such as sleeping in the bed, and are never remembered.
 */
export const WARDROBE_OUTFITS = outfits.filter((entry) => entry.wardrobe !== false)
const OUTFIT_IDS = WARDROBE_OUTFITS.map(({ id }) => id)
/** Worn on a first visit: the first wardrobe outfit in src/data/outfits.json. */
export const DEFAULT_OUTFIT = OUTFIT_IDS[0]

function remembered() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && OUTFIT_IDS.includes(saved)) return saved
  } catch {
    // Storage can be blocked. Fall back to the default outfit.
  }
  return DEFAULT_OUTFIT
}

/** The outfit the character wears, remembered in the browser. */
export function useOutfit() {
  const [outfit, setOutfitState] = useState(remembered)

  function setOutfit(next: string) {
    if (!OUTFIT_IDS.includes(next)) return
    setOutfitState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage can be blocked. The choice still holds for this visit.
    }
  }

  return { outfit, setOutfit }
}
