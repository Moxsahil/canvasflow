import { describe, expect, it } from 'vitest';
import {
  newRemoteToken,
  readRemoteToken,
  remoteLinkFor,
  RemoteGate,
  signRemote,
  verifyRemote,
} from './remote-control';

describe('the remote link', () => {
  it('is the board address with a new secret, and nothing else', () => {
    const token = newRemoteToken();
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(newRemoteToken()).not.toBe(token);
    const link = remoteLinkFor('https://app.example.com/boards/abc?present=1#x', token);
    expect(link).toBe(`https://app.example.com/boards/abc?remote=${token}`);
    expect(readRemoteToken(link)).toBe(token);
  });

  it('opens nothing as a remote without a well-formed secret', () => {
    expect(readRemoteToken('https://app.example.com/boards/abc')).toBeNull();
    expect(readRemoteToken('https://app.example.com/boards/abc?remote=short')).toBeNull();
    expect(readRemoteToken('not a link')).toBeNull();
  });
});

describe('signed presses', () => {
  it('check out under their own secret only', async () => {
    const token = newRemoteToken();
    const press = await signRemote(token, 1000, 'next');
    expect(press.proof).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyRemote(token, press)).toBe(true);
    expect(await verifyRemote(newRemoteToken(), press)).toBe(false);
  });

  it('do not check out once changed', async () => {
    const token = newRemoteToken();
    const press = await signRemote(token, 1000, 'next');
    expect(await verifyRemote(token, { ...press, command: 'previous' })).toBe(false);
    expect(await verifyRemote(token, { ...press, at: 2000 })).toBe(false);
  });
});

describe('RemoteGate', () => {
  const press = (at: number, command: 'next' | 'previous' | null = 'next') => ({
    at,
    command,
    proof: 'x',
  });

  it('notes a phone first seen, then takes each new press once', () => {
    const gate = new RemoteGate();
    expect(gate.consider(1, press(100, null))).toBeNull();
    expect(gate.consider(1, press(200, 'next'))).toBe('next');
    expect(gate.consider(1, press(200, 'next'))).toBeNull();
    expect(gate.consider(1, press(300, 'previous'))).toBe('previous');
  });

  it('does not act on a press it only hears about after the fact', () => {
    const gate = new RemoteGate();
    expect(gate.consider(1, press(500, 'next'))).toBeNull();
  });

  it('turns no page for a press copied and sent again from somewhere else', () => {
    const gate = new RemoteGate();
    gate.consider(1, press(100, null));
    expect(gate.consider(1, press(200))).toBe('next');
    // Another client repeats it: first seen, then again — both too late.
    expect(gate.consider(2, press(150))).toBeNull();
    expect(gate.consider(2, press(200))).toBeNull();
    // The phone carries on.
    expect(gate.consider(1, press(250))).toBe('next');
  });
});
