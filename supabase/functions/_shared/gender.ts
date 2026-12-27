// Polish past tense says whether "you" is a man or a woman ("napisałeś", "napisałaś"). The tutor's rules forbid
// guessing, but a small model still slips in about one answer in five, so the code finds these words and the tutor
// answers the same question once more. Asking the model to correct its answer worked worse: it changed the meaning
// or replied to the correction.
const GENDERED = /\p{L}+(?:łeś|łaś|łbyś|łabyś)(?!\p{L})|(?<!\p{L})(?:powinieneś|powinnaś)(?!\p{L})/giu;

const genderedWords = (text: string): string[] => [...new Set(text.match(GENDERED) ?? [])];

export const guessesGender = (text: string): boolean => genderedWords(text).length > 0;

/** Added at the end of the system prompt for the second try. */
export const avoidWords = (answer: string): string =>
  `\n\nNie wiesz, czy uczeń jest kobietą, czy mężczyzną, a w szkicu tej odpowiedzi były słowa, które to zgadują: ${genderedWords(answer).map((w) => `„${w}”`).join(', ')}. Odpowiedz bez czasowników na -łeś, -łaś, -łbyś i -łabyś, także bez form z ukośnikiem. Pisz o poleceniu i odpowiedzi („w poleceniu jest kwota”) albo w czasie teraźniejszym („co sprawia kłopot?”).`;
