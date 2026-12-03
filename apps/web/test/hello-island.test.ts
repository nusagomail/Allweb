import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';

import HelloIsland from '../src/components/HelloIsland.svelte';

describe('HelloIsland', () => {
  it('dirender di server dengan hitungan awal 0 sesuai template bahasa', () => {
    const { body } = render(HelloIsland, { props: { template: 'clicked {count} times' } });
    expect(body).toContain('data-testid="hello-island"');
    expect(body).toContain('clicked 0 times');
  });
});
