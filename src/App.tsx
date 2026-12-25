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

const readLocal = (): Decision[] => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
};

const writeLocal = (items: Decision[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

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

const STATUS_LABELS: Record<DecisionStatus, string> = {
  Pending: 'Pending',
  WorkedOut: 'Worked Out',
  Regret: 'Regret',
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
        const mapped: Decision[] = data.map((item: any) => ({
          id: item.id,
          title: item.title,
          notes: item.notes ?? '',
          category: (item.category ?? 'Personal') as DecisionCategory,
          confidence: item.confidence,
          status: (item.status ?? 'Pending') as DecisionStatus,
          lesson: item.lesson ?? '',
          createdAt: item.createdAt.slice(0, 10),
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setSaving(true);
    setError(null);

    try {
      if (editingId) {
        if (!decisionModel) {
          const next = decisions.map((d) =>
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
          setDecisions(next);
          writeLocal(next);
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
                    createdAt: data.createdAt.slice(0, 10),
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
          id: crypto.randomUUID(),
          title: trimmedTitle,
          notes: notes.trim(),
          category,
          confidence,
          status,
          lesson: lesson.trim(),
          createdAt: new Date().toISOString().slice(0, 10),
        };
        const next = [item, ...decisions];
        setDecisions(next);
        writeLocal(next);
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
          createdAt: data.createdAt.slice(0, 10),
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

  async function handleDelete(id: string) {
    setError(null);

    if (!decisionModel) {
      const next = decisions.filter((d) => d.id !== id);
      setDecisions(next);
      writeLocal(next);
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
          <h1 style={styles.title}>Decision Vault</h1>
          <p style={styles.subtitle}>
            {decisionModel
              ? 'Synced to Amazon DynamoDB via AWS Amplify — record what you decided, why, and how it turned out.'
              : 'Local preview mode (browser storage) — connect Amplify backend to sync DynamoDB.'}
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
        {error && <div style={styles.errorBanner}>{error}</div>}

        <form onSubmit={handleSubmit} style={styles.formCard}>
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
            <p style={styles.empty}>No decisions yet. Add your first decision above to save it.</p>
          ) : (
            visibleDecisions.map((item) => (
              <article key={item.id} style={styles.card}>
                <div style={styles.cardTop}>
                  <div style={styles.badgeRow}>
                    <span style={styles.badge}>{item.category}</span>
                    <span
                      style={{
                        ...styles.statusBadge,
                        ...(item.status === 'WorkedOut'
                          ? styles.statusWorkedOut
                          : item.status === 'Regret'
                          ? styles.statusRegret
                          : styles.statusPending),
                      }}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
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
                  <button
                    type="button"
                    onClick={() => handleEdit(item)}
                    style={styles.editBtn}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    style={styles.deleteBtn}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#faf7f9',
    color: '#1f1b24',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  header: {
    maxWidth: 1040,
    margin: '0 auto',
    padding: '28px 20px 16px',
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    margin: 0,
    fontSize: 28,
    fontWeight: 700,
    color: '#1f1b24',
  },
  subtitle: {
    margin: '4px 0 0',
    color: '#5c5466',
    fontSize: 14,
  },
  filterGroup: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterBtn: {
    padding: '6px 12px',
    borderRadius: 999,
    border: '1px solid #dfd7e6',
    background: '#ffffff',
    color: '#3c3547',
    cursor: 'pointer',
    fontSize: 13,
  },
  filterBtnActive: {
    background: '#2b213a',
    color: '#ffffff',
    borderColor: '#2b213a',
  },
  container: {
    maxWidth: 1040,
    margin: '0 auto',
    padding: '8px 20px 48px',
  },
  errorBanner: {
    marginBottom: 14,
    padding: '10px 14px',
    borderRadius: 10,
    background: '#fdecef',
    border: '1px solid #f5c2cd',
    color: '#9b2c4b',
    fontSize: 14,
  },
  formCard: {
    background: '#ffffff',
    border: '1px solid #e7e0ee',
    borderRadius: 16,
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    marginBottom: 16,
  },
  formRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  input: {
    flex: '1 1 240px',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #d5cce0',
    fontSize: 14,
  },
  select: {
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #d5cce0',
    background: '#ffffff',
    fontSize: 14,
  },
  confidenceLabel: {
    display: 'flex',
    flexDirection: 'column',
    fontSize: 12,
    color: '#4e4659',
    gap: 2,
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #d5cce0',
    fontSize: 14,
    resize: 'vertical',
  },
  formActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 8,
  },
  primaryBtn: {
    padding: '10px 16px',
    borderRadius: 10,
    border: 'none',
    background: '#2b213a',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  cancelBtn: {
    padding: '10px 14px',
    borderRadius: 10,
    border: '1px solid #d5cce0',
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
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #d5cce0',
    fontSize: 14,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 16,
  },
  card: {
    background: '#ffffff',
    border: '1px solid #e7e0ee',
    borderRadius: 16,
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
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
    padding: '3px 10px',
    borderRadius: 999,
    background: '#f3eaf8',
    color: '#4b2c6b',
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: 600,
    padding: '3px 8px',
    borderRadius: 999,
  },
  statusPending: {
    background: '#f2eef7',
    color: '#5a5066',
  },
  statusWorkedOut: {
    background: '#e6f5ec',
    color: '#1e6b3d',
  },
  statusRegret: {
    background: '#fdecef',
    color: '#9b2c4b',
  },
  meta: {
    fontSize: 12,
    color: '#6e657a',
  },
  cardTitle: {
    margin: 0,
    fontSize: 17,
    color: '#1f1b24',
  },
  cardNotes: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.5,
    color: '#4a4354',
  },
  lessonBox: {
    margin: 0,
    padding: '8px 10px',
    borderRadius: 10,
    background: '#faf7f9',
    border: '1px solid #eee6f2',
    fontSize: 13,
    lineHeight: 1.4,
    color: '#3c3547',
  },
  cardFooter: {
    marginTop: 'auto',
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
