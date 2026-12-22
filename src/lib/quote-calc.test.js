import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseEuro, formatEuro, quoteTotal, extensionAllowed } from './quote-calc.js';

describe('parseEuro', () => {
  it('parses catalan amounts', () => {
    assert.equal(parseEuro('11 €'), 11);
    assert.equal(parseEuro('15,50 €'), 15.5);
    assert.equal(parseEuro('2,50 €'), 2.5);
    assert.equal(parseEuro('—'), null);
    assert.equal(parseEuro(''), null);
  });
});

describe('formatEuro', () => {
  it('formats without trailing ,00', () => {
    assert.equal(formatEuro(11), '11 €');
    assert.equal(formatEuro(15.5), '15,5 €');
    assert.equal(formatEuro(122.5), '122,5 €');
  });
});

describe('quoteTotal', () => {
  const data = {
    ages: ['Adults (18–73)'],
    club: { 'Adults (18–73)': 23 },
    modalities: { B: { 'Adults (18–73)': 84 }, E: { 'Adults (18–73)': 590 } },
    extensions: {
      FEDME: { 'Adults (18–73)': 15.5 },
      BTT: { 'Adults (18–73)': 42 },
    },
  };

  it('sums club + modality + extensions', () => {
    const r = quoteTotal(data, { age: 'Adults (18–73)', modality: 'B', extensions: ['FEDME'] });
    assert.equal(r.total, 122.5);
    assert.deepEqual(
      r.parts.map((p) => p.label),
      ['Club', 'B', 'FEDME'],
    );
  });

  it('returns null when modality missing for age', () => {
    const data2 = {
      ...data,
      modalities: { D: { 'Adults (18–73)': null } },
    };
    assert.equal(quoteTotal(data2, { age: 'Adults (18–73)', modality: 'D', extensions: [] }), null);
  });

  it('rejects FEDME on regional licences', () => {
    const data3 = {
      ...data,
      modalities: { 'AUT-1': { 'Adults (18–73)': 45 } },
    };
    assert.equal(quoteTotal(data3, { age: 'Adults (18–73)', modality: 'AUT-1', extensions: ['FEDME'] }), null);
    assert.equal(quoteTotal(data3, { age: 'Adults (18–73)', modality: 'AUT-1', extensions: ['BTT'] }).total, 110);
  });
});

describe('extensionAllowed', () => {
  it('blocks FEDME only on AUT modalities', () => {
    assert.equal(extensionAllowed('FEDME', 'AUT-1'), false);
    assert.equal(extensionAllowed('FEDME', 'AUT-2'), false);
    assert.equal(extensionAllowed('FEDME', 'B'), true);
    assert.equal(extensionAllowed('BTT', 'AUT-1'), true);
  });
});
