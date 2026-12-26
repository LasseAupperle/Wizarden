import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Standings } from './Standings.js';

describe('Standings', () => {
  it('gives equal scores the same place', () => {
    render(
      <Standings
        rows={[
          { key: 1, name: 'Anna', score: 80 },
          { key: 2, name: 'Bram', score: 80 },
          { key: 3, name: 'Cara', score: 10 },
        ]}
      />,
    );
    const places = screen
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.medal')?.textContent);
    expect(places).toEqual(['1', '1', '3']);
  });
});
