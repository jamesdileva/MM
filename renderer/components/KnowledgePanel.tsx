import type { GraphEntityDetail, KnowledgeGraph } from '../../shared/graph';
import type { Opportunity } from '../../shared/opportunity';
import styles from './KnowledgePanel.module.css';

interface KnowledgePanelProps {
  graph: KnowledgeGraph | null;
  detail: GraphEntityDetail | null;
  disabled: boolean;
  onSelectNode: (nodeId: string) => void;
  onSelectOpportunity: (opportunity: Opportunity) => void;
}

export default function KnowledgePanel({
  graph,
  detail,
  disabled,
  onSelectNode,
  onSelectOpportunity,
}: KnowledgePanelProps) {
  return (
    <section className={styles.panel} aria-label="Knowledge graph">
      <h2 className={styles.title}>Knowledge graph</h2>
      {graph === null ? (
        <p className={styles.empty}>Loading graph…</p>
      ) : graph.nodes.length === 0 ? (
        <p className={styles.empty}>No entities yet — refresh sources to build the graph.</p>
      ) : (
        <div className={styles.layout}>
          <ul className={styles.nodeList}>
            {graph.nodes.map((node) => (
              <li key={node.id}>
                <button
                  type="button"
                  className={`${styles.nodeButton} ${detail?.node.id === node.id ? styles.nodeSelected : ''}`}
                  disabled={disabled}
                  onClick={() => onSelectNode(node.id)}
                >
                  <span className={styles.nodeLabel}>{node.label}</span>
                  <span className={styles.pill}>{node.kind}</span>
                  <span className={styles.count}>{node.count}</span>
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.detail}>
            {detail === null ? (
              <p className={styles.empty}>Select an entity to explore its connections.</p>
            ) : (
              <>
                <h3 className={styles.subtitle}>
                  {detail.node.label} <span className={styles.pill}>{detail.node.kind}</span>{' '}
                  <span className={styles.countText}>{detail.node.count} items</span>
                </h3>
                {detail.related.length > 0 ? (
                  <div className={styles.related}>
                    {detail.related.map((related) => (
                      <button
                        key={related.id}
                        type="button"
                        className={styles.relatedChip}
                        disabled={disabled}
                        onClick={() => onSelectNode(related.id)}
                      >
                        {related.label} ({related.count})
                      </button>
                    ))}
                  </div>
                ) : null}
                <ul className={styles.opportunityList}>
                  {detail.opportunities.map((opportunity) => (
                    <li key={opportunity.id}>
                      <button
                        type="button"
                        className={styles.opportunityButton}
                        onClick={() => onSelectOpportunity(opportunity)}
                      >
                        {opportunity.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
