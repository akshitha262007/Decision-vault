import React, { useEffect, useMemo, useState } from 'react';
import { generateClient } from 'aws-amplify/data';

const getDecisionModel = () => {
  try {
    const client: any = generateClient<any>();
    return client.models.Decision;
  } catch {
    return null;
  }
};

const decisionModel = getDecisionModel();
const STORAGE_KEY = 'decision-vault-entries';
const SEEDED_KEY = 'decision-vault-seeded';

type DecisionCategory = 'Career' | 'Finance' | 'Product' | 'Personal';
type DecisionStatus = 'Pending' | 'WorkedOut' | 'Regret';
type SortOption = 'newest' | 'oldest' | 'confidence';

interface Decision {
  id: string;
  title: string;
  notes: string;
  category: DecisionCategory;
  confidence: number;
  status: DecisionStatus;
  lesson: string;
  createdAt: string;
}

const SAMPLE_DECISIONS: Decision[] = [
  {
    id: 'sample-1',
    title: 'Ship local fallback before hackathon demo',
    notes: 'Avoided a blank-screen failure while Amplify Gen 3 preview triggers were locked.',
    category: 'Product',
    confidence: 5,
    status: 'WorkedOut',
    lesson: 'Always keep a resilient fallback path so live demos stay unbreakable.',
    createdAt: '2026-12-25',
  },
  {
    id: 'sample-2',
    title: 'Prioritize deep-work mornings over scattered edits',
    notes: 'Blocked 90 minutes before checking notifications or switching tools.',
    category: 'Career',
    confidence: 4,
    status: 'WorkedOut',
    lesson: 'Fewer context switches doubled output quality.',
    createdAt: '2026-12-22',
  },
  {
    id: 'sample-3',
    title: 'Buy impulse gadget without a 48-hour cooldown',
    notes: 'Bought on sale without checking if it replaced an existing tool.',
    category: 'Finance',
    confidence: 4,
    status: 'Regret',
    lesson: 'A 48-hour pause filters out novelty bias.',
    createdAt: '2026-12-18',
  },
];

const STATUS_LABELS: Record<DecisionStatus, string> = {
  Pending: 'Pending',
  WorkedOut: 'Worked Out',
  Regret: 'Regret',
};

const NEXT_STATUS: Record<DecisionStatus, DecisionStatus> = {
  Pending: 'WorkedOut',
  WorkedOut: 'Regret',
  Regret: 'Pending',
};

const readLocal = (): Decision[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    if (!localStorage.getItem(SEEDED_KEY)) {
      localStorage.setItem(SEEDED_KEY, '1');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_DECISIONS));
      return SAMPLE_DECISIONS;
    }
    return [];
  } catch {
    return [];
  }
};

const writeLocal = (items: Decision[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
};

export default function App() {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<DecisionCategory>('Personal');
  const [confidence, setConfidence] = useState(3);
  const [status, setStatus] = useState<DecisionStatus>('Pending');
  const [lesson, setLesson] = useState('');

  // Filter, search, sort state
  const [filter, setFilter] = useState<'All' | DecisionCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  async function loadDecisions() {
    setLoading(true);
    setError(null);

    if (!decisionModel) {
      setDecisions(readLocal());
      setLoading(false);
      return;
    }

    try {
      const { data, errors } = await decisionModel.list();
      if (errors && errors.length > 0) {
        setError(errors[0].message);
      } else {
        const mapped: Decision[] = (data ?? []).map((item: any) => ({
          id: item.id,
          title: item.title,
          notes: item.notes ?? '',
          category: (item.category ?? 'Personal') as DecisionCategory,
          confidence: item.confidence,
          status: (item.status ?? 'Pending') as DecisionStatus,
          lesson: item.lesson ?? '',
          createdAt: (item.createdAt ?? new Date().toISOString()).slice(0, 10),
        }));
        setDecisions(mapped);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load decisions from DynamoDB.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDecisions();
  }, []);

  const stats = useMemo(() => {
    const total = decisions.length;
    const resolved = decisions.filter((d) => d.status !== 'Pending');
    const wins = decisions.filter((d) => d.status === 'WorkedOut').length;
    const winRate = resolved.length ? Math.round((wins / resolved.length) * 100) : 0;
    const avgConfidence = total
      ? (decisions.reduce((sum, d) => sum + d.confidence, 0) / total).toFixed(1)
      : '0.0';

    const highConf = decisions.filter((d) => d.confidence >= 4 && d.status !== 'Pending');
    const highConfWins = highConf.filter((d) => d.status === 'WorkedOut').length;
    const calibrationText =
      highConf.length > 0
        ? `High-confidence calls (4–5/5): ${highConfWins}/${highConf.length} worked out.`
        : 'Log outcomes on high-confidence decisions to unlock calibration insights.';

    return { total, winRate, avgConfidence, calibrationText };
  }, [decisions]);

  const visibleDecisions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = decisions.filter((item) => {
      const matchesCategory = filter === 'All' || item.category === filter;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.lesson.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'confidence') return b.confidence - a.confidence;
      if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [decisions, filter, searchQuery, sortBy]);

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setNotes('');
    setCategory('Personal');
    setConfidence(3);
    setStatus('Pending');
    setLesson('');
  }

  function handleResetSamples() {
    writeLocal(SAMPLE_DECISIONS);
    setDecisions(SAMPLE_DECISIONS);
    resetForm();
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(decisions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'decision-vault-export.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setSaving(true);
    setError(null);

    try {
      if (editingId) {
        if (!decisionModel) {
          setDecisions((prev) => {
            const next = prev.map((d) =>
              d.id === editingId
                ? {
                    ...d,
                    title: trimmedTitle,
                    notes: notes.trim(),
                    category,
                    confidence,
                    status,
                    lesson: lesson.trim(),
                  }
                : d
            );
            writeLocal(next);
            return next;
          });
          resetForm();
          return;
        }

        const { data, errors } = await decisionModel.update({
          id: editingId,
          title: trimmedTitle,
          notes: notes.trim() || null,
          category,
          confidence,
          status,
          lesson: lesson.trim() || null,
        });

        if (errors && errors.length > 0) {
          setError(errors[0].message);
          return;
        }

        if (data) {
          setDecisions((prev) =>
            prev.map((item) =>
              item.id === editingId
                ? {
                    id: data.id,
                    title: data.title,
                    notes: data.notes ?? '',
                    category: (data.category ?? 'Personal') as DecisionCategory,
                    confidence: data.confidence,
                    status: (data.status ?? 'Pending') as DecisionStatus,
                    lesson: data.lesson ?? '',
                    createdAt: (data.createdAt ?? item.createdAt).slice(0, 10),
                  }
                : item
            )
          );
        }
        resetForm();
        return;
      }

      if (!decisionModel) {
        const item: Decision = {
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          title: trimmedTitle,
          notes: notes.trim(),
          category,
          confidence,
          status,
          lesson: lesson.trim(),
          createdAt: new Date().toISOString().slice(0, 10),
        };
        setDecisions((prev) => {
          const next = [item, ...prev];
          writeLocal(next);
          return next;
        });
        resetForm();
        return;
      }

      const { data, errors } = await decisionModel.create({
        title: trimmedTitle,
        notes: notes.trim() || null,
        category,
        confidence,
        status,
        lesson: lesson.trim() || null,
      });

      if (errors && errors.length > 0) {
        setError(errors[0].message);
        return;
      }

      if (data) {
        const newEntry: Decision = {
          id: data.id,
          title: data.title,
          notes: data.notes ?? '',
          category: (data.category ?? 'Personal') as DecisionCategory,
          confidence: data.confidence,
          status: (data.status ?? 'Pending') as DecisionStatus,
          lesson: data.lesson ?? '',
          createdAt: (data.createdAt ?? new Date().toISOString()).slice(0, 10),
        };
        setDecisions((prev) => [newEntry, ...prev]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save decision.');
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(item: Decision) {
    setEditingId(item.id);
    setTitle(item.title);
    setNotes(item.notes);
    setCategory(item.category);
    setConfidence(item.confidence);
    setStatus(item.status);
    setLesson(item.lesson);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleCycleStatus(item: Decision) {
    const nextStatus = NEXT_STATUS[item.status];
    setError(null);

    if (!decisionModel) {
      setDecisions((prev) => {
        const next = prev.map((d) => (d.id === item.id ? { ...d, status: nextStatus } : d));
        writeLocal(next);
        return next;
      });
      return;
    }

    try {
      const { errors } = await decisionModel.update({ id: item.id, status: nextStatus });
      if (errors && errors.length > 0) {
        setError(errors[0].message);
        return;
      }
      setDecisions((prev) =>
        prev.map((d) => (d.id === item.id ? { ...d, status: nextStatus } : d))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleDelete(id: string) {
    setError(null);

    if (!decisionModel) {
      setDecisions((prev) => {
        const next = prev.filter((d) => d.id !== id);
        writeLocal(next);
        return next;
      });
      if (editingId === id) resetForm();
      return;
    }

    try {
      const { errors } = await decisionModel.delete({ id });
      if (errors && errors.length > 0) {
        setError(errors[0].message);
        return;
      }
      setDecisions((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete decision.');
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <div style={styles.eyebrowRow}>
            <span style={styles.eyebrowPill}>Decision Journal</span>
            <span style={styles.modePill}>
              {decisionModel ? 'DynamoDB Connected' : 'Local Preview Mode'}
            </span>
          </div>
          <h1 style={styles.title}>Decision Vault</h1>
          <p style={styles.subtitle}>
            Track high-stakes choices, confidence calibration, and post-mortem lessons.
          </p>
        </div>

        <div style={styles.filterGroup}>
          {(['All', 'Career', 'Finance', 'Product', 'Personal'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              style={{
                ...styles.filterBtn,
                ...(filter === tab ? styles.filterBtnActive : {}),
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <main style={styles.container}>
        <section style={styles.statsGrid} aria-label="Decision metrics">
          <div style={styles.statCard}>
            <span style={styles.statLabel}>Total Logged</span>
            <strong style={styles.statValue}>{stats.total}</strong>
          </div>
          <div style={styles.statCard}>
            <span style={styles.statLabel}>Resolved Win Rate</span>
            <strong style={styles.statValue}>{stats.winRate}%</strong>
          </div>
          <div style={styles.statCard}>
            <span style={styles.statLabel}>Avg Confidence</span>
            <strong style={styles.statValue}>{stats.avgConfidence} / 5</strong>
          </div>
          <div style={styles.insightCard}>
            <span style={styles.insightLabel}>Calibration Note</span>
            <p style={styles.insightText}>{stats.calibrationText}</p>
          </div>
        </section>

        {error && <div style={styles.errorBanner}>{error}</div>}

        <form onSubmit={handleSubmit} style={styles.formCard}>
          <div style={styles.formHeader}>
            <span style={styles.formTitle}>
              {editingId ? 'Edit decision' : 'Log a new decision'}
            </span>
            <div style={styles.utilityActions}>
              {!decisionModel && (
                <button type="button" onClick={handleResetSamples} style={styles.ghostBtn}>
                  Reset samples
                </button>
              )}
              <button type="button" onClick={handleExportJson} style={styles.ghostBtn}>
                Export JSON
              </button>
            </div>
          </div>

          <div style={styles.formRow}>
            <input
              type="text"
              placeholder="What did you decide?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={styles.input}
              required
            />

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DecisionCategory)}
              style={styles.select}
            >
              <option value="Personal">Personal</option>
              <option value="Career">Career</option>
              <option value="Finance">Finance</option>
              <option value="Product">Product</option>
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DecisionStatus)}
              style={styles.select}
            >
              <option value="Pending">Pending</option>
              <option value="WorkedOut">Worked Out</option>
              <option value="Regret">Regret</option>
            </select>

            <label style={styles.confidenceLabel}>
              Confidence: {confidence}/5
              <input
                type="range"
                min={1}
                max={5}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                style={styles.slider}
              />
            </label>
          </div>

          <textarea
            placeholder="Key trade-offs, context, or expected outcome (optional)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            style={styles.textarea}
          />

          <input
            type="text"
            placeholder="Lesson learned / outcome review (optional)..."
            value={lesson}
            onChange={(e) => setLesson(e.target.value)}
            style={styles.input}
          />

          <div style={styles.formActions}>
            {editingId && (
              <button type="button" onClick={resetForm} style={styles.cancelBtn}>
                Cancel edit
              </button>
            )}
            <button type="submit" style={styles.primaryBtn} disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update decision' : 'Save decision'}
            </button>
          </div>
        </form>

        <div style={styles.toolbar}>
          <input
            type="search"
            placeholder="Search decisions, notes, or lessons..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={styles.searchInput}
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            style={styles.select}
            aria-label="Sort decisions"
          >
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="confidence">Sort: Highest confidence</option>
          </select>
        </div>

        <section style={styles.grid} aria-label="Saved decisions">
          {loading ? (
            <p style={styles.empty}>Loading decisions...</p>
          ) : visibleDecisions.length === 0 ? (
            <p style={styles.empty}>No matching decisions. Add a new one above to start your log.</p>
          ) : (
            visibleDecisions.map((item) => {
              const accentColor =
                item.status === 'WorkedOut'
                  ? '#1f8a5b'
                  : item.status === 'Regret'
                  ? '#c44569'
                  : '#9b7ec4';

              return (
                <article
                  key={item.id}
                  style={{
                    ...styles.card,
                    borderTop: `4px solid ${accentColor}`,
                  }}
                >
                  <div style={styles.cardTop}>
                    <div style={styles.badgeRow}>
                      <span style={styles.badge}>{item.category}</span>
                      <button
                        type="button"
                        onClick={() => handleCycleStatus(item)}
                        title="Click to cycle status"
                        style={{
                          ...styles.statusBadge,
                          ...(item.status === 'WorkedOut'
                            ? styles.statusWorkedOut
                            : item.status === 'Regret'
                            ? styles.statusRegret
                            : styles.statusPending),
                        }}
                      >
                        {STATUS_LABELS[item.status]} ↻
                      </button>
                    </div>
                    <span style={styles.meta}>
                      {item.createdAt} · {item.confidence}/5
                    </span>
                  </div>

                  <h2 style={styles.cardTitle}>{item.title}</h2>
                  {item.notes && <p style={styles.cardNotes}>{item.notes}</p>}
                  {item.lesson && (
                    <p style={styles.lessonBox}>
                      <strong>Lesson:</strong> {item.lesson}
                    </p>
                  )}

                  <div style={styles.cardFooter}>
                    <button type="button" onClick={() => handleEdit(item)} style={styles.editBtn}>
                      Edit
                    </button>
                    <button type="button" onClick={() => handleDelete(item.id)} style={styles.deleteBtn}>
                      Delete
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: 'radial-gradient(circle at top left, #fff0f6 0%, #faf7fc 48%, #f3f0f8 100%)',
    color: '#211b2b',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  header: {
    maxWidth: 1080,
    margin: '0 auto',
    padding: '32px 20px 18px',
    display: 'flex',
    flexWrap: 'wrap',
    gap: 18,
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  eyebrowRow: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  eyebrowPill: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    padding: '4px 10px',
    borderRadius: 999,
    background: '#f7e4ee',
    color: '#7a2e57',
  },
  modePill: {
    fontSize: 11,
    fontWeight: 600,
    padding: '4px 10px',
    borderRadius: 999,
    background: '#ece6f5',
    color: '#463266',
  },
  title: {
    margin: 0,
    fontSize: 32,
    fontWeight: 800,
    letterSpacing: '-0.02em',
    color: '#211b2b',
  },
  subtitle: {
    margin: '6px 0 0',
    color: '#5d546b',
    fontSize: 14,
  },
  filterGroup: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterBtn: {
    padding: '7px 14px',
    borderRadius: 999,
    border: '1px solid #e2d8ee',
    background: 'rgba(255,255,255,0.85)',
    color: '#3d344c',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 500,
  },
  filterBtnActive: {
    background: '#2b203b',
    color: '#ffffff',
    borderColor: '#2b203b',
  },
  container: {
    maxWidth: 1080,
    margin: '0 auto',
    padding: '6px 20px 56px',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    background: 'rgba(255,255,255,0.9)',
    border: '1px solid #e8dff2',
    borderRadius: 16,
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    boxShadow: '0 6px 20px rgba(43, 32, 59, 0.04)',
  },
  statLabel: {
    fontSize: 12,
    color: '#6b607a',
    fontWeight: 500,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 800,
    color: '#2b203b',
  },
  insightCard: {
    gridColumn: 'span 2',
    background: 'linear-gradient(135deg, #fff5f9 0%, #f5effc 100%)',
    border: '1px solid #e7d8f3',
    borderRadius: 16,
    padding: '14px 18px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 4,
  },
  insightLabel: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: '#7a3b63',
  },
  insightText: {
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    color: '#2d223d',
  },
  errorBanner: {
    marginBottom: 14,
    padding: '11px 14px',
    borderRadius: 12,
    background: '#fdecef',
    border: '1px solid #f5c2cd',
    color: '#9b2c4b',
    fontSize: 14,
  },
  formCard: {
    background: '#ffffff',
    border: '1px solid #e8dff2',
    borderRadius: 20,
    padding: 18,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    marginBottom: 16,
    boxShadow: '0 10px 28px rgba(43, 32, 59, 0.05)',
  },
  formHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  formTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: '#342747',
  },
  utilityActions: {
    display: 'flex',
    gap: 8,
  },
  ghostBtn: {
    padding: '5px 11px',
    borderRadius: 999,
    border: '1px solid #e1d6ee',
    background: '#faf7fd',
    color: '#4d3d66',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  formRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  input: {
    flex: '1 1 240px',
    padding: '11px 13px',
    borderRadius: 12,
    border: '1px solid #d9cfe6',
    fontSize: 14,
    background: '#fcfbfe',
  },
  select: {
    padding: '11px 13px',
    borderRadius: 12,
    border: '1px solid #d9cfe6',
    background: '#fcfbfe',
    fontSize: 14,
    color: '#2b203b',
  },
  confidenceLabel: {
    display: 'flex',
    flexDirection: 'column',
    fontSize: 12,
    fontWeight: 600,
    color: '#4e4659',
    gap: 3,
    minWidth: 120,
  },
  slider: {
    accentColor: '#5c3d8f',
    cursor: 'pointer',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '11px 13px',
    borderRadius: 12,
    border: '1px solid #d9cfe6',
    fontSize: 14,
    resize: 'vertical',
    background: '#fcfbfe',
  },
  formActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 8,
  },
  primaryBtn: {
    padding: '11px 18px',
    borderRadius: 12,
    border: 'none',
    background: 'linear-gradient(135deg, #2b203b 0%, #583b82 100%)',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  cancelBtn: {
    padding: '11px 14px',
    borderRadius: 12,
    border: '1px solid #d9cfe6',
    background: '#ffffff',
    color: '#3c3547',
    fontWeight: 500,
    cursor: 'pointer',
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  searchInput: {
    flex: '1 1 260px',
    padding: '11px 13px',
    borderRadius: 12,
    border: '1px solid #d9cfe6',
    fontSize: 14,
    background: '#ffffff',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
    gap: 16,
  },
  card: {
    background: '#ffffff',
    border: '1px solid #e8dff2',
    borderRadius: 18,
    padding: 18,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    boxShadow: '0 8px 24px rgba(43, 32, 59, 0.04)',
  },
  cardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeRow: {
    display: 'flex',
    gap: 6,
    alignItems: 'center',
  },
  badge: {
    fontSize: 12,
    fontWeight: 600,
    padding: '4px 10px',
    borderRadius: 999,
    background: '#f4eafc',
    color: '#4b2c6b',
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: 700,
    padding: '4px 9px',
    borderRadius: 999,
    border: 'none',
    cursor: 'pointer',
  },
  statusPending: {
    background: '#f2eef7',
    color: '#5a5066',
  },
  statusWorkedOut: {
    background: '#e5f6ed',
    color: '#1b6b43',
  },
  statusRegret: {
    background: '#fdecef',
    color: '#9b2c4b',
  },
  meta: {
    fontSize: 12,
    color: '#6e657a',
    fontWeight: 500,
  },
  cardTitle: {
    margin: 0,
    fontSize: 17,
    lineHeight: 1.35,
    color: '#211b2b',
  },
  cardNotes: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.55,
    color: '#4c4458',
  },
  lessonBox: {
    margin: 0,
    padding: '9px 12px',
    borderRadius: 12,
    background: '#faf6fc',
    border: '1px solid #ede4f5',
    fontSize: 13,
    lineHeight: 1.45,
    color: '#3c3547',
  },
  cardFooter: {
    marginTop: 'auto',
    paddingTop: 6,
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 14,
  },
  editBtn: {
    border: 'none',
    background: 'transparent',
    color: '#4b2c6b',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
    padding: 0,
  },
  deleteBtn: {
    border: 'none',
    background: 'transparent',
    color: '#9b2c4b',
    fontSize: 13,
    cursor: 'pointer',
    padding: 0,
  },
  empty: {
    color: '#6e657a',
    gridColumn: '1 / -1',
  },
};
