import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { inspectMagnets, magnetStatus } from '@/api';
import type { ActivityPlan, MagnetActivity, MagnetMode, MagnetRequest, MergedResultItem } from '@/types';
import { fresh, magnetCheckDue, magnetKey, supportsMagnetRoute, visibleMagnets } from './magnetActivity';

type Row = MergedResultItem;
interface Options {
  container: Ref<HTMLElement | null>;
  rows: Ref<Row[]>;
  items: () => Row[] | undefined;
  mode: () => MagnetMode | undefined;
  generation: () => number | undefined;
  username: () => string | undefined;
}

function validPlan(plan: ActivityPlan) {
  return plan.revision && supportsMagnetRoute(plan.route) && plan.targets?.length > 0 && plan.targets.length <= 6 &&
    plan.targets.every(target => target.operator && (target.transport === 'https' || target.transport === 'udp'));
}

function unavailableActivity(): MagnetActivity {
  return {
    status: 'unknown', reports: 0, consulted: 0,
    partial: false, budget_limited: false,
  };
}

export function useMagnetActivity(options: Options) {
  const mode = computed(options.mode);
  const reports = shallowRef(new Map<string, MagnetActivity>());
  const pending = shallowRef(new Set<string>());
  const now = ref(Date.now());
  const selected = ref<Row>();
  const unavailable = unavailableActivity();

  function latest(item: Row) {
    const supplied = item.activity;
    if (!supplied) return unavailable;
    if (supplied.reason && supplied.reason !== 'not_checked' && !supplied.expires_at) return supplied;
    const local = reports.value.get(magnetKey(item));
    if (local && (supplied.status !== 'seeded' || !fresh(supplied, now.value) || (local.observed_at ?? 0) >= (supplied.observed_at ?? 0))) {
      return local;
    }
    return supplied.reason === 'not_checked' && !supplied.retry_at ? undefined : supplied;
  }

  function activityOf(item: Row) {
    const entry = latest(item);
    return entry?.expires_at ? fresh(entry, now.value) : entry;
  }

  const detailActivity = shallowRef<{ key: string; activity: MagnetActivity }>();
  watch([selected, mode, options.generation, options.username], ([item, current], _, onCleanup) => {
    detailActivity.value = undefined;
    if (!item || !current) return;
    const activity = activityOf(item);
    if (!activity?.consulted || activity.tracker_reports?.length) return;
    const key = magnetKey(item);
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void magnetStatus([{
      disk_type: 'magnet', url: item.url, source: item.source || '',
      password: item.password, magnet_activity: current, magnet_details: true,
    }], controller.signal).then(rows => {
      const activity = rows?.[0]?.activity;
      if (!controller.signal.aborted && rows?.length === 1 && activity?.tracker_reports?.length) {
        detailActivity.value = { key, activity };
      }
    }).catch(() => {});
  });

  function detailsOf(item: Row) {
    const entry = latest(item);
    const details = detailActivity.value;
    return !entry?.tracker_reports?.length && details?.key === magnetKey(item) &&
      details.activity.observed_at === entry?.observed_at && details.activity.expires_at === entry?.expires_at
      ? details.activity : entry;
  }

  const isPending = (item: Row) => pending.value.has(magnetKey(item));
  watch([options.generation, options.username, mode], () => {
    selected.value = undefined;
    reports.value = new Map();
    now.value = Date.now();
  });
  watch(options.items, items => {
    const keys = new Set(items?.map(magnetKey));
    if (selected.value && !keys.has(magnetKey(selected.value))) selected.value = undefined;
    reports.value = new Map([...reports.value].filter(([key]) => keys.has(key)));
    now.value = Date.now();
  });
  // A report can expire independently of when its next query is due.
  const expired = ref(0);
  watch([options.items, reports, now, mode], (_, __, onCleanup) => {
    if (!mode.value) return;
    let expiry = Infinity;
    for (const item of options.items() ?? []) {
      const entry = latest(item);
      for (const end of [entry?.expires_at, entry?.retry_at]) {
        if (end && end > now.value) expiry = Math.min(expiry, end);
      }
    }
    if (!Number.isFinite(expiry)) return;
    const timer = window.setTimeout(() => {
      now.value = Date.now();
      expired.value++;
    }, Math.max(1, expiry - Date.now()));
    onCleanup(() => window.clearTimeout(timer));
  });

  let nextBatch = 0;
  watch([mode, options.container, options.generation, options.username], ([current, container], _, onCleanup) => {
    if (!current || !container) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let busy = false;
    let changed = false;
    const rounds = new Map<string, number>();
    const completed = new Set<string>();
    const transportRetried = new Set<string>();
    const MAX_ROUNDS = 10;
    const visible = () => document.hidden ? [] : visibleMagnets(container, options.rows.value,
      window.innerHeight, item => {
        const key = magnetKey(item);
        return !completed.has(key) && (rounds.get(key) ?? 0) < MAX_ROUNDS && magnetCheckDue(latest(item), Date.now());
      });
    const stopExpiry = watch([expired, options.items], schedule, { flush: 'post' });

    function schedule() {
      if (signal.aborted) return;
      if (busy) {
        changed = true;
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(check, Math.max(220, nextBatch - Date.now()));
    }

    async function check() {
      if (signal.aborted || !current) return;
      const batch = visible();
      if (!batch.length) return;
      busy = true;
      changed = false;
      pending.value = new Set(batch.map(magnetKey));
      const requests = batch.map<MagnetRequest>(item => ({
        disk_type: 'magnet', url: item.url, source: item.source || '',
        password: item.password, magnet_activity: current,
      }));
      const updates = new Map<string, MagnetActivity>();
      try {
        const statuses = await magnetStatus(requests, signal);
        if (signal.aborted) return;
        if (statuses?.length !== requests.length || statuses.some(s => !s.activity)) throw new Error();
        // The user may already have scrolled while status was in flight.
        const stillVisible = new Set(visible().map(magnetKey));
        const cold = statuses.flatMap(({ activity, activity_plan }, index) => {
          const key = magnetKey(batch[index]);
          if (!stillVisible.has(key)) return [];
          if (!activity_plan) {
            updates.set(key, activity.reason === 'not_checked' ? unavailable : activity);
            return [];
          }
          if (!magnetCheckDue(activity, Date.now())) {
            updates.set(key, activity);
            return [];
          }
          if (!validPlan(activity_plan)) {
            updates.set(key, unavailable);
            return [];
          }
          return [{ key, request: { ...requests[index], activity_plan } }];
        });
        if (cold.length) {
          nextBatch = Date.now() + 1100;
          for (const { key } of cold) rounds.set(key, (rounds.get(key) ?? 0) + 1);
          const results = await inspectMagnets(cold.map(row => row.request), signal);
          if (signal.aborted) return;
          if (results?.length !== cold.length || results.some((r, i) =>
            !r.activity || r.disk_type !== 'magnet' || r.url !== cold[i].request.url)) throw new Error();
          results.forEach((r, index) => {
            const entry = r.activity!;
            const key = cold[index].key;
            updates.set(key, entry.reason === 'not_checked' && !entry.retry_at ? unavailable : entry);
          });
        }
      } catch {
        if (signal.aborted) return;
        for (const key of pending.value) {
          if (updates.has(key)) continue;
          // A temporary API failure gets one local retry per row.
          const retry = !transportRetried.has(key);
          transportRetried.add(key);
          updates.set(key, retry ? { ...unavailable, retry_at: Date.now() + 4000 } : unavailable);
        }
      } finally {
        if (!signal.aborted) {
          const keys = new Set(options.items()?.map(magnetKey));
          const next = new Map(reports.value);
          for (const item of batch) {
            const key = magnetKey(item);
            const entry = updates.get(key);
            if (!entry || !keys.has(key)) continue;
            if (!entry.retry_at) completed.add(key);
            next.set(key, entry);
          }
          reports.value = next;
          now.value = Date.now();
          pending.value = new Set();
          busy = false;
          if (changed || batch.length === 20) schedule();
        }
      }
    }

    const observer = new IntersectionObserver(schedule, { threshold: [0, 0.01] });
    const stop = watch(() => options.rows.value.map(magnetKey).join('\n'), () => {
      observer.disconnect();
      container.querySelectorAll('[data-visible-index]').forEach(row => observer.observe(row));
      schedule();
    }, { immediate: true, flush: 'post' });
    container.addEventListener('scroll', schedule, { signal, passive: true });
    document.addEventListener('visibilitychange', schedule, { signal });
    onCleanup(() => {
      controller.abort();
      observer.disconnect();
      stop();
      stopExpiry();
      window.clearTimeout(timer);
      pending.value = new Set();
    });
  }, { flush: 'post' });
  return { activityOf, latest, detailsOf, isPending, selected, reports, now };
}
