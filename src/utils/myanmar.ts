const MYANMAR_CONSONANT_RE = /^[\u1000-\u1021]$/;
const MYANMAR_MEDIAL_RE = /^[\u103B-\u103E]$/;
const E_VOWEL = '\u1031'; // ေ

/**
 * Appends a typed character with smart Myanmar Unicode reordering:
 * - Standard Unicode order (က + ေ -> ကေ) stays untouched.
 * - Visual order (ေ + က -> ကေ, and ကေ + ြ -> ကြေ) automatically reorders
 *   so both Unicode and Bagan/Zawgyi-accustomed Burmese typists type effortlessly.
 */
export function appendTextWithMyanmar(current: string, ch: string): string {
  if (!ch) return current;

  // Case 1: Standalone leading ေ followed by a Myanmar consonant -> swap to C + ေ
  if (MYANMAR_CONSONANT_RE.test(ch) && current.endsWith(E_VOWEL)) {
    const beforeE = current.slice(0, -1);
    const prevChar = beforeE.slice(-1);
    const isPrevConsonantOrMedial =
      MYANMAR_CONSONANT_RE.test(prevChar) || MYANMAR_MEDIAL_RE.test(prevChar);
    if (!isPrevConsonantOrMedial) {
      return beforeE + ch + E_VOWEL;
    }
  }

  // Case 2: Consonant + ေ followed by medial (ျ ြ ွ ှ) -> Consonant + medial + ေ
  if (MYANMAR_MEDIAL_RE.test(ch) && current.endsWith(E_VOWEL)) {
    const beforeE = current.slice(0, -1);
    const prevChar = beforeE.slice(-1);
    if (MYANMAR_CONSONANT_RE.test(prevChar) || MYANMAR_MEDIAL_RE.test(prevChar)) {
      return beforeE + ch + E_VOWEL;
    }
  }

  return current + ch;
}
