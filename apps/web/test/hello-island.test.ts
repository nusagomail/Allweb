import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import HelloIsland from '../src/components/HelloIsland.svelte';

describe('HelloIsland', () => {
  it('dirender di server dengan hitungan awal 0', () => {
    const { body } = render(HelloIsland);
    expect(body).toContain('data-testid="hello-island"');
    expect(body).toContain('diklik 0 kali');
  });
});
