const UNDECOMPOSABLE_LETTERS: Record<string, string> = {
  ł: "l",
  đ: "d",
  ð: "d",
  ø: "o",
  ħ: "h",
  ı: "i",
  ŧ: "t",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  þ: "th",
};

const UNDECOMPOSABLE_LETTER = new RegExp(
  `[${Object.keys(UNDECOMPOSABLE_LETTERS).join("")}]`,
  "g",
);

const DIACRITIC = /\p{Diacritic}/gu;

export function foldForSearch(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(DIACRITIC, "")
    .replace(UNDECOMPOSABLE_LETTER, (letter) => UNDECOMPOSABLE_LETTERS[letter]);
}
