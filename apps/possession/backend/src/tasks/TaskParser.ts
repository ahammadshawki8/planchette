// apps/possession/backend/src/tasks/TaskParser.ts

export interface Task {
  specName: string;
  taskId: string;
  title: string;
}

export class TaskParser {
  /**
   * Parse open tasks from markdown content.
   * Never throws; returns empty array on malformed input.
   */
  static parse(markdown: string, specName: string): Task[] {
    try {
      const tasks: Task[] = [];
      const lines = markdown.split('\n');

      for (const line of lines) {
        const match = /^-\s+\[\s+\]\s+\*\*([A-Z]+-[A-Z0-9]+-\d+):\s+(.+?)\*\*/.exec(line);
        if (match !== null && match[1] !== undefined && match[2] !== undefined) {
          tasks.push({
            specName,
            taskId: match[1],
            title: match[2].trim(),
          });
        }
      }

      return tasks;
    } catch {
      return [];
    }
  }

  /**
   * Render tasks back to markdown format.
   * Used for property test round-trip verification.
   */
  static render(tasks: Task[]): string {
    return tasks.map((task) => `- [ ] **${task.taskId}: ${task.title}**`).join('\n');
  }
}
