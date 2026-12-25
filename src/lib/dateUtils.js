export function getLocalTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function diffDaysFromToday(deadlineStr, todayStr = getLocalTodayStr()) {
  if (!deadlineStr) return null;
  const [y1, m1, d1] = todayStr.split('-').map(Number);
  const [y2, m2, d2] = deadlineStr.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return null;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function formatDeadlineDate(deadlineStr) {
  if (!deadlineStr) return '';
  const [y, m, d] = deadlineStr.split('-').map(Number);
  if (!y || !m || !d) return deadlineStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getDeadlineMeta(deadlineStr, workStatus) {
  if (!deadlineStr) return null;

  const formatted = formatDeadlineDate(deadlineStr);
  const diffDays = diffDaysFromToday(deadlineStr);
  const isDone = workStatus === 'completed' || workStatus === 'cancelled';

  if (isDone) {
    return {
      formatted,
      diffDays,
      isDone: true,
      urgency: 'done',
      label: workStatus === 'completed' ? 'Completed' : 'Cancelled',
      badgeStyle: { background: '#f3f4f6', color: '#6b7280' },
    };
  }

  if (diffDays < 0) {
    return {
      formatted,
      diffDays,
      isDone: false,
      urgency: 'overdue',
      label: `Overdue (${Math.abs(diffDays)}d)`,
      badgeStyle: { background: '#fee2e2', color: '#991b1b' },
    };
  }

  if (diffDays === 0) {
    return {
      formatted,
      diffDays,
      isDone: false,
      urgency: 'today',
      label: 'Due Today',
      badgeStyle: { background: '#ffedd5', color: '#9a3412' },
    };
  }

  if (diffDays <= 3) {
    return {
      formatted,
      diffDays,
      isDone: false,
      urgency: 'soon',
      label: diffDays === 1 ? 'Due Tomorrow' : `Due in ${diffDays}d`,
      badgeStyle: { background: '#fef3c7', color: '#92400e' },
    };
  }

  return {
    formatted,
    diffDays,
    isDone: false,
    urgency: 'upcoming',
    label: `${diffDays}d left`,
    badgeStyle: { background: '#e0f2fe', color: '#075985' },
  };
}