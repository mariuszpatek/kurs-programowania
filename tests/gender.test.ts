import { test } from 'vitest';
import assert from 'node:assert/strict';
import { avoidWords, guessesGender } from '../supabase/functions/_shared/gender.ts';

test('finds the forms that guess whether the student is a man or a woman', () => {
  for (const text of ['Dostałeś odpowiedź.', 'Co napisałaś?', 'Mógłbyś dopisać termin.', 'Zrobiłabyś to inaczej?', 'Powinieneś sprawdzić kwotę.', 'Powinnaś zacząć od daty.', '**Napisałeś**: „stanowcze”']) {
    assert.ok(guessesGender(text), text);
  }
});

test('leaves alone what does not say it', () => {
  for (const text of ['Model sam dopisał sąd.', 'W poleceniu jest termin.', 'Sama kwota nie wystarczy.', 'Masz dwie rzeczy do sprawdzenia.', 'Jesteś blisko.', 'Klient napisał, że czeka.']) {
    assert.ok(!guessesGender(text), text);
  }
});

test('before the second try the tutor hears which of its words to avoid, each once', () => {
  assert.match(avoidWords('Napisałeś kwotę. Gdzie utknęłaś? Napisałeś też termin.'), /„Napisałeś”, „utknęłaś”\./);
});
