import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertValid, validate } from '../src/validation/validator.js';
import { clone, sample } from './helpers.js';

describe('validator', () => {
  it('accepts valid sample data for every schema', () => {
    assert.equal(validate('config', sample.config).valid, true);
    assert.equal(validate('manifest', sample.manifest).valid, true);
    assert.equal(validate('story', sample.story).valid, true);
    assert.equal(validate('questions', sample.questions).valid, true);
    assert.equal(validate('locale', sample.locale('English', 'ltr', { a: 'b' })).valid, true);
    assert.equal(validate('piece', sample.piece).valid, true);
  });

  it('names the unexpected field', () => {
    const { valid, errors } = validate('config', { ...sample.config, extra: 1 });
    assert.equal(valid, false);
    assert.match(errors.join('\n'), /"extra"/);
  });

  it('rejects an unknown schema name', () => {
    assert.throws(() => validate('nope', {}), /Unknown schema "nope"/);
  });

  it('assertValid throws an error that names what was checked', () => {
    assert.throws(() => assertValid('config', {}, 'My file'), /My file is not a valid config/);
    assert.doesNotThrow(() => assertValid('config', sample.config, 'My file'));
  });

  describe('manifest', () => {
    it('rejects a full URL as thumbnail', () => {
      const manifest = { ...clone(sample.manifest), thumbnail: 'https://cdn.example.com/a.png' };
      assert.equal(validate('manifest', manifest).valid, false);
    });

    it('accepts a relative thumbnail', () => {
      const manifest = { ...clone(sample.manifest), thumbnail: 'images/cover.png' };
      assert.equal(validate('manifest', manifest).valid, true);
    });

    it('rejects an empty languages list and a bad id', () => {
      assert.equal(validate('manifest', { ...clone(sample.manifest), languages: [] }).valid, false);
      assert.equal(validate('manifest', { ...clone(sample.manifest), id: 'Bad Id' }).valid, false);
    });
  });

  describe('story', () => {
    it('rejects a media path that is a full URL or starts with a slash', () => {
      for (const path of ['https://x.com/a.mp4', '/clips/a.mp4']) {
        const story = clone(sample.story);
        story.rides[0].arrival.media.path = path;
        assert.equal(validate('story', story).valid, false, path);
      }
    });

    it('requires at least one ride', () => {
      assert.equal(validate('story', { ...clone(sample.story), rides: [] }).valid, false);
    });
  });

  describe('questions', () => {
    it('requires acceptedAnswers for an input question', () => {
      const bank = { questions: [{ id: 'q', type: 'input', prompt: 'x' }] };
      assert.equal(validate('questions', bank).valid, false);
    });

    it('requires options and correctOptionId for a multiple-choice question', () => {
      const bank = { questions: [{ id: 'q', type: 'multiple-choice', prompt: 'x' }] };
      assert.equal(validate('questions', bank).valid, false);
    });

    it('rejects a field that belongs to another type', () => {
      const bank = clone(sample.questions);
      bank.questions[0].correctOptionId = 'a';
      assert.equal(validate('questions', bank).valid, false);
    });

    it('rejects an unknown type', () => {
      const bank = { questions: [{ id: 'q', type: 'riddle', prompt: 'x' }] };
      assert.equal(validate('questions', bank).valid, false);
    });
  });

  describe('piece', () => {
    it('accepts every piece type', () => {
      for (const piece of [
        { type: 'colour', value: 'red' },
        { type: 'word', value: 'moon' },
        { type: 'symbol', value: '★' },
        { type: 'digit', value: '0' },
      ]) {
        assert.equal(validate('piece', piece).valid, true, piece.type);
      }
    });

    it('rejects a digit that is not a single number', () => {
      assert.equal(validate('piece', { type: 'digit', value: '77' }).valid, false);
      assert.equal(validate('piece', { type: 'digit', value: 'a' }).valid, false);
    });
  });

  describe('locale', () => {
    it('requires a text direction of ltr or rtl', () => {
      assert.equal(validate('locale', sample.locale('x', 'up')).valid, false);
    });

    it('rejects non-text values in strings', () => {
      assert.equal(validate('locale', sample.locale('x', 'ltr', { a: 5 })).valid, false);
    });

    it('accepts an optional voice with a language code, speed and pitch', () => {
      const locale = { ...sample.locale('x', 'rtl'), speech: { lang: 'he-IL', rate: 0.95, pitch: 1 } };
      assert.equal(validate('locale', locale).valid, true);
    });

    it('rejects a voice without a proper language code or with a speed out of range', () => {
      const base = sample.locale('x', 'rtl');
      assert.equal(validate('locale', { ...base, speech: { rate: 1 } }).valid, false);
      assert.equal(validate('locale', { ...base, speech: { lang: 'Hebrew please' } }).valid, false);
      assert.equal(validate('locale', { ...base, speech: { lang: 'he-IL', rate: 9 } }).valid, false);
    });
  });
});
