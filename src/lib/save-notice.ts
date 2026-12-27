// What the student sees when an answer did not reach the database: a line under it with a button that sends it
// again. Without it a lost answer looks handed in, and a closed question cannot be answered a second time.

type Send = () => Promise<boolean>;
const waiting = new WeakMap<HTMLElement, { notice: HTMLElement; unsaved: Send[] }>();

/** Sends an answer; when that fails, says so at the end of `place` until sending it again works. */
export async function saveOrSay(place: HTMLElement, send: Send) {
  if (await send()) return;
  const known = waiting.get(place);
  // a new check redraws `place`, and then the answer from before it is no longer worth sending
  if (known?.notice.isConnected) {
    known.unsaved.push(send);
    return;
  }
  const unsaved = [send];
  const notice = document.createElement('p');
  waiting.set(place, { notice, unsaved });
  notice.className = 'not-saved';
  notice.setAttribute('role', 'alert');
  const text = document.createElement('span');
  text.textContent = 'Nie udało się tego zapisać, więc nauczyciel tego nie zobaczy. Sprawdź internet i spróbuj jeszcze raz.';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Zapisz jeszcze raz';
  button.addEventListener('click', async () => {
    button.disabled = true;
    while (unsaved.length && (await unsaved[0]())) unsaved.shift();
    button.disabled = false;
    if (unsaved.length) return;
    notice.remove();
  });
  notice.append(text, button);
  place.append(notice);
}
