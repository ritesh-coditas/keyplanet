// Speed and accuracy targets: presets, sliders and what the player did last lap.

export const PRESETS = [
  { id: 'off', icon: '🌱', name: 'Peaceful', wpm: 0, acc: 0, color: '#6ee7a0' },
  { id: 'cozy', icon: '🚲', name: 'Cozy', wpm: 15, acc: 85, color: '#7cc4ff' },
  { id: 'steady', icon: '🔥', name: 'Steady', wpm: 30, acc: 92, color: '#ffd166' },
  { id: 'fierce', icon: '⚡', name: 'Fierce', wpm: 50, acc: 95, color: '#c58bff' },
  { id: 'insane', icon: '☄️', name: 'Insane', wpm: 70, acc: 98, color: '#ff6b6b' },
];

const ACC_OFF = 79;    // the accuracy slider's lowest stop means "no target"

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows may refuse storage; the game still works.
  }
};

export function describe({ wpm, acc }) {
  return [wpm && `${wpm} wpm`, acc && `${acc}%`].filter(Boolean).join(' · ') || 'no limits';
}

export function makeTargets(onChange) {
  const $ = (id) => document.getElementById(id);
  const targets = { wpm: 0, acc: 0, ...read('keyplanet.targets') };
  let last = read('keyplanet.last');

  const preset = () => PRESETS.find((p) => p.wpm === targets.wpm && p.acc === targets.acc);

  function render() {
    const current = preset();
    document.querySelectorAll('[data-presets]').forEach((holder) => {
      holder.innerHTML = PRESETS.map((p) => `
        <button type="button" class="preset" data-id="${p.id}" style="--c:${p.color}" aria-pressed="${p === current}">
          <span>${p.icon}</span><b>${p.name}</b><small>${describe(p)}</small>
        </button>`).join('');
    });
    $('t-wpm').value = targets.wpm;
    $('t-acc').value = targets.acc || ACC_OFF;
    $('o-wpm').textContent = targets.wpm ? `${targets.wpm} wpm` : 'Off';
    $('o-acc').textContent = targets.acc ? `${targets.acc}%` : 'Off';
    $('verdict').textContent = targets.wpm || targets.acc
      ? `Keep your average at ${describe(targets)} or better. Fall short for 8 seconds, or finish the lap below it, and your planet explodes 💥`
      : 'No danger. Ride at your own pace.';
    $('last-lap').textContent = last ? `Your last lap: ${last.wpm} wpm, ${last.acc}% accuracy.` : '';
    $('match').hidden = !last;
    $('danger-button').textContent = `${current?.icon ?? '🎯'} ${current?.name ?? 'Custom'}`;
  }

  function set(wpm, acc) {
    targets.wpm = wpm;
    targets.acc = acc;
    write('keyplanet.targets', targets);
    render();
    onChange();
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('.preset');
    if (!button) return;
    const chosen = PRESETS.find((p) => p.id === button.dataset.id);
    set(chosen.wpm, chosen.acc);
    // Re-rendering replaced the button, so put focus back for keyboard users.
    if (event.detail === 0) document.querySelector(`.preset[data-id="${chosen.id}"]`)?.focus();
    else document.activeElement?.blur();
  });
  $('t-wpm').oninput = (event) => set(Number(event.target.value), targets.acc);
  $('t-acc').oninput = (event) => {
    const value = Number(event.target.value);
    set(targets.wpm, value === ACC_OFF ? 0 : value);
  };
  // A goal just under the last lap is reachable but not free.
  $('match').onclick = () => set(
    Math.min(120, Math.max(5, Math.floor((last.wpm * 0.9) / 5) * 5)),
    Math.min(99, Math.max(80, last.acc - 3)),
  );

  render();
  return {
    get wpm() { return targets.wpm; },
    get acc() { return targets.acc; },
    get on() { return Boolean(targets.wpm || targets.acc); },
    set,
    remember(wpm, acc) {
      last = { wpm, acc };
      write('keyplanet.last', last);
      render();
    },
  };
}
