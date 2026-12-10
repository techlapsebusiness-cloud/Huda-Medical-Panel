import { Injectable, signal } from '@angular/core';
import { PharmacyApiService } from './pharmacy-api.service';

const QUEUE_POLL_MS = 3_000;

/**
 * Shell-visible counter state. The signed-in shell polls the dispense queue
 * so the list and sidebar badge update without opening the queue page.
 */
@Injectable({ providedIn: 'root' })
export class CounterStateService {
  readonly tasks = signal<any[]>([]);
  readonly pendingCount = signal(0);
  readonly collectCount = signal(0);
  readonly queueError = signal('');

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private api: PharmacyApiService) {}

  startPolling(): void {
    if (this.timer) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), QUEUE_POLL_MS);
  }

  stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.tasks.set([]);
    this.pendingCount.set(0);
    this.queueError.set('');
  }

  setPending(count: number): void {
    this.pendingCount.set(Math.max(0, count));
  }

  setCollect(count: number): void {
    this.collectCount.set(Math.max(0, count));
  }

  async refresh(): Promise<void> {
    try {
      const tasks = await this.api.listTasks();
      this.tasks.set(tasks);
      this.pendingCount.set(tasks.filter((t) => t.status === 'pending').length);
      this.queueError.set('');
    } catch (e: any) {
      this.queueError.set(e?.error?.error?.message || 'Failed to load queue');
    }
  }
}
