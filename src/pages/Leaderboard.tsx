import { useStore } from '../lib/store'
import { Avatar, formatScore } from '../components/ui'

export function LeaderboardPage() {
  const { members, categories, actions } = useStore()
  const scored = actions.filter((a) => a.status === 'closed' && a.is_valid)

  const rows = members
    .map((m) => {
      const byCat = Object.fromEntries(categories.map((c) => [c.id, 0])) as Record<string, number>
      for (const a of scored) if (a.target_id === m.id) byCat[a.category_id] = (byCat[a.category_id] ?? 0) + (a.final_score ?? 0)
      const total = Object.values(byCat).reduce((s, x) => s + x, 0)
      return { m, byCat, total }
    })
    .sort((a, b) => b.total - a.total)
  const max = Math.max(1, ...rows.map((r) => r.total))

  const catLeaders = categories.map((c) => {
    const best = [...rows].sort((a, b) => (b.byCat[c.id] ?? 0) - (a.byCat[c.id] ?? 0))[0]
    return { c, best: best && (best.byCat[c.id] ?? 0) > 0 ? best : null }
  })

  return (
    <div className="page">
      <header className="page-head"><h1>Classement</h1></header>

      <div className="list">
        {rows.map((r, i) => (
          <div className="card" key={r.m.id}>
            <div className="row">
              <span className="rank">{i === 0 && r.total > 0 ? '👑' : `#${i + 1}`}</span>
              <Avatar p={r.m} />
              <div className="grow title">{r.m.display_name}</div>
              <div className="total">{formatScore(r.total)} <span className="muted small">pts</span></div>
            </div>
            <div className="stack-bar" style={{ width: `${(r.total / max) * 100}%` }}>
              {categories.map((c) =>
                r.byCat[c.id] ? (
                  <div key={c.id} style={{ flex: r.byCat[c.id], background: c.color }} title={`${c.name} : ${formatScore(r.byCat[c.id])}`} />
                ) : null,
              )}
            </div>
            <div className="cat-scores">
              {categories.map((c) => (
                <span key={c.id} className="small" style={{ color: r.byCat[c.id] ? c.color : undefined }}>
                  {c.emoji} {formatScore(r.byCat[c.id])}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <h2>Les rois de chaque catégorie</h2>
      <div className="grid2">
        {catLeaders.map(({ c, best }) => (
          <div className="card cat-leader" key={c.id} style={{ borderColor: c.color + '88' }}>
            <div className="big">{c.emoji}</div>
            <div className="small" style={{ color: c.color }}>{c.name}</div>
            {best ? (
              <div><Avatar p={best.m} size={24} /> {best.m.display_name} · {formatScore(best.byCat[c.id])}</div>
            ) : (
              <div className="muted small">Personne</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
