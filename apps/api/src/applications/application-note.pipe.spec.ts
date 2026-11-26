import { describe, expect, it } from 'vitest';
import { ApplicationNotePipe } from './application-note.pipe.js';

describe('ApplicationNotePipe content boundaries', () => {
  const pipe = new ApplicationNotePipe();

  it.each(['', ' \n\t ', 'x'.repeat(5001), '😀'.repeat(2501)])('rejects invalid content %#', (content) => {
    expect(() => pipe.transform({ content })).toThrow();
  });

  it.each(['x'.repeat(4999), 'x'.repeat(5000), '😀'.repeat(2500), `${'a'.repeat(4998)}\nb`])('accepts trimmed content within the limit %#', (content) => {
    expect(pipe.transform({ content: ` \n${content}\t ` })).toEqual({ content });
  });
});
