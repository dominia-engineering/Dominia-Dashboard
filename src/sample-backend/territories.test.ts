import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITS } from '../shared/limits';
import * as backend from './index';
import { read, resetSampleData, update } from './store';
import { saveSetting, signInAs } from './testing';

/** Territory names, with the codes and messages of the real backend: "Territories" in its docs/ADMIN_API.md. */

const refusal = (code: string, message?: string) => expect.objectContaining({ name: 'ApiError', code, ...(message && { message }) });
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const rename = (name = 'New Harbour', id = 'territory-1', reason = 'Misspelled') => backend.renameTerritory(id, { name, reason });
const approve = (who: string, id: string) => {
  signInAs(who);
  return backend.approveRequest(id);
};
/** Many territories called "Field 0" and so on. */
const addFields = (count: number) =>
  update((data) => {
    for (let index = 0; index < count; index += 1) {
      data.territories.push({ id: `field-${index}`, name: `Field ${index}`, city: 'Eastfield', district: null, renamedBy: null });
    }
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 12).getTime() });
  resetSampleData();
  signInAs('jon');
});

it.each(['lena', 'ravi', 'asha', 'nia'])('%s, who is neither Owner nor Operations, can neither search nor ask', async (name) => {
  signInAs(name);
  await expect(backend.searchTerritories('old')).rejects.toEqual(refusal('not-allowed'));
  await expect(rename()).rejects.toEqual(refusal('not-allowed'));
});

describe('searching', () => {
  const names = async (text: string) => (await backend.searchTerritories(text)).map(({ name }) => name);

  it('finds names that contain the text, those that start with it first, and nothing more than is needed', async () => {
    expect(await names(' OLD ')).toEqual(['Old Harbour', 'The Old Mill']);
    expect(await names('zz')).toEqual([]);
    await rename();
    expect((await backend.searchTerritories('old'))[0]).toEqual({
      id: 'territory-1', name: 'Old Harbour', city: 'Riverton', district: 'Docks', isWaiting: true,
    });
    expect((await backend.searchTerritories('north'))[0]).toMatchObject({ district: null, isWaiting: false });
  });

  it('gives 50 at most', async () => {
    addFields(60);
    expect(await names('field')).toHaveLength(50);
  });

  it.each([null, '', ' a ', 'a'.repeat(101)])('refuses %j', async (text) => {
    await expect(backend.searchTerritories(text)).rejects.toEqual(refusal('invalid', 'Type 2 to 100 characters to search.'));
  });
});

describe('asking', () => {
  it('trims the name, and is written in the audit log', async () => {
    expect(await rename('  New Harbour ')).toMatchObject({ title: 'Rename Old Harbour to New Harbour', newValue: 'New Harbour', status: 'waiting' });
    expect(read().audit.at(-1)?.what).toBe('Asked: Rename Old Harbour to New Harbour');
    expect(read().territories[0]?.name).toBe('Old Harbour');
  });

  it('needs a recent code', async () => {
    later(LIMITS.freshCodeMs + 1);
    await expect(rename()).rejects.toEqual(refusal('code-needed'));
  });

  const SHAPE = 'Choose a territory and a name of 1 to 100 characters, on one line.';
  const EMPTY = 'This name would look empty. Use characters that can be seen.';
  const HIDDEN = 'This name has hidden characters or signs that cannot be used. Type it again.';
  it.each([
    ['an empty name', '   ', SHAPE],
    ['101 characters', 'a'.repeat(101), SHAPE],
    ['51 emoji, which count as 102', '😀'.repeat(51), SHAPE],
    ['two lines', 'New\nHarbour', SHAPE],
    ['text that turns its direction around', 'New \u202eHarbour', SHAPE],
    ['only joiners', '\u200d\u200d', EMPTY],
    ['an empty Braille pattern', '\u2800', EMPTY],
    ['a hidden space', 'New\u200b', HIDDEN],
    ['a joiner between Latin letters', 'Ne\u200dw', HIDDEN],
    ['a joiner between digits', '1\u200c2', HIDDEN],
    ['the key of a text', '$t:name', HIDDEN],
    ['the same name', 'Old Harbour', 'Choose a different name.'],
  ])('refuses %s', async (_, name, message) => {
    await expect(rename(name)).rejects.toEqual(refusal('invalid', message));
    expect(read().otherRequests).toEqual([]);
  });

  it.each(['a', 'a'.repeat(100), '😀'.repeat(50), 'old harbour', 'မြို့', '❤\ufe0f\u200d🔥'])('accepts %s', async (name) => {
    expect(await rename(name)).toMatchObject({ newValue: name });
  });

  it('refuses a missing or very long reason, and an unknown territory', async () => {
    await expect(rename('New', 'territory-1', ' ')).rejects.toEqual(refusal('invalid', 'The reason is missing.'));
    await expect(rename('New', 'territory-1', 'a'.repeat(2001))).rejects.toEqual(refusal('invalid', 'The field "reason" is not valid.'));
    await expect(rename('New', 'nowhere')).rejects.toEqual(refusal('not-found', 'This territory does not exist.'));
  });

  it('lets one request wait for each territory', async () => {
    await rename();
    signInAs('mira');
    await expect(rename('Another')).rejects.toEqual(refusal('conflict', 'A request for this territory is already waiting.'));
    expect(await rename('Another', 'territory-2')).toMatchObject({ status: 'waiting' });
  });
});

describe('the limits for one person', () => {
  it('20 can wait, counted for each person, and an undo is one of them', async () => {
    addFields(21);
    signInAs('mira');
    const first = await rename('Changed', 'territory-2');
    await approve('tomas', first.id);
    signInAs('mira');
    for (let index = 0; index < 20; index += 1) await rename(`New ${index}`, `field-${index}`);
    const full = refusal('conflict', 'You already have 20 requests waiting. Withdraw one, or wait until some are decided.');
    await expect(rename('One more', 'field-20')).rejects.toEqual(full);
    await expect(backend.requestUndo(first.id, 'Why')).rejects.toEqual(full);
    signInAs('jon');
    expect(await rename('One more', 'field-20')).toMatchObject({ status: 'waiting' });
  });

  it('30 calls a minute, also refused ones, and says when the next one is possible', async () => {
    const start = Date.now();
    for (let index = 0; index < 30; index += 1) await expect(rename('Old Harbour')).rejects.toEqual(refusal('invalid'));
    later(1_000);
    await expect(rename()).rejects.toEqual(
      expect.objectContaining({
        code: 'paused',
        message: 'You can do this 30 times a minute. Wait a moment and try again.',
        retryAt: start + 60_000,
      }),
    );
    signInAs('mira');
    expect(await rename('For Mira', 'territory-2')).toMatchObject({ status: 'waiting' });
    signInAs('jon');
    later(59_000);
    expect(await rename()).toMatchObject({ status: 'waiting' });
  });

  it('withdrawing counts for Operations and not for an Owner', async () => {
    for (const [who, count] of [['jon', 2], ['mira', 1]] as const) {
      signInAs(who);
      const { id } = await rename();
      await backend.withdrawRequest(id);
      expect(read().asks[who]).toHaveLength(count);
    }
  });
});

describe('approving', () => {
  it.each([
    ['changed', 'The name of this territory changed after the request was made. Decline it, and ask again if it is still needed.'],
    ['was deleted', 'This territory no longer exists. Decline the request.'],
  ])('is refused when the territory %s meanwhile, and the request stays waiting', async (what, message) => {
    const { id } = await rename();
    update((data) => {
      if (what === 'changed') Object.assign(data.territories[0] ?? {}, { name: 'Third name' });
      else data.territories.shift();
    });
    await expect(approve('mira', id)).rejects.toEqual(refusal('conflict', message));
    expect(read().otherRequests[0]?.status).toBe('waiting');
    expect(read().territories.map(({ name }) => name)).not.toContain('New Harbour');
  });
});

describe('undo', () => {
  const view = async (id: string) => (await backend.listRequests()).find((request) => request.id === id);

  it('asks for exactly the old name, also one that is not allowed as a new name', async () => {
    const old = `${'a'.repeat(120)} `;
    update((data) => void (Object.assign(data.territories[0] ?? {}, { name: old })));
    const { id } = await rename();
    await approve('mira', id);
    const undo = await backend.requestUndo(id, 'It was right');
    expect(undo).toMatchObject({ title: `Rename New Harbour back to ${old}`, newValue: old, undoes: id });
    expect(await view(id)).toMatchObject({ isCurrent: true, undo: 'blocked' });
    await approve('tomas', undo.id);
    expect(read().territories[0]?.name).toBe(old);
    expect(await view(id)).toMatchObject({ isCurrent: false, undo: null });
    expect(await view(undo.id)).toMatchObject({ isCurrent: true, undo: 'possible' });
  });

  it.each(['changed', 'was deleted'])('is not possible once the territory %s in the game', async (what) => {
    const { id } = await rename();
    await approve('mira', id);
    update((data) => {
      if (what === 'changed') Object.assign(data.territories[0] ?? {}, { name: 'Third name' });
      else data.territories.shift();
    });
    expect(await view(id)).toMatchObject({ isCurrent: false, undo: null });
    await expect(backend.requestUndo(id, 'Why')).rejects.toEqual(refusal('conflict', 'This change can no longer be undone.'));
  });

  it('is not mixed up with the settings', async () => {
    const { id } = await rename();
    await approve('mira', id);
    await saveSetting('features.chat', 'Off', 'Spam');
    expect(await view(id)).toMatchObject({ isCurrent: true, undo: 'possible' });
  });
});
