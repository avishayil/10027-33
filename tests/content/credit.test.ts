/** The author's credit appears under every screen (see LICENSE). */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Credit } from '../../src/components/Credit';

describe('credit', () => {
  it('names Avishay Bar, links to the site and the repository, and reserves all rights', () => {
    const html = renderToStaticMarkup(createElement(Credit));
    expect(html).toContain('אבישי בר');
    expect(html).toContain('Avishay Bar');
    expect(html).toContain('href="https://avishay.co.il"');
    expect(html).toContain('href="https://github.com/avishayil/10027-33"');
    expect(html).toContain('כל הזכויות שמורות');
  });
});
