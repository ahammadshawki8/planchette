// apps/possession/tests/TaskParser.test.ts

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TaskParser, type Task } from '../backend/src/tasks/TaskParser.js';

describe('TaskParser', () => {
  describe('parse', () => {
    it('extracts open tasks from markdown', () => {
      const markdown = `
# Tasks

- [x] **TASK-A-1: completed task**
- [ ] **TASK-PO-1: first open task**
- [ ] **TASK-PO-2: second open task**
- random line
- [ ] not a task
      `.trim();

      const tasks = TaskParser.parse(markdown, 'test-spec');

      expect(tasks).toHaveLength(2);
      expect(tasks[0]).toEqual({
        specName: 'test-spec',
        taskId: 'TASK-PO-1',
        title: 'first open task',
      });
      expect(tasks[1]).toEqual({
        specName: 'test-spec',
        taskId: 'TASK-PO-2',
        title: 'second open task',
      });
    });

    it('returns empty array for markdown with no tasks', () => {
      const markdown = '# Just a heading\n\nSome text.';
      const tasks = TaskParser.parse(markdown, 'empty-spec');
      expect(tasks).toHaveLength(0);
    });

    it('handles empty string', () => {
      const tasks = TaskParser.parse('', 'empty-spec');
      expect(tasks).toHaveLength(0);
    });
  });

  describe('Property: parse never throws', () => {
    it('handles arbitrary strings without throwing', () => {
      fc.assert(
        fc.property(fc.string(), (markdown) => {
          expect(() => TaskParser.parse(markdown, 'test-spec')).not.toThrow();
        }),
      );
    });
  });

  describe('Property: parse-render round-trip', () => {
    it('round-trips through render', () => {
      const taskArb = fc.record({
        specName: fc.constant('test-spec'),
        taskId: fc
          .tuple(
            fc.constantFrom('TASK', 'REQ', 'P'),
            fc.stringMatching(/^[A-Z0-9]+$/),
            fc.integer({ min: 1, max: 999 }),
          )
          .map(([prefix, mid, num]) => `${prefix}-${mid}-${num}`),
        // Real task titles are one trimmed line without markdown bold markers.
        title: fc
          .string({ minLength: 1, maxLength: 100 })
          .map((s) => s.trim())
          .filter(
            (s) => s.length > 0 && !s.includes('*') && !s.includes('\n') && !s.includes('\r'),
          ),
      }) as fc.Arbitrary<Task>;

      fc.assert(
        fc.property(fc.array(taskArb, { minLength: 0, maxLength: 10 }), (tasks) => {
          const rendered = TaskParser.render(tasks);
          const parsed = TaskParser.parse(rendered, 'test-spec');
          expect(parsed).toEqual(tasks);
        }),
      );
    });
  });
});
