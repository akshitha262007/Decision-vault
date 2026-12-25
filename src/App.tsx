import React, { useEffect, useMemo, useState } from 'react';

type DecisionCategory = 'Career' | 'Finance' | 'Product' | 'Personal';

interface Decision {
  id: string;
  title: string;
  notes: string;
  category: DecisionCategory;
  confidence: number;
  createdAt: string;
}

const STORAGE_KEY = 'decision-vault.entries.v1';

const INITIAL_DECISIONS: Decision[] = [
  {
    id: '1',
    title: 'Host Decision Vault on AWS Amplify',
    notes: 'Connected GitHub main branch for automatic deploys from Vite.',
    category: 'Product',
    confidence: 4,
    createdAt: new Date().toISOString().slice(0, 10),
  },
];

export default function App() {
  const [decisions, setDecisions] = useState<Decision[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return INITIAL_DECISIONS;
      const parsed = JSON.parse(raw) as Decision[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DECISIONS;
    } catch {
      return INITIAL_DECISIONS;
    }
  });

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<DecisionCategory>('Personal');
  const [confidence, setConfidence] = useState(3);
  const [filter, setFilter] = useState<'All' | DecisionCategory>('All');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(decisions));
    } catch {
      // Ignore storage quota errors in restricted browsers
    }
  }, [decisions]);

  const visibleDecisions = useMemo(() => {
    if (filter === 'All') return decisions;
    return decisions.filter((item) => item.category === filter);
  }, [decisions, filter]);

  function handleAddDecision(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const newEntry: Decision = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      title: trimmedTitle,
      notes: notes.trim(),
      category,
      confidence,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setDecisions((prev) => [newEntry, ...prev]);
    setTitle('');
    setNotes('');
    setConfidence(3);
  }

  function handleDelete(id: string) {
    setDecisions((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>Decision Vault</h1>
          <p style={styles.subtitle}>Record what you decided, why, and how sure you felt.</p>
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
        <form onSubmit={handleAddDecision} style={styles.formCard}>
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

            <button type="submit" style={styles.primaryBtn}>
              Save decision
            </button>
          </div>

          <textarea
            placeholder="Key trade-offs, context, or expected outcome (optional)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            style={styles.textarea}
          />
        </form>

        <section style={styles.grid} aria-label="Saved decisions">
          {visibleDecisions.length === 0 ? (
            <p style={styles.empty}>No decisions in this category yet.</p>
          ) : (
            visibleDecisions.map((item) => (
              <article key={item.id} style={styles.card}>
                <div style={styles.cardTop}>
                  <span style={styles.badge}>{item.category}</span>
                  <span style={styles.meta}>
                    {item.createdAt} · {item.confidence}/5
                  </span>
                </div>

                <h2 style={styles.cardTitle}>{item.title}</h2>
                {item.notes && <p style={styles.cardNotes}>{item.notes}</p>}

                <div style={styles.cardFooter}>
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
  formCard: {
    background: '#ffffff',
    border: '1px solid #e7e0ee',
    borderRadius: 16,
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    marginBottom: 24,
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
  primaryBtn: {
    padding: '10px 16px',
    borderRadius: 10,
    border: 'none',
    background: '#2b213a',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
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
    gap: 8,
  },
  badge: {
    fontSize: 12,
    fontWeight: 600,
    padding: '3px 10px',
    borderRadius: 999,
    background: '#f3eaf8',
    color: '#4b2c6b',
  },
  meta: {
    fontSize: 12,
    color: '#6e657a',
  },
  cardTitle: {
    margin: 0,
    fontSize: 17,
  },
  cardNotes: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.5,
    color: '#4a4354',
  },
  cardFooter: {
    marginTop: 'auto',
    display: 'flex',
    justifyContent: 'flex-end',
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
